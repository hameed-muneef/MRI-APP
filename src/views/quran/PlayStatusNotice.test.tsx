import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it} from 'vitest';
import {PlayStatusNotice, statusAction} from './PlayStatusNotice';
import {playReadiness} from './play-readiness';

describe('رسالة حالة زر التشغيل في المصحف', () => {
  it('السورة مش عند القارئ: بتظهر رسالة السبب مع إجراء «اختيار قارئ آخر»', () => {
    const readiness = playReadiness({hasReciter: true, hasMoshaf: true, surahInList: false});
    expect(readiness.ready).toBe(false);
    const html = renderToStaticMarkup(
      <PlayStatusNotice
        reason={readiness.reason as 'surah'}
        isEn={false}
        onRetry={() => {}}
        onChooseReciter={() => {}}
      />,
    );
    expect(html).toContain('mf-play-status');
    expect(html).toContain('role="status"');
    expect(html).toContain('السورة دي مش متاحة للقارئ المختار.');
    expect(html).toContain('اختيار قارئ آخر');
    expect(html).not.toContain('إعادة المحاولة');
    expect(statusAction('surah')).toBe('choose-reciter');
  });

  it('قائمة القراء لسه بتتحمّل: بتظهر رسالة تانية مع إجراء «إعادة المحاولة»', () => {
    const readiness = playReadiness({hasReciter: false, hasMoshaf: false, surahInList: true});
    expect(readiness.ready).toBe(false);
    const html = renderToStaticMarkup(
      <PlayStatusNotice
        reason={readiness.reason as 'reciters'}
        isEn={false}
        onRetry={() => {}}
        onChooseReciter={() => {}}
      />,
    );
    expect(html).toContain('قائمة القراء لسه بتتحمّل.');
    expect(html).toContain('إعادة المحاولة');
    expect(html).not.toContain('اختيار قارئ آخر');
    expect(statusAction('reciters')).toBe('retry');
  });

  it('الإجراء بيتبدّل مع السبب، والنص الإنجليزي بيتبع اللغة', () => {
    const html = renderToStaticMarkup(
      <PlayStatusNotice
        reason="surah"
        isEn
        onRetry={() => {}}
        onChooseReciter={() => {}}
      />,
    );
    expect(html).toContain('This surah is not available for the chosen reciter.');
    expect(html).toContain('Choose another reciter');
  });

  it('لما التشغيل جاهز مفيش رسالة أصلًا', () => {
    const readiness = playReadiness({hasReciter: true, hasMoshaf: true, surahInList: true});
    expect(readiness.ready).toBe(true);
    expect(readiness.reason).toBeNull();
  });
});
