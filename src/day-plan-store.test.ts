import {describe,it,expect} from 'vitest';
import {
  DAY_PLAN_MIGRATION_VERSION,
  carryForwardPlan,
  confirmedOnlyPlan,
  dateKeyOffset,
  emptyDayPlan,
  followRollover,
  isDateKey,
  migrateLegacyDayPlan,
  planActivityCount,
  planForDate,
  planHasContent,
  previousPlanDate,
  setPlanForDate,
  withPlanForDate,
  type DayPlan,
  type DayPlanState,
  type DayPlans,
} from './day-plan-store';
import {createSeed, loadFromRaw, today, type TaskSchedule} from './app-state';
import {storedStateSchema} from './state-schema';
import {createDayRecord} from './day-tracking';

const plan=(titles:string[],extra:Partial<DayPlan>={}):DayPlan=>({
  activities:{'after-fajr-0':titles.map((title,index)=>({id:`a${index}`,title,scheduleStatus:'confirmed' as const,timing:{anchor:'منتصف الليل',offset:8*60+index*30}}))},
  completed:{},
  workStart:'09:00',
  sleep:'23:00',
  ...extra,
});

const migrate=(state:DayPlanState,key:string)=>migrateLegacyDayPlan(state,key);

const titlesOf=(value?:DayPlan)=>Object.values(value?.activities??{}).flat().map(item=>item.title);

describe('plan store: plans are scoped to their own date',()=>{
  it('adding an activity to one date leaves every other date empty',()=>{
    const plans=setPlanForDate(undefined,'2026-12-22',plan(['قراءة ورد']));
    expect(titlesOf(planForDate(plans,'2026-12-22'))).toEqual(['قراءة ورد']);
    expect(planForDate(plans,'2026-12-21')).toBeUndefined();
    expect(planForDate(plans,'2026-12-23')).toBeUndefined();
    expect(plans['2026-12-23']).toBeUndefined();
  });

  it('edits a single date through withPlanForDate and drops an entry when asked to',()=>{
    const plans=setPlanForDate(undefined,'2026-12-22',plan(['أ']));
    const next=withPlanForDate(plans,'2026-12-22',current=>({...current!,workStart:'07:30'}));
    expect(next['2026-12-22'].workStart).toBe('07:30');
    expect(plans['2026-12-22'].workStart).toBe('09:00');
    expect(withPlanForDate(next,'2026-12-22',()=>undefined)['2026-12-22']).toBeUndefined();
  });

  it('an empty plan is not content: viewing a date must not create a plan',()=>{
    expect(planHasContent(undefined)).toBe(false);
    expect(planHasContent(emptyDayPlan())).toBe(false);
    expect(planActivityCount(plan(['']))).toBe(0);
    expect(planHasContent(plan(['ذكر']))).toBe(true);
  });

  it('builds the tracking plan from confirmed activities only',()=>{
    const day:DayPlan={
      activities:{
        'after-fajr-0':[{id:'a',title:'مؤكد',scheduleStatus:'confirmed'},{id:'b',title:'مبدئي',scheduleStatus:'initial'}],
        'after-asr-0':[{id:'c',title:'بلا حالة'}],
      },
      completed:{},workStart:'',sleep:'',
    };
    // المبدئي وحده يُستثنى؛ عمل بلا حالة يُعامل كما كان قبل التغيير (يدخل السجل)
    expect(Object.values(confirmedOnlyPlan(day).activities).flat().map(item=>item.id)).toEqual(['a','c']);
    // السجل يُبنى من خطة اليوم نفسه: الأعمال المؤكدة فقط
    const record=createDayRecord('2026-12-22',[{id:'after-fajr-0',title:'بعد الفجر'}],confirmedOnlyPlan(day),{'منتصف الليل':'00:00'},[]);
    expect(record.items.map(item=>item.title)).toEqual(['مؤكد']);
  });
});

describe('date keys',()=>{
  it('validates real calendar dates only',()=>{
    expect(isDateKey('2026-12-22')).toBe(true);
    expect(isDateKey('2026-02-31')).toBe(false);
    expect(isDateKey('22-12-2026')).toBe(false);
    expect(isDateKey('')).toBe(false);
  });

  it('walks across month and year boundaries on local dates',()=>{
    expect(dateKeyOffset('2026-12-31',1)).toBe('2027-01-01');
    expect(dateKeyOffset('2027-03-01',-1)).toBe('2027-02-28');
    expect(dateKeyOffset('2026-12-22',-1)).toBe('2026-12-21');
    expect(dateKeyOffset('2026-12-22',0)).toBe('2026-12-22');
  });

  it('rolls over only the keys that were following today',()=>{
    expect(followRollover('2026-12-22','2026-12-22','2026-12-23')).toBe('2026-12-23');
    expect(followRollover('2026-12-19','2026-12-22','2026-12-23')).toBe('2026-12-19');
    expect(followRollover('2026-12-25','2026-12-22','2026-12-23')).toBe('2026-12-25');
  });
});

describe('carry forward',()=>{
  it('copies the previous day plan into an empty day with new ids and keeps its status',()=>{
    const plans:DayPlans={'2026-12-21':plan(['أذكار الصباح','ورد القرآن'])};
    let counter=0;
    const result=carryForwardPlan(plans,{},'2026-12-22',{newId:()=>`copy-${++counter}`});
    expect(result.status).toBe('copied');
    expect(result.copied).toBe(2);
    expect(result.skipped).toBe(0);
    expect(result.source).toBe('2026-12-21');
    expect(titlesOf(result.plans['2026-12-22'])).toEqual(['أذكار الصباح','ورد القرآن']);
    expect(result.plans['2026-12-22'].workStart).toBe('09:00');
    expect(result.plans['2026-12-22'].sleep).toBe('23:00');
    const copied=Object.values(result.plans['2026-12-22'].activities).flat();
    expect(copied.map(item=>item.id)).toEqual(['copy-1','copy-2']);
    expect(copied.every(item=>item.scheduleStatus==='confirmed')).toBe(true);
    // خطة الأمس نفسها لا تتغيّر
    expect(titlesOf(result.plans['2026-12-21'])).toEqual(['أذكار الصباح','ورد القرآن']);
    expect(Object.values(result.plans['2026-12-21'].activities).flat().map(item=>item.id)).toEqual(['a0','a1']);
  });

  it('skips activities the target day already has, and keeps the target own work',()=>{
    const plans:DayPlans={'2026-12-21':plan(['أذكار الصباح','ورد القرآن']),'2026-12-22':plan(['ورد القرآن','مراجعة'])};
    const result=carryForwardPlan(plans,{},'2026-12-22',{newId:()=>'copy'});
    expect(result.copied).toBe(1);
    expect(result.skipped).toBe(1);
    expect(titlesOf(result.plans['2026-12-22']).sort()).toEqual(['أذكار الصباح','ورد القرآن','مراجعة'].sort());
  });

  it('reports nothing-new when every activity is already there',()=>{
    const plans:DayPlans={'2026-12-21':plan(['أذكار الصباح']),'2026-12-22':plan(['أذكار الصباح'])};
    const result=carryForwardPlan(plans,{},'2026-12-22');
    expect(result.status).toBe('nothing-new');
    expect(result.copied).toBe(0);
    expect(result.plans['2026-12-22']).toEqual(plans['2026-12-22']);
  });

  it('says there is nothing to copy when no earlier day has a plan',()=>{
    const result=carryForwardPlan(undefined,{},'2026-12-22');
    expect(result.status).toBe('no-source');
    expect(result.source).toBeUndefined();
    expect(result.copied).toBe(0);
    expect(result.plans).toEqual({});
    expect(previousPlanDate({},'2026-12-22')).toBeUndefined();
  });

  it('walks past an empty yesterday to the latest day that has a plan',()=>{
    const plans:DayPlans={'2026-12-18':plan(['قديم']),'2026-12-20':plan(['أحدث']),'2026-12-21':emptyDayPlan(),'2026-12-25':plan(['مستقبلي'])};
    expect(previousPlanDate(plans,'2026-12-22')).toBe('2026-12-20');
    const result=carryForwardPlan(plans,{},'2026-12-22',{newId:()=>'x'});
    expect(result.source).toBe('2026-12-20');
    expect(titlesOf(result.plans['2026-12-22'])).toEqual(['أحدث']);
  });

  it('moves the activity alert to the target date instead of leaving it on the old one',()=>{
    const schedules:Record<string,TaskSchedule>={
      'dayplan:a0':{title:'أذكار الصباح',sourceLabel:'يومي مع الله',initialDate:'2026-12-21',initialTime:'08:00',notifyEnabled:true,remindBeforeMinutes:10},
      'other':{title:'x',sourceLabel:'y'},
    };
    const result=carryForwardPlan({'2026-12-21':plan(['أذكار الصباح'])},schedules,'2026-12-22',{newId:()=>'copy-1'});
    expect(result.alertsCopied).toBe(1);
    expect(result.schedules['dayplan:copy-1']).toMatchObject({title:'أذكار الصباح',initialDate:'2026-12-22',initialTime:'08:00',notifyEnabled:true,remindBeforeMinutes:10});
    expect(result.schedules['dayplan:a0']).toEqual(schedules['dayplan:a0']);
    expect(result.schedules.other).toEqual(schedules.other);
  });

  it('copies a plan into a future day too',()=>{
    const result=carryForwardPlan({'2026-12-22':plan(['ورد'])},{},'2026-12-29',{newId:()=>'f'});
    expect(titlesOf(result.plans['2026-12-29'])).toEqual(['ورد']);
  });
});

