import React from 'react';
import { Sliders, Volume2, ShieldCheck, HelpCircle } from 'lucide-react';
import { ConversionOptions } from '../types';

interface OptionsPanelProps {
  options: ConversionOptions;
  setOptions: React.Dispatch<React.SetStateAction<ConversionOptions>>;
  isConvertingAny: boolean;
}

export function OptionsPanel({ options, setOptions, isConvertingAny }: OptionsPanelProps) {
  const bitrates = [
    { value: 128, label: '128 kbps', description: 'Tiết kiệm dung lượng, phù hợp bài nói, podcast' },
    { value: 192, label: '192 kbps', description: 'Chất lượng tiêu chuẩn, tối ưu tốt nhất' },
    { value: 256, label: '256 kbps', description: 'Chất lượng cao, âm thanh nổi bật' },
    { value: 320, label: '320 kbps', description: 'Chất lượng cao nhất, cực kỳ sắc nét' },
  ];

  const channelModes = [
    { value: 'auto', label: 'Tự động', description: 'Giữ nguyên cấu hình định dạng gốc' },
    { value: 'mono', label: 'Mono', description: 'Trộn các kênh thành 1 (Đơn kênh)' },
    { value: 'stereo', label: 'Stereo', description: 'Sử dụng 2 kênh âm thanh độc lập (Kép)' },
  ];

  const updateBitrate = (val: number) => {
    if (isConvertingAny) return;
    setOptions((prev) => ({ ...prev, bitrate: val }));
  };

  const updateChannelMode = (val: 'auto' | 'mono' | 'stereo') => {
    if (isConvertingAny) return;
    setOptions((prev) => ({ ...prev, channelMode: val }));
  };

  return (
    <div className="w-full bg-slate-900 text-white border-0 rounded-none p-6 mb-6">
      <div className="flex items-center gap-2.5 mb-6 pb-4 border-b border-slate-800">
        <Sliders className="w-5 h-5 text-indigo-400" />
        <h3 className="font-bold text-xs uppercase tracking-[0.2em] text-slate-200">Cấu hình xuất âm thanh MP3</h3>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Bitrate selection */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-indigo-400" />
            Tốc độ truyền dữ liệu (Bitrate)
          </label>
          <div className="space-y-2">
            {bitrates.map((b) => (
              <button
                key={b.value}
                type="button"
                id={`bitrate-${b.value}-btn`}
                disabled={isConvertingAny}
                onClick={() => updateBitrate(b.value)}
                className={`w-full flex items-center justify-between p-3 rounded-none text-left border transition-all duration-200 cursor-pointer ${
                  options.bitrate === b.value
                    ? 'border-indigo-500 bg-indigo-600/10 text-white font-medium'
                    : 'border-slate-800 bg-slate-800/50 text-slate-300 hover:bg-slate-800 hover:border-slate-700'
                } ${isConvertingAny ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider">{b.label}</span>
                  <p className="text-[10px] text-slate-400 font-normal mt-0.5">{b.description}</p>
                </div>
                {options.bitrate === b.value && (
                  <div className="w-2.5 h-2.5 bg-indigo-500 rotate-45" />
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Channels Mode selection */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
            <Volume2 className="w-3.5 h-3.5 text-indigo-400" />
            Kênh âm thanh (Channels)
          </label>
          <div className="space-y-2">
            {channelModes.map((c) => (
              <button
                key={c.value}
                type="button"
                id={`channel-${c.value}-btn`}
                disabled={isConvertingAny}
                onClick={() => updateChannelMode(c.value as any)}
                className={`w-full flex items-center justify-between p-3 rounded-none text-left border transition-all duration-200 cursor-pointer ${
                  options.channelMode === c.value
                    ? 'border-indigo-500 bg-indigo-600/10 text-white font-medium'
                    : 'border-slate-800 bg-slate-800/50 text-slate-300 hover:bg-slate-800 hover:border-slate-700'
                } ${isConvertingAny ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider">{c.label}</span>
                  <p className="text-[10px] text-slate-400 font-normal mt-0.5">{c.description}</p>
                </div>
                {options.channelMode === c.value && (
                  <div className="w-2.5 h-2.5 bg-indigo-500 rotate-45" />
                )}
              </button>
            ))}
          </div>

          {/* Privacy Note */}
          <div className="mt-5 p-3 bg-slate-800/40 border border-slate-800 rounded-none flex items-start gap-2.5 text-xs text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span className="leading-normal">
              <strong>Bảo mật 100% Offline:</strong> Quá trình xử lý âm thanh diễn ra trực tiếp ngay trên trình duyệt của bạn (Web Assembly & Web Worker). File không được gửi lên bất kỳ máy chủ nào!
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
