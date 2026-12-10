-- RehabCare Phase 2: Database Schema, Security Triggers, RPCs, and Row-Level Security
-- Target: Supabase PostgreSQL (apply via Supabase SQL Editor or Supabase CLI)

create extension if not exists pgcrypto;

-- =============================================================================
-- 1. Tables
-- =============================================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  phone text,
  role text not null default 'patient' check (role in ('patient', 'therapist', 'admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.patient_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  date_of_birth date,
  emergency_contact text,
  rehabilitation_notes text,
  rehab_focus text,
  referring_clinic text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.therapist_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  qualification text not null default '',
  specialization text not null default '',
  experience_years integer not null default 0 check (experience_years >= 0 and experience_years <= 70),
  license_number text,
  licensing_state text,
  clinic_name text,
  verification_status text not null default 'pending' check (verification_status in ('pending', 'verified', 'needs_info', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.profiles(id) on delete cascade,
  therapist_id uuid not null references public.profiles(id) on delete cascade,
  appointment_date timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'completed', 'cancelled', 'rescheduled')),
  session_mode text not null default 'telehealth' check (session_mode in ('telehealth', 'in_person')),
  notes text,
  created_at timestamptz not null default now(),
  constraint appointments_distinct_participants check (patient_id <> therapist_id)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- =============================================================================
-- 2. Indexes
-- =============================================================================

create index if not exists idx_profiles_role
  on public.profiles (role);

create index if not exists idx_therapist_profiles_verification_status
  on public.therapist_profiles (verification_status);

create index if not exists idx_appointments_patient_date
  on public.appointments (patient_id, appointment_date);

create index if not exists idx_appointments_therapist_date
  on public.appointments (therapist_id, appointment_date);

create index if not exists idx_appointments_patient_therapist
  on public.appointments (patient_id, therapist_id);

create index if not exists idx_notifications_user_created
  on public.notifications (user_id, created_at desc);

create index if not exists idx_notifications_user_unread
  on public.notifications (user_id)
  where is_read = false;

-- =============================================================================
-- 3. Security Helper Functions (SECURITY DEFINER, pinned search_path)
-- =============================================================================

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
  );
$$;

create or replace function public.is_verified_therapist()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    join public.therapist_profiles tp on tp.user_id = p.id
    where p.id = auth.uid()
      and p.role = 'therapist'
      and tp.verification_status = 'verified'
  );
$$;

