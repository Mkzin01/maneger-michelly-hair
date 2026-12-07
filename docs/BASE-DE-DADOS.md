# Base de dados

Migrações em `supabase/migrations/`. Todas as tabelas têm `owner_id` (= `auth.uid()`), `created_at`, RLS ativo e forçado.

| Tabela | Conteúdo | Notas |
| --- | --- | --- |
| `profiles` | Preferências da conta | 1 linha por utilizador; janela de aviso, modelos de mensagem, retenção |
| `clients` | Clientes | Telefone em formato internacional; consentimentos; arquivo/anonimização |
| `consent_records` | Histórico de consentimentos | Preenchido por trigger; sem update/delete pela app |
| `services` | Catálogo de serviços | Categoria define o modelo de mensagem |
| `service_maintenance_rules` | Intervalos mín./recomendado/máx. | 1 por serviço; `requires_evaluation` |
| `appointments` | Agenda | `ends_at` por trigger; **exclusão GiST** impede sobreposições ativas |
| `treatments` | Atendimentos | Snapshot de nome/categoria do serviço; `final_price` gerado; `products_cost` por trigger |
| `treatment_products` | Produtos consumidos | Snapshot de nome, unidade e custo; triggers atualizam stock e custo |
| `products` | Stock | `unit_cost` gerado (preço ÷ embalagem) |
| `maintenance_reminders` | Ciclo por (cliente, serviço) | Último atendimento **concluído** via trigger; intervalo individual, adiamento, dispensa |
| `payments` | Pagamentos | Mantidos se a cliente for eliminada (`client_id` → NULL) |
| `expenses` | Despesas | Categorias: produtos, materiais, renda, publicidade, outros |
| `contact_history` | Contactos | `contacted_at` obrigatório exceto "por contactar" |
| `client_photos` | Metadados das fotografias | Inserção exige consentimento; caminho começa pelo `owner_id` |

## Integridade
- Chaves estrangeiras compostas `(id, owner_id)` impedem relacionar dados entre contas, mesmo com IDs conhecidos.
- `on delete set null (coluna)` preserva históricos (ex.: produto removido do catálogo mantém o snapshot no atendimento).
- Checks de formato (telefone, Instagram), valores não negativos, desconto ≤ preço, intervalos coerentes.

## Funções RPC (security invoker — sujeitas a RLS)
- `bootstrap_account()` — cria perfil e catálogo inicial (idempotente).
- `save_treatment(id, data)` — cria/atualiza atendimento + produtos + pagamento numa transação.
- `register_product_purchase(...)` — entrada de stock + despesa.
- `anonymize_client(id)` — anonimização RGPD.

## Storage
Bucket `client-photos` (privado, 15 MB, apenas imagens). Caminho `<user_id>/<client_id>/<uuid>.jpg`; políticas de leitura/escrita/remoção restritas à pasta do utilizador.
