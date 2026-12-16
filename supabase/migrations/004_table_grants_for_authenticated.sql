-- RehabCare Phase 4 Fix: Explicit Table Privileges for Authenticated Role
-- Target: Supabase PostgreSQL (apply after 001, 002, and 003 via Supabase SQL Editor)
--
-- Root cause addressed:
--   Migrations 001, 002, and 003 enabled Row-Level Security (RLS) and created
--   50 policies scoped `TO authenticated`, but did not issue table-level GRANT
--   statements for the `authenticated` role. When schema default privileges do
--   not auto-grant table access, PostgREST queries as `authenticated` fail
--   with PostgreSQL SQLSTATE 42501 ("permission denied for table profiles", etc.)
--   before RLS policies are evaluated.
--
-- Security guarantees preserved:
--   - Does NOT disable RLS or weaken any RLS policy.
--   - Does NOT create USING (true) policies.
--   - Explicitly revokes table privileges from `public` and `anon`.
--   - Grants only the minimum table operations required by existing RLS policies
--     to `authenticated`, plus full access to `service_role`.

grant usage on schema public to authenticated, service_role;

-- Ensure anonymous and public roles have zero direct table access.
revoke all on table
  public.profiles,
  public.patient_profiles,
  public.therapist_profiles,
  public.appointments,
  public.notifications,
  public.exercises,
  public.exercise_bookmarks,
  public.patient_therapists,
  public.exercise_assignments,
  public.exercise_sessions,
  public.patient_progress
from public, anon;

-- Least-privilege table grants for authenticated users (enforced by RLS on every row).
-- Note: profiles and therapist_profiles rows are created by SECURITY DEFINER
-- trigger handle_new_user() / admin_set_user_role(), so authenticated clients
-- never need INSERT or DELETE on those two tables.
grant select, update on table public.profiles to authenticated;
grant select, insert, update on table public.patient_profiles to authenticated;
grant select, update on table public.therapist_profiles to authenticated;

grant select, insert, update, delete on table
  public.appointments,
  public.notifications,
  public.exercises,
  public.exercise_bookmarks,
  public.patient_therapists,
  public.exercise_assignments,
  public.exercise_sessions,
  public.patient_progress
to authenticated;

-- Preserve administrative/service access for server-side operations.
grant all on table
  public.profiles,
  public.patient_profiles,
  public.therapist_profiles,
  public.appointments,
  public.notifications,
  public.exercises,
  public.exercise_bookmarks,
  public.patient_therapists,
  public.exercise_assignments,
  public.exercise_sessions,
  public.patient_progress
to service_role;
