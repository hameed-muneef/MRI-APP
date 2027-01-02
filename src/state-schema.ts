import {z} from 'zod';

// Validate every persisted branch before React consumes it. Missing fields from
// older exports are allowed; present fields must still have the right shape.
const str=z.string(), num=z.number().finite(), bool=z.boolean();
const rec=<T extends z.ZodType>(schema:T)=>z.record(z.string(),schema);
const obj=z.object;
const period=z.enum(['daily','weekly','monthly']);
const goalPeriod=z.enum(['daily','weekly','monthly','yearly','custom']);
const content=z.enum(['quran','hadith']);
const kind=z.enum(['quran_reading','quran_memorization','quran_revision','hadith_reading','hadith_memorization','reflection']);
const days=z.array(z.number().int().min(0).max(6));
const stamps={createdAt:str,updatedAt:str};
const reference={surah:num.optional(),ayahStart:num.optional(),ayahEnd:num.optional(),collectionKey:str.optional(),hadithNumber:num.optional()};
const timing=obj({anchor:str,offset:num});
const activity=obj({id:str,title:str,timing:timing.optional(),duration:num.optional(),scheduleStatus:z.enum(['initial','confirmed']).optional()});
const task=obj({id:str,title:str,period,done:bool,optional:bool,weekStart:str.optional(),monthKey:str.optional(),scheduledDate:str.optional(),doneKey:str.optional(),sourceLabel:str.optional(),source:obj({groupId:str,revision:num,position:num}).optional(),hifz:obj({passageId:str,sessionId:str,surah:num,from:num,to:num,tail:z.array(obj({surah:num,from:num,to:num})).optional()}).optional(),plan:obj({planId:str,kind:z.enum(['day','week','month']),step:num.optional()}).optional()});
const step=obj({id:str,title:str,period:goalPeriod,done:rec(bool),customDate:str.optional()});
const coachMode=z.enum(['inherit','on','off']);
const goal=obj({id:str,title:str,benefit:str,targetDate:str.optional(),createdAt:str.optional(),steps:z.array(step).optional(),action:str.optional(),period:goalPeriod.optional(),coach:obj({enabled:bool,enabledAt:str,dismissed:z.array(str).optional(),mode:coachMode.optional()}).optional()});
const schedule=obj({initialDate:str.optional(),initialSlot:str.optional(),initialTime:str.optional(),confirmedDate:str.optional(),confirmedSlot:str.optional(),confirmedTime:str.optional(),title:str,sourceLabel:str,notifyEnabled:bool.optional(),remindBeforeMinutes:num.optional(),alarmMode:bool.optional(),soundId:str.optional()});
const dayPlan=obj({activities:rec(z.array(activity)),completed:rec(str),workStart:str,sleep:str,defaultsVersion:num.optional()});
const tracked=obj({id:str,title:str,period:str,start:str,end:str,startDay:str,endDay:str,duration:num,status:z.enum(['pending','done','deferred'])});
const dayRecord=obj({date:str,savedAt:str,items:z.array(tracked),openingMessage:str.optional(),resolveMessage:str.optional(),review:obj({gratitude:str,improvement:str,savedAt:str}).optional(),prayers:rec(z.enum(['ontime','late','excused','missed'])).optional()});
const quran=obj({
 settings:obj({fontSize:num,theme:z.enum(['light','dark'])}).optional(),
 readingPosition:obj({surah:num,ayah:num,juz:num.optional(),page:num.optional(),updatedAt:str}).optional(),
 bookmarks:z.array(obj({id:str,surah:num,ayah:num,label:str,name:str.optional(),page:num.optional(),createdAt:str})).optional(),
 notes:z.array(obj({id:str,surah:num,ayahStart:num,ayahEnd:num,body:str,...stamps})).optional(),
 history:z.array(obj({id:str,surah:num,ayahStart:num,ayahEnd:num,readAt:str})).optional(),
 plans:z.array(obj({id:str,contentType:content,title:str,startSurah:num.optional(),startAyah:num.optional(),endSurah:num.optional(),endAyah:num.optional(),collectionKey:str.optional(),hadithStart:num.optional(),hadithEnd:num.optional(),dailyTarget:num.positive(),targetUnit:z.enum(['verses','hadith','pages','half_pages']),schedule:obj({days,targetDate:str.optional()}),status:z.enum(['active','paused','completed']),...stamps})).optional(),
 passages:z.array(obj({id:str,planId:str.optional(),contentType:content,...reference,state:z.enum(['new','learning','needs_revision','good','mastered']),ease:num,intervalDays:num,dueDate:str.optional(),lastReviewedAt:str.optional(),reviewCount:num,lapses:num,...stamps})).optional(),
 revisionEvents:z.array(obj({id:str,passageId:str,reviewedAt:str,quality:num,outcome:z.enum(['failed','passed']),nextDueDate:str.optional(),intervalDays:num})).optional(),
 reflections:z.array(obj({id:str,sourceType:content,...reference,learned:str,meaning:str,action:str,trait:str,intention:str,isPrivate:bool,...stamps})).optional(),
 routine:z.array(obj({id:str,kind,slot:z.enum(['fajr','duha','dhuhr','asr','maghrib','isha','any']),days,enabled:bool,config:obj({surah:num.optional(),ayahFrom:num.optional(),ayahTo:num.optional(),planId:str.optional(),collectionKey:str.optional()}),linkedTaskId:str.optional(),...stamps})).optional(),
 hadithBookmarks:z.array(obj({id:str,collectionKey:str,hadithNumber:num,label:str,createdAt:str})).optional(),
 activityLog:z.array(obj({activityId:str,date:str,kind})).optional(),updatedAt:str.optional(),
});
export const storedStateSchema=obj({
 tasks:z.array(task).optional(),goals:z.array(goal).optional(),
 wirds:z.array(obj({id:str,title:str,target:num,count:num,period,periodKey:str,coach:obj({enabled:bool,enabledAt:str,dismissed:z.array(str).optional(),log:z.array(str).optional(),mode:coachMode.optional()}).optional()})).optional(),
 reflections:z.array(obj({id:str,date:str,text:str})).optional(),lessonStep:num.optional(),prayers:rec(str).optional(),
 courseCoach:obj({enabled:bool,enabledAt:str,dismissed:z.array(str).optional(),log:obj({day:z.array(str).optional(),week:z.array(str).optional(),month:z.array(str).optional()}).optional(),mode:coachMode.optional()}).optional(),
 coachSettings:obj({
   globalEnabled:bool,
   enabledAt:str.optional(),
   recovery:obj({startedAt:str,dismissedUntil:str.optional(),completed:bool.optional()}).optional(),
   dismissedWeekly:z.array(str).optional(),
   preferredCapacity:num.optional(),
   suggestionsMuted:bool.optional(),
   hijriOffsetDays:z.number().int().min(-2).max(2).optional(),
   preferences:obj({
     morningPlanning:bool.optional(),
     eveningClosure:bool.optional(),
     taskReminders:bool.optional(),
     worshipReminders:bool.optional(),
     sunnahFasting:bool.optional(),
     majorSeasons:bool.optional(),
     dailyWisdom:bool.optional(),
     wisdomPopupOnLaunch:bool.optional(),
     wisdomPopupDurationSec:z.number().int().min(15).max(180).optional(),
     wisdomPushEnabled:bool.optional(),
     quietHoursEnabled:bool.optional(),
     quietStart:str.optional(),
     quietEnd:str.optional(),
     maxDailyNotifications:z.number().int().min(0).max(6).optional(),
   }).optional(),
   dismissedSuggestions:rec(str).optional(),
   deferredSuggestions:rec(str).optional(),
   seasonalResponses:rec(z.enum(['planned','done','not_applicable'])).optional(),
   wisdomHistory:z.array(str).optional(),
   favoriteWisdomIds:z.array(str).optional(),
 }).optional(),
 taskSchedules:rec(schedule).optional(),dayPlan:dayPlan.optional(),dayPlans:rec(dayPlan).optional(),dayPlanMigration:num.optional(),dayRecords:rec(dayRecord).optional(),
 prayerLocation:obj({name:str,country:str,latitude:num.min(-90).max(90),longitude:num.min(-180).max(180),timezone:str.refine(zone=>{try{new Intl.DateTimeFormat('en',{timeZone:zone});return true}catch{return false}}),method:num.optional(),school:z.union([z.literal(0),z.literal(1)]).optional(),highLatitude:z.enum(['auto','seventh','middle','angle']).optional(),origin:z.enum(['device','approximate','manual']).optional()}).optional(),quran:quran.optional(),achievementLog:z.array(obj({id:str,kind:z.enum(['bilquran_step','adhkar_category','wird_complete','task_complete','quran_page','day_item_complete','reflection_entry']),date:str,refId:str,label:str.optional(),at:str})).optional(),
});
// التحقق الصارم: يُستخدم لرفض نسخة احتياطية تالفة قبل الكتابة.
export function parseStoredState(raw:string){
  const result=storedStateSchema.safeParse(JSON.parse(raw));
  if(!result.success)throw result.error;
  return result.data;
}

