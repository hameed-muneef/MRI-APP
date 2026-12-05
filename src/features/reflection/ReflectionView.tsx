import {useMemo, useState} from 'react';
import {Check, Flower2, PenLine, Search, ShieldCheck, Trash2, X} from 'lucide-react';
import {type View, today} from '../../app-state';
import {uid} from '../../id';
import './reflection.css';

type Reflection = {id: string; date: string; text: string};
type Props = {
  reflections: Reflection[];
  onAdd: (text: string) => void;
  onEdit?: (id: string, text: string) => void;
  onDelete: (id: string) => void;
  navigate: (view: View) => void;
};

const GUIDED_PROMPTS = [
  'ما الطاعة التي سرّت قلبي اليوم؟',
  'ما التقصير الذي أريد إصلاحه غدًا؟',
  'كيف كان حضوري في الصلاة اليوم؟',
  'ما النعمة التي أحمد الله عليها اليوم؟',
  'ما الكلمة أو الموقف الذي أستغفر الله منه؟',
  'ما خطوتي العملية الأولى غدًا؟',
];

function computeStreakDays(dates: Set<string>, todayKey: string): number {
  let streak = 0;
  const cursor = new Date(`${todayKey}T12:00:00`);
  if (!dates.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (dates.has(cursor.toLocaleDateString('en-CA'))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function isWithinLastDays(dateStr: string, todayKey: string, days: number): boolean {
  const target = new Date(`${dateStr}T12:00:00`).getTime();
  const now = new Date(`${todayKey}T12:00:00`).getTime();
  if (!Number.isFinite(target) || !Number.isFinite(now)) return false;
  const diffDays = Math.floor((now - target) / 86400000);
  return diffDays >= 0 && diffDays < days;
}

// محاسبة النفس: مراجعات خاصة تُحفظ محليًا على جهاز المستخدم فقط.
export default function ReflectionView({reflections, onAdd, onEdit, onDelete, navigate}: Props) {
  const [reflection, setReflection] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const todayKey = today();

  const stats = useMemo(() => {
    const uniqueDates = new Set(reflections.map(r => r.date));
    const weekCount = reflections.filter(r => isWithinLastDays(r.date, todayKey, 7)).length;
    const streak = computeStreakDays(uniqueDates, todayKey);
    return {total: reflections.length, weekCount, streak};
  }, [reflections, todayKey]);

  const filteredReflections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return reflections;
    return reflections.filter(r => r.text.toLowerCase().includes(q) || r.date.includes(q));
  }, [reflections, searchQuery]);

  const save = () => {
    const clean = reflection.trim();
    if (!clean) return;
    onAdd(clean);
    setReflection('');
  };

  const applyPrompt = (prompt: string) => {
    setReflection(prev => {
      const base = prev.trim();
      if (!base) return `${prompt}\n`;
      return `${base}\n\n${prompt}\n`;
    });
  };

  const startEdit = (entry: Reflection) => {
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

  return <>
    <div className="page-intro">
      <span className="eyebrow">حاسب نفسك</span>
      <h1>وقفة مع النفس</h1>
    </div>

    <div className="switch-row" role="tablist" aria-label="أقسام المحاسبة والأوراد">
      <button type="button" role="tab" aria-selected={true} className="selected" onClick={() => navigate('reflect')}><PenLine size={17}/> محاسبة النفس</button>
      <button type="button" role="tab" aria-selected={false} onClick={() => navigate('wird')}><Flower2 size={17}/> زكِّ نفسك</button>
    </div>

    <section className="panel" aria-label="ملخص محاسبة النفس">
      <div className="refl-stats">
        <div className="refl-stat">
          <strong>{stats.streak.toLocaleString('ar')}</strong>
          <span>أيام متتالية</span>
        </div>
        <div className="refl-stat">
          <strong>{stats.weekCount.toLocaleString('ar')}</strong>
          <span>هذا الأسبوع</span>
        </div>
        <div className="refl-stat">
          <strong>{stats.total.toLocaleString('ar')}</strong>
          <span>إجمالي الوقفات</span>
        </div>
      </div>
    </section>

    <section className="panel">
      <h3>ما الذي أريد أن أصلحه أو أحافظ عليه؟</h3>
      <div className="refl-prompts" role="group" aria-label="أسئلة مساعدة للمحاسبة">
        {GUIDED_PROMPTS.map(prompt => (
          <button key={prompt} type="button" className="refl-prompt-chip" onClick={() => applyPrompt(prompt)}>
            {prompt}
          </button>
        ))}
      </div>
      <textarea
        rows={6}
        aria-label="مراجعتي الخاصة"
        placeholder="اكتب لنفسك فقط… اختر سؤالًا من الأعلى أو عبّر بحرية."
        value={reflection}
        onChange={e => setReflection(e.target.value)}
      />
      <div className="panel-actions">
        <button className="primary" onClick={save} disabled={!reflection.trim()}><ShieldCheck size={17}/> حفظ خاص</button>
      </div>
    </section>

    <section className="panel">
      <div className="refl-list-head">
        <h3>مراجعاتي السابقة</h3>
        {reflections.length > 0 && <span className="small muted">{filteredReflections.length.toLocaleString('ar')} مراجعة</span>}
      </div>
      {reflections.length > 0 && (
        <label className="refl-search">
          <Search size={15} aria-hidden="true"/>
          <input
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="ابحث في مراجعاتك أو بالتاريخ…"
            aria-label="بحث في المراجعات"
          />
        </label>
      )}
      {reflections.length === 0 && <p className="muted">لا توجد مراجعات محفوظة.</p>}
      {reflections.length > 0 && filteredReflections.length === 0 && <p className="muted">لا توجد مراجعة مطابقة لبحثك.</p>}
      {filteredReflections.map(r => (
        <div className="reflection-entry" key={r.id}>
          {editingId === r.id ? (
            <div className="refl-edit-box">
              <small>{r.date}</small>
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
            <>
              <div>
                <small>{r.date}</small>
                <p>{r.text}</p>
              </div>
              <div className="refl-entry-actions">
                {onEdit && (
                  <button type="button" className="icon-btn" aria-label="تعديل المراجعة" onClick={() => startEdit(r)}>
                    <PenLine size={16}/>
                  </button>
                )}
                <button type="button" className="icon-btn danger" aria-label="حذف المراجعة" onClick={() => onDelete(r.id)}>
                  <Trash2 size={17}/>
                </button>
              </div>
            </>
          )}
        </div>
      ))}
    </section>

    <div className="hint"><ShieldCheck size={17}/> تُحفظ مراجعاتك محليًا على جهازك فقط، ولا تُرفع إلى أي خادم خارجي.</div>
  </>;
}

export {type Reflection};
export const newReflection = (text: string) => ({id: uid(), date: today(), text});
