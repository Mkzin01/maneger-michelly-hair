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
