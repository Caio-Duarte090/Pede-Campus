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

1. `database/schema.sql`
2. As migrations de `database/migrations/`, em ordem numérica (`001` até `005`)
3. `database/seed.sql` (se desejar carregar os dados de demonstração)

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
- Histórico local dos pedidos e acompanhamento do último pedido
- Selos e recompensas
- Perfil e preferências

### Empresa

- Visão geral
- Fila, notificações e histórico de pedidos
- Cadastro, edição e ativação/desativação de produtos
- Consulta do estoque
- Cadastro local de promoções
- Visualização dos dados da empresa

## Observações de integração

- A autenticação e os pedidos dependem do backend e do PostgreSQL configurados.
- O histórico exibido na área do cliente é mantido no armazenamento local do navegador, pois a API atual não possui uma rota de listagem de pedidos do cliente.
- A tela de promoções salva os registros no navegador; a API ainda não possui endpoints de campanhas.
- A API de produtos permite informar estoque inicial, mas ainda não oferece endpoint para ajustar o estoque depois do cadastro.
- Os dados de perfil do cliente são mantidos localmente nesta versão; a API atual não possui endpoint para edição do perfil.


### Recuperação de senha

A rota `#/esqueci-senha` apresenta o formulário de recuperação e pode ser testada pelo link da tela de login. Nesta entrega, o formulário é apenas visual/interativo: o envio de e-mail e a redefinição efetiva de senha ainda precisam de um provedor de e-mail e de endpoints seguros no backend.


### Conta de demonstração

Depois de executar `database/seed.sql`, use estes dados na opção **Cliente** da tela de login:

- E-mail: `ana.souza@example.com`
- Senha: `senha_demo_ana`

A senha do seed está em texto simples apenas para facilitar o primeiro teste; após o login, a API a substitui por um hash. Para testar a área da empresa, cadastre um estabelecimento pela tela de cadastro de empresa.

## Atualizações de promoções e estoque

Esta versão inclui promoções persistidas no PostgreSQL e aplicadas no servidor ao criar o pedido, além de ajuste de quantidade e data de validade por produto.

Antes de iniciar a aplicação em um banco já existente, execute a migração `database/migrations/006_promotions_stock_expiry.sql` (depois das migrações anteriores, especialmente `004_products_stock.sql`). Exemplo com PostgreSQL:

```bash
psql -U SEU_USUARIO -d SEU_BANCO -f database/migrations/006_promotions_stock_expiry.sql
```

Depois, inicie backend e frontend normalmente. A conta da empresa só consegue gerenciar produtos, estoque e promoções da própria loja. No checkout, o cliente verá apenas promoções ativas e dentro do período de validade da loja selecionada; o backend valida novamente a promoção e calcula o desconto antes de gravar o pedido.


## Atualizações de pedidos e pagamentos (dez/2026)

Para habilitar a etapa final de retirada, execute também `database/migrations/008_order_pickup_status.sql` no PostgreSQL já atualizado. A migration amplia as restrições de status de preparo e histórico para aceitar `retirado`.

O backend inicia uma rotina automática a cada minuto para cancelar pedidos não pagos após 10 minutos (Pix) ou 30 minutos (cartão), devolver o estoque e tentar cancelar a cobrança no Asaas. Configure `ASAAS_API_KEY`, `ASAAS_BASE_URL` e `ASAAS_WEBHOOK_TOKEN` no `.env` da raiz. O webhook precisa estar publicado em uma URL HTTPS acessível pelo Asaas para confirmar pagamentos automaticamente.

A fila da empresa exibe somente pedidos com pagamento aprovado. O fluxo de preparo agora permite `recebido` → `em_preparo` → `pronto` → `retirado`. A recusa está disponível em `POST /api/empresa/pedidos/:id/recusar`; quando a cobrança é do Asaas, o backend solicita o estorno.
