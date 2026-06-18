import React, { useState, useRef, useEffect } from 'react';
import { 
  Mic, MicOff, Play, Square, FileAudio, FileText, CheckCircle2, 
  ListTodo, AlertCircle, Copy, Save, Calendar, Clock, Trash2, 
  Sparkles, Check, Download, ClipboardCheck, ArrowRight, CornerDownRight, Search,
  RefreshCw
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { MeetingRecord, MeetingSummaryData } from '../types';
import { formatFileSize, formatDuration, decodeAudioFile, convertToMp3 } from '../utils/audioConverter';

export function MeetingAssistant() {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [mimeType, setMimeType] = useState<string>('audio/wav');
  
  const [instruction, setInstruction] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [compressionProgress, setCompressionProgress] = useState<number | null>(null);
  
  // Meeting records state
  const [records, setRecords] = useState<MeetingRecord[]>([]);
  const [activeRecordId, setActiveRecordId] = useState<string | null>(null);
  const [copiedSection, setCopiedSection] = useState<string | null>(null);
  
  const [searchTerm, setSearchTerm] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Steps animation during AI processing
  const loadingSteps = [
    "Đang phân hóa cấu trúc âm thanh cuộc họp...",
    "Đang chuyển hóa giọng nói thành văn bản tiếng Việt cực kì chính xác...",
    "Đang phân tích các thông tin cốt lõi, người phát biểu...",
    "Đang đúc kết quyết định và phân bổ các đầu việc hành động...",
    "Đang chuẩn bị xuất biên bản mẫu chuẩn doanh nghiệp..."
  ];

  // Load records from local storage on mount
  useEffect(() => {
    const saved = localStorage.getItem('sonic_meeting_records');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setRecords(parsed);
        if (parsed.length > 0) {
          setActiveRecordId(parsed[0].id);
        }
      } catch (e) {
        console.error("Error loading meeting records:", e);
      }
    }
  }, []);

  // Save records to local storage when changed
  const saveRecords = (updatedRecords: MeetingRecord[]) => {
    setRecords(updatedRecords);
    localStorage.setItem('sonic_meeting_records', JSON.stringify(updatedRecords));
  };

  // Timer for recording
  useEffect(() => {
    if (isRecording) {
      recordingIntervalRef.current = setInterval(() => {
        setRecordingTime((prev) => prev + 1);
      }, 1000);
    } else {
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
        recordingIntervalRef.current = null;
      }
    }
    return () => {
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
      }
    };
  }, [isRecording]);

  // Loading steps simulator
  useEffect(() => {
    let stepInterval: NodeJS.Timeout | null = null;
    if (isLoading) {
      stepInterval = setInterval(() => {
        setLoadingStep((prev) => (prev < loadingSteps.length - 1 ? prev + 1 : prev));
      }, 7000);
    } else {
      setLoadingStep(0);
    }
    return () => {
      if (stepInterval) clearInterval(stepInterval);
    };
  }, [isLoading]);

  // Start micro recording
  const startRecording = async () => {
    try {
      setErrorMsg(null);
      audioChunksRef.current = [];
      setRecordingTime(0);

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      // Determine supported mimeTypes for WebRecorder
      let options = { mimeType: 'audio/webm' };
      if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        options = { mimeType: 'audio/webm;codecs=opus' };
      } else if (MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')) {
        options = { mimeType: 'audio/ogg;codecs=opus' };
      } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
        options = { mimeType: 'audio/mp4' };
      } else if (MediaRecorder.isTypeSupported('audio/wav')) {
        options = { mimeType: 'audio/wav' };
      }

      setMimeType(options.mimeType);

      const mediaRecorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: options.mimeType });
        const url = URL.createObjectURL(audioBlob);
        setAudioBlob(audioBlob);
        setAudioUrl(url);
        
        // Stop stream tracks to release microphone
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start(1000); // chunk every 1 sec
      setIsRecording(true);
    } catch (err: any) {
      console.error("Lỗi truy cập Microphone:", err);
      setErrorMsg("Không thể truy cập Microphone của bạn. Vui lòng cho phép quyền truy cập thiết bị âm thanh.");
    }
  };

  // Stop recording
  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  // Reset current recording states
  const resetRecording = () => {
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
    }
    setAudioBlob(null);
    setAudioUrl(null);
    setSelectedFile(null);
    setRecordingTime(0);
  };

  // Process manual selected file upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (file) {
      // Check file type
      if (!file.type.startsWith('audio/') && !file.name.endsWith('.wav') && !file.name.endsWith('.mp3')) {
        setErrorMsg("Vui lòng tải tệp âm thanh hợp lệ (WAV, MP3, M4A, WEBM,...)");
        return;
      }
      setSelectedFile(file);
      setMimeType(file.type || 'audio/wav');
      // Create local URL for preview
      const url = URL.createObjectURL(file);
      setAudioUrl(url);
      setAudioBlob(null); // Clear recording if file uploaded
    }
  };

  // Convert blob/file to Base64
  const fileToBase64 = (blobOrFile: Blob | File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(blobOrFile);
      reader.onload = () => {
        const base64String = reader.result as string;
        // Strip dataURL header e.g. "data:audio/wav;base64,"
        const base64Clean = base64String.split(',')[1];
        resolve(base64Clean);
      };
      reader.onerror = (error) => reject(error);
    });
  };

  // Send to server to trigger Gemini API transcription & analysis
  const handleAnalyzeMeeting = async () => {
    setErrorMsg(null);
    const targetSource = audioBlob || selectedFile;
    if (!targetSource) {
      setErrorMsg("Vui lòng ghi âm hoặc chọn tệp ghi âm cuộc họp trước.");
      return;
    }

    setIsLoading(true);
    setCompressionProgress(null);
    try {
      let uploadBlob = targetSource;
      let uploadMimeType = mimeType;

      // Compress if it is larger than 1.5MB, or is a raw WAV/wave file
      if (targetSource.size > 1.5 * 1024 * 1024 || mimeType.includes('wav') || mimeType.includes('wave') || (selectedFile && selectedFile.name.toLowerCase().endsWith('.wav'))) {
        try {
          setCompressionProgress(0);
          console.log("Starting client-side audio compression/optimization...");
          
          const { buffer: audioBuffer } = await decodeAudioFile(targetSource as File);
          
          // Encode to a lightweight 64kbps mono MP3 blob
          const encodedBlob = await new Promise<Blob>((resolve, reject) => {
            const { cancel } = convertToMp3(audioBuffer, 64, 'mono', {
              id: 'meeting-assistant-compress',
              onProgress: (p) => setCompressionProgress(p),
              onComplete: (blob) => resolve(blob),
              onError: (err) => reject(new Error(err))
            });
          });

          uploadBlob = encodedBlob;
          uploadMimeType = 'audio/mpeg';
          console.log(`Audio compressed successfully. Size optimized from ${formatFileSize(targetSource.size)} down to ${formatFileSize(encodedBlob.size)}`);
        } catch (compressErr) {
          console.warn("Client-side audio compression failed, falling back to original source file:", compressErr);
        } finally {
          setCompressionProgress(null);
        }
      }

      const base64Data = await fileToBase64(uploadBlob);
      
      const payload = {
        audioData: base64Data,
        mimeType: uploadMimeType,
        instruction: instruction
      };

      const response = await fetch('/api/transcribe-meeting', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      const responseText = await response.text();
      let result;
      try {
        result = JSON.parse(responseText);
      } catch (parseErr) {
        console.error("Phản hồi không phải định dạng JSON:", responseText);
        throw new Error(`Đã xảy ra lỗi trên máy chủ. Lời phản hồi: ${responseText.slice(0, 150)}...`);
      }

      if (!response.ok) {
        throw new Error(result.error || "Không thể thực hiện phân tích cuộc họp.");
      }
      
      if (!result.transcript) {
        throw new Error("Phản hồi AI thiếu thông tin transcript.");
      }

      // Generate a new meeting record
      const name = selectedFile ? selectedFile.name : `Cuộc họp ${new Date().toLocaleDateString('vi-VN')}`;
      const size = selectedFile ? selectedFile.size : (audioBlob ? audioBlob.size : 0);
      const duration = selectedFile ? undefined : recordingTime;

      const newRecord: MeetingRecord = {
        id: Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
        title: result.summary?.title || name.replace(/\.[^/.]+$/, ""),
        date: new Date().toLocaleString('vi-VN', { 
          year: 'numeric', month: '2-digit', day: '2-digit',
          hour: '2-digit', minute: '2-digit'
        }),
        duration: duration,
        fileSize: size > 0 ? size : undefined,
        audioUrl: audioUrl || undefined,
        transcript: result.transcript,
        summary: {
          title: result.summary?.title || "Biên bản cuộc họp không tên",
          overview: result.summary?.overview || "Không có tóm tắt.",
          decisions: result.summary?.decisions || [],
          actionItems: result.summary?.actionItems || [],
          notes: result.summary?.notes || []
        }
      };

      const updatedRecords = [newRecord, ...records];
      saveRecords(updatedRecords);
      setActiveRecordId(newRecord.id);
      
      // Clean up inputs
      resetRecording();
      setInstruction('');
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "Quá trình chuyển dịch và phân tích cuộc họp thất bại. Vui lòng kiểm tra lại mic/file của bạn và thử lại.");
    } finally {
      setIsLoading(false);
    }
  };

  const activeRecord = records.find(r => r.id === activeRecordId);

  // Copy standard section helper
  const handleCopyText = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSection(label);
    setTimeout(() => setCopiedSection(null), 2000);
  };

  // Delete matching record
  const handleDeleteRecord = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const confirmed = window.confirm("Xác nhận xóa biên bản cuộc họp này?");
    if (confirmed) {
      const updated = records.filter(r => r.id !== id);
      saveRecords(updated);
      if (activeRecordId === id) {
        setActiveRecordId(updated.length > 0 ? updated[0].id : null);
      }
    }
  };

  // Render raw markdown/txt of the summary
  const generateTxtExport = (record: MeetingRecord) => {
    const s = record.summary;
    let text = `==================================================\n`;
    text += `BIÊN BẢN CUỘC HỌP AI: ${s.title.toUpperCase()}\n`;
    text += `Ngày tạo: ${record.date}\n`;
    text += `==================================================\n\n`;
    
    text += `1. TÓM TẮT CHUNG\n`;
    text += `   ${s.overview}\n\n`;
    
    text += `2. CÁC QUYẾT ĐỊNH QUAN TRỌNG\n`;
    s.decisions.forEach((dec, idx) => {
      text += `   [✓] ${dec}\n`;
    });
    if (s.decisions.length === 0) text += `   (Không ghi nhận quyết định cụ thể)\n`;
    text += `\n`;
    
    text += `3. CÁC NHIỆM VỤ TIẾP THEO (ACTION ITEMS)\n`;
    s.actionItems.forEach((act, idx) => {
      text += `   [ ] Đầu việc: ${act.task} | Người chịu trách nhiệm: ${act.assignee}\n`;
    });
    if (s.actionItems.length === 0) text += `   (Không ghi nhận đầu việc nào cụ thể)\n`;
    text += `\n`;
    
    text += `4. GHI CHÚ KHÁC\n`;
    s.notes.forEach((note) => {
      text += `   • ${note}\n`;
    });
    if (s.notes.length === 0) text += `   (Không có ghi chú bổ sung)\n`;
    text += `\n`;
    
    text += `==================================================\n`;
    text += `BẢN GHI ÂM CHỮ CHUYỂN DỊCH CHI TIẾT (TRANSCRIPT)\n`;
    text += `==================================================\n\n`;
    text += record.transcript;
    
    return text;
  };

  const handleDownloadTxt = (record: MeetingRecord) => {
    const textBlob = new Blob([generateTxtExport(record)], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(textBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Bien-Ban-Cuoc-Hop-${record.title.replace(/\s+/g, '-')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Filter local records by searching
  const filteredRecords = records.filter(rec => 
    rec.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    rec.transcript.toLowerCase().includes(searchTerm.toLowerCase()) ||
    rec.summary.overview.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="w-full flex flex-col space-y-8 animate-fade-in">
      
      {/* Top action grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* Left Interactive section for Recording / Uploading */}
        <div className="lg:col-span-7 bg-white border border-slate-200 p-6 md:p-8 rounded-none flex flex-col space-y-6">
          <div className="border-b border-slate-200 pb-4">
            <h2 className="text-sm font-black uppercase tracking-[0.15em] text-indigo-600 flex items-center gap-2">
              <Sparkles className="w-4 h-4 animate-pulse" />
              Tính năng ghi âm & Phân tích thông minh
            </h2>
            <p className="text-xs text-slate-500 mt-1 uppercase font-semibold">
              Ghi âm cuộc nói chuyện trực tiếp hoặc tải lên tệp tin cuộc họp để AI tự động chuyển dịch, tóm tắt.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* Live Recording Panel */}
            <div className={`p-5 border flex flex-col justify-between min-h-[220px] transition-all relative rounded-none ${
              isRecording ? 'border-indigo-500 bg-indigo-50/20' : 'border-slate-200 bg-slate-50/40'
            }`}>
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-3">
                  Cách 1: Ghi âm trực tiếp bằng Micro
                </span>

                {isRecording ? (
                  <div className="flex flex-col items-center justify-center py-4 space-y-3">
                    {/* Live animated equalizer */}
                    <div className="flex items-center space-x-1.5 h-10 select-none">
                      <motion.div animate={{ height: [12, 34, 12] }} transition={{ repeat: Infinity, duration: 1.1 }} className="w-1 bg-indigo-600" />
                      <motion.div animate={{ height: [20, 10, 36, 20] }} transition={{ repeat: Infinity, duration: 0.8 }} className="w-1 bg-indigo-500" />
                      <motion.div animate={{ height: [8, 40, 8] }} transition={{ repeat: Infinity, duration: 0.6 }} className="w-1 bg-violet-600" />
                      <motion.div animate={{ height: [24, 16, 32, 24] }} transition={{ repeat: Infinity, duration: 0.9 }} className="w-1 bg-indigo-600" />
                      <motion.div animate={{ height: [12, 30, 12] }} transition={{ repeat: Infinity, duration: 1.3 }} className="w-1 bg-indigo-500" />
                    </div>
                    
                    <div className="font-mono text-xl font-bold text-slate-900 tracking-wider">
                      {Math.floor(recordingTime / 60).toString().padStart(2, '0')}:
                      {(recordingTime % 60).toString().padStart(2, '0')}
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-600 animate-pulse">
                      Đang lắng nghe cuộc họp...
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-4 space-y-2 text-slate-400">
                    <div className="w-12 h-12 rounded-full border border-slate-200 flex items-center justify-center bg-white">
                      <Mic className="w-6 h-6 text-slate-500" />
                    </div>
                    {audioUrl ? (
                      <div className="text-center">
                        <span className="text-xs font-bold text-emerald-600 uppercase tracking-wider flex items-center justify-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Ghi âm hoàn tất
                        </span>
                        <p className="text-[10px] tracking-tight font-medium text-slate-500 mt-1 font-mono">
                          Thời lượng: {Math.floor(recordingTime / 60).toString().padStart(2, '0')}:{(recordingTime % 60).toString().padStart(2, '0')}
                        </p>
                      </div>
                    ) : (
                      <span className="text-xs font-semibold text-slate-500 uppercase tracking-tight">Sẵn sàng thu âm cuộc họp</span>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-200/50 flex gap-2">
                {isRecording ? (
                  <button
                    onClick={stopRecording}
                    className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold uppercase tracking-wider rounded-none flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    Dừng ghi
                  </button>
                ) : (
                  <div className="w-full flex gap-2">
                    <button
                      onClick={startRecording}
                      disabled={isLoading}
                      className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold uppercase tracking-widest rounded-none flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Mic className="w-3.5 h-3.5" />
                      Ghi âm ngay
                    </button>
                    {audioUrl && (
                      <button
                        onClick={resetRecording}
                        className="py-2.5 px-3 border border-slate-300 hover:bg-slate-100 text-xs font-bold uppercase text-slate-600 rounded-none cursor-pointer"
                        title="Hủy ghi âm"
                      >
                        Thu lại
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Offline File Upload Panel */}
            <div className={`p-5 border flex flex-col justify-between min-h-[220px] transition-all relative rounded-none ${
              selectedFile ? 'border-emerald-500 bg-emerald-50/20' : 'border-slate-200 bg-slate-50/40'
            }`}>
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-3">
                  Cách 2: Tải lên file ghi âm sẵn có
                </span>

                <div className="flex flex-col items-center justify-center py-4 text-center">
                  {selectedFile ? (
                    <div className="space-y-1">
                      <FileAudio className="w-10 h-10 text-emerald-600 mx-auto mb-1" />
                      <div className="text-xs font-bold text-slate-800 line-clamp-1 max-w-[180px] px-1" title={selectedFile.name}>
                        {selectedFile.name}
                      </div>
                      <span className="text-[10px] bg-slate-200/70 text-slate-600 px-1.5 py-0.5 font-mono font-bold uppercase shrink-0">
                        {formatFileSize(selectedFile.size)}
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <label className="w-12 h-12 rounded-full border border-slate-200 flex items-center justify-center bg-white cursor-pointer hover:bg-slate-50 transition-colors mx-auto">
                        <input
                          type="file"
                          accept="audio/*"
                          className="hidden"
                          onChange={handleFileUpload}
                        />
                        <Download className="w-5 h-5 text-slate-500 rotate-180" />
                      </label>
                      <span className="text-xs font-semibold text-slate-500 uppercase tracking-tight block pt-1">
                        Hỗ trợ WAV, MP3, M4A, WEBM...
                      </span>
                      <p className="text-[10px] text-slate-400 font-medium">Nhấp vào icon để chọn file âm thanh</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200/50">
                {selectedFile ? (
                  <button
                    onClick={resetRecording}
                    className="w-full py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold uppercase tracking-wider rounded-none flex items-center justify-center gap-1 cursor-pointer"
                  >
                    Gỡ tệp tệp âm thanh
                  </button>
                ) : (
                  <label className="w-full py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold uppercase tracking-wider rounded-none flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-center">
                    <input
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={handleFileUpload}
                    />
                    Chọn file ghi âm
                  </label>
                )}
              </div>
            </div>

          </div>

          {/* Audio Player Preview */}
          {audioUrl && (
            <div className="bg-slate-900 text-white p-4 border border-slate-800 flex items-center gap-3 rounded-none animate-slide-up">
              <div className="w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center shrink-0">
                <Play className="w-4.5 h-4.5 fill-current text-white shrink-0" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Nghe thử bản ghi</p>
                <audio src={audioUrl} controls className="h-8 w-full block mt-1 dark:invert dark:opacity-80" />
              </div>
            </div>
          )}

          {/* Advanced instruction */}
          <div>
            <label className="block text-xs font-black uppercase tracking-wider text-slate-700 mb-2">
              Chỉ thị tóm tắt đặc biệt (Yêu cầu thêm cho AI)
            </label>
            <div className="relative">
              <textarea
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                placeholder="Ví dụ: 'Hãy ghi chú thêm các mốc chi phí tài chính', 'Tóm tắt theo cấu trúc trang trọng hơn, nhấn mạnh các mốc bàn giao công việc trước thứ Sáu',..."
                className="w-full min-h-[80px] p-3 border border-slate-300 text-xs font-medium placeholder-slate-400 focus:outline-hidden focus:ring-1 focus:ring-indigo-500 rounded-none text-slate-800"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3.5 bg-rose-50 border border-thin border-rose-200 text-rose-800 rounded-none">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="text-xs font-semibold uppercase tracking-wider leading-relaxed">{errorMsg}</div>
            </div>
          )}

          {/* Core Trigger Button */}
          <div>
            <button
              onClick={handleAnalyzeMeeting}
              disabled={isLoading || (!audioBlob && !selectedFile)}
              className="w-full py-5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-base uppercase tracking-widest transition-all relative rounded-none flex items-center justify-center gap-3 border shadow-xs cursor-pointer"
            >
              {isLoading ? (
                <>
                  <RefreshCw className="w-5 h-5 animate-spin" />
                  <span>ĐANG XỬ LÝ AI BIÊN BẢN (1-2 PHÚT)...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-5 h-5 text-yellow-300 fill-current animate-pulse" />
                  <span>DỊCH THÀNH VĂN BẢN & TÓM TẮT BẰNG AI</span>
                </>
              )}
            </button>
            <p className="text-[10px] text-slate-400 mt-2 font-medium text-center uppercase tracking-wide">
              * Toàn bộ quá trình xử lý giọng nói do mô hình siêu đỉnh Gemini 3.5 Flash thực hiện bảo mật qua cổng API.
            </p>
          </div>

        </div>

        {/* Right Side: Meeting History list */}
        <div className="lg:col-span-5 bg-white border border-slate-200 p-6 md:p-8 rounded-none flex flex-col space-y-4">
          <div className="border-b border-slate-200 pb-3">
            <h3 className="text-xs font-black uppercase tracking-[0.15em] text-slate-900">
              Lịch sử cuộc họp ({records.length})
            </h3>
            <p className="text-[10px] text-slate-400 font-semibold uppercase mt-0.5">
              Danh sách biên bản đã phân tích và lưu giữ
            </p>
          </div>

          {/* Search filter input */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm kiếm cuộc họp, biên bản..."
              className="w-full pl-9 pr-3 py-2 border border-slate-200 text-xs rounded-none bg-slate-50 focus:outline-hidden text-slate-800 font-medium"
            />
          </div>

          <div className="flex-grow overflow-y-auto max-h-[360px] space-y-3 pr-1">
            {filteredRecords.length === 0 ? (
              <div className="text-center py-10 text-slate-400 border border-dashed border-slate-200">
                <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <span className="text-xs font-bold uppercase tracking-wider">Chưa có bản ghi cuộc họp</span>
                <p className="text-[10px] text-slate-400 p-2 leading-relaxed">Hãy bắt đầu thu âm hoặc tải lên file âm thanh để AI biến đổi sang dạng biên bản chỉ sau vài phút.</p>
              </div>
            ) : (
              filteredRecords.map((rec) => {
                const isActive = rec.id === activeRecordId;
                return (
                  <div
                    key={rec.id}
                    onClick={() => setActiveRecordId(rec.id)}
                    className={`p-3.5 border text-left cursor-pointer transition-all flex justify-between items-center rounded-none select-none ${
                      isActive 
                        ? 'border-indigo-600 bg-indigo-50/50 border-l-4 border-l-indigo-600' 
                        : 'border-slate-200 hover:border-indigo-300 bg-white'
                    }`}
                  >
                    <div className="min-w-0 pr-3">
                      <div className="font-bold text-xs text-slate-900 truncate uppercase tracking-tight" title={rec.title}>
                        {rec.title}
                      </div>
                      
                      <div className="flex items-center gap-2 mt-1.5 font-mono text-[9px] uppercase tracking-wider text-slate-500 font-bold">
                        <span className="flex items-center gap-0.5">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          {rec.date}
                        </span>
                        {rec.duration !== undefined && (
                          <>
                            <span className="text-slate-300">|</span>
                            <span className="flex items-center gap-0.5 text-indigo-600">
                              <Clock className="w-3 h-3" />
                              {Math.floor(rec.duration / 60).toString().padStart(2, '0')}:
                              {(rec.duration % 60).toString().padStart(2, '0')}
                            </span>
                          </>
                        )}
                        {rec.fileSize !== undefined && (
                          <>
                            <span className="text-slate-300">|</span>
                            <span>{formatFileSize(rec.fileSize)}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={(e) => handleDeleteRecord(rec.id, e)}
                      className="p-1 text-slate-400 hover:text-red-500 hover:bg-slate-100 shrink-0 transition-colors cursor-pointer"
                      title="Xóa biên bản này"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

      </div>

      {/* Loading Steps screen block overlay */}
      <AnimatePresence>
        {isLoading && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 select-none"
          >
            <div className="bg-slate-950 border border-slate-800 text-white w-full max-w-lg p-8 rounded-none text-center flex flex-col items-center space-y-6 shadow-2xl">
              <div className="relative">
                <div className="w-16 h-16 rounded-full border-t-2 border-r-2 border-indigo-500 animate-spin" />
                <Sparkles className="w-6 h-6 text-yellow-300 fill-current absolute top-5 left-5 animate-pulse" />
              </div>

              <div>
                <h3 className="text-sm font-black uppercase tracking-[0.2em] text-slate-100">
                  Phân Tích Thư Ký Trợ Lý AI
                </h3>
                <div className="h-6 mt-3 relative overflow-hidden">
                  {compressionProgress !== null ? (
                    <div className="text-xs font-semibold text-emerald-400 tracking-wider animate-pulse">
                      Đang nén & Tối ưu hóa dung lượng âm thanh: {compressionProgress}%
                    </div>
                  ) : (
                    <div className="text-xs font-semibold text-indigo-400 tracking-wider">
                      {loadingSteps[loadingStep]}
                    </div>
                  )}
                </div>
              </div>

              <div className="w-full bg-slate-800 h-1">
                <motion.div 
                  initial={{ width: "0%" }}
                  animate={{ 
                    width: compressionProgress !== null 
                      ? `${compressionProgress}%`
                      : `${((loadingStep + 1) / loadingSteps.length) * 100}%` 
                  }}
                  transition={{ duration: 0.5 }}
                  className={compressionProgress !== null ? "bg-emerald-500 h-1" : "bg-indigo-600 h-1"} 
                />
              </div>

              <p className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">
                {compressionProgress !== null 
                  ? "Tối ưu hóa để chống vượt dung lượng mạng • Đợi giây lát"
                  : "Quá trình này chỉ mất tối đa 1-2 phút • Vui lòng không đóng trình duyệt"
                }
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Bottom Section: Selected Meeting details rendering */}
      <AnimatePresence mode="wait">
        {activeRecord ? (
          <motion.div
            key={activeRecord.id}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 15 }}
            className="bg-white border border-slate-200 p-6 md:p-8 rounded-none flex flex-col space-y-6"
          >
            {/* Header documentation title block */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5">
              <div>
                <span className="text-[10px] bg-indigo-600 text-white font-black uppercase tracking-[0.2em] px-2.5 py-1">
                  Biên bản cuộc họp chính thức
                </span>
                <h1 className="text-xl md:text-2xl font-black text-slate-900 mt-2 uppercase tracking-wide">
                  {activeRecord.summary.title}
                </h1>
                <p className="text-xs text-slate-500 mt-1 font-mono uppercase font-bold tracking-wider">
                  Đã dịch thuật & Phân tích tối ưu • Thời điểm: {activeRecord.date}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => handleDownloadTxt(activeRecord)}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold uppercase tracking-widest rounded-none flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  Tải Bản Text (.TXT)
                </button>
                <button
                  onClick={() => handleCopyText(generateTxtExport(activeRecord), 'all')}
                  className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold uppercase tracking-widest rounded-none flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {copiedSection === 'all' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 animate-scale-up" />
                      <span>Đã sao chép</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Sao Chép Toàn Bộ</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Structured Contents: Left (Transcription) vs Right (Minutes summary) */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-stretch">
              
              {/* Left hand column: Speech-to-Text transcript */}
              <div className="xl:col-span-5 flex flex-col border border-slate-200 rounded-none bg-slate-50/30 overflow-hidden min-h-[480px]">
                <div className="bg-slate-100 py-3.5 px-4 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-indigo-500" />
                    Văn bản chữ rã băng cuộc họp
                  </h3>
                  <button
                    onClick={() => handleCopyText(activeRecord.transcript, 'transcript')}
                    className="p-1 px-2 border border-slate-200 bg-white hover:bg-slate-50 text-[10px] font-bold text-slate-600 uppercase tracking-widest rounded-none flex items-center gap-1 cursor-pointer"
                  >
                    {copiedSection === 'transcript' ? (
                      <Check className="w-3 h-3 text-emerald-600" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    {copiedSection === 'transcript' ? 'OK' : 'Sao chép rã băng'}
                  </button>
                </div>

                <div className="p-4 flex-grow overflow-y-auto max-h-[500px] font-sans text-xs text-slate-700 leading-relaxed space-y-4 whitespace-pre-line">
                  {activeRecord.transcript}
                </div>
              </div>

              {/* Right hand column: Document summary */}
              <div className="xl:col-span-7 flex flex-col space-y-6 justify-between">
                
                {/* Bento layout document paper */}
                <div className="border border-slate-200 rounded-none p-5 md:p-6 bg-white space-y-6">
                  
                  {/* Overview box */}
                  <div className="border-l-4 border-indigo-600 pl-4">
                    <h4 className="text-[10px] font-black uppercase tracking-wider text-indigo-600">
                      1. Tóm tắt tổng quan cuộc họp
                    </h4>
                    <p className="text-xs text-slate-700 mt-1.5 leading-relaxed font-semibold">
                      {activeRecord.summary.overview}
                    </p>
                  </div>

                  {/* Decisions Box */}
                  <div className="space-y-3">
                    <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      2. Các quyết định chính đã thống nhất
                    </h4>
                    {activeRecord.summary.decisions.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">Không tìm thấy hoặc không ghi nhận quyết định cụ thể.</p>
                    ) : (
                      <ul className="space-y-2.5">
                        {activeRecord.summary.decisions.map((dec, idx) => (
                          <li key={idx} className="text-xs text-slate-800 flex items-start gap-2 leading-relaxed">
                            <span className="w-4.5 h-4.5 bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[9px] flex items-center justify-center shrink-0 mt-0.5">✓</span>
                            <span className="font-medium">{dec}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Action items table */}
                  <div className="space-y-3">
                    <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <ListTodo className="w-4 h-4 text-indigo-500" />
                      3. Các nhiệm vụ & Phân bổ công việc (Action Items)
                    </h4>
                    {activeRecord.summary.actionItems.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">Không có danh sách nhiệm vụ được phân bổ cụ thể.</p>
                    ) : (
                      <div className="border border-slate-200 overflow-hidden divide-y divide-slate-100">
                        {activeRecord.summary.actionItems.map((item, idx) => (
                          <div key={idx} className="flex justify-between items-center p-3 text-xs bg-slate-50/50 hover:bg-slate-50 transition-colors">
                            <div className="flex items-start gap-2.5 pr-4">
                              <CornerDownRight className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                              <span className="font-bold text-slate-800 tracking-tight">{item.task}</span>
                            </div>
                            <span className="text-[10px] bg-indigo-50 border border-indigo-100 text-indigo-700 font-extrabold uppercase px-2 py-0.5 tracking-wider shrink-0">
                              {item.assignee || "Đang phân công"}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Notes & Limitations box */}
                  {activeRecord.summary.notes && activeRecord.summary.notes.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4 text-amber-500" />
                        4. Các ghi chú / Khuyến nghị bổ sung
                      </h4>
                      <ul className="space-y-1.5">
                        {activeRecord.summary.notes.map((note, idx) => (
                          <li key={idx} className="text-xs text-slate-600 leading-relaxed flex items-start gap-1.5">
                            <span className="text-slate-400 font-sans">•</span>
                            <span>{note}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                </div>

              </div>
              
            </div>

          </motion.div>
        ) : (
          <div className="text-center py-16 bg-white border border-slate-200 rounded-none text-slate-400">
            <ClipboardCheck className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <span className="text-sm font-black uppercase tracking-widest text-slate-700 block">Chọn một cuộc họp để hiển thị biên bản</span>
            <p className="text-xs text-slate-400 mt-2 p-2 max-w-md mx-auto leading-relaxed uppercase font-semibold">
              Các biên bản được phân tích tự động bằng AI sẽ nằm ở đây với rã băng chi tiết, mục tiêu, hành động bàn giao công việc tiện sao chép nhanh.
            </p>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
