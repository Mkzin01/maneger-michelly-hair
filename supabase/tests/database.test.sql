-- Testes da base de dados (pgTAP). Executar com: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(53);

-- Utilizadores de teste ------------------------------------------------------
insert into auth.users (id, email, aud, role, instance_id)
values
  ('11111111-1111-1111-1111-111111111111', 'michelly@test.local', 'authenticated', 'authenticated',
   '00000000-0000-0000-0000-000000000000'),
  ('22222222-2222-2222-2222-222222222222', 'intrusa@test.local', 'authenticated', 'authenticated',
   '00000000-0000-0000-0000-000000000000');

create function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;

-- ===== Utilizadora A ========================================================
select pg_temp.login('11111111-1111-1111-1111-111111111111');

select lives_ok($$ select public.bootstrap_account() $$, 'bootstrap_account cria perfil e serviços');
select is((select count(*)::int from public.services), 9, 'catálogo inicial com 9 serviços');
select is((select count(*)::int from public.service_maintenance_rules), 9, 'uma regra de manutenção por serviço');
select lives_ok($$ select public.bootstrap_account() $$, 'bootstrap_account é idempotente');
select is((select count(*)::int from public.services), 9, 'não duplica serviços');
select is((select recommended_days from public.service_maintenance_rules r
             join public.services s on s.id = r.service_id where s.category = 'retoque_raiz'),
          35, 'retoque de raiz com intervalo recomendado de 35 dias');

insert into public.clients (id, full_name, phone, photo_consent, marketing_consent)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'Ana Silva', '+351912345678', false, true);

