# RehabCare Supabase Setup & Security Guide (Phase 2)

This directory contains the Phase 2 database migration for RehabCare's core user profiles, therapist credential verification workflow, appointment links, notifications, security triggers, and Row-Level Security (RLS) policies.

## 1. Apply the Migration in Supabase SQL Editor

1. Open your **Supabase Dashboard** and select your RehabCare project.
2. Go to **SQL Editor** in the left navigation bar and click **New query**.
3. Open [001_phase2_schema_and_rls.sql](./migrations/001_phase2_schema_and_rls.sql) and paste its entire contents into the SQL Editor.
4. Click **Run** to execute the migration.

### What this migration provisions

- **Tables**:
  - `public.profiles` (`id`, `full_name`, `email`, `phone`, `role`, `created_at`)
  - `public.patient_profiles` (`user_id`, `date_of_birth`, `emergency_contact`, `rehabilitation_notes`, `rehab_focus`, `referring_clinic`, `created_at`, `updated_at`)
  - `public.therapist_profiles` (`user_id`, `qualification`, `specialization`, `experience_years`, `license_number`, `licensing_state`, `clinic_name`, `verification_status`, `created_at`, `updated_at`)
  - `public.appointments` (`id`, `patient_id`, `therapist_id`, `appointment_date`, `status`, `session_mode`, `notes`, `created_at`)
  - `public.notifications` (`id`, `user_id`, `title`, `message`, `is_read`, `created_at`)
- **Signup Provisioning (`public.handle_new_user`)**:
  - Automatically populates `public.profiles`, the matching role table (`patient_profiles` or `therapist_profiles`), and an initial notification whenever a new `auth.users` account is created.
  - Strictly coerces any signup role other than `'patient'` or `'therapist'` (including `'admin'`) to `'patient'`.
  - Forces `therapist_profiles.verification_status` to `'pending'` on signup regardless of client metadata.
- **Update Guards & Admin RPC**:
  - `BEFORE UPDATE` triggers prevent authenticated non-admin users from modifying `profiles.role`, `profiles.id`, `therapist_profiles.verification_status`, or `therapist_profiles.user_id`.
  - `public.admin_set_therapist_verification(target_user_id uuid, next_status text)` lets verified admins update therapist verification status (`pending`, `verified`, `needs_info`, `rejected`) and automatically notifies the therapist.
- **Row-Level Security (RLS)**:
  - Enabled on all 5 tables with strict role- and relationship-scoped policies (zero open `USING (true)` policies).

---

## 2. Configure Auth Redirect URLs

In the Supabase Dashboard under **Authentication → URL Configuration**:

1. Set **Site URL** to your frontend origin (for local development: `http://localhost:5173`).
2. Add redirect URLs for:
   - `http://localhost:5173/login`
   - `http://localhost:5173/reset-password`
   - Your production deployment `/login` and `/reset-password` URLs when deployed.

---

## 3. Create the Initial Admin User Securely (No Hardcoded Credentials)

By design, **no user can self-register as an `admin`** through the public signup flow or modify their own `role` column via client APIs.

To promote an initial platform administrator:

1. **Create the operator account in Supabase Auth**:
   - In the Supabase Dashboard, go to **Authentication → Users → Add user** (or invite the operator via email) using a real operator email and a strong, unique password stored in your password manager—never committed to source control.
   - Because of `handle_new_user()`, the new user will initially be provisioned with `role = 'patient'` and a row in `public.patient_profiles`.
2. **Promote the user to `admin` in the Supabase SQL Editor** (which runs as a privileged database role where `auth.uid()` is `NULL`):

```sql
-- Replace '<OPERATOR_EMAIL>' with the real administrator email you created in Authentication -> Users.
do $$
declare
  v_admin_id uuid;
begin
  select id
  into v_admin_id
  from public.profiles
  where email = lower(trim('<OPERATOR_EMAIL>'));

  if v_admin_id is null then
    raise exception 'No profile found for that email address';
  end if;

  update public.profiles
  set role = 'admin'
  where id = v_admin_id;

  -- Remove the default patient_profiles row created at initial signup
  delete from public.patient_profiles
  where user_id = v_admin_id;

  insert into public.notifications (user_id, title, message)
  values (
    v_admin_id,
    'Administrator Access Enabled',
    'Your account has been granted RehabCare administrator privileges.'
  );
end $$;
```

3. **Verify the promotion** before signing in:

```sql
select id, full_name, email, role, created_at
from public.profiles
where role = 'admin';
```

Once confirmed, sign in through `/login` with the operator account to access the Admin Console (`/admin`) and review pending therapist license verifications.

---

# RehabCare Phase 3 Migration & Verification Guide

Phase 3 extends the database with the Exercise Library, Patient-Therapist Care Links, Therapist-Prescribed Exercise Assignments, Patient Exercise Sessions, Automated Progress Tracking, and stricter clinical RLS and trigger guards.

> **Prerequisite**: Run [001_phase2_schema_and_rls.sql](./migrations/001_phase2_schema_and_rls.sql) first before applying Phase 3.

