# Proteção de dados (RGPD) — Michelly Hair Manager

Documento de apoio à conformidade com o Regulamento (UE) 2016/679 e a Lei n.º 58/2019 (Portugal).
Não substitui aconselhamento jurídico.

## Responsável pelo tratamento
Michelly Hair (a preencher: nome/NIF, morada, contacto).

## Dados tratados e finalidades

| Dados | Finalidade | Fundamento |
| --- | --- | --- |
| Nome, telefone | Marcações e prestação do serviço | Execução de contrato (art. 6.º/1/b) |
| Instagram, data de nascimento (opcionais) | Relação com a cliente | Interesse legítimo / consentimento |
| Histórico técnico (serviços, produtos, fórmulas, observações) | Qualidade e segurança dos procedimentos | Execução de contrato / interesse legítimo |
| Fotografias antes/depois | Acompanhamento técnico | **Consentimento** (registado separadamente) |
| Lembretes e convites por WhatsApp/SMS | Comunicação comercial | **Consentimento** (registado separadamente) |
| Pagamentos | Obrigações contabilísticas e fiscais | Obrigação legal (art. 6.º/1/c) |

Observações de saúde (ex.: alergias) devem limitar-se ao estritamente necessário para a segurança do procedimento.

## Medidas implementadas na aplicação

- **Minimização:** apenas o nome é obrigatório; restantes campos opcionais.
- **Consentimentos separados** (fotografias / comunicações comerciais), cada alteração registada automaticamente em `consent_records` (histórico imutável pela aplicação).
- **Fotografias:** só podem ser guardadas se o consentimento estiver ativo (regra na base de dados). Armazenamento privado, links temporários de 1 hora, redução de resolução antes do envio.
- **Comunicações:** mensagens nunca são enviadas automaticamente; o WhatsApp fica bloqueado para clientes sem consentimento comercial; contactos só são registados após confirmação da Michelly.
- **Acesso restrito:** conta única, sem registo público, Row Level Security em todas as tabelas, chave de serviço nunca exposta.
- **Direitos das titulares:**
  - *Acesso / portabilidade:* ficha da cliente → Privacidade → **Exportar dados (JSON)**.
  - *Retificação:* edição da ficha.
  - *Apagamento:* **Anonimizar** (remove dados pessoais, fotografias e mensagens, mantém valores faturados sem identificação) ou **Eliminar definitivamente**.
  - *Oposição a marketing:* desligar o consentimento de comunicações.
- **Retenção:** configurável (por omissão 5 anos sem atividade). *Definições → Dados e RGPD* lista as clientes que ultrapassaram o prazo para anonimização. Registos de faturação devem ser conservados pelo prazo legal (10 anos, art. 123.º CIRC / art. 52.º CIVA) — a anonimização preserva-os sem dados pessoais.
- **Cópias de segurança:** exportação completa em JSON; guardar cifrada (ex.: disco com FileVault/BitLocker ou cofre de ficheiros) e apagar cópias antigas segundo a política de retenção.
- **Localização:** projeto Supabase na UE.
- **Subcontratantes:** Supabase (base de dados/armazenamento) e Vercel (alojamento da aplicação) — rever e aceitar os respetivos DPA.

## Procedimento em caso de violação de dados
1. Terminar sessões em todos os dispositivos (*Definições → Segurança*) e alterar a palavra-passe.
2. Avaliar o impacto; se houver risco para as titulares, notificar a CNPD em 72 h (art. 33.º) e, se o risco for elevado, as clientes (art. 34.º).
3. Registar o incidente.

## Texto sugerido para recolha de consentimento (oral ou escrito)
> "Autoriza que a Michelly Hair tire fotografias do seu cabelo antes e depois do serviço, guardadas de forma privada e apenas para acompanhamento técnico?"
>
> "Autoriza receber lembretes de manutenção e convites por WhatsApp/SMS? Pode retirar esta autorização a qualquer momento."
