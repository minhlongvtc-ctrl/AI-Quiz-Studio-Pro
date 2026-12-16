import React, { useEffect, useRef, useState } from 'react';
import {
  ImagePlus,
  RotateCcw,
  RotateCw,
  Trash2,
  GripVertical,
  ArrowUp,
  ArrowDown,
  X
} from 'lucide-react';

export const MAX_IMAGE_PAGES = 100;

/**
 * Xoay file ảnh thực tế bằng HTML Canvas nếu rotation !== 0 trước khi upload lên server
 */
export async function materializeRotatedImageFile(item) {
  const rotation = ((Number(item.rotation) || 0) % 360 + 360) % 360;
  if (rotation === 0) return item.file;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const swap = rotation === 90 || rotation === 270;
        const canvas = document.createElement('canvas');
        canvas.width = swap ? img.naturalHeight : img.naturalWidth;
        canvas.height = swap ? img.naturalWidth : img.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((rotation * Math.PI) / 180);
        ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

        const mime = item.file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        canvas.toBlob(
          (blob) => {
            if (!blob) return resolve(item.file);
            resolve(new File([blob], item.file.name, { type: mime }));
          },
          mime,
          0.92
        );
      } catch {
        resolve(item.file);
      }
    };
    img.onerror = () => resolve(item.file);
    img.src = item.previewUrl;
  });
}

export default function ImagePagePreparer({
  items,
  onChange,
  title = 'Ảnh chụp trang tài liệu / đề thi',
  subtitle = 'Hỗ trợ .jpg, .jpeg, .png, .webp (tối đa 100 trang). Kéo thả đổi thứ tự, xoay 90° hoặc dán ảnh trực tiếp bằng Ctrl+V.',
  disabled = false
}) {
  const inputRef = useRef(null);
  const [dragIndex, setDragIndex] = useState(null);
  const [overIndex, setOverIndex] = useState(null);

  const addFiles = (fileList) => {
    const raw = Array.from(fileList || []).filter((f) =>
      /\.(jpe?g|png|webp)$/i.test(f.name) || /^image\/(jpeg|png|webp)$/i.test(f.type)
    );
    if (raw.length === 0) return;

    const remaining = Math.max(0, MAX_IMAGE_PAGES - items.length);
    const accepted = raw.slice(0, remaining).map((file, idx) => ({
      id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${idx}`,
      file,
      previewUrl: URL.createObjectURL(file),
      rotation: 0
    }));
    if (accepted.length > 0) {
      onChange([...items, ...accepted]);
    }
  };

  // Hỗ trợ Ctrl+V dán ảnh trực tiếp từ clipboard
  useEffect(() => {
    const handlePaste = (e) => {
      if (disabled) return;
      const clipboardItems = Array.from(e.clipboardData?.items || []);
      const imgFiles = clipboardItems
        .filter((ci) => ci.kind === 'file' && /^image\/(jpeg|png|webp)$/i.test(ci.type))
        .map((ci, i) => {
          const f = ci.getAsFile();
          if (!f) return null;
          const ext = f.type === 'image/png' ? '.png' : f.type === 'image/webp' ? '.webp' : '.jpg';
          return new File([f], `anh_dan_${Date.now()}_${i + 1}${ext}`, { type: f.type });
        })
        .filter(Boolean);
      if (imgFiles.length > 0) {
        addFiles(imgFiles);
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  });

  const rotateItem = (id, delta) => {
    onChange(
      items.map((it) =>
        it.id === id ? { ...it, rotation: ((it.rotation || 0) + delta + 360) % 360 } : it
      )
    );
  };

  const removeItem = (id) => {
    const target = items.find((it) => it.id === id);
    if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
    onChange(items.filter((it) => it.id !== id));
  };

  const clearAll = () => {
    items.forEach((it) => {
      if (it.previewUrl) URL.revokeObjectURL(it.previewUrl);
    });
    onChange([]);
  };

  const moveItem = (fromIdx, toIdx) => {
    if (toIdx < 0 || toIdx >= items.length || fromIdx === toIdx) return;
    const next = [...items];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onChange(next);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-extrabold text-slate-800">{title}</div>
          <p className="text-[11px] text-slate-500">{subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-full bg-slate-100 text-[11px] font-bold text-slate-700">
            {items.length} / {MAX_IMAGE_PAGES} trang
          </span>
          {items.length > 0 && !disabled && (
            <button
              type="button"
              onClick={clearAll}
              className="text-[11px] font-bold text-rose-600 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Xóa hết
            </button>
          )}
        </div>
      </div>

      {/* Dropzone */}
      <div
        onClick={() => !disabled && inputRef.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (disabled) return;
          if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files);
        }}
        className={`border-2 border-dashed rounded-2xl p-4 text-center transition ${
          disabled
            ? 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
            : 'border-sky-300 bg-sky-50/40 hover:bg-sky-50 hover:border-[#008080] cursor-pointer'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            addFiles(e.target.files);
            if (inputRef.current) inputRef.current.value = '';
          }}
        />
        <div className="flex items-center justify-center gap-2 text-sm font-bold text-[#0F2429]">
          <ImagePlus className="w-5 h-5 text-[#008080]" />
          <span>Chọn hoặc kéo thả ảnh chụp (.JPG, .JPEG, .PNG, .WEBP)</span>
        </div>
        <div className="text-[11px] text-slate-500 mt-1">
          Có thể chọn nhiều trang liên tiếp hoặc nhấn <strong>Ctrl+V</strong> để dán ảnh chụp màn hình
        </div>
      </div>

      {/* Thumbnail Grid with Drag & Drop + Rotate */}
      {items.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 max-h-[380px] overflow-y-auto pr-1">
          {items.map((item, idx) => (
            <div
              key={item.id}
              draggable={!disabled}
              onDragStart={() => setDragIndex(idx)}
              onDragOver={(e) => {
                e.preventDefault();
                setOverIndex(idx);
              }}
              onDragLeave={() => setOverIndex(null)}
              onDrop={(e) => {
                e.preventDefault();
                if (dragIndex !== null && dragIndex !== idx) {
                  moveItem(dragIndex, idx);
                }
                setDragIndex(null);
                setOverIndex(null);
              }}
              className={`rounded-2xl border bg-white p-2 flex flex-col gap-2 transition ${
                overIndex === idx
                  ? 'border-[#008080] ring-2 ring-[#008080]/30'
                  : 'border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-1 text-[11px] font-black text-slate-700">
                <span className="inline-flex items-center gap-1">
                  <GripVertical className="w-3.5 h-3.5 text-slate-400 cursor-grab" />
                  Trang {idx + 1}
                </span>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => removeItem(item.id)}
                  className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                  title="Xóa trang này"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="relative h-28 w-full rounded-xl bg-slate-100 overflow-hidden flex items-center justify-center">
                <img
                  src={item.previewUrl}
                  alt={`Trang ${idx + 1}`}
                  className="max-h-full max-w-full object-contain transition-transform duration-200"
                  style={{ transform: `rotate(${item.rotation || 0}deg)` }}
                />
              </div>

              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => rotateItem(item.id, -90)}
                    className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                    title="Xoay trái 90°"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => rotateItem(item.id, 90)}
                    className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                    title="Xoay phải 90°"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={disabled || idx === 0}
                    onClick={() => moveItem(idx, idx - 1)}
                    className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-30 cursor-pointer"
                    title="Đưa lên trước"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={disabled || idx === items.length - 1}
                    onClick={() => moveItem(idx, idx + 1)}
                    className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-30 cursor-pointer"
                    title="Đưa xuống sau"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
