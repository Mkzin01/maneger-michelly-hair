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
