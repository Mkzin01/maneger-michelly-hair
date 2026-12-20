-- TODAS AS ATUALIZAÇÕES num só ficheiro (para instalações feitas antes de 10/12/2026).
-- Colar no SQL Editor do projeto Supabase da app e clicar em Run. Pode ser executado mais do que uma vez.
-- Confirme que está no projeto certo: o endereço do Supabase deve conter o código do projeto da app.

-- ===== 2026-12-10-mensagens-marcacao.sql =====
-- Atualização de 10/12/2026: confirmação e lembrete das marcações.
-- Para projetos já instalados: colar no SQL Editor do Supabase e clicar em Run. Pode ser executado mais do que uma vez.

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


-- ===== 2026-12-20-nif-cliente.sql =====
-- Atualização de 20/12/2026: NIF opcional na ficha da cliente.
-- Para projetos já instalados: colar no SQL Editor do Supabase e clicar em Run. Pode ser executado mais do que uma vez.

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
