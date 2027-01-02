import {describe,expect,it} from 'vitest';
import {
  nextOccurrences,
  isDueOn,
  dueBetween,
  progressForPeriod,
  describeSchedule,
} from '../src/recurrence-engine';
import type { GoalStep } from '../src/goal-plan';

describe('recurrence engine: nextOccurrences', () => {
  it('daily: basic next 3 occurrences', () => {
    const schedule = { freq: 'daily' } as any;
    const occurrences = nextOccurrences(schedule, new Date(), 3);
    expect(occurrences).toHaveLength(3);
  });

  it('daily: every 2 days', () => {
    const schedule = { freq: 'daily', interval: 2 } as any;
    const occurrences = nextOccurrences(schedule, new Date(), 3);
    expect(occurrences).toHaveLength(3);
  });

  it('weekly: basic next 3 occurrences', () => {
    const schedule = {
      freq: 'weekly',
      byweekday: [1] // Monday
    } as any;
    const occurrences = nextOccurrences(schedule, new Date('2027-01-03'), 3); // Sunday
    expect(occurrences).toHaveLength(3);
  });

  it('monthly: basic next 3 occurrences on 1st', () => {
    const schedule = { freq: 'monthly', bymonthday: [1] } as any;
    const occurrences = nextOccurrences(schedule, new Date('2027-01-02'), 3);
    expect(occurrences).toHaveLength(3);
  });

  it('monthly: last day of month', () => {
    const schedule = { freq: 'monthly', bymonthday: [-1] } as any;
    const occurrences = nextOccurrences(schedule, new Date(), 3);
    expect(occurrences).toHaveLength(3);
  });

  it('custom: basic', () => {
    const schedule = { freq: 'custom' } as any;
    const occurrences = nextOccurrences(schedule, new Date(), 3);
    expect(occurrences).toHaveLength(3);
  });
});

describe('recurrence engine: isDueOn', () => {
  it('daily: always true', () => {
    const schedule = { freq: 'daily' } as any;
    const date = new Date('2027-01-05');
    expect(isDueOn(schedule, date)).toBe(true);
  });

  it('custom: always true', () => {
    const schedule = { freq: 'custom' } as any;
    const date = new Date('2027-01-05');
    expect(isDueOn(schedule, date)).toBe(true);
  });
});

describe('recurrence engine: dueBetween', () => {
  it('daily: between two dates', () => {
    const schedule = { freq: 'daily' } as any;
    const start = new Date('2027-01-01');
    const end = new Date('2027-01-05');
    const results = dueBetween(schedule, start, end);
    expect(results).toHaveLength(5); // Jan 1-5
  });

  it('weekly: between dates', () => {
    const schedule = {
      freq: 'weekly',
      byweekday: [1] // Monday
    } as any;
    const start = new Date('2027-01-01');
    const end = new Date('2027-01-31');
    const results = dueBetween(schedule, start, end);
    expect(results).toBeTruthy();
    expect(results?.length).toBeGreaterThan(0);
  });
});

describe('recurrence engine: progressForPeriod', () => {
  it('daily progress from logs only', () => {
    const logs = [
      { local_date: '2027-01-01', status: 'done' as const, value: 5 },
      { local_date: '2027-01-02', status: 'done' as const, value: 3 },
    ];
    const result = progressForPeriod(
      { id: 's1', title: 'Test', period: 'daily' as const, done: {} } as GoalStep,
      logs,
      'daily' as const
    );
    expect(result.done).toBe(2);
    expect(result.total).toBe(2);
    expect(result.value).toBe(8);
  });

  it('progress with partial and skipped from logs', () => {
    const logs = [
      { local_date: '2027-01-01', status: 'done' as const },
      { local_date: '2027-01-02', status: 'skipped' as const },
      { local_date: '2027-01-03', status: 'partial' as const, value: 2 },
    ];
    const result = progressForPeriod(
      { id: 's1', title: 'Test', period: 'daily' as const, done: {} } as GoalStep,
      logs,
      'daily' as const
    );
    // Counting only from logs: done=1 (one 'done' entry), total=3 (all 3 entries), value=2 (from partial)
    expect(result.done).toBe(1);
    expect(result.total).toBe(3);
    expect(result.value).toBe(2);
  });
});

describe('recurrence engine: describeSchedule', () => {
  it('daily description', () => {
    const result = describeSchedule({ freq: 'daily' } as any);
    expect(result).toBe('يومي');
  });

  it('daily every 2 days', () => {
    const result = describeSchedule({ freq: 'daily', interval: 2 } as any);
    expect(result).toBe('كل 2 أيام');
  });

  it('weekly description', () => {
    const result = describeSchedule({
      freq: 'weekly',
      byweekday: [1, 3] // Monday, Wednesday
    } as any);
    expect(result).toContain('أسبوع');
    expect(result).toContain('اثنين');
    expect(result).toContain('أربعاء');
  });

  it('monthly description contains "شهري"', () => {
    const result = describeSchedule({ freq: 'monthly', bymonthday: [1] } as any);
    expect(result).toContain('شهري');
  });

  it('yearly description', () => {
    const result = describeSchedule({ freq: 'yearly' } as any);
    expect(result).toContain('سنوي');
  });

  it('custom description', () => {
    const result = describeSchedule({ freq: 'custom' } as any);
    expect(result).toContain('مخصص');
  });
});