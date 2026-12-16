import { cn } from '../lib/utils';
import { APP_NAME } from '../lib/constants';

export function LogoMark({
  className,
  tone = 'light',
}: {
  className?: string;
  tone?: 'light' | 'dark';
}) {
  const background = tone === 'dark' ? '#F6F1E7' : '#1E4B38';
  const strokes = tone === 'dark' ? '#1E4B38' : '#F6F1E7';
  return (
    <svg
      viewBox="0 0 48 48"
      role="img"
      aria-label={`${APP_NAME}标志`}
      className={cn('h-10 w-10 shrink-0', className)}
    >
      <rect width="48" height="48" rx="14" fill={background} />
      <path
        d="M10.5 34V21.2l6.8-4 6.7 4V34"
        fill="none"
        stroke={strokes}
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M24 34V14l6.8-4 6.7 4v20"
        fill="none"
        stroke={strokes}
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M9 38h30" stroke="#D99A45" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="30.8" cy="16.4" r="2.1" fill="#D99A45" />
    </svg>
  );
}

export function BrandLockup({
  tone = 'light',
  compact = false,
  className,
}: {
  tone?: 'light' | 'dark';
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <LogoMark tone={tone} />
      <div className="min-w-0">
        <p
          className={cn(
            'font-display text-[22px] font-semibold leading-none tracking-[0.08em]',
            tone === 'dark' ? 'text-paper' : 'text-ink',
          )}
        >
          {APP_NAME}
        </p>
        {!compact ? (
          <p
            className={cn(
              'mt-1.5 text-[10px] font-semibold uppercase tracking-[0.24em]',
              tone === 'dark' ? 'text-paper/45' : 'text-muted',
            )}
          >
            Matchday Notes
          </p>
        ) : null}
      </div>
    </div>
  );
}
