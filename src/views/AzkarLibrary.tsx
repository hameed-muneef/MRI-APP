import {useEffect, useMemo, useState} from 'react';
import {BookOpen, Search, Volume2, Square, RotateCcw, CheckCircle2} from 'lucide-react';
import {backgroundAudio} from '../audio/background-player';
import {useBackgroundAudio} from '../audio/useBackgroundAudio';
import type {AudioTrack} from '../audio/types';
import type {AzkarAsset, AzkarCategory} from '../azkar/types';
import {emitAchievement, makeEntry} from '../achievement/log';
import {dayKey} from '../achievement/dates';
import {loadAzkar, azkarAudioUrl, azkarAudioFallbackUrls, resetAzkarCache} from '../azkar/content';
import {useLocale} from '../i18n/locale';

type Lang = 'ar' | 'en' | 'tr';

const STORAGE_KEY = 'azkar-counts-v1';

function readCounts(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch { return {}; }
}

export default function AzkarLibrary() {
  const locale = useLocale();
  const isEn = locale === 'en';
  const [asset, setAsset] = useState<AzkarAsset | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lang, setLang] = useState<Lang>(() => (locale === 'en' ? 'en' : 'ar'));
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Set<number>>(new Set());
  const [counts, setCounts] = useState<Record<string, number>>(readCounts);
  const audioState = useBackgroundAudio();

  useEffect(() => {
    setLang(locale === 'en' ? 'en' : 'ar');
  }, [locale]);

  const playingKey =
    audioState.category === 'azkar' &&
    (audioState.status === 'playing' || audioState.status === 'loading') &&
    audioState.currentTrack?.id.startsWith('azkar:')
      ? audioState.currentTrack.id.slice('azkar:'.length)
      : null;

  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    loadAzkar()
      .then(data => { if (active) setAsset(data); })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : (isEn ? 'Unable to load Adhkar.' : 'تعذر تحميل الأذكار.')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isEn]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(counts)); } catch { /* ignore */ }
  }, [counts]);

  const categories: AzkarCategory[] = asset ? asset[lang] : [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return categories;
    return categories
      .map(cat => ({
        ...cat,
        array: cat.array.filter(item =>
          cat.category.toLowerCase().includes(q) || item.text.toLowerCase().includes(q)
        )
      }))
      .filter(cat => cat.array.length > 0);
  }, [categories, query]);

  const toggle = (id: number) => setOpen(prev => {
    const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next;
  });

  const bump = (cat: AzkarCategory, itemId: number, count: number) => {
    const catId = cat.id;
    const key = `${lang}:${catId}:${itemId}`;
    const current = counts[key] ?? 0;
    const next = current + 1 > count ? 0 : current + 1;
    // سجل مؤرّخ لإتمام الفئة: يُكتب فقط عندما تكتمل كل أذكارها بعد هذه الضغطة، ولا يُنشأ لماضٍ.
    if (next === count && cat.array.every(item => item.id === itemId || (counts[`${lang}:${catId}:${item.id}`] ?? 0) >= item.count)) {
      emitAchievement(makeEntry('adhkar_category', String(catId), dayKey(new Date()), cat.category));
    }
    setCounts(prev => {
      const base = prev[key] ?? 0;
      return {...prev, [key]: base + 1 > count ? 0 : base + 1};
    });
  };

  const reset = (catId: number, itemId: number) => {
    const key = `${lang}:${catId}:${itemId}`;
    setCounts(prev => ({...prev, [key]: 0}));
  };

  const stopAudio = () => {
    void backgroundAudio.stop();
  };

  const play = (cat: AzkarCategory, itemId: number) => {
    // تجهيز قائمة صوتية كاملة لأذكار هذه الفئة لكي ينتقل المشغّل تلقائيًا
    // حتى عند مغادرة الصفحة أو إغلاق شاشة الهاتف.
    const tracks: AudioTrack[] = [];
    let startIndex = 0;
    for (const item of cat.array) {
      const url = azkarAudioUrl(item.audio);
      if (!url) continue;
      if (item.id === itemId) startIndex = tracks.length;
      const snippet = item.text.length > 72 ? `${item.text.slice(0, 72)}…` : item.text;
      tracks.push({
        id: `azkar:${lang}:${cat.id}:${item.id}`,
        title: cat.category,
        subtitle: snippet,
        url,
        fallbackUrls: azkarAudioFallbackUrls(item.audio),
        category: 'azkar',
      });
    }
    if (!tracks.length) return;
    void backgroundAudio.playQueue(tracks, startIndex, 'azkar');
  };

  if (loading) return <section className="panel"><p>{isEn ? 'Loading Adhkar…' : 'جارٍ تحميل الأذكار…'}</p></section>;
  if (error) return <section className="panel quran-error"><h3>{isEn ? 'Unable to load' : 'تعذر التحميل'}</h3><p>{error}</p><button className="soft-btn" onClick={() => { resetAzkarCache(); window.location.reload(); }}>{isEn ? 'Retry' : 'إعادة المحاولة'}</button></section>;

  return <div className="azkar-page">
    <section className="panel azkar-head">
      <div>
        <span className="eyebrow">{isEn ? "Hisn al-Muslim — Sheikh Sa'eed Al-Qahtani" : 'حصن المسلم — الشيخ سعيد القحطاني'}</span>
        <h2>{isEn ? 'Adhkar' : 'أذكار'}</h2>
        <p className="muted">
          {isEn
            ? '132 categories, 185 authentic adhkar & duas. Audio plays in the background and continues automatically through each category.'
            : '132 فئة، 185 ذكرًا ودعاءً. الصوت يعمل في الخلفية وينتقل تلقائيًا عبر أذكار الفئة.'}
        </p>
      </div>
      <div className="azkar-controls">
        <div className="azkar-lang" role="group" aria-label={isEn ? 'Adhkar text language' : 'لغة نص الأذكار'}>
          {(['ar', 'en', 'tr'] as Lang[]).map(code => (
            <button key={code} className={lang === code ? 'selected' : ''} onClick={() => setLang(code)} data-no-translate="true">
              {code === 'ar' ? 'العربية' : code === 'en' ? 'English' : 'Türkçe'}
            </button>
          ))}
        </div>
        <label className="azkar-search">
          <Search size={16} />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder={isEn ? 'Search Adhkar…' : 'بحث في الأذكار…'} aria-label={isEn ? 'Search Adhkar' : 'بحث في الأذكار'} />
        </label>
      </div>
    </section>

    <div className="azkar-list">
      {filtered.map(cat => (
        <section className="panel azkar-category" key={cat.id}>
          <button className="azkar-category-head" onClick={() => toggle(cat.id)}>
            <BookOpen size={18} />
            <strong dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} data-no-translate={lang === 'ar' ? 'true' : undefined}>{cat.category}</strong>
            <span className="azkar-count">{cat.array.length}</span>
          </button>
          {open.has(cat.id) && <ul className="azkar-items">
            {cat.array.map(item => {
              const key = `${lang}:${cat.id}:${item.id}`;
              const done = counts[key] ?? 0;
              const complete = item.count > 0 && done >= item.count;
              return <li key={item.id} className={complete ? 'done' : ''}>
                <p className="azkar-text" dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} data-no-translate={lang === 'ar' ? 'true' : undefined}>{item.text}</p>
                {item.transliteration && <p className="azkar-translit" dir="ltr">{item.transliteration}</p>}
                <div className="azkar-item-row">
                  <span className="azkar-repeat">×{item.count}</span>
                  <div className="azkar-progress">
                    <span style={{width: `${Math.min(100, (done / Math.max(1, item.count)) * 100)}%`}} />
                  </div>
                  <span className="azkar-done">{done}/{item.count}</span>
                  {item.audio && <button className="icon-btn" title={playingKey === key ? (isEn ? 'Stop' : 'إيقاف') : (isEn ? 'Listen' : 'استماع')} aria-label={playingKey === key ? (isEn ? 'Stop' : 'إيقاف') : (isEn ? 'Listen' : 'استماع')} onClick={() => playingKey === key ? stopAudio() : play(cat, item.id)}>{playingKey === key ? <Square size={15}/> : <Volume2 size={15}/>}</button>}
                  <button className="soft-btn" onClick={() => bump(cat, item.id, item.count)}>+1</button>
                  <button className="icon-btn" title={isEn ? 'Reset' : 'إعادة'} aria-label={isEn ? 'Reset counter' : 'إعادة'} onClick={() => reset(cat.id, item.id)}><RotateCcw size={14} /></button>
                  {complete && <CheckCircle2 size={16} className="azkar-complete" />}
                </div>
              </li>;
            })}
          </ul>}
        </section>
      ))}
      {filtered.length === 0 && <p className="muted">{isEn ? 'No results found.' : 'لا توجد نتائج.'}</p>}
    </div>

    <footer className="azkar-footnote">
      <p>
        {isEn
          ? "Source: Hisn al-Muslim — Sheikh Sa'eed Al-Qahtani. MIT License (Yousef Asalya). Adhkar are authentic supplications and remembrances, not legal rulings (fatwa), and do not replace reciting the Quran or performing Salah."
          : "المصدر: حصن المسلم — Sheikh Sa'eed Al-Qahtani. الترخيص MIT (Yousef Asalya). الأذكار نصوص دعاء/ذكر، وليست فتوى. لا تُستبدل بقراءة القرآن أو صلاة."}
      </p>
    </footer>
  </div>;
}
