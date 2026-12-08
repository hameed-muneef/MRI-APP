// src/views/quran/play-readiness.ts
// هل زر التشغيل في المصحف قادر يشتغل فعلًا؟
// الزر قبل كده كان بيبان شغال و`playContinuousFrom` بترجع بهدوء (توست صغير) لما قائمة القراء
// لسه ما اتحمّلتش أو السورة مش موجودة عند القارئ المختار، فالمستخدم بيحس إن الزر مش شغال.
export type PlayUnavailableReason = 'reciters' | 'surah';

export type PlayReadiness = {
  ready: boolean;
  reason: PlayUnavailableReason | null;
};

export function playReadiness({
  hasReciter,
  hasMoshaf,
  surahInList,
}: {
  hasReciter: boolean;
  hasMoshaf: boolean;
  surahInList: boolean;
}): PlayReadiness {
  if (!hasReciter || !hasMoshaf) return {ready: false, reason: 'reciters'};
  if (!surahInList) return {ready: false, reason: 'surah'};
  return {ready: true, reason: null};
}
