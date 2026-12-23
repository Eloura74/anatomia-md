-- Anatomia MD : a executer une fois dans l'editeur SQL d'un projet Supabase NEUF et dedie (region UE).
-- Donnees conservees : l'e-mail (gere par Supabase Auth), l'offre et l'identifiant client Stripe.

create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'pro')),
  plan_until timestamptz,
  stripe_customer_id text unique,
  created_at timestamptz not null default now()
);

-- Licences d'etablissement : un code a saisir, sans compte eleve ni donnee personnelle.
create table public.access_codes (
  code_hash text primary key,
  label text not null,
  expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.access_codes enable row level security;

-- Un utilisateur peut lire son profil ; seul le serveur (cle service_role) peut le modifier.
create policy "lire son profil" on public.profiles for select to authenticated using (auth.uid() = id);
revoke insert, update, delete on public.profiles from anon, authenticated;
revoke all on public.access_codes from anon, authenticated;

create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Creer un code : select public.create_access_code('Lycee Exemple 2027', 365);
-- Le code s'affiche UNE fois ; seule son empreinte est conservee.
create function public.create_access_code(p_label text, p_days int) returns text language plpgsql security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  raw bytea := extensions.gen_random_bytes(12);
  code text := '';
begin
  for i in 0..11 loop
    code := code || substr(alphabet, (get_byte(raw, i) % 32) + 1, 1);
  end loop;
  insert into public.access_codes (code_hash, label, expires_at)
  values (encode(extensions.digest(code, 'sha256'), 'hex'), p_label, now() + make_interval(days => p_days));
  return substr(code, 1, 4) || '-' || substr(code, 5, 4) || '-' || substr(code, 9, 4);
end $$;
revoke execute on function public.create_access_code(text, int) from public, anon, authenticated;
