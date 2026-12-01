-- Pin the search_path of the updated_at trigger function
-- (flagged by the Supabase security advisor: function_search_path_mutable).
alter function public.set_updated_at() set search_path = '';
