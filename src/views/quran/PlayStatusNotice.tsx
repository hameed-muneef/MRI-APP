// src/views/quran/PlayStatusNotice.tsx
// رسالة حالة زر التشغيل في المصحف: بتظهر بس لما التشغيل مش متاح، وبتقول السبب
// وبتدي إجراء واحد مناسب (إعادة تحميل قائمة القراء أو اختيار قارئ آخر).
export type PlayStatusAction = 'retry' | 'choose-reciter';

export function statusAction(reason: 'reciters' | 'surah'): PlayStatusAction {
  return reason === 'reciters' ? 'retry' : 'choose-reciter';
}

export function PlayStatusNotice({
  reason,
  isEn,
  onRetry,
  onChooseReciter,
}: {
  reason: 'reciters' | 'surah';
  isEn: boolean;
  onRetry: () => void;
  onChooseReciter: () => void;
}) {
  const action = statusAction(reason);
  const text = reason === 'reciters'
    ? (isEn ? 'The reciter list is still loading.' : 'قائمة القراء لسه بتتحمّل.')
    : (isEn ? 'This surah is not available for the chosen reciter.' : 'السورة دي مش متاحة للقارئ المختار.');
  const actionLabel = action === 'retry'
    ? (isEn ? 'Retry' : 'إعادة المحاولة')
    : (isEn ? 'Choose another reciter' : 'اختيار قارئ آخر');
  return (
    <p className="mf-play-status" role="status">
      {text}
      <button
        type="button"
        className="mf-play-retry"
        onClick={action === 'retry' ? onRetry : onChooseReciter}
      >
        {actionLabel}
      </button>
    </p>
  );
}