create or replace function public.therapist_has_patient_access(target_patient_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_verified_therapist()
    and exists (
      select 1
      from public.appointments a
      where a.therapist_id = auth.uid()
        and a.patient_id = target_patient_id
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
    from public.appointments a
    join public.therapist_profiles tp on tp.user_id = a.therapist_id
    where a.patient_id = auth.uid()
      and a.therapist_id = target_therapist_id
      and tp.verification_status = 'verified'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated, service_role;

revoke all on function public.is_verified_therapist() from public;
grant execute on function public.is_verified_therapist() to authenticated, service_role;

revoke all on function public.therapist_has_patient_access(uuid) from public;
grant execute on function public.therapist_has_patient_access(uuid) to authenticated, service_role;

revoke all on function public.patient_has_therapist_access(uuid) from public;
grant execute on function public.patient_has_therapist_access(uuid) to authenticated, service_role;

-- =============================================================================
-- 4. Triggers: Timestamp Maintenance, Signup Provisioning, Update Guards
-- =============================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_patient_profiles_updated_at on public.patient_profiles;
create trigger trg_patient_profiles_updated_at
  before update on public.patient_profiles
  for each row
  execute function public.set_updated_at();

drop trigger if exists trg_therapist_profiles_updated_at on public.therapist_profiles;
create trigger trg_therapist_profiles_updated_at
  before update on public.therapist_profiles
  for each row
  execute function public.set_updated_at();

-- Provision profile, role-specific record, and initial notification on auth.users signup.
-- Security rule: only 'patient' and 'therapist' are permitted from signup metadata;
-- any other value (including 'admin') is strictly coerced to 'patient'.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_requested_role text := lower(trim(coalesce(v_meta->>'role', 'patient')));
  v_role text;
  v_full_name text;
  v_email text;
  v_phone text;
  v_dob date;
  v_emergency_contact text;
  v_rehab_notes text;
  v_rehab_focus text;
  v_referring_clinic text;
  v_qualification text;
  v_specialization text;
  v_raw_exp text;
  v_experience_years integer := 0;
  v_license_number text;
  v_licensing_state text;
  v_clinic_name text;
begin
  v_role := case
    when v_requested_role in ('patient', 'therapist') then v_requested_role
    else 'patient'
  end;

  v_email := lower(trim(coalesce(new.email, '')));
  v_full_name := coalesce(
    nullif(trim(v_meta->>'full_name'), ''),
    nullif(split_part(v_email, '@', 1), ''),
    'RehabCare User'
  );
  v_phone := nullif(trim(v_meta->>'phone'), '');

  insert into public.profiles (id, full_name, email, phone, role)
  values (new.id, v_full_name, v_email, v_phone, v_role);

  if v_role = 'patient' then
    begin
      v_dob := nullif(trim(v_meta->>'date_of_birth'), '')::date;
    exception
      when others then
        v_dob := null;
    end;

    v_emergency_contact := nullif(
      trim(
        coalesce(
          nullif(trim(v_meta->>'emergency_contact'), ''),
          concat_ws(
            ' ',
            nullif(trim(v_meta->>'emergency_contact_name'), ''),
            case
              when nullif(trim(v_meta->>'emergency_contact_phone'), '') is not null
                then '(' || trim(v_meta->>'emergency_contact_phone') || ')'
              else null
            end
          )
        )
      ),
      ''
    );

    v_rehab_notes := nullif(trim(v_meta->>'rehabilitation_notes'), '');
    v_rehab_focus := nullif(trim(v_meta->>'rehab_focus'), '');
    v_referring_clinic := nullif(trim(v_meta->>'referring_clinic'), '');

    insert into public.patient_profiles (
      user_id,
      date_of_birth,
      emergency_contact,
      rehabilitation_notes,
      rehab_focus,
      referring_clinic
    )
    values (
      new.id,
      v_dob,
      v_emergency_contact,
      v_rehab_notes,
      v_rehab_focus,
      v_referring_clinic
    );

    insert into public.notifications (user_id, title, message)
    values (
      new.id,
      'Welcome to RehabCare',
      'Your patient profile is ready. Review your rehabilitation focus, care notes, and upcoming appointments in your Patient Portal.'
    );
  else
    v_qualification := coalesce(nullif(trim(v_meta->>'qualification'), ''), '');
    v_specialization := coalesce(
      nullif(trim(v_meta->>'specialization'), ''),
      nullif(trim(v_meta->>'specialty'), ''),
      ''
    );
    v_raw_exp := coalesce(
      nullif(trim(v_meta->>'experience_years'), ''),
      nullif(trim(v_meta->>'years_experience'), ''),
      '0'
    );
    if v_raw_exp ~ '^[0-9]+$' then
      v_experience_years := least(70, greatest(0, v_raw_exp::integer));
    else
      v_experience_years := 0;
    end if;

    v_license_number := nullif(trim(v_meta->>'license_number'), '');
    v_licensing_state := nullif(trim(v_meta->>'licensing_state'), '');
    v_clinic_name := nullif(trim(v_meta->>'clinic_name'), '');

    -- Always force 'pending' regardless of client-supplied metadata
    insert into public.therapist_profiles (
      user_id,
      qualification,
      specialization,
      experience_years,
      license_number,
      licensing_state,
      clinic_name,
      verification_status
    )
    values (
      new.id,
      v_qualification,
      v_specialization,
      v_experience_years,
      v_license_number,
      v_licensing_state,
      v_clinic_name,
      'pending'
    );

    insert into public.notifications (user_id, title, message)
    values (
      new.id,
      'License Verification Pending',
      'Your therapist registration was submitted and is awaiting administrator credential review before patient caseload access unlocks.'
    );
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- BEFORE UPDATE guards prevent privilege escalation via client profile updates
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
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_profiles_update on public.profiles;
create trigger trg_guard_profiles_update
  before update on public.profiles
  for each row
  execute function public.guard_profiles_update();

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
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_therapist_profiles_update on public.therapist_profiles;
create trigger trg_guard_therapist_profiles_update
  before update on public.therapist_profiles
  for each row
  execute function public.guard_therapist_profiles_update();

-- =============================================================================
-- 5. Admin Verification RPC
-- =============================================================================

create or replace function public.admin_set_therapist_verification(
  target_user_id uuid,
  next_status text
)
returns public.therapist_profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated public.therapist_profiles;
  v_title text;
  v_message text;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: administrator privileges required'
      using errcode = '42501';
  end if;

  if next_status is null or next_status not in ('pending', 'verified', 'needs_info', 'rejected') then
    raise exception 'Invalid verification status: %', coalesce(next_status, '<null>')
      using errcode = '22023';
  end if;

  update public.therapist_profiles
  set verification_status = next_status,
      updated_at = now()
  where user_id = target_user_id
  returning * into v_updated;

  if not found then
    raise exception 'Therapist profile not found for user %', target_user_id
      using errcode = 'P0002';
  end if;

  case next_status
    when 'verified' then
      v_title := 'License Verification Approved';
      v_message := 'Your occupational therapy credentials have been verified. Clinical caseload and appointment tools are now active.';
    when 'needs_info' then
      v_title := 'Additional Credential Details Requested';
      v_message := 'An administrator requested updated license or practice details before completing your therapist verification.';
    when 'rejected' then
      v_title := 'Verification Application Not Approved';
      v_message := 'Your therapist verification could not be approved. Please review your credential details or contact platform administration.';
    else
      v_title := 'Verification Status Reset to Pending';
      v_message := 'Your therapist credential review status has been returned to pending review.';
  end case;

  insert into public.notifications (user_id, title, message)
  values (target_user_id, v_title, v_message);

  return v_updated;
end;
$$;

revoke all on function public.admin_set_therapist_verification(uuid, text) from public;
grant execute on function public.admin_set_therapist_verification(uuid, text) to authenticated, service_role;

-- =============================================================================
-- 6. Row-Level Security (RLS)
-- =============================================================================

alter table public.profiles enable row level security;
alter table public.patient_profiles enable row level security;
alter table public.therapist_profiles enable row level security;
alter table public.appointments enable row level security;
alter table public.notifications enable row level security;

-- 6a. public.profiles policies
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists profiles_select_therapist_patients on public.profiles;
create policy profiles_select_therapist_patients
  on public.profiles
  for select
  to authenticated
  using (public.therapist_has_patient_access(id));

drop policy if exists profiles_select_patient_therapist on public.profiles;
create policy profiles_select_patient_therapist
  on public.profiles
  for select
  to authenticated
  using (public.patient_has_therapist_access(id));

drop policy if exists profiles_select_admin on public.profiles;
create policy profiles_select_admin
  on public.profiles
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists profiles_update_admin on public.profiles;
create policy profiles_update_admin
  on public.profiles
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 6b. public.patient_profiles policies
drop policy if exists patient_profiles_select_own on public.patient_profiles;
create policy patient_profiles_select_own
  on public.patient_profiles
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists patient_profiles_select_therapist on public.patient_profiles;
create policy patient_profiles_select_therapist
  on public.patient_profiles
  for select
  to authenticated
  using (public.therapist_has_patient_access(user_id));

drop policy if exists patient_profiles_select_admin on public.patient_profiles;
create policy patient_profiles_select_admin
  on public.patient_profiles
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists patient_profiles_insert_own on public.patient_profiles;
create policy patient_profiles_insert_own
  on public.patient_profiles
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role = 'patient'
    )
  );

