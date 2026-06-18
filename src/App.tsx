import React, { useState, useRef, useEffect } from 'react';
import { 
  Music, Sparkles, Layers, ShieldCheck, Play, 
  Trash2, Download, RefreshCw, XCircle, FileSpreadsheet,
  AlertCircle, ChevronRight, CheckSquare, Settings
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { DropZone } from './components/DropZone';
import { OptionsPanel } from './components/OptionsPanel';
import { FileItem } from './components/FileItem';
import { MeetingAssistant } from './components/MeetingAssistant';
import { ConversionFile, ConversionOptions } from './types';
import { decodeAudioFile, convertToMp3, formatFileSize } from './utils/audioConverter';

export default function App() {
  const [activeTab, setActiveTab] = useState<'converter' | 'meeting'>('converter');
  const [files, setFiles] = useState<ConversionFile[]>([]);
  const [options, setOptions] = useState<ConversionOptions>({
    bitrate: 192,
    channelMode: 'auto',
    namingPattern: '{name}'
  });
  const [isConvertingAll, setIsConvertingAll] = useState(false);
  const activeConversionsRef = useRef<{ [id: string]: { cancel: () => void } }>({});
  
  // Track queue files processing to process sequentially during "Convert All"
  const filesRef = useRef<ConversionFile[]>([]);
  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  // Clean up all workers when the component unmounts
  useEffect(() => {
    return () => {
      // Cancel any ongoing conversions
      Object.keys(activeConversionsRef.current).forEach((id) => {
        activeConversionsRef.current[id].cancel();
      });
    };
  }, []);

  // Handle adding new files
  const handleFilesSelected = async (selectedFiles: File[]) => {
    const newFiles: ConversionFile[] = selectedFiles.map((file) => ({
      id: Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
      file,
      name: file.name,
      size: file.size,
      status: 'pending',
      progress: 0
    }));

    setFiles((prev) => [...prev, ...newFiles]);

    // Analyze metadata for each newly added file automatically in background
    newFiles.forEach((fileObj) => {
      analyzeMetadata(fileObj);
    });
  };

  const analyzeMetadata = async (fileObj: ConversionFile) => {
    setFiles((prev) =>
      prev.map((f) => (f.id === fileObj.id ? { ...f, status: 'decoding' } : f))
    );

    try {
      const decoded = await decodeAudioFile(fileObj.file);
      setFiles((prev) =>
        prev.map((f) =>
          f.id === fileObj.id
            ? {
                ...f,
                status: 'pending',
                metadata: decoded.metadata
              }
            : f
        )
      );
    } catch (err: any) {
      console.error('Metadata decoding failed for:', fileObj.name, err);
      setFiles((prev) =>
        prev.map((f) =>
          f.id === fileObj.id
            ? {
                ...f,
                status: 'failed',
                error: err.message || 'Không thể giải mã metadata của file âm thanh.'
              }
            : f
        )
      );
    }
  };

  // Convert a single file
  const convertSingle = (id: string): Promise<boolean> => {
    return new Promise(async (resolve) => {
      const fileObj = filesRef.current.find((f) => f.id === id);
      if (!fileObj) {
        resolve(false);
        return;
      }

      setFiles((prev) =>
        prev.map((f) => (f.id === id ? { ...f, status: 'decoding', progress: 0 } : f))
      );

      const startTime = Date.now();
      let decodedBuffer: AudioBuffer;

      try {
        // Step 1: Decode WAV file to AudioBuffer if not already analyzed
        const decoded = await decodeAudioFile(fileObj.file);
        decodedBuffer = decoded.buffer;

        // Update with latest metadata if needed
        setFiles((prev) =>
          prev.map((f) =>
            f.id === id
              ? {
                  ...f,
                  status: 'converting',
                  metadata: decoded.metadata
                }
              : f
          )
        );

        // Step 2: Encode Float buffer to MP3
        const conversion = convertToMp3(
          decodedBuffer,
          options.bitrate,
          options.channelMode,
          {
            id,
            onProgress: (progress) => {
              setFiles((prev) =>
                prev.map((f) => (f.id === id ? { ...f, progress } : f))
              );
            },
            onComplete: (mp3Blob) => {
              const duration = decodedBuffer.duration;
              const elapsed = (Date.now() - startTime) / 1000;
              const speedMultiplier = duration / (elapsed || 0.1);

              setFiles((prev) =>
                prev.map((f) =>
                  f.id === id
                    ? {
                        ...f,
                        status: 'completed',
                        progress: 100,
                        mp3Blob,
                        mp3Size: mp3Blob.size,
                        elapsedTime: elapsed,
                        speedMultiplier
                      }
                    : f
                )
              );

              delete activeConversionsRef.current[id];
              resolve(true);
            },
            onError: (error) => {
              setFiles((prev) =>
                prev.map((f) => (f.id === id ? { ...f, status: 'failed', error } : f))
              );
              delete activeConversionsRef.current[id];
              resolve(false);
            }
          }
        );

        activeConversionsRef.current[id] = conversion;

      } catch (err: any) {
        setFiles((prev) =>
          prev.map((f) =>
            f.id === id
              ? { ...f, status: 'failed', error: err.message || 'Giải mã âm thanh thất bại' }
            : f
          )
        );
        resolve(false);
      }
    });
  };

  // Cancel conversion
  const cancelSingle = (id: string) => {
    if (activeConversionsRef.current[id]) {
      activeConversionsRef.current[id].cancel();
      delete activeConversionsRef.current[id];
    }
    setFiles((prev) =>
      prev.map((f) =>
        f.id === id
          ? { ...f, status: 'pending', progress: 0 }
          : f
      )
    );
  };

  // Remove file from list
  const removeSingle = (id: string) => {
    cancelSingle(id);
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  // Convert all pending files sequentially
  const convertAll = async () => {
    if (isConvertingAll) return;
    setIsConvertingAll(true);

    let nextPending = filesRef.current.find((f) => f.status === 'pending');
    while (nextPending) {
      const success = await convertSingle(nextPending.id);
      // Wait a micro-second and grasp latest queue states
      nextPending = filesRef.current.find((f) => f.status === 'pending');
    }

    setIsConvertingAll(false);
  };

  // Cancel all ongoing processes
  const stopAll = () => {
    setIsConvertingAll(false);
    Object.keys(activeConversionsRef.current).forEach((id) => {
      cancelSingle(id);
    });
  };

  // Clear entire queue
  const clearQueue = () => {
    stopAll();
    setFiles([]);
  };

  // Download all completed MP3 files
  const downloadAll = () => {
    const completedFiles = files.filter((f) => f.status === 'completed' && f.mp3Blob);
    completedFiles.forEach((f, idx) => {
      setTimeout(() => {
        if (!f.mp3Blob) return;
        const url = URL.createObjectURL(f.mp3Blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = f.name.replace(/\.wav$/i, '') + '.mp3';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, idx * 350); // Small stagger to help browser handle bulk triggers beautifully
    });
  };

  const isConvertingAny = files.some(
    (f) => f.status === 'converting' || f.status === 'decoding'
  );

  // Statistics summaries
  const completedCount = files.filter((f) => f.status === 'completed').length;
  const pendingCount = files.filter((f) => f.status === 'pending').length;
  const originalWavSize = files
    .filter((f) => f.status === 'completed')
    .reduce((acc, f) => acc + f.size, 0);
  const resultMp3Size = files
    .filter((f) => f.status === 'completed')
    .reduce((acc, f) => acc + (f.mp3Size || 0), 0);

  const savingsPercentage = originalWavSize > 0
    ? Math.round(((originalWavSize - resultMp3Size) / originalWavSize) * 100)
    : 0;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans flex flex-col overflow-x-hidden selection:bg-indigo-100 selection:text-indigo-900">
      {/* Header Navigation */}
      <header className="h-20 border-b border-slate-200 bg-white flex items-center justify-between px-6 md:px-10 shrink-0 select-none">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 bg-indigo-600 flex items-center justify-center">
            <div className="w-4 h-4 border-2 border-white rotate-45"></div>
          </div>
          <h1 className="text-lg md:text-xl font-extrabold tracking-[0.05em] text-slate-950 uppercase">
            HCI Convert Metting<span className="text-indigo-600">v2.0</span>
          </h1>
        </div>
        <div className="hidden sm:flex space-x-8 text-xs font-bold text-slate-500 uppercase tracking-widest h-full items-center">
          <button 
            type="button"
            onClick={() => setActiveTab('converter')}
            className={`py-6 h-full transition-all cursor-pointer border-indigo-600 font-bold uppercase tracking-widest text-xs ${
              activeTab === 'converter' ? 'text-indigo-600 border-b-2' : 'text-slate-500 hover:text-slate-900 opacity-70'
            }`}
          >
            Trang chủ (Chuyển đổi)
          </button>
          <button 
            type="button"
            onClick={() => setActiveTab('meeting')}
            className={`py-6 h-full transition-all cursor-pointer border-indigo-600 font-bold uppercase tracking-widest text-xs flex items-center gap-1.5 ${
              activeTab === 'meeting' ? 'text-indigo-600 border-b-2' : 'text-slate-500 hover:text-slate-900 opacity-70'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-indigo-500 fill-current animate-pulse shrink-0" />
            Trợ Lý Cuộc Họp AI
          </button>
        </div>
      </header>

      {/* Sub Header tabs for mobile / small screen devices */}
      <div className="px-6 md:px-10 mt-6 max-w-7xl mx-auto w-full select-none shrink-0 block sm:hidden">
        <div className="flex bg-white border border-slate-200 p-1 divide-x divide-slate-100 rounded-none shadow-xs w-full max-w-md">
          <button
            onClick={() => setActiveTab('converter')}
            className={`flex-1 py-2.5 text-center text-[10px] font-extrabold uppercase tracking-widest cursor-pointer transition-colors ${
              activeTab === 'converter' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            Chuyển Đổi WAV
          </button>
          <button
            onClick={() => setActiveTab('meeting')}
            className={`flex-1 py-2.5 text-center text-[10px] font-extrabold uppercase tracking-widest cursor-pointer transition-colors flex items-center justify-center gap-1.5 ${
              activeTab === 'meeting' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Sparkles className={`w-3 h-3 ${activeTab === 'meeting' ? 'text-yellow-300 fill-current' : 'text-indigo-600'}`} />
            Trợ Lý AI
          </button>
        </div>
      </div>

      {/* Main Interface conditional tabs */}
      {activeTab === 'converter' ? (
        <main className="flex-grow w-full max-w-7xl mx-auto p-4 md:p-8 lg:p-10 flex flex-col lg:flex-row gap-8 lg:gap-10">
          
          {/* Left Column: Upload & Queue */}
          <div className="flex-1 flex flex-col space-y-6">
            
            {/* Quick steps instruction */}
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-slate-200 p-4 rounded-none flex items-start gap-3.5 relative overflow-hidden">
                <span className="w-7 h-7 flex items-center justify-center font-bold text-xs bg-indigo-600 text-white rounded-none shrink-0">1</span>
                <div className="text-xs">
                  <h4 className="font-bold uppercase tracking-wider text-slate-800 mb-1">Tải tệp WAV lên</h4>
                  <p className="text-slate-400 font-medium">Kéo thả các tệp WAV vào vùng chỉ định hoặc chọn từ máy tính.</p>
                </div>
              </div>
              <div className="bg-white border border-slate-200 p-4 rounded-none flex items-start gap-3.5 relative overflow-hidden">
                <span className="w-7 h-7 flex items-center justify-center font-bold text-xs bg-indigo-600 text-white rounded-none shrink-0">2</span>
                <div className="text-xs">
                  <h4 className="font-bold uppercase tracking-wider text-slate-800 mb-1">Tùy biến chất lượng</h4>
                  <p className="text-slate-400 font-medium">Điều chỉnh Bitrate và cấu hình Stereo/Mono để xuất âm thanh tối ưu.</p>
                </div>
              </div>
              <div className="bg-white border border-slate-200 p-4 rounded-none flex items-start gap-3.5 relative overflow-hidden">
                <span className="w-7 h-7 flex items-center justify-center font-bold text-xs bg-indigo-600 text-white rounded-none shrink-0">3</span>
                <div className="text-xs">
                  <h4 className="font-bold uppercase tracking-wider text-slate-800 mb-1">Xuất thành phẩm</h4>
                  <p className="text-slate-400 font-medium">Hệ thống chuyển đổi cục bộ an toàn, sẵn sàng tải xuống lập tức.</p>
                </div>
              </div>
            </section>

            {/* Banner notification / Offline assurance */}
            <div className="inline-flex items-center gap-3 px-4 py-3 bg-indigo-50/50 border border-indigo-100 rounded-none text-xs font-bold text-indigo-900 uppercase tracking-wide">
              <Sparkles className="w-4 h-4 text-indigo-600 shrink-0 animate-pulse" />
              <span>Xử lý cục bộ an toàn (100% Client-side). Tương tác ngoại tuyến, bảo mật cao.</span>
            </div>

            {/* Dropzone container */}
            <div className="bg-white p-5 md:p-6 border border-slate-200 rounded-none shadow-xs">
              <DropZone onFilesSelected={handleFilesSelected} />
            </div>

            {/* Queue container block */}
            <AnimatePresence>
              {files.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.99 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.99 }}
                  className="bg-white border border-slate-200 rounded-none p-5 md:p-6 flex flex-col"
                >
                  {/* Queue head actions */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-200">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center rounded-none shrink-0">
                        <Layers className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-bold text-xs uppercase tracking-widest text-slate-900">
                          Hàng đợi ({files.length} tệp)
                        </h3>
                        <p className="text-[10px] uppercase font-bold text-slate-400 mt-1">
                          Đã chuyển đổi {completedCount}/{files.length} tệp
                        </p>
                      </div>
                    </div>

                    {/* Bulk Controls */}
                    <div className="flex items-center gap-2 flex-wrap">
                      {/* Convert All Button */}
                      {pendingCount > 0 && (
                        <button
                          type="button"
                          id="convert-all-btn"
                          disabled={isConvertingAll}
                          onClick={convertAll}
                          className="flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold uppercase tracking-widest text-white bg-indigo-600 hover:bg-slate-900 rounded-none transition-colors cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          Chuyển đổi tất cả
                        </button>
                      )}

                      {/* Cancel/Stop active execution */}
                      {isConvertingAny && (
                        <button
                          type="button"
                          id="stop-all-btn"
                          onClick={stopAll}
                          className="flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold uppercase tracking-widest text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-none border border-rose-200 transition-colors cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Dừng lại
                        </button>
                      )}

                      {/* Download All Button */}
                      {completedCount > 0 && (
                        <button
                          type="button"
                          id="download-all-btn"
                          onClick={downloadAll}
                          className="flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold uppercase tracking-widest text-white bg-emerald-600 hover:bg-emerald-700 rounded-none transition-colors cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Tải toàn bộ
                        </button>
                      )}

                      {/* Clear Queue Button */}
                      <button
                        type="button"
                        id="clear-queue-btn"
                        onClick={clearQueue}
                        className="flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold uppercase tracking-widest text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-none border border-slate-200 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Xóa danh sách
                      </button>
                    </div>
                  </div>

                  {/* Queue list renders */}
                  <div className="space-y-4">
                    <AnimatePresence mode="popLayout">
                      {files.map((item) => (
                        <FileItem
                          key={item.id}
                          item={item}
                          onRemove={removeSingle}
                          onConvert={convertSingle}
                          onCancel={cancelSingle}
                          isConvertingAny={isConvertingAny}
                        />
                      ))}
                    </AnimatePresence>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Right Column: Settings, actions & hardware info */}
          <div className="w-full lg:w-80 shrink-0 flex flex-col space-y-6">
            
            {/* Options setting block */}
            <div className="shadow-xs border border-slate-200">
              <OptionsPanel 
                options={options} 
                setOptions={setOptions} 
                isConvertingAny={isConvertingAny} 
              />
            </div>

            {/* Efficiency statistics block if available */}
            <AnimatePresence>
              {completedCount > 0 && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.98, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.98, y: 10 }}
                  id="compression-stats-card"
                  className="bg-emerald-50 border border-emerald-200 rounded-none p-5 text-slate-700 flex flex-col space-y-4"
                >
                  <div>
                    <h4 className="font-bold text-emerald-990 text-xs uppercase tracking-widest flex items-center gap-1.5 mb-2">
                      <CheckSquare className="w-4 h-4 text-emerald-600" />
                      Hiệu quả nén dung lượng
                    </h4>
                    <p className="text-[11px] text-emerald-800 uppercase font-bold tracking-tight">
                      Giải pháp nén PCM tốc độ cao sang định dạng MPEG Layer III thành công.
                    </p>
                  </div>

                  <div className="border-t border-emerald-200/50 pt-3 flex flex-col space-y-2 font-mono text-xs">
                    <div className="flex justify-between">
                      <span className="text-emerald-800 uppercase tracking-wider text-[10px] font-bold">Ban đầu (WAV)</span>
                      <span className="font-bold text-slate-900">{formatFileSize(originalWavSize)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-emerald-800 uppercase tracking-wider text-[10px] font-bold">Thành phẩm (MP3)</span>
                      <span className="font-bold text-slate-900">{formatFileSize(resultMp3Size)}</span>
                    </div>
                    <div className="flex justify-between items-center bg-emerald-100 px-2 py-1 border border-emerald-200">
                      <span className="text-emerald-900 uppercase tracking-wider text-[10px] font-black">Bộ nhớ giảm</span>
                      <span className="text-sm font-extrabold text-emerald-800">-{savingsPercentage}%</span>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* System Hardware Stats */}
            <div className="bg-white border border-slate-200 p-6 rounded-none">
              <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-widest mb-4">Thông tin hệ thống</h3>
              <div className="space-y-3 font-mono">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 uppercase tracking-wider text-[10px] font-semibold">Công nghệ:</span>
                  <span className="font-bold text-slate-800">WebAssembly</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 uppercase tracking-wider text-[10px] font-semibold">Trạng thái:</span>
                  <span className="text-green-600 font-bold uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                    <span className="w-2 h-2 bg-emerald-500 rounded-full animate-ping inline-block shrink-0" />
                    Sẵn sàng
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 uppercase tracking-wider text-[10px] font-semibold">Chế độ:</span>
                  <span className="text-indigo-600 font-bold uppercase tracking-wider text-[10px]">Đa luồng (Multi-thread)</span>
                </div>
              </div>
            </div>

          </div>
        </main>
      ) : (
        <main className="flex-grow w-full max-w-7xl mx-auto p-4 md:p-8 lg:p-10 flex flex-col">
          <MeetingAssistant />
        </main>
      )}

      {/* Footer */}
      <footer className="mt-auto h-16 bg-white border-t border-slate-200 px-6 md:px-10 flex flex-col md:flex-row items-center justify-between text-xs text-slate-500 font-sans select-none">
        <p className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Bảo vệ quyền riêng tư tuyệt đối • Tiêu hoạc AI xử lý bảo mật</span>
        </p>
        <p className="text-[10px] uppercase font-bold text-slate-400 mt-1 md:mt-0 tracking-widest">
          Phiên bản 2.1.0 • Được cung cấp bởi DinhTrieu PTWeb SMKT HCIGroup™ & Gemini AI
        </p>
      </footer>
    </div>
  );
}

