import { Plus, Trash2 } from 'lucide-react';
import type { EventPhase, MatchEvent } from '../types';
import {
  EVENT_PHASES,
  EVENT_SIDES,
  EVENT_TYPES,
  EVENT_TYPE_LABELS,
  PHASE_LABELS,
  SIDE_LABELS,
} from '../lib/constants';
import { cn, newId } from '../lib/utils';
import { validateEvent } from '../lib/validation';

function numberOrUndefined(raw: string): number | undefined {
  if (raw === '') return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function EventEditor({
  events,
  onChange,
  homeName,
  awayName,
  showErrors,
}: {
  events: MatchEvent[];
  onChange: (events: MatchEvent[]) => void;
  homeName: string;
  awayName: string;
  showErrors: boolean;
}) {
  const addEvent = () => {
    onChange([
      ...events,
      {
        id: newId(),
        type: 'goal',
        side: 'home',
        phase: 'regular',
        minute: undefined,
        description: '',
      },
    ]);
  };

  const updateEvent = (id: string, patch: Partial<MatchEvent>) => {
    onChange(events.map((event) => (event.id === id ? { ...event, ...patch } : event)));
  };

  const removeEvent = (id: string) => {
    onChange(events.filter((event) => event.id !== id));
  };

  const changePhase = (event: MatchEvent, phase: EventPhase) => {
    if (phase === 'penalty_shootout') {
      updateEvent(event.id, {
        phase,
        minute: undefined,
        stoppage: undefined,
        order: event.order ?? events.filter((item) => item.phase === 'penalty_shootout').length + 1,
      });
    } else {
      updateEvent(event.id, { phase, order: undefined });
    }
  };

  const homeLabel = homeName.trim() || '主队';
  const awayLabel = awayName.trim() || '客队';

  return (
    <div className="space-y-3">
      {events.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-paper/30 px-4 py-6 text-center">
          <p className="text-sm text-muted">还没有比赛事件。事件不会根据比分自动生成，全部由你手动记录。</p>
        </div>
      ) : null}

      {events.map((event, index) => {
        const eventError = showErrors ? validateEvent(event) : null;
        const isShootout = event.phase === 'penalty_shootout';
        return (
          <div
            key={event.id}
            className={cn(
              'rounded-2xl border bg-[#fffdf9] p-3.5 transition sm:p-4',
              eventError ? 'border-danger/45 bg-[#fff9f7]' : 'border-line/75',
            )}
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber">
                事件 {String(index + 1).padStart(2, '0')}
              </span>
              <button
                type="button"
                onClick={() => removeEvent(event.id)}
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium text-muted transition hover:bg-danger/5 hover:text-danger"
                aria-label={`删除事件 ${index + 1}`}
              >
                <Trash2 size={13} aria-hidden />
                删除
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block">
                <span className="field-label">阶段</span>
                <select
                  className="field-input"
                  value={event.phase}
                  onChange={(e) => changePhase(event, e.target.value as EventPhase)}
                >
                  {EVENT_PHASES.map((phase) => (
                    <option key={phase} value={phase}>
                      {PHASE_LABELS[phase]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="field-label">事件类型</span>
                <select
                  className="field-input"
                  value={event.type}
                  onChange={(e) => updateEvent(event.id, { type: e.target.value as MatchEvent['type'] })}
                >
                  {EVENT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {EVENT_TYPE_LABELS[type]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="field-label">{isShootout ? '点球序号' : '分钟'}</span>
                {isShootout ? (
                  <input
                    className={cn('field-input', eventError && 'field-input-error')}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={30}
                    placeholder="第几脚"
                    value={event.order ?? ''}
                    aria-invalid={Boolean(eventError)}
                    onChange={(e) => updateEvent(event.id, { order: numberOrUndefined(e.target.value) })}
                  />
                ) : (
                  <input
                    className={cn('field-input', eventError && 'field-input-error')}
                    type="number"
                    inputMode="numeric"
                    min={event.phase === 'extra_time' ? 91 : 1}
                    max={event.phase === 'extra_time' ? 120 : 90}
                    placeholder={event.phase === 'extra_time' ? '91–120' : '1–90'}
                    value={event.minute ?? ''}
                    aria-invalid={Boolean(eventError)}
                    onChange={(e) => updateEvent(event.id, { minute: numberOrUndefined(e.target.value) })}
                  />
                )}
              </label>
              {isShootout ? (
                <div className="flex items-end">
                  <p className="rounded-xl bg-paper/70 px-3 py-2.5 text-xs leading-5 text-muted">
                    点球大战按踢球顺序排列和展示。
                  </p>
                </div>
              ) : (
                <label className="block">
                  <span className="field-label">
                    补时 <span className="font-normal text-muted">可选</span>
                  </span>
                  <input
                    className="field-input"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={30}
                    placeholder="如 45+2 填 2"
                    value={event.stoppage ?? ''}
                    onChange={(e) => updateEvent(event.id, { stoppage: numberOrUndefined(e.target.value) })}
                  />
                </label>
              )}
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[180px_minmax(0,1fr)]">
              <label className="block">
                <span className="field-label">归属球队</span>
                <select
                  className="field-input"
                  value={event.side}
                  onChange={(e) => updateEvent(event.id, { side: e.target.value as MatchEvent['side'] })}
                >
                  {EVENT_SIDES.map((side) => (
                    <option key={side} value={side}>
                      {side === 'home' ? homeLabel : awayLabel}（{SIDE_LABELS[side]}）
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="field-label">
                  描述 <span className="font-normal text-muted">可选</span>
                </span>
                <input
                  className="field-input"
                  type="text"
                  maxLength={300}
                  placeholder="例如：禁区内抽射；黄牌原因；谁换下谁…"
                  value={event.description}
                  onChange={(e) => updateEvent(event.id, { description: e.target.value })}
                />
              </label>
            </div>
            {eventError ? <p className="mt-2 text-xs text-danger">{eventError}</p> : null}
          </div>
        );
      })}

      <button type="button" onClick={addEvent} className="btn-secondary w-full sm:w-auto">
        <Plus size={16} aria-hidden />
        添加比赛事件
      </button>
    </div>
  );
}
