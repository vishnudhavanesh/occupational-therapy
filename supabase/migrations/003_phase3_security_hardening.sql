-- RehabCare Phase 3: Security Hardening Migration
-- Target: Supabase PostgreSQL (apply after 001_phase2_schema_and_rls.sql and 002_phase3_schema_and_rls.sql)
-- Idempotent migration hardening RLS read/write scoping, appointments, patient_progress,
-- exercise_sessions validation, profile email immutability/sync, safe therapist directory,
-- and admin role management.

-- =============================================================================
-- 1. Indexes for Scoped Appointment Access Checks
-- =============================================================================

create index if not exists idx_appointments_therapist_patient_status
  on public.appointments (therapist_id, patient_id, status);

create index if not exists idx_appointments_patient_therapist_status
  on public.appointments (patient_id, therapist_id, status);

-- =============================================================================
-- 2. Fix 3: Separate Read vs Write Access Helpers (Cancelled & Completed Scope)
-- =============================================================================
-- Rules:
-- - Cancelled appointments NEVER grant read or write access.
-- - Completed appointments preserve historical READ access (SELECT on clinical
--   records and participant names), but do NOT grant new WRITE permissions.
-- - Active patient_therapists ('active') and active appointments ('scheduled',
--   'rescheduled') grant both read and write access for verified therapists.

