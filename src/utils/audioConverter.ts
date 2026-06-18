import * as lamejsModule from 'lamejs';

// Resolve CommonJS/ESM bundling differences gracefully
const lamejs = (lamejsModule as any).default || lamejsModule;

export interface AudioMetadata {
  duration: number;
  sampleRate: number;
  channels: number;
}

export async function decodeAudioFile(file: File): Promise<{ buffer: AudioBuffer; metadata: AudioMetadata }> {
  const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioContextClass) {
    throw new Error('Browser does not support AudioContext');
  }

  const audioCtx = new AudioContextClass();
  try {
    const arrayBuffer = await file.arrayBuffer();
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
    
    const metadata: AudioMetadata = {
      duration: audioBuffer.duration,
      sampleRate: audioBuffer.sampleRate,
      channels: audioBuffer.numberOfChannels,
    };
    
    return { buffer: audioBuffer, metadata };
  } finally {
    await audioCtx.close();
  }
}

// Generate the worker script dynamically as a Blob URL to bypass CORS and iframe sandboxing
function getWorkerUrl(): string {
  const workerCode = `
    self.importScripts('https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js');

    if (!self.lamejs) {
      self.postMessage({ type: 'error', error: 'CDN_FAILED' });
    }

    self.onmessage = function(e) {
      var left = e.data.left;
      var right = e.data.right;
      var sampleRate = e.data.sampleRate;
      var channels = e.data.channels;
      var kbps = e.data.kbps;

      try {
        var mp3encoder = new self.lamejs.Mp3Encoder(channels, sampleRate, kbps);
        var mp3Data = [];

        var sampleBlockSize = 1152;
        var numSamples = left.length;
        var lastProgress = 0;

        for (var i = 0; i < numSamples; i += sampleBlockSize) {
          var size = Math.min(sampleBlockSize, numSamples - i);
          
          var leftInt16 = new Int16Array(size);
          for (var j = 0; j < size; j++) {
            var s = left[i + j];
            var pcm = s < 0 ? s * 32768 : s * 32767;
            leftInt16[j] = Math.max(-32768, Math.min(32767, pcm));
          }

          var mp3buf;
          if (channels === 2 && right) {
            var rightInt16 = new Int16Array(size);
            for (var j = 0; j < size; j++) {
              var s = right[i + j];
              var pcm = s < 0 ? s * 32768 : s * 32767;
              rightInt16[j] = Math.max(-32768, Math.min(32767, pcm));
            }
            mp3buf = mp3encoder.encodeBuffer(leftInt16, rightInt16);
          } else {
            mp3buf = mp3encoder.encodeBuffer(leftInt16);
          }

          if (mp3buf.length > 0) {
            mp3Data.push(mp3buf);
          }

          var progress = Math.round((i / numSamples) * 100);
          if (progress > lastProgress) {
            lastProgress = progress;
            self.postMessage({ type: 'progress', progress: progress });
          }
        }

        var flushBuf = mp3encoder.flush();
        if (flushBuf.length > 0) {
          mp3Data.push(flushBuf);
        }

        self.postMessage({ type: 'done', mp3Data: mp3Data });
      } catch (err) {
        self.postMessage({ type: 'error', error: err.message || 'Encoding failed' });
      }
    };
  `;

  const blob = new Blob([workerCode], { type: 'application/javascript' });
  return URL.createObjectURL(blob);
}

export interface ConversionProgressParams {
  id: string;
  onProgress: (progress: number) => void;
  onComplete: (mp3Blob: Blob) => void;
  onError: (error: string) => void;
}

