import type { AppSettings, AppState } from '../types';

export const DEFAULT_SETTINGS: AppSettings = {
  defaultView: 'cards',
  defaultCurrency: 'CNY',
  backupReminderDays: 30,
};

export function createDefaultState(): AppState {
  return {
    schemaVersion: 1,
    teams: [],
    teamAliases: [],
    competitions: [],
    venues: [],
    matches: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}
