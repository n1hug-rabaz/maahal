
-- Create users table
create table if not exists public.users (
  id uuid references auth.users not null primary key,
  email text unique not null,
  full_name text,
  role text check (role in ('admin', 'user')) default 'user',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Create profile table  
create table if not exists public.profiles (
  id uuid references auth.users not null primary key,
  username text unique not null,
  first_name text,
  last_name text,
  phone text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Enable RLS
alter table public.users enable row level security;
alter table public.profiles enable row level security;

-- Policies for users
create policy "Users can view own profile"
  on public.users for select
  using (auth.uid() = id);

create policy "Users can update own profile"
  on public.users for update
  using (auth.uid() = id);

-- Policies for profiles
create policy "Profiles can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Profiles can update own profile"
  on public.profiles for update
  using (auth.uid() = id);

-- Create function to handle new user
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, username, first_name, last_name)
  values (
    new.id,
    new.email,
    null,
    null
  );
  return new;
end;
$$ language plpgsql security definer;

-- Create trigger for new user
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
