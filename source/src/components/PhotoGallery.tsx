import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, ImageOff, X } from 'lucide-react';
import type { PhotoMeta } from '../types';
import { usePhotoUrl } from '../hooks/usePhotoUrl';
import { cn } from '../lib/utils';
import { Spinner } from './ui';

function PhotoTile({
  photo,
  onOpen,
}: {
  photo: PhotoMeta;
  onOpen: () => void;
}) {
  const { url, loading, missing } = usePhotoUrl(photo.id);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative aspect-square overflow-hidden rounded-2xl border border-line/70 bg-paper text-left"
      aria-label={`查看照片 ${photo.name}`}
    >
      {url ? (
        <img
          src={url}
          alt={photo.name}
          loading="lazy"
          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
          draggable={false}
        />
      ) : (
        <span className="flex h-full w-full flex-col items-center justify-center gap-2 text-center text-[11px] text-muted">
          {loading ? <Spinner /> : <ImageOff size={20} aria-hidden />}
          {loading ? '读取照片…' : missing ? '照片文件缺失' : '照片未加载'}
        </span>
      )}
      <span className="pointer-events-none absolute inset-0 bg-forest-deep/0 transition group-hover:bg-forest-deep/15" />
    </button>
  );
}

function Lightbox({
  photos,
  index,
  onClose,
  onIndexChange,
}: {
  photos: PhotoMeta[];
  index: number;
  onClose: () => void;
  onIndexChange: (index: number) => void;
}) {
  const photo = photos[index];
  const { url, loading, missing } = usePhotoUrl(photo?.id);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      else if (event.key === 'ArrowRight') onIndexChange((index + 1) % photos.length);
      else if (event.key === 'ArrowLeft') onIndexChange((index - 1 + photos.length) % photos.length);
    };
    document.addEventListener('keydown', onKeyDown);
    window.setTimeout(() => closeRef.current?.focus(), 20);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [index, onClose, onIndexChange, photos.length]);

  if (!photo) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`照片 ${index + 1} / ${photos.length}`}
      className="fixed inset-0 z-[90] flex flex-col bg-[#0f1f18]/96 text-paper backdrop-blur-sm"
    >
      <div className="flex items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{photo.name}</p>
          <p className="mt-0.5 text-[11px] text-paper/50">
            {index + 1} / {photos.length} · {photo.width} × {photo.height}
          </p>
        </div>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-paper/10 text-paper transition hover:bg-paper/20"
          aria-label="关闭照片查看"
        >
          <X size={20} aria-hidden />
        </button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 pb-4 sm:px-16">
        {url ? (
          <img
            src={url}
            alt={photo.name}
            className="max-h-full max-w-full rounded-2xl object-contain shadow-2xl"
            draggable={false}
          />
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-3xl border border-paper/15 px-8 py-10 text-sm text-paper/65">
            {loading ? <Spinner className="h-5 w-5" /> : <ImageOff size={26} aria-hidden />}
            {loading ? '正在读取照片…' : missing ? '这张照片的原始文件已经缺失' : '照片未加载'}
          </div>
        )}
        {photos.length > 1 ? (
          <>
            <button
              type="button"
              onClick={() => onIndexChange((index - 1 + photos.length) % photos.length)}
              className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-paper/10 text-paper transition hover:bg-paper/20 sm:left-5"
              aria-label="上一张照片"
            >
              <ChevronLeft size={22} aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => onIndexChange((index + 1) % photos.length)}
              className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-paper/10 text-paper transition hover:bg-paper/20 sm:right-5"
              aria-label="下一张照片"
            >
              <ChevronRight size={22} aria-hidden />
            </button>
          </>
        ) : null}
      </div>
      <div className="hidden pb-5 text-center text-[11px] text-paper/35 sm:block">
        使用 ← → 切换照片，按 Esc 关闭
      </div>
    </div>,
    document.body,
  );
}

export function PhotoGallery({
  photos,
  className,
}: {
  photos: PhotoMeta[];
  className?: string;
}) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  return (
    <>
      <div className={cn('grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4', className)}>
        {photos.map((photo, index) => (
          <PhotoTile key={photo.id} photo={photo} onOpen={() => setOpenIndex(index)} />
        ))}
      </div>
      {openIndex !== null ? (
        <Lightbox
          photos={photos}
          index={openIndex}
          onClose={() => setOpenIndex(null)}
          onIndexChange={setOpenIndex}
        />
      ) : null}
    </>
  );
}
