-- RehabCare Phase 3: Exercise Library, Therapy Assignments, Progress Tracking, Security Guards, and Row-Level Security
-- Target: Supabase PostgreSQL (apply after 001_phase2_schema_and_rls.sql via Supabase SQL Editor or Supabase CLI)

create extension if not exists pgcrypto;

-- =============================================================================
-- 1. Phase 3 Tables
-- =============================================================================

create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  category text not null check (
    category in (
      'Hand and Finger Exercises',
      'Wrist Exercises',
      'Elbow Exercises',
      'Shoulder and Arm Exercises',
      'Fine Motor Skills',
      'Activities of Daily Living (ADL)',
      'General Rehabilitation Exercises'
    )
  ),
  difficulty text not null check (difficulty in ('beginner', 'moderate', 'advanced')),
  duration_minutes integer not null check (duration_minutes > 0),
  repetitions integer not null check (repetitions > 0),
  instructions jsonb not null default '[]'::jsonb check (jsonb_typeof(instructions) = 'array'),
  precautions text not null,
  video_url text,
  thumbnail_url text,
  created_by uuid references public.profiles(id) on delete set null,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.exercise_bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint exercise_bookmarks_user_exercise_unique unique (user_id, exercise_id)
);

create table if not exists public.patient_therapists (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.profiles(id) on delete cascade,
  therapist_id uuid not null references public.profiles(id) on delete cascade,
  assigned_at timestamptz not null default now(),
  status text not null default 'active' check (status in ('active', 'paused', 'completed')),
  constraint patient_therapists_unique_pair unique (patient_id, therapist_id),
  constraint patient_therapists_distinct_participants check (patient_id <> therapist_id)
);

create table if not exists public.exercise_assignments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.profiles(id) on delete cascade,
  therapist_id uuid not null references public.profiles(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete restrict,
  instructions text,
  target_repetitions integer not null check (target_repetitions > 0),
  target_duration integer not null check (target_duration > 0),
  scheduled_date date not null default current_date,
  status text not null default 'Assigned' check (
    status in ('Assigned', 'In Progress', 'Completed', 'Missed', 'Cancelled')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint exercise_assignments_distinct_participants check (patient_id <> therapist_id)
);

create table if not exists public.exercise_sessions (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.profiles(id) on delete cascade,
  assignment_id uuid references public.exercise_assignments(id) on delete set null,
  exercise_id uuid not null references public.exercises(id) on delete restrict,
  completed_repetitions integer not null default 0 check (completed_repetitions >= 0),
  completed_duration integer not null default 0 check (completed_duration >= 0),
  completion_status text not null check (
    completion_status in ('In Progress', 'Completed', 'Stopped Early')
  ),
  patient_notes text,
  completed_at timestamptz not null default now()
);

create table if not exists public.patient_progress (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.profiles(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete restrict,
  assignment_id uuid references public.exercise_assignments(id) on delete set null,
  progress_percentage numeric(5,2) not null check (progress_percentage >= 0 and progress_percentage <= 100),
  recorded_at timestamptz not null default now()
);

-- =============================================================================
-- 2. Indexes
-- =============================================================================

create index if not exists idx_exercises_category_published
  on public.exercises (category, is_published);

create index if not exists idx_exercises_difficulty_published
  on public.exercises (difficulty, is_published);

create index if not exists idx_exercises_created_by
  on public.exercises (created_by);

create index if not exists idx_exercise_bookmarks_user
  on public.exercise_bookmarks (user_id, created_at desc);

create index if not exists idx_exercise_bookmarks_exercise
  on public.exercise_bookmarks (exercise_id);

create index if not exists idx_patient_therapists_patient_status
  on public.patient_therapists (patient_id, status);

create index if not exists idx_patient_therapists_therapist_status
  on public.patient_therapists (therapist_id, status);

create index if not exists idx_exercise_assignments_patient_date
  on public.exercise_assignments (patient_id, scheduled_date, status);

create index if not exists idx_exercise_assignments_therapist_date
  on public.exercise_assignments (therapist_id, scheduled_date);

create index if not exists idx_exercise_assignments_exercise
  on public.exercise_assignments (exercise_id);

create index if not exists idx_exercise_sessions_patient_completed
  on public.exercise_sessions (patient_id, completed_at desc);

create index if not exists idx_exercise_sessions_assignment
  on public.exercise_sessions (assignment_id);

create index if not exists idx_exercise_sessions_exercise
  on public.exercise_sessions (exercise_id);

create index if not exists idx_patient_progress_patient_recorded
  on public.patient_progress (patient_id, recorded_at desc);

create index if not exists idx_patient_progress_assignment
  on public.patient_progress (assignment_id);

create index if not exists idx_patient_progress_exercise
  on public.patient_progress (exercise_id);

-- =============================================================================
-- 3. Updated Security Helper Functions (SECURITY DEFINER, pinned search_path)
-- =============================================================================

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
        )
      )
  );
