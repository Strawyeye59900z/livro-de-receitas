-- =====================================================================
-- Livro de receitas — schema do Supabase
-- Rode este arquivo inteiro no SQL Editor do Supabase (pode rodar de novo
-- sem problemas: ele é idempotente).
-- Depois rode o bloco "CONFIGURAÇÃO" no final com a URL do seu app.
-- =====================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- ---------------------------------------------------------------------
-- Receitas
-- ingredients: [{ id, name, amount (number|null), unit ('g'|'ml'|'un'|'a_gosto'), original? }]
-- steps:       [{ id, text, duration (segundos|null) }]
-- As quantidades são sempre guardadas em unidade métrica para `servings` porções.
-- ---------------------------------------------------------------------
create table if not exists public.recipes (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 200),
  description   text,
  servings      int  not null default 4 check (servings between 1 and 100),
  ingredients   jsonb not null default '[]'::jsonb,
  steps         jsonb not null default '[]'::jsonb,
  photo_path    text,
  share_token   text unique,
  imported_from uuid,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists recipes_owner_idx on public.recipes (owner_id, updated_at desc);

alter table public.recipes enable row level security;

drop policy if exists "recipes: dono lê"     on public.recipes;
drop policy if exists "recipes: dono cria"   on public.recipes;
drop policy if exists "recipes: dono edita"  on public.recipes;
drop policy if exists "recipes: dono apaga"  on public.recipes;

create policy "recipes: dono lê"    on public.recipes for select to authenticated using (owner_id = (select auth.uid()));
create policy "recipes: dono cria"  on public.recipes for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "recipes: dono edita" on public.recipes for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "recipes: dono apaga" on public.recipes for delete to authenticated using (owner_id = (select auth.uid()));

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists recipes_touch on public.recipes;
create trigger recipes_touch before update on public.recipes
  for each row execute function public.touch_updated_at();

-- Receita compartilhada: qualquer pessoa com o token (link) pode ver.
create or replace function public.get_shared_recipe(p_token text)
returns table (
  id uuid, title text, description text, servings int,
  ingredients jsonb, steps jsonb, photo_path text
)
language sql stable security definer set search_path = '' as $$
  select r.id, r.title, r.description, r.servings, r.ingredients, r.steps, r.photo_path
  from public.recipes r
  where r.share_token is not null and r.share_token = p_token
  limit 1;
$$;

revoke all on function public.get_shared_recipe(text) from public;
grant execute on function public.get_shared_recipe(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Notificações push (Web Push)
-- ---------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "push: dono lê"    on public.push_subscriptions;
drop policy if exists "push: dono apaga" on public.push_subscriptions;
create policy "push: dono lê"    on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy "push: dono apaga" on public.push_subscriptions for delete to authenticated using (user_id = (select auth.uid()));

-- Salva (ou move para o usuário atual) a inscrição deste aparelho.
create or replace function public.save_push_subscription(
  p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, p_user_agent)
  on conflict (endpoint) do update
    set user_id = excluded.user_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        user_agent = excluded.user_agent;
end $$;

revoke all on function public.save_push_subscription(text, text, text, text) from public;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;

-- Avisos agendados pelos timers do modo cozinhando.
create table if not exists public.scheduled_notifications (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  timer_key  text not null,
  title      text not null,
  body       text not null,
  url        text not null default '/cozinhar',
  send_at    timestamptz not null,
  sent_at    timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists scheduled_notifications_due_idx
  on public.scheduled_notifications (send_at) where sent_at is null;
create index if not exists scheduled_notifications_key_idx
  on public.scheduled_notifications (user_id, timer_key);

alter table public.scheduled_notifications enable row level security;

drop policy if exists "notif: dono lê"    on public.scheduled_notifications;
drop policy if exists "notif: dono cria"  on public.scheduled_notifications;
drop policy if exists "notif: dono apaga" on public.scheduled_notifications;
create policy "notif: dono lê"    on public.scheduled_notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "notif: dono cria"  on public.scheduled_notifications for insert to authenticated with check (user_id = (select auth.uid()));
create policy "notif: dono apaga" on public.scheduled_notifications for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- Permissões das tabelas (projetos novos do Supabase não concedem sozinhos).
-- O RLS acima continua decidindo QUAIS linhas cada usuário vê.
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on public.recipes                 to authenticated;
grant select, delete                 on public.push_subscriptions      to authenticated;
grant select, insert, delete         on public.scheduled_notifications to authenticated;

grant all on public.recipes, public.push_subscriptions, public.scheduled_notifications to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Fotos (Storage): bucket público, cada usuário escreve só na própria pasta.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recipe-photos', 'recipe-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "fotos: logado lê"         on storage.objects;
drop policy if exists "fotos: dono envia"        on storage.objects;
drop policy if exists "fotos: dono atualiza"     on storage.objects;
drop policy if exists "fotos: dono apaga"        on storage.objects;

create policy "fotos: logado lê" on storage.objects for select to authenticated
  using (bucket_id = 'recipe-photos');
create policy "fotos: dono envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'recipe-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "fotos: dono atualiza" on storage.objects for update to authenticated
  using (bucket_id = 'recipe-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "fotos: dono apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'recipe-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------
-- Disparo dos pushes: a cada 10 s o pg_cron verifica se há aviso vencido
-- e, só se houver, chama /api/push/dispatch no Vercel.
-- ---------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.app_config (
  key   text primary key,
  value text not null
);

-- RLS ligado e sem políticas: nenhum cliente (anon/authenticated) lê ou escreve.
-- A função de disparo abaixo roda como dona da tabela e continua lendo normalmente.
alter table private.app_config enable row level security;
revoke all on private.app_config from public, anon, authenticated;

create or replace function private.dispatch_due_push() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url    text;
  v_secret text;
begin
  if not exists (
    select 1 from public.scheduled_notifications
    where sent_at is null and send_at <= now() + interval '3 seconds'
  ) then
    return;
  end if;

  select value into v_url    from private.app_config where key = 'dispatch_url';
  select value into v_secret from private.app_config where key = 'cron_secret';
  if v_url is null or v_secret is null then
    return;
  end if;

  perform net.http_post(
    url := v_url,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
    timeout_milliseconds := 10000
  );
end $$;

select cron.schedule('livro-dispatch-push', '10 seconds', 'select private.dispatch_due_push()');

-- Limpeza diária (histórico do cron e avisos antigos).
select cron.schedule(
  'livro-limpeza',
  '17 4 * * *',
  $$
    delete from cron.job_run_details where end_time < now() - interval '2 days';
    delete from public.scheduled_notifications
      where (sent_at is not null and sent_at < now() - interval '2 days')
         or (sent_at is null and send_at < now() - interval '1 day');
  $$
);

-- =====================================================================
-- CONFIGURAÇÃO — rode depois do primeiro deploy, trocando os valores:
--   * dispatch_url: https://SEU-APP.vercel.app/api/push/dispatch
--   * cron_secret : o mesmo valor de CRON_SECRET nas variáveis do Vercel
-- =====================================================================
-- insert into private.app_config (key, value) values
--   ('dispatch_url', 'https://SEU-APP.vercel.app/api/push/dispatch'),
--   ('cron_secret',  'COLE-AQUI-O-CRON_SECRET')
-- on conflict (key) do update set value = excluded.value;
