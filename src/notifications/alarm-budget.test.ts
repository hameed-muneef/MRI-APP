import {describe,expect,it} from 'vitest';
import {ALARM_BUDGET,ALARM_BUDGET_SPLIT,ALARM_KINDS,ALARM_SPLIT_TOTAL,FAR_QUEUE_BUDGET,alarmLimits,totalRequested} from './alarm-budget';
import {FAR_QUEUE_MAX_ITEMS} from './native-prayer-scheduler';

describe('PR-07 · ميزانية منبهات واحدة تحت حد النظام',()=>{
  it('مجموع الحصص لا يتجاوز السقف',()=>{
    expect(ALARM_SPLIT_TOTAL).toBeLessThanOrEqual(ALARM_BUDGET);
    expect(ALARM_SPLIT_TOTAL).toBe(420);
  });

  it('الطابور البعيد + الأذان = السقف بالضبط، لا أكثر',()=>{
    expect(FAR_QUEUE_BUDGET + ALARM_BUDGET_SPLIT.prayer).toBe(ALARM_BUDGET);
    expect(FAR_QUEUE_MAX_ITEMS).toBe(FAR_QUEUE_BUDGET);
  });

  it('التوزيع بالأولوية: الأذان أولًا ثم التذكيرات ثم المهام ثم المراجعة',()=>{
    expect(ALARM_BUDGET_SPLIT.prayer).toBeGreaterThan(ALARM_BUDGET_SPLIT.reminder);
    expect(ALARM_BUDGET_SPLIT.reminder).toBeGreaterThan(ALARM_BUDGET_SPLIT.task);
    expect(ALARM_BUDGET_SPLIT.task).toBeGreaterThan(ALARM_BUDGET_SPLIT.review);
  });

  it('طلب ضخم من كل نوع لا يتجاوز السقف',()=>{
    const limits=alarmLimits({prayer:9999,reminder:9999,task:9999,review:9999});
    const total=ALARM_KINDS.reduce((sum,kind)=>sum+limits[kind],0);
    expect(total).toBeLessThanOrEqual(ALARM_BUDGET);
    expect(limits).toEqual({prayer:300,reminder:70,task:40,review:10});
  });

  it('الطلب الصغير يُعطى كاملًا، والفائض وحده يُحوَّل للمنبّه اليومي',()=>{
    const limits=alarmLimits({prayer:5,reminder:2,task:1,review:0});
    expect(limits).toEqual({prayer:5,reminder:2,task:1,review:0});
    expect(totalRequested({prayer:5,reminder:2,task:1,review:0})).toBe(8);
  });

  it('قيم سالبة أو كسرية لا تُنتج حصصًا غير صالحة',()=>{
    const limits=alarmLimits({prayer:-5,reminder:3.7});
    expect(limits.prayer).toBe(0);
    expect(limits.reminder).toBe(3);
  });
});
