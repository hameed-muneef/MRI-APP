import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearJsErrors,
  frameOf,
  installGlobalErrorCapture,
  jsErrorSummary,
  noteJsError,
  readJsErrors,
} from './telemetry';

const KEY = 'rabbani-js-errors-v1';

function installMockStorage() {
  const store = new Map<string, string>();
  const mock = {
    get length() {
      return store.size;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
  Object.defineProperty(globalThis, 'window', {configurable: true, value: {localStorage: mock, addEventListener() {}, removeEventListener() {}}});
  return store;
}

describe('رصد أخطاء الواجهة محليًا', () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = installMockStorage();
  });

  afterEach(() => {
    clearJsErrors();
  });

  it('لا يحتفظ بأي نص من رسالة الخطأ أو من المستخدم', () => {
    noteJsError('uncaught', 'src/App.tsx:42');
    const raw = store.get(KEY) ?? '';
    const [record] = readJsErrors();
    expect(record.kind).toBe('uncaught');
    expect(record.where).toBe('src/App.tsx:42');
    // السجل كله لا يحتوي إلا النوع والموضع والوقت
    expect(Object.keys(record).sort()).toEqual(['at', 'kind', 'where']);
    expect(raw).not.toContain('message');
  });

  it('يستخرج موضعًا نظيفًا من المكدس ويحذف الأصل والاستعلامات', () => {
    const stack = 'Error: something\n    at doThing (https://app.example/src/views/Home.tsx:120:15)\n    at other';
    expect(frameOf(stack)).toBe('src/views/Home.tsx:120');
    expect(frameOf('')).toBe('unknown');
    expect(frameOf('no frames here')).toBe('unknown');
  });

  it('يحتفظ بآخر ثلاثين خطأً فقط ويصف حالته بجملة عربية', () => {
    for (let i = 0; i < 40; i += 1) noteJsError('boundary', `src/x.tsx:${i}`);
    expect(readJsErrors()).toHaveLength(30);
    expect(jsErrorSummary()).toContain('خلل غير متوقع');
    clearJsErrors();
    expect(jsErrorSummary()).toBe('');
  });

  it('التثبيت والإزالة لا يرميان', () => {
    const uninstall = installGlobalErrorCapture();
    expect(typeof uninstall).toBe('function');
    expect(() => uninstall()).not.toThrow();
    expect(vi.isMockFunction(uninstall)).toBe(false);
  });
});