describe('migration of the single shared plan',()=>{
  const legacy=plan(['أذكار الصباح','ورد القرآن'],{completed:{a0:'2026-12-20'}});

  it('moves the old plan to today, deletes the old field and records the version',()=>{
    const result=migrate({dayPlan:legacy},'2026-12-22');
    expect(result.migrated).toBe(true);
    expect(result.reason).toBe('moved');
    expect(result.date).toBe('2026-12-22');
    expect(result.activities).toBe(2);
    expect(result.state.dayPlan).toBeUndefined();
    expect(result.state.dayPlanMigration).toBe(DAY_PLAN_MIGRATION_VERSION);
    expect(titlesOf(result.state.dayPlans?.['2026-12-22'])).toEqual(['أذكار الصباح','ورد القرآن']);
    expect(result.state.dayPlans?.['2026-12-22'].completed).toEqual({a0:'2026-12-20'});
    expect(result.state.dayPlans?.['2026-12-21']).toBeUndefined();
  });

  it('never runs twice on the same state',()=>{
    const once=migrate({dayPlan:legacy},'2026-12-22').state;
    const twice=migrateLegacyDayPlan(once,'2026-12-23');
    expect(twice.migrated).toBe(false);
    expect(twice.reason).toBe('already-migrated');
    expect(twice.state).toEqual(once);
    expect(twice.state.dayPlans?.['2026-12-23']).toBeUndefined();
    expect(twice.state.dayPlans?.['2026-12-22']).toBeDefined();
  });

  it('drops the old field even if a version marker is already present',()=>{
    const result=migrate({dayPlan:legacy,dayPlanMigration:DAY_PLAN_MIGRATION_VERSION,dayPlans:{'2026-12-22':plan(['جديد'])}},'2026-12-22');
    expect(result.migrated).toBe(false);
    expect(result.state.dayPlan).toBeUndefined();
    expect(titlesOf(result.state.dayPlans?.['2026-12-22'])).toEqual(['جديد']);
  });

  it('does not create a day for an empty legacy plan',()=>{
    const result=migrate({dayPlan:emptyDayPlan()},'2026-12-22');
    expect(result.migrated).toBe(true);
    expect(result.reason).toBe('empty-dropped');
    expect(result.state.dayPlans).toEqual({});
    expect(result.state.dayPlan).toBeUndefined();
  });

  it('merges into an existing plan for today without duplicating titles',()=>{
    const result=migrate({dayPlan:legacy,dayPlans:{'2026-12-22':plan(['أذكار الصباح','خاص'])}},'2026-12-22');
    expect(result.reason).toBe('merged-into-existing');
    expect(titlesOf(result.state.dayPlans?.['2026-12-22']).sort()).toEqual(['أذكار الصباح','خاص','ورد القرآن'].sort());
  });

  it('leaves a state without a legacy plan untouched',()=>{
    const state:DayPlanState={dayPlans:{'2026-12-21':plan(['أ'])}};
    const result=migrateLegacyDayPlan(state,'2026-12-22');
    expect(result.migrated).toBe(false);
    expect(result.reason).toBe('no-legacy');
    expect(result.state).toBe(state);
  });
});