## 4. Apply the Phase 3 Migration in Supabase SQL Editor

1. Open your **Supabase Dashboard** and select your RehabCare project.
2. Go to **SQL Editor** → **New query**.
3. Open [002_phase3_schema_and_rls.sql](./migrations/002_phase3_schema_and_rls.sql) and paste its entire contents into the SQL Editor.
4. Click **Run** to execute the migration.

### What Phase 3 provisions

- **Updated Authorization Helpers**:
  - `public.therapist_has_patient_access(target_patient_id uuid)` and `public.patient_has_therapist_access(target_therapist_id uuid)` now check active `public.patient_therapists` links (`status = 'active'`) **or** `public.appointments` (while still requiring therapist verification).
- **New Tables**:
  - `public.exercises` — Categorized occupational therapy exercise catalog (`7` categories, `difficulty`, `duration_minutes`, `repetitions`, `instructions` JSON array, `precautions`, `video_url`, `thumbnail_url`, `created_by`, `is_published`).
  - `public.exercise_bookmarks` — Per-user saved exercise bookmarks (`unique (user_id, exercise_id)`).
  - `public.patient_therapists` — Admin-managed patient-therapist caseload relationships (`active`, `paused`, `completed`).
  - `public.exercise_assignments` — Therapist-prescribed patient exercise plans with target reps, duration, scheduled date, and status (`Assigned`, `In Progress`, `Completed`, `Missed`, `Cancelled`).
  - `public.exercise_sessions` — Patient-logged exercise session completions (`In Progress`, `Completed`, `Stopped Early`) and optional `patient_notes`.
  - `public.patient_progress` — Computed `progress_percentage` (`0.00`–`100.00`) snapshots linked to exercises and optional assignments.
- **Security Guards & Automation Triggers**:
  - `set_updated_at()` triggers on `exercises` and `exercise_assignments`.
  - `guard_exercise_assignments_update()` (`BEFORE UPDATE`) raises SQLSTATE `42501` if a patient attempts to directly modify a therapist assignment record, while permitting internal status transitions from `exercise_sessions` inserts.
  - `sync_assignment_and_progress_from_session()` (`AFTER INSERT`, `SECURITY DEFINER`) automatically transitions eligible `exercise_assignments.status` (`Assigned` / `In Progress` → `In Progress` or `Completed`) and inserts a computed `patient_progress` row.
  - `patient_profiles_update_therapist` RLS policy + `guard_patient_profiles_update()` (`BEFORE UPDATE`) lets authorized verified therapists update only `rehabilitation_notes` and `rehab_focus`, blocking edits to `user_id`, `date_of_birth`, `emergency_contact`, `referring_clinic`, and `created_at`.
- **Strict Row-Level Security (`TO authenticated`)**:
  - Enabled on all 6 new tables with zero `USING (true)` policies.
- **Idempotent Starter Seed**:
  - Seeds 7 published general educational demonstration exercises (one per category) with `video_url = null`, step-by-step `instructions`, and explicit safety `precautions`.

---

## 5. Verify the Phase 3 Migration

Run the following verification queries in the **Supabase SQL Editor** after applying `002_phase3_schema_and_rls.sql`:

### 5.1 Confirm all 6 tables, RLS status, and starter seed rows

```sql
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
  and tablename in (
    'exercises',
    'exercise_bookmarks',
    'patient_therapists',
    'exercise_assignments',
    'exercise_sessions',
    'patient_progress'
  )
order by tablename;

select category, title, difficulty, is_published, video_url
from public.exercises
order by category, title;
```

Expected: all 6 tables show `rowsecurity = true`, and `public.exercises` contains 7 published starter rows (one for each of the 7 categories) with `video_url` as `NULL`.

### 5.2 Confirm triggers and RLS policies exist (no `USING (true)` policies)

```sql
select tgname, tgrelid::regclass as table_name
from pg_trigger
where not tgisinternal
  and tgrelid::regclass::text in (
    'public.exercises',
    'public.exercise_assignments',
    'public.exercise_sessions',
    'public.patient_profiles'
  )
order by table_name, tgname;

select schemaname, tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in (
    'patient_profiles',
    'exercises',
    'exercise_bookmarks',
    'patient_therapists',
    'exercise_assignments',
    'exercise_sessions',
    'patient_progress'
  )
order by tablename, policyname;
```

### 5.3 Optional: Assign a patient to a verified therapist (`patient_therapists`)

Only administrators (or the privileged Supabase SQL Editor) can manage `public.patient_therapists`:

```sql
-- Replace '<PATIENT_EMAIL>' and '<THERAPIST_EMAIL>' with actual account emails.
insert into public.patient_therapists (patient_id, therapist_id, status)
select p.id, t.id, 'active'
from public.profiles p
cross join public.profiles t
where p.email = lower(trim('<PATIENT_EMAIL>'))
  and p.role = 'patient'
  and t.email = lower(trim('<THERAPIST_EMAIL>'))
  and t.role = 'therapist'
on conflict (patient_id, therapist_id) do update
set status = 'active';
```

