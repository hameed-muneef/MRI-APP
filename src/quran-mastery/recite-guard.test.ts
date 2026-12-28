import {afterEach, describe, expect, it, vi} from 'vitest';
import {applyAssessment, createRecallAttempt, createSession} from './engine';
import {createEmptyMasteryState} from './storage';
import {reciteAttemptHideMode, reciteRevealHelp, reciteStartsHidden, trackReciteStart} from './recite-guard';
import type {AssessmentLabel, HideMode, RecallHelpEvent, SessionStage} from './types';

const range = {surah: 18, ayahStart: 1, ayahEnd: 3};
let count = 0;
const id = () => `id-${++count}`;

function assess(hideMode: HideMode, helpEvents: RecallHelpEvent[], at: string, label: AssessmentLabel = 'good') {
  const root = createEmptyMasteryState();
  const session = createSession({purpose: 'new', passageId: 'p', range, newId: id});
  const attempt = {
    ...createRecallAttempt({sessionId: session.id, range, hideMode, newId: id}),
    completedAt: at,
    helpEvents,
  };
  return applyAssessment(
    {...root, sessions: [...root.sessions, session], recallAttempts: [...root.recallAttempts, attempt]},
    {passageId: 'p', attemptId: attempt.id, label, newId: id, now: new Date(at)},
  );
}

afterEach(() => { vi.unstubAllGlobals(); });

describe('Hifz recite step hides the passage before the attempt is recorded', () => {
  it('starts hidden on the recite step only', () => {
    expect(reciteStartsHidden('recite')).toBe(true);
    const others: SessionStage[] = ['listen', 'understand', 'memorize', 'connect', 'assess'];
    expect(others.map(reciteStartsHidden)).toEqual([false, false, false, false, false]);
  });

  it('records a full recall test only when the step started hidden', () => {
    expect(reciteAttemptHideMode(true)).toBe('E');
    expect(reciteAttemptHideMode(false)).toBe('B');
  });

  it('records a reveal as a help event only while the text was hidden', () => {
    expect(reciteRevealHelp(true, 18, '2026-12-22T12:00:00Z')).toEqual({kind: 'reveal_all', surah: 18, at: '2026-12-22T12:00:00Z'});
    expect(reciteRevealHelp(false, 18, '2026-12-22T12:00:00Z')).toBeNull();
  });

  it('keeps the recite flag through the assess step', () => {
    // التقييم بعد التسميع ما يمسحش الحالة، وإلا المحاولة تتسجل B رغم إن النص كان مخفي.
    let flag = trackReciteStart(false, 'listen');
    expect(flag).toBe(false);
    flag = trackReciteStart(flag, 'memorize');
    expect(flag).toBe(false);
    flag = trackReciteStart(flag, 'recite');
    expect(flag).toBe(true);
    flag = trackReciteStart(flag, 'assess');
    expect(flag).toBe(true);
    // وجلسة جديدة بتبدأ من الاستماع فترجّعها false.
    expect(trackReciteStart(flag, 'listen')).toBe(false);
  });

  it('counts the attempt as unassisted only when nothing was revealed', () => {
    const clean = assess(reciteAttemptHideMode(true), [], '2026-12-22T12:00:00Z');
    expect(clean.outcome.projection.evidence).toHaveLength(1);
    expect(clean.outcome.schedule.intervalIndex).toBe(1);

    const reveal = reciteRevealHelp(true, 18, '2026-12-22T12:00:00Z');
    const revealed = assess(reciteAttemptHideMode(true), reveal ? [reveal] : [], '2026-12-22T12:00:00Z');
    expect(revealed.outcome.projection.evidence).toHaveLength(0);
    expect(revealed.outcome.schedule.intervalIndex).toBe(0);

    const visible = assess(reciteAttemptHideMode(false), [], '2026-12-22T12:00:00Z');
    expect(visible.outcome.projection.evidence).toHaveLength(0);
    expect(visible.outcome.schedule.intervalIndex).toBe(0);
  });
});
