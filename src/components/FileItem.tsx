import React from 'react';
import { 
  Clock, CheckCircle, XCircle, X, Download, 
  AlertTriangle, Music, Zap, RefreshCw, AudioLines 
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ConversionFile } from '../types';
import { formatDuration, formatFileSize } from '../utils/audioConverter';

interface FileItemProps {
  key?: string;
  item: ConversionFile;
  onRemove: (id: string) => void;
  onConvert: (id: string) => any;
  onCancel: (id: string) => void;
  isConvertingAny: boolean;
}

export function FileItem({ item, onRemove, onConvert, onCancel, isConvertingAny }: FileItemProps) {
  const [audioUrl, setAudioUrl] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (item.status === 'completed' && item.mp3Blob) {
      const url = URL.createObjectURL(item.mp3Blob);
      setAudioUrl(url);
      return () => {
        URL.revokeObjectURL(url);
      };
    } else {
      setAudioUrl(null);
    }
  }, [item.status, item.mp3Blob]);

  const getStatusBadge = () => {
    switch (item.status) {
      case 'pending':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-none text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-600 border border-slate-200">
            <Clock className="w-3 h-3" />
            Chờ xử lý
          </span>
        );
      case 'decoding':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-none text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-100 animate-pulse">
            <AudioLines className="w-3 h-3 animate-bounce" />
            Đăng giải mã...
          </span>
        );
      case 'converting':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-none text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200 animate-pulse">
            <RefreshCw className="w-3 h-3 animate-spin" />
            ĐANG CHUYỂN ĐỔI ({item.progress}%)
          </span>
        );
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-none text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-200">
            <CheckCircle className="w-3 h-3" />
            Hoàn tất
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-none text-[10px] font-bold uppercase tracking-wider bg-rose-50 text-rose-800 border border-rose-200">
            <AlertTriangle className="w-3 h-3" />
            Lỗi
          </span>
        );
      default:
        return null;
    }
  };

  const triggerDownload = () => {
    if (!item.mp3Blob) return;
    const url = URL.createObjectURL(item.mp3Blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = item.name.replace(/\.wav$/i, '') + '.mp3';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      id={`file-item-${item.id}`}
      className={`p-4 md:p-5 border bg-white transition-all duration-300 relative overflow-hidden rounded-none ${
        item.status === 'converting' || item.status === 'decoding'
          ? 'border-indigo-400 bg-indigo-50/10 border-l-4 border-l-indigo-600'
          : item.status === 'completed'
          ? 'border-emerald-200 bg-emerald-50/10 border-l-4 border-l-emerald-500'
          : item.status === 'failed'
          ? 'border-rose-200 bg-rose-50/10 border-l-4 border-l-rose-500'
          : 'border-slate-200 hover:border-indigo-300 hover:shadow-xs'
      }`}
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Left: Info details */}
        <div className="flex items-start gap-4.5 min-w-0 flex-1">
          <div className={`w-11 h-11 shrink-0 font-black text-xs flex flex-col items-center justify-center rounded-none select-none tracking-wider ${
            item.status === 'completed' 
              ? 'bg-emerald-100 text-emerald-800'
              : item.status === 'failed'
              ? 'bg-rose-100 text-rose-800'
              : item.status === 'converting' || item.status === 'decoding'
              ? 'bg-indigo-100 text-indigo-700 animate-pulse'
              : 'bg-slate-100 text-slate-500'
          }`}>
            <span className="text-[10px] leading-tight font-extrabold uppercase">{item.status === 'completed' ? 'MP3' : 'WAV'}</span>
            <div className="w-2.5 h-0.5 bg-current opacity-40 mt-0.5" />
          </div>
          
          <div className="min-w-0 flex-1">
            <h4 className="font-bold text-slate-900 text-sm truncate mr-6" title={item.name}>
              {item.name}
            </h4>
            
            <div className="flex items-center gap-3 mt-1.5 text-[11px] text-slate-500 flex-wrap font-mono uppercase tracking-wider font-medium">
              <span>{formatFileSize(item.size)}</span>
              {item.metadata && (
                <>
                  <span className="w-1.5 h-1.5 bg-slate-200 rotate-45 shrink-0" />
                  <span>{formatDuration(item.metadata.duration)}</span>
                  <span className="w-1.5 h-1.5 bg-slate-200 rotate-45 shrink-0" />
                  <span>{item.metadata.sampleRate / 1000} kHz</span>
                  <span className="w-1.5 h-1.5 bg-slate-200 rotate-45 shrink-0" />
                  <span>{item.metadata.channels === 1 ? 'Mono' : 'Stereo'}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Middle: Badge & dynamic stats */}
        <div className="flex items-center gap-2.5 shrink-0 self-start md:self-center">
          {getStatusBadge()}

          {/* Sizing/speed stats for completed conversion */}
          {item.status === 'completed' && item.mp3Size && (
            <span className="text-xs text-slate-500 flex items-center gap-1.5 font-mono">
              <span className="font-bold text-slate-700">{formatFileSize(item.mp3Size)}</span>
              {item.speedMultiplier && item.speedMultiplier > 0 && (
                <>
                  <span className="w-1.5 h-1.5 bg-slate-300 rotate-45 shrink-0" />
                  <span className="flex items-center gap-0.5 text-amber-600 font-bold" title="Tốc độ xử lý so với thời gian thực">
                    <Zap className="w-3 h-3 text-amber-500 shrink-0" />
                    {item.speedMultiplier.toFixed(0)}x
                  </span>
                </>
              )}
            </span>
          )}
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-2 justify-end shrink-0 select-none">
          {item.status === 'pending' && (
            <button
              type="button"
              id={`convert-btn-${item.id}`}
              disabled={isConvertingAny}
              onClick={() => onConvert(item.id)}
              className={`px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-white bg-indigo-600 hover:bg-indigo-700 rounded-none transition-colors cursor-pointer ${
                isConvertingAny ? 'opacity-50 cursor-not-allowed bg-slate-400' : ''
              }`}
            >
              Chuyển đổi
            </button>
          )}

          {item.status === 'completed' && (
            <button
              type="button"
              id={`download-btn-${item.id}`}
              onClick={triggerDownload}
              className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-white bg-emerald-600 hover:bg-emerald-700 rounded-none transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Tải xuống
            </button>
          )}

          {/* Cancellation button during active encoding */}
          {(item.status === 'converting' || item.status === 'decoding') && (
            <button
              type="button"
              id={`cancel-btn-${item.id}`}
              onClick={() => onCancel(item.id)}
              className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold uppercase tracking-widest text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-none transition-colors cursor-pointer"
            >
              Hủy
            </button>
          )}

          {/* Delete item button */}
          {(item.status === 'pending' || item.status === 'completed' || item.status === 'failed') && (
            <button
              type="button"
              id={`remove-btn-${item.id}`}
              onClick={() => onRemove(item.id)}
              className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              title="Xóa khỏi hàng đợi"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Progress Bar Drawer */}
      <AnimatePresence>
        {(item.status === 'converting' || item.status === 'decoding') && (
          <motion.div
            initial={{ height: 0, marginTop: 0, opacity: 0 }}
            animate={{ height: 'auto', marginTop: 12, opacity: 1 }}
            exit={{ height: 0, marginTop: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden relative">
              <motion.div
                className={`h-full rounded-full transition-all duration-300 ${
                  item.status === 'decoding' 
                    ? 'bg-indigo-400/80 animate-pulse w-[40%]'
                    : 'bg-indigo-600'
                }`}
                style={item.status === 'converting' ? { width: `${item.progress}%` } : undefined}
              />
            </div>
            <div className="flex justify-between items-center text-[10px] text-slate-400 mt-1.5 font-mono">
              <span>
                {item.status === 'decoding' 
                  ? 'Đang phân tích cấu trúc WAV...' 
                  : `Đang mã hóa khung dữ liệu PCM...`}
              </span>
              <span>{item.status === 'converting' && `${item.progress}%`}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Error notification drawer */}
      <AnimatePresence>
        {item.status === 'failed' && item.error && (
          <motion.div
            initial={{ height: 0, marginTop: 0, opacity: 0 }}
            animate={{ height: 'auto', marginTop: 10, opacity: 1 }}
            exit={{ height: 0, marginTop: 0, opacity: 0 }}
            className="overflow-hidden bg-rose-50/50 border border-rose-100 rounded-lg p-2.5"
          >
            <p id={`error-desc-${item.id}`} className="text-xs font-medium text-rose-700/90 leading-normal flex items-start gap-1">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-500" />
              Lỗi: {item.error} (Có thể đây không phải file WAV chuẩn hoặc trình duyệt bị chặn bộ mã hóa.)
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Playback Preview section */}
      <AnimatePresence>
        {audioUrl && (
          <motion.div
            initial={{ height: 0, marginTop: 0, opacity: 0 }}
            animate={{ height: 'auto', marginTop: 14, opacity: 1 }}
            exit={{ height: 0, marginTop: 0, opacity: 0 }}
            className="overflow-hidden border-t border-dashed border-emerald-100 dark:border-emerald-900/10 pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-slate-700"
          >
            <span className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5 font-sans">
              <AudioLines className="w-4 h-4 text-emerald-600 shrink-0" />
              Nghe thử kết quả:
            </span>
            <audio controls src={audioUrl} className="h-8 max-w-full w-full sm:max-w-[320px] text-xs focus:outline-hidden" />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
