-- RehabCare Phase 2 + Phase 3 + Phase 3.1 Read-Only Verification Script
-- Run in Supabase SQL Editor AFTER applying:
--   1) supabase/migrations/001_phase2_schema_and_rls.sql
--   2) supabase/migrations/002_phase3_schema_and_rls.sql
--   3) supabase/migrations/003_phase3_security_hardening.sql
--
-- Strictly READ-ONLY: contains SELECT queries only (no DDL/DML writes).

-- =============================================================================
-- 1. Verify All 11 Expected Tables Exist & Have RLS Enabled
-- =============================================================================

with expected_tables(tablename) as (
  values
    ('profiles'),
    ('patient_profiles'),
    ('therapist_profiles'),
    ('appointments'),
    ('notifications'),
    ('exercises'),
    ('exercise_bookmarks'),
    ('patient_therapists'),
    ('exercise_assignments'),
    ('exercise_sessions'),
    ('patient_progress')
)
select
  et.tablename,
  (pt.tablename is not null) as table_exists,
  coalesce(pt.rowsecurity, false) as rls_enabled,
  case
    when pt.tablename is not null and pt.rowsecurity then 'PASS'
    else 'FAIL'
  end as status
from expected_tables et
left join pg_tables pt
  on pt.schemaname = 'public'
  and pt.tablename = et.tablename
order by et.tablename;

-- =============================================================================
-- 2. Verify Zero Open USING (true) / WITH CHECK (true) Policies in public
-- =============================================================================

select
  schemaname,
  tablename,
  policyname,
  cmd,
  roles,
  qual,
  with_check
from pg_policies
where schemaname = 'public'
  and (
    lower(coalesce(regexp_replace(qual, '\s+', '', 'g'), '')) in ('true', '(true)')
    or lower(coalesce(regexp_replace(with_check, '\s+', '', 'g'), '')) in ('true', '(true)')
  )
order by tablename, policyname;

-- =============================================================================
-- 3. Verify All Expected RLS Policies Exist & Legacy Client Progress Policies Are Gone
-- =============================================================================

