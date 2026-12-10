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
