# Pede Campus

## Rodar localmente

Pré-requisitos: PostgreSQL e Node.js 20.19+ na série 20, 22.13+ na série 22 ou 24+.

1. Em um banco PostgreSQL novo, execute `database/schema.sql` e, para carregar dados de demonstração, `database/seed.sql`. As migrations numeradas servem para atualizar um banco legado.
2. Copie `.env.example` para `.env` na raiz e preencha as informações do banco. Mantenha a API na porta 3001 para usar o proxy local do Vite.
3. Instale as dependências com `npm ci` e `npm --prefix backend ci`.
4. Em terminais separados, execute `npm --prefix backend run dev` e `npm run dev`. Abra o endereço exibido pelo Vite.

O catálogo e o carrinho funcionam na instalação local. A criação de pedidos e a fila da empresa exigem a integração da autenticação. Pix e cartão são registrados inicialmente como pendentes, e a cobrança depende do provedor de pagamento.

Para conferir o código e a compilação, execute `npm run lint` e `npm run build`.
