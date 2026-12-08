# Publicação em produção (Supabase + Vercel)

> Não use dados reais de clientes antes de concluir todos os passos e de rever as definições de segurança.

## 1. Supabase

1. Criar conta em https://supabase.com e um novo projeto:
   - **Região:** Europa (ex.: `eu-central-1` Frankfurt ou `eu-west-3` Paris) — dados de clientes ficam na UE.
   - Guardar a palavra-passe da base de dados num gestor de palavras-passe.
2. Aplicar as migrações a partir desta pasta:

   ```bash
   npx supabase login
   ```

   ```bash
   npx supabase link --project-ref <REFERENCIA_DO_PROJETO>
   ```

   ```bash
   npx supabase db push
   ```

   Isto cria todas as tabelas, triggers, políticas RLS, o bucket privado `client-photos` e as funções.
3. **Authentication → Sign In / Providers → Email**:
   - Desativar **Allow new users to sign up** (aplicação privada).
   - Manter *Confirm email* ativo.
   - Palavra-passe mínima: 10 caracteres, letras e números.
4. **Authentication → URL Configuration**:
   - *Site URL*: `https://<o-seu-dominio>`
   - *Redirect URLs*: `https://<o-seu-dominio>/redefinir-palavra-passe`
5. **Authentication → Users → Add user → Create new user**: email da Michelly, palavra-passe forte, *Auto Confirm User*.
6. **Authentication → SMTP Settings** (recomendado): configurar um SMTP próprio (ex.: Brevo, Resend, Postmark) para que os emails de recuperação cheguem de forma fiável. O SMTP de teste do Supabase tem limites muito baixos.
7. (Opcional, recomendado) **Authentication → Multi-Factor**: ativar TOTP se desejar 2FA.
8. **Database → Backups**: confirmar as cópias diárias (plano Pro) ou fazer cópias manuais regulares a partir da app (*Definições → Dados e RGPD*).
9. Executar os testes da base de dados contra o stack local antes de cada alteração de esquema (`npm run test:db`).

## 2. Vercel

1. Colocar o código num repositório Git (GitHub/GitLab/Bitbucket).
2. Em https://vercel.com → **Add New → Project** → importar o repositório. O `vercel.json` já define framework, build e cabeçalhos.
3. **Environment Variables** (Production e Preview):

   | Nome | Valor |
   | --- | --- |
   | `VITE_SUPABASE_URL` | `https://<ref>.supabase.co` |
   | `VITE_SUPABASE_ANON_KEY` | chave **anon / publishable** do projeto |

   Nunca a `service_role` / `secret`.
4. **Deploy**. Depois, em *Domains*, associar o domínio (se existir) e atualizar a *Site URL* no Supabase.
5. (Opcional) *Deployment Protection* para as pré-visualizações.

## 3. Instalação no iPhone

1. Abrir o endereço no **Safari**.
2. Iniciar sessão.
3. Botão **Partilhar** → **Adicionar ao ecrã principal**.
4. A app abre em ecrã inteiro, com ícone próprio, e atualiza-se automaticamente quando houver nova versão.

## 4. Lista de verificação de produção

- [ ] Registo público desativado no Supabase.
- [ ] Apenas a conta da Michelly existe em *Authentication → Users*.
- [ ] Variáveis da Vercel contêm só a chave pública.
- [ ] Redirect URL de recuperação configurado e testado.
- [ ] SMTP próprio configurado.
- [ ] Bucket `client-photos` aparece como **Private** em *Storage*.
- [ ] *Database → Advisors → Security* sem alertas críticos.
- [ ] Primeira cópia de segurança descarregada.

## Alternativa: GitHub Pages

O repositório inclui `.github/workflows/deploy-pages.yml`, que compila a aplicação e publica-a em
`https://<utilizador>.github.io/<repositório>/`.

1. No GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**
   (não usar "Deploy from a branch": isso publica o código-fonte e o site fica em branco).
2. **Settings → Secrets and variables → Actions → Variables**: criar `VITE_SUPABASE_URL` e
   `VITE_SUPABASE_ANON_KEY` (apenas a chave `anon`, nunca a `service_role`).
3. No Supabase, **Authentication → URL Configuration**: Site URL
   `https://<utilizador>.github.io/<repositório>/` e Redirect URL
   `https://<utilizador>.github.io/<repositório>/redefinir-palavra-passe`.
4. **Actions → Publicar no GitHub Pages → Run workflow** (ou fazer push).

Notas: o GitHub Pages não permite definir os cabeçalhos de segurança do `vercel.json`, e
num repositório gratuito o site exige que o repositório seja público. Para dados reais de
clientes, o Vercel continua a ser a opção recomendada.
