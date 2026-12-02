import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {OPEN_SECTION_KEY, consumeOpenSection, peekOpenSection} from './NotificationSettings';

// بديل بسيط لـsessionStorage كي يعمل الاختبار في بيئة node بدون jsdom.
function makeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? (map.get(k) as string) : null),
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
  };
}

// يعيد إنتاج سبب عيب «التذكيرات القادمة بتفتح عام بدل المنبهات»:
// لو القراءة بتستهلك المفتاح، أول استدعاء للـinitializer (StrictMode/إعادة تركيب) بياخده
// والتاني بيرجع null فتصير التبويبة «عام».
describe('open-notif-section storage', () => {
  beforeEach(() => vi.stubGlobal('sessionStorage', makeStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it('peek لا يستهلك القيمة، فقراءتان متتاليتان ترجعان نفس القسم', () => {
    sessionStorage.setItem(OPEN_SECTION_KEY, 'reminders');
    expect(peekOpenSection()).toBe('reminders');
    expect(peekOpenSection()).toBe('reminders');
    expect(sessionStorage.getItem(OPEN_SECTION_KEY)).toBe('reminders');
  });

  it('consume يرجع القيمة ثم يمسحها، والقراءة بعدها null', () => {
    sessionStorage.setItem(OPEN_SECTION_KEY, 'tasks');
    expect(consumeOpenSection()).toBe('tasks');
    expect(peekOpenSection()).toBeNull();
    expect(consumeOpenSection()).toBeNull();
  });

  it('يرجع null لما مفيش طلب محفوظ', () => {
    expect(peekOpenSection()).toBeNull();
    expect(consumeOpenSection()).toBeNull();
  });
});
