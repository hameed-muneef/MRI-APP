import {describe, expect, it} from 'vitest';
import {resolveAyahSourceForMp3QuranReciter, resolveSingleAyahUrl} from './ayah-audio';

describe('per-ayah audio follows the selected riwayah', () => {
  it('never plays Warsh files for Al-Dosari’s Hafs moshaf', async () => {
    expect(resolveAyahSourceForMp3QuranReciter(178, 'حفص عن عاصم - مرتل')).toBeNull();
    expect(await resolveSingleAyahUrl(178, 'حفص عن عاصم - مرتل', 18, 1)).toBeNull();
  });

  it('keeps Al-Dosari’s Warsh moshaf on the Warsh folder', async () => {
    expect(resolveAyahSourceForMp3QuranReciter(178, 'ورش عن نافع - مرتل')).toEqual({
      kind: 'everyayah',
      folder: 'warsh/warsh_ibrahim_aldosary_128kbps',
    });
    expect(await resolveSingleAyahUrl(178, 'ورش عن نافع - مرتل', 18, 1)).toBe(
      'https://everyayah.com/data/warsh/warsh_ibrahim_aldosary_128kbps/018001.mp3',
    );
  });

  it('keeps Hafs reciters resolving as before', () => {
    expect(resolveAyahSourceForMp3QuranReciter(123, 'حفص عن عاصم - مرتل')).toEqual({kind: 'qurancom', recitationId: 7});
    expect(resolveAyahSourceForMp3QuranReciter(102, 'حفص عن عاصم - مرتل')).toEqual({kind: 'everyayah', folder: 'MaherAlMuaiqly128kbps'});
    expect(resolveAyahSourceForMp3QuranReciter(51, 'حفص عن عاصم - مجود')).toEqual({kind: 'qurancom', recitationId: 1});
    expect(resolveAyahSourceForMp3QuranReciter(118, 'المصحف المعلم')).toEqual({kind: 'qurancom', recitationId: 12});
    // بدون اسم مصحف (نداءات قديمة) نفترض حفص، وهو الوضع الافتراضي في التطبيق.
    expect(resolveAyahSourceForMp3QuranReciter(123)).toEqual({kind: 'qurancom', recitationId: 7});
  });

  it('does not fall back to Hafs audio for a non-Hafs riwayah', () => {
    // عبدالباسط: عنده مصحف ورش، ومافيش مجلد متحقَّق منه في EveryAyah هنا.
    expect(resolveAyahSourceForMp3QuranReciter(51, 'ورش عن نافع - مرتل')).toBeNull();
    // الحصري: قالون والدوري وورش، وكلها كانت هتشتغل بصوت حفص.
    expect(resolveAyahSourceForMp3QuranReciter(118, 'قالون عن نافع - مرتل')).toBeNull();
    expect(resolveAyahSourceForMp3QuranReciter(118, 'ورش عن نافع - مرتل')).toBeNull();
    expect(resolveAyahSourceForMp3QuranReciter(118, 'الدوري عن أبي عمرو - مرتل')).toBeNull();
    // الحذيفي: قالون وشعبة.
    expect(resolveAyahSourceForMp3QuranReciter(74, 'قالون عن نافع - مرتل')).toBeNull();
    // العفاسي: مصحف بالدوري غير حفص.
    expect(resolveAyahSourceForMp3QuranReciter(123, 'الدوري عن الكسائي - مرتل')).toBeNull();
  });
});
