# Integração Asaas — PedeCampus

## 1. Variáveis de ambiente

No arquivo `.env` da raiz do projeto, mantenha as configurações atuais de PostgreSQL e JWT e acrescente:

```env
ASAAS_API_KEY=sua_chave_do_sandbox
ASAAS_BASE_URL=https://api-sandbox.asaas.com/v3
ASAAS_WEBHOOK_TOKEN=gere_um_segredo_aleatorio_com_pelo_menos_32_caracteres
```

Não use prefixo `VITE_` para a chave. Não compartilhe nem versione o `.env`. Gere o token de webhook no PowerShell com `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` e cole o resultado em `ASAAS_WEBHOOK_TOKEN`.

## 2. Atualizar o banco

No pgAdmin, abra o banco `pedecampus` > Query Tool e aplique as migrations pendentes na ordem descrita no README. A migration `007_asaas_payments.sql` cria o vínculo com o Asaas, e a `009_asaas_charge_attempt.sql` registra tentativas de cobrança para conciliação.

## 3. Iniciar

Na raiz do projeto, em um terminal:

```powershell
cd backend
npm.cmd install
npm.cmd run dev
```

Em outro terminal, na raiz do projeto:

```powershell
npm.cmd install
npm.cmd run dev
```

## 4. Diagnóstico da integração

Com o backend iniciado, abra `http://localhost:5173/api/pagamentos/asaas/diagnostico`. O endpoint informa se o PostgreSQL está conectado, se as migrations 007 e 009 estão prontas e se a chave do Sandbox foi carregada. Ele nunca retorna a chave.

Se `migration007` ou `migration009` aparecer como `missing_columns`, aplique a migration correspondente no banco `pedecampus`. Se `apiKey` aparecer como `missing_or_placeholder`, confira `ASAAS_API_KEY` no `.env` da raiz do projeto e reinicie o backend.

## 5. Dados do pagador

No checkout, o pagador informa CPF ou CNPJ. O backend envia esse documento ao Asaas, exigido para cadastrar o cliente pagador. O PedeCampus não persiste esse documento nesta integração.

## 6. Fluxo implementado

- O servidor cria/recupera o cliente no Asaas e gera a cobrança com o valor confirmado no banco.
- Pix: a tela recebe e exibe o QR Code e o código copia e cola.
- Cartão: o cliente é direcionado à página segura de pagamento do Asaas; o PedeCampus não recebe nem armazena número/CVV do cartão.
- A tela consulta o pedido periodicamente para atualizar a confirmação e o código de retirada.

## 7. Webhook

Configure no painel Sandbox do Asaas um webhook com URL pública HTTPS terminando em `/api/webhooks/asaas`, versão v3 e token de autenticação igual ao `ASAAS_WEBHOOK_TOKEN`. O endereço `localhost` não é acessível pelo Asaas; para testar localmente, use um túnel HTTPS confiável (por exemplo, ngrok) ou publique o backend em ambiente de teste. Habilite os eventos `PAYMENT_CONFIRMED`, `PAYMENT_RECEIVED`, `PAYMENT_OVERDUE`, `PAYMENT_DELETED` e `PAYMENT_REFUNDED`.

O webhook valida o header `asaas-access-token`. Nunca use a API Key como token do webhook.

Se um estorno ficar em `estorno_pendente`, confira a situação da cobrança no painel do Asaas e a entrega do evento `PAYMENT_REFUNDED` antes de solicitar outro estorno. Use o ID da cobrança para conciliar o registro do aplicativo com o do provedor.

## Observação

A integração está preparada para Sandbox. Antes de produção, troque a URL pela base de produção, use a chave de produção e valide a aprovação/recursos habilitados da conta Asaas. Testes reais dependem de credenciais e conta Sandbox válidas.
