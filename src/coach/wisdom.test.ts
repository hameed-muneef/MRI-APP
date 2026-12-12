import { describe, expect, it } from 'vitest';
import { buildSmartMotivation, detectSeasonalPrompts } from './motivator';
import { recordWisdomHistory } from './types';
import {
  WISDOM_LIBRARY,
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
  it('contains 1,008 authenticated bilingual entries evenly balanced across all 9 categories', () => {
    expect(WISDOM_LIBRARY.length).toBe(1008);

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
      expect(entry.textAr).not.toMatch(/[?؟]/);
      expect(entry.textEn).not.toMatch(/[?؟]/);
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
      expect(count).toBe(112);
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
