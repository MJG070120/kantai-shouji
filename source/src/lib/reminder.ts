import type { AppSettings } from '../types';

export interface BackupReminderInfo {
  level: 'never' | 'overdue' | 'ok';
  daysSince: number | null;
  daysUntilDue: number | null;
}

export function getBackupReminder(settings: AppSettings, now = new Date()): BackupReminderInfo {
  if (!settings.lastBackupAt) {
    return { level: 'never', daysSince: null, daysUntilDue: null };
  }
  const last = new Date(settings.lastBackupAt);
  if (Number.isNaN(last.getTime())) {
    return { level: 'never', daysSince: null, daysUntilDue: null };
  }
  const daysSince = Math.max(0, Math.floor((now.getTime() - last.getTime()) / 86_400_000));
  if (daysSince >= settings.backupReminderDays) {
    return { level: 'overdue', daysSince, daysUntilDue: 0 };
  }
  return { level: 'ok', daysSince, daysUntilDue: Math.max(0, settings.backupReminderDays - daysSince) };
}
