-- Since we're using Clerk for authentication (not Supabase Auth), 
-- we need to either disable RLS or create policies that work with application-level auth.
-- For now, we'll disable RLS on our tables since authentication is handled by Clerk + our API routes.

-- Disable RLS on all our tables
ALTER TABLE public.profiles DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.subtasks DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.focus_sessions DISABLE ROW LEVEL SECURITY;

-- Drop all existing policies since we don't need them without RLS
DROP POLICY IF EXISTS "Public profiles are viewable by everyone." ON public.profiles;
DROP POLICY IF EXISTS "Users can insert their own profile." ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile." ON public.profiles;
DROP POLICY IF EXISTS "Users can manage their own tasks." ON public.tasks;
DROP POLICY IF EXISTS "Users can manage subtasks of their own tasks." ON public.subtasks;
DROP POLICY IF EXISTS "Users can manage their own focus sessions." ON public.focus_sessions;

-- Note: Security is now handled at the application level in our API routes
-- Each API route checks Clerk authentication and filters data by user_id
