import { useCrestUrl } from '../hooks/useCrestUrl';
import { cn } from '../lib/utils';
import { TeamMonogram } from './TeamMonogram';

const FRAME_SIZES = {
  sm: 'h-7 w-7 p-1',
  md: 'h-10 w-10 p-1.5',
  lg: 'h-14 w-14 p-2',
  xl: 'h-24 w-24 p-3.5',
} as const;

export function TeamCrest({
  crestId,
  previewUrl,
  fallbackName,
  label,
  size = 'md',
  className,
}: {
  crestId?: string;
  /** 未保存的本地预览（如队徽上传弹窗）。 */
  previewUrl?: string;
  fallbackName: string;
  label?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const { url } = useCrestUrl(previewUrl ? undefined : crestId);
  const resolvedUrl = previewUrl || url;
  if (!resolvedUrl) {
    return <TeamMonogram name={fallbackName} size={size} className={className} />;
  }
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#fffdf9] shadow-[inset_0_0_0_1px_rgba(223,213,196,0.9)]',
        FRAME_SIZES[size],
        className,
      )}
    >
      <img
        src={resolvedUrl}
        alt={`${label || fallbackName} 队徽`}
        data-crest-id={previewUrl ? undefined : crestId}
        className="h-full w-full object-contain"
        draggable={false}
      />
    </span>
  );
}
