-- Step 1: Drop all policies that depend on user_id columns
DROP POLICY IF EXISTS "Users can manage their own tasks." ON public.tasks;
DROP POLICY IF EXISTS "Users can manage subtasks of their own tasks." ON public.subtasks;
DROP POLICY IF EXISTS "Users can manage their own focus sessions." ON public.focus_sessions;

-- Step 2: Drop foreign key constraints
ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS tasks_user_id_fkey;
ALTER TABLE public.focus_sessions DROP CONSTRAINT IF EXISTS focus_sessions_user_id_fkey;

-- Step 3: Drop and recreate profiles table
DROP TABLE IF EXISTS public.profiles CASCADE;

CREATE TABLE public.profiles (
  id text PRIMARY KEY,  -- Changed from uuid to text
  full_name text,
  avatar_url text,
  created_at timestamptz DEFAULT now() NOT NULL
);

-- Step 4: Enable RLS on profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Step 5: Create profiles policies
CREATE POLICY "Public profiles are viewable by everyone." ON public.profiles FOR SELECT USING (true);
CREATE POLICY "Users can insert their own profile." ON public.profiles FOR INSERT WITH CHECK (auth.uid()::text = id);
CREATE POLICY "Users can update own profile." ON public.profiles FOR UPDATE USING (auth.uid()::text = id);

-- Step 6: Alter column types to text
ALTER TABLE public.tasks ALTER COLUMN user_id TYPE text;
ALTER TABLE public.focus_sessions ALTER COLUMN user_id TYPE text;

-- Step 7: Recreate foreign key constraints
ALTER TABLE public.tasks ADD CONSTRAINT tasks_user_id_fkey 
  FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.focus_sessions ADD CONSTRAINT focus_sessions_user_id_fkey 
  FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- Step 8: Recreate policies with text-based auth checks
CREATE POLICY "Users can manage their own tasks." ON public.tasks FOR ALL
  USING (auth.uid()::text = user_id)
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can manage subtasks of their own tasks." ON public.subtasks FOR ALL
  USING (auth.uid()::text = (SELECT user_id FROM public.tasks WHERE id = subtasks.task_id));

CREATE POLICY "Users can manage their own focus sessions." ON public.focus_sessions FOR ALL
  USING (auth.uid()::text = user_id)
  WITH CHECK (auth.uid()::text = user_id);

-- Step 9: Update the trigger function
DROP FUNCTION IF EXISTS public.handle_new_user() CASCADE;

CREATE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, avatar_url)
  VALUES (new.id::text, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'avatar_url');
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Step 10: Recreate the trigger
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();
