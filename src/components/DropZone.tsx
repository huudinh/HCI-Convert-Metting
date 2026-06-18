import React, { useRef, useState } from 'react';
import { Upload, Music, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface DropZoneProps {
  onFilesSelected: (files: File[]) => void;
}

export function DropZone({ onFilesSelected }: DropZoneProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragActive, setIsDragActive] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setIsDragActive(true);
    } else if (e.type === 'dragleave') {
      setIsDragActive(false);
    }
  };

  const validateAndProcessFiles = (filesList: FileList | null) => {
    if (!filesList) return;
    setErrorMsg(null);
    const selectedFiles: File[] = [];
    const invalidFiles: string[] = [];

    for (let i = 0; i < filesList.length; i++) {
      const file = filesList[i];
      const ext = file.name.split('.').pop()?.toLowerCase();
      // Ensure it is .wav
      if (ext === 'wav' || file.type.includes('audio/wav') || file.type.includes('audio/x-wav')) {
        selectedFiles.push(file);
      } else {
        invalidFiles.push(file.name);
      }
    }

    if (invalidFiles.length > 0) {
      setErrorMsg(`Chỉ hỗ trợ file định dạng WAV. File không hợp lệ: ${invalidFiles.join(', ')}`);
    }

    if (selectedFiles.length > 0) {
      onFilesSelected(selectedFiles);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
    validateAndProcessFiles(e.dataTransfer.files);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    validateAndProcessFiles(e.target.files);
    // Reset file input value so same files can be re-imported if needed
    if (e.target) {
      e.target.value = '';
    }
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  return (
    <div className="w-full">
      <div
        id="dropzone-container"
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        onClick={triggerFileInput}
        className={`relative flex flex-col items-center justify-center w-full h-64 border-2 border-dashed rounded-none cursor-pointer transition-all duration-300 group select-none ${
          isDragActive
            ? 'border-indigo-500 bg-indigo-50/50'
            : 'border-slate-300 bg-white hover:border-indigo-400 hover:bg-slate-50/50'
        }`}
      >
        <input
          id="audio-file-input"
          type="file"
          ref={fileInputRef}
          onChange={handleChange}
          accept=".wav,audio/wav,audio/x-wav"
          multiple
          className="hidden"
        />

        <div className="flex flex-col items-center justify-center pt-8 pb-8 px-6 text-center">
          <motion.div
            initial={{ scale: 1 }}
            animate={isDragActive ? { scale: 1.1 } : { scale: 1 }}
            className={`w-16 h-16 flex items-center justify-center mb-4 transition-colors duration-300 ${
              isDragActive
                ? 'bg-indigo-100 text-indigo-600'
                : 'bg-slate-100 text-slate-400 group-hover:bg-indigo-50 group-hover:text-indigo-600'
            }`}
          >
            <Upload className="w-7 h-7" />
          </motion.div>

          <p className="mb-1 text-base font-bold text-slate-900 uppercase tracking-tight">
            Kéo và thả tệp <span className="text-indigo-600 font-extrabold">WAV</span> vào đây
          </p>
          <p className="mb-4 text-xs uppercase tracking-wider text-slate-400 font-medium">
            Hoặc nhấp để chọn tệp từ máy tính
          </p>

          <button
            type="button"
            id="select-file-btn"
            className="px-6 py-2.5 text-xs font-bold uppercase tracking-widest text-white bg-indigo-600 hover:bg-indigo-700 transition-colors shadow-xs cursor-pointer rounded-none"
            onClick={(e) => {
              e.stopPropagation(); // Avoid triggering double click
              triggerFileInput();
            }}
          >
            Chọn tệp WAV
          </button>
        </div>

        {/* Dynamic background glow on active drag */}
        <AnimatePresence>
          {isDragActive && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.05 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-indigo-600 rounded-none pointer-events-none"
            />
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {errorMsg && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            id="dropzone-error-alert"
            className="flex items-start gap-3 p-4 mt-4 bg-rose-50 border border-thin border-rose-200 text-rose-800 rounded-none font-sans"
          >
            <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" />
            <div className="text-sm font-semibold uppercase tracking-wider">{errorMsg}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
