import {beforeEach, describe, expect, it, vi} from 'vitest';
import {
  SCHEMA_META_KEY,
  migrateKey,
  readJson,
  readSchemaVersions,
  schemaVersionOf,
  setSchemaVersion,
  writeJson,
} from './versioned';

let data: Map<string, string>;

beforeEach(() => {
  data = new Map();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => { data.set(k, v); },
      removeItem: (k: string) => { data.delete(k); },
    },
  });
});

describe('طبقة التخزين المُصدَّرة', () => {
  it('يسجّل إصدار كل مفتاح في مفتاح وصف واحد', () => {
    setSchemaVersion('a', 2);
    setSchemaVersion('b', 1);
    expect(readSchemaVersions()).toEqual({a: 2, b: 1});
    expect(schemaVersionOf('a')).toBe(2);
    expect(schemaVersionOf('unknown-key')).toBe(0);
  });

  it('يتعامل مع وصف تالف بدون رمي', () => {
    data.set(SCHEMA_META_KEY, 'not-json');
    expect(readSchemaVersions()).toEqual({});
  });

  it('يقرأ ويكتب JSON ويعيد undefined للمحتوى التالف', () => {
    writeJson('k', {x: 1});
    expect(readJson('k')).toEqual({x: 1});
    data.set('k', 'broken');
    expect(readJson('k')).toBeUndefined();
    expect(readJson('missing')).toBeUndefined();
  });

  it('يشغّل الترحيل مرة واحدة فقط ثم يثبّت الإصدار', () => {
    let stored: unknown = {n: 1};
    const calls: number[] = [];
    const migrate = (from: number, value: unknown) => {
      calls.push(from);
      return {...(value as object), n: (value as {n: number}).n + 1};
    };
    const first = migrateKey('k', 2, () => stored, v => { stored = v; }, migrate);
    expect(first.migrated).toBe(true);
    expect(first.value).toEqual({n: 3});
    expect(calls).toEqual([0, 1]);
    const second = migrateKey('k', 2, () => stored, v => { stored = v; }, migrate);
    expect(second.migrated).toBe(false);
    expect(calls).toEqual([0, 1]);
  });

  it('يثبّت الإصدار بلا ترحيل عندما لا توجد بيانات', () => {
    const result = migrateKey('empty', 3, () => undefined, () => { throw new Error('should not write'); }, () => ({}));
    expect(result.migrated).toBe(false);
    expect(schemaVersionOf('empty')).toBe(3);
  });
});
