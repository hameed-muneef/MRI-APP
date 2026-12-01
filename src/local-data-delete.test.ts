import {afterEach,describe,expect,it,vi} from 'vitest';
import {deleteAllLocalData} from './local-backup';

function memoryStorage(initial:Record<string,string>){
  const map=new Map(Object.entries(initial));
  return {
    getItem:(k:string)=>map.has(k)?map.get(k)!:null,
    setItem:(k:string,v:string)=>{map.set(k,v)},
    removeItem:(k:string)=>{map.delete(k)},
    clear:()=>map.clear(),
    key:(i:number)=>Array.from(map.keys())[i]??null,
    get length(){return map.size},
    dump:()=>Object.fromEntries(map),
  };
}

function fakeIndexedDb(existing:string[], blocked:string[]=[]){
  const deleted:string[]=[];
  return {
    deleted,
    databases:async()=>existing.map(name=>({name})),
    deleteDatabase:(name:string)=>{
      const request:{onsuccess:null|(()=>void);onerror:null|(()=>void);onblocked:null|(()=>void)}={
        onsuccess:null,onerror:null,onblocked:null,
      };
      setTimeout(()=>{
        if(blocked.includes(name)){request.onblocked?.();return}
        deleted.push(name);
        request.onsuccess?.();
      },0);
      return request;
    },
  };
}

function fakeCaches(names:string[]){
  const removed:string[]=[];
  return {
    removed,
    keys:async()=>names,
    delete:async(name:string)=>{removed.push(name);return true},
  };
}

afterEach(()=>vi.unstubAllGlobals());

describe('PR-06 · حذف البيانات يغطي كل الطبقات',()=>{
  it('يحذف مفاتيح التخزين وقواعد IndexedDB وذاكرات التلاوات، ويعيد تقريرًا',async()=>{
    const storage=memoryStorage({
      'rabbani-v1':'{}',
      'rabbani-theme-v1':'dark',
      'rabbani-quran-offline-audio-v1':'[]',
      'rabbani-native-prayer-ids-v1':'[1]',
      'other-app-key':'x',
    });
    const idb=fakeIndexedDb(['rabbani-mastery-recordings-v1','rabbani-sounds','some-other-db']);
    const cacheStore=fakeCaches(['rabbani-quran-audio-v1','workbox-precache-v2']);
    vi.stubGlobal('localStorage',storage);
    vi.stubGlobal('window',{localStorage:storage});
    vi.stubGlobal('indexedDB',idb);
    vi.stubGlobal('caches',cacheStore);

    const report=await deleteAllLocalData();

    expect(report.storageKeys).toEqual(expect.arrayContaining(['rabbani-v1','rabbani-theme-v1','rabbani-quran-offline-audio-v1']));
    expect(storage.dump()['rabbani-v1']).toBeUndefined();
    // معرّفات المنبهات الأصلية تبقى كي يستطيع المجدوِل إلغاء ما جُدول فعلًا
    expect(storage.dump()['rabbani-native-prayer-ids-v1']).toBe('[1]');
    expect(storage.dump()['other-app-key']).toBe('x');
    expect(idb.deleted).toEqual(['rabbani-mastery-recordings-v1','rabbani-sounds']);
    expect(cacheStore.removed).toEqual(['rabbani-quran-audio-v1']);
    expect(report.databases).toHaveLength(2);
    expect(report.caches).toEqual(['rabbani-quran-audio-v1']);
    expect(report.failed).toEqual([]);
  });

  it('قاعدة مفتوحة في تاب آخر تُبلَّغ كفشل لا كنجاح',async()=>{
    const storage=memoryStorage({'rabbani-v1':'{}'});
    const idb=fakeIndexedDb(['rabbani-sounds'],['rabbani-sounds']);
    vi.stubGlobal('localStorage',storage);
    vi.stubGlobal('window',{localStorage:storage});
    vi.stubGlobal('indexedDB',idb);
    vi.stubGlobal('caches',fakeCaches([]));

    const report=await deleteAllLocalData();
    expect(report.databases).toEqual(['rabbani-mastery-recordings-v1']);
    expect(report.failed).toEqual(['indexeddb:rabbani-sounds']);
  });

  it('يعمل بلا Cache API ولا indexedDB.databases (WebView قديم)',async()=>{
    const storage=memoryStorage({'rabbani-v1':'{}'});
    vi.stubGlobal('localStorage',storage);
    vi.stubGlobal('window',{localStorage:storage});
    vi.stubGlobal('indexedDB',{deleteDatabase:(_name:string)=>{
      const request:{onsuccess:null|(()=>void);onerror:null|(()=>void);onblocked:null|(()=>void)}={onsuccess:null,onerror:null,onblocked:null};
      setTimeout(()=>request.onsuccess?.(),0);
      return request;
    }});
    vi.stubGlobal('caches',undefined);

    const report=await deleteAllLocalData();
    expect(report.databases).toEqual(['rabbani-mastery-recordings-v1','rabbani-sounds']);
    expect(report.caches).toEqual([]);
  });
});