with expected_policies(tablename, policyname, cmd) as (
  values
    ('profiles', 'profiles_select_own', 'SELECT'),
    ('profiles', 'profiles_select_therapist_patients', 'SELECT'),
    ('profiles', 'profiles_select_patient_therapist', 'SELECT'),
    ('profiles', 'profiles_select_admin', 'SELECT'),
    ('profiles', 'profiles_update_own', 'UPDATE'),
    ('profiles', 'profiles_update_admin', 'UPDATE'),
    ('patient_profiles', 'patient_profiles_select_own', 'SELECT'),
    ('patient_profiles', 'patient_profiles_select_therapist', 'SELECT'),
    ('patient_profiles', 'patient_profiles_select_admin', 'SELECT'),
    ('patient_profiles', 'patient_profiles_insert_own', 'INSERT'),
    ('patient_profiles', 'patient_profiles_update_own', 'UPDATE'),
    ('patient_profiles', 'patient_profiles_update_admin', 'UPDATE'),
    ('patient_profiles', 'patient_profiles_update_therapist', 'UPDATE'),
    ('therapist_profiles', 'therapist_profiles_select_own', 'SELECT'),
    ('therapist_profiles', 'therapist_profiles_select_verified', 'SELECT'),
    ('therapist_profiles', 'therapist_profiles_select_admin', 'SELECT'),
    ('therapist_profiles', 'therapist_profiles_update_own', 'UPDATE'),
    ('therapist_profiles', 'therapist_profiles_update_admin', 'UPDATE'),
    ('appointments', 'appointments_select_participant_or_admin', 'SELECT'),
    ('appointments', 'appointments_insert_authorized', 'INSERT'),
    ('appointments', 'appointments_update_participant_or_admin', 'UPDATE'),
    ('appointments', 'appointments_delete_admin', 'DELETE'),
    ('notifications', 'notifications_select_own_or_admin', 'SELECT'),
    ('notifications', 'notifications_insert_admin', 'INSERT'),
    ('notifications', 'notifications_update_own_or_admin', 'UPDATE'),
    ('notifications', 'notifications_delete_own_or_admin', 'DELETE'),
    ('exercises', 'exercises_select_authorized', 'SELECT'),
    ('exercises', 'exercises_insert_authorized', 'INSERT'),
    ('exercises', 'exercises_update_authorized', 'UPDATE'),
    ('exercises', 'exercises_delete_authorized', 'DELETE'),
    ('exercise_bookmarks', 'exercise_bookmarks_select_own', 'SELECT'),
    ('exercise_bookmarks', 'exercise_bookmarks_insert_own', 'INSERT'),
    ('exercise_bookmarks', 'exercise_bookmarks_update_own', 'UPDATE'),
    ('exercise_bookmarks', 'exercise_bookmarks_delete_own', 'DELETE'),
    ('patient_therapists', 'patient_therapists_select_authorized', 'SELECT'),
    ('patient_therapists', 'patient_therapists_insert_admin', 'INSERT'),
    ('patient_therapists', 'patient_therapists_update_admin', 'UPDATE'),
    ('patient_therapists', 'patient_therapists_delete_admin', 'DELETE'),
    ('exercise_assignments', 'exercise_assignments_select_authorized', 'SELECT'),
    ('exercise_assignments', 'exercise_assignments_insert_authorized', 'INSERT'),
    ('exercise_assignments', 'exercise_assignments_update_authorized', 'UPDATE'),
    ('exercise_assignments', 'exercise_assignments_delete_authorized', 'DELETE'),
    ('exercise_sessions', 'exercise_sessions_select_authorized', 'SELECT'),
    ('exercise_sessions', 'exercise_sessions_insert_authorized', 'INSERT'),
    ('exercise_sessions', 'exercise_sessions_update_authorized', 'UPDATE'),
    ('exercise_sessions', 'exercise_sessions_delete_authorized', 'DELETE'),
    ('patient_progress', 'patient_progress_select_authorized', 'SELECT'),
    ('patient_progress', 'patient_progress_insert_admin', 'INSERT'),
    ('patient_progress', 'patient_progress_update_admin', 'UPDATE'),
    ('patient_progress', 'patient_progress_delete_admin', 'DELETE')
)
select
  ep.tablename,
  ep.policyname,
  ep.cmd,
  (pp.policyname is not null) as policy_exists,
  pp.roles,
  case
    when pp.policyname is not null and pp.roles @> array['authenticated']::name[] then 'PASS'
    else 'FAIL'
  end as status
from expected_policies ep
left join pg_policies pp
  on pp.schemaname = 'public'
  and pp.tablename = ep.tablename
  and pp.policyname = ep.policyname
  and pp.cmd = ep.cmd
order by ep.tablename, ep.policyname;

-- Confirm superseded permissive patient_progress policies do not exist (expect 0 rows)
select tablename, policyname
from pg_policies
where schemaname = 'public'
  and tablename = 'patient_progress'
  and policyname in (
    'patient_progress_insert_authorized',
    'patient_progress_update_authorized',
    'patient_progress_delete_authorized'
  );

-- =============================================================================
-- 4. Verify All Expected Triggers Exist on public Tables & auth.users
-- =============================================================================

with expected_triggers(schema_name, table_name, tgname) as (
  values
    ('public', 'patient_profiles', 'trg_patient_profiles_updated_at'),
    ('public', 'patient_profiles', 'trg_guard_patient_profiles_update'),
    ('public', 'therapist_profiles', 'trg_therapist_profiles_updated_at'),
    ('public', 'therapist_profiles', 'trg_guard_therapist_profiles_update'),
    ('public', 'profiles', 'trg_guard_profiles_update'),
    ('public', 'appointments', 'trg_guard_appointments_update'),
    ('public', 'notifications', 'trg_guard_notifications_update'),
    ('public', 'exercises', 'trg_exercises_updated_at'),
    ('public', 'exercises', 'trg_guard_exercises_update'),
    ('public', 'exercise_assignments', 'trg_exercise_assignments_updated_at'),
    ('public', 'exercise_assignments', 'trg_guard_exercise_assignments_update'),
    ('public', 'exercise_sessions', 'trg_guard_exercise_sessions_assignment_match'),
    ('public', 'exercise_sessions', 'trg_exercise_sessions_sync_progress'),
    ('auth', 'users', 'on_auth_user_created'),
    ('auth', 'users', 'on_auth_user_email_updated')
)
select
  et.schema_name,
  et.table_name,
  et.tgname,
  (t.tgname is not null) as trigger_exists,
  case
    when t.tgname is not null and t.tgenabled <> 'D' then 'PASS'
    else 'FAIL'
  end as status
from expected_triggers et
left join pg_namespace n
  on n.nspname = et.schema_name
left join pg_class c
  on c.relnamespace = n.oid
  and c.relname = et.table_name
left join pg_trigger t
  on t.tgrelid = c.oid
  and t.tgname = et.tgname
  and not t.tgisinternal
order by et.schema_name, et.table_name, et.tgname;

-- =============================================================================
-- 5. Verify SECURITY DEFINER Functions, search_path=public, and Execute Grants
-- =============================================================================

with expected_functions(proname, expected_definer, check_rpc_grants) as (
  values
    ('is_admin', true, true),
    ('is_verified_therapist', true, true),
    ('therapist_has_patient_access', true, true),
    ('patient_has_therapist_access', true, true),
    ('therapist_has_patient_write_access', true, true),
    ('patient_has_therapist_write_access', true, true),
    ('get_verified_therapists', true, true),
    ('admin_set_user_role', true, true),
    ('admin_set_therapist_verification', true, true),
    ('handle_new_user', true, false),
    ('guard_profiles_update', true, false),
    ('sync_profile_email_from_auth', true, false),
    ('guard_therapist_profiles_update', true, false),
    ('guard_patient_profiles_update', true, false),
    ('guard_appointments_update', true, false),
    ('guard_exercise_assignments_update', true, false),
    ('sync_assignment_and_progress_from_session', true, false),
    ('guard_exercise_sessions_assignment_match', true, false),
    ('guard_notifications_update', true, false),
    ('guard_exercises_update', true, false)
)
select
  ef.proname,
  (p.oid is not null) as function_exists,
  coalesce(p.prosecdef, false) as is_security_definer,
  coalesce('search_path=public' = any(p.proconfig), false) as has_pinned_search_path,
  case
    when p.oid is not null then has_function_privilege('anon', p.oid, 'EXECUTE')
    else null
  end as anon_can_execute,
  case
    when p.oid is not null then has_function_privilege('authenticated', p.oid, 'EXECUTE')
    else null
  end as authenticated_can_execute,
  case
    when p.oid is not null
      and p.prosecdef = ef.expected_definer
      and ('search_path=public' = any(p.proconfig))
      and (
        not ef.check_rpc_grants
        or (
          not has_function_privilege('anon', p.oid, 'EXECUTE')
          and has_function_privilege('authenticated', p.oid, 'EXECUTE')
        )
      )
    then 'PASS'
    else 'FAIL'
  end as status
from expected_functions ef
left join pg_namespace n
  on n.nspname = 'public'
left join pg_proc p
  on p.pronamespace = n.oid
  and p.proname = ef.proname
order by ef.proname;

-- =============================================================================
-- 6. Verify Phase 3.1 Indexes & Starter Exercise Seed Presence
-- =============================================================================

select
  indexname,
  tablename
from pg_indexes
where schemaname = 'public'
  and indexname in (
    'idx_appointments_therapist_patient_status',
    'idx_appointments_patient_therapist_status'
  )
order by indexname;

select
  count(*) as published_exercise_count
from public.exercises
where is_published = true;
