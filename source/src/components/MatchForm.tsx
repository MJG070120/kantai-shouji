import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  Camera,
  CircleDot,
  Heart,
  Landmark,
  ListTree,
  Save,
  UserRound,
} from 'lucide-react';
import type { Match, MatchFormValues, PendingPhoto, PhotoMeta } from '../types';
import { useAppStore } from '../store/AppStore';
import {
  CURRENCY_OPTIONS,
  MOOD_SUGGESTIONS,
} from '../lib/constants';
import {
  normalizeName,
  nowIso,
  newId,
  cn,
} from '../lib/utils';
import {
  formValuesFromMatch,
  saveMatchFromForm,
} from '../lib/matchForm';
import {
  emptyFormValues,
  moneyInputPlaceholder,
  validateMatchForm,
  type FormErrors,
} from '../lib/validation';
import { resolveExistingTeam } from '../lib/teams';
import { processImage } from '../lib/photos';
import { putPhotoBlobs } from '../lib/db';
import { Alert, FieldError, Spinner, Stars } from './ui';
import { EventEditor } from './EventEditor';
import { PhotoManager } from './PhotoManager';

function Section({
  id,
  icon: Icon,
  title,
  description,
  children,
}: {
  id: string;
  icon: typeof CalendarDays;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="card scroll-mt-28 p-5 sm:p-6" aria-labelledby={`${id}-title`}>
      <div className="mb-5 flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-moss/70 text-forest">
          <Icon size={19} aria-hidden />
        </span>
        <div>
          <h2 id={`${id}-title`} className="font-display text-[22px] font-semibold leading-tight text-ink">
            {title}
          </h2>
          {description ? <p className="mt-1.5 text-xs leading-5 text-muted">{description}</p> : null}
        </div>
      </div>
      {children}
    </section>
  );
}

function CheckLine({
  checked,
  onChange,
  children,
  hint,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line/70 bg-paper/25 px-3 py-2.5 transition hover:border-forest/25">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 rounded border-line accent-forest"
      />
      <span>
        <span className="block text-sm text-ink">{children}</span>
        {hint ? <span className="mt-0.5 block text-[11px] leading-5 text-muted">{hint}</span> : null}
      </span>
    </label>
  );
}

function TeamField({
  label,
  value,
  onChange,
  error,
  listId,
  placeholder,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  listId: string;
  placeholder: string;
  hint?: ReactNode;
}) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      <input
        className={cn('field-input', error && 'field-input-error')}
        list={listId}
        value={value}
        maxLength={100}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        onChange={(event) => onChange(event.target.value)}
      />
      <FieldError>{error}</FieldError>
      {hint ? <p className="mt-1.5 text-[11px] leading-5 text-forest">{hint}</p> : null}
    </label>
  );
}