type FieldShape=Record<string,z.ZodTypeAny>;
const fieldShape=storedStateSchema.shape as FieldShape;
export type SalvageReport={dropped:string[];jsonBroken:boolean};
type SalvagedValue={ok:true;value:unknown}|{ok:false;kept?:unknown;lost:number};

// الحقول اختيارية (optional)، فنتجاوز الغلاف قبل البحث عن عنصر القائمة أو قيمة السجل.
function unwrap(schema:z.ZodTypeAny):z.ZodTypeAny{
  let current=schema;
  for(let depth=0;depth<5;depth+=1){
    const inner=(current as unknown as {def?:{innerType?:z.ZodTypeAny}}).def?.innerType;
    if(!inner)break;
    current=inner;
  }
  return current;
}

// نُسقط أصغر جزء ممكن: عنصر قائمة تالف أو مدخل سجل تالف، لا القائمة كلها.
function salvageField(schema:z.ZodTypeAny,raw:unknown):SalvagedValue{
  const direct=schema.safeParse(raw);
  if(direct.success)return {ok:true,value:direct.data};
  const inner=unwrap(schema);
  const element=(inner as unknown as {element?:z.ZodTypeAny}).element;
  if(Array.isArray(raw)&&element){
    const kept=raw.filter(item=>element.safeParse(item).success);
    return kept.length?{ok:false,kept,lost:raw.length-kept.length}:{ok:false,lost:raw.length};
  }
  const valueSchema=(inner as unknown as {valueType?:z.ZodTypeAny}).valueType;
  if(raw&&typeof raw==='object'&&!Array.isArray(raw)&&valueSchema){
    const kept:Record<string,unknown>={};
    let lost=0;
    for(const [key,entry] of Object.entries(raw as Record<string,unknown>)){
      const parsed=valueSchema.safeParse(entry);
      if(parsed.success)kept[key]=parsed.data;else lost+=1;
    }
    return Object.keys(kept).length?{ok:false,kept,lost}:{ok:false,lost};
  }
  return {ok:false,lost:1};
}

