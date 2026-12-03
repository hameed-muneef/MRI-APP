// المسودة اللي المستخدم بيكتبها على آية مالهاش علاقة بحذف ملاحظة آية تانية.
import {describe, expect, it} from 'vitest';
import {autoScrollSpeedLabel, noteTextAfterDelete} from './MushafPages';

const notes = [
  {id: 'a', surah: 2, ayahStart: 5, body: 'ملاحظة الآية ٥'},
  {id: 'b', surah: 3, ayahStart: 7, body: 'ملاحظة آية تانية'},
];
const active = {s: 2, a: 5};

describe('noteTextAfterDelete', () => {
  it('حذف ملاحظة آية تانية ما بيمسحش المسودة المكتوبة', () => {
    expect(noteTextAfterDelete(notes, notes[1], active, 'b')).toBeNull();
  });

  it('حذف ملاحظة الآية المفتوحة يعرض الملاحظة الباقية لنفس الآية', () => {
    const withTwo = [...notes, {id: 'c', surah: 2, ayahStart: 5, body: 'ملاحظة تانية على نفس الآية'}];
    expect(noteTextAfterDelete(withTwo, withTwo[0], active, 'a')).toBe('ملاحظة تانية على نفس الآية');
  });

  it('حذف آخر ملاحظة على الآية المفتوحة يفضّي الحقل', () => {
    expect(noteTextAfterDelete(notes, notes[0], active, 'a')).toBe('');
  });

  it('مفيش آية مفتوحة → ما بيمسحش المسودة', () => {
    expect(noteTextAfterDelete(notes, notes[0], null, 'a')).toBeNull();
  });
});

describe('autoScrollSpeedLabel', () => {
  it('يعيد التسمية الأقرب على كامل نطاق شريط السرعة (40..1400)', () => {
    expect(autoScrollSpeedLabel(40)).toBe('بطيء جدًا');
    expect(autoScrollSpeedLabel(120)).toBe('بطيء جدًا');
    expect(autoScrollSpeedLabel(240)).toBe('بطيء');
    expect(autoScrollSpeedLabel(360)).toBe('متوسط');
    expect(autoScrollSpeedLabel(700)).toBe('سريع');
    expect(autoScrollSpeedLabel(1400)).toBe('الأسرع');
  });
});
