import {useMemo, useState} from 'react';
import {
  ArrowUpLeft,
  ArrowUpRight,
  Check,
  Eye,
  EyeOff,
  PenLine,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {useLocale} from '../../i18n/locale';
import {
  type HeartMoodId,
  type MuhasabahLocalData,
  computeDayIntensity,
  computePeriodInsights,
  computeTrackStats,
  formatReflectionDateAr,
  formatShortDayAr,
  getHeartMoods,
  hashEntryKey,
} from './muhasabah-store';

type Reflection = {id: string; date: string; text: string};

type Props = {
  reflections: Reflection[];
  localData: MuhasabahLocalData;
  todayKey: string;
  onSelectDay: (dateKey: string) => void;
  onOpenTracks: () => void;
  onStartTrackFromPillar: (title: string) => void;
  onToggleHideHistory: () => void;
  onEdit?: (id: string, text: string) => void;
  onDelete: (id: string) => void;
};

export default function MirrorPanel({
  reflections,
  localData,
  todayKey,
  onSelectDay,
  onOpenTracks,
  onStartTrackFromPillar,
  onToggleHideHistory,
  onEdit,
  onDelete,
}: Props) {
  const locale = useLocale();
  const isEn = locale === 'en';
  const n = (v: number) => v.toLocaleString(isEn ? 'en-US' : 'ar');
  const pct = (v: number) => (isEn ? `${n(v)}%` : `${n(v)}٪`);
  const heartMoods = getHeartMoods(locale);

  const [periodDays, setPeriodDays] = useState<7 | 30>(30);
  const [searchQuery, setSearchQuery] = useState('');
  const [moodFilter, setMoodFilter] = useState<HeartMoodId | 'all'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const reflectionDates = useMemo(() => new Set(reflections.map(r => r.date)), [reflections]);

  const insights = useMemo(
    () => computePeriodInsights(localData, reflectionDates, todayKey, periodDays, locale),
    [localData, reflectionDates, todayKey, periodDays, locale],
  );

  const activeTracks = useMemo(
    () => localData.tracks.filter(t => !t.archived),
    [localData.tracks],
  );

  const getEntryMood = (entry: Reflection): HeartMoodId | undefined => {
    return localData.moodByTextHash[hashEntryKey(entry.date, entry.text)] ?? localData.moodByDate[entry.date];
  };

  const filteredReflections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reflections.filter(r => {
      if (moodFilter !== 'all' && getEntryMood(r) !== moodFilter) return false;
      if (!q) return true;
      return r.text.toLowerCase().includes(q) || r.date.includes(q) || formatReflectionDateAr(r.date, locale).toLowerCase().includes(q);
    });
  }, [reflections, searchQuery, moodFilter, localData, locale]);

  const startEdit = (entry: Reflection) => {
    setConfirmDeleteId(null);
    setEditingId(entry.id);
    setEditDraft(entry.text);
  };

  const commitEdit = () => {
    if (!editingId) return;
    const clean = editDraft.trim();
    if (!clean) return;
    onEdit?.(editingId, clean);
    setEditingId(null);
    setEditDraft('');
  };

  return (
    <div className="refl-mirror-view">
      <section className="panel" aria-label={isEn ? 'Your track commitment report' : 'تقرير التزامك في المسارات'}>
        <div className="refl-list-head">
          <div>
            <h3>{isEn ? 'Your Track Commitment Report' : 'تقرير التزامك في كل مسار'}</h3>
            <p className="small muted">
              {isEn
                ? 'Clear tracking of your consistency, completed days, and remaining days across every Qurbah or Takhliyah track.'
                : 'متابعة واضحة لنسبة ثباتك وأيام الالتزام والمتبقي في كل قُربة أو تخلّي.'}
            </p>
          </div>
          <button type="button" className="soft-btn refl-reminder-btn" onClick={onOpenTracks}>
            {isEn ? <ArrowUpRight size={14} aria-hidden="true"/> : <ArrowUpLeft size={14} aria-hidden="true"/>}{' '}
            {isEn ? 'Manage Tracks' : 'إدارة المسارات'}
          </button>
        </div>

        {activeTracks.length === 0 ? (
          <div className="refl-day-empty">
            <p className="muted">
              {isEn
                ? 'You haven’t started a track yet. Begin a 7-, 21-, or 40-day track to see your commitment report here.'
                : 'لم تبدأ مسار تغيير بعد. ابدأ مسارًا لـ ٧ أو ٢١ أو ٤٠ يومًا ليظهر تقرير التزامك هنا.'}
            </p>
            <button type="button" className="primary" onClick={onOpenTracks}>
              <Plus size={15} aria-hidden="true"/> {isEn ? 'Start Your First Track' : 'ابدأ مسارك الأول'}
            </button>
          </div>
        ) : (
          <div className="refl-track-report-list">
            {activeTracks.map(track => {
              const stats = computeTrackStats(track, todayKey);
              const masked = localData.hidePrivateTracks && track.kind === 'takhliyah';
              return (
                <button
                  key={track.id}
                  type="button"
                  className="refl-track-report-row"
                  onClick={onOpenTracks}
                >
                  <div className="refl-track-report-top">
                    <div className="refl-track-report-title">
                      <strong>{masked ? (isEn ? 'Private Takhliyah Track •••' : 'مسار تخلّي خاص •••') : track.title}</strong>
                      <span className="small muted">
                        {track.kind === 'qurbah'
                          ? (isEn ? 'Qurbah' : 'بناء قُربة')
                          : (isEn ? 'Takhliyah' : 'تخلّي')}{' '}
                        ·{' '}
                        {isEn
                          ? `Day ${n(stats.elapsedDay)} of ${n(track.targetDays)}`
                          : `اليوم ${n(stats.elapsedDay)} من ${n(track.targetDays)}`}
                      </span>
                    </div>
                    <div className={`refl-track-report-pct is-${track.kind}`}>
                      {pct(stats.percent)}
                    </div>
                  </div>
                  <div className={`refl-pillar-bar is-${track.kind}`}>
                    <span style={{width: `${stats.percent}%`}}/>
                  </div>
                  <div className="refl-track-report-meta">
                    <span>{isEn ? `Kept: ${n(stats.doneCount)} d` : `التزام: ${n(stats.doneCount)} يوم`}</span>
                    <span>· {isEn ? `Consistency: ${pct(stats.elapsedCommitmentRate)}` : `نسبة الثبات: ${pct(stats.elapsedCommitmentRate)}`}</span>
                    <span>· {isEn ? `Best streak: ${n(stats.longestStreak)}` : `أطول سلسلة: ${n(stats.longestStreak)}`}</span>
                    <span>· {isEn ? `Remaining: ${n(stats.remainingDays)}` : `المتبقي: ${n(stats.remainingDays)}`}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section className="panel" aria-label={isEn ? 'Past days activity map' : 'خريطة الأيام السابقة'}>
        <div className="refl-list-head">
          <div>
            <h3>{isEn ? 'How Were Your Past Days?' : 'كيف كانت أيامك السابقة؟'}</h3>
            <p className="small muted">
              {isEn
                ? 'Tap any day on the map to jump directly to its details.'
                : 'اضغط على أي يوم في الخريطة للانتقال فورًا إلى تفاصيله.'}
            </p>
          </div>
          <div className="refl-period-pills" role="tablist" aria-label={isEn ? 'Choose period' : 'اختيار المدة'}>
            <button
              type="button"
              role="tab"
              aria-selected={periodDays === 7}
              className={periodDays === 7 ? 'is-active' : ''}
              onClick={() => setPeriodDays(7)}
            >
              {isEn ? '7 days' : '٧ أيام'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={periodDays === 30}
              className={periodDays === 30 ? 'is-active' : ''}
              onClick={() => setPeriodDays(30)}
            >
              {isEn ? '30 days' : '٣٠ يومًا'}
            </button>
          </div>
        </div>

        <div className={`refl-heatmap days-${periodDays}`} role="group" aria-label={isEn ? `Last ${periodDays} days map` : `خريطة آخر ${periodDays} يومًا`}>
          {insights.windowDays.map(day => {
            const level = computeDayIntensity(day.key, localData, reflectionDates);
            const checkedCount = (localData.checklists[day.key] ?? []).length;
            const label = isEn
              ? `${formatShortDayAr(day.key, locale)} — ${checkedCount} pillars`
              : `${formatShortDayAr(day.key, locale)} — ${checkedCount} محاور`;
            return (
              <button
                key={day.key}
                type="button"
                className={`refl-heat-cell lvl-${level}${level >= 2 ? ' on' : ''}${day.isToday ? ' is-today' : ''}`}
                title={label}
                aria-label={isEn ? `View day ${formatReflectionDateAr(day.key, locale)}` : `استعراض يوم ${formatReflectionDateAr(day.key, locale)}`}
                onClick={() => onSelectDay(day.key)}
              >
                <span className="refl-heat-num">{n(day.dayNum)}</span>
                {periodDays === 7 && <small>{day.label}</small>}
              </button>
            );
          })}
        </div>

        <div className="refl-heat-legend">
          <small className="muted">
            {isEn
              ? <>Active days: <strong>{n(insights.activeDays)}</strong> of {n(periodDays)} days</>
              : <>حضورك: <strong>{n(insights.activeDays)}</strong> من {n(periodDays)} يومًا</>}
          </small>
          <div className="refl-heat-scale" aria-hidden="true">
            <small className="muted">{isEn ? 'Less' : 'أقل'}</small>
            <span className="refl-heat-swatch lvl-0"/>
            <span className="refl-heat-swatch lvl-1"/>
            <span className="refl-heat-swatch lvl-2"/>
            <span className="refl-heat-swatch lvl-3"/>
            <small className="muted">{isEn ? 'More' : 'أكثر'}</small>
          </div>
        </div>
      </section>

      <section className="panel" aria-label={isEn ? 'Insights for the selected period' : 'قراءة سلوكك في الفترة السابقة'}>
        <h3>{isEn ? `Period Mirror (${n(periodDays)} days)` : `مرآة الفترة السابقة (${n(periodDays)} يومًا)`}</h3>

        <div className="refl-insights-list">
          <div className="refl-insight-row">
            <div className="refl-insight-label">{isEn ? 'Where You Stayed Strongest' : 'أكثر ما وفّقت فيه'}</div>
            {insights.strongest.length > 0 ? (
              <p className="refl-insight-val">
                {insights.strongest.map(p => (isEn ? `${p.label} (${n(p.count)} days)` : `${p.label} (${n(p.count)} أيام)`)).join(' · ')}
              </p>
            ) : (
              <p className="small muted">
                {isEn
                  ? 'Start checking your daily pillars to see your strengths here.'
                  : 'ابدأ بتسجيل ميزان يومك لتظهر نقاط قوتك هنا.'}
              </p>
            )}
          </div>

          <div className="refl-insight-row">
            <div className="refl-insight-label is-gold">{isEn ? 'Area Needing More Care' : 'باب يحتاج رعاية أكثر'}</div>
            {insights.needsCare ? (
              <div className="refl-needs-care-wrap">
                <p className="refl-insight-val">
                  <strong>{insights.needsCare.label}</strong>
                  <span className="small muted">
                    {isEn
                      ? ` — logged on ${n(insights.needsCare.count)} days only.`
                      : ` — سُجّل في ${n(insights.needsCare.count)} أيام فقط.`}
                  </span>
                </p>
                <button
                  type="button"
                  className="soft-btn refl-reminder-btn"
                  onClick={() => onStartTrackFromPillar(insights.needsCare!.label)}
                >
                  <Plus size={14} aria-hidden="true"/> {isEn ? 'Start a 21-Day Track' : 'ابدأ به مسار ٢١ يومًا'}
                </button>
              </div>
            ) : (
              <p className="small muted">
                {isEn
                  ? 'The pillar that needs extra focus will appear here over time.'
                  : 'سيتضح هنا المحور الذي يحتاج تركيزًا أكبر مع مرور الأيام.'}
              </p>
            )}
          </div>

          <div className="refl-insight-row">
            <div className="refl-insight-label">{isEn ? 'Most Frequent Heart State' : 'الأغلب على قلبك'}</div>
            {insights.topMood ? (
              <p className="refl-insight-val">
                <strong>{insights.topMood.option.label}</strong>
                <span className="small muted">
                  {isEn
                    ? ` · logged ${n(insights.topMood.count)} times (${insights.topMood.option.hint})`
                    : ` · تكرّر ${n(insights.topMood.count)} مرات (${insights.topMood.option.hint})`}
                </span>
              </p>
            ) : (
              <p className="small muted">
                {isEn
                  ? 'Choose your heart state during daily Muhasabah to observe its pattern.'
                  : 'اختر حالة قلبك في وقفة اليوم لمتابعة أثر الطاعات عليه.'}
              </p>
            )}
          </div>
        </div>

        {insights.totalPillarsChecked > 0 && (
          <div className="refl-pillar-breakdown">
            <h4>{isEn ? `Pillar Breakdown (Last ${n(periodDays)} Days)` : `تفصيل محاور ميزانك خلال آخر ${n(periodDays)} يومًا`}</h4>
            {insights.rankedPillars.map(pillar => {
              const pillarPct = Math.min(100, Math.round((pillar.count / periodDays) * 100));
              return (
                <div key={pillar.id} className="refl-breakdown-row">
                  <div className="refl-breakdown-head">
                    <span>{pillar.label}</span>
                    <span className="small muted">
                      {isEn ? `${n(pillar.count)} days · ${pct(pillarPct)}` : `${n(pillar.count)} يوم · ${pct(pillarPct)}`}
                    </span>
                  </div>
                  <div className="refl-pillar-bar is-thin">
                    <span style={{width: `${pillarPct}%`}}/>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="panel" aria-label={isEn ? 'Private reflections archive' : 'أرشيف المراجعات السابقة'}>
        <div className="refl-list-head">
          <div className="refl-list-title">
            <h3>{isEn ? 'Private Reflections Archive' : 'أرشيف المراجعات الخاصة'}</h3>
            {reflections.length > 0 && (
              <span className="small muted">
                · {isEn ? `${n(filteredReflections.length)} entries` : `${n(filteredReflections.length)} مراجعة`}
              </span>
            )}
          </div>
          {reflections.length > 0 && (
            <button
              type="button"
              className="soft-btn refl-privacy-btn"
              aria-pressed={localData.hideHistory}
              onClick={onToggleHideHistory}
            >
              {localData.hideHistory
                ? <><Eye size={15} aria-hidden="true"/> {isEn ? 'Show Entries' : 'إظهار المراجعات'}</>
                : <><EyeOff size={15} aria-hidden="true"/> {isEn ? 'Hide for Privacy' : 'إخفاء للخصوصية'}</>}
            </button>
          )}
        </div>

        {reflections.length > 0 && !localData.hideHistory && (
          <>
            <label className="refl-search">
              <Search size={15} aria-hidden="true"/>
              <input
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={isEn ? 'Search your reflections or by date…' : 'ابحث في مراجعاتك أو بالتاريخ…'}
                aria-label={isEn ? 'Search reflections' : 'بحث في المراجعات'}
              />
            </label>
            <div className="refl-filter-chips" role="group" aria-label={isEn ? 'Filter by heart state' : 'تصفية حسب حالة القلب'}>
              <button
                type="button"
                className={`refl-filter-chip${moodFilter === 'all' ? ' is-active' : ''}`}
                aria-pressed={moodFilter === 'all'}
                onClick={() => setMoodFilter('all')}
              >
                {isEn ? 'All' : 'الكل'}
              </button>
              {heartMoods.map(mood => (
                <button
                  key={mood.id}
                  type="button"
                  className={`refl-filter-chip${moodFilter === mood.id ? ' is-active' : ''}`}
                  aria-pressed={moodFilter === mood.id}
                  onClick={() => setMoodFilter(mood.id)}
                >
                  {mood.label}
                </button>
              ))}
            </div>
          </>
        )}

        {reflections.length === 0 && (
          <p className="muted">
            {isEn ? 'No saved reflections yet. Begin with a brief pause today.' : 'لا توجد مراجعات محفوظة بعد. ابدأ بوقفة قصيرة اليوم.'}
          </p>
        )}

        {reflections.length > 0 && localData.hideHistory && (
          <div className="refl-hidden-box">
            <EyeOff size={18} aria-hidden="true"/>
            <p>{isEn ? 'Your past reflections are hidden for your privacy.' : 'مراجعاتك السابقة مخفية حفاظًا على خصوصيتك.'}</p>
            <button type="button" className="soft-btn" onClick={onToggleHideHistory}>{isEn ? 'Show Entries' : 'إظهار المراجعات'}</button>
          </div>
        )}

        {reflections.length > 0 && !localData.hideHistory && filteredReflections.length === 0 && (
          <p className="muted">
            {isEn ? 'No reflection matches your current search or filter.' : 'لا توجد مراجعة مطابقة للبحث أو التصفية الحالية.'}
          </p>
        )}

        {!localData.hideHistory && filteredReflections.map(r => {
          const entryMoodId = getEntryMood(r);
          const entryMood = heartMoods.find(m => m.id === entryMoodId);
          return (
            <div className="reflection-entry" key={r.id}>
              {editingId === r.id ? (
                <div className="refl-edit-box">
                  <small>{formatReflectionDateAr(r.date, locale)}</small>
                  <textarea
                    rows={4}
                    aria-label={isEn ? 'Edit reflection' : 'تعديل المراجعة'}
                    value={editDraft}
                    onChange={e => setEditDraft(e.target.value)}
                  />
                  <div className="refl-edit-actions">
                    <button type="button" className="soft-btn" onClick={() => { setEditingId(null); setEditDraft(''); }}>
                      <X size={15}/> {isEn ? 'Cancel' : 'إلغاء'}
                    </button>
                    <button type="button" className="primary" onClick={commitEdit} disabled={!editDraft.trim()}>
                      <Check size={15}/> {isEn ? 'Save Changes' : 'حفظ التعديل'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="refl-entry-body">
                  <div className="refl-entry-top">
                    <div className="refl-entry-meta">
                      <button
                        type="button"
                        className="refl-date-jump"
                        onClick={() => onSelectDay(r.date)}
                        title={isEn ? 'View details for this day' : 'استعراض تفاصيل هذا اليوم'}
                      >
                        {formatReflectionDateAr(r.date, locale)}
                      </button>
                      {entryMood && <div className="refl-entry-mood">· {entryMood.label}</div>}
                    </div>
                    <div className="refl-entry-actions">
                      {onEdit && (
                        <button type="button" className="icon-btn" aria-label={isEn ? 'Edit reflection' : 'تعديل المراجعة'} onClick={() => startEdit(r)}>
                          <PenLine size={16}/>
                        </button>
                      )}
                      <button
                        type="button"
                        className="icon-btn danger"
                        aria-label={isEn ? 'Delete reflection' : 'حذف المراجعة'}
                        onClick={() => setConfirmDeleteId(confirmDeleteId === r.id ? null : r.id)}
                      >
                        <Trash2 size={17}/>
                      </button>
                    </div>
                  </div>
                  <p className="refl-entry-text" data-no-translate="true">{r.text}</p>
                  {confirmDeleteId === r.id && (
                    <div className="refl-confirm-delete" role="alert">
                      <span>{isEn ? 'Permanently delete this reflection?' : 'هل تريد حذف هذه المراجعة نهائيًا؟'}</span>
                      <div className="refl-confirm-btns">
                        <button type="button" className="soft-btn" onClick={() => setConfirmDeleteId(null)}>{isEn ? 'Cancel' : 'إلغاء'}</button>
                        <button
                          type="button"
                          className="selected refl-danger-btn"
                          onClick={() => { onDelete(r.id); setConfirmDeleteId(null); }}
                        >
                          {isEn ? 'Confirm Delete' : 'تأكيد الحذف'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}
