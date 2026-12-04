import {describe, expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import {resolveQuickJumps} from './quick-jump';

const asset = JSON.parse(readFileSync('public/quran/quran-hafs-uthmani.json', 'utf8')) as {
  surahs: {n: number; name: string}[];
  verses: {s: number; a: number; p: number}[];
};
const first = new Map<number, number>();
for (const v of asset.verses) if (!first.has(v.s)) first.set(v.s, v.p);
const run = (q: string) => resolveQuickJumps(asset.surahs, n => first.get(n), q, 604);

describe('الانتقال المباشر من البحث', () => {
  it('الكهف ← سورة 18 صفحة 293', () => {
    expect(run('الكهف')[0]).toEqual({kind: 'surah', surah: 18, name: 'الكهف', page: 293});
    expect(run('كهف')[0]).toMatchObject({surah: 18});
    expect(run('سورة الكهف')[0]).toMatchObject({surah: 18});
  });
  it('البقرة ← سورة 2 صفحة 2 (وبالتشكيل)', () => {
    expect(run('البقرة')[0]).toEqual({kind: 'surah', surah: 2, name: 'البقرة', page: 2});
    expect(run('ٱلۡبَقَرَةِ')[0]).toMatchObject({surah: 2});
  });
  it('«18»: صفحة 18 أولًا ثم سورة 18 (الكهف)', () => {
    expect(run('18')).toEqual([
      {kind: 'page', page: 18},
      {kind: 'surah', surah: 18, name: 'الكهف', page: 293},
    ]);
    expect(run('١٨')[0]).toEqual({kind: 'page', page: 18});
  });
  it('رقم خارج المدى أو نص لا يطابق ← لا شيء', () => {
    expect(run('0')).toEqual([]);
    expect(run('700')).toEqual([]);
    expect(run('')).toEqual([]);
    expect(run('زززز')).toEqual([]);
  });
  it('رقم أكبر من 114 صفحة فقط', () => {
    expect(run('200')).toEqual([{kind: 'page', page: 200}]);
  });
});
