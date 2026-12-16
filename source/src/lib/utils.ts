import type { EventPhase, EventSide, EventType } from '../types';
import { EVENT_TYPE_LABELS, PHASE_LABELS, SIDE_LABELS } from './constants';

export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function normalizeName(value: string): string {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function todayLocalISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return false;
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
}

export function isValidTimeString(value: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(value)) return false;
  const [hours, minutes] = value.split(':').map(Number);
  return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59;
}

export function parseDateOnly(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function formatDateShort(value: string): string {
  if (!isValidDateString(value)) return value;
  const d = parseDateOnly(value);
  return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}`;
}

export function formatDateLong(value: string): string {
  if (!isValidDateString(value)) return value;
  const d = parseDateOnly(value);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAYS[d.getDay()]}`;
}

export function formatDateWithWeekday(value: string): string {
  if (!isValidDateString(value)) return value;
  const d = parseDateOnly(value);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 · ${WEEKDAYS[d.getDay()]}`;
}

export function formatMonthTitle(value: string): string {
  if (!isValidDateString(value)) return value;
  const d = parseDateOnly(value);
  return `${d.getFullYear()}年${d.getMonth() + 1}月`;
}

export function formatDateTime(iso: string | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return `${date.getFullYear()}.${pad2(date.getMonth() + 1)}.${pad2(date.getDate())} ${pad2(
    date.getHours(),
  )}:${pad2(date.getMinutes())}`;
}

export function dateYear(value: string): string {
  return value.slice(0, 4);
}

export function currencyFractionDigits(currency: string): number {
  try {
    return (
      new Intl.NumberFormat('zh-CN', {
        style: 'currency',
        currency: currency.toUpperCase(),
      }).resolvedOptions().maximumFractionDigits ?? 2
    );
  } catch {
    return 2;
  }
}

export function formatMoney(cents: number, currency: string): string {
  try {
    const digits = currencyFractionDigits(currency);
    const amount = digits === 0 ? Math.round(cents / 100) : cents / 100;
    return new Intl.NumberFormat('zh-CN', {
      style: 'currency',
      currency: currency.toUpperCase(),
      maximumFractionDigits: digits,
    }).format(amount);
  } catch {
    return `${currency} ${(cents / 100).toFixed(2)}`;
  }
}

/** 将表单中的金额字符串转为最小货币单位；无法解析时返回 null。 */
export function parseMoneyToCents(value: string, currency: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return Number.NaN;
  const digits = currencyFractionDigits(currency);
  const [whole, frac = ''] = trimmed.split('.');
  if (digits === 0 && frac.replace(/0/g, '') !== '') return Number.NaN;
  if (frac.length > Math.max(digits, 2)) return Number.NaN;
  const roundedFraction = (frac + '0'.repeat(Math.max(digits, 2))).slice(0, Math.max(digits, 2));
  const cents = Number(whole) * 100 + Number(roundedFraction.padEnd(2, '0'));
  return Number.isFinite(cents) ? cents : Number.NaN;
}

export function centsToInput(cents: number | undefined, currency: string): string {
  if (cents === undefined) return '';
  const digits = currencyFractionDigits(currency);
  return digits === 0 ? String(Math.round(cents / 100)) : (cents / 100).toFixed(digits);
}

export function formatEventMinute(minute: number | undefined, stoppage: number | undefined): string {
  if (minute === undefined) return '—';
  return `${minute}${stoppage ? `+${stoppage}` : ''}'`;
}

export function eventTypeLabel(type: EventType): string {
  return EVENT_TYPE_LABELS[type];
}

export function eventSideLabel(side: EventSide): string {
  return SIDE_LABELS[side];
}

export function phaseLabel(phase: EventPhase): string {
  return PHASE_LABELS[phase];
}

export function clampText(value: string, max = 80): string {
  if (value.length <= max) return value;
  return `${value.slice(0, Math.max(0, max - 1))}…`;
}

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function fileStamp(): string {
  const d = new Date();
  return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(
    d.getMinutes(),
  )}`;
}
