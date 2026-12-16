-- בסיס הנתונים של אתר האירועים ב-Supabase
-- מריצים את כל הקובץ פעם אחת ב-SQL Editor של הפרויקט.

create table if not exists profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null default '',
  username text unique,
  role text not null default 'organizer' check (role in ('admin','organizer'))
);

create table if not exists groups (
  id uuid primary key default gen_random_uuid(),
  name text not null unique
);

create table if not exists people (
  id uuid primary key default gen_random_uuid(),
  first_name text not null default '',
  last_name text not null default '',
  phone text default '',
  group_id uuid references groups on delete restrict,
  notes text default '',
  created_at timestamptz default now()
);

create table if not exists events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  type text default '',
  date date,
  time text default '',
  place text default '',
  notes text default '',
  created_at timestamptz default now()
);

create table if not exists event_groups (
  event_id uuid references events on delete cascade,
  group_id uuid references groups on delete cascade,
  primary key (event_id, group_id)
);

create table if not exists event_organizers (
  event_id uuid references events on delete cascade,
  user_id uuid references profiles on delete cascade,
  primary key (event_id, user_id)
);

create table if not exists attendance (
  event_id uuid references events on delete cascade,
  person_id uuid references people on delete cascade,
  arrived_at timestamptz not null default now(),
  marked_by uuid default auth.uid(),
  primary key (event_id, person_id)
);

-- פרופיל נוצר אוטומטית לכל משתמש חדש. שם המשתמש הוא החלק שלפני ה-@ במייל.
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, name, username)
  values (new.id, split_part(new.email, '@', 1), split_part(new.email, '@', 1))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- פונקציות עזר להרשאות
create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin')
$$;

create or replace function is_event_organizer(eid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from event_organizers where event_id = eid and user_id = auth.uid())
$$;

-- הפעלת כללי גישה (RLS) על כל הטבלאות
alter table profiles enable row level security;
alter table groups enable row level security;
alter table people enable row level security;
alter table events enable row level security;
alter table event_groups enable row level security;
alter table event_organizers enable row level security;
alter table attendance enable row level security;

-- מנהל: הכול
create policy admin_all on profiles for all using (is_admin()) with check (is_admin());
create policy admin_all on groups for all using (is_admin()) with check (is_admin());
create policy admin_all on people for all using (is_admin()) with check (is_admin());
create policy admin_all on events for all using (is_admin()) with check (is_admin());
create policy admin_all on event_groups for all using (is_admin()) with check (is_admin());
create policy admin_all on event_organizers for all using (is_admin()) with check (is_admin());
create policy admin_all on attendance for all using (is_admin()) with check (is_admin());

-- כל איש צוות מחובר: רואה את הפרופילים ואת שמות הקבוצות
create policy staff_read on profiles for select to authenticated using (true);
create policy staff_read on groups for select to authenticated using (true);

-- מארגן: רואה רק אירועים שהוא משויך אליהם, ורק את המוזמנים שלהם
create policy organizer_read on events for select using (is_event_organizer(id));
create policy organizer_read on event_groups for select using (is_event_organizer(event_id));
create policy organizer_read on event_organizers for select using (is_event_organizer(event_id));
create policy organizer_read on people for select using (
  exists (select 1 from event_groups eg
          join event_organizers eo on eo.event_id = eg.event_id
          where eg.group_id = people.group_id and eo.user_id = auth.uid())
);

-- מארגן: מסמן ומבטל הגעה באירועים שלו
create policy organizer_read on attendance for select using (is_event_organizer(event_id));
create policy organizer_mark on attendance for insert with check (is_event_organizer(event_id));
create policy organizer_unmark on attendance for delete using (is_event_organizer(event_id));

-- אחרי שיוצרים את המשתמש הראשון, הופכים אותו למנהל (מחליפים admin בשם המשתמש):
-- update profiles set role = 'admin', name = 'מנהל ראשי' where username = 'admin';
