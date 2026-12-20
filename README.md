# Michelly Hair Manager

Aplicação privada de gestão do salão **Michelly Hair** — clientes, agenda, atendimentos, stock, financeiro,
inteligência de manutenção, mensagens personalizadas, recuperação de clientes e fotografias.

- **Idioma:** Português de Portugal · **Moeda:** Euro (€) · **Fuso horário:** Europe/Lisbon
- **Utilizadora:** apenas a Michelly (sem registo público)
- **Plataformas:** PWA instalável (iPhone, Android, tablet, computador)

| Camada | Tecnologia |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, React Router, TanStack Query, Recharts |
| Backend | Supabase (PostgreSQL 17, Auth, Storage privado, Row Level Security) |
| Hospedagem | Vercel |
| Testes | Vitest (domínio), pgTAP (base de dados), Playwright (E2E) |

---

## 1. Funcionalidades

| Módulo | O que faz |
| --- | --- |
| **Dashboard** | Primeiro o dia: marcações de hoje (com lembretes por enviar) e clientes a contactar; depois os números do mês, com a margem comparada com o mesmo período do mês anterior. Clientes registadas, novas no mês, atendimentos, faturamento, despesas, margem estimada, próximas marcações, manutenção próxima/atrasada, clientes a contactar, recuperadas, gráficos de faturamento e atendimentos, alertas de stock. Tudo calculado a partir dos dados reais. |
| **Clientes** | Criar, editar, pesquisar (nome/telefone/Instagram), arquivar. Ficha individual com dados pessoais, ciclos de manutenção, linha cronológica de atendimentos (produtos, fórmulas, custos, valores, fotografias), contactos e privacidade (RGPD). |
| **Agenda** | Vistas diária, semanal e mensal. Criar, editar/reagendar, confirmar presença, cancelar, registar falta, concluir (abre o registo de atendimento pré-preenchido). Conflitos de horário bloqueados na interface **e** na base de dados (restrição de exclusão). No iPad e no computador, a vista diária é uma grelha de horas com a linha da hora atual; toque num horário livre para marcar. |
| **Modo salão** (`/salao`) | Ecrã para um iPad ficar aberto no salão: relógio, «Agora» (com progresso), «A seguir» (com contagem decrescente), lembretes por enviar, resumo do dia e grelha de horas. Atualiza-se sozinho a cada 30 s, volta a «Hoje» após 3 min sem toques, passa para o dia seguinte à meia-noite, mantém o ecrã ligado (quando o browser o permite) e pode mostrar os nomes de forma discreta («Ana C.»). |
| **Confirmações e lembretes** | Depois de criar uma marcação, a app propõe enviar a confirmação por WhatsApp (texto pronto, editável). Nas 2 horas antes da marcação, o lembrete aparece como «por enviar» na agenda e no modo salão. A Michelly toca em «Enviar», o WhatsApp abre com o texto e, ao confirmar, fica registado na marcação. Os textos são editáveis em Definições → Mensagens. Nada é enviado automaticamente (ver abaixo). |
| **Atendimentos** | Registo rápido (< 2 min): cliente, serviço, valor, desconto, produtos e quantidades (custo e stock automáticos), fórmula de coloração, observações técnicas, próxima manutenção, pagamento e fotografias antes/depois. Snapshots históricos de nomes e preços. |
| **Produtos e stock** | Nome, marca, categoria, unidade (ml/g/un.), embalagem, preço, **custo por unidade automático**, stock mínimo, alertas, registo de compras (entrada de stock + despesa). |
| **Financeiro** | Faturamento diário/semanal/mensal/anual, custos diretos, despesas operacionais, margem bruta e margem estimada (claramente distinta do lucro contabilístico), histórico de pagamentos, despesas por categoria, serviços mais rentáveis, exportação CSV. |
| **Manutenção** | "Clientes para contactar": dias desde o último atendimento concluído, próxima manutenção, estado (Em dia / Aproximando-se / Manutenção prevista / Atrasada), filtros por estado e serviço, fotografia, botão WhatsApp. Ciclos independentes por serviço e previsões individuais. Lista compacta com uma linha por cliente (os serviços em falta aparecem juntos; toque para ver os detalhes de cada um) e mensagem única quando faltam vários serviços. |
| **Mensagens** | Geração com dados reais da ficha, modelos por serviço e para clientes atrasadas, edição, copiar, abrir WhatsApp com número e texto. Nunca envia automaticamente; nunca inventa disponibilidade. Respeita o consentimento comercial. |
| **Recuperação** | Histórico de contactos (data, motivo, mensagem, canal, estado, resposta, nova marcação), clientes inativas, clientes recuperadas e taxa de recuperação. |
| **Fotografias** | Galeria por cliente e global, antes/depois, associação a atendimentos, eliminação. Bucket privado + URLs temporárias (1 h). Exige consentimento (verificado por RLS). |
| **Definições** | Perfil e nome do salão, janela de "aproximando-se", serviços e intervalos de manutenção, modelos de mensagem, palavra-passe e sessões, cópias de segurança, política de retenção. |

