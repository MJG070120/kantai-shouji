import {
  useEffect,
  useId,
  useRef,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Inbox,
  Star,
  TriangleAlert,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { RESULT_LABELS } from '../lib/constants';
import type { MatchResult } from '../types';
import { cn } from '../lib/utils';

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  backTo,
  backLabel = '返回',
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  backTo?: string;
  backLabel?: string;
}) {
  return (
    <header className="mb-7">
      {backTo ? (
        <Link
          to={backTo}
          className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted transition hover:text-forest"
        >
          <ArrowLeft size={15} aria-hidden />
          {backLabel}
        </Link>
      ) : null}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          {eyebrow ? <p className="eyebrow mb-2">{eyebrow}</p> : null}
          <h1 className="font-display text-[clamp(1.9rem,3.8vw,2.8rem)] font-semibold leading-[1.12] tracking-[-0.01em] text-ink">
            {title}
          </h1>
          {description ? <p className="mt-3 text-sm leading-6 text-muted sm:text-[15px]">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow ? <p className="eyebrow mb-1.5">{eyebrow}</p> : null}
        <h2 className="font-display text-2xl font-semibold leading-tight text-ink">{title}</h2>
        {description ? <p className="mt-1.5 text-sm leading-6 text-muted">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function StatPill({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-ink/[0.045] px-2.5 py-1 text-[11px] font-medium text-ink-soft">
      <Icon size={13} aria-hidden />
      {children}
    </span>
  );
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  compact = false,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-3xl border border-dashed border-line bg-surface/60 px-6 text-center',
        compact ? 'py-9' : 'py-14',
      )}
    >
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-moss/70 text-forest">
        <Icon size={22} aria-hidden />
      </div>
      <h3 className="font-display text-xl font-semibold text-ink">{title}</h3>
      {description ? <p className="mt-2 max-w-sm text-sm leading-6 text-muted">{description}</p> : null}
      {action ? <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  );
}

export function Alert({
  tone = 'info',
  children,
  action,
}: {
  tone?: 'info' | 'success' | 'warning' | 'danger';
  children: ReactNode;
  action?: ReactNode;
}) {
  const styles = {
    info: 'border-forest/15 bg-moss/35 text-ink-soft',
    success: 'border-leaf/20 bg-[#EAF3EC] text-forest-deep',
    warning: 'border-amber/25 bg-[#FBF1E3] text-[#734a1e]',
    danger: 'border-danger/20 bg-[#FAEDEA] text-danger',
  }[tone];
  return (
    <div className={cn('flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm leading-6', styles)}>
      {tone === 'warning' || tone === 'danger' ? (
        <TriangleAlert size={17} className="mt-0.5 shrink-0" aria-hidden />
      ) : null}
      <div className="min-w-0 flex-1">{children}</div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function FieldError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return <p className="mt-1.5 text-xs leading-5 text-danger">{children}</p>;
}

export function ResultBadge({ result, size = 'sm' }: { result: MatchResult; size?: 'sm' | 'md' }) {
  const tone = {
    win: 'border-leaf/25 bg-[#E8F2EA] text-forest',
    draw: 'border-amber/30 bg-[#FAF0E2] text-[#8a5a1e]',
    loss: 'border-brick/25 bg-[#F8ECE8] text-brick',
  }[result];
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center rounded-full border font-semibold leading-none',
        tone,
        size === 'md' ? 'min-w-8 px-2.5 py-1.5 text-sm' : 'min-w-6 px-2 py-1 text-[11px]',
      )}
    >
      {RESULT_LABELS[result]}
    </span>
  );
}

export function Stars({
  value,
  onChange,
  size = 16,
  label = '个人评分',
}: {
  value: number;
  onChange?: (value: number) => void;
  size?: number;
  label?: string;
}) {
  return (
    <div className="inline-flex items-center gap-1" role={onChange ? 'radiogroup' : 'img'} aria-label={label}>
      {[1, 2, 3, 4, 5].map((star) => {
        const active = star <= value;
        if (!onChange) {
          return (
            <Star
              key={star}
              size={size}
              aria-hidden
              className={active ? 'fill-amber text-amber' : 'text-line'}
              strokeWidth={1.6}
            />
          );
        }
        return (
          <button
            key={star}
            type="button"
            role="radio"
            aria-checked={value === star}
            aria-label={`${star} 星`}
            onClick={() => onChange(star)}
            className="rounded-full p-0.5 transition hover:scale-110"
          >
            <Star
              size={size}
              aria-hidden
              className={active ? 'fill-amber text-amber' : 'text-line hover:text-amber/60'}
              strokeWidth={1.6}
            />
          </button>
        );
      })}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  hideCloseButton = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  hideCloseButton?: boolean;
}) {
  const titleId = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<Element | null>(null);

  useEffect(() => {
    if (!open) return;
    previousFocus.current = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    window.setTimeout(() => closeButtonRef.current?.focus(), 0);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      if (previousFocus.current instanceof HTMLElement) previousFocus.current.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  const maxWidth = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-3xl' }[size];

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-forest-deep/45 p-0 backdrop-blur-sm sm:items-center sm:p-5">
      <button
        type="button"
        aria-label="关闭对话框"
        className="absolute inset-0 cursor-default"
        onClick={onClose}
        tabIndex={-1}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          'relative z-10 max-h-[92vh] w-full overflow-y-auto rounded-t-3xl border border-line bg-surface p-5 shadow-lift sm:rounded-3xl sm:p-6',
          maxWidth,
        )}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="font-display text-2xl font-semibold leading-tight text-ink">
              {title}
            </h2>
            {description ? <p className="mt-2 text-sm leading-6 text-muted">{description}</p> : null}
          </div>
          {!hideCloseButton ? (
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              className="rounded-full p-2 text-muted transition hover:bg-ink/5 hover:text-ink"
              aria-label="关闭"
            >
              <X size={18} aria-hidden />
            </button>
          ) : null}
        </div>
        {children ? <div className="mt-5">{children}</div> : null}
        {footer ? <div className="mt-6 flex flex-wrap justify-end gap-2">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = '确认',
  cancelLabel = '取消',
  tone = 'primary',
  busy = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  busy?: boolean;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={tone === 'danger' ? 'btn-danger' : 'btn-primary'}
            onClick={() => void onConfirm()}
            disabled={busy}
          >
            {busy ? '处理中…' : confirmLabel}
          </button>
        </>
      }
    />
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent',
        className,
      )}
      aria-hidden
    />
  );
}
