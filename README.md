# PedeCampus

Aplicação web para pedidos e retirada de produtos dentro do campus.

## Tecnologias

- Front-end: React + Vite
- API: Node.js + Express
- Banco de dados: PostgreSQL

## Estrutura

- `src/`: aplicação React
- `src/features/establishments/`: área do cliente e catálogo
- `src/features/customer/`: painel, pedidos, selos e perfil do cliente
- `src/features/company-workspace/`: painel e gestão da empresa
- `src/features/checkout/`: carrinho e finalização de pedidos
- `src/features/company-orders/`: fila, notificações e histórico de pedidos da empresa
- `backend/`: API Express e regras de negócio
- `database/`: schema, dados iniciais e migrations

## Como executar localmente

### 1. Preparar o banco

Crie um banco PostgreSQL chamado `pedecampus`.

Execute, nesta ordem, os arquivos SQL:

1. Rode `database/schema.sql`, que já inclui as alterações de `001` e `002`.
2. Para um ambiente de demonstração, rode `database/seed.sql`.
3. Aplique as migrações `003` a `008` em ordem numérica.
4. Para incluir a Cantina Ipê e seu cardápio de demonstração, rode `database/seed_cantina_ipe.sql`.

### 2. Configurar o backend

Na raiz do projeto, copie `.env.example` para `.env` e preencha os dados do PostgreSQL. No PowerShell do Windows, use:

```powershell
Copy-Item .env.example .env
```

Confira os valores no arquivo `.env` (principalmente `DB_PASSWORD`) e substitua `JWT_SECRET` por uma chave aleatória longa. As variáveis necessárias são:

```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=pedecampus
DB_USER=postgres
DB_PASSWORD=sua_senha_local
JWT_SECRET=uma-chave-aleatoria-longa
PORT=3001
```

Instale as dependências e inicie a API:

```powershell
cd backend
npm.cmd install
npm.cmd run dev
```

A API ficará disponível em `http://localhost:3001`.

### 3. Executar o front-end

Em outro terminal, na pasta raiz do projeto:

```powershell
npm.cmd install
npm.cmd run dev
```

Abra o endereço exibido pelo Vite (normalmente `http://localhost:5173`).

O Vite já está configurado para encaminhar as chamadas `/api` para `http://localhost:3001`.

## Fluxos disponíveis

### Cliente

- Página inicial com seleção de campus, busca de empresas e catálogo
- Carrinho e checkout
- Cadastro e login
- Painel do cliente
- Histórico da conta e acompanhamento de cada pedido, com atualização automática
- Selos por estabelecimento, consulta de saldo e resgate de recompensas
- Perfil e preferências

### Empresa

- Visão geral
- Fila, notificações, confirmação de retirada e histórico de pedidos
- Cadastro, edição e ativação/desativação de produtos
- Consulta do estoque
- Cadastro de promoções e configuração do programa de fidelidade
- Visualização dos dados da empresa

## Observações de integração

- A autenticação e os pedidos dependem do backend e do PostgreSQL configurados.
- Os dados de perfil do cliente são mantidos localmente nesta versão; a API atual não possui endpoint para edição do perfil.


### Recuperação de senha

A rota `#/esqueci-senha` apresenta o formulário de recuperação e pode ser testada pelo link da tela de login. Nesta entrega, o formulário é apenas visual/interativo: o envio de e-mail e a redefinição efetiva de senha ainda precisam de um provedor de e-mail e de endpoints seguros no backend.


### Conta de demonstração

Depois de executar `database/seed.sql`, use estes dados na opção **Cliente** da tela de login:

- E-mail: `ana.souza@example.com`
- Senha: `senha_demo_ana`

A senha do cliente de demonstração é armazenada inicialmente em texto simples. A API gera o hash após o primeiro login.

Após executar `database/seed_cantina_ipe.sql` no banco de demonstração, selecione **Empresa** na tela de login e use:

- E-mail: `empresa.demo@example.com`
- Senha: `PedeCampusDemo#2026`

## Atualizações de promoções e estoque

Esta versão inclui promoções persistidas no PostgreSQL e aplicadas no servidor ao criar o pedido, além de ajuste de quantidade e data de validade por produto.

Antes de iniciar a aplicação em um banco já existente, execute a migração `database/migrations/006_promotions_stock_expiry.sql` (depois das migrações anteriores, especialmente `004_products_stock.sql`). Exemplo com PostgreSQL:

```bash
psql -U SEU_USUARIO -d SEU_BANCO -f database/migrations/006_promotions_stock_expiry.sql
```

Depois, inicie backend e frontend normalmente. A conta da empresa só consegue gerenciar produtos, estoque e promoções da própria loja. No checkout, o cliente verá apenas promoções ativas e dentro do período de validade da loja selecionada; o backend valida novamente a promoção e calcula o desconto antes de gravar o pedido.

## Retirada e fidelidade

Para atualizar um banco existente, aplique a [migração 008](database/migrations/008_fidelidade.sql) depois da `007` e reinicie a API.

1. Em **Empresa → Fidelidade**, ative o programa, escolha o produto da recompensa e informe seu custo em selos.
2. Em **Empresa → Pedidos**, inicie o preparo, marque o pedido como pronto e confirme a retirada após a entrega. O código completo fica disponível após a confirmação do pagamento.
3. Cada pedido pago e entregue enquanto o programa estiver ativo concede um selo naquela loja. O programa começa sem crédito retroativo para pedidos já concluídos.
4. Em **Meus selos**, o cliente consulta o saldo de cada loja e resgata o produto quando tiver selos suficientes e houver estoque. O resgate gera um pedido de retirada sem cobrança e pode ser entregue pela fila da empresa.

Pedidos e saldos são vinculados à conta e consultados periodicamente no servidor.

## Publicação de demonstração na Vercel

O frontend Vite e a API Express usam o mesmo domínio. A configuração em `vercel.json` publica `dist` para o frontend e encaminha `/api` à função Express. No desenvolvimento, o proxy do Vite continua encaminhando a API para a porta 3001.

1. Na raiz, autentique a CLI com `npx vercel login` e vincule o projeto com `npx vercel link`.
2. Conecte um PostgreSQL, como Neon pelo Storage Marketplace. Configure `DATABASE_URL` com a conexão pooled e `DATABASE_URL_UNPOOLED` com a conexão direta para as migrações. A aplicação verifica o certificado TLS na conexão remota.
3. Configure `JWT_SECRET` e, para testar pagamentos, `ASAAS_API_KEY`, `ASAAS_BASE_URL=https://api-sandbox.asaas.com/v3` e `ASAAS_WEBHOOK_TOKEN`. Grave os valores nas variáveis de ambiente do projeto, sem prefixo `VITE_`.
4. Em um **banco novo**, baixe as variáveis do ambiente de teste em um arquivo local ignorado pelo Git e execute o script:

   ```powershell
   npx.cmd vercel env pull .env.local --environment=preview
   node --env-file=.env.local backend/scripts/migrate.js
   ```

   O script registra as migrações aplicadas e cria apenas os campus necessários ao cadastro. Cadastre a empresa e o cliente pelo aplicativo. Para um banco existente preparado manualmente, confira a última migração aplicada e execute apenas as pendentes.

5. Publique a demonstração com `npx vercel deploy`. Verifique `GET /api/health`, que deve retornar `database: connected`. Depois valide cadastro, pedidos, retirada e resgate na URL publicada. Para pagamentos do Sandbox, aponte o webhook do Asaas para `/api/webhooks/asaas` no domínio acessível ao provedor, usando o token configurado.

As credenciais da conta e os arquivos de ambiente ficam fora do Git.