### Regras da inteligência de manutenção

Para cada par **(cliente, serviço)** o sistema guarda o último atendimento **concluído** (atualizado por triggers
na base de dados; cancelamentos e faltas nunca contam) e calcula diariamente:

- **Previsão** = data indicada no atendimento → senão intervalo individual da cliente → senão intervalo recomendado do serviço.
- **Período recomendado** = da data prevista até `previsão + (máximo − recomendado)` dias.
- **Estados:** *Em dia* (faltam mais de N dias, por omissão 7) · *Aproximando-se* (faltam ≤ N dias) ·
  *Manutenção prevista* (dentro do período) · *Atrasada* (passou o período).

Exemplo: retoque de raiz 30–45 dias, recomendado 35; último atendimento 01/11/2026; hoje 07/12/2026 → 36 dias → **Manutenção prevista** (atrasada a partir de 17/12/2026).

Intervalos iniciais (configuráveis em *Definições → Serviços e intervalos*):

| Serviço | Mín. | Recomendado | Máx. | Nota |
| --- | --- | --- | --- | --- |
| Retoque de raiz | 30 | 35 | 45 | |
| Hidratação | 15 | 21 | 30 | |
| Alisamento | 90 | 100 | 120 | requer avaliação |
| Tratamento capilar | 15 | 30 | 45 | conforme avaliação |
| Madeixas | 60 | 90 | 120 | conforme crescimento e técnica |
| Balayage | 90 | 120 | 150 | conforme crescimento e resultado |
| Coloração | 30 | 45 | 60 | conforme necessidade individual |
| Corte / Escova | — | — | — | sem acompanhamento (ativável) |

Os intervalos são sugestões, não regras universais; a app nunca recomenda procedimentos químicos sem avaliação.

### Finanças — definições

- **Faturamento** = pagamentos recebidos.
- **Custos diretos** = custo dos produtos consumidos nos atendimentos concluídos (preço histórico).
- **Despesas operacionais** = despesas registadas, exceto compras de produtos para stock (evita dupla contagem).
- **Margem estimada** = faturamento − custos diretos − despesas operacionais. *Não é lucro líquido contabilístico.*

---

## 2. Estrutura do projeto

```
├── src/
│   ├── domain/          # Regras de negócio puras + testes (manutenção, mensagens, finanças, recuperação, agenda, stock)
│   ├── lib/             # Supabase, autenticação, datas (Lisboa), telefone/WhatsApp, formatação, exportação
│   ├── data/hooks.ts    # Leituras e escritas (TanStack Query)
│   ├── components/      # UI base, layout, formulários/modais, galeria, gráficos
│   ├── assets/brand/    # Logótipo (gerado por scripts/generate-brand.py)
│   └── pages/           # Páginas (lazy-loaded)
├── brand/               # Logótipo original (fonte dos ícones e versões do logótipo)
├── supabase/
│   ├── instalar-tudo.sql  # Migrações num só ficheiro, para colar no SQL Editor
│   ├── migrations/      # Esquema, triggers, RLS, storage e funções RPC
│   ├── tests/           # Testes pgTAP (triggers, stock, ciclos, RLS)
│   └── config.jsonc     # Configuração do stack local (registo público desativado)
├── e2e/run.mjs          # Testes end-to-end (Playwright) contra o Supabase local
├── docs/                # RGPD, base de dados, publicação
├── vercel.json          # SPA rewrites + cabeçalhos de segurança
└── .env.example
```

