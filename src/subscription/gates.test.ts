import { describe, expect, it } from 'vitest';
import {
  canChangeMosqueLocation,
  canCreateGoal,
  canDownloadOfflineAudio,
  canExportImportBackup,
  canUseAdvancedMuhasabah,
  canUseCustomAudioLibrary,
  canUseLongTermPlanners,
  canUseMonthlyDigest,
  canUseVoiceRecitation,
  isAdhanVoiceUnlocked,
  mergeGoalEdits,
  visibleGoals,
  visibleMosques,
} from './gates';

type Goal = { id: string; title: string };
const goals: Goal[] = [
  { id: '1', title: 'أ' },
  { id: '2', title: 'ب' },
  { id: '3', title: 'ج' },
  { id: '4', title: 'د' },
];

describe('canCreateGoal', () => {
  it('blocks the third goal for a free user when enforced', () => {
    expect(canCreateGoal(0, false, true)).toBe(true);
    expect(canCreateGoal(1, false, true)).toBe(true);
    expect(canCreateGoal(2, false, true)).toBe(false);
  });

  it('counts hidden goals too', () => {
    expect(canCreateGoal(goals.length, false, true)).toBe(false);
  });

  it('never limits premium users or an unenforced build', () => {
    expect(canCreateGoal(10, true, true)).toBe(true);
    expect(canCreateGoal(10, false, false)).toBe(true);
  });
});

describe('visibleGoals', () => {
  it('shows the first two goals only for a free user when enforced', () => {
    expect(visibleGoals(goals, false, true).map((g) => g.id)).toEqual(['1', '2']);
  });

  it('shows everything for premium and for an unenforced build', () => {
    expect(visibleGoals(goals, true, true)).toHaveLength(4);
    expect(visibleGoals(goals, false, false)).toHaveLength(4);
    expect(visibleGoals(goals, true, true)).toBe(goals);
  });

  it('keeps a short list untouched', () => {
    const two = goals.slice(0, 2);
    expect(visibleGoals(two, false, true)).toEqual(two);
  });
});

describe('mergeGoalEdits', () => {
  it('keeps hidden goals when the visible ones are edited', () => {
    const shown = visibleGoals(goals, false, true);
    const next = [
      { id: '1', title: 'أ²' },
      { id: '2', title: 'ب' },
    ];
    const merged = mergeGoalEdits(goals, shown, next);
    expect(merged.map((g) => g.id)).toEqual(['1', '2', '3', '4']);
    expect(merged[0].title).toBe('أ²');
  });

  it('does not duplicate a hidden goal that comes back', () => {
    const shown = visibleGoals(goals, false, true);
    const merged = mergeGoalEdits(goals, shown, [
      { id: '3', title: 'ج' },
      { id: '1', title: 'أ' },
    ]);
    // ‏2 حُذف فعلاً من القائمة الظاهرة، و3 لم يتكرر، و4 المخفي بقي.
    expect(merged.map((g) => g.id)).toEqual(['3', '1', '4']);
  });

  it('returns the next list unchanged when nothing is hidden', () => {
    const next = [{ id: '1', title: 'أ' }];
    expect(mergeGoalEdits(goals, goals, next)).toBe(next);
  });

  it('never deletes a goal that is only hidden', () => {
    const shown = visibleGoals(goals, false, true);
    const merged = mergeGoalEdits(goals, shown, []);
    expect(merged.map((g) => g.id)).toEqual(['3', '4']);
  });
});

describe('visibleMosques', () => {
  const mosques = [{ id: 'm1' }, { id: 'm2' }, { id: 'm3' }];

  it('shows only the nearest mosque for a free user when enforced', () => {
    expect(visibleMosques(mosques, false, true).map((m) => m.id)).toEqual(['m1']);
  });

  it('shows the whole list for premium and for an unenforced build', () => {
    expect(visibleMosques(mosques, true, true)).toHaveLength(3);
    expect(visibleMosques(mosques, false, false)).toHaveLength(3);
    expect(visibleMosques(mosques, true, true)).toBe(mosques);
  });

  it('handles an empty list', () => {
    expect(visibleMosques([], false, true)).toEqual([]);
  });
});

describe('canChangeMosqueLocation', () => {
  it('requires a subscription when enforced', () => {
    expect(canChangeMosqueLocation(false, true)).toBe(false);
    expect(canChangeMosqueLocation(true, true)).toBe(true);
  });

  it('never blocks an unenforced build', () => {
    expect(canChangeMosqueLocation(false, false)).toBe(true);
  });
});

describe('الربانيون بلس feature gates', () => {
  const gates = [
    canUseLongTermPlanners,
    canUseVoiceRecitation,
    canDownloadOfflineAudio,
    canUseAdvancedMuhasabah,
    canUseCustomAudioLibrary,
    canUseMonthlyDigest,
  ];

  it('require premium when enforced and stay open otherwise', () => {
    for (const gate of gates) {
      expect(gate(false, true)).toBe(false);
      expect(gate(true, true)).toBe(true);
      expect(gate(false, false)).toBe(true);
    }
  });

  it('keeps local backup export/import free always', () => {
    expect(canExportImportBackup(false, true)).toBe(true);
    expect(canExportImportBackup(true, true)).toBe(true);
    expect(canExportImportBackup(false, false)).toBe(true);
  });

  it('keeps the primary Adhan voice free and locks extra Muezzin voices when enforced', () => {
    expect(isAdhanVoiceUnlocked(0, false, true)).toBe(true);
    expect(isAdhanVoiceUnlocked(1, false, true)).toBe(false);
    expect(isAdhanVoiceUnlocked(3, true, true)).toBe(true);
    expect(isAdhanVoiceUnlocked(3, false, false)).toBe(true);
  });
});
