import {describe, expect, it} from 'vitest';
import {playReadiness} from './play-readiness';

describe('جاهزية زر التشغيل في المصحف', () => {
  it('قائمة القراء لسه ما اتحمّلتش: الزر مش جاهز وبيقول السبب', () => {
    expect(playReadiness({hasReciter: false, hasMoshaf: false, surahInList: false}))
      .toEqual({ready: false, reason: 'reciters'});
    expect(playReadiness({hasReciter: true, hasMoshaf: false, surahInList: true}))
      .toEqual({ready: false, reason: 'reciters'});
  });

  it('السورة مش عند القارئ المختار: الزر مش جاهز بسبب تاني', () => {
    expect(playReadiness({hasReciter: true, hasMoshaf: true, surahInList: false}))
      .toEqual({ready: false, reason: 'surah'});
  });

  it('كل حاجة جاهزة', () => {
    expect(playReadiness({hasReciter: true, hasMoshaf: true, surahInList: true}))
      .toEqual({ready: true, reason: null});
  });
});