### Mensagens automáticas (não incluídas — porquê)

O envio 100 % automático (sem tocar no telemóvel) é possível, mas exige um fornecedor pago:
**WhatsApp Business Platform** (conta Meta Business verificada, modelos de mensagem aprovados pela Meta,
custo por mensagem) ou um serviço de **SMS** (custo por SMS), além de uma função agendada no servidor
(Supabase Edge Function + `pg_cron`, incluídas no plano gratuito) e do consentimento das clientes.
A especificação original pede para nunca enviar automaticamente, por isso a app prepara as mensagens e
regista os envios, mas é a Michelly quem as envia. A estrutura (`confirmation_sent_at`, `reminder_sent_at`)
já está pronta para uma futura automação.

### Identidade visual e telemóvel

- **Logótipo:** o original está em `brand/logo-original.png`. Para trocar, substitua o ficheiro e corra
  `python3 scripts/generate-brand.py` (requer Pillow). Gera as versões do logótipo, os ícones da app
  (iPhone/Android) e o favicon.
- **Fonte:** a do sistema (SF Pro no iPhone/Mac), para um aspeto nativo e carregamento instantâneo.
- **Telemóvel:** áreas de toque ≥ 44 pt, campos com 17 px (o iOS não faz zoom), teclado adequado a cada
  campo (números, telefone, email), folhas que se fecham a deslizar para baixo e ficam acima do teclado,
  botão «Voltar» nas páginas interiores e respeito pelas zonas seguras do ecrã (notch, barra inferior).

---

## 3. Instalação (desenvolvimento local)

Requisitos: **Node.js 20+**, **Docker** (para o Supabase local).

```bash
npm install
```

```bash
npx supabase start
```

O comando aplica as migrações e mostra as chaves locais. Copie a URL e a chave **anon/publishable**:

```bash
cp .env.example .env.local
```

Edite `.env.local` com `VITE_SUPABASE_URL=http://127.0.0.1:54321` e `VITE_SUPABASE_ANON_KEY=<anon key local>`.

