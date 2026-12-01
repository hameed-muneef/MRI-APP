import {afterEach,describe,expect,it,vi} from 'vitest';
import {createSeed,lastStateLoadReport,load,loadFromRaw} from './app-state';

const task=(id:string,extra:Record<string,unknown>={})=>({id,title:`مهمة ${id}`,period:'daily',done:false,optional:true,...extra});

function memoryStorage(initial:Record<string,string>={}){
  const map=new Map(Object.entries(initial));
  return {
    getItem:(key:string)=>map.has(key)?map.get(key)!:null,
    setItem:(key:string,value:string)=>{map.set(key,value)},
    removeItem:(key:string)=>{map.delete(key)},
    clear:()=>map.clear(),
    key:(index:number)=>Array.from(map.keys())[index]??null,
    get length(){return map.size},
    dump:()=>Object.fromEntries(map),
  };
}

afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks()});

describe('PR-02 · بيانات المستخدم لا تُمحى بسبب حقل مخالف',()=>{
  it('حقل ناقص: الباقي يبقى، والناقص يأخذ قيمته الافتراضية',()=>{
    const raw=JSON.stringify({tasks:[task('a')],lessonStep:4});
    const state=loadFromRaw(raw);
    expect(state.tasks.map(t=>t.id)).toEqual(['a']);
    expect(state.lessonStep).toBe(4);
    expect(state.goals).toEqual(createSeed().goals);
    expect(lastStateLoadReport()?.dropped).toEqual([]);
  });

  it('enum غريب: العنصر المخالف وحده يسقط، وبقية المهام تبقى',()=>{
    const raw=JSON.stringify({tasks:[task('a'),task('b',{period:'yearly'}),task('c')],lessonStep:2});
    const state=loadFromRaw(raw);
    expect(state.tasks.map(t=>t.id)).toEqual(['a','c']);
    expect(state.lessonStep).toBe(2);
    expect(lastStateLoadReport()?.dropped.join(' ')).toContain('tasks');
  });

  it('عنصر قائمة تالف: بقية القائمة تبقى',()=>{
    const raw=JSON.stringify({tasks:[task('a'),{id:'bad',title:7},task('c')]});
    const state=loadFromRaw(raw);
    expect(state.tasks.map(t=>t.id)).toEqual(['a','c']);
  });

  it('JSON مقطوع: نبدأ من القيم الافتراضية ونُبلّغ بذلك في التقرير',()=>{
    const state=loadFromRaw('{"tasks":[{"id":"a"');
    expect(state.tasks.length).toBe(createSeed().tasks.length);
    expect(lastStateLoadReport()?.jsonBroken).toBe(true);
  });

  it('قائمة أُسقطت بالكامل تعود لقيمها الافتراضية لا لقائمة فارغة',()=>{
    const raw=JSON.stringify({wirds:'ليست قائمة'});
    const state=loadFromRaw(raw);
    expect(state.wirds).toEqual(createSeed().wirds);
  });

  it('سجل تالف: المدخلات الصالحة تبقى والتالف يسقط',()=>{
    const raw=JSON.stringify({taskSchedules:{ok:{title:'أ',sourceLabel:'ب'},bad:{title:5}}});
    const state=loadFromRaw(raw);
    expect(Object.keys(state.taskSchedules??{})).toEqual(['ok']);
  });

  it('load يكتب نسخة .bak قبل أي كتابة بعد ترحيل جزئي',()=>{
    const raw=JSON.stringify({tasks:[task('a'),task('b',{period:'yearly'})]});
    const storage=memoryStorage({'rabbani-v1':raw});
    vi.stubGlobal('localStorage',storage);
    const state=load('rabbani-v1');
    expect(state.tasks.map(t=>t.id)).toEqual(['a']);
    expect(storage.dump()['rabbani-v1.bak']).toBe(raw);
    expect(lastStateLoadReport()?.backupKey).toBe('rabbani-v1.bak');
  });

  it('لا نسخة .bak لحالة سليمة',()=>{
    const raw=JSON.stringify(createSeed());
    const storage=memoryStorage({'rabbani-v1':raw});
    vi.stubGlobal('localStorage',storage);
    load('rabbani-v1');
    expect(storage.dump()['rabbani-v1.bak']).toBeUndefined();
  });
});
