import {describe,expect,it} from 'vitest';
import {BUNDLED_ADHAN_SOUNDS,EID_TAKBEERAT_SOUNDS} from './adhan-catalog';
import {BUNDLED_RAW_NAMES,adhanSoundState,checkAdhanSelectable,isEidTakbeer} from './adhan-availability';

const almulla=BUNDLED_ADHAN_SOUNDS[0];

describe('PR-05 · لا قناة إشعار بصوت غير موجود',()=>{
  it('الصوت المضمَّن جاهز بلا إنترنت',()=>{
    expect(adhanSoundState(almulla.rawName)).toBe('bundled');
    expect(checkAdhanSelectable(almulla)).toEqual({state:'bundled'});
  });

  it('الصوت المنزَّل جاهز، وغير المنزَّل مرفوض برسالة واضحة',()=>{
    expect(adhanSoundState('adhan_cdn_new',['adhan_cdn_new'])).toBe('downloaded');
    expect(adhanSoundState('adhan_cdn_new',[])).toBe('missing');
    const rejected=checkAdhanSelectable({rawName:'adhan_cdn_new',name:'صوت جديد'});
    expect(rejected.state).toBe('missing');
    expect(rejected.reason).toContain('غير منزَّل');
  });

  it('تكبيرات العيد ليست أذانًا عاديًا حتى لو كانت مضمَّنة',()=>{
    const eid=EID_TAKBEERAT_SOUNDS[0];
    expect(isEidTakbeer(eid.rawName)).toBe(true);
    const result=checkAdhanSelectable(eid,[eid.rawName]);
    expect(result.state).toBe('missing');
    expect(result.reason).toContain('تكبيرات العيد');
  });

  it('اسم فارغ لا ينتج حالة صالحة',()=>{
    expect(adhanSoundState('')).toBe('missing');
  });

  it('كل صوت في الكتالوج العادي له اسم ملف مضمَّن معروف',()=>{
    for(const entry of BUNDLED_ADHAN_SOUNDS){
      expect(BUNDLED_RAW_NAMES).toContain(entry.rawName);
      expect(checkAdhanSelectable(entry).state).toBe('bundled');
    }
  });
});