drop policy if exists patient_profiles_update_own on public.patient_profiles;
create policy patient_profiles_update_own
  on public.patient_profiles
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists patient_profiles_update_admin on public.patient_profiles;
create policy patient_profiles_update_admin
  on public.patient_profiles
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 6c. public.therapist_profiles policies
drop policy if exists therapist_profiles_select_own on public.therapist_profiles;
create policy therapist_profiles_select_own
  on public.therapist_profiles
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists therapist_profiles_select_verified on public.therapist_profiles;
create policy therapist_profiles_select_verified
  on public.therapist_profiles
  for select
  to authenticated
  using (verification_status = 'verified');

drop policy if exists therapist_profiles_select_admin on public.therapist_profiles;
create policy therapist_profiles_select_admin
  on public.therapist_profiles
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists therapist_profiles_update_own on public.therapist_profiles;
create policy therapist_profiles_update_own
  on public.therapist_profiles
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists therapist_profiles_update_admin on public.therapist_profiles;
create policy therapist_profiles_update_admin
  on public.therapist_profiles
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 6d. public.appointments policies
drop policy if exists appointments_select_participant_or_admin on public.appointments;
create policy appointments_select_participant_or_admin
  on public.appointments
  for select
  to authenticated
  using (
    auth.uid() = patient_id
    or auth.uid() = therapist_id
    or public.is_admin()
  );

drop policy if exists appointments_insert_authorized on public.appointments;
create policy appointments_insert_authorized
  on public.appointments
  for insert
  to authenticated
  with check (
    public.is_admin()
    or (
      auth.uid() = patient_id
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
    )
  );

drop policy if exists appointments_update_participant_or_admin on public.appointments;
create policy appointments_update_participant_or_admin
  on public.appointments
  for update
  to authenticated
  using (
    auth.uid() = patient_id
    or (auth.uid() = therapist_id and public.is_verified_therapist())
    or public.is_admin()
  )
  with check (
    public.is_admin()
    or (
      (
        auth.uid() = patient_id
        or (auth.uid() = therapist_id and public.is_verified_therapist())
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

drop policy if exists appointments_delete_admin on public.appointments;
create policy appointments_delete_admin
  on public.appointments
  for delete
  to authenticated
  using (public.is_admin());

-- 6e. public.notifications policies
drop policy if exists notifications_select_own_or_admin on public.notifications;
create policy notifications_select_own_or_admin
  on public.notifications
  for select
  to authenticated
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists notifications_insert_admin on public.notifications;
create policy notifications_insert_admin
  on public.notifications
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists notifications_update_own_or_admin on public.notifications;
create policy notifications_update_own_or_admin
  on public.notifications
  for update
  to authenticated
  using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id or public.is_admin());

drop policy if exists notifications_delete_own_or_admin on public.notifications;
create policy notifications_delete_own_or_admin
  on public.notifications
  for delete
  to authenticated
  using (auth.uid() = user_id or public.is_admin());
