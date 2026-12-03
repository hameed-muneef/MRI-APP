import {describe, expect, it} from 'vitest';
import {isAgendaScheduleMissed, orderTodayAgendaItems} from './agenda-order';

const at = (h: number, m: number) => new Date(2026, 11, 2, h, m, 0, 0);

describe('orderTodayAgendaItems', () => {
  it('shows the 4 closest upcoming tasks first and moves extra upcoming to laterToday', () => {
    const items = [
      {id: 't5', time: '22:00'},
      {id: 't2', time: '14:30'},
      {id: 't1', time: '14:10'},
      {id: 't4', time: '18:00'},
      {id: 't3', time: '16:00'},
    ];
    const result = orderTodayAgendaItems(items, at(14, 0), 4);
    expect(result.nextUp.map(r => r.id)).toEqual(['t1', 't2', 't3', 't4']);
    expect(result.laterToday.map(r => r.id)).toEqual(['t5']);
    expect(result.missed).toEqual([]);
  });

  it('moves passed tasks automatically to the bottom (missed) and keeps 4 upcoming at the top', () => {
    const items = [
      {id: 'past1', time: '09:00'},
      {id: 'past2', time: '13:30'},
      {id: 'u1', time: '14:15'},
      {id: 'u2', time: '15:00'},
      {id: 'u3', time: '16:00'},
      {id: 'u4', time: '17:00'},
      {id: 'untimed', time: ''},
    ];
    const result = orderTodayAgendaItems(items, at(14, 0), 4);
    expect(result.nextUp.map(r => r.id)).toEqual(['u1', 'u2', 'u3', 'u4']);
    expect(result.untimedIds).toEqual(['untimed']);
    expect(result.missed.map(r => r.id)).toEqual(['past1', 'past2']);
    expect(result.missed.every(r => r.state === 'missed')).toBe(true);
  });

  it('returns a rescheduled missed task back into nextUp once given a future time', () => {
    const before = orderTodayAgendaItems([{id: 'a', time: '12:00'}, {id: 'b', time: '15:00'}], at(14, 0), 4);
    expect(before.missed.map(r => r.id)).toEqual(['a']);

    const after = orderTodayAgendaItems([{id: 'a', time: '14:30'}, {id: 'b', time: '15:00'}], at(14, 0), 4);
    expect(after.missed).toEqual([]);
    expect(after.nextUp.map(r => r.id)).toEqual(['a', 'b']);
  });

  it('detects missed scheduled date/time accurately', () => {
    expect(isAgendaScheduleMissed('2026-12-02', '13:00', '2026-12-02', at(14, 0))).toBe(true);
    expect(isAgendaScheduleMissed('2026-12-02', '14:30', '2026-12-02', at(14, 0))).toBe(false);
    expect(isAgendaScheduleMissed('2026-12-01', '20:00', '2026-12-02', at(14, 0))).toBe(true);
    expect(isAgendaScheduleMissed('2026-12-03', '08:00', '2026-12-02', at(14, 0))).toBe(false);
  });
});
