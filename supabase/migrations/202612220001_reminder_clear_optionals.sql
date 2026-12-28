-- ============================================================================
-- مسح الحقول الاختيارية في update_reminder (2026-12-22)
-- كانت الدالة تكتب sound_id و linked_goal_id بـ coalesce، فلا يمكن مسح الصوت
-- أو فصل الهدف بإرسال null. نضيف علمين صريحين يكتبان القيمة كما هي.
-- ============================================================================

drop function if exists public.update_reminder(uuid,text,text,timestamptz,text,jsonb,text,text,text,text,boolean);

create or replace function public.update_reminder(
  p_reminder_id uuid,
  p_title text default null,
  p_description text default null,
  p_scheduled_at timestamptz default null,
  p_recurrence text default null,
  p_recurrence_config jsonb default null,
  p_sound_id text default null,
  p_category text default null,
  p_linked_goal_id text default null,
  p_linked_task_id text default null,
  p_enabled boolean default null,
  p_clear_sound boolean default false,
  p_clear_linked_goal boolean default false
)
returns public.reminders
language sql
volatile
security definer
set search_path = ''
as $$
  update public.reminders
  set title = coalesce(p_title, title),
      description = coalesce(p_description, description),
      scheduled_at = coalesce(p_scheduled_at, scheduled_at),
      recurrence = coalesce(p_recurrence, recurrence),
      recurrence_config = coalesce(p_recurrence_config, recurrence_config),
      sound_id = case when p_clear_sound then p_sound_id else coalesce(p_sound_id, sound_id) end,
      category = coalesce(p_category, category),
      linked_goal_id = case when p_clear_linked_goal then p_linked_goal_id else coalesce(p_linked_goal_id, linked_goal_id) end,
      linked_task_id = coalesce(p_linked_task_id, linked_task_id),
      enabled = coalesce(p_enabled, enabled),
      updated_at = now()
  where id = p_reminder_id
    and user_id = (select auth.uid())
  returning *;
$$;

revoke execute on function public.update_reminder(uuid,text,text,timestamptz,text,jsonb,text,text,text,text,boolean,boolean,boolean) from public, anon;
grant execute on function public.update_reminder(uuid,text,text,timestamptz,text,jsonb,text,text,text,text,boolean,boolean,boolean) to authenticated;