select is((select count(*)::int from public.consent_records
            where client_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 2,
          'registo da cliente grava os dois consentimentos');

update public.clients set photo_consent = true where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select is((select count(*)::int from public.consent_records
            where client_id = 'aaaaaaaa-0000-0000-0000-000000000001' and consent_type = 'photos'), 2,
          'alteração de consentimento fica no histórico');

select throws_ok($$ insert into public.clients (full_name, phone) values ('Teste', '912') $$,
  '23514', null, 'telefone inválido é rejeitado');

-- Produtos e custo unitário
insert into public.products (id, name, brand, unit, package_size, purchase_price, quantity_available, min_stock)
values ('bbbbbbbb-0000-0000-0000-000000000001', 'Tinta 7.1', 'Marca X', 'ml', 60, 9.00, 120, 60);
select is((select unit_cost from public.products where id = 'bbbbbbbb-0000-0000-0000-000000000001'),
          0.15::numeric, 'custo por ml calculado automaticamente');

-- Atendimento com produto e pagamento
select lives_ok($$
  select public.save_treatment(null, jsonb_build_object(
    'client_id', 'aaaaaaaa-0000-0000-0000-000000000001',
    'service_id', (select id from public.services where category = 'retoque_raiz'),
    'performed_on', '2026-11-01',
    'price', 40, 'discount', 5,
    'color_formula', '7.1 + 20 vol',
    'products', jsonb_build_array(jsonb_build_object(
      'product_id', 'bbbbbbbb-0000-0000-0000-000000000001', 'quantity', 30)),
    'payment', jsonb_build_object('amount', 35, 'method', 'mbway')))
$$, 'save_treatment cria atendimento completo');

select is((select quantity_available from public.products where id = 'bbbbbbbb-0000-0000-0000-000000000001'),
          90.00::numeric, 'stock descontado (120 - 30)');
select is((select products_cost from public.treatments where performed_on = '2026-11-01'),
          4.50::numeric, 'custo de produtos do atendimento (30 × 0,15)');
select is((select final_price from public.treatments where performed_on = '2026-11-01'),
          35.00::numeric, 'valor final com desconto');
select is((select amount from public.payments), 35.00::numeric, 'pagamento registado');
select is((select service_name from public.treatments where performed_on = '2026-11-01'),
          'Retoque de raiz', 'snapshot do nome do serviço');

select is((select last_treatment_on from public.maintenance_reminders r
             join public.services s on s.id = r.service_id where s.category = 'retoque_raiz'),
          '2026-11-01'::date, 'ciclo de manutenção criado a partir do atendimento concluído');

-- Snapshot de preço: alterar o catálogo não altera o histórico
update public.products set purchase_price = 30 where id = 'bbbbbbbb-0000-0000-0000-000000000001';
select is((select unit_cost from public.treatment_products), 0.15::numeric,
          'preço histórico do produto preservado');
select is((select products_cost from public.treatments where performed_on = '2026-11-01'),
          4.50::numeric, 'custo histórico do atendimento preservado');

-- Ciclo independente para outro serviço
select public.save_treatment(null, jsonb_build_object(
  'client_id', 'aaaaaaaa-0000-0000-0000-000000000001',
  'service_id', (select id from public.services where category = 'hidratacao'),
  'performed_on', '2026-11-20', 'price', 25));
select is((select count(*)::int from public.maintenance_reminders
            where client_id = 'aaaaaaaa-0000-0000-0000-000000000001'), 2,
          'madeixas/hidratação: ciclos independentes por serviço');

-- Atendimento cancelado não atualiza o ciclo
select public.save_treatment(null, jsonb_build_object(
  'client_id', 'aaaaaaaa-0000-0000-0000-000000000001',
  'service_id', (select id from public.services where category = 'retoque_raiz'),
  'performed_on', '2026-12-01', 'price', 40, 'status', 'cancelled'));
select is((select last_treatment_on from public.maintenance_reminders r
             join public.services s on s.id = r.service_id where s.category = 'retoque_raiz'),
          '2026-11-01'::date, 'atendimento cancelado não atualiza o ciclo');

-- Novo atendimento concluído avança o ciclo e respeita previsão individual
select public.save_treatment(null, jsonb_build_object(
  'client_id', 'aaaaaaaa-0000-0000-0000-000000000001',
  'service_id', (select id from public.services where category = 'retoque_raiz'),
  'performed_on', '2026-12-05', 'price', 40, 'next_maintenance_on', '2027-01-20'));
select is((select planned_next_on from public.maintenance_reminders r
             join public.services s on s.id = r.service_id where s.category = 'retoque_raiz'),
          '2027-01-20'::date, 'previsão individual indicada no atendimento');

-- Apagar o último atendimento volta ao anterior
delete from public.treatments where performed_on = '2026-12-05';
select is((select last_treatment_on from public.maintenance_reminders r
             join public.services s on s.id = r.service_id where s.category = 'retoque_raiz'),
          '2026-11-01'::date, 'eliminar atendimento recalcula o ciclo');

-- Editar quantidade de produto ajusta o stock
select public.save_treatment(
  (select id from public.treatments where performed_on = '2026-11-01'),
  jsonb_build_object(
    'client_id', 'aaaaaaaa-0000-0000-0000-000000000001',
    'service_id', (select id from public.services where category = 'retoque_raiz'),
    'performed_on', '2026-11-01', 'price', 40, 'discount', 5,
    'products', jsonb_build_array(jsonb_build_object(
      'product_id', 'bbbbbbbb-0000-0000-0000-000000000001', 'quantity', 50))));
select is((select quantity_available from public.products where id = 'bbbbbbbb-0000-0000-0000-000000000001'),
          70.00::numeric, 'editar quantidade ajusta o stock (120 - 50)');
select is((select unit_cost from public.treatment_products), 0.5::numeric,
          'nova linha usa o preço atual do catálogo');

-- Linha reenviada sem alterações mantém o preço histórico
select public.save_treatment(
  (select id from public.treatments where performed_on = '2026-11-01'),
  jsonb_build_object(
    'client_id', 'aaaaaaaa-0000-0000-0000-000000000001',
    'service_id', (select id from public.services where category = 'retoque_raiz'),
    'performed_on', '2026-11-01', 'price', 40, 'discount', 5,
    'products', jsonb_build_array(jsonb_build_object(
      'id', (select id from public.treatment_products),
      'product_id', 'bbbbbbbb-0000-0000-0000-000000000001', 'quantity', 50))));
select is((select count(*)::int from public.treatment_products), 1, 'linha não duplicada');
select is((select quantity_available from public.products where id = 'bbbbbbbb-0000-0000-0000-000000000001'),
          70.00::numeric, 'stock inalterado quando a linha se mantém');

-- Eliminar atendimento repõe o stock e mantém o pagamento sem ligação
delete from public.treatments where performed_on = '2026-11-01';
select is((select quantity_available from public.products where id = 'bbbbbbbb-0000-0000-0000-000000000001'),
          120.00::numeric, 'eliminar atendimento repõe o stock');
select is((select count(*)::int from public.payments where treatment_id is null), 1,
          'pagamento preservado (registo financeiro)');

-- Compra de produto
select public.register_product_purchase('bbbbbbbb-0000-0000-0000-000000000001', 2, 18, '2026-12-02', true);
select is((select quantity_available from public.products where id = 'bbbbbbbb-0000-0000-0000-000000000001'),
          240.00::numeric, 'compra adiciona 2 embalagens ao stock');
select is((select amount from public.expenses where category = 'produtos'), 18.00::numeric,
          'compra regista despesa de produtos');

-- Agenda: conflitos de horário
insert into public.appointments (id, client_id, service_name, starts_at, duration_minutes)
values ('cccccccc-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001',
        'Corte', '2026-12-10 10:00+00', 60);
select is((select ends_at from public.appointments where id = 'cccccccc-0000-0000-0000-000000000001'),
          '2026-12-10 11:00+00'::timestamptz, 'fim da marcação calculado pela duração');
select throws_ok($$
  insert into public.appointments (client_id, service_name, starts_at, duration_minutes)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'Corte', '2026-12-10 10:30+00', 30)
$$, '23P01', null, 'marcações sobrepostas são rejeitadas');
select lives_ok($$
  insert into public.appointments (client_id, service_name, starts_at, duration_minutes)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'Corte', '2026-12-10 11:00+00', 30)