Crie a utilizadora local (o registo público está desativado) no Studio (http://127.0.0.1:54323 → Authentication → Add user, marcando *Auto confirm*) e arranque:

```bash
npm run dev
```

Abra http://localhost:5173 e inicie sessão. Na primeira sessão a app cria automaticamente o perfil e o catálogo de serviços.

Os emails locais (recuperação de palavra-passe) ficam visíveis em http://127.0.0.1:54324.

---

## 4. Testes

```bash
npm test
```

Testes unitários do domínio (cálculo de dias, classificação, intervalos individuais, mensagens, finanças, recuperação, agenda, WhatsApp, stock).

```bash
npm run test:db
```

Testes pgTAP da base de dados (snapshots, stock, ciclos por serviço, cancelamentos, conflitos de agenda, consentimento de fotografias, RLS entre contas, acesso anónimo, anonimização). Requer `supabase start`.

```bash
npm run test:e2e
```

Testes end-to-end no browser (viewport iPhone + computador): autenticação, clientes, agenda, atendimentos, stock, financeiro, manutenção, mensagens/WhatsApp, contactos, recuperação, fotografias privadas, RGPD, RLS e responsividade. Requer `supabase start`, `npm run dev` e as variáveis `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` do stack **local** (`npx supabase status -o env`). O script recusa correr contra um Supabase remoto.

---

## 5. Publicação (produção)

Ver **[docs/PUBLICACAO.md](docs/PUBLICACAO.md)** para o passo-a-passo completo. Resumo:

1. Criar projeto Supabase na região **EU (Frankfurt/Paris)**.
2. `npx supabase link --project-ref <ref>` e `npx supabase db push` (aplica as migrações).
3. Supabase → Authentication: **desativar "Allow new users to sign up"**, definir Site URL e Redirect URL (`https://<domínio>/redefinir-palavra-passe`), criar a conta da Michelly (Add user).
4. Vercel: importar o repositório, definir `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (apenas a chave pública), publicar.
5. No iPhone: abrir o site no Safari → Partilhar → **Adicionar ao ecrã principal**.
6. No iPad do salão: igual ao ponto 5, abrir a app → Agenda → **Modo salão**. Em Definições do iPad → Ecrã e
   brilho → **Bloqueio automático → Nunca** (e, opcionalmente, Acessibilidade → **Acesso guiado** para
   prender o iPad nesta app).

### Atualizações da base de dados

Quando uma versão nova precisa de alterar a base de dados, o ficheiro fica em `supabase/atualizacoes/`.
Abra-o, copie tudo e cole em Supabase → **SQL Editor** → Run (pode correr mais de uma vez sem problema).
Instalações novas usam `supabase/instalar-tudo.sql`, que já inclui tudo.

| Ficheiro | O que acrescenta |
| --- | --- |
| `2026-12-10-mensagens-marcacao.sql` | Registo de envio da confirmação e do lembrete de cada marcação |
| `2026-12-20-nif-cliente.sql` | NIF opcional na ficha da cliente |
| `todas.sql` | Todas as anteriores juntas (pode correr sempre, mesmo que algumas já estejam feitas) |

### O que precisa de ser fornecido

| Item | Onde obter |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase → Project Settings → API |
| `VITE_SUPABASE_ANON_KEY` | Supabase → Project Settings → API (chave *anon* / *publishable*) |
| Email da Michelly + palavra-passe | Criada no painel do Supabase (Authentication → Users → Add user) |
| Domínio (opcional) | Vercel → Domains |
| SMTP próprio (recomendado) | Supabase → Authentication → SMTP Settings — necessário para emails de recuperação fiáveis em produção |

> **Nunca** coloque a chave `service_role`/`secret` em variáveis `VITE_*`: são públicas no browser. A app recusa-se a arrancar se detetar uma.

---

## 6. Segurança e RGPD

Resumo (detalhes em **[docs/RGPD.md](docs/RGPD.md)**):

- Login por email/palavra-passe, recuperação por email, sessão persistente, logout (local ou global); sem registo público.
- **RLS em todas as tabelas** (`owner_id = auth.uid()`), FKs compostas que impedem associar dados de outra conta, acesso anónimo revogado.
- Bucket `client-photos` **privado**, políticas por pasta do utilizador, URLs assinadas de 1 hora; inserção de fotografias bloqueada sem consentimento.
- Consentimentos separados (fotografias / comunicações) com histórico automático e imutável.
- Exportação por cliente (JSON), cópia de segurança completa, anonimização e eliminação, política de retenção configurável.
- Service worker não guarda dados de clientes em cache; cache limpa ao terminar sessão.
- Cabeçalhos de segurança (HSTS, X-Frame-Options, nosniff, noindex) via `vercel.json`.

---

## 7. Utilização rápida

- **Botão “+”** (barra inferior no telemóvel, canto inferior direito no computador): adicionar cliente, novo atendimento, nova marcação, registar despesa, clientes para contactar, gerar mensagem.
- **Pesquisa global**: ícone de lupa (ou ⌘K / Ctrl+K).
- **Fluxo diário:** Agenda → tocar na marcação → *Confirmar presença* → no fim, *Concluir e registar atendimento*.
- **Fluxo comercial:** Contactar → *WhatsApp* → rever/editar a mensagem → *Abrir WhatsApp* → enviar → confirmar *Sim, registar contacto*. Quando a cliente responder, atualizar o estado em *Recuperação*.
- **Importar histórico:** registe atendimentos antigos com a data real — os ciclos de manutenção são calculados de imediato.
