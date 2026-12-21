import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import ErrorBoundary from './ErrorBoundary';
import { clearJsErrors, readJsErrors } from './telemetry';

// مسار `boundary` لا يُلتقط بأي اختبار آخر: أخطاء المكوّنات لا تمرّ على
// window.onerror، فلو نسينا ربط componentDidCatch بالسجل يبقى المسار ميتًا.
// نُشغّل المعالج نفسه على مكوّن حقيقي بدل محاكاة React (لا يوجد DOM في بيئة vitest).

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

/** مكوّن يرمي أثناء الرسم — نفس ما يفعله المستخدم عندما ينكسر مكوّن. */
function BrokenComponent(): never {
  throw new Error('نص المستخدم لا يجب أن يظهر في السجل');
}

describe('حدّ الخطأ يسجّل مسار boundary', () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = installMockStorage();
  });

  afterEach(() => {
    clearJsErrors();
  });

  it('componentDidCatch لمكوّن يرمي يضيف سجلًا نوعه boundary', () => {
    const boundary = new ErrorBoundary({children: null});
    expect(readJsErrors()).toHaveLength(0);

    // نُشغّل نفس المكوّن الذي ينكسر ثم نُمرّر ما يعطيه React للمعالج.
    try {
      BrokenComponent();
    } catch (error) {
      boundary.componentDidCatch(error, {
        componentStack: '\n    at BrokenComponent (src/BrokenComponent.tsx:41:9)\n    at App',
      } as never);
    }

    const records = readJsErrors();
    expect(records).toHaveLength(1);
    expect(records[0].kind).toBe('boundary');
    expect(records[0].where).toBe('src/BrokenComponent.tsx:41');
    // لا نص خطأ ولا نص مستخدم داخل السجل
    expect(JSON.stringify(records)).not.toContain('نص المستخدم');
    expect(store.get(KEY) ?? '').not.toContain('نص المستخدم');
  });

  it('لو غاب componentStack يُستعمل مكدس الخطأ نفسه', () => {
    const boundary = new ErrorBoundary({children: null});
    const error = new Error('boom');
    error.stack = 'Error: boom\n    at render (src/views/Home.tsx:12:3)';
    boundary.componentDidCatch(error, {componentStack: ''} as never);
    const [record] = readJsErrors();
    expect(record.kind).toBe('boundary');
    expect(record.where).toBe('src/views/Home.tsx:12');
  });
});