export function MatchForm({ existing }: { existing?: Match }) {
  const { state, setState } = useAppStore();
  const navigate = useNavigate();
  const [values, setValues] = useState<MatchFormValues>(() =>
    existing ? formValuesFromMatch(state, existing) : emptyFormValues(state.settings.defaultCurrency),
  );
  const [errors, setErrors] = useState<FormErrors>({});
  const [attempted, setAttempted] = useState(false);
  const [pendingPhotos, setPendingPhotos] = useState<PendingPhoto[]>([]);
  const [processingPhotos, setProcessingPhotos] = useState(false);
  const [photoErrors, setPhotoErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const pendingRef = useRef<PendingPhoto[]>([]);
  pendingRef.current = pendingPhotos;

  useEffect(() => {
    return () => {
      for (const pending of pendingRef.current) URL.revokeObjectURL(pending.previewUrl);
    };
  }, []);

  const patch = (next: Partial<MatchFormValues>) => {
    setValues((prev) => ({ ...prev, ...next }));
    setErrors((prev) => {
      const copy = { ...prev };
      for (const key of Object.keys(next)) delete copy[key as keyof FormErrors];
      return copy;
    });
    setFormError(null);
  };

  const fieldErrorCount = Object.keys(errors).length;
  const homeDisplay = values.homeTeamName.trim() || '主队';
  const awayDisplay = values.awayTeamName.trim() || '客队';
  const homeResolved = values.homeTeamName.trim()
    ? resolveExistingTeam(state, values.homeTeamName)
    : undefined;
  const awayResolved = values.awayTeamName.trim()
    ? resolveExistingTeam(state, values.awayTeamName)
    : undefined;
  const homeAliasHint =
    homeResolved?.matchedBy === 'alias'
      ? `已识别为「${homeResolved.team.name}」的曾用名，统计时归入该球队。`
      : undefined;
  const awayAliasHint =
    awayResolved?.matchedBy === 'alias'
      ? `已识别为「${awayResolved.team.name}」的曾用名，统计时归入该球队。`
      : undefined;
  const currencyOptions = CURRENCY_OPTIONS.some((item) => item.code === values.currency.toUpperCase())
    ? CURRENCY_OPTIONS
    : [{ code: values.currency.toUpperCase(), label: values.currency.toUpperCase() }, ...CURRENCY_OPTIONS];

  const handleVenueNameChange = (name: string) => {
    const found = name.trim()
      ? state.venues.find((venue) => normalizeName(venue.name) === normalizeName(name) && venue.name.trim())
      : undefined;
    if (found) {
      patch({
        venueName: name,
        venueCity: found.city,
        venueCountry: found.country,
        latitude: found.latitude === undefined ? '' : String(found.latitude),
        longitude: found.longitude === undefined ? '' : String(found.longitude),
      });
    } else {
      patch({ venueName: name });
    }
  };

  const handleAddFiles = async (files: File[]) => {
    setProcessingPhotos(true);
    setPhotoErrors([]);
    const addedPending: PendingPhoto[] = [];
    const addedMeta: PhotoMeta[] = [];
    const failures: string[] = [];
    for (const file of files) {
      try {
        const processed = await processImage(file);
        const baseName = file.name.replace(/\.[^.]+$/, '') || '照片';
        const meta = {
          id: newId(),
          name: `${baseName}.jpg`,
          type: processed.blob.type || 'image/jpeg',
          width: processed.width,
          height: processed.height,
          size: processed.blob.size,
          createdAt: nowIso(),
        };
        addedMeta.push(meta);
        addedPending.push({
          meta,
          blob: processed.blob,
          previewUrl: URL.createObjectURL(processed.blob),
        });
      } catch (error) {
        failures.push(
          `${file.name}：${error instanceof Error ? error.message : '无法处理这张图片'}`,
        );
      }
    }
    if (addedPending.length > 0) {
      setPendingPhotos((prev) => [...prev, ...addedPending]);
      setValues((prev) => ({ ...prev, photos: [...prev.photos, ...addedMeta] }));
    }
    setPhotoErrors(failures);
    setProcessingPhotos(false);
  };

  const handleRemovePhoto = (photoId: string) => {
    const pending = pendingPhotos.find((item) => item.meta.id === photoId);
    if (pending) {
      URL.revokeObjectURL(pending.previewUrl);
      setPendingPhotos((prev) => prev.filter((item) => item.meta.id !== photoId));
    }
    setValues((prev) => ({ ...prev, photos: prev.photos.filter((photo) => photo.id !== photoId) }));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const validation = validateMatchForm(values, state);
    setErrors(validation);
    setAttempted(true);
    if (Object.keys(validation).length > 0) {
      window.setTimeout(() => {
        const firstInvalid = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
        firstInvalid?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        firstInvalid?.focus({ preventScroll: true });
      }, 60);
      return;
    }
    setSaving(true);
    try {
      if (pendingPhotos.length > 0) {
        await putPhotoBlobs(pendingPhotos.map((item) => ({ id: item.meta.id, blob: item.blob })));
      }
      const result = saveMatchFromForm(state, values, existing);
      setState(result.state);
      navigate(`/matches/${result.matchId}`);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : '保存失败，请重试');
      setSaving(false);
    }
  };

  const cancelTo = existing ? `/matches/${existing.id}` : '/matches';
  const ratingValue = values.personalRating ? Number(values.personalRating) : 0;

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-5">
      <datalist id="team-options">
        {state.teams.flatMap((team) => [
          <option key={`team-${team.id}`} value={team.name} />,
          ...state.teamAliases
            .filter((alias) => alias.teamId === team.id)
            .map((alias) => (
              <option key={alias.id} value={alias.alias}>
                {team.name} 的曾用名
              </option>
            )),
        ])}
      </datalist>
      <datalist id="competition-options">
        {state.competitions.map((competition) => (
          <option key={competition.id} value={competition.name} />
        ))}
      </datalist>
      <datalist id="venue-options">
        {state.venues
          .filter((venue) => venue.name.trim())
          .map((venue) => (
            <option key={venue.id} value={venue.name}>
              {[venue.city, venue.country].filter(Boolean).join('，')}
            </option>
          ))}
      </datalist>
      <datalist id="weather-options">
        {['晴', '多云', '阴', '小雨', '大雨', '雪', '大风', '闷热', '寒冷'].map((weather) => (
          <option key={weather} value={weather} />
        ))}
      </datalist>

      {attempted && fieldErrorCount > 0 ? (
        <Alert tone="danger">
          还有 {fieldErrorCount} 项需要修正。请检查下方标红的字段，修改后再保存。
        </Alert>
      ) : null}
      {formError ? <Alert tone="danger">{formError}</Alert> : null}

      <Section
        id="basic"
        icon={CalendarDays}
        title="基本信息"
        description="只记录你亲自到场的比赛。日期和开球时间按比赛当地日期填写。"
      >
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="chip border-leaf/25 bg-[#E8F2EA] text-forest">
            <CircleDot size={12} aria-hidden />
            现场观赛
          </span>
          <span className="text-[11px] text-muted">本工具只保存现场记录，不支持填写“未到场”。</span>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="field-label">比赛日期 *</span>
            <input
              className={cn('field-input', errors.date && 'field-input-error')}
              type="date"
              required
              value={values.date}
              aria-invalid={Boolean(errors.date)}
              onChange={(event) => patch({ date: event.target.value })}
            />
            <FieldError>{errors.date}</FieldError>
          </label>
          <label className="block">
            <span className="field-label">
              开球时间 <span className="font-normal text-muted">可选</span>
            </span>
            <input
              className={cn('field-input', errors.kickoffTime && 'field-input-error')}
              type="time"
              value={values.kickoffTime}
              aria-invalid={Boolean(errors.kickoffTime)}
              onChange={(event) => patch({ kickoffTime: event.target.value })}
            />
            <FieldError>{errors.kickoffTime}</FieldError>
          </label>
          <label className="block">
            <span className="field-label">
              赛事 / 联赛 <span className="font-normal text-muted">可选</span>
            </span>
            <input
              className={cn('field-input', errors.competitionName && 'field-input-error')}
              list="competition-options"
              value={values.competitionName}
              maxLength={100}
              placeholder="例如：英超、中超、欧冠"
              aria-invalid={Boolean(errors.competitionName)}
              onChange={(event) => patch({ competitionName: event.target.value })}
            />
            <FieldError>{errors.competitionName}</FieldError>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="field-label">
                赛季 <span className="font-normal text-muted">可选</span>
              </span>
              <input
                className={cn('field-input', errors.season && 'field-input-error')}
                value={values.season}
                maxLength={60}
                placeholder="2025/26"
                aria-invalid={Boolean(errors.season)}
                onChange={(event) => patch({ season: event.target.value })}
              />
              <FieldError>{errors.season}</FieldError>
            </label>
            <label className="block">
              <span className="field-label">
                轮次 <span className="font-normal text-muted">可选</span>
              </span>
              <input
                className={cn('field-input', errors.round && 'field-input-error')}
                value={values.round}
                maxLength={60}
                placeholder="第 12 轮"
                aria-invalid={Boolean(errors.round)}
                onChange={(event) => patch({ round: event.target.value })}
              />
              <FieldError>{errors.round}</FieldError>
            </label>
          </div>
          <TeamField
            label="主队 *"
            value={values.homeTeamName}
            onChange={(value) => patch({ homeTeamName: value })}
            error={errors.homeTeamName}
            listId="team-options"
            placeholder="输入或选择球队"
            hint={homeAliasHint}
          />
          <TeamField
            label="客队 *"
            value={values.awayTeamName}
            onChange={(value) => patch({ awayTeamName: value })}
            error={errors.awayTeamName}
            listId="team-options"
            placeholder="输入或选择球队"
            hint={awayAliasHint}
          />
          <p className="text-[11px] leading-5 text-muted sm:col-span-2">
            同一支球队不同年份使用过不同名称？可在「设置 → 球队名称」中合并球队或添加曾用名；录入时直接输入曾用名，也会归入该球队。
          </p>
          <fieldset className="sm:col-span-2">
            <legend className="field-label">我支持的球队</legend>
            <div className="flex flex-wrap items-center gap-2">
              {[
                { value: '', label: '不设置（中立观赛）' },
                { value: 'home', label: homeDisplay },
                { value: 'away', label: awayDisplay },
              ].map((option) => {
                const active = values.supportedSide === option.value;
                return (
                  <button
                    key={option.value || 'none'}
                    type="button"
                    aria-pressed={active}
                    onClick={() => patch({ supportedSide: option.value as MatchFormValues['supportedSide'] })}
                    className={cn(
                      'rounded-full border px-3.5 py-2 text-xs font-medium transition',
                      active
                        ? 'border-forest bg-forest text-paper'
                        : 'border-line bg-surface text-ink-soft hover:border-forest/30',
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] leading-5 text-muted">
              胜平负统计只参考这里选择的球队；不设置时这场比赛不计入胜平负。
            </p>
          </fieldset>
        </div>
      </Section>

      <Section
        id="score"
        icon={CircleDot}
        title="比分"
        description="全场比分包含加时进球，但不包含点球大战比分。没有比分可留空，之后会进入待补全。"
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
          <label className="block">
            <span className="field-label">{homeDisplay} 全场</span>
            <input
              className={cn('field-input', errors.homeScore && 'field-input-error')}
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              placeholder="—"
              value={values.homeScore}
              aria-invalid={Boolean(errors.homeScore)}
              onChange={(event) => patch({ homeScore: event.target.value })}
            />
            <FieldError>{errors.homeScore}</FieldError>
          </label>
          <label className="block">
            <span className="field-label">{awayDisplay} 全场</span>
            <input
              className={cn('field-input', errors.awayScore && 'field-input-error')}
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              placeholder="—"
              value={values.awayScore}
              aria-invalid={Boolean(errors.awayScore)}
              onChange={(event) => patch({ awayScore: event.target.value })}
            />
            <FieldError>{errors.awayScore}</FieldError>
          </label>
          <label className="block">
            <span className="field-label">{homeDisplay} 半场</span>
            <input
              className={cn('field-input', errors.homeHalfScore && 'field-input-error')}
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              placeholder="—"
              value={values.homeHalfScore}
              aria-invalid={Boolean(errors.homeHalfScore)}
              onChange={(event) => patch({ homeHalfScore: event.target.value })}
            />
            <FieldError>{errors.homeHalfScore}</FieldError>
          </label>
          <label className="block">
            <span className="field-label">{awayDisplay} 半场</span>
            <input
              className={cn('field-input', errors.awayHalfScore && 'field-input-error')}
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              placeholder="—"
              value={values.awayHalfScore}
              aria-invalid={Boolean(errors.awayHalfScore)}
              onChange={(event) => patch({ awayHalfScore: event.target.value })}
            />
            <FieldError>{errors.awayHalfScore}</FieldError>
          </label>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <CheckLine
            checked={values.wentExtraTime}
            onChange={(checked) =>
              patch(
                checked
                  ? { wentExtraTime: true }
                  : {
                      wentExtraTime: false,
                      wentPenalties: false,
                      homePenaltyScore: '',
                      awayPenaltyScore: '',
                    },
              )
            }
          >
            进行了加时赛
          </CheckLine>
          <CheckLine
            checked={values.wentPenalties}
            onChange={(checked) =>
              patch(
                checked
                  ? { wentPenalties: true, wentExtraTime: true }
                  : { wentPenalties: false, homePenaltyScore: '', awayPenaltyScore: '' },
              )
            }
          >
            进入点球大战
          </CheckLine>
        </div>
        {errors.wentPenalties ? <FieldError>{errors.wentPenalties}</FieldError> : null}
        {values.wentPenalties ? (
          <div className="mt-4 rounded-2xl border border-amber/25 bg-[#fbf2e6] p-4">
            <p className="mb-3 text-xs font-medium text-[#7a511e]">点球大战比分（不计入全场比分与胜平负）</p>
            <div className="grid grid-cols-2 gap-4">
              <label className="block">
                <span className="field-label">{homeDisplay}</span>
                <input
                  className={cn('field-input', errors.homePenaltyScore && 'field-input-error')}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={values.homePenaltyScore}
                  aria-invalid={Boolean(errors.homePenaltyScore)}
                  onChange={(event) => patch({ homePenaltyScore: event.target.value })}
                />
                <FieldError>{errors.homePenaltyScore}</FieldError>
              </label>
              <label className="block">
                <span className="field-label">{awayDisplay}</span>
                <input
                  className={cn('field-input', errors.awayPenaltyScore && 'field-input-error')}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={values.awayPenaltyScore}
                  aria-invalid={Boolean(errors.awayPenaltyScore)}
                  onChange={(event) => patch({ awayPenaltyScore: event.target.value })}
                />
                <FieldError>{errors.awayPenaltyScore}</FieldError>
              </label>
            </div>
          </div>
        ) : null}
      </Section>

      <Section
        id="venue"
        icon={Landmark}
        title="球场"
        description="选择已有球场会自动带入城市、国家和坐标。不知道球场名也可以填写城市，之后再补全球场名。"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="field-label">
              球场名称 <span className="font-normal text-muted">可选</span>
            </span>
            <input
              className={cn('field-input', errors.venueName && 'field-input-error')}
              list="venue-options"
              value={values.venueName}
              maxLength={100}
              placeholder="输入或选择球场"
              aria-invalid={Boolean(errors.venueName)}
              onChange={(event) => handleVenueNameChange(event.target.value)}
            />
            <FieldError>{errors.venueName}</FieldError>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="field-label">
                城市 <span className="font-normal text-muted">可选</span>
              </span>
              <input
                className={cn('field-input', errors.venueCity && 'field-input-error')}
                value={values.venueCity}
                maxLength={80}
                placeholder="例如：伦敦"
                aria-invalid={Boolean(errors.venueCity)}
                onChange={(event) => patch({ venueCity: event.target.value })}
              />
              <FieldError>{errors.venueCity}</FieldError>
            </label>
            <label className="block">
              <span className="field-label">
                国家/地区 <span className="font-normal text-muted">可选</span>
              </span>
              <input
                className={cn('field-input', errors.venueCountry && 'field-input-error')}
                value={values.venueCountry}
                maxLength={80}
                placeholder="例如：英国"
                aria-invalid={Boolean(errors.venueCountry)}
                onChange={(event) => patch({ venueCountry: event.target.value })}
              />
              <FieldError>{errors.venueCountry}</FieldError>
            </label>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <CheckLine
            checked={values.isNeutralVenue}
            onChange={(checked) => patch({ isNeutralVenue: checked })}
            hint="例如在第三方球场举办的中立场比赛。"
          >
            中立场地
          </CheckLine>
          <label className="block">
            <span className="field-label">
              座位区域 <span className="font-normal text-muted">可选</span>
            </span>
            <input
              className={cn('field-input', errors.seatArea && 'field-input-error')}
              value={values.seatArea}
              maxLength={80}
              placeholder="例如：北看台 207 区"
              aria-invalid={Boolean(errors.seatArea)}
              onChange={(event) => patch({ seatArea: event.target.value })}
            />
            <FieldError>{errors.seatArea}</FieldError>
          </label>
        </div>
        <details className="mt-4 rounded-2xl border border-line/70 bg-paper/25 px-4 py-3">
          <summary className="cursor-pointer text-xs font-medium text-ink-soft">
            球场坐标（可选，本版本不显示地图）
          </summary>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="field-label">纬度</span>
              <input
                className={cn('field-input', errors.latitude && 'field-input-error')}
                type="number"
                step="any"
                inputMode="decimal"
                placeholder="例如 51.5549"
                value={values.latitude}
                aria-invalid={Boolean(errors.latitude)}
                onChange={(event) => patch({ latitude: event.target.value })}
              />
              <FieldError>{errors.latitude}</FieldError>
            </label>
            <label className="block">
              <span className="field-label">经度</span>
              <input
                className={cn('field-input', errors.longitude && 'field-input-error')}
                type="number"
                step="any"
                inputMode="decimal"
                placeholder="例如 -0.1084"
                value={values.longitude}
                aria-invalid={Boolean(errors.longitude)}
                onChange={(event) => patch({ longitude: event.target.value })}
              />
              <FieldError>{errors.longitude}</FieldError>
            </label>
          </div>
        </details>
      </Section>

      <Section id="experience" icon={Heart} title="个人体验" description="票价、座位、天气、伙伴和心情，只属于这一次到场。">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="field-label">
              天气 <span className="font-normal text-muted">可选</span>
            </span>
            <input
              className={cn('field-input', errors.weather && 'field-input-error')}
              list="weather-options"
              value={values.weather}
              maxLength={80}
              placeholder="例如：小雨转晴"
              aria-invalid={Boolean(errors.weather)}
              onChange={(event) => patch({ weather: event.target.value })}
            />
            <FieldError>{errors.weather}</FieldError>
          </label>
          <label className="block">
            <span className="field-label">
              观赛伙伴 <span className="font-normal text-muted">可选</span>
            </span>
            <input
              className={cn('field-input', errors.companions && 'field-input-error')}
              value={values.companions}
              maxLength={120}
              placeholder="和谁一起看的球"
              aria-invalid={Boolean(errors.companions)}
              onChange={(event) => patch({ companions: event.target.value })}
            />
            <FieldError>{errors.companions}</FieldError>
          </label>
          <div className="block">
            <label htmlFor="ticket-price" className="field-label">
              票价 <span className="font-normal text-muted">可选</span>
            </label>
            <div className="flex gap-2">
              <input
                id="ticket-price"
                className={cn('field-input min-w-0 flex-1', errors.ticketPrice && 'field-input-error')}
                type="text"
                inputMode="decimal"
                placeholder={moneyInputPlaceholder(values.currency)}
                value={values.ticketPrice}
                aria-invalid={Boolean(errors.ticketPrice)}
                onChange={(event) => patch({ ticketPrice: event.target.value })}
              />
              <select
                className={cn('field-input w-28 shrink-0 sm:w-32', errors.currency && 'field-input-error')}
                aria-label="货币"
                value={values.currency}
                onChange={(event) => patch({ currency: event.target.value })}
              >
                {currencyOptions.map((option) => (
                  <option key={option.code} value={option.code}>
                    {option.code}
                  </option>
                ))}
              </select>
            </div>
            <FieldError>{errors.ticketPrice || errors.currency}</FieldError>
          </div>
          <div>
            <span className="field-label">个人评分</span>
            <div className="flex min-h-[46px] flex-wrap items-center gap-2">
              <Stars
                value={ratingValue}
                size={22}
                onChange={(star) =>
                  patch({ personalRating: values.personalRating === String(star) ? '' : String(star) })
                }
              />
              {ratingValue > 0 ? (
                <button
                  type="button"
                  className="text-[11px] text-muted underline-offset-2 hover:text-danger hover:underline"
                  onClick={() => patch({ personalRating: '' })}
                >
                  清除
                </button>
              ) : (
                <span className="text-[11px] text-muted">点星星评分（1–5 星）</span>
              )}
            </div>
            <FieldError>{errors.personalRating}</FieldError>
          </div>
          <div className="sm:col-span-2">
            <label className="block">
              <span className="field-label">
                心情 <span className="font-normal text-muted">可选</span>
              </span>
              <input
                className={cn('field-input', errors.mood && 'field-input-error')}
                value={values.mood}
                maxLength={40}
                placeholder="选一个词，或者写下自己的感受"
                aria-invalid={Boolean(errors.mood)}
                onChange={(event) => patch({ mood: event.target.value })}
              />
              <FieldError>{errors.mood}</FieldError>
            </label>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {MOOD_SUGGESTIONS.map((mood) => (
                <button
                  key={mood}
                  type="button"
                  onClick={() => patch({ mood: values.mood === mood ? '' : mood })}
                  className={cn(
                    'rounded-full border px-2.5 py-1 text-[11px] transition',
                    values.mood === mood
                      ? 'border-amber bg-amber-soft text-[#6b4516]'
                      : 'border-line/80 bg-surface text-ink-soft hover:border-amber/40',
                  )}
                >
                  {mood}
                </button>
              ))}
            </div>
          </div>
          <label className="block sm:col-span-2">
            <span className="field-label">
              备注 <span className="font-normal text-muted">可选</span>
            </span>
            <textarea
              className={cn('field-input min-h-28 resize-y', errors.notes && 'field-input-error')}
              value={values.notes}
              maxLength={10_000}
              rows={4}
              placeholder="关于这场比赛，想记住什么？"
              aria-invalid={Boolean(errors.notes)}
              onChange={(event) => patch({ notes: event.target.value })}
            />
            <div className="mt-1.5 flex items-center justify-between gap-3">
              <FieldError>{errors.notes}</FieldError>
              <span className="ml-auto text-[10px] text-muted">{values.notes.length}/10000</span>
            </div>
          </label>
        </div>
      </Section>

      <Section
        id="events"
        icon={ListTree}
        title="比赛事件"
        description="按实际发生的时间记录进球、红黄牌、换人等事件，球员姓名会用于射手榜和红牌统计。点球大战单独按踢球序号记录。"
      >
        <EventEditor
          events={values.events}
          onChange={(events) => patch({ events })}
          homeName={values.homeTeamName}
          awayName={values.awayTeamName}
          showErrors={attempted}
        />
        {errors.events ? <FieldError>{errors.events}</FieldError> : null}
      </Section>

      <Section
        id="photos"
        icon={Camera}
        title="照片"
        description="最多保留 2000px 长边的压缩照片；照片保存在本地 IndexedDB 中。"
      >
        <PhotoManager
          photos={values.photos}
          pendingPhotos={pendingPhotos}
          processing={processingPhotos}
          errors={photoErrors}
          onAddFiles={(files) => void handleAddFiles(files)}
          onRemove={handleRemovePhoto}
        />
      </Section>

      <div>
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface/95 p-3 shadow-lift backdrop-blur sm:p-4">
          <div className="hidden min-w-0 items-center gap-2 text-[11px] leading-5 text-muted sm:flex">
            <UserRound size={15} className="shrink-0 text-forest" aria-hidden />
            <span>仅保存在当前浏览器。记得定期在设置中导出 JSON 备份。</span>
          </div>
          <div className="flex flex-1 items-center justify-end gap-2 sm:flex-none">
            <Link to={cancelTo} className="btn-secondary">
              取消
            </Link>
            <button type="submit" className="btn-primary" disabled={saving || processingPhotos}>
              {saving ? <Spinner /> : <Save size={16} aria-hidden />}
              {saving ? '正在保存…' : processingPhotos ? '等待照片处理…' : existing ? '保存修改' : '保存比赛'}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
