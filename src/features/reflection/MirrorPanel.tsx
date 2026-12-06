import {useMemo, useState} from 'react';
import {
  ArrowUpLeft,
  Check,
  Eye,
  EyeOff,
  PenLine,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  HEART_MOODS,
  type HeartMoodId,
  type MuhasabahLocalData,
  computeDayIntensity,
  computePeriodInsights,
  computeTrackStats,
  formatReflectionDateAr,
  formatShortDayAr,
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
  const [periodDays, setPeriodDays] = useState<7 | 30>(30);
  const [searchQuery, setSearchQuery] = useState('');
  const [moodFilter, setMoodFilter] = useState<HeartMoodId | 'all'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const reflectionDates = useMemo(() => new Set(reflections.map(r => r.date)), [reflections]);

  const insights = useMemo(
    () => computePeriodInsights(localData, reflectionDates, todayKey, periodDays),
    [localData, reflectionDates, todayKey, periodDays],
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
      return r.text.toLowerCase().includes(q) || r.date.includes(q) || formatReflectionDateAr(r.date).toLowerCase().includes(q);
    });
  }, [reflections, searchQuery, moodFilter, localData]);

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
      <section className="panel" aria-label="تقرير التزامك في المسارات">
        <div className="refl-list-head">
          <div>
            <h3>تقرير التزامك في كل مسار</h3>
            <p className="small muted">متابعة واضحة لنسبة ثباتك وأيام الالتزام والمتبقي في كل قُربة أو تخلّي.</p>
          </div>
          <button type="button" className="soft-btn refl-reminder-btn" onClick={onOpenTracks}>
            <ArrowUpLeft size={14} aria-hidden="true"/> إدارة المسارات
          </button>
        </div>

        {activeTracks.length === 0 ? (
          <div className="refl-day-empty">
            <p className="muted">لم تبدأ مسار تغيير بعد. ابدأ مسارًا لـ ٧ أو ٢١ أو ٤٠ يومًا ليظهر تقرير التزامك هنا.</p>
            <button type="button" className="primary" onClick={onOpenTracks}>
              <Plus size={15} aria-hidden="true"/> ابدأ مسارك الأول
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
                      <strong>{masked ? 'مسار تخلّي خاص •••' : track.title}</strong>
                      <span className="small muted">
                        {track.kind === 'qurbah' ? 'بناء قُربة' : 'تخلّي'} · اليوم {stats.elapsedDay.toLocaleString('ar')} من {track.targetDays.toLocaleString('ar')}
                      </span>
                    </div>
                    <div className={`refl-track-report-pct is-${track.kind}`}>
                      {stats.percent.toLocaleString('ar')}٪
                    </div>
                  </div>
                  <div className={`refl-pillar-bar is-${track.kind}`}>
                    <span style={{width: `${stats.percent}%`}}/>
                  </div>
                  <div className="refl-track-report-meta">
                    <span>التزام: {stats.doneCount.toLocaleString('ar')} يوم</span>
                    <span>· نسبة الثبات: {stats.elapsedCommitmentRate.toLocaleString('ar')}٪</span>
                    <span>· أطول سلسلة: {stats.longestStreak.toLocaleString('ar')}</span>
                    <span>· المتبقي: {stats.remainingDays.toLocaleString('ar')}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section className="panel" aria-label="خريطة الأيام السابقة">
        <div className="refl-list-head">
          <div>
            <h3>كيف كانت أيامك السابقة؟</h3>
            <p className="small muted">اضغط على أي يوم في الخريطة للانتقال فورًا إلى تفاصيله.</p>
          </div>
          <div className="refl-period-pills" role="tablist" aria-label="اختيار المدة">
            <button
              type="button"
              role="tab"
              aria-selected={periodDays === 7}
              className={periodDays === 7 ? 'is-active' : ''}
              onClick={() => setPeriodDays(7)}
            >
              ٧ أيام
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={periodDays === 30}
              className={periodDays === 30 ? 'is-active' : ''}
              onClick={() => setPeriodDays(30)}
            >
              ٣٠ يومًا
            </button>
          </div>
        </div>

        <div className={`refl-heatmap days-${periodDays}`} role="group" aria-label={`خريطة آخر ${periodDays} يومًا`}>
          {insights.windowDays.map(day => {
            const level = computeDayIntensity(day.key, localData, reflectionDates);
            const checkedCount = (localData.checklists[day.key] ?? []).length;
            const label = `${formatShortDayAr(day.key)} — ${checkedCount} محاور`;
            return (
              <button
                key={day.key}
                type="button"
                className={`refl-heat-cell lvl-${level}${level >= 2 ? ' on' : ''}${day.isToday ? ' is-today' : ''}`}
                title={label}
                aria-label={`استعراض يوم ${formatReflectionDateAr(day.key)}`}
                onClick={() => onSelectDay(day.key)}
              >
                <span className="refl-heat-num">{day.dayNum.toLocaleString('ar')}</span>
                {periodDays === 7 && <small>{day.label}</small>}
              </button>
            );
          })}
        </div>

        <div className="refl-heat-legend">
          <small className="muted">
            حضورك: <strong>{insights.activeDays.toLocaleString('ar')}</strong> من {periodDays.toLocaleString('ar')} يومًا
          </small>
          <div className="refl-heat-scale" aria-hidden="true">
            <small className="muted">أقل</small>
            <span className="refl-heat-swatch lvl-0"/>
            <span className="refl-heat-swatch lvl-1"/>
            <span className="refl-heat-swatch lvl-2"/>
            <span className="refl-heat-swatch lvl-3"/>
            <small className="muted">أكثر</small>
          </div>
        </div>
      </section>

      <section className="panel" aria-label="قراءة سلوكك في الفترة السابقة">
        <h3>مرآة الفترة السابقة ({periodDays.toLocaleString('ar')} يومًا)</h3>

        <div className="refl-insights-list">
          <div className="refl-insight-row">
            <div className="refl-insight-label">أكثر ما وفّقت فيه</div>
            {insights.strongest.length > 0 ? (
              <p className="refl-insight-val">
                {insights.strongest.map(p => `${p.label} (${p.count.toLocaleString('ar')} أيام)`).join(' · ')}
              </p>
            ) : (
              <p className="small muted">ابدأ بتسجيل ميزان يومك لتظهر نقاط قوتك هنا.</p>
            )}
          </div>

          <div className="refl-insight-row">
            <div className="refl-insight-label is-gold">باب يحتاج رعاية أكثر</div>
            {insights.needsCare ? (
              <div className="refl-needs-care-wrap">
                <p className="refl-insight-val">
                  <strong>{insights.needsCare.label}</strong>
                  <span className="small muted"> — سُجّل في {insights.needsCare.count.toLocaleString('ar')} أيام فقط.</span>
                </p>
                <button
                  type="button"
                  className="soft-btn refl-reminder-btn"
                  onClick={() => onStartTrackFromPillar(insights.needsCare!.label)}
                >
                  <Plus size={14} aria-hidden="true"/> ابدأ به مسار ٢١ يومًا
                </button>
              </div>
            ) : (
              <p className="small muted">سيتضح هنا المحور الذي يحتاج تركيزًا أكبر مع مرور الأيام.</p>
            )}
          </div>

          <div className="refl-insight-row">
            <div className="refl-insight-label">الأغلب على قلبك</div>
            {insights.topMood ? (
              <p className="refl-insight-val">
                <strong>{insights.topMood.option.label}</strong>
                <span className="small muted"> · تكرّر {insights.topMood.count.toLocaleString('ar')} مرات ({insights.topMood.option.hint})</span>
              </p>
            ) : (
              <p className="small muted">اختر حالة قلبك في وقفة اليوم لمتابعة أثر الطاعات عليه.</p>
            )}
          </div>
        </div>

        {insights.totalPillarsChecked > 0 && (
          <div className="refl-pillar-breakdown">
            <h4>تفصيل محاور ميزانك خلال آخر {periodDays.toLocaleString('ar')} يومًا</h4>
            {insights.rankedPillars.map(pillar => {
              const pct = Math.min(100, Math.round((pillar.count / periodDays) * 100));
              return (
                <div key={pillar.id} className="refl-breakdown-row">
                  <div className="refl-breakdown-head">
                    <span>{pillar.label}</span>
                    <span className="small muted">{pillar.count.toLocaleString('ar')} يوم · {pct.toLocaleString('ar')}٪</span>
                  </div>
                  <div className="refl-pillar-bar is-thin">
                    <span style={{width: `${pct}%`}}/>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="panel" aria-label="أرشيف المراجعات السابقة">
        <div className="refl-list-head">
          <div className="refl-list-title">
            <h3>أرشيف المراجعات الخاصة</h3>
            {reflections.length > 0 && <span className="small muted">· {filteredReflections.length.toLocaleString('ar')} مراجعة</span>}
          </div>
          {reflections.length > 0 && (
            <button
              type="button"
              className="soft-btn refl-privacy-btn"
              aria-pressed={localData.hideHistory}
              onClick={onToggleHideHistory}
            >
              {localData.hideHistory ? <><Eye size={15} aria-hidden="true"/> إظهار المراجعات</> : <><EyeOff size={15} aria-hidden="true"/> إخفاء للخصوصية</>}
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
                placeholder="ابحث في مراجعاتك أو بالتاريخ…"
                aria-label="بحث في المراجعات"
              />
            </label>
            <div className="refl-filter-chips" role="group" aria-label="تصفية حسب حالة القلب">
              <button
                type="button"
                className={`refl-filter-chip${moodFilter === 'all' ? ' is-active' : ''}`}
                aria-pressed={moodFilter === 'all'}
                onClick={() => setMoodFilter('all')}
              >
                الكل
              </button>
              {HEART_MOODS.map(mood => (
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

        {reflections.length === 0 && <p className="muted">لا توجد مراجعات محفوظة بعد. ابدأ بوقفة قصيرة اليوم.</p>}

        {reflections.length > 0 && localData.hideHistory && (
          <div className="refl-hidden-box">
            <EyeOff size={18} aria-hidden="true"/>
            <p>مراجعاتك السابقة مخفية حفاظًا على خصوصيتك.</p>
            <button type="button" className="soft-btn" onClick={onToggleHideHistory}>إظهار المراجعات</button>
          </div>
        )}

        {reflections.length > 0 && !localData.hideHistory && filteredReflections.length === 0 && (
          <p className="muted">لا توجد مراجعة مطابقة للبحث أو التصفية الحالية.</p>
        )}

        {!localData.hideHistory && filteredReflections.map(r => {
          const entryMoodId = getEntryMood(r);
          const entryMood = HEART_MOODS.find(m => m.id === entryMoodId);
          return (
            <div className="reflection-entry" key={r.id}>
              {editingId === r.id ? (
                <div className="refl-edit-box">
                  <small>{formatReflectionDateAr(r.date)}</small>
                  <textarea
                    rows={4}
                    aria-label="تعديل المراجعة"
                    value={editDraft}
                    onChange={e => setEditDraft(e.target.value)}
                  />
                  <div className="refl-edit-actions">
                    <button type="button" className="soft-btn" onClick={() => { setEditingId(null); setEditDraft(''); }}><X size={15}/> إلغاء</button>
                    <button type="button" className="primary" onClick={commitEdit} disabled={!editDraft.trim()}><Check size={15}/> حفظ التعديل</button>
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
                        title="استعراض تفاصيل هذا اليوم"
                      >
                        {formatReflectionDateAr(r.date)}
                      </button>
                      {entryMood && <div className="refl-entry-mood">· {entryMood.label}</div>}
                    </div>
                    <div className="refl-entry-actions">
                      {onEdit && (
                        <button type="button" className="icon-btn" aria-label="تعديل المراجعة" onClick={() => startEdit(r)}>
                          <PenLine size={16}/>
                        </button>
                      )}
                      <button
                        type="button"
                        className="icon-btn danger"
                        aria-label="حذف المراجعة"
                        onClick={() => setConfirmDeleteId(confirmDeleteId === r.id ? null : r.id)}
                      >
                        <Trash2 size={17}/>
                      </button>
                    </div>
                  </div>
                  <p className="refl-entry-text">{r.text}</p>
                  {confirmDeleteId === r.id && (
                    <div className="refl-confirm-delete" role="alert">
                      <span>هل تريد حذف هذه المراجعة نهائيًا؟</span>
                      <div className="refl-confirm-btns">
                        <button type="button" className="soft-btn" onClick={() => setConfirmDeleteId(null)}>إلغاء</button>
                        <button
                          type="button"
                          className="selected refl-danger-btn"
                          onClick={() => { onDelete(r.id); setConfirmDeleteId(null); }}
                        >
                          تأكيد الحذف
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
