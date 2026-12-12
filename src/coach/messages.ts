// Static, rule-based coach messages. One place for every sentence the coach shows.
// Rules: each message states a fact or offers an action. None asks a question, requests
// an answer, or addresses the user as a conversation partner. Tests enforce this
// (messages.test.ts). Add new messages here, never inline.

function activeCoachLocale(): 'ar' | 'en' {
  if (typeof document !== 'undefined') {
    const lang = document.documentElement?.lang;
    if (lang === 'en') return 'en';
    if (lang === 'ar') return 'ar';
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage?.getItem('rb.locale.v1') === 'en') return 'en';
  } catch { /* ignore */ }
  return 'ar';
}

const isEn = (): boolean => activeCoachLocale() === 'en';
const n = (value: number): string => value.toLocaleString(isEn() ? 'en-US' : 'ar-EG-u-nu-latn');

type Entry<P> = {sample: P; text: (p: P) => string};
const define = <P>(sample: P, text: (p: P) => string): Entry<P> => ({sample, text});

export const COACH_MESSAGES = {
  // Quran
  quranConsolidate: define({weak: 2, overdue: 3}, ({weak, overdue}: {weak: number; overdue: number}) =>
    isEn()
      ? `You have ${weak > 0 ? `${n(weak)} passages needing review` : ''}${weak > 0 && overdue > 0 ? ' and ' : ''}${overdue > 0 ? `${n(overdue)} overdue revisions` : ''}. Best focus today: consolidate existing memorization before adding new verses.`
      : `لديك ${weak > 0 ? `${n(weak)} مقاطع تحتاج تثبيتًا` : ''}${weak > 0 && overdue > 0 ? ' و' : ''}${overdue > 0 ? `${n(overdue)} مراجعات متأخرة` : ''}. الأفضل اليوم: ثبّت القديم أولًا قبل إضافة حفظ جديد.`),
  quranDue: define({due: 4}, ({due}: {due: number}) =>
    isEn()
      ? `${n(due)} Quran revisions are due today; starting with them strengthens retention.`
      : `تنتظرك اليوم ${n(due)} مراجعة قرآنية مستحقة؛ البدء بها يثبّت محفوظك.`),

  // Start-of-use insights
  overloadTitle: define({}, () => (isEn() ? 'Heavy daily workload' : 'حمل يومي مزدحم')),
  overloadDetail: define({count: 9, capacity: 4}, ({count, capacity}: {count: number; capacity: number}) =>
    isEn()
      ? `You have ${n(count)} open daily steps, above your usual capacity (${n(capacity)}). Focus on the top ${n(capacity)} today and pace the rest.`
      : `لديك ${n(count)} خطوات يومية مفتوحة، وهو أكبر من طاقتك المعتادة (${n(capacity)}). ركّز على أهم ${n(capacity)} اليوم والبقية للتدرّج.`),
  deadlineTitle: define({goal: 'هدف'}, ({goal}: {goal: string}) =>
    isEn() ? `Deadline approaching for "${goal}"` : `موعد هدف «${goal}» قريب`),
  deadlineDetail: define({days: 5}, ({days}: {days: number}) =>
    isEn()
      ? `${n(days)} days remain until the goal deadline with no logged progress yet. Start with its smallest step today.`
      : `بقي ${n(days)} يوم على موعد الهدف ولم يُسجّل إنجاز بعد. ابدأ بأصغر خطوة فيه اليوم.`),
  unscheduledTitle: define({}, () => (isEn() ? 'Today’s steps are not scheduled yet' : 'خطوات اليوم غير مجدولة بعد')),
  unscheduledDetail: define({label: 'بعد العصر', minutes: 60}, ({label, minutes}: {label: string; minutes: number}) =>
    isEn()
      ? `Reserve your free slot (${label} · ${n(minutes)} min) in one tap to lock in your top step today.`
      : `يمكنك حجز وقت فراغك (${label} · ${n(minutes)} د) بضغطة واحدة لتثبيت أهم خطوة اليوم.`),

  // Priority notes on plan items
  priorityDue: define({}, () => (isEn() ? 'Due today' : 'مستحقة اليوم')),
  priorityBehind: define({}, () => (isEn() ? 'Behind in recent periods' : 'تأخرت في الفترات الأخيرة')),
  priorityDeadline: define({}, () => (isEn() ? 'Goal deadline soon' : 'موعد الهدف قريب')),
  priorityConsolidate: define({}, () => (isEn() ? 'Priority: consolidate overdue revision' : 'الأولوية لتثبيت المراجعة المتأخرة')),

  // Weekly recommendations
  lightenTitle: define({step: '«خطوة»'}, ({step}: {step: string}) =>
    isEn() ? `Lighten step ${step}` : `تخفيف خطوة ${step}`),
  lightenBody: define({step: '«خطوة»', goal: 'هدف', to: 'أسبوعيًا'}, ({step, goal, to}: {step: string; goal: string; to: string}) =>
    isEn()
      ? `Consistency for ${step} in "${goal}" is below 40% recently. Switch it to ${to} to stay steady.`
      : `الالتزام بخطوة ${step} في «${goal}» دون 40٪ مؤخرًا. يمكنك تحويلها إلى ${to} لتحافظ على الاستمرار.`),
  increaseTitle: define({step: '«خطوة»'}, ({step}: {step: string}) =>
    isEn() ? `Increase pace for ${step}` : `ترقية وتيرة ${step}`),
  increaseBody: define({step: '«خطوة»', goal: 'هدف', to: 'يوميًا'}, ({step, goal, to}: {step: string; goal: string; to: string}) =>
    isEn()
      ? `Steady progress on ${step} in "${goal}". You can raise its frequency to ${to}.`
      : `أداؤك منتظم في ${step} ضمن «${goal}». يمكنك رفعها إلى ${to}.`),
  earlyWarningTitle: define({step: '«خطوة»'}, ({step}: {step: string}) =>
    isEn() ? `Early gap alert for ${step}` : `تنبيه استباق لانقطاع ${step}`),
  earlyWarningBody: define({step: '«خطوة»', goal: 'هدف'}, ({step, goal}: {step: string; goal: string}) =>
    isEn()
      ? `Several periods passed without logging ${step} in "${goal}". A small step today stops the gap.`
      : `مرّت عدة فترات دون تسجيل ${step} في «${goal}». البدء بخطوة صغيرة اليوم يوقف الفجوة.`),
  deadlineRiskTitle: define({goal: 'هدف'}, ({goal}: {goal: string}) =>
    isEn() ? `Approaching deadline: "${goal}"` : `اقتراب موعد «${goal}»`),
  deadlineRiskBody: define({goal: 'هدف'}, ({goal}: {goal: string}) =>
    isEn()
      ? `Little time remains for "${goal}" with completion below half. Adjust the steps or extend the deadline.`
      : `المتبقي قليل على موعد هدف «${goal}» مع نسبة التزام دون النصف. راجع الخطوات أو وسّع الموعد.`),
  courseMonthTitle: define({}, () => (isEn() ? 'Monthly course revision' : 'مراجعة المقرر الشهرية')),
  courseWeekTitle: define({}, () => (isEn() ? 'Weekly course revision' : 'مراجعة المقرر الأسبوعية')),
  courseWarningBody: define({}, () =>
    isEn()
      ? 'Course revision fell behind in recent periods; start today before backlog builds up.'
      : 'تأخرت مراجعة المقرر في الفترات الأخيرة؛ ابدأ بها اليوم قبل تراكم المحفوظ.'),
  wirdLightenBody: define({target: 100, next: 75, wird: 'ورد'}, ({target, next, wird}: {target: number; next: number; wird: string}) =>
    isEn()
      ? `The target (${n(target)}) for Wird "${wird}" has been heavy recently. Suggestion: lower it to ${n(next)} for steady consistency.`
      : `الهدف التنظيمي (${n(target)}) لورد «${wird}» شاق مؤخرًا. اقتراح: اجعله ${n(next)} لتثبت عليه.`),
  wirdRaiseBody: define({next: 125, wird: 'ورد'}, ({next, wird}: {next: number; wird: string}) =>
    isEn()
      ? `Strong consistency on Wird "${wird}". You can raise the target to ${n(next)} if you wish.`
      : `ثبات ممتاز على ورد «${wird}»! يمكنك رفع الهدف التنظيمي إلى ${n(next)} إن أحببت.`),
  wirdGapBody: define({wird: 'ورد'}, ({wird}: {wird: string}) =>
    isEn()
      ? `Recent pause on Wird "${wird}". Start today with what is easy for you.`
      : `انقطعت مؤخرًا عن ورد «${wird}». ابدأ اليوم بما تيسّر لك.`),
  wirdTitle: define({wird: 'ورد'}, ({wird}: {wird: string}) =>
    isEn() ? `Wird "${wird}"` : `ورد «${wird}»`),
  weakDayTitle: define({day: 'الخميس'}, ({day}: {day: string}) =>
    isEn() ? `Most challenging day: ${day}` : `أكثر يوم يشهد تراجعًا: ${day}`),
  weakDayBody: define({day: 'الخميس', peak: 'الصباح' as string | null}, ({day, peak}: {day: string; peak: string | null}) =>
    isEn()
      ? `${day} has the lowest completion in your log${peak ? `, while your usual peak time is ${peak}` : ''}. Lighten your ${day} plan ahead of time to keep your streak.`
      : `لوحظ أن يوم ${day} هو الأقل إنجازًا في سجلك${peak ? `، بينما وقت ذروتك المعتاد هو ${peak}` : ''}. خفّف جدول ${day} مسبقًا لتحافظ على سلسلتك.`),

  // Home card subtitle
  homeRecovery: define({day: 1, count: 3, slot: 'بعد العصر' as string | null}, ({day, count, slot}: {day: number; count: number; slot: string | null}) =>
    isEn()
      ? `Gentle restart (Day ${n(day)} of 3 · half load) · ${n(count)} suggested steps${slot ? ` · Best slot: ${slot}` : ''}`
      : `عودة هادئة (اليوم ${n(day)} من 3 · نصف الحمل) · ${n(count)} خطوات مقترحة${slot ? ` · الأنسب ${slot}` : ''}`),
  homeSuggested: define({count: 3, slot: 'بعد العصر' as string | null}, ({count, slot}: {count: number; slot: string | null}) =>
    isEn()
      ? `${n(count)} suggested steps today${slot ? ` · Best now: ${slot}` : ''} · Weekly report`
      : `${n(count)} خطوات مقترحة اليوم${slot ? ` · الأنسب الآن ${slot}` : ''} · والتقرير الأسبوعي`),
  homeAllDone: define({}, () =>
    isEn()
      ? 'Today’s active steps are complete · Open the smart weekly report'
      : 'خطوات اليوم المفعّلة منجزة · افتح التقرير الأسبوعي الذكي'),
  // Coach screen
  uiInvite: define({}, () =>
    isEn()
      ? 'Smart suggestions are paused. Enable them in Settings.'
      : 'الاقتراحات متوقفة. فعّلها من الإعدادات.'),
  uiRecoveryNote: define({gap: 4, limit: 2}, ({gap, limit}: {gap: number; limit: number}) =>
    isEn()
      ? `A ${n(gap)}-day gap was detected; today’s load is lightened to ${n(limit)} steps.`
      : `لوحظ انقطاع منذ ${n(gap)} أيام؛ خفّفنا جدول اليوم إلى ${n(limit)} خطوات.`),
  uiCourseLate: define({title: 'مراجعة المقرر الأسبوعية'}, ({title}: {title: string}) =>
    isEn()
      ? `${title} fell behind in recent periods. Start today before the gap widens.`
      : `${title} تأخرت في الفترات الأخيرة. ابدأ بها اليوم قبل أن يتسع الفارق.`),
  rhythmPeak: define({window: 'الصباح'}, ({window}: {window: string}) =>
    isEn() ? `Your usual peak time: ${window}. ` : `وقت ذروتك المعتاد: ${window}. `),
  rhythmNoPeak: define({}, () =>
    isEn() ? 'Your peak time will appear after logging a few completions. ' : 'سيظهر وقت ذروتك بعد تسجيل بضعة إنجازات. '),
  rhythmWeakDay: define({day: 'الخميس'}, ({day}: {day: string}) =>
    isEn() ? `Day with lowest completion: ${day}. ` : `أكثر يوم يتراجع فيه الإنجاز: ${day}. `),
  rhythmCapacity: define({capacity: 4}, ({capacity}: {capacity: number}) =>
    isEn() ? `Your usual daily capacity is around ${n(capacity)} steps.` : `سعتك اليومية المعتادة نحو ${n(capacity)} خطوات.`),
  noRecommendations: define({}, () =>
    isEn()
      ? 'No adjustment recommendations pending right now. Keep up your steady rhythm.'
      : 'لا توجد توصيات تعديل معلّقة حاليًا. استمر على إيقاعك الهادئ!'),
  // Workload (minutes based, default durations)
  workloadOver: define({planned: 90, free: 60}, ({planned, free}: {planned: number; free: number}) =>
    isEn()
      ? `Estimated time for today’s steps (${n(planned)} min) exceeds available free time (${n(free)} min). Defer a few steps.`
      : `الوقت التقديري لخطوات اليوم (${n(planned)} د) أكبر من الفراغ المتاح (${n(free)} د). أجّل بعضها.`),
  workloadTight: define({planned: 50, free: 60}, ({planned, free}: {planned: number; free: number}) =>
    isEn()
      ? `Estimated time for today’s steps (${n(planned)} min) is close to your available free time (${n(free)} min).`
      : `الوقت التقديري لخطوات اليوم (${n(planned)} د) يقترب من وقت الفراغ المتاح (${n(free)} د).`),
  workloadOverCapacity: define({}, () =>
    isEn()
      ? 'Your current workload exceeds your usual daily capacity.'
      : 'عبء عملك الحالي يتجاوز طاقتك اليومية المعتادة.'),
  workloadNoHistory: define({}, () =>
    isEn()
      ? 'Not enough history yet to personalize this estimate; based on default durations.'
      : 'لا توجد بيانات كافية لتخصيص هذه التوصية بعد؛ التقدير مبني على مدد افتراضية.'),
  minutesEstimate: define({minutes: 15}, ({minutes}: {minutes: number}) =>
    isEn() ? `≈ ${n(minutes)} min (est.)` : `≈ ${n(minutes)} د (تقدير)`),

  // ---- Embedded coach: one block per screen owner. Add keys only inside your own block, one per line. ----
  // today.* (Part A)
  todayFocus: define({title: 'مراجعة الحفظ'}, ({title}: {title: string}) =>
    isEn() ? `Top priority now: ${title}` : `الأهم الآن: ${title}`),
  todayNextSlot: define({label: 'بعد العصر', minutes: 60}, ({label, minutes}: {label: string; minutes: number}) =>
    isEn() ? `Next free slot: ${label} · ${n(minutes)} min` : `أقرب وقت فراغ: ${label} · ${n(minutes)} د`),
  // tasks.* (Part A)
  tasksScheduledOn: define({date: '2026-11-28'}, ({date}: {date: string}) =>
    isEn() ? `Scheduled on ${date}` : `مجدولة بتاريخ ${date}`),
  tasksScheduleAt: define({label: 'بعد العصر'}, ({label}: {label: string}) =>
    isEn() ? `Schedule in suggested slot (${label})` : `جدولة في وقت مقترح (${label})`),
  // goals.* (Part B)
  goalsBehind: define({}, () =>
    isEn() ? 'This goal’s pace is slower than usual recently.' : 'وتيرة هذا الهدف أبطأ من المعتاد في الفترات الأخيرة.'),
  goalsOnTrack: define({}, () =>
    isEn() ? 'This goal is on track.' : 'هذا الهدف يسير على وتيرته.'),
  goalsNoSteps: define({}, () =>
    isEn() ? 'No steps added for this goal yet.' : 'لا توجد خطوات لهذا الهدف بعد.'),
  goalsPaceLine: define({done: 4, expected: 7, prevDone: 6, prevExpected: 7}, ({done, expected, prevDone, prevExpected}: {done: number; expected: number; prevDone: number; prevExpected: number}) =>
    isEn()
      ? `Recent pace: ${n(done)} of ${n(expected)} periods${prevExpected > 0 ? ` · Previous: ${n(prevDone)} of ${n(prevExpected)}` : ''}.`
      : `الوتيرة الأخيرة: ${n(done)} من ${n(expected)} فترة${prevExpected > 0 ? ` · وما قبلها ${n(prevDone)} من ${n(prevExpected)}` : ''}.`),
  goalsPaceUnknown: define({}, () =>
    isEn() ? 'Not enough completed periods to calculate pace yet.' : 'لم تتجمع فترات منتهية كافية لحساب الوتيرة بعد.'),
  // wird.* (Part B)
  wirdBehind: define({}, () =>
    isEn() ? 'This Wird’s progress is behind elapsed time.' : 'تقدّم هذا الورد أقل مما مضى من وقته.'),
  wirdOnTrack: define({}, () =>
    isEn() ? 'This Wird is progressing on pace.' : 'تقدّم هذا الورد على إيقاع وقته.'),
  wirdPaceLine: define({elapsed: 50, progress: 20, unit: 'اليوم'}, ({elapsed, progress, unit}: {elapsed: number; progress: number; unit: string}) =>
    isEn()
      ? `${n(elapsed)}% of the ${unit} has passed and ${n(progress)}% of the target is complete.`
      : `مضى ${n(elapsed)}٪ من ${unit} وأنجزت ${n(progress)}٪ من الهدف.`),
  wirdPaceUnknown: define({}, () =>
    isEn() ? 'Set a numeric target for this Wird to view its pace.' : 'حدّد هدفًا عدديًا لهذا الورد ليظهر إيقاعه.'),
  // settings.* (Part A)
  settingsSuggestionsTitle: define({}, () => (isEn() ? 'Smart Coach' : 'المدرّب الذكي')),
  settingsSuggestionsAbout: define({}, () =>
    isEn()
      ? 'Motivates you with classical Islamic wisdom upon slacking, protects streaks, tracks peak hours, weekly review, and blessed seasons. Never lowers your pace.'
      : 'يحفّزك بحِكم الصالحين عند الفتور، ويحفظ السلسلة، ويكتشف وقت ذروتك، ويقدّم خلاصة أسبوعية وتذكيرًا بالمواسم الفاضلة دون تخفيف الرتم.'),
  settingsSuggestionsOn: define({}, () => (isEn() ? 'Smart Coach enabled' : 'المدرّب الذكي مفعّل')),
  settingsSuggestionsOff: define({}, () => (isEn() ? 'Smart Coach paused' : 'المدرّب الذكي متوقف')),
  // how-to note (static, shown once on first visit)
  howtoAboutTitle: define({}, () => (isEn() ? 'About Smart Coach' : 'عن المدرّب الذكي')),
  howtoAboutBody: define({}, () =>
    isEn()
      ? 'Smart Coach insights appear across Home, Agenda, Goals, and Wirds. Nothing changes without your approval.'
      : 'تظهر توجيهات المدرّب الذكي في الرئيسية والأجندة والأهداف والأوراد، ولا يتغير شيء إلا بموافقتك.'),
  howtoPlanTitle: define({}, () => (isEn() ? 'Organizing your day between prayers' : 'ترتيب اليوم بين الصلوات')),
  howtoPlanBody: define({}, () =>
    isEn()
      ? 'Your steps are prioritized based on urgency, peak hours, and free slots between prayers.'
      : 'تُرتّب خطواتك حسب أولويتها ووقت ذروتك وأوقات فراغك بين الصلوات.'),
  howtoRecoveryTitle: define({}, () => (isEn() ? 'Motivation on slacking & weekly review' : 'تحفيز عند الفتور وخلاصة أسبوعية')),
  howtoRecoveryBody: define({}, () =>
    isEn()
      ? 'When slacking appears, the coach motivates you with authentic wisdom from the righteous without lowering your targets, alongside an honest weekly review.'
      : 'عند ملاحظة الفتور يحفّزك المدرّب بحِكم الصالحين للعودة فورًا دون تخفيف هدفك، مع خلاصة أسبوعية صادقة.'),
  howtoTurnOff: define({}, () =>
    isEn()
      ? 'You can turn off the Smart Coach in Settings, or per goal or Wird from its card.'
      : 'يمكن إيقاف المدرّب الذكي من الإعدادات، أو لهدف أو ورد بعينه من بطاقته.'),
  homeMuted: define({}, () =>
    isEn() ? 'Smart Coach paused · Enable it in Settings' : 'المدرّب الذكي متوقف · يمكن تفعيله من الإعدادات'),
};

export type CoachMessageId = keyof typeof COACH_MESSAGES;

/** Every message rendered with its sample parameters. Used by tests to scan the whole catalog. */
export function allCoachMessageSamples(): Array<{id: string; text: string}> {
  return (Object.entries(COACH_MESSAGES) as unknown as Array<[string, Entry<unknown>]>).map(([id, entry]) => ({
    id,
    text: entry.text(entry.sample),
  }));
}
