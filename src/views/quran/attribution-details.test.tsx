import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it} from 'vitest';
import {AttributionDetails} from './UnderstandingSheet';

describe('AttributionDetails', () => {
  it('يضع نسبة المصدر داخل تفاصيل مغلقة افتراضيًا', () => {
    const html = renderToStaticMarkup(
      <AttributionDetails label="المصدر"><p>المصدر: التفسير الميسر</p></AttributionDetails>,
    );
    expect(html).toContain('qm-attribution-details');
    expect(html).toContain('<details');
    expect(html).not.toContain('<details open');
    expect(html).toContain('<summary>المصدر</summary>');
    // النسبة نفسها ما زالت موجودة داخل التفاصيل (مطلوبة للترخيص)
    expect(html).toContain('المصدر: التفسير الميسر');
  });

  it('يستخدم عنوانًا إنجليزيًا عند الإنجليزية', () => {
    const html = renderToStaticMarkup(
      <AttributionDetails label="Source"><p>Source: Tafsir</p></AttributionDetails>,
    );
    expect(html).toContain('<summary>Source</summary>');
  });
});