$$;

revoke all on function public.therapist_has_patient_access(uuid) from public;
grant execute on function public.therapist_has_patient_access(uuid) to authenticated, service_role;

revoke all on function public.patient_has_therapist_access(uuid) from public;
grant execute on function public.patient_has_therapist_access(uuid) to authenticated, service_role;

-- =============================================================================
-- 4. Triggers & Business Logic Guards
-- =============================================================================

drop trigger if exists trg_exercises_updated_at on public.exercises;
create trigger trg_exercises_updated_at
  before update on public.exercises
  for each row
  execute function public.set_updated_at();

drop trigger if exists trg_exercise_assignments_updated_at on public.exercise_assignments;
create trigger trg_exercise_assignments_updated_at
  before update on public.exercise_assignments
  for each row
  execute function public.set_updated_at();

-- Prevent patients from directly modifying therapist assignment records.
-- Only the internal session-sync trigger (at nested trigger depth with transaction-local flag)
-- may advance assignment status when a patient logs an exercise session.
create or replace function public.guard_exercise_assignments_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null
    and not public.is_admin()
    and not public.therapist_has_patient_access(old.patient_id) then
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

drop trigger if exists trg_guard_exercise_assignments_update on public.exercise_assignments;
create trigger trg_guard_exercise_assignments_update
  before update on public.exercise_assignments
  for each row
  execute function public.guard_exercise_assignments_update();

-- Automatically synchronize assignment status and record patient_progress after session insert
create or replace function public.sync_assignment_and_progress_from_session()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target_repetitions integer;
  v_exercise_repetitions integer;
  v_effective_target integer;
  v_progress_percentage numeric(5,2);
begin
  if new.assignment_id is not null then
    select ea.target_repetitions
    into v_target_repetitions
    from public.exercise_assignments ea
    where ea.id = new.assignment_id;

    if found then
      perform set_config('rehabcare.internal_session_sync', 'on', true);

      update public.exercise_assignments
      set status = case
        when new.completion_status = 'Completed' then 'Completed'
        else 'In Progress'
      end
      where id = new.assignment_id
        and status in ('Assigned', 'In Progress');

      perform set_config('rehabcare.internal_session_sync', 'off', true);
    end if;
  end if;

  if v_target_repetitions is null then
    select e.repetitions
    into v_exercise_repetitions
    from public.exercises e
    where e.id = new.exercise_id;
  end if;

  v_effective_target := greatest(coalesce(v_target_repetitions, v_exercise_repetitions, 1), 1);
  v_progress_percentage := least(
    100.00,
    greatest(
      0.00,
      round((new.completed_repetitions::numeric / v_effective_target::numeric) * 100.0, 2)
    )
  );

  insert into public.patient_progress (
    patient_id,
    exercise_id,
    assignment_id,
    progress_percentage,
    recorded_at
  )
  values (
    new.patient_id,
    new.exercise_id,
    new.assignment_id,
    v_progress_percentage,
    coalesce(new.completed_at, now())
  );

  return new;
end;
$$;