create or replace function public.therapist_has_patient_access(target_patient_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_verified_therapist()
    and (
      exists (
        select 1
        from public.patient_therapists pt
        where pt.therapist_id = auth.uid()
          and pt.patient_id = target_patient_id
          and pt.status = 'active'
      )
      or exists (
        select 1
        from public.appointments a
        where a.therapist_id = auth.uid()
          and a.patient_id = target_patient_id
          and a.status in ('scheduled', 'rescheduled', 'completed')
      )
    );
$$;

create or replace function public.patient_has_therapist_access(target_therapist_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.therapist_profiles tp
    join public.profiles p on p.id = tp.user_id
    where tp.user_id = target_therapist_id
      and p.role = 'therapist'
      and tp.verification_status = 'verified'
      and (
        exists (
          select 1
          from public.patient_therapists pt
          where pt.patient_id = auth.uid()
            and pt.therapist_id = target_therapist_id
            and pt.status = 'active'
        )
        or exists (
          select 1
          from public.appointments a
          where a.patient_id = auth.uid()
            and a.therapist_id = target_therapist_id
            and a.status in ('scheduled', 'rescheduled', 'completed')
        )
      )
  );
$$;

create or replace function public.therapist_has_patient_write_access(target_patient_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_verified_therapist()
    and (
      exists (
        select 1
        from public.patient_therapists pt
        where pt.therapist_id = auth.uid()
          and pt.patient_id = target_patient_id
          and pt.status = 'active'
      )
      or exists (
        select 1
        from public.appointments a
        where a.therapist_id = auth.uid()
          and a.patient_id = target_patient_id
          and a.status in ('scheduled', 'rescheduled')
      )
    );
$$;

create or replace function public.patient_has_therapist_write_access(target_therapist_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.therapist_profiles tp
    join public.profiles p on p.id = tp.user_id
    where tp.user_id = target_therapist_id
      and p.role = 'therapist'
      and tp.verification_status = 'verified'
      and (
        exists (
          select 1
          from public.patient_therapists pt
          where pt.patient_id = auth.uid()
            and pt.therapist_id = target_therapist_id
            and pt.status = 'active'
        )
        or exists (
          select 1
          from public.appointments a
          where a.patient_id = auth.uid()
            and a.therapist_id = target_therapist_id
            and a.status in ('scheduled', 'rescheduled')
        )
      )
  );
$$;

revoke all on function public.therapist_has_patient_access(uuid) from public;
grant execute on function public.therapist_has_patient_access(uuid) to authenticated, service_role;

revoke all on function public.patient_has_therapist_access(uuid) from public;
grant execute on function public.patient_has_therapist_access(uuid) to authenticated, service_role;

revoke all on function public.therapist_has_patient_write_access(uuid) from public;
grant execute on function public.therapist_has_patient_write_access(uuid) to authenticated, service_role;

revoke all on function public.patient_has_therapist_write_access(uuid) from public;
grant execute on function public.patient_has_therapist_write_access(uuid) to authenticated, service_role;

-- Update clinical write policies and guards to require write access (not completed-only)

create or replace function public.guard_patient_profiles_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.user_id is distinct from old.user_id then
      raise exception 'Patient profile user_id cannot be modified'
        using errcode = '42501';
    end if;

    if new.created_at is distinct from old.created_at then
      raise exception 'Patient profile created_at cannot be modified'
        using errcode = '42501';
    end if;

    if auth.uid() is distinct from old.user_id then
      if not public.therapist_has_patient_write_access(old.user_id) then
        raise exception 'Therapist does not have active authorized write access to this patient profile'
          using errcode = '42501';
      end if;

      if new.date_of_birth is distinct from old.date_of_birth
        or new.emergency_contact is distinct from old.emergency_contact
        or new.referring_clinic is distinct from old.referring_clinic then
        raise exception 'Therapists may only update rehabilitation_notes and rehab_focus on patient profiles'
          using errcode = '42501';
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop policy if exists patient_profiles_update_therapist on public.patient_profiles;
create policy patient_profiles_update_therapist
  on public.patient_profiles
  for update
  to authenticated
  using (public.therapist_has_patient_write_access(user_id))
  with check (public.therapist_has_patient_write_access(user_id));

create or replace function public.guard_exercise_assignments_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null
    and not public.is_admin()
    and not public.therapist_has_patient_write_access(old.patient_id) then
    if pg_trigger_depth() >= 2
      and current_setting('rehabcare.internal_session_sync', true) = 'on'
      and new.id is not distinct from old.id
      and new.patient_id is not distinct from old.patient_id
      and new.therapist_id is not distinct from old.therapist_id
      and new.exercise_id is not distinct from old.exercise_id
      and new.instructions is not distinct from old.instructions
      and new.target_repetitions is not distinct from old.target_repetitions
      and new.target_duration is not distinct from old.target_duration
      and new.scheduled_date is not distinct from old.scheduled_date
      and new.created_at is not distinct from old.created_at then
      return new;
    end if;

    raise exception 'Patients cannot directly modify therapist exercise assignments'
      using errcode = '42501';
  end if;

  if auth.uid() is not null and not public.is_admin() then
    if new.id is distinct from old.id
      or new.patient_id is distinct from old.patient_id
      or new.therapist_id is distinct from old.therapist_id then
      raise exception 'Assignment participants and id cannot be modified'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop policy if exists exercise_assignments_insert_authorized on public.exercise_assignments;
create policy exercise_assignments_insert_authorized
  on public.exercise_assignments
  for insert
  to authenticated
  with check (
    public.is_admin()
    or (therapist_id = auth.uid() and public.therapist_has_patient_write_access(patient_id))
  );

drop policy if exists exercise_assignments_update_authorized on public.exercise_assignments;
create policy exercise_assignments_update_authorized
  on public.exercise_assignments
  for update
  to authenticated
  using (
    public.is_admin()
    or (therapist_id = auth.uid() and public.therapist_has_patient_write_access(patient_id))
  )
  with check (
    public.is_admin()
    or (therapist_id = auth.uid() and public.therapist_has_patient_write_access(patient_id))
  );

drop policy if exists exercise_assignments_delete_authorized on public.exercise_assignments;
create policy exercise_assignments_delete_authorized
  on public.exercise_assignments
  for delete
  to authenticated
  using (
    public.is_admin()
    or (therapist_id = auth.uid() and public.therapist_has_patient_write_access(patient_id))
  );

-- =============================================================================
-- 3. Fix 1: Appointments Insert/Update Guards & Hardened RLS Policies
-- =============================================================================
-- Tightens patient self-inserts (role = 'patient' and initial status = 'scheduled').
-- Locks id, patient_id, therapist_id, created_at for non-admins on updates;
-- prevents patients from setting status = 'completed' while allowing patients to
-- cancel ('cancelled') active appointments even if a therapist was later unverified;
-- requires active caseload or scheduled/rescheduled relationship for other updates.

drop policy if exists appointments_insert_authorized on public.appointments;
create policy appointments_insert_authorized
  on public.appointments
  for insert
  to authenticated
  with check (
    public.is_admin()
    or (
      auth.uid() = patient_id
      and status = 'scheduled'
      and exists (
        select 1
        from public.profiles pp
        where pp.id = patient_id
          and pp.role = 'patient'
      )
      and exists (
        select 1
        from public.profiles tp_prof
        join public.therapist_profiles tp on tp.user_id = tp_prof.id
        where tp_prof.id = therapist_id
          and tp_prof.role = 'therapist'
          and tp.verification_status = 'verified'
      )
    )
    or (
      auth.uid() = therapist_id
      and public.is_verified_therapist()
      and exists (
        select 1
        from public.profiles pp
        where pp.id = patient_id
          and pp.role = 'patient'
      )
      and exists (
        select 1
        from public.patient_therapists pt
        where pt.patient_id = appointments.patient_id
          and pt.therapist_id = auth.uid()
          and pt.status = 'active'
      )
    )
  );

create or replace function public.guard_appointments_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_patient_valid boolean := false;
  v_therapist_valid boolean := false;
  v_active_caseload boolean := false;
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.id is distinct from old.id then
      raise exception 'Appointment id cannot be modified'
        using errcode = '42501';
    end if;

    if new.patient_id is distinct from old.patient_id then
      raise exception 'Appointment patient_id cannot be modified'
        using errcode = '42501';
    end if;

    if new.therapist_id is distinct from old.therapist_id then
      raise exception 'Appointment therapist_id cannot be modified'
        using errcode = '42501';
    end if;

    if new.created_at is distinct from old.created_at then
      raise exception 'Appointment created_at cannot be modified'
        using errcode = '42501';
    end if;

    if auth.uid() is distinct from old.patient_id
      and not (auth.uid() = old.therapist_id and public.is_verified_therapist()) then
      raise exception 'Only an authorized appointment participant can update this appointment'
        using errcode = '42501';
    end if;

    select exists (
      select 1
      from public.profiles pp
      where pp.id = old.patient_id
        and pp.role = 'patient'
    )
    into v_patient_valid;

    if not v_patient_valid then
      raise exception 'Appointment requires a valid patient profile'
        using errcode = '42501';
    end if;

    if auth.uid() = old.patient_id then
      if old.status not in ('scheduled', 'rescheduled') then
        raise exception 'Patients can only reschedule or cancel active scheduled or rescheduled appointments'
          using errcode = '42501';
      end if;

      if new.status = 'completed' then
        raise exception 'Patients cannot mark appointments as completed'
          using errcode = '42501';
      end if;

      -- Patients may cancel an active appointment even if the therapist was later unverified;
      -- rescheduling or other edits still require the therapist to remain verified.
      if new.status is distinct from 'cancelled' then
        select exists (
          select 1
          from public.profiles tp_prof
          join public.therapist_profiles tp on tp.user_id = tp_prof.id
          where tp_prof.id = old.therapist_id
            and tp_prof.role = 'therapist'
            and tp.verification_status = 'verified'
        )
        into v_therapist_valid;

        if not v_therapist_valid then
          raise exception 'Appointment updates require a verified therapist unless cancelling'
            using errcode = '42501';
        end if;
      end if;
    else
      select exists (
        select 1
        from public.profiles tp_prof
        join public.therapist_profiles tp on tp.user_id = tp_prof.id
        where tp_prof.id = old.therapist_id
          and tp_prof.role = 'therapist'
          and tp.verification_status = 'verified'
      )
      into v_therapist_valid;

      if not v_therapist_valid then
        raise exception 'Appointment requires a valid patient and verified therapist relationship'
          using errcode = '42501';
      end if;

      select exists (
        select 1
        from public.patient_therapists pt
        where pt.patient_id = old.patient_id
          and pt.therapist_id = old.therapist_id
          and pt.status = 'active'
      )
      into v_active_caseload;

      if not v_active_caseload and old.status not in ('scheduled', 'rescheduled') then
        raise exception 'Cannot modify cancelled or standalone completed appointments without an active patient-therapist link'
          using errcode = '42501';
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_appointments_update on public.appointments;
create trigger trg_guard_appointments_update
  before update on public.appointments
  for each row
  execute function public.guard_appointments_update();

drop policy if exists appointments_update_participant_or_admin on public.appointments;
create policy appointments_update_participant_or_admin
  on public.appointments
  for update
  to authenticated
  using (
    public.is_admin()
    or (
      auth.uid() = patient_id
      and (
        public.patient_has_therapist_write_access(therapist_id)
        or status in ('scheduled', 'rescheduled')
      )
    )
    or (
      auth.uid() = therapist_id
      and public.therapist_has_patient_write_access(patient_id)
    )
  )
  with check (
    public.is_admin()
    or (
      auth.uid() = patient_id
      and status in ('scheduled', 'rescheduled', 'cancelled')
      and exists (
        select 1
        from public.profiles pp
        where pp.id = patient_id
          and pp.role = 'patient'
      )
      and (
        status = 'cancelled'
        or exists (
          select 1
          from public.profiles tp_prof
          join public.therapist_profiles tp on tp.user_id = tp_prof.id
          where tp_prof.id = therapist_id
            and tp_prof.role = 'therapist'
            and tp.verification_status = 'verified'
        )
      )
    )
    or (
      auth.uid() = therapist_id
      and public.is_verified_therapist()
      and exists (
        select 1
        from public.profiles pp
        where pp.id = patient_id
          and pp.role = 'patient'
      )
      and exists (
        select 1
        from public.profiles tp_prof
        join public.therapist_profiles tp on tp.user_id = tp_prof.id
        where tp_prof.id = therapist_id
          and tp_prof.role = 'therapist'
          and tp.verification_status = 'verified'
      )
    )
  );

-- =============================================================================
-- 4. Fix 2: Restrict Direct patient_progress Writes to Administrators
-- =============================================================================
-- Preserves patient_progress_select_authorized (read helper) and automated
-- writes from SECURITY DEFINER sync_assignment_and_progress_from_session().

drop policy if exists patient_progress_insert_authorized on public.patient_progress;
drop policy if exists patient_progress_insert_admin on public.patient_progress;
create policy patient_progress_insert_admin
  on public.patient_progress
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists patient_progress_update_authorized on public.patient_progress;
drop policy if exists patient_progress_update_admin on public.patient_progress;
create policy patient_progress_update_admin
  on public.patient_progress
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists patient_progress_delete_authorized on public.patient_progress;
drop policy if exists patient_progress_delete_admin on public.patient_progress;
create policy patient_progress_delete_admin
  on public.patient_progress
  for delete
  to authenticated
  using (public.is_admin());

-- =============================================================================
-- 5. Fix 4: Exercise Session Ownership, Assignment Match & Bounds Validation
-- =============================================================================
-- Verifies ea.patient_id = patient_id and ea.exercise_id = exercise_id when
-- assignment_id is present (both RLS and BEFORE INSERT OR UPDATE trigger), and
-- enforces non-negative, sane session repetition and duration bounds.

create or replace function public.guard_exercise_sessions_assignment_match()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_assignment_patient_id uuid;
  v_assignment_exercise_id uuid;
begin
  if tg_op = 'UPDATE' and auth.uid() is not null and not public.is_admin() then
    if new.id is distinct from old.id then
      raise exception 'Exercise session id cannot be modified'
        using errcode = '42501';
    end if;

    if new.patient_id is distinct from old.patient_id then
      raise exception 'Exercise session patient_id cannot be modified'
        using errcode = '42501';
    end if;
  end if;

  if new.completed_repetitions is null or new.completed_repetitions < 0 or new.completed_repetitions > 10000 then
    raise exception 'completed_repetitions must be between 0 and 10000'
      using errcode = '22023';
  end if;

  if new.completed_duration is null or new.completed_duration < 0 or new.completed_duration > 1440 then
    raise exception 'completed_duration must be between 0 and 1440 minutes'
      using errcode = '22023';
  end if;

  if new.assignment_id is not null then
    select ea.patient_id, ea.exercise_id
    into v_assignment_patient_id, v_assignment_exercise_id
    from public.exercise_assignments ea
    where ea.id = new.assignment_id;

    if not found then
      raise exception 'Referenced exercise assignment % does not exist', new.assignment_id
        using errcode = '23503';
    end if;

    if v_assignment_patient_id is distinct from new.patient_id then
      raise exception 'Exercise session patient_id must match the referenced assignment patient_id'
        using errcode = '42501';
    end if;

    if v_assignment_exercise_id is distinct from new.exercise_id then
      raise exception 'Exercise session exercise_id must match the referenced assignment exercise_id'
        using errcode = '22023';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_exercise_sessions_assignment_match on public.exercise_sessions;
create trigger trg_guard_exercise_sessions_assignment_match
  before insert or update on public.exercise_sessions
  for each row
  execute function public.guard_exercise_sessions_assignment_match();

drop policy if exists exercise_sessions_insert_authorized on public.exercise_sessions;
create policy exercise_sessions_insert_authorized
  on public.exercise_sessions
  for insert
  to authenticated
  with check (
    (
      public.is_admin()
      and (
        assignment_id is null
        or exists (
          select 1
          from public.exercise_assignments ea
          where ea.id = assignment_id
            and ea.patient_id = exercise_sessions.patient_id
            and ea.exercise_id = exercise_sessions.exercise_id
        )
      )
    )
    or (
      patient_id = auth.uid()
      and (
        assignment_id is null
        or exists (
          select 1
          from public.exercise_assignments ea
          where ea.id = assignment_id
            and ea.patient_id = auth.uid()
            and ea.exercise_id = exercise_sessions.exercise_id
        )
      )
    )
  );

drop policy if exists exercise_sessions_update_authorized on public.exercise_sessions;
create policy exercise_sessions_update_authorized
  on public.exercise_sessions
  for update
  to authenticated
  using (
    patient_id = auth.uid()
    or public.is_admin()
  )
  with check (
    (
      public.is_admin()
      and (
        assignment_id is null
        or exists (
          select 1
          from public.exercise_assignments ea
          where ea.id = assignment_id
            and ea.patient_id = exercise_sessions.patient_id
            and ea.exercise_id = exercise_sessions.exercise_id
        )
      )
    )
    or (
      patient_id = auth.uid()
      and (
        assignment_id is null
        or exists (
          select 1
          from public.exercise_assignments ea
          where ea.id = assignment_id
            and ea.patient_id = auth.uid()
            and ea.exercise_id = exercise_sessions.exercise_id
        )
      )
    )
  );

-- =============================================================================
-- 6. Fix 5: Profile Email Mutability Guard & Auth Email Sync
-- =============================================================================

create or replace function public.guard_profiles_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role then
      raise exception 'Only administrators can modify user roles'
        using errcode = '42501';
    end if;

    if new.id is distinct from old.id then
      raise exception 'Profile id cannot be modified'
        using errcode = '42501';
    end if;

    if new.created_at is distinct from old.created_at then
      raise exception 'Profile created_at cannot be modified'
        using errcode = '42501';
    end if;

    if new.email is distinct from old.email then
      if pg_trigger_depth() >= 2
        and current_setting('rehabcare.internal_auth_email_sync', true) = 'on'
        and new.id is not distinct from old.id
        and new.role is not distinct from old.role
        and new.created_at is not distinct from old.created_at then
        return new;
      end if;

      raise exception 'Profile email cannot be modified directly; update email through authentication settings'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_profiles_update on public.profiles;
create trigger trg_guard_profiles_update
  before update on public.profiles
  for each row
  execute function public.guard_profiles_update();

create or replace function public.sync_profile_email_from_auth()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_normalized_email text := nullif(lower(trim(coalesce(new.email, ''))), '');
begin
  if new.email is distinct from old.email and v_normalized_email is not null then
    perform set_config('rehabcare.internal_auth_email_sync', 'on', true);

    update public.profiles
    set email = v_normalized_email
    where id = new.id
      and email is distinct from v_normalized_email;

    perform set_config('rehabcare.internal_auth_email_sync', 'off', true);
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_email_updated on auth.users;
create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row
  execute function public.sync_profile_email_from_auth();

-- =============================================================================
-- 7. Fix 6: Safe Non-Recursive Verified Therapist Directory RPC
-- =============================================================================
-- Exposes only safe public therapist directory fields to authenticated users;
-- omits email, phone, license_number, unverified therapists, and patient data.

create or replace function public.get_verified_therapists()
returns table (
  user_id uuid,
  full_name text,
  qualification text,
  specialization text,
  experience_years integer,
  clinic_name text,
  licensing_state text,
  verification_status text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    tp.user_id,
    p.full_name,
    tp.qualification,
    tp.specialization,
    tp.experience_years,
    tp.clinic_name,
    tp.licensing_state,
    tp.verification_status
  from public.therapist_profiles tp
  join public.profiles p on p.id = tp.user_id
  where p.role = 'therapist'
    and tp.verification_status = 'verified'
  order by p.full_name asc, tp.user_id asc;
$$;

revoke all on function public.get_verified_therapists() from public;
grant execute on function public.get_verified_therapists() to authenticated, service_role;

-- =============================================================================
-- 8. Admin Role Management RPC (Section 8 Fix 1)
-- =============================================================================
-- Safely updates a user's role, prevents administrator self-demotion, ensures
-- matching role-specific profile provisioning (always 'pending' for new
-- therapist profiles), and notifies the user.

create or replace function public.admin_set_user_role(
  target_user_id uuid,
  next_role text
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next_role text := lower(trim(coalesce(next_role, '')));
  v_updated public.profiles;
  v_title text;
  v_message text;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: administrator privileges required'
      using errcode = '42501';
  end if;

  if target_user_id is null then
    raise exception 'Target user id is required'
      using errcode = '22023';
  end if;

  if v_next_role not in ('patient', 'therapist', 'admin') then
    raise exception 'Invalid role: %', coalesce(next_role, '<null>')
      using errcode = '22023';
  end if;

  if target_user_id = auth.uid() and v_next_role <> 'admin' then
    raise exception 'Administrators cannot demote their own account'
      using errcode = '42501';
  end if;

  update public.profiles
  set role = v_next_role
  where id = target_user_id
  returning * into v_updated;

  if not found then
    raise exception 'Profile not found for user %', target_user_id
      using errcode = 'P0002';
  end if;

  if v_next_role = 'patient' then
    insert into public.patient_profiles (user_id)
    values (target_user_id)
    on conflict (user_id) do nothing;
  elsif v_next_role = 'therapist' then
    insert into public.therapist_profiles (user_id, verification_status)
    values (target_user_id, 'pending')
    on conflict (user_id) do nothing;
  end if;

  case v_next_role
    when 'admin' then
      v_title := 'Administrator Role Granted';
      v_message := 'Your RehabCare account role has been updated to administrator.';
    when 'therapist' then
      v_title := 'Therapist Role Assigned';
      v_message := 'Your RehabCare account role has been updated to therapist. Credential verification is required before clinical access unlocks.';
    else
      v_title := 'Patient Role Assigned';
      v_message := 'Your RehabCare account role has been updated to patient.';
  end case;

  insert into public.notifications (user_id, title, message)
  values (target_user_id, v_title, v_message);

  return v_updated;
end;
$$;

revoke all on function public.admin_set_user_role(uuid, text) from public;
grant execute on function public.admin_set_user_role(uuid, text) to authenticated, service_role;

-- =============================================================================
-- 9. Notifications, Therapist Profiles & Exercises Update Guards
-- =============================================================================
-- Lock immutable metadata columns for non-admins on notifications,
-- therapist_profiles, and exercises.

create or replace function public.guard_notifications_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.id is distinct from old.id
      or new.user_id is distinct from old.user_id
      or new.title is distinct from old.title
      or new.message is distinct from old.message
      or new.created_at is distinct from old.created_at then
      raise exception 'Only notification read status (is_read) can be modified'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_notifications_update on public.notifications;
create trigger trg_guard_notifications_update
  before update on public.notifications
  for each row
  execute function public.guard_notifications_update();

create or replace function public.guard_therapist_profiles_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.verification_status is distinct from old.verification_status then
      raise exception 'Only administrators can modify therapist verification status'
        using errcode = '42501';
    end if;

    if new.user_id is distinct from old.user_id then
      raise exception 'Therapist profile user_id cannot be modified'
        using errcode = '42501';
    end if;

    if new.created_at is distinct from old.created_at then
      raise exception 'Therapist profile created_at cannot be modified'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_therapist_profiles_update on public.therapist_profiles;
create trigger trg_guard_therapist_profiles_update
  before update on public.therapist_profiles
  for each row
  execute function public.guard_therapist_profiles_update();

create or replace function public.guard_exercises_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.id is distinct from old.id then
      raise exception 'Exercise id cannot be modified'
        using errcode = '42501';
    end if;

    if new.created_at is distinct from old.created_at then
      raise exception 'Exercise created_at cannot be modified'
        using errcode = '42501';
    end if;

    if new.created_by is distinct from old.created_by then
      raise exception 'Exercise created_by cannot be modified'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_exercises_update on public.exercises;
create trigger trg_guard_exercises_update
  before update on public.exercises
  for each row
  execute function public.guard_exercises_update();