$$, 'marcação contígua é aceite');
update public.appointments set status = 'cancelled' where id = 'cccccccc-0000-0000-0000-000000000001';
select lives_ok($$
  insert into public.appointments (client_id, service_name, starts_at, duration_minutes)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'Corte', '2026-12-10 10:00+00', 30)
$$, 'horário de marcação cancelada fica livre');

-- Concluir atendimento a partir de marcação
insert into public.appointments (id, client_id, service_name, starts_at, duration_minutes)
values ('cccccccc-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001',
        'Hidratação', '2026-12-11 10:00+00', 60);
select public.save_treatment(null, jsonb_build_object(
  'client_id', 'aaaaaaaa-0000-0000-0000-000000000001',
  'appointment_id', 'cccccccc-0000-0000-0000-000000000002',
  'service_id', (select id from public.services where category = 'hidratacao'),
  'performed_on', '2026-12-11', 'price', 25));
select is((select status from public.appointments where id = 'cccccccc-0000-0000-0000-000000000002'),
          'completed', 'registar atendimento conclui a marcação');

-- Fotografias exigem consentimento
insert into public.clients (id, full_name, photo_consent)
values ('aaaaaaaa-0000-0000-0000-000000000002', 'Sem Consentimento', false);
select throws_ok($$
  insert into public.client_photos (client_id, storage_path)
  values ('aaaaaaaa-0000-0000-0000-000000000002',
          '11111111-1111-1111-1111-111111111111/aaaaaaaa-0000-0000-0000-000000000002/x.jpg')
$$, '42501', null, 'fotografia sem consentimento é rejeitada');
select lives_ok($$
  insert into public.client_photos (client_id, storage_path)
  values ('aaaaaaaa-0000-0000-0000-000000000001',
          '11111111-1111-1111-1111-111111111111/aaaaaaaa-0000-0000-0000-000000000001/x.jpg')
$$, 'fotografia com consentimento é aceite');

-- Contactos: só "realizado" com data de contacto
select throws_ok($$
  insert into public.contact_history (client_id, status) values ('aaaaaaaa-0000-0000-0000-000000000001', 'contactada')
$$, '23514', null, 'contacto realizado exige data de confirmação');

-- ===== Utilizadora B (intrusa) ==============================================
select pg_temp.login('22222222-2222-2222-2222-222222222222');

select is((select count(*)::int from public.clients), 0, 'RLS: outra conta não vê clientes');
select is((select count(*)::int from public.treatments), 0, 'RLS: outra conta não vê atendimentos');
select is((select count(*)::int from public.payments), 0, 'RLS: outra conta não vê pagamentos');
select is((select count(*)::int from public.consent_records), 0, 'RLS: outra conta não vê consentimentos');

update public.clients set full_name = 'Alterado' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select throws_ok($$
  insert into public.treatments (client_id, service_name) values ('aaaaaaaa-0000-0000-0000-000000000001', 'X')
$$, '23503', null, 'RLS/FK: não é possível associar dados a clientes de outra conta');
select throws_ok($$
  insert into public.clients (owner_id, full_name) values ('11111111-1111-1111-1111-111111111111', 'Infiltrada')
$$, '42501', null, 'RLS: não é possível criar dados noutra conta');

-- ===== Anónimo ==============================================================
reset role;
set local role anon;
select throws_ok($$ select count(*) from public.clients $$, '42501', null,
  'anónimo não tem acesso a clientes');

-- ===== Verificações finais como A ===========================================
reset role;
select is((select full_name from public.clients where id = 'aaaaaaaa-0000-0000-0000-000000000001'),
          'Ana Silva', 'tentativa de alteração por outra conta não teve efeito');

select pg_temp.login('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.anonymize_client('aaaaaaaa-0000-0000-0000-000000000001') $$,
  'anonimização RGPD executa');
select is((select full_name || coalesce(phone, '') from public.clients
            where id = 'aaaaaaaa-0000-0000-0000-000000000001'),
          'Cliente anonimizada', 'dados pessoais removidos na anonimização');

-- Registo de envio de confirmação e lembrete das marcações
select has_column('public', 'appointments', 'confirmation_sent_at', 'marcações registam envio da confirmação');
select has_column('public', 'appointments', 'reminder_sent_at', 'marcações registam envio do lembrete');

-- Eliminar a conta apaga tudo em cascata (o caminho real via Auth Admin API é coberto pelo E2E)
reset role;
select lives_ok($$ delete from auth.users where id = '11111111-1111-1111-1111-111111111111' $$,
  'eliminar a conta funciona em cascata (triggers de stock/manutenção)');
select is((select count(*)::int from public.clients where owner_id = '11111111-1111-1111-1111-111111111111'), 0,
  'dados da conta eliminados');

select * from finish();
rollback;