drop trigger if exists trg_exercise_sessions_sync_progress on public.exercise_sessions;
create trigger trg_exercise_sessions_sync_progress
  after insert on public.exercise_sessions
  for each row
  execute function public.sync_assignment_and_progress_from_session();

-- Guard patient_profiles updates so verified therapists can update only rehabilitation_notes and rehab_focus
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
      if not public.therapist_has_patient_access(old.user_id) then
        raise exception 'Therapist does not have authorized access to this patient profile'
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

drop trigger if exists trg_guard_patient_profiles_update on public.patient_profiles;
create trigger trg_guard_patient_profiles_update
  before update on public.patient_profiles
  for each row
  execute function public.guard_patient_profiles_update();

-- =============================================================================
-- 5. Row-Level Security (RLS)
-- =============================================================================

alter table public.exercises enable row level security;
alter table public.exercise_bookmarks enable row level security;
alter table public.patient_therapists enable row level security;
alter table public.exercise_assignments enable row level security;
alter table public.exercise_sessions enable row level security;
alter table public.patient_progress enable row level security;

-- 5a. Additional policy on public.patient_profiles for authorized therapists
drop policy if exists patient_profiles_update_therapist on public.patient_profiles;
create policy patient_profiles_update_therapist
  on public.patient_profiles
  for update
  to authenticated
  using (public.therapist_has_patient_access(user_id))
  with check (public.therapist_has_patient_access(user_id));

-- 5b. public.exercises policies
drop policy if exists exercises_select_authorized on public.exercises;
create policy exercises_select_authorized
  on public.exercises
  for select
  to authenticated
  using (
    is_published = true
    or created_by = auth.uid()
    or public.is_admin()
    or exists (
      select 1
      from public.exercise_assignments ea
      where ea.exercise_id = exercises.id
        and ea.patient_id = auth.uid()
    )
  );

drop policy if exists exercises_insert_authorized on public.exercises;
create policy exercises_insert_authorized
  on public.exercises
  for insert
  to authenticated
  with check (
    public.is_admin()
    or (public.is_verified_therapist() and created_by = auth.uid())
  );

drop policy if exists exercises_update_authorized on public.exercises;
create policy exercises_update_authorized
  on public.exercises
  for update
  to authenticated
  using (
    public.is_admin()
    or (public.is_verified_therapist() and created_by = auth.uid())
  )
  with check (
    public.is_admin()
    or (public.is_verified_therapist() and created_by = auth.uid())
  );

drop policy if exists exercises_delete_authorized on public.exercises;
create policy exercises_delete_authorized
  on public.exercises
  for delete
  to authenticated
  using (
    public.is_admin()
    or (public.is_verified_therapist() and created_by = auth.uid())
  );

-- 5c. public.exercise_bookmarks policies
drop policy if exists exercise_bookmarks_select_own on public.exercise_bookmarks;
create policy exercise_bookmarks_select_own
  on public.exercise_bookmarks
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists exercise_bookmarks_insert_own on public.exercise_bookmarks;
create policy exercise_bookmarks_insert_own
  on public.exercise_bookmarks
  for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists exercise_bookmarks_update_own on public.exercise_bookmarks;
create policy exercise_bookmarks_update_own
  on public.exercise_bookmarks
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists exercise_bookmarks_delete_own on public.exercise_bookmarks;
create policy exercise_bookmarks_delete_own
  on public.exercise_bookmarks
  for delete
  to authenticated
  using (user_id = auth.uid());

-- 5d. public.patient_therapists policies
drop policy if exists patient_therapists_select_authorized on public.patient_therapists;
create policy patient_therapists_select_authorized
  on public.patient_therapists
  for select
  to authenticated
  using (
    patient_id = auth.uid()
    or (therapist_id = auth.uid() and public.is_verified_therapist())
    or public.is_admin()
  );

