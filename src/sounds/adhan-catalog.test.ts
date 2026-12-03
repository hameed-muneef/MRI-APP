import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  BUNDLED_ADHAN_SOUNDS,
  DEFAULT_ADHAN_ID,
  EID_TAKBEERAT_SOUND,
  EID_TAKBEERAT_SOUNDS,
  findOrdinaryAdhan,
  resolvePrayerAdhan,
} from './adhan-catalog';

const sha256 = (filePath: string) =>
  createHash('sha256').update(readFileSync(filePath)).digest('hex');

describe('adhan-catalog', () => {
  it('contains the 11 official ordinary Adhan recordings with Arabic labels and Android raw filenames', () => {
    expect(BUNDLED_ADHAN_SOUNDS).toHaveLength(11);
    expect(BUNDLED_ADHAN_SOUNDS.map((s) => s.rawName)).toEqual([
      'adhan_almulla',
      'adhan_ahmad',
      'adhan_madinah',
      'adhan_madinah2',
      'adhan_mohammed',
      'adhan_hamad',
      'adhan_alafasy',
      'adhan_qatami',
      'adhan_hamathani',
      'adhan_aqsa',
      'adhan_nabawi',
    ]);
    for (const entry of BUNDLED_ADHAN_SOUNDS) {
      expect(entry.isEidTakbeer).toBe(false);
      expect(entry.fileName).toBe(`${entry.rawName}.ogg`);
      expect(entry.url).toBe(`/sounds/adhan/${entry.fileName}`);
      expect(entry.name.trim().length).toBeGreaterThan(0);
    }
    expect(new Set(BUNDLED_ADHAN_SOUNDS.map((s) => s.fileName)).size).toBe(11);
    expect(new Set(BUNDLED_ADHAN_SOUNDS.map((s) => s.url)).size).toBe(11);
  });

  it('has 11 unique on-disk OGG files matching between public/sounds/adhan and android res/raw', () => {
    const publicHashes = new Set<string>();
    const rawHashes = new Set<string>();

    for (const entry of BUNDLED_ADHAN_SOUNDS) {
      const publicPath = resolve(process.cwd(), 'public/sounds/adhan', entry.fileName);
      const rawPath = resolve(process.cwd(), 'android/app/src/main/res/raw', entry.fileName);
      expect(existsSync(publicPath)).toBe(true);
      expect(existsSync(rawPath)).toBe(true);

      const pHash = sha256(publicPath);
      const rHash = sha256(rawPath);
      expect(rHash).toBe(pHash);
      publicHashes.add(pHash);
      rawHashes.add(rHash);
    }

    expect(publicHashes.size).toBe(11);
    expect(rawHashes.size).toBe(11);

    expect(EID_TAKBEERAT_SOUNDS).toHaveLength(1);
    for (const entry of EID_TAKBEERAT_SOUNDS) {
      const eidPublicPath = resolve(process.cwd(), 'public/sounds/adhan', entry.fileName);
      const eidRawPath = resolve(process.cwd(), 'android/app/src/main/res/raw', entry.fileName);
      expect(existsSync(eidPublicPath), entry.fileName).toBe(true);
      expect(existsSync(eidRawPath), entry.fileName).toBe(true);
      expect(sha256(eidRawPath), entry.fileName).toBe(sha256(eidPublicPath));
    }
  });

  it('keeps Eid Takbeerat separated and never resolves it as an ordinary prayer Adhan', () => {
    expect(EID_TAKBEERAT_SOUND.isEidTakbeer).toBe(true);
    expect(EID_TAKBEERAT_SOUND.rawName).toBe('takbeerat_eid');
    expect(EID_TAKBEERAT_SOUND.name).toBe('تكبيرات العيد');

    expect(findOrdinaryAdhan('eid')).toBeUndefined();
    expect(findOrdinaryAdhan('takbeer:eid')).toBeUndefined();
    expect(findOrdinaryAdhan('takbeerat_eid')).toBeUndefined();

    const resolvedFromEid = resolvePrayerAdhan('takbeer:eid', DEFAULT_ADHAN_ID);
    expect(resolvedFromEid.id).toBe('almulla');
    expect(resolvedFromEid.rawName).toBe('adhan_almulla');
  });

  it('resolves kept Adhans by id, soundId, or rawName and falls back for removed ones', () => {
    expect(findOrdinaryAdhan('madinah')?.name).toBe('أذان الحرم المدني');
    expect(findOrdinaryAdhan('adhan:madinah2')?.rawName).toBe('adhan_madinah2');
    expect(findOrdinaryAdhan('adhan_hamad')?.id).toBe('hamad');
    expect(findOrdinaryAdhan('adhan:alafasy')?.rawName).toBe('adhan_alafasy');
    expect(findOrdinaryAdhan('qatami')?.name).toBe('ناصر القطامي');
    expect(findOrdinaryAdhan('adhan_aqsa')?.id).toBe('aqsa');
    expect(findOrdinaryAdhan('nabawi')?.name).toBe('المدينة المنورة، المسجد النبوي');

    for (const removed of ['hadrawi', 'zubaidi', 'fajr_malmo', 'istanbul', 'shalqar', 'classic', 'ghana', 'casablanca', 'eid_malmo']) {
      expect(findOrdinaryAdhan(removed)).toBeUndefined();
      expect(findOrdinaryAdhan(`adhan:${removed}`)).toBeUndefined();
      expect(resolvePrayerAdhan(`adhan:${removed}`, DEFAULT_ADHAN_ID).id).toBe('almulla');
    }

    expect(resolvePrayerAdhan('adhan:ahmad', 'almulla').rawName).toBe('adhan_ahmad');
    expect(resolvePrayerAdhan('builtin:chime', 'mohammed').rawName).toBe('adhan_mohammed');
    expect(resolvePrayerAdhan('builtin:chime', 'alafasy').rawName).toBe('adhan_alafasy');
  });
});
