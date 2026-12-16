import { useId, useState, type DragEvent } from 'react';
import { Camera, ImagePlus, Trash2 } from 'lucide-react';
import type { PendingPhoto, PhotoMeta } from '../types';
import { usePhotoUrl } from '../hooks/usePhotoUrl';
import { cn } from '../lib/utils';
import { Spinner } from './ui';

function PhotoTile({
  photo,
  pendingUrl,
  onRemove,
}: {
  photo: PhotoMeta;
  pendingUrl?: string;
  onRemove: () => void;
}) {
  const remote = usePhotoUrl(pendingUrl ? undefined : photo.id);
  const url = pendingUrl || remote.url;
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-line/70 bg-paper">
      <div className="aspect-[4/3] w-full">
        {url ? (
          <img
            src={url}
            alt={photo.name}
            className="h-full w-full object-cover"
            loading="lazy"
            draggable={false}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-center text-[10px] text-muted">
            {remote.loading ? (
              <>
                <Spinner className="h-4 w-4" />
                正在读取…
              </>
            ) : (
              <>
                <ImagePlus size={18} aria-hidden />
                {remote.missing ? '照片文件缺失' : '照片待加载'}
              </>
            )}
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`移除照片 ${photo.name}`}
        title="移除照片"
        className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-forest-deep/75 text-paper backdrop-blur transition hover:bg-danger"
      >
        <Trash2 size={13} aria-hidden />
      </button>
      <div className="flex items-center justify-between gap-2 border-t border-line/60 bg-[#fffdf9]/95 px-2.5 py-1.5">
        <span className="truncate text-[10px] text-muted">{photo.name}</span>
        {pendingUrl ? (
          <span className="shrink-0 rounded-full bg-amber-soft px-1.5 py-0.5 text-[9px] font-medium text-[#7a511e]">
            待保存
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function PhotoManager({
  photos,
  pendingPhotos,
  processing,
  errors,
  onAddFiles,
  onRemove,
}: {
  photos: PhotoMeta[];
  pendingPhotos: PendingPhoto[];
  processing: boolean;
  errors: string[];
  onAddFiles: (files: File[]) => void;
  onRemove: (photoId: string) => void;
}) {
  const inputId = useId();
  const [dragging, setDragging] = useState(false);

  const handleFiles = (files: FileList | File[]) => {
    const list = Array.from(files).filter((file) => file.size > 0);
    if (list.length > 0) onAddFiles(list);
  };

  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files?.length) handleFiles(event.dataTransfer.files);
  };

  return (
    <div>
      <input
        id={inputId}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        disabled={processing}
        onChange={(event) => {
          if (event.target.files) handleFiles(event.target.files);
          event.target.value = '';
        }}
      />
      <label
        htmlFor={inputId}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-4 py-7 text-center transition',
          dragging
            ? 'border-forest bg-moss/45'
            : 'border-line bg-paper/30 hover:border-forest/35 hover:bg-paper/50',
          processing && 'cursor-wait opacity-70',
        )}
      >
        <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-moss/70 text-forest">
          {processing ? <Spinner className="h-5 w-5" /> : <Camera size={21} aria-hidden />}
        </span>
        <span className="text-sm font-medium text-ink">
          {processing ? '正在压缩照片…' : '选择或拖入照片'}
        </span>
        <span className="mt-1.5 max-w-sm text-[11px] leading-5 text-muted">
          支持手机相册和桌面拖拽。照片会在浏览器内压缩到最长边 2000px，并去除 EXIF/GPS
          信息后仅保存在此浏览器。
        </span>
      </label>
      {errors.length > 0 ? (
        <div className="mt-3 space-y-1.5 rounded-2xl border border-danger/20 bg-[#fbf0ed] px-3.5 py-3 text-xs leading-5 text-danger">
          {errors.map((error, index) => (
            <p key={`${error}-${index}`}>{error}</p>
          ))}
        </div>
      ) : null}
      {photos.length > 0 ? (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {photos.map((photo) => (
            <PhotoTile
              key={photo.id}
              photo={photo}
              pendingUrl={pendingPhotos.find((item) => item.meta.id === photo.id)?.previewUrl}
              onRemove={() => onRemove(photo.id)}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