drop policy if exists patient_therapists_insert_admin on public.patient_therapists;
create policy patient_therapists_insert_admin
  on public.patient_therapists
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists patient_therapists_update_admin on public.patient_therapists;
create policy patient_therapists_update_admin
  on public.patient_therapists
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists patient_therapists_delete_admin on public.patient_therapists;
create policy patient_therapists_delete_admin
  on public.patient_therapists
  for delete
  to authenticated
  using (public.is_admin());

-- 5e. public.exercise_assignments policies
drop policy if exists exercise_assignments_select_authorized on public.exercise_assignments;
create policy exercise_assignments_select_authorized
  on public.exercise_assignments
  for select
  to authenticated
  using (
    patient_id = auth.uid()
    or (therapist_id = auth.uid() and public.therapist_has_patient_access(patient_id))
    or public.is_admin()
  );

drop policy if exists exercise_assignments_insert_authorized on public.exercise_assignments;
create policy exercise_assignments_insert_authorized
  on public.exercise_assignments
  for insert
  to authenticated
  with check (
    public.is_admin()
    or (therapist_id = auth.uid() and public.therapist_has_patient_access(patient_id))
  );

drop policy if exists exercise_assignments_update_authorized on public.exercise_assignments;
create policy exercise_assignments_update_authorized
  on public.exercise_assignments
  for update
  to authenticated
  using (
    public.is_admin()
    or (therapist_id = auth.uid() and public.therapist_has_patient_access(patient_id))
  )
  with check (
    public.is_admin()
    or (therapist_id = auth.uid() and public.therapist_has_patient_access(patient_id))
  );

drop policy if exists exercise_assignments_delete_authorized on public.exercise_assignments;
create policy exercise_assignments_delete_authorized
  on public.exercise_assignments
  for delete
  to authenticated
  using (
    public.is_admin()
    or (therapist_id = auth.uid() and public.therapist_has_patient_access(patient_id))
  );

-- 5f. public.exercise_sessions policies
drop policy if exists exercise_sessions_select_authorized on public.exercise_sessions;
create policy exercise_sessions_select_authorized
  on public.exercise_sessions
  for select
  to authenticated
  using (
    patient_id = auth.uid()
    or public.therapist_has_patient_access(patient_id)
    or public.is_admin()
  );

drop policy if exists exercise_sessions_insert_authorized on public.exercise_sessions;
create policy exercise_sessions_insert_authorized
  on public.exercise_sessions
  for insert
  to authenticated
  with check (
    public.is_admin()
    or (
      patient_id = auth.uid()
      and (
        assignment_id is null
        or exists (
          select 1
          from public.exercise_assignments ea
          where ea.id = assignment_id
            and ea.patient_id = auth.uid()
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
    public.is_admin()
    or (
      patient_id = auth.uid()
      and (
        assignment_id is null
        or exists (
          select 1
          from public.exercise_assignments ea
          where ea.id = assignment_id
            and ea.patient_id = auth.uid()
        )
      )
    )
  );

drop policy if exists exercise_sessions_delete_authorized on public.exercise_sessions;
create policy exercise_sessions_delete_authorized
  on public.exercise_sessions
  for delete
  to authenticated
  using (
    patient_id = auth.uid()
    or public.is_admin()
  );

-- 5g. public.patient_progress policies
drop policy if exists patient_progress_select_authorized on public.patient_progress;
create policy patient_progress_select_authorized
  on public.patient_progress
  for select
  to authenticated
  using (
    patient_id = auth.uid()
    or public.therapist_has_patient_access(patient_id)
    or public.is_admin()
  );

drop policy if exists patient_progress_insert_authorized on public.patient_progress;
create policy patient_progress_insert_authorized
  on public.patient_progress
  for insert
  to authenticated
  with check (
    patient_id = auth.uid()
    or public.therapist_has_patient_access(patient_id)
    or public.is_admin()
  );

drop policy if exists patient_progress_update_authorized on public.patient_progress;
create policy patient_progress_update_authorized
  on public.patient_progress
  for update
  to authenticated
  using (
    patient_id = auth.uid()
    or public.therapist_has_patient_access(patient_id)
    or public.is_admin()
  )
  with check (
    patient_id = auth.uid()
    or public.therapist_has_patient_access(patient_id)
    or public.is_admin()
  );

drop policy if exists patient_progress_delete_authorized on public.patient_progress;
create policy patient_progress_delete_authorized
  on public.patient_progress
  for delete
  to authenticated
  using (
    patient_id = auth.uid()
    or public.therapist_has_patient_access(patient_id)
    or public.is_admin()
  );

-- 5h. Tighten appointments insert policy so verified therapists only schedule assigned patients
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
        from public.patient_therapists pt
        where pt.patient_id = appointments.patient_id
          and pt.therapist_id = auth.uid()
          and pt.status = 'active'
      )
    )
  );

