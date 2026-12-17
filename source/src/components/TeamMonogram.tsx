import { cn } from '../lib/utils';

const PALETTES = [
  'bg-forest text-paper',
  'bg-amber text-[#1c2a23]',
  'bg-chart-blue text-white',
  'bg-brick text-white',
  'bg-chart-plum text-white',
  'bg-leaf text-white',
  'bg-[#8a7a54] text-paper',
];

function hashText(text: string): number {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  return hash;
}

export function TeamMonogram({
  name,
  size = 'md',
  className,
}: {
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const trimmed = name.trim();
  const first = Array.from(trimmed)[0]?.toUpperCase() || '?';
  const palette = PALETTES[hashText(trimmed || '?') % PALETTES.length];
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-display font-semibold leading-none shadow-[inset_0_0_0_1px_rgba(255,255,255,0.16)]',
        palette,
        size === 'sm' && 'h-7 w-7 text-[12px]',
        size === 'md' && 'h-10 w-10 text-[15px]',
        size === 'lg' && 'h-14 w-14 text-xl',
        size === 'xl' && 'h-24 w-24 text-3xl',
        className,
      )}
    >
      {first}
    </span>
  );
}
