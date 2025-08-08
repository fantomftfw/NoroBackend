-- Profiles Table: Stores app-specific user data, linked to Clerk auth.
create table public.profiles (
  id uuid references auth.users not null primary key,
  full_name text,
  avatar_url text
);
-- Set up Row Level Security (RLS)
alter table public.profiles enable row level security;
create policy "Public profiles are viewable by everyone." on public.profiles for select using (true);
create policy "Users can insert their own profile." on public.profiles for insert with check (auth.uid() = id);
create policy "Users can update own profile." on public.profiles for update using (auth.uid() = id);

-- Tasks Table: The main table for storing user tasks.
create table public.tasks (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles on delete cascade not null,
  title text not null,
  due_date timestamptz,
  estimated_time interval,
  is_completed boolean default false not null,
  notes text,
  tag text,
  display_order integer,
  created_at timestamptz default now() not null
);
alter table public.tasks enable row level security;
create policy "Users can manage their own tasks." on public.tasks for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Subtasks Table: Stores sub-steps for a given task.
create table public.subtasks (
  id uuid default gen_random_uuid() primary key,
  task_id uuid references public.tasks on delete cascade not null,
  title text not null,
  is_completed boolean default false not null,
  created_at timestamptz default now() not null
);
alter table public.subtasks enable row level security;
create policy "Users can manage subtasks of their own tasks." on public.subtasks for all
  using (auth.uid() = (select user_id from public.tasks where id = subtasks.task_id));

-- Focus Sessions Table: Logs historical data for user stats.
create table public.focus_sessions (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles on delete cascade not null,
  session_type text not null,
  duration_minutes integer not null,
  start_time timestamptz not null,
  end_time timestamptz not null,
  created_at timestamptz default now() not null
);
alter table public.focus_sessions enable row level security;
create policy "Users can manage their own focus sessions." on public.focus_sessions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Function to automatically create a profile when a new user signs up in Clerk
create function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (new.id, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'avatar_url');
  return new;
end;
$$ language plpgsql security definer;

-- Trigger to call the function after a new user is created
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user(); 