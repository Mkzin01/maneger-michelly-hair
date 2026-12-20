-- Michelly Hair Manager — instalação completa da base de dados.
-- Gerado a partir de supabase/migrations/. Colar no SQL Editor do Supabase e clicar em Run (uma só vez).

-- =============================================================================
-- Michelly Hair Manager — esquema principal
-- Postgres 15+ (Supabase). Todas as tabelas pertencem a um utilizador (owner_id)
-- e estão protegidas por Row Level Security.
-- =============================================================================

create extension if not exists btree_gist with schema extensions;

-- -----------------------------------------------------------------------------
-- Funções utilitárias
-- -----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- "Hoje" no fuso horário de Portugal continental.
create or replace function public.lisbon_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Europe/Lisbon')::date;
$$;

-- -----------------------------------------------------------------------------
-- profiles — preferências da conta (1 linha por utilizador)
-- -----------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Michelly'
    check (char_length(btrim(display_name)) between 1 and 80),
  salon_name text not null default 'Michelly Hair'
    check (char_length(btrim(salon_name)) between 1 and 80),
  phone text check (phone is null or phone ~ '^\+[1-9][0-9]{6,14}$'),
  -- Janela (em dias) para considerar uma manutenção "a aproximar-se".
  approaching_window_days integer not null default 7
    check (approaching_window_days between 1 and 60),
  -- Modelos de mensagem personalizados (chave = categoria/estado).
  message_templates jsonb not null default '{}'::jsonb
    check (jsonb_typeof(message_templates) = 'object'),
  -- Política de retenção: anos sem atividade antes de sugerir anonimização.
  retention_years integer not null default 5 check (retention_years between 1 and 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- clients
-- -----------------------------------------------------------------------------

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  -- Formato internacional normalizado: +351912345678
  phone text check (phone is null or phone ~ '^\+[1-9][0-9]{6,14}$'),
  instagram text check (instagram is null or instagram ~ '^[A-Za-z0-9._]{1,30}$'),
  birth_date date check (birth_date is null or birth_date between date '1900-01-01' and current_date),
  registered_on date not null default public.lisbon_today(),
  notes text check (notes is null or char_length(notes) <= 4000),
  technical_notes text check (technical_notes is null or char_length(technical_notes) <= 4000),
  photo_consent boolean not null default false,
  marketing_consent boolean not null default false,
  archived_at timestamptz,
  anonymized_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);

create index clients_owner_name_idx on public.clients (owner_id, lower(full_name));
create index clients_owner_active_idx on public.clients (owner_id) where archived_at is null;
create index clients_owner_phone_idx on public.clients (owner_id, phone);

create trigger clients_updated_at before update on public.clients
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- consent_records — histórico imutável de consentimentos (RGPD)
-- -----------------------------------------------------------------------------

create table public.consent_records (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id uuid not null,
  consent_type text not null check (consent_type in ('photos', 'marketing')),
  granted boolean not null,
  source text not null default 'ficha_cliente' check (char_length(source) <= 60),
  notes text check (notes is null or char_length(notes) <= 1000),
  recorded_at timestamptz not null default now(),
  foreign key (client_id, owner_id) references public.clients (id, owner_id) on delete cascade
);

create index consent_records_client_idx on public.consent_records (client_id, recorded_at desc);

-- Regista automaticamente cada alteração de consentimento na ficha da cliente.
create or replace function public.log_client_consents()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.photo_consent is distinct from old.photo_consent then
    insert into public.consent_records (owner_id, client_id, consent_type, granted, source)
    values (new.owner_id, new.id, 'photos', new.photo_consent,
            case when tg_op = 'INSERT' then 'registo' else 'atualizacao' end);
  end if;
  if tg_op = 'INSERT' or new.marketing_consent is distinct from old.marketing_consent then
    insert into public.consent_records (owner_id, client_id, consent_type, granted, source)
    values (new.owner_id, new.id, 'marketing', new.marketing_consent,
            case when tg_op = 'INSERT' then 'registo' else 'atualizacao' end);
  end if;
  return new;
end;
$$;

create trigger clients_log_consents after insert or update of photo_consent, marketing_consent
  on public.clients for each row execute function public.log_client_consents();

-- -----------------------------------------------------------------------------
-- services e regras de manutenção
-- -----------------------------------------------------------------------------

create table public.services (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  category text not null default 'outro' check (category in (
    'retoque_raiz', 'coloracao', 'madeixas', 'balayage', 'alisamento',
    'hidratacao', 'tratamento', 'corte', 'penteado', 'outro')),
  default_price numeric(10, 2) not null default 0 check (default_price >= 0),
  default_duration_minutes integer not null default 60
    check (default_duration_minutes between 5 and 720),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, name),
  unique (id, owner_id)
);

create trigger services_updated_at before update on public.services
  for each row execute function public.set_updated_at();

create table public.service_maintenance_rules (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  service_id uuid not null unique,
  enabled boolean not null default true,
  min_days integer not null check (min_days between 1 and 730),
  recommended_days integer not null check (recommended_days between 1 and 730),
  max_days integer not null check (max_days between 1 and 730),
  -- Quando verdadeiro, o intervalo é apenas indicativo ("conforme avaliação").
  requires_evaluation boolean not null default false,
  notes text check (notes is null or char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (min_days <= recommended_days and recommended_days <= max_days),
  foreign key (service_id, owner_id) references public.services (id, owner_id) on delete cascade
);

create trigger service_maintenance_rules_updated_at before update on public.service_maintenance_rules
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- products (stock)
-- -----------------------------------------------------------------------------

create table public.products (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  brand text check (brand is null or char_length(brand) <= 80),
  category text check (category is null or char_length(category) <= 60),
  unit text not null check (unit in ('ml', 'g', 'un')),
  package_size numeric(10, 2) not null check (package_size > 0),
  purchase_price numeric(10, 2) not null default 0 check (purchase_price >= 0),
  -- Custo por ml / g / unidade, calculado automaticamente.
  unit_cost numeric(14, 6) generated always as (round(purchase_price / package_size, 6)) stored,
  -- Pode ficar negativo se o inventário estiver desatualizado (a interface alerta).
  quantity_available numeric(12, 2) not null default 0,
  min_stock numeric(12, 2) not null default 0 check (min_stock >= 0),
  active boolean not null default true,
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);

create index products_owner_idx on public.products (owner_id, lower(name));

create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- appointments (agenda)
-- -----------------------------------------------------------------------------

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id uuid not null,
  service_id uuid,
  service_name text not null check (char_length(btrim(service_name)) between 1 and 120),
  starts_at timestamptz not null,
  duration_minutes integer not null default 60 check (duration_minutes between 5 and 720),
  ends_at timestamptz not null,
  expected_price numeric(10, 2) check (expected_price is null or expected_price >= 0),
  status text not null default 'scheduled'
    check (status in ('scheduled', 'confirmed', 'completed', 'cancelled', 'no_show')),
  notes text check (notes is null or char_length(notes) <= 2000),
  confirmed_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (client_id, owner_id) references public.clients (id, owner_id) on delete cascade,
  foreign key (service_id, owner_id) references public.services (id, owner_id) on delete set null (service_id),
  -- Impede marcações sobrepostas enquanto estiverem ativas.
  constraint appointments_no_overlap exclude using gist (
    owner_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status in ('scheduled', 'confirmed'))
);

create index appointments_owner_start_idx on public.appointments (owner_id, starts_at);
create index appointments_client_idx on public.appointments (client_id, starts_at desc);

create or replace function public.appointments_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.ends_at := new.starts_at + make_interval(mins => new.duration_minutes);
  if new.status = 'confirmed' and new.confirmed_at is null then
    new.confirmed_at := now();
  end if;
  if new.status = 'cancelled' and new.cancelled_at is null then
    new.cancelled_at := now();
  end if;
  if new.status <> 'cancelled' then
    new.cancelled_at := null;
  end if;
  return new;
end;
$$;

create trigger appointments_before_write before insert or update on public.appointments
  for each row execute function public.appointments_before_write();

create trigger appointments_updated_at before update on public.appointments
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- treatments (atendimentos) — preservam dados históricos (snapshots)
-- -----------------------------------------------------------------------------

create table public.treatments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id uuid not null,
  appointment_id uuid unique,
  service_id uuid,
  -- Snapshot do serviço no momento do atendimento.
  service_name text not null check (char_length(btrim(service_name)) between 1 and 120),
  service_category text not null default 'outro',
  performed_on date not null default public.lisbon_today(),
  status text not null default 'completed' check (status in ('completed', 'cancelled', 'no_show')),
  description text check (description is null or char_length(description) <= 4000),
  price numeric(10, 2) not null default 0 check (price >= 0),
  discount numeric(10, 2) not null default 0 check (discount >= 0),
  final_price numeric(10, 2) generated always as (price - discount) stored,
  -- Custo estimado dos produtos (mantido automaticamente a partir de treatment_products).
  products_cost numeric(10, 2) not null default 0,
  color_formula text check (color_formula is null or char_length(color_formula) <= 4000),
  technical_notes text check (technical_notes is null or char_length(technical_notes) <= 4000),
  -- Previsão individual definida no próprio atendimento (opcional).
  next_maintenance_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id),
  check (discount <= price),
  check (next_maintenance_on is null or next_maintenance_on > performed_on),
  foreign key (client_id, owner_id) references public.clients (id, owner_id) on delete cascade,
  foreign key (appointment_id, owner_id) references public.appointments (id, owner_id)
    on delete set null (appointment_id),
  foreign key (service_id, owner_id) references public.services (id, owner_id)
    on delete set null (service_id)
);

create index treatments_client_idx on public.treatments (client_id, performed_on desc);
create index treatments_owner_date_idx on public.treatments (owner_id, performed_on desc);
create index treatments_client_service_idx on public.treatments (client_id, service_id, performed_on desc)
  where status = 'completed';

create trigger treatments_updated_at before update on public.treatments
  for each row execute function public.set_updated_at();

-- Um atendimento concluído ligado a uma marcação marca-a como concluída.
create or replace function public.treatments_sync_appointment()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.appointment_id is not null and new.status = 'completed' then
    update public.appointments
       set status = 'completed'
     where id = new.appointment_id
       and status <> 'completed';
  end if;
  return new;
end;
$$;

create trigger treatments_sync_appointment after insert or update of status, appointment_id
  on public.treatments for each row execute function public.treatments_sync_appointment();

-- -----------------------------------------------------------------------------
-- treatment_products — produtos consumidos (com snapshot de preço e nome)
-- -----------------------------------------------------------------------------

create table public.treatment_products (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  treatment_id uuid not null,
  product_id uuid,
  product_name text not null check (char_length(btrim(product_name)) between 1 and 120),
  product_brand text,
  unit text not null check (unit in ('ml', 'g', 'un')),
  quantity numeric(10, 2) not null check (quantity > 0),
  unit_cost numeric(14, 6) not null default 0 check (unit_cost >= 0),
  total_cost numeric(10, 2) generated always as (round(quantity * unit_cost, 2)) stored,
  created_at timestamptz not null default now(),
  foreign key (treatment_id, owner_id) references public.treatments (id, owner_id) on delete cascade,
  foreign key (product_id, owner_id) references public.products (id, owner_id) on delete set null (product_id)
);

create index treatment_products_treatment_idx on public.treatment_products (treatment_id);
create index treatment_products_product_idx on public.treatment_products (product_id);

-- Antes de inserir: copia nome, marca, unidade e custo atuais do catálogo (snapshot histórico).
create or replace function public.treatment_products_snapshot()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  p public.products%rowtype;
begin
  if new.product_id is not null then
    select * into p from public.products where id = new.product_id;
    if found then
      new.product_name := p.name;
      new.product_brand := p.brand;
      new.unit := p.unit;
      new.unit_cost := p.unit_cost;
    end if;
  end if;
  return new;
end;
$$;

create trigger treatment_products_snapshot before insert on public.treatment_products
  for each row execute function public.treatment_products_snapshot();

-- Depois de escrever: atualiza o stock e o custo total do atendimento.
-- SECURITY DEFINER: corre também em eliminações em cascata (ex.: remoção da conta),
-- e só atua sobre o produto/atendimento referidos na própria linha (mesmo owner, garantido por FK).
create or replace function public.treatment_products_apply()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') and old.product_id is not null then
    update public.products
       set quantity_available = quantity_available + old.quantity
     where id = old.product_id;
  end if;
  if tg_op in ('INSERT', 'UPDATE') and new.product_id is not null then
    update public.products
       set quantity_available = quantity_available - new.quantity
     where id = new.product_id;
  end if;

  update public.treatments t
     set products_cost = coalesce((
           select sum(tp.total_cost) from public.treatment_products tp
            where tp.treatment_id = t.id), 0)
   where t.id = coalesce(new.treatment_id, old.treatment_id);

  return null;
end;
$$;

create trigger treatment_products_apply after insert or update or delete on public.treatment_products
  for each row execute function public.treatment_products_apply();

-- -----------------------------------------------------------------------------
-- maintenance_reminders — um ciclo independente por cliente e por serviço
-- -----------------------------------------------------------------------------

create table public.maintenance_reminders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id uuid not null,
  service_id uuid not null,
  last_treatment_id uuid,
  last_treatment_on date,
  -- Previsão individual: intervalo personalizado para esta cliente e este serviço.
  custom_interval_days integer check (custom_interval_days is null or custom_interval_days between 1 and 730),
  -- Data indicada no último atendimento (next_maintenance_on), se existir.
  planned_next_on date,
  -- Adiar lembrete até esta data (ex.: cliente pediu para contactar mais tarde).
  snoozed_until date,
  -- Deixar de acompanhar este ciclo.
  dismissed boolean not null default false,
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (client_id, service_id),
  foreign key (client_id, owner_id) references public.clients (id, owner_id) on delete cascade,
  foreign key (service_id, owner_id) references public.services (id, owner_id) on delete cascade,
  foreign key (last_treatment_id, owner_id) references public.treatments (id, owner_id)
    on delete set null (last_treatment_id)
);

create index maintenance_reminders_owner_idx on public.maintenance_reminders (owner_id);

create trigger maintenance_reminders_updated_at before update on public.maintenance_reminders
  for each row execute function public.set_updated_at();

-- Recalcula o ciclo (cliente, serviço) a partir do último atendimento CONCLUÍDO.
create or replace function public.refresh_maintenance_cycle(p_client_id uuid, p_service_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  last_t public.treatments%rowtype;
begin
  if p_client_id is null or p_service_id is null then
    return;
  end if;
  -- Cliente ou serviço a ser eliminados (cascata): nada a recalcular.
  if not exists (select 1 from public.clients where id = p_client_id)
     or not exists (select 1 from public.services where id = p_service_id) then
    return;
  end if;

  select * into last_t
    from public.treatments
   where client_id = p_client_id
     and service_id = p_service_id
     and status = 'completed'
   order by performed_on desc, created_at desc
   limit 1;

  if found then
    insert into public.maintenance_reminders as mr
      (owner_id, client_id, service_id, last_treatment_id, last_treatment_on, planned_next_on)
    values (last_t.owner_id, p_client_id, p_service_id, last_t.id, last_t.performed_on,
            last_t.next_maintenance_on)
    on conflict (client_id, service_id) do update
      set last_treatment_id = excluded.last_treatment_id,
          planned_next_on = excluded.planned_next_on,
          -- Um novo atendimento reinicia o ciclo: limpa o adiamento.
          snoozed_until = case
            when mr.last_treatment_on is distinct from excluded.last_treatment_on then null
            else mr.snoozed_until end,
          last_treatment_on = excluded.last_treatment_on;
  else
    update public.maintenance_reminders
       set last_treatment_id = null, last_treatment_on = null, planned_next_on = null
     where client_id = p_client_id and service_id = p_service_id;
  end if;
end;
$$;

create or replace function public.treatments_refresh_maintenance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform public.refresh_maintenance_cycle(old.client_id, old.service_id);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    if tg_op = 'INSERT' or old.client_id is distinct from new.client_id
       or old.service_id is distinct from new.service_id
       or old.status is distinct from new.status
       or old.performed_on is distinct from new.performed_on
       or old.next_maintenance_on is distinct from new.next_maintenance_on then
      perform public.refresh_maintenance_cycle(new.client_id, new.service_id);
    end if;
  end if;
  return null;
end;
$$;

create trigger treatments_refresh_maintenance after insert or update or delete on public.treatments
  for each row execute function public.treatments_refresh_maintenance();

-- -----------------------------------------------------------------------------
-- payments
-- -----------------------------------------------------------------------------

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Mantidos mesmo que a cliente seja eliminada (registo financeiro).
  client_id uuid,
  treatment_id uuid,
  amount numeric(10, 2) not null check (amount > 0),
  method text not null default 'numerario'
    check (method in ('numerario', 'mbway', 'multibanco', 'transferencia', 'outro')),
  paid_on date not null default public.lisbon_today(),
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (client_id, owner_id) references public.clients (id, owner_id) on delete set null (client_id),
  foreign key (treatment_id, owner_id) references public.treatments (id, owner_id)
    on delete set null (treatment_id)
);

create index payments_owner_date_idx on public.payments (owner_id, paid_on desc);
create index payments_treatment_idx on public.payments (treatment_id);

create trigger payments_updated_at before update on public.payments
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- expenses
-- -----------------------------------------------------------------------------

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category text not null check (category in ('produtos', 'materiais', 'renda', 'publicidade', 'outros')),
  description text not null check (char_length(btrim(description)) between 2 and 200),
  amount numeric(10, 2) not null check (amount > 0),
  spent_on date not null default public.lisbon_today(),
  product_id uuid,
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (product_id, owner_id) references public.products (id, owner_id) on delete set null (product_id)
);

create index expenses_owner_date_idx on public.expenses (owner_id, spent_on desc);

create trigger expenses_updated_at before update on public.expenses
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- contact_history
-- -----------------------------------------------------------------------------

create table public.contact_history (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id uuid not null,
  service_id uuid,
  reason text not null default 'manutencao' check (reason in (
    'manutencao', 'manutencao_atrasada', 'recuperacao', 'aniversario', 'confirmacao', 'outro')),
  message text check (message is null or char_length(message) <= 4000),
  channel text not null default 'whatsapp'
    check (channel in ('whatsapp', 'telefone', 'sms', 'instagram', 'email', 'presencial', 'outro')),
  status text not null default 'contactada'
    check (status in ('por_contactar', 'contactada', 'respondeu', 'marcou', 'sem_interesse')),
  response text check (response is null or char_length(response) <= 2000),
  appointment_id uuid,
  -- Só preenchido quando a Michelly confirma que o contacto foi feito.
  contacted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status = 'por_contactar' or contacted_at is not null),
  foreign key (client_id, owner_id) references public.clients (id, owner_id) on delete cascade,
  foreign key (service_id, owner_id) references public.services (id, owner_id) on delete set null (service_id),
  foreign key (appointment_id, owner_id) references public.appointments (id, owner_id)
    on delete set null (appointment_id)
);

create index contact_history_client_idx on public.contact_history (client_id, created_at desc);
create index contact_history_owner_idx on public.contact_history (owner_id, contacted_at desc);

create trigger contact_history_updated_at before update on public.contact_history
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- client_photos (ficheiros no bucket privado "client-photos")
-- -----------------------------------------------------------------------------

create table public.client_photos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id uuid not null,
  treatment_id uuid,
  kind text not null default 'depois' check (kind in ('antes', 'depois', 'outra')),
  storage_path text not null unique,
  taken_on date not null default public.lisbon_today(),
  caption text check (caption is null or char_length(caption) <= 300),
  created_at timestamptz not null default now(),
  -- O caminho tem de começar pela pasta do próprio utilizador.
  check (split_part(storage_path, '/', 1) = owner_id::text),
  foreign key (client_id, owner_id) references public.clients (id, owner_id) on delete cascade,
  foreign key (treatment_id, owner_id) references public.treatments (id, owner_id)
    on delete set null (treatment_id)
);

create index client_photos_client_idx on public.client_photos (client_id, taken_on desc);

-- =============================================================================
-- Michelly Hair Manager — segurança (RLS), armazenamento privado e funções RPC
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Row Level Security: cada utilizador só vê e altera os seus próprios dados.
-- -----------------------------------------------------------------------------

alter table public.profiles enable row level security;

create policy "profiles: own row" on public.profiles
  for all to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

do $$
declare
  t text;
begin
  foreach t in array array[
    'clients', 'consent_records', 'services', 'service_maintenance_rules', 'products',
    'appointments', 'treatments', 'treatment_products', 'maintenance_reminders',
    'payments', 'expenses', 'contact_history', 'client_photos'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format($p$
      create policy "%1$s: owner can read" on public.%1$I
        for select to authenticated using (owner_id = (select auth.uid()))
    $p$, t);
    execute format($p$
      create policy "%1$s: owner can insert" on public.%1$I
        for insert to authenticated with check (owner_id = (select auth.uid()))
    $p$, t);
    execute format($p$
      create policy "%1$s: owner can update" on public.%1$I
        for update to authenticated
        using (owner_id = (select auth.uid()))
        with check (owner_id = (select auth.uid()))
    $p$, t);
    execute format($p$
      create policy "%1$s: owner can delete" on public.%1$I
        for delete to authenticated using (owner_id = (select auth.uid()))
    $p$, t);
  end loop;
end;
$$;

-- O histórico de consentimentos é só de leitura/inserção (não se altera nem apaga
-- individualmente; é eliminado apenas com a ficha da cliente).
drop policy "consent_records: owner can update" on public.consent_records;
drop policy "consent_records: owner can delete" on public.consent_records;

-- Fotografias só podem ser registadas para clientes com consentimento de fotografia.
drop policy "client_photos: owner can insert" on public.client_photos;
create policy "client_photos: owner can insert with consent" on public.client_photos
  for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.clients c
       where c.id = client_id
         and c.owner_id = (select auth.uid())
         and c.photo_consent
         and c.anonymized_at is null
    )
  );

-- Sem acesso anónimo a nenhum dado.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from anon, public;

-- Acesso explícito para utilizadores autenticados (filtrado pelas políticas RLS acima).
-- Não depende da opção "Grant API access to new tables automatically" do Supabase.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- -----------------------------------------------------------------------------
-- Storage: bucket privado para fotografias (URLs temporárias assinadas)
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('client-photos', 'client-photos', false, 15728640,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Os ficheiros ficam em <user_id>/<client_id>/<ficheiro>; só o próprio utilizador acede.
create policy "client-photos: owner can read" on storage.objects
  for select to authenticated
  using (bucket_id = 'client-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "client-photos: owner can upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'client-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "client-photos: owner can update" on storage.objects
  for update to authenticated
  using (bucket_id = 'client-photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'client-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "client-photos: owner can delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'client-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- -----------------------------------------------------------------------------
-- bootstrap_account(): cria o perfil e o catálogo inicial de serviços na
-- primeira utilização. Idempotente.
-- -----------------------------------------------------------------------------

create or replace function public.bootstrap_account()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  s record;
  v_service_id uuid;
begin
  if v_uid is null then
    raise exception 'Sessão inválida' using errcode = '28000';
  end if;

  insert into public.profiles (id) values (v_uid) on conflict (id) do nothing;

  if exists (select 1 from public.services where owner_id = v_uid) then
    return;
  end if;

  -- Intervalos iniciais sugeridos (configuráveis). Não são regras universais.
  for s in
    select * from (values
      ('Retoque de raiz', 'retoque_raiz', 35.00, 90, true, 30, 35, 45, false,
         'Intervalo indicativo; ajustar ao crescimento de cada cliente.', 1),
      ('Hidratação', 'hidratacao', 25.00, 60, true, 15, 21, 30, false,
         'Ajustar ao estado do cabelo.', 2),
      ('Alisamento', 'alisamento', 120.00, 180, true, 90, 100, 120, true,
         'Avaliar sempre o cabelo antes de novo procedimento químico.', 3),
      ('Tratamento capilar', 'tratamento', 40.00, 60, true, 15, 30, 45, true,
         'Conforme avaliação profissional.', 4),
      ('Madeixas', 'madeixas', 90.00, 180, true, 60, 90, 120, true,
         'Conforme crescimento e técnica utilizada.', 5),
      ('Balayage', 'balayage', 120.00, 210, true, 90, 120, 150, true,
         'Conforme crescimento e resultado pretendido.', 6),
      ('Coloração', 'coloracao', 45.00, 120, true, 30, 45, 60, true,
         'Conforme necessidade individual.', 7),
      ('Corte', 'corte', 20.00, 45, false, 45, 60, 90, false, null, 8),
      ('Escova / Penteado', 'penteado', 18.00, 45, false, 7, 14, 30, false, null, 9)
    ) as v(name, category, price, duration, enabled, min_d, rec_d, max_d, evaluation, notes, sort)
  loop
    insert into public.services (owner_id, name, category, default_price, default_duration_minutes, sort_order)
    values (v_uid, s.name, s.category, s.price, s.duration, s.sort)
    returning id into v_service_id;

    insert into public.service_maintenance_rules
      (owner_id, service_id, enabled, min_days, recommended_days, max_days, requires_evaluation, notes)
    values (v_uid, v_service_id, s.enabled, s.min_d, s.rec_d, s.max_d, s.evaluation, s.notes);
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- save_treatment(): cria ou atualiza um atendimento com produtos e pagamento
-- numa única transação (stock e ciclos de manutenção atualizados por triggers).
-- -----------------------------------------------------------------------------

create or replace function public.save_treatment(p_treatment_id uuid, p_data jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid := p_treatment_id;
  v_service public.services%rowtype;
  v_service_id uuid := nullif(p_data ->> 'service_id', '')::uuid;
  v_service_name text := nullif(btrim(p_data ->> 'service_name'), '');
  v_category text := 'outro';
  v_item jsonb;
  v_payment jsonb := p_data -> 'payment';
  v_payment_id uuid;
begin
  if v_uid is null then
    raise exception 'Sessão inválida' using errcode = '28000';
  end if;

  if v_service_id is not null then
    select * into v_service from public.services where id = v_service_id;
    if not found then
      raise exception 'Serviço não encontrado' using errcode = 'P0002';
    end if;
    v_service_name := coalesce(v_service_name, v_service.name);
    v_category := v_service.category;
  end if;

  if v_service_name is null then
    raise exception 'Indique o serviço realizado' using errcode = '22023';
  end if;

  if v_id is null then
    insert into public.treatments (
      owner_id, client_id, appointment_id, service_id, service_name, service_category,
      performed_on, status, description, price, discount, color_formula, technical_notes,
      next_maintenance_on)
    values (
      v_uid,
      (p_data ->> 'client_id')::uuid,
      nullif(p_data ->> 'appointment_id', '')::uuid,
      v_service_id, v_service_name, v_category,
      coalesce(nullif(p_data ->> 'performed_on', '')::date, public.lisbon_today()),
      coalesce(nullif(p_data ->> 'status', ''), 'completed'),
      nullif(p_data ->> 'description', ''),
      coalesce((p_data ->> 'price')::numeric, 0),
      coalesce((p_data ->> 'discount')::numeric, 0),
      nullif(p_data ->> 'color_formula', ''),
      nullif(p_data ->> 'technical_notes', ''),
      nullif(p_data ->> 'next_maintenance_on', '')::date)
    returning id into v_id;
  else
    update public.treatments set
      client_id = (p_data ->> 'client_id')::uuid,
      service_id = v_service_id,
      service_name = v_service_name,
      service_category = case when v_service_id is null then service_category else v_category end,
      performed_on = coalesce(nullif(p_data ->> 'performed_on', '')::date, performed_on),
      status = coalesce(nullif(p_data ->> 'status', ''), status),
      description = nullif(p_data ->> 'description', ''),
      price = coalesce((p_data ->> 'price')::numeric, 0),
      discount = coalesce((p_data ->> 'discount')::numeric, 0),
      color_formula = nullif(p_data ->> 'color_formula', ''),
      technical_notes = nullif(p_data ->> 'technical_notes', ''),
      next_maintenance_on = nullif(p_data ->> 'next_maintenance_on', '')::date
    where id = v_id;
    if not found then
      raise exception 'Atendimento não encontrado' using errcode = 'P0002';
    end if;
  end if;

  -- Produtos: só são substituídos quando enviados (preserva snapshots antigos caso contrário).
  if p_data ? 'products' then
    -- Mantém as linhas existentes cujo id é reenviado sem alteração de quantidade/produto
    -- (preserva o preço histórico); remove as restantes e insere as novas.
    delete from public.treatment_products tp
     where tp.treatment_id = v_id
       and not exists (
         select 1 from jsonb_array_elements(p_data -> 'products') e
          where nullif(e ->> 'id', '')::uuid = tp.id
            and (e ->> 'quantity')::numeric = tp.quantity
            and nullif(e ->> 'product_id', '')::uuid is not distinct from tp.product_id);

    for v_item in select * from jsonb_array_elements(p_data -> 'products') loop
      if not exists (
        select 1 from public.treatment_products tp
         where tp.treatment_id = v_id and tp.id = nullif(v_item ->> 'id', '')::uuid) then
        insert into public.treatment_products
          (owner_id, treatment_id, product_id, product_name, unit, quantity, unit_cost)
        values (
          v_uid, v_id,
          nullif(v_item ->> 'product_id', '')::uuid,
          coalesce(nullif(btrim(v_item ->> 'product_name'), ''), 'Produto'),
          coalesce(nullif(v_item ->> 'unit', ''), 'un'),
          (v_item ->> 'quantity')::numeric,
          coalesce((v_item ->> 'unit_cost')::numeric, 0));
      end if;
    end loop;
  end if;

  -- Pagamento associado (opcional).
  if v_payment is not null and jsonb_typeof(v_payment) = 'object' then
    select id into v_payment_id from public.payments where treatment_id = v_id
      order by created_at limit 1;
    if coalesce((v_payment ->> 'amount')::numeric, 0) > 0 then
      if v_payment_id is null then
        insert into public.payments (owner_id, client_id, treatment_id, amount, method, paid_on)
        values (v_uid, (p_data ->> 'client_id')::uuid, v_id, (v_payment ->> 'amount')::numeric,
                coalesce(nullif(v_payment ->> 'method', ''), 'numerario'),
                coalesce(nullif(v_payment ->> 'paid_on', '')::date,
                         nullif(p_data ->> 'performed_on', '')::date, public.lisbon_today()));
      else
        update public.payments set
          amount = (v_payment ->> 'amount')::numeric,
          method = coalesce(nullif(v_payment ->> 'method', ''), method),
          paid_on = coalesce(nullif(v_payment ->> 'paid_on', '')::date, paid_on),
          client_id = (p_data ->> 'client_id')::uuid
        where id = v_payment_id;
      end if;
    elsif v_payment_id is not null then
      delete from public.payments where id = v_payment_id;
    end if;
  end if;

  return v_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- register_product_purchase(): entrada de stock + despesa numa só operação.
-- -----------------------------------------------------------------------------

create or replace function public.register_product_purchase(
  p_product_id uuid,
  p_packages numeric,
  p_total_price numeric,
  p_spent_on date default null,
  p_register_expense boolean default true
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  p public.products%rowtype;
begin
  if p_packages is null or p_packages <= 0 then
    raise exception 'Quantidade de embalagens inválida' using errcode = '22023';
  end if;

  select * into p from public.products where id = p_product_id for update;
  if not found then
    raise exception 'Produto não encontrado' using errcode = 'P0002';
  end if;

  update public.products
     set quantity_available = quantity_available + p_packages * p.package_size
   where id = p_product_id;

  if p_register_expense and coalesce(p_total_price, 0) > 0 then
    insert into public.expenses (owner_id, category, description, amount, spent_on, product_id)
    values (p.owner_id, 'produtos',
            left(format('Compra: %s%s (%s emb.)', p.name,
                 coalesce(' — ' || p.brand, ''), trim(to_char(p_packages, 'FM999990.##'))), 200),
            p_total_price, coalesce(p_spent_on, public.lisbon_today()), p_product_id);
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- anonymize_client(): RGPD — remove dados pessoais mantendo registos financeiros
-- agregados. As fotografias devem ser apagadas do Storage pela aplicação antes.
-- -----------------------------------------------------------------------------

create or replace function public.anonymize_client(p_client_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.clients set
    full_name = 'Cliente anonimizada',
    phone = null,
    instagram = null,
    birth_date = null,
    notes = null,
    technical_notes = null,
    photo_consent = false,
    marketing_consent = false,
    archived_at = coalesce(archived_at, now()),
    anonymized_at = now()
  where id = p_client_id;

  if not found then
    raise exception 'Cliente não encontrada' using errcode = 'P0002';
  end if;

  delete from public.client_photos where client_id = p_client_id;
  delete from public.contact_history where client_id = p_client_id;
  delete from public.maintenance_reminders where client_id = p_client_id;
  delete from public.appointments
   where client_id = p_client_id and status in ('scheduled', 'confirmed');

  update public.treatments set
    description = null,
    color_formula = null,
    technical_notes = null
  where client_id = p_client_id;

  update public.appointments set notes = null where client_id = p_client_id;
  update public.payments set notes = null where client_id = p_client_id;
end;
$$;

-- Permissões de execução: apenas utilizadores autenticados.
revoke execute on function public.bootstrap_account() from public, anon;
revoke execute on function public.save_treatment(uuid, jsonb) from public, anon;
revoke execute on function public.register_product_purchase(uuid, numeric, numeric, date, boolean) from public, anon;
revoke execute on function public.anonymize_client(uuid) from public, anon;
-- Funções internas usadas apenas por triggers (SECURITY DEFINER): não expostas na API.
revoke execute on function public.refresh_maintenance_cycle(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.treatments_refresh_maintenance() from public, anon, authenticated;
revoke execute on function public.treatment_products_apply() from public, anon, authenticated;

grant execute on function public.bootstrap_account() to authenticated;
grant execute on function public.save_treatment(uuid, jsonb) to authenticated;
grant execute on function public.register_product_purchase(uuid, numeric, numeric, date, boolean) to authenticated;
grant execute on function public.anonymize_client(uuid) to authenticated;
grant execute on function public.lisbon_today() to authenticated;

-- Mensagens da marcação (confirmação e lembrete).
-- As mensagens continuam a ser enviadas pela Michelly no WhatsApp; aqui fica apenas
-- registado quando foram enviadas, para a agenda saber o que falta enviar.
alter table public.appointments
  add column if not exists confirmation_sent_at timestamptz,
  add column if not exists reminder_sent_at timestamptz;

comment on column public.appointments.confirmation_sent_at is 'Quando a confirmação da marcação foi enviada à cliente (registado pela Michelly).';
comment on column public.appointments.reminder_sent_at is 'Quando o lembrete da marcação foi enviado à cliente (registado pela Michelly).';

-- Marcações futuras com mensagens por enviar (agenda do dia / modo salão).
create index if not exists appointments_owner_active_start_idx
  on public.appointments (owner_id, starts_at)
  where status in ('scheduled', 'confirmed');

-- NIF da cliente (opcional), para faturas com contribuinte.
alter table public.clients add column if not exists nif text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'clients_nif_format') then
    alter table public.clients
      add constraint clients_nif_format check (nif is null or nif ~ '^[0-9]{9}$');
  end if;
end;
$$;

comment on column public.clients.nif is 'NIF da cliente (9 dígitos), opcional.';

-- Anonimização RGPD também apaga o NIF.
create or replace function public.anonymize_client(p_client_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.clients set
    full_name = 'Cliente anonimizada',
    phone = null,
    instagram = null,
    birth_date = null,
    nif = null,
    notes = null,
    technical_notes = null,
    photo_consent = false,
    marketing_consent = false,
    archived_at = coalesce(archived_at, now()),
    anonymized_at = now()
  where id = p_client_id;

  if not found then
    raise exception 'Cliente não encontrada' using errcode = 'P0002';
  end if;

  delete from public.client_photos where client_id = p_client_id;
  delete from public.contact_history where client_id = p_client_id;
  delete from public.maintenance_reminders where client_id = p_client_id;
  delete from public.appointments
   where client_id = p_client_id and status in ('scheduled', 'confirmed');

  update public.treatments set
    description = null,
    color_formula = null,
    technical_notes = null
  where client_id = p_client_id;

  update public.appointments set notes = null where client_id = p_client_id;
  update public.payments set notes = null where client_id = p_client_id;
end;
$$;
