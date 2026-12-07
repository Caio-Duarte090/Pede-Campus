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

Em um banco vazio, execute os arquivos SQL nesta ordem:

1. `database/schema.sql`
2. As migrations de `database/migrations/`, de `003` a `010`, em ordem numérica
3. `database/seed.sql` (se desejar carregar os dados de demonstração)

O `schema.sql` já incorpora as migrations `001` e `002`. Em um banco existente, aplique apenas as migrations pendentes, em ordem, sem recriar o esquema.

### 2. Configurar o backend

Se ainda não existir um `.env` na raiz do projeto, copie `.env.example` e preencha os dados do PostgreSQL. No PowerShell do Windows, use:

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
- Cadastro de promoções
- Visualização dos dados da empresa

## Observações de integração

- A autenticação e os pedidos dependem do backend e do PostgreSQL configurados.
- O histórico exibido na área do cliente é mantido no armazenamento local do navegador, pois a API atual não possui uma rota de listagem de pedidos do cliente.
- Os dados de perfil do cliente são mantidos localmente nesta versão; a API atual não possui endpoint para edição do perfil.


### Recuperação de senha

A rota `#/esqueci-senha` apresenta o formulário de recuperação e pode ser testada pelo link da tela de login. Nesta entrega, o formulário é apenas visual/interativo: o envio de e-mail e a redefinição efetiva de senha ainda precisam de um provedor de e-mail e de endpoints seguros no backend.


### Conta de demonstração

Depois de executar `database/seed.sql`, use estes dados na opção **Cliente** da tela de login:

- E-mail: `ana.souza@example.com`
- Senha: `senha_demo_ana`

A senha do seed está em texto simples apenas para facilitar o primeiro teste; após o login, a API a substitui por um hash. Para testar a área da empresa, cadastre um estabelecimento pela tela de cadastro de empresa.

## Promoções e estoque

O PostgreSQL armazena as promoções e as quantidades e datas de validade dos produtos. A conta da empresa gerencia produtos, estoque e promoções da própria loja. O checkout mostra as promoções vigentes da loja selecionada. O backend valida a promoção e calcula o desconto antes de gravar o pedido.


## Pedidos e pagamentos

O backend inicia uma rotina automática a cada minuto para cancelar pedidos não pagos após 10 minutos (Pix) ou 30 minutos (cartão), devolver o estoque e tentar cancelar a cobrança no Asaas. Configure `ASAAS_API_KEY`, `ASAAS_BASE_URL` e `ASAAS_WEBHOOK_TOKEN` no `.env` da raiz. O webhook precisa estar publicado em uma URL HTTPS acessível pelo Asaas para confirmar pagamentos automaticamente.

A fila da empresa exibe somente pedidos com pagamento aprovado. O fluxo de preparo agora permite `recebido` → `em_preparo` → `pronto` → `retirado`. A recusa está disponível em `POST /api/empresa/pedidos/:id/recusar`; quando a cobrança é do Asaas, o backend solicita o estorno.

Após instalar a migration `009_asaas_charge_attempt.sql`, o backend pode conciliar uma tentativa de cobrança cujo resultado ficou incerto e reaproveitar o ID já emitido pelo Asaas. Pedidos ainda aguardando pagamento após um evento de vencimento ou cancelamento são encerrados na próxima execução da rotina de expiração, que devolve o estoque. Se o cancelamento remoto de uma cobrança falhar, ele fica registrado para nova tentativa.

A migration `010_loyalty.sql` cria as tabelas usadas para registrar retiradas e conceder selos quando o estabelecimento tem um programa de fidelidade ativo.