-- =============================================================================
-- 6. Starter General Educational Exercises Seed (Idempotent, 1 per Category)
-- =============================================================================

insert into public.exercises (
  title,
  description,
  category,
  difficulty,
  duration_minutes,
  repetitions,
  instructions,
  precautions,
  video_url,
  thumbnail_url,
  created_by,
  is_published
)
select
  seed.title,
  seed.description,
  seed.category,
  seed.difficulty,
  seed.duration_minutes,
  seed.repetitions,
  seed.instructions,
  seed.precautions,
  null::text as video_url,
  null::text as thumbnail_url,
  null::uuid as created_by,
  true as is_published
from (
  values
    (
      'Gentle Finger Tendon Glides (Educational Demo)',
      'General educational demonstration placeholder introducing smooth, controlled finger joint gliding from an open hand through hook, tabletop, and straight-fist positions without external resistance.',
      'Hand and Finger Exercises',
      'beginner',
      5,
      10,
      '["Sit comfortably with your forearm supported on a table and your wrist in a neutral position.", "Start with all fingers gently extended and relaxed.", "Slowly bend only the top two joints of your fingers into a hook position, hold for 2 seconds, then straighten.", "Next, bend at the large knuckles to form a flat tabletop angle, hold for 2 seconds, then return to straight.", "Move smoothly without forcing any joint range."]'::jsonb,
      'General educational demonstration only—not a substitute for individualized clinical evaluation. Stop immediately if you experience sharp pain, swelling, numbness, tingling, dizziness, or unusual discomfort, and seek guidance from a licensed occupational therapist or physician.'
    ),
    (
      'Active Wrist Flexion and Extension Stretch (Educational Demo)',
      'General educational demonstration placeholder illustrating gentle, pain-free active wrist up-and-down mobility while supporting the forearm on a flat surface.',
      'Wrist Exercises',
      'beginner',
      5,
      10,
      '["Rest your forearm on a cushioned table with your hand hanging comfortably off the edge, palm facing down.", "Keep your fingers relaxed and slowly lift the back of your hand upward within a comfortable range.", "Hold gently for 2 to 3 seconds while keeping your shoulders relaxed.", "Slowly lower your hand downward below the table edge without bouncing.", "Return to the neutral starting position between repetitions."]'::jsonb,
      'General educational demonstration only—not a substitute for individualized clinical evaluation. Do not push into joint stiffness or pain. Stop immediately if pain, tingling, dizziness, or discomfort occurs and seek professional guidance before continuing.'
    ),
    (
      'Seated Elbow Range-of-Motion Bend and Straighten (Educational Demo)',
      'General educational demonstration placeholder showing supported elbow bending and straightening movements to promote gentle joint mobility without weights.',
      'Elbow Exercises',
      'beginner',
      6,
      12,
      '["Sit upright in a supportive chair with both feet flat on the floor.", "Rest your upper arm comfortably along your side with your palm facing forward or upward.", "Slowly bend your elbow to bring your hand toward your shoulder without shrugging.", "Pause briefly at a comfortable end range, then slowly lower and straighten your arm under control.", "Keep breathing steadily throughout each repetition."]'::jsonb,
      'General educational demonstration only—not a substitute for individualized clinical evaluation. Avoid sudden jerking motions or heavy loads. Stop immediately if you feel sharp joint pain, clicking with pain, dizziness, or discomfort, and seek professional guidance.'
    ),
    (
      'Supported Pendulum Shoulder Circles (Educational Demo)',
      'General educational demonstration placeholder demonstrating low-effort, gravity-assisted shoulder relaxation circles while supporting the torso with the opposite arm.',
      'Shoulder and Arm Exercises',
      'beginner',
      6,
      10,
      '["Stand next to a sturdy table or chair and place your non-exercising hand on the surface for balance.", "Hinge slightly forward at the hips while keeping your back comfortable and neutral.", "Allow your exercising arm to hang loosely downward toward the floor without tensing the shoulder.", "Gently shift your body weight to let the arm trace small, relaxed circles clockwise and then counterclockwise.", "Return slowly to an upright standing posture when finished."]'::jsonb,
      'General educational demonstration only—not a substitute for individualized clinical evaluation. Ensure sturdy balance support before leaning forward. Stop immediately if pain, dizziness, lightheadedness, or discomfort occurs, and seek guidance from a healthcare professional.'
    ),
    (
      'Thumb-to-Finger Opposition Pinch Sequence (Educational Demo)',
      'General educational demonstration placeholder for practicing coordinated thumb-to-fingertip pad contact across each finger to support everyday pinch control.',
      'Fine Motor Skills',
      'moderate',
      8,
      12,
      '["Sit with your forearm resting comfortably on a table and your palm angled gently upward.", "Bring the tip of your thumb to meet the pad of your index finger, forming a rounded O shape.", "Open your hand gently, then touch your thumb to the middle finger pad.", "Continue sequentially to the ring finger and little finger, keeping each touch light and controlled.", "Maintain relaxed shoulders and avoid gripping too tightly."]'::jsonb,
      'General educational demonstration only—not a substitute for individualized clinical evaluation. Stop immediately if cramping, sharp thumb or wrist pain, dizziness, or unusual discomfort occurs, and seek professional guidance.'
    ),
    (
      'Two-Handed Cup Transfer and Reach Practice (Educational Demo)',
      'General educational demonstration placeholder simulating a functional daily kitchen transfer using an empty, lightweight plastic cup between two marked spots on a table.',
      'Activities of Daily Living (ADL)',
      'moderate',
      10,
      8,
      '["Sit upright at a clear, stable table with an empty, lightweight plastic cup in front of you.", "Using both hands together for steady support, grasp the cup comfortably at waist-to-chest height.", "Slowly lift the cup a few inches and move it smoothly to a spot on the opposite side of the table.", "Set the cup down gently with control, release your grasp briefly, then transfer it back.", "Keep your trunk upright without straining or rushing."]'::jsonb,
      'General educational demonstration only—not a substitute for individualized clinical evaluation. Use only an empty, unbreakable cup during practice. Stop immediately if pain, fatigue-related loss of control, dizziness, or discomfort occurs, and seek professional guidance.'
    ),
    (
      'Seated Posture Reset and Scapular Squeeze (Educational Demo)',
      'General educational demonstration placeholder focusing on gentle upright sitting alignment and mild shoulder-blade retraction to support upper-extremity positioning.',
      'General Rehabilitation Exercises',
      'beginner',
      5,
      10,
      '["Sit tall near the front or middle of a supportive chair with both feet flat on the floor.", "Rest your hands lightly on your thighs and lengthen the crown of your head upward.", "Gently draw your shoulder blades slightly back and down without arching your lower back.", "Hold the relaxed squeeze for 3 seconds while breathing normally, then release smoothly.", "Reset your posture briefly between repetitions."]'::jsonb,
      'General educational demonstration only—not a substitute for individualized clinical evaluation. Do not force your shoulders backward or hold your breath. Stop immediately if chest discomfort, neck pain, dizziness, or any discomfort occurs, and seek professional guidance.'
    )
) as seed(
  title,
  description,
  category,
  difficulty,
  duration_minutes,
  repetitions,
  instructions,
  precautions
)
where not exists (
  select 1
  from public.exercises existing
  where existing.title = seed.title
);
