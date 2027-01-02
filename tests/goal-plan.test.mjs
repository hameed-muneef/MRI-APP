import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const source=readFileSync(new URL('../src/goal-plan.ts',import.meta.url),'utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {goalPeriodKey,goalPeriodLabel,formatGoalPeriodKey,formatGoalDateShort,goalIsoWeek,goalWeekKey,goalWeeksInYear,goalSteps,stepsForPeriod,daysToGoal,goalStepDueDate,formatGoalDate,isGoalDateInRange,goalStepOccurrence,goalStepCompleted,goalStepCompletedOn,setGoalStepDone,changeGoalStepPeriod}=await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

test('daily, Saturday-based weekly, and monthly progress keys roll over correctly',()=>{
  const friday=new Date(2026,9,23,12),saturday=new Date(2026,9,24,12),sunday=new Date(2026,9,25,12);
  assert.equal(goalPeriodKey('daily',friday),'2026-10-23');
  assert.equal(goalPeriodKey('daily',saturday),'2026-10-24');
  assert.equal(goalPeriodKey('weekly',friday),'2026-10-17');
  assert.equal(goalPeriodKey('weekly',saturday),'2026-10-24');
  assert.equal(goalPeriodKey('weekly',sunday),'2026-10-24');
  assert.equal(goalPeriodKey('monthly',saturday),'2026-10');
  assert.equal(goalPeriodKey('monthly',new Date(2026,10,1,12)),'2026-11');
  assert.equal(goalPeriodKey('yearly',new Date(2026,11,31,12)),'2026');
  assert.equal(goalPeriodKey('yearly',new Date(2027,0,1,12)),'2027');
});
test('period cards collect only matching steps across goals, including saved legacy goals',()=>{
  const goals=[{id:'a',title:'العلم',benefit:'النفع',steps:[{id:'a1',title:'قراءة',period:'daily',done:{}},{id:'a2',title:'إنهاء كتاب',period:'yearly',done:{'2026':true}}]},{id:'b',title:'الصحة',benefit:'القوة',steps:[{id:'b1',title:'رياضة',period:'daily',done:{}}]},{id:'old',title:'قديم',benefit:'خير',action:'مراجعة',period:'weekly'}];
  assert.deepEqual(stepsForPeriod(goals,'daily').map(item=>[item.goalTitle,item.step.title]),[['العلم','قراءة'],['الصحة','رياضة']]);
  assert.deepEqual(stepsForPeriod(goals,'weekly').map(item=>item.step.title),['مراجعة']);
  assert.equal(stepsForPeriod(goals,'monthly').length,0);
  assert.equal(stepsForPeriod(goals,'yearly')[0].step.done['2026'],true);
});
test('existing goals keep their action as a first plan step',()=>{
  assert.deepEqual(goalSteps({id:'old',title:'تعلم',benefit:'النفع',action:'قراءة يومية',period:'daily'}),[{id:'legacy-old',title:'قراءة يومية',period:'daily',done:{}}]);
});
test('custom date steps are one-time, use local calendar dates, and keep their completion history when edited',()=>{
  const step={id:'once',title:'قراءة فصل',period:'custom',customDate:'2026-10-31',done:{'2026-10-30':true}};
  assert.equal(goalPeriodKey(step.period,new Date(2026,9,31,23),step.customDate),'2026-10-31');
  assert.equal(goalStepDueDate(step,new Date(2026,10,1,0)),'2026-10-31');
  assert.match(formatGoalDate(step.customDate),/أكتوبر/);
  assert.equal(goalPeriodLabel('custom',step.customDate),formatGoalDate(step.customDate));
  const edited={...step,customDate:'2026-11-02'};
  assert.deepEqual(edited.done,{'2026-10-30':true});
  assert.equal(goalStepDueDate(edited),'2026-11-02');
  assert.equal(stepsForPeriod([{id:'g',title:'هدف',benefit:'',steps:[step]}],'custom').length,1);
});
test('daily goal steps occur per day within the inclusive deadline and completion is tied to its day',()=>{
  const goal={id:'active',createdAt:'2026-10-31',targetDate:'2026-11-05'};
  const step={id:'daily',title:'قراءة',period:'daily',done:{}};
  for(const date of ['2026-10-31','2026-11-01','2026-11-02','2026-11-03','2026-11-04','2026-11-05'])assert.equal(goalStepOccurrence(goal,step,date),true,date);
  assert.equal(goalStepOccurrence(goal,step,'2026-11-06'),false);
  const completed={...step,done:{'2026-11-02':true}};
  assert.equal(goalStepOccurrence(goal,completed,'2026-11-02'),false);
  assert.equal(goalStepOccurrence(goal,completed,'2026-11-03'),true);
  assert.equal(goalStepOccurrence({...goal,createdAt:'2026-11-01'},step,'2026-10-31'),false);
});
test('completion is checked only for the current day or period, while custom steps are one-time',()=>{
  const now=new Date(2026,10,26,12);
  const daily={id:'d',title:'يومي',period:'daily',done:{'2026-11-25':true}};
  assert.equal(goalStepCompleted(daily,now),false);
  assert.equal(goalStepCompletedOn(daily,'2026-11-25'),true);
  assert.equal(goalStepCompletedOn(daily,'2026-11-26'),false);
  assert.equal(goalStepCompleted({...daily,done:{'2026-11-26':true}},now),true);
  const weekly={id:'w',title:'أسبوعي',period:'weekly',done:{'2026-11-14':true}};
  assert.equal(goalStepCompleted(weekly,now),false);
  assert.equal(goalStepCompletedOn(weekly,'2026-11-18'),true);
  assert.equal(goalStepCompleted({...weekly,done:{'2026-11-21':true}},now),true);
  const monthly={id:'m',title:'شهري',period:'monthly',done:{'2026-10':true}};
  assert.equal(goalStepCompleted(monthly,now),false);
  assert.equal(goalStepCompleted({...monthly,done:{'2026-11':true}},now),true);
  const yearly={id:'y',title:'سنوي',period:'yearly',done:{'2025':true}};
  assert.equal(goalStepCompleted(yearly,now),false);
  assert.equal(goalStepCompleted({...yearly,done:{'2026':true}},now),true);
  const custom={id:'c',title:'مخصص',period:'custom',customDate:'2026-12-01',done:{'2026-11-20':true}};
  assert.equal(goalStepCompleted(custom,now),true);
  assert.equal(goalStepCompletedOn(custom,'2026-12-01'),true);
  assert.equal(goalStepOccurrence({id:'g',createdAt:'2026-11-01'},custom,'2026-12-01'),false);
});
test('setGoalStepDone toggles the current day or period without touching older history',()=>{
  const now=new Date(2026,10,26,12);
  const daily=setGoalStepDone({id:'d',title:'',period:'daily',done:{'2026-11-25':true}},true,now);
  assert.deepEqual(daily.done,{'2026-11-25':true,'2026-11-26':true});
  assert.deepEqual(setGoalStepDone(daily,false,now).done,{'2026-11-25':true});
  const weekly=setGoalStepDone({id:'w',title:'',period:'weekly',done:{'2026-11-14':true}},true,now);
  assert.deepEqual(weekly.done,{'2026-11-14':true,'2026-11-21':true});
  assert.deepEqual(setGoalStepDone(weekly,false,now).done,{'2026-11-14':true});
  const custom=setGoalStepDone({id:'c',title:'',period:'custom',customDate:'2026-12-01',done:{}},true,now);
  assert.deepEqual(custom.done,{'2026-11-26':true});
  assert.deepEqual(setGoalStepDone(custom,false,new Date(2026,11,5,12)).done,{});
});
test('changeGoalStepPeriod keeps history but clears the key that would falsely satisfy the new period',()=>{
  const now=new Date(2026,10,26,12);
  const daily={id:'s',title:'',period:'daily',done:{'2026-11-10':true,'2026-11-21':true,'2026-11-26':true}};
  const weekly=changeGoalStepPeriod(daily,'weekly',undefined,now);
  assert.equal(weekly.period,'weekly');
  assert.deepEqual(weekly.done,{'2026-11-10':true,'2026-11-26':true});
  assert.equal(goalStepCompleted(weekly,now),false);
  const weeklyDone={...weekly,done:{...weekly.done,'2026-11-21':true}};
  assert.equal(goalStepCompleted(weeklyDone,now),true);
  assert.deepEqual(changeGoalStepPeriod(weeklyDone,'weekly',undefined,now).done,weeklyDone.done);
  const custom=changeGoalStepPeriod(weeklyDone,'custom','2026-12-02',now);
  assert.equal(custom.period,'custom');
  assert.equal(custom.customDate,'2026-12-02');
  assert.deepEqual(custom.done,{});
  const backToDaily=changeGoalStepPeriod({...custom,done:{'2026-11-26':true}},'daily',undefined,now);
  assert.deepEqual(backToDaily.done,{});
  assert.equal(backToDaily.customDate,undefined);
  const editedCustom=changeGoalStepPeriod(custom,'custom','2026-12-05',now);
  assert.equal(editedCustom.customDate,'2026-12-05');
  assert.deepEqual(editedCustom.done,{});
});
test('custom and recurring occurrences stay inside the inclusive goal date range',()=>{
  const goal={id:'bounded',createdAt:'2026-10-31',targetDate:'2026-11-06'};
  const custom={id:'custom',title:'موعد',period:'custom',customDate:'2026-11-06',done:{}};
  assert.equal(goalStepOccurrence(goal,custom,'2026-11-06'),true);
  assert.equal(isGoalDateInRange(goal,'2026-10-30'),false);
  assert.equal(isGoalDateInRange(goal,'2026-11-07'),false);
  const weekly={id:'weekly',title:'أسبوعي',period:'weekly',done:{}};
  assert.equal(goalStepOccurrence(goal,weekly,'2026-11-06'),true);
  assert.equal(goalStepOccurrence(goal,weekly,'2026-11-01'),false);
  assert.equal(goalStepOccurrence(goal,weekly,'2026-11-13'),false);
  const monthlyGoal={...goal,createdAt:'2026-10-01',targetDate:'2026-10-31'};
  const monthly={id:'monthly',title:'شهري',period:'monthly',done:{}};
  assert.equal(goalStepOccurrence(monthlyGoal,monthly,'2026-10-31'),true);
  assert.equal(goalStepOccurrence(monthlyGoal,monthly,'2026-11-30'),false);
});
test('deadline counts calendar days, including same day and overdue',()=>{
  const now=new Date(2026,9,23,23,30);
  assert.equal(daysToGoal('2026-10-23',now),0);
  assert.equal(daysToGoal('2026-10-26',now),3);
  assert.equal(daysToGoal('2026-10-22',now),-1);
});
test('history labels use Arabic month names and Saturday-based week numbers across years',()=>{
  assert.match(goalPeriodLabel('monthly','2026-10'),/أكتوبر/);
  assert.match(goalPeriodLabel('daily','2026-10-22'),/أكتوبر/);
  assert.match(goalPeriodLabel('weekly','2026-10-24'),/43/);
  assert.match(goalPeriodLabel('weekly','2023-12-30'),/1.*2024/);
});
test('week selector uses Saturday–Friday weeks, including a week that belongs to the next year',()=>{
  assert.deepEqual(goalIsoWeek('2023-12-30'),{year:2024,week:1});
  assert.equal(goalWeekKey(2024,1),'2023-12-30');
  assert.equal(goalWeeksInYear(2024),53);
  assert.equal(goalWeeksInYear(2026),52);
});
test('period labels stay safe for legacy or malformed keys in both languages',()=>{
  assert.match(formatGoalPeriodKey('yearly','2026'),/2026/);
  assert.equal(formatGoalPeriodKey('yearly','2026',true),'Year 2026');
  assert.match(formatGoalPeriodKey('monthly','2026-10',true),/October 2026/);
  assert.equal(formatGoalPeriodKey('weekly','2026-10-24',true),'Week 43, 2026');
  assert.equal(formatGoalPeriodKey('daily','2026-10-22',true),'October 22, 2026');
  assert.equal(formatGoalDateShort('2026-10-22',true),'October 22, 2026');
  for(const key of ['bad','2026-13','']){
    assert.equal(formatGoalPeriodKey('daily',key),key);
    assert.equal(formatGoalPeriodKey('weekly',key),key);
    assert.equal(formatGoalPeriodKey('monthly',key),key);
    assert.equal(formatGoalPeriodKey('yearly',key),key);
    assert.equal(formatGoalPeriodKey('custom',key),key);
    assert.equal(formatGoalPeriodKey('custom',key,true),key);
    assert.equal(formatGoalDateShort(key),key);
  }
  assert.equal(formatGoalPeriodKey('daily','2026-10-22'),formatGoalPeriodKey('daily','2026-10-22'));
});