describe('loading a stored state applies the migration exactly once',()=>{
  const legacyState=()=>({
    ...createSeed(),
    dayPlan:plan(['أذكار الصباح','ورد القرآن']),
    taskSchedules:{'dayplan:a0':{title:'أذكار الصباح',sourceLabel:'يومي مع الله',initialDate:'2026-12-20',initialTime:'08:00'}},
  });

  it('shows an existing user their old plan as today plan',()=>{
    const loaded=loadFromRaw(JSON.stringify(legacyState()));
    const key=today();
    expect(loaded.dayPlan).toBeUndefined();
    expect(loaded.dayPlanMigration).toBe(DAY_PLAN_MIGRATION_VERSION);
    expect(titlesOf(loaded.dayPlans?.[key])).toEqual(['أذكار الصباح','ورد القرآن']);
    expect(loaded.dayPlans?.[dateKeyOffset(key,-1)]).toBeUndefined();
    // التنبيهات القديمة تبقى كما هي، فلا يضيع تنبيه عمل
    expect(loaded.taskSchedules?.['dayplan:a0'].initialTime).toBe('08:00');
  });

  it('is idempotent across reloads and cannot move the plan to a later day',()=>{
    const first=loadFromRaw(JSON.stringify(legacyState()));
    const second=loadFromRaw(JSON.stringify(first));
    expect(second.dayPlans).toEqual(first.dayPlans);
    expect(second.dayPlanMigration).toBe(DAY_PLAN_MIGRATION_VERSION);
    expect(second.dayPlan).toBeUndefined();
  });

  it('keeps a clean state byte-identical in shape',()=>{
    const seed=createSeed();
    expect(loadFromRaw(JSON.stringify(seed))).toEqual(seed);
  });

  it('validates date-keyed plans and rejects a malformed one',()=>{
    expect(storedStateSchema.safeParse({dayPlans:{'2026-12-22':plan(['أ'])}}).success).toBe(true);
    expect(storedStateSchema.safeParse({dayPlans:{'2026-12-22':{activities:'bad'}}}).success).toBe(false);
    expect(storedStateSchema.safeParse({dayPlans:{'2026-12-22':plan(['أ'])},dayPlanMigration:1}).success).toBe(true);
  });

  it('drops only the malformed day and keeps the rest of the plans',()=>{
    const raw=JSON.stringify({...createSeed(),dayPlans:{'2026-12-20':plan(['سليم']),'2026-12-21':{activities:'bad'}}});
    const loaded=loadFromRaw(raw);
    expect(titlesOf(loaded.dayPlans?.['2026-12-20'])).toEqual(['سليم']);
    expect(loaded.dayPlans?.['2026-12-21']).toBeUndefined();
  });
});
