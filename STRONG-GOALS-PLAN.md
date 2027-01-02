# StrongGoals (المؤمن القوي) — Development Plan

## Phase 1: Recurrence Engine & Data Model Refactoring
**Goal**: Build pure TypeScript recurrence engine, enhance goal-plan.ts, add Vitest test suite

### 1.1 Recurrence Engine (`src/recurrence-engine.ts`)
Create a pure TypeScript module (no UI dependencies) with these exported functions:

- `nextOccurrences(schedule, fromDate, n)` — Return next n occurrence dates from fromDate
- `isDueOn(schedule, date)` — Check if date is a due date per schedule
- `dueBetween(schedule, start, end)` — Return all due dates between start/end (inclusive)
- `progressForPeriod(step, logs, period)` — Calculate progress (done/total) for a period
- `describeSchedule(schedule)` — Return Arabic description string

**Schedule format** (JSON compatible with existing `steps.schedule` jsonb):
```typescript
type Schedule = {
  freq: 'daily'|'weekly'|'monthly'|'yearly'|'custom';
  interval?: number; // e.g. every 2 weeks
  byweekday?: number[]; // 0=Sun, 1=Mon, ..., 6=Sat (for weekly/Monthly)
  bymonthday?: number[]; // e.g. [1,15] or [-1] for last day
  times_per_period?: number; // e.g. 3 times per month
  wkst?: number; // Week start day (0=Sun, 1=Mon, ..., or configurable)
  dtstart?: string; // Start date YYYY-MM-DD
  until?: string; // End date YYYY-MM-DD
  count?: number; // Stop after N occurrences
  tz?: string; // IANA timezone
  wkst_position?: 'first'|'last'; // e.g. "first Friday"
  week_start_saturday?: boolean; // Configurable weekend start
};
```

**Key recurrence rules to implement**:
- Daily: every day, every N days
- Weekly: N times per week on specific weekdays, or "N times per week on any day"
- Monthly: day of month (handle 29/30/31 → last day of month), or "first/last [weekday] of month"
- Yearly: anniversary date, or Hijri yearly dates if supported
- Custom: every N days/weeks/months + weekdays + start date + optional end date
- Month-end: 29/30/31 and February, leap day (Feb 29)
- Weekday sets in RTL week start (Saturday or configurable start)
- Timezone change and DST days
- Midnight boundaries
- Skipped/partial logs
- End dates

### 1.2 Goal Plan Enhancements (`src/goal-plan.ts`)
Add/extend these types and functions:

**New type** `GoalStepKind = 'recurring' | 'once' | 'measurable'`

**Enhance GoalStep**:
- Add `kind: GoalStepKind` 
- For `measurable`: add `target_value: number`, `unit: string` (pages, minutes, etc.)
- Enhance `schedule` with more fields for recurrence

**Enhance Goal**:
- Add `kind?: GoalStepKind` at goal level

**New functions**:
- `measurableStepValue(step: GoalStep)` — Return current logged value
- `logMeasurableStep(step: GoalStep, value: number, at?: Date)` — Log a measurable step
- `isMeasurable(step: GoalStep)` — Check if step kind is measurable

**Enhance existing**:
- `goalStepCompletedOn()` — Already handles custom/daily/weekly/monthly/yearly
- `goalStepCompletionKey()` — Already handles daily/custom
- `changeGoalStepPeriod()` — Already preserves done appropriately

### 1.3 Vitest Test Suite (`tests/recurrence-engine.test.ts` or `src/recurrence-engine.test.ts`)
**Mandatory test coverage**:

- **Daily**: basic, every 2/3 days, with/until date, count limit
- **Weekly**: N times per week on specific days, any day, week start Sat/Sun, DST transition
- **Monthly**: day of month (28,29,30,31 → last day), February leap year, first/last weekday
- **Yearly**: anniversary, countdown until
- **Custom**: every N days/weeks/months, with weekdays, start/end dates
- **Month-end edge cases**: Jan 31 → Feb 28/29, Mar 31 → Apr 30, etc.
- **Timezone/DST**: Africa/Cairo, one DST zone (e.g., US/Eastern spring fall back)
- **Arabic description**: `describeSchedule` returns correct Arabic
- **Progress calculation**: `progressForPeriod` with various log states (done, skipped, partial)
- **Measurable steps**: log value, retrieve current value
- **Performance**: hundreds of steps, hundreds of occurrences