---

# RehabCare Phase 3.1 Security Hardening (`003_phase3_security_hardening.sql`)

> **Prerequisite**: Run [001_phase2_schema_and_rls.sql](./migrations/001_phase2_schema_and_rls.sql) and [002_phase3_schema_and_rls.sql](./migrations/002_phase3_schema_and_rls.sql) first before applying Phase 3.1.

## 6. Apply & Verify Phase 3.1 Security Hardening

1. Open your **Supabase Dashboard** → **SQL Editor** → **New query**.
2. Open [003_phase3_security_hardening.sql](./migrations/003_phase3_security_hardening.sql), paste its entire contents, and click **Run**.

### What Phase 3.1 hardens

- **Read vs. Write Relationship Helpers**: Separates historical `SELECT` access (`therapist_has_patient_access`, `patient_has_therapist_access`, permitting `active` links and `scheduled`/`rescheduled`/`completed` appointments while blocking `cancelled`) from clinical write access (`therapist_has_patient_write_access`, `patient_has_therapist_write_access`, requiring `active` links or `scheduled`/`rescheduled` appointments).
- **Appointment Guards**: Enforces `role = 'patient'` and initial `status = 'scheduled'` on patient bookings; locks `id`, `patient_id`, `therapist_id`, and `created_at` on updates; prevents patients from marking appointments `completed` while allowing patients to cancel active appointments cleanly.
- **Progress, Session & Profile Immutability**: Restricts direct `patient_progress` writes to admins (`is_admin()`), enforces `exercise_sessions` assignment/exercise matching and repetition/duration bounds (`0..10000` reps, `0..1440` min), blocks direct non-admin `profiles.email` edits while syncing `auth.users.email` updates, and locks immutable fields on `notifications`, `therapist_profiles`, and `exercises` via `BEFORE UPDATE` triggers.
- **Safe RPCs**: Adds `public.get_verified_therapists()` (public verified therapist directory without sensitive fields) and `public.admin_set_user_role(target_user_id uuid, next_role text)` (admin-only role management with self-demotion protection).

### 6.1 Verify Phase 3.1 Functions, Triggers, and Policies

Run the dedicated read-only verification script [verify_phase3_hardening.sql](./verify_phase3_hardening.sql) in the **Supabase SQL Editor** (or use the quick check below) to confirm all 11 tables, RLS flags, 50 policies, zero `USING (true)`/`WITH CHECK (true)` policies, 15 triggers, and `SECURITY DEFINER` RPCs/grants:

```sql
select routine_name, security_type
from information_schema.routines
where routine_schema = 'public'
  and routine_name in (
    'therapist_has_patient_write_access',
    'patient_has_therapist_write_access',
    'get_verified_therapists',
    'admin_set_user_role'
  )
order by routine_name;

select tgname, tgrelid::regclass as table_name
from pg_trigger
where not tgisinternal
  and tgname in (
    'trg_guard_appointments_update',
    'trg_guard_exercise_sessions_assignment_match',
    'trg_guard_notifications_update',
    'trg_guard_therapist_profiles_update',
    'trg_guard_exercises_update',
    'on_auth_user_email_updated'
  )
order by table_name, tgname;
```

---

# RehabCare Table Privileges Fix (`004_table_grants_for_authenticated.sql`)

> **Prerequisite**: Run `001`, `002`, and `003` first.

## 7. Apply & Verify Table Grants for `authenticated`

If authenticated logins fail with `permission denied for table profiles` (SQLSTATE `42501`), apply [004_table_grants_for_authenticated.sql](./migrations/004_table_grants_for_authenticated.sql) in the **Supabase SQL Editor**. It grants the minimum required table privileges (`SELECT`/`INSERT`/`UPDATE`/`DELETE` matching each table's RLS policies) to `authenticated` while explicitly keeping `anon` and `public` revoked and leaving RLS fully enabled on all 11 tables.

Verify table privileges after applying `004`:

```sql
with expected_tables(tablename) as (
  values
    ('profiles'), ('patient_profiles'), ('therapist_profiles'),
    ('appointments'), ('notifications'), ('exercises'),
    ('exercise_bookmarks'), ('patient_therapists'), ('exercise_assignments'),
    ('exercise_sessions'), ('patient_progress')
)
select
  et.tablename,
  has_table_privilege('anon', 'public.' || et.tablename, 'SELECT') as anon_select,
  has_table_privilege('authenticated', 'public.' || et.tablename, 'SELECT') as auth_select,
  has_table_privilege('authenticated', 'public.' || et.tablename, 'UPDATE') as auth_update,
  case
    when not has_table_privilege('anon', 'public.' || et.tablename, 'SELECT')
      and has_table_privilege('authenticated', 'public.' || et.tablename, 'SELECT')
    then 'PASS'
    else 'FAIL'
  end as status
from expected_tables et
order by et.tablename;
```
