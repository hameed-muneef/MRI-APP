import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildSmartMotivation, detectSeasonalPrompts } from './motivator';
import { recordWisdomHistory } from './types';
import {
  WISDOM_LIBRARY,
  formatWisdomSource,
  getWisdomById,
  selectWisdom,
  type WisdomCategory,
} from './wisdom';

const ALL_CATEGORIES: WisdomCategory[] = [
  'slacking',
  'streak',
  'deadline',
  'peak',
  'upgrade',
  'season',
  'weekly',
  'planning',
  'reflection',
];

describe('WISDOM_LIBRARY & contextual Smart Coach selection', () => {
  it('does not mix human commentary into selected Prophetic quotations or unstable references', () => {
    const entryById = (id: string) => getWisdomById(id);
    expect(entryById('deadline-x-1')?.textAr).toBe('إنما الأعمال بالخواتيم.');
    expect(entryById('weekly-x-2')?.textAr).toBe('القصدَ القصدَ تبلغوا.');
    expect(entryById('season-hadith-friday')?.bookAr).toContain('(1047)');
    expect(entryById('season-hadith-one-day-fast')?.textEn).toContain('seventy years');
    expect(entryById('deadline-hadith-badiro')?.textAr).toContain('فتناً كقطع الليل المظلم');
    expect(entryById('reflection-hadith-mulk')?.textAr).toContain('لرجل');
    expect(entryById('reflection-hadith-mulk')?.bookAr).toContain('(2891)');
    expect(entryById('reflection-hadith-mulk')?.bookAr).toContain('(1400)');
    expect(entryById('planning-hadith-istikhara-tawakkul')?.textAr).toContain(
      'مَن جَعَلَ الهُمومَ هَمًّا واحِدًا',
    );
    expect(entryById('planning-hadith-istikhara-tawakkul')?.textAr).not.toMatch(
      /معنى الحديث/,
    );
    expect(entryById('planning-hadith-istikhara-tawakkul')?.textEn).not.toMatch(
      /In meaning/,
    );
    expect(entryById('reflection-x-8')?.textAr).toContain('أَيُّ النَّاسِ أَفْضَلُ؟');
    expect(entryById('reflection-x-8')?.textAr).toContain('كُلُّ مَخْمُومِ الْقَلْبِ');
    expect(entryById('reflection-x-8')?.bookAr).toBe('سنن ابن ماجه (4216)');
    expect(entryById('streak-x-19')?.textAr).toContain('ثنتي عشرةَ ركعةً');
    expect(entryById('upgrade-x-17')?.textAr).toContain('أثقلُ في ميزانِ المؤمنِ');
    expect(entryById('weekly-x-14')?.textAr).toContain('ولا يُنزَعُ من شيءٍ إلا شانَه');
    expect(entryById('weekly-x-6')?.textAr).toContain('نعمة الله عليكم');
    expect(entryById('upgrade-x-1')?.textEn).not.toContain('beneficial');
    expect(entryById('season-hadith-mon-thu')?.bookAr).toBe('سنن الترمذي (747)');
    expect(entryById('streak-x-2')?.bookAr).toBe('سنن الترمذي (3375)');
    expect(entryById('upgrade-hadith-quran-rank')?.bookAr).toContain('(2914)');
    expect(entryById('upgrade-hadith-quran-rank')?.bookAr).toContain('(1464)');
    expect(entryById('season-x-14')?.bookAr).toBe('صحيح مسلم (1174)');
    expect(entryById('season-x-14')?.textAr).toContain('وجدَّ وشدَّ المئزر');
    expect(entryById('deadline-x-16')?.bookAr).toBe('مسند الإمام أحمد (2803)');
    expect(entryById('deadline-x-16')?.textAr).toContain('واعلم أن في الصبر');
  });

  it('tags every Prophetic quotation with verifiable sourcing, grading, and a stable reference URL', () => {
    const prophetic = WISDOM_LIBRARY.filter(
      (entry) => entry.authorAr === 'حديث نبوي شريف',
    );
    expect(prophetic).toHaveLength(91);

    for (const entry of prophetic) {
      expect(entry.sourceType).toBe('hadith');
      expect(entry.bookAr.trim().length).toBeGreaterThan(3);
      expect(entry.bookEn.trim().length).toBeGreaterThan(3);
      expect(entry.gradeAr?.trim().length ?? 0).toBeGreaterThan(2);
      expect(entry.gradeEn?.trim().length ?? 0).toBeGreaterThan(2);
      expect(entry.bookAr).not.toContain('—');
      expect(entry.bookEn).not.toContain('—');
      expect(entry.sourceUrl).toMatch(
        /^https:\/\/(?:sunnah\.com\/(?:bukhari|muslim|abudawud|tirmidhi|ibnmajah|nasai):[0-9]+[a-z]?|dorar\.net\/hadith\/search\?q=.+)$/,
      );
      expect(entry.textAr).not.toMatch(/معنى الحديث|قال الراوي/);
      expect(entry.textEn).not.toMatch(/In meaning:|commentary:/i);
      expect(formatWisdomSource(entry, false)).toContain(entry.bookAr);
      expect(formatWisdomSource(entry, false)).toContain(entry.gradeAr);
      expect(formatWisdomSource(entry, true)).toContain(entry.gradeEn);
    }

    const quran = getWisdomById('upgrade-x-13');
    expect(quran?.sourceType).toBe('quran');
    expect(quran?.sourceUrl).toBe('https://quran.com/20/114');
    expect(quran?.gradeAr).toBeUndefined();
    expect(formatWisdomSource(quran!, false)).toBe('سورة طه 20:114');
  });

  it('matches the reviewed Prophetic wisdom integrity snapshot', () => {
    const rows = WISDOM_LIBRARY.filter((entry) => entry.sourceType === 'hadith').map(
      (entry) => [
        entry.id,
        entry.textAr,
        entry.textEn,
        entry.bookAr,
        entry.bookEn,
        entry.gradeAr,
        entry.gradeEn,
        entry.sourceType,
        entry.sourceUrl,
      ],
    );
    const digest = createHash('sha256').update(JSON.stringify(rows)).digest('hex');
    expect(digest).toBe('61d0e185c01797eee833ef12987ee1dbc57b017f4c5f20d2f5bcedf198f1bf27');
  });
  it('contains 1,188 authenticated bilingual entries evenly balanced across all 9 categories', () => {
    expect(WISDOM_LIBRARY.length).toBe(1188);

    const seenIds = new Set<string>();
    const seenArTexts = new Set<string>();
    for (const entry of WISDOM_LIBRARY) {
      expect(seenIds.has(entry.id)).toBe(false);
      seenIds.add(entry.id);

      expect(entry.textAr.trim().length).toBeGreaterThan(8);
      expect(entry.authorAr.trim().length).toBeGreaterThan(2);
      expect(entry.bookAr.trim().length).toBeGreaterThan(2);
      expect(entry.textEn.trim().length).toBeGreaterThan(8);
      expect(entry.authorEn.trim().length).toBeGreaterThan(2);
      expect(entry.bookEn.trim().length).toBeGreaterThan(2);
      if (entry.sourceType !== 'hadith') {
        expect(entry.textAr).not.toMatch(/[?؟]/);
        expect(entry.textEn).not.toMatch(/[?؟]/);
      }
      expect(entry.tags.length).toBeGreaterThan(0);

      // No duplicate Arabic quotes (even ignoring diacritics/punctuation)
      const normalizedAr = entry.textAr
        .replace(/[\u064B-\u065F\u0670\u0640\s.,،؛:!«»"'()\-—]/g, '')
        .replace(/[أإآ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي');
      expect(seenArTexts.has(normalizedAr)).toBe(false);
      seenArTexts.add(normalizedAr);

      expect(getWisdomById(entry.id)?.id).toBe(entry.id);
    }

    for (const cat of ALL_CATEGORIES) {
      const count = WISDOM_LIBRARY.filter((e) => e.category === cat).length;
      expect(count).toBe(132);
    }
  });

  it('selects contextually relevant entries using preferredTags', () => {
    const fridayPick = selectWisdom('season', '2026-04-17', 'friday', [], {
      preferredTags: ['friday', 'quran', 'prayer'],
      sessionSeed: 'launch-1',
    });
    expect(
      fridayPick.tags.some((t) => t === 'friday' || t === 'quran' || t === 'prayer'),
    ).toBe(true);

    const ramadanPick = selectWisdom('season', '2026-03-01', 'ramadan', [], {
      preferredTags: ['ramadan', 'quran', 'fasting'],
      sessionSeed: 'launch-1',
    });
    expect(
      ramadanPick.tags.some((t) => t === 'ramadan' || t === 'quran' || t === 'fasting'),
    ).toBe(true);

    const nightPick = selectWisdom('planning', '2026-04-17', 'tomorrow', [], {
      preferredTags: ['night', 'time_value', 'tawakkul'],
      sessionSeed: 'launch-1',
    });
    expect(
      nightPick.tags.some((t) => t === 'night' || t === 'time_value' || t === 'tawakkul'),
    ).toBe(true);
  });

  it('rotates through 50 fresh non-repeating quotes across consecutive app opens with history', () => {
    const shown: string[] = [];
    for (let launch = 1; launch <= 50; launch += 1) {
      const picked = selectWisdom('slacking', '2026-04-17', 'today', shown, {
        preferredTags: ['procrastination', 'time_value'],
        sessionSeed: `launch-${launch}`,
      });
      expect(shown).not.toContain(picked.id);
      shown.push(picked.id);
    }
    expect(new Set(shown).size).toBe(50);
  });

  it('produces fresh contextual wisdom across simulated app opens in buildSmartMotivation', () => {
    const now = new Date(2026, 3, 17, 9, 30); // Friday morning
    let settings: ReturnType<typeof recordWisdomHistory> | undefined;
    const seenIds = new Set<string>();

    for (let launch = 1; launch <= 12; launch += 1) {
      const snap = buildSmartMotivation({
        goals: [],
        tasks: [],
        wirds: [],
        reflections: [],
        coachSettings: settings,
        now,
        sessionSeed: `launch-${launch}`,
      });
      expect(seenIds.has(snap.dailyWisdom.id)).toBe(false);
      seenIds.add(snap.dailyWisdom.id);
      settings = recordWisdomHistory(settings, snap.dailyWisdom.id, 120);
    }

    expect(seenIds.size).toBe(12);
    expect(settings?.wisdomHistory?.length).toBe(12);
  });

  it('matches Friday seasonal wisdom tags on a Friday', () => {
    const friday = new Date(2026, 3, 17, 10, 0); // 2026-04-17 is Friday
    const prompts = detectSeasonalPrompts(friday, { sessionSeed: 'launch-1' });
    const fridayPrompt = prompts.find((p) => p.id === 'season:friday');
    expect(fridayPrompt).toBeDefined();
    expect(
      fridayPrompt!.wisdom.tags.some((t) => t === 'friday' || t === 'quran' || t === 'prayer'),
    ).toBe(true);
  });

  it('retains up to 250 items by default in recordWisdomHistory', () => {
    let settings = recordWisdomHistory(undefined, 'w-0');
    for (let i = 1; i < 280; i += 1) {
      settings = recordWisdomHistory(settings, `w-${i}`);
    }
    expect(settings.wisdomHistory?.length).toBe(250);
    expect(settings.wisdomHistory?.[0]).toBe('w-30');
    expect(settings.wisdomHistory?.[249]).toBe('w-279');
  });
});