**Test data fixtures**: Include scenarios with mixed schedules across multiple goals.

### 1.4 Migration & RLS (`db/migrations/`—if applicable)
- Write migration SQL for any new columns/types
- Rollback script
- RLS policy tests (Supabase mock)
- Unique index on `step_logs(step_id, local_date)`
- Soft-delete/archival logic
- Export to JSON format

---

## Phase 2: Create-Goal Flow (Bottom Sheet, 3 Steps)
**Goal**: Build goal creation flow with category chips, templates, step addition

### 2.1 Goal Creation Bottom Sheet (`src/components/GoalCreateBottomSheet.tsx`)
- Step 1 "هدفي": 
  - Title input (required, max 120 chars)
  - Category chips: عبادة, علم, صحة وقوة, أسرة, رزق وعمل, أخلاق, أخرى (icon + label)
  - Optional "نيّتي / لماذا" textarea (max 500 chars)
  - Target date: date input with Gregorian + Hijri display
  - "اختر من قالب" dropdown: خاتم القرآن, حفظ جزء, قيام الليل, الورد اليومي, المشي, قراءة كتاب (editable)
  - Cancel/Create buttons
- Step 2 "خطواتي":
  - Inline step addition
  - Each step: title, type (recurring/once/measurable), schedule picker
  - Reorder: drag (touch/ mouse) + up/down buttons (accessibility)
  - "حذف" button per step
  - Summary preview "ماذا سيبدو هذا الأسبوع؟"
- Step 3 "مراجعة":
  - Summary card with overview
  - Create goal button

### 2.2 Templates System
- Pre-defined templates with default steps/schedules
- Editable: user can modify any template step
- Saved to user's goal library

### 2.3 State Management
- Use existing `onGoals` callback + `localStorage` (rabbani-v1)
- Optimistic UI: show goal immediately after step 3
- Undo for 5 seconds after creation
- Resume: if user exits mid-flow, state persists

---

## Phase 3: "ال agora" (Today) View
**Goal**: Build Today view with overdue/today/coming this week grouping

### 3.1 TodayView Component (`src/components/TodayView.tsx`)
- Three tabs/sections:
  1. **متأخرة** (overdue): steps due before today, not yet completed
  2. **اليوم** (today): steps due today
  3. **قادمة هذا الأسبوع** (coming this week): steps due this week (Friday-end)
- Each section lists steps with:
  - Step title + goal chip (small)
  - Schedule badge (اليوم/هذا الأسبوع/هذا الشهر)
  - Progress bar for measurable steps (e.g., "3/5 pages")
  - Actions:
    - ✅ One-tap complete (optimistic UI, update goal ring, undo 5s)
    - ⏭️ "تخطي اليوم" — optional reason textarea
    - 🔄 "تأجيل" — move to tomorrow/next week
    - ✏️ "تعديل" — open step edit

### 3.2 State & Logic
- Compute sections from all goals' steps using `goalStepOccurrence()` and `goalStepCompleted()`
- optimistic update on complete; undo restore from local temp store
- Empty states:
  - No sections: "لا شيء مستحق الآن" + "الخطوة القادمة: [name] منgoal [title]"
  - One section empty: subtle message

