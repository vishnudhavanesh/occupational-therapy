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
