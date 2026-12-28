import {describe, expect, it} from 'vitest';
import {filterUnread} from './notification-view';

describe('notification view filter', () => {
  const rows = [{id: 'a', read_at: null}, {id: 'b', read_at: '2026-12-22T10:00:00Z'}];

  it('drops a row as soon as it is marked read while unread-only is on', () => {
    expect(filterUnread(rows, true).map(row => row.id)).toEqual(['a']);
    const marked = rows.map(row => (row.id === 'a' ? {...row, read_at: '2026-12-22T11:00:00Z'} : row));
    expect(filterUnread(marked, true)).toEqual([]);
  });

  it('keeps every row when the filter is off', () => {
    expect(filterUnread(rows, false)).toHaveLength(2);
  });
});