export function convertToMp3(
  audioBuffer: AudioBuffer,
  bitrate: number,
  channelMode: 'auto' | 'mono' | 'stereo',
  params: ConversionProgressParams
): { cancel: () => void } {
  let isCancelled = false;
  let worker: Worker | null = null;
  let lastProgressReportTime = Date.now();

  const cancel = () => {
    isCancelled = true;
    if (worker) {
      worker.terminate();
    }
  };

  // Determine channels
  const srcChannels = audioBuffer.numberOfChannels;
  let targetChannels = srcChannels;
  if (channelMode === 'mono') {
    targetChannels = 1;
  } else if (channelMode === 'stereo') {
    targetChannels = 2;
  }

  // Extract channel float data
  let leftData = audioBuffer.getChannelData(0);
  let rightData: Float32Array | null = null;

  if (targetChannels === 2) {
    if (srcChannels >= 2) {
      rightData = audioBuffer.getChannelData(1);
    } else {
      // Source was mono, duplicate to stereo
      rightData = leftData;
    }
  } else if (targetChannels === 1 && srcChannels >= 2) {
    // Source was stereo, force mono by mixing down
    const length = leftData.length;
    const mixed = new Float32Array(length);
    const rData = audioBuffer.getChannelData(1);
    for (let i = 0; i < length; i++) {
      mixed[i] = (leftData[i] + rData[i]) / 2;
    }
    leftData = mixed;
  }

  // Attempt to use Web Worker for encoding
  try {
    const workerUrl = getWorkerUrl();
    worker = new Worker(workerUrl);

    worker.onmessage = (e) => {
      if (isCancelled) return;

      const msg = e.data;
      if (msg.type === 'progress') {
        params.onProgress(msg.progress);
      } else if (msg.type === 'done') {
        const mp3Blob = new Blob(msg.mp3Data, { type: 'audio/mpeg' });
        params.onComplete(mp3Blob);
        cleanup();
      } else if (msg.type === 'error') {
        if (msg.error === 'CDN_FAILED') {
          console.warn('Web Worker CDN load failed. Falling back to main thread conversion.');
          cleanup();
          runOnMainThread();
        } else {
          params.onError(msg.error);
          cleanup();
        }
      }
    };

    worker.onerror = (err) => {
      console.warn('Web Worker error, falling back to main thread:', err);
      cleanup();
      runOnMainThread();
    };

    // Feed data to worker - Note: we can copy or transfer
    // To ensure complete transfer safety, we can duplicate the buffer data to be transferrable
    // or just copy since Web Audio buffer channel data should not be mutated.
    // Transferring is lightning-fast and uses 0 copy time.
    const leftCopy = new Float32Array(leftData);
    const rightCopy = rightData ? new Float32Array(rightData) : null;

    const transferrables = rightCopy 
      ? [leftCopy.buffer, rightCopy.buffer]
      : [leftCopy.buffer];

    worker.postMessage({
      left: leftCopy,
      right: rightCopy,
      sampleRate: audioBuffer.sampleRate,
      channels: targetChannels,
      kbps: bitrate
    }, transferrables);

  } catch (err) {
    console.warn('Web Worker initialization failed, running on main thread:', err);
    cleanup();
    runOnMainThread();
  }

  function cleanup() {
    if (worker) {
      worker.terminate();
      worker = null;
    }
  }

  // Fallback Main Thread Encoder
  // This uses setTimeout chunks of 1152 samples to prevent blocking the UI
  function runOnMainThread() {
    if (isCancelled) return;

    try {
      const mp3encoder = new lamejs.Mp3Encoder(targetChannels, audioBuffer.sampleRate, bitrate);
      const mp3Data: Int8Array[] = [];

      const sampleBlockSize = 2304; // Let's use slightly larger chunks on the main thread to speed up, still highly responsive
      const numSamples = leftData.length;
      let currentIndex = 0;

      const encodeChunk = () => {
        if (isCancelled) return;

        const size = Math.min(sampleBlockSize, numSamples - currentIndex);
        if (size <= 0) {
          // Flush encoder
          const flushBuf = mp3encoder.flush();
          if (flushBuf.length > 0) {
            mp3Data.push(flushBuf);
          }
          const mp3Blob = new Blob(mp3Data, { type: 'audio/mpeg' });
          params.onComplete(mp3Blob);
          return;
        }

        // Convert chunk to Int16
        const leftInt16 = new Int16Array(size);
        for (let j = 0; j < size; j++) {
          const s = leftData[currentIndex + j];
          const pcm = s < 0 ? s * 32768 : s * 32767;
          leftInt16[j] = Math.max(-32768, Math.min(32767, pcm));
        }

        let mp3buf;
        if (targetChannels === 2 && rightData) {
          const rightInt16 = new Int16Array(size);
          for (let j = 0; j < size; j++) {
            const s = rightData[currentIndex + j];
            const pcm = s < 0 ? s * 32768 : s * 32767;
            rightInt16[j] = Math.max(-32768, Math.min(32767, pcm));
          }
          mp3buf = mp3encoder.encodeBuffer(leftInt16, rightInt16);
        } else {
          mp3buf = mp3encoder.encodeBuffer(leftInt16);
        }

        if (mp3buf.length > 0) {
          mp3Data.push(mp3buf);
        }

        currentIndex += size;
        const progress = Math.round((currentIndex / numSamples) * 100);
        
        // Report progress
        params.onProgress(progress);

        // Schedule next chunk using macro-task to let main thread breathe
        setTimeout(encodeChunk, 0);
      };

      // Start encoding
      encodeChunk();

    } catch (err: any) {
      params.onError(err.message || 'Main thread encoding failed');
    }
  }

  return { cancel };
}

// Format duration to MM:SS
export function formatDuration(seconds: number): string {
  if (isNaN(seconds) || seconds === Infinity) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

// Format file size
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}