/** يقرأ حالة محفوظة ويُبقي كل جزء صالح منها بدل رفض الملف كله.
 *  value=null يعني أن النص ليس JSON صالحًا أصلًا (لا شيء يُستعاد). */
export function salvageStoredState(raw:string):{value:Record<string,unknown>|null;report:SalvageReport}{
  let parsed:unknown;
  try{parsed=JSON.parse(raw)}catch{return {value:null,report:{dropped:[],jsonBroken:true}}}
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))return {value:null,report:{dropped:[],jsonBroken:true}};
  const whole=storedStateSchema.safeParse(parsed);
  if(whole.success)return {value:whole.data as Record<string,unknown>,report:{dropped:[],jsonBroken:false}};
  const value:Record<string,unknown>={};
  const dropped:string[]=[];
  for(const [key,rawValue] of Object.entries(parsed as Record<string,unknown>)){
    const schema=fieldShape[key];
    // حقل لا تعرفه هذه النسخة: يُترك كما هو ويُعاد كتابته مع الحالة (unknownExtras)
    if(!schema)continue;
    const result=salvageField(schema,rawValue);
    if(result.ok){value[key]=result.value;continue}
    if('kept' in result&&result.kept!==undefined)value[key]=result.kept;
    dropped.push(result.lost>1?`${key} (${result.lost})`:key);
  }
  return {value,report:{dropped,jsonBroken:false}};
}