### 3.3 Actions
- Complete: mark done, update goal ring immediately, show calm confirmation
- Undo: snackbar "تم التراجع" at top, 5s timeout, restore state
- Skip: mark as skipped (doesn't break streak), optional reason
- Delay: move to next due date, respect schedule

---

## Phase 4: Goals View & Detail
**Goal**: Goals list with cards/toggle, filters, detail page with heat-map & weekly review

### 4.1 GoalsList Component (`src/components/GoalsList.tsx`)
- Toggle between **cards** and **list** view
- Filters: نشط, مكتمل, مؤجل, مؤرشف
- Category filter chips
- Empty state: "لاGoals yet" + CTA "+ هدف"
- Suggest gently when >5 goals active: شريط خفيف "يمكنك إضافة هدف جديد من الشاشة الرئيسية"

### 4.2 GoalCard Component (`src/components/GoalCard.tsx`)
- Title + category chip
- Progress ring (--gold on --surface-2)
- Next due step preview
- Flexible streak indicator (hideable in settings)
- "+ خطوة" quick add

### 4.3 GoalDetail Component (`src/components/GoalDetail.tsx`)
- Header: progress + dates + edit/pause/archive/complete
- Steps grouped by type with schedules/status
- **Monthly heat-map calendar**: completions per day of current month
- Notes/reflections textarea
- Actions:
  - Edit goal
  - Pause goal (toggle)
  - Archive goal (soft-delete, move to archived section)
  - Complete goal (all steps done)
- **Weekly review** (suggested Friday, configurable):
  - Summary of the week
  - "What to keep" / "What to adjust" textarea
  - Save as reflection entry (mirrors `reflections` table)
  - Configurable start day (Friday or user-chosen)

### 4.4 Data Flow
- Goals stored in `rabbani-v1` localStorage (offline-first)
- Sync with Supabase on reconnection (last-write-wins)
- RLS policies enforced on all writes

---

## Phase 5: Reminders
**Goal**: Per-step reminders (time OR prayer anchor) with Capacitor + web fallback

### 5.1 Reminder Per Step
Each step can have:
- **Time-of-day reminder**: device local time, one notification
- **Prayer-anchored reminder**: "بعد الفجر", "قبل العشاء" with offset (minutes)
- One reminder per step (or allow multiple?)

### 5.2 Capacitor Local Notifications
- Ask permission at first reminder enable
- Short explanation: "سيمنحك التطبيق تنبيهات للخطوات، سماحك سيظهر تنبيهات في نظام التشغيل"
- On web: graceful fallback (in-app notification, no system prompt)
- Reschedule on:
  - Timezone change (detect via `Intl.DateTimeFormat().resolvedOptions().timeZone`)
  - Daylight saving time change
  - App start (re-register pending notifications)
- Capacitor plugin: `LocalNotifications` (already in codebase via `notifyNativePrefsChanged()`)

### 5.3 Implementation
- Extend `GoalStep` schedule/jsonb to include reminder config
- Add `reminder` field: `{mode: 'time'|'prayer', time?: string, prayer?: 'fajr'|'maghrib'|'isha', offset?: number}`
- UI: per-step reminder toggle + time picker + prayer selector + offset spinner
- Test mock in Playwright (mock Capacitor plugin)

---

## Phase 6: Polish & Accessibility Audit
**Goal**: Visual/accessibility compliance across all states

### 6.1 Contrast & Colors (WCAG AA)
- Light: milk/cream background, ink text, gold accents (`--gold`)
- Dark: navy background, ivory text, gold accents
- No green surfaces (per identity)
- Verify all text/background combinations pass AA

### 6.2 Layout & Overflow
- No horizontal scroll at 320-1440px
- No overlap of Arabic diacritics (dots above/below letters)
- Bottom sheets: focus trap, Esc key support, restore focus on close
- Bottom tab bar "ال agora | الأهداف" prominent "+" button
- Tablet/laptop: two-pane (list + detail) at 768+px

### 6.3 Motion & Reduced Motion
- All motion under 200ms
- Respect `prefers-reduced-motion`: disable animations, use instant states
- Skeleton loading on all new data fetches

### 6.4 Empty & Error States
- Friendly copy: brief, warm, short Arabic
- Error states: explain problem + solution action
- Skeletons during load

### 6.5 Accessibility Tools
- Run `axe` on every new screen/state
- Keyboard-only walkthrough (Tab order, Enter/Space activate)
- RTL mirroring verification
- 44px minimum touch targets
- Arabic-Indic digits setting respect (optional user setting)

### 6.6 Visual Regression
- Screenshots at 375, 768, 1280 widths
- Light and dark modes
- Review by senior engineer (you)

---

## Phase 7: Testing & Deliverables
**Goal**: Full Vitest + Playwright coverage, hand-off ready

### 7.1 Vitest Tests (unit + integration)
- Recurrence engine tests (from Phase 1)
- Progress/streak calculations
- Schedule description
- Repository adapters (Supabase mock + LOCAL_ONLY)
- RLS policy tests
- Create-goal flow steps
- Today view grouping
- Measurable step logging
- Goal ring updates on complete

### 7.2 Playwright E2E (with frozen time)
**Test scenario**: Create a goal with 3 steps of different schedules (daily, weekly, measurable).
- Verify the preview in creation flow
- Verify Today view grouping (overdue/today/this week)
- Complete a step → verify goal ring updates
- Undo complete → verify restore
- Skip a step → verify it doesn't break streak
- Log measurable step value → verify progress updates
- Apply filters (نشط/مكتمل)
- Edit a step → verify schedule change
- Pause/archive goal
- Weekly review (Friday) → verify reflection saved
- Reminders scheduling (mock Capacitor)
- LOCAL_ONLY mode (no Supabase)
- Offline → reconnect → verify sync

### 7.3 Test Environments
- Chromium (default)
- WebKit (Safari simulation) — check for compatibility

### 7.4 Deliverables Checklist
- ✅ Code (all new + modified components)
- ✅ Migration + rollback SQL
- ✅ Tests (Vitest + Playwright)
- ✅ Short README for the feature
- ✅ Assumptions and open questions list
- ✅ Manual checklist for real Android device checks:
  - Notifications with phone's own time
  - Permission prompts (first reminder)
  - Battery optimization whitelist
  - Landscape/portrait toggle
  - Arabic-Indic digits toggle (if settings exist)
  - Reduced-motion toggle

### 7.5 Final Review
- Run full test suite: `npm run test:unit` + `npm run test:e2e`
- Fix any failures
- Run CSS/JS budget checks: `npm run check:css` + `npm run check:bundle`
- Visual audit on 375/768/1280, light/dark
- Sign-off

---

## Commit Workflow (Small Commits)
1. **Commit 1**: Data model + recurrence engine + Vitest tests
2. **Commit 2**: Create-goal flow foundation (bottom sheet structure)
3. **Commit 3**: Category chips + templates
4. **Commit 4**: Step addition inline + schedule picker
5. **Commit 5**: Today view grouping + complete/skip
6. **Commit 6**: Goals list + filters + category
7. **Commit 7**: Goal detail + heat-map + weekly review
8. **Commit 8**: Reminders + Capacitor mock
9. **Commit 9**: Polish + accessibility audit fixes
10. **Commit 10**: Final E2E + deliverables

After each commit: run `npm run test:unit` and verify live in browser at `http://localhost:3000/`.

---

## Assumptions & Open Questions
- [ ] Should reminders be per-step or per-goal? (likely per-step)
- [ ] Should Hijri dates be fully supported (lunar calendar) or just displayed alongside Gregorian?
- [ ] Should streak be strictly flexible (skipped day with reason resets counter) or preserved with a "grace period"?
- [ ] What category icons to use? (Font awesome? custom? from design tokens?)
- [ ] Should the "weekly review" be auto-suggested on Friday or user-configured?
- [ ] Do we need a server-side Supabase integration from day 1, or LOCAL_ONLY first then add later?
- [ ] What's the maximum number of steps per goal? (unlimited or cap like 20?)
- [ ] Should category chips have click-through to filter goals by category?

---

## Notes from Existing Code
- `goal-plan.ts` already has: `GoalPeriod`, `goalPeriodKey`, `goalStepCompletedOn`, `setGoalStepDone`, `changeGoalStepPeriod`, `goalStepOccurrence` — foundation reuseable
- `strong-goals.css` already polished: tabs, empty-summary, heading — no new `!important`
- `dark-auto-sweep.css` already has dark overrides
- E2E tests already passing: 4/4 strong-goals-integration + 4/4 goals-flow
- Coach `goalPaceText` already checks `totalSteps` first
- All CSS budget under 3405 `!important` baseline