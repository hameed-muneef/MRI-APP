import {afterEach,describe,expect,it,vi} from 'vitest';
import {appStateKeysToReset} from './ErrorBoundary';

function memoryStorage(initial:Record<string,string>){
  const map=new Map(Object.entries(initial));
  return {
    getItem:(k:string)=>map.has(k)?map.get(k)!:null,
    setItem:(k:string,v:string)=>{map.set(k,v)},
    removeItem:(k:string)=>{map.delete(k)},
    clear:()=>map.clear(),
    key:(i:number)=>Array.from(map.keys())[i]??null,
    get length(){return map.size},
  };
}

afterEach(()=>vi.unstubAllGlobals());

describe('PR-16 · إعادة الضبط في حاجز الأخطاء تصيب مفتاح المستخدم',()=>{
  it('مع مفتاح معروف: المفتاح ونسخته الاحتياطية فقط',()=>{
    expect(appStateKeysToReset('rabbani-v1-user-42')).toEqual(['rabbani-v1-user-42','rabbani-v1-user-42.bak']);
  });

  it('بلا مفتاح: كل مفاتيح حالة التطبيق لكل الحسابات، ولا يمسّ غيرها',()=>{
    vi.stubGlobal('localStorage',memoryStorage({
      'rabbani-v1':'{}',
      'rabbani-v1-user-a':'{}',
      'rabbani-v1-user-b.bak':'{}',
      'rabbani-theme-v1':'dark',
      'other-app':'x',
    }));
    expect(appStateKeysToReset().sort()).toEqual(['rabbani-v1','rabbani-v1-user-a','rabbani-v1-user-b.bak']);
  });

  it('لا يعيد مفتاحًا ثابتًا لا وجود له',()=>{
    vi.stubGlobal('localStorage',memoryStorage({'rabbani-v1-user-only':'{}'}));
    expect(appStateKeysToReset()).not.toContain('rabbani-v1');
  });
});
