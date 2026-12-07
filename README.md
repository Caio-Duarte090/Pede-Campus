# PedeCampus

> **Seu intervalo merece ser mais tranquilo.** Faça seu pedido antes, acompanhe o preparo e retire no campus quando estiver pronto.

O **PedeCampus** é uma plataforma web *full-stack* desenvolvida para conectar estudantes e estabelecimentos comerciais dentro de campi universitários, agilizando pedidos, pagamentos e o acompanhamento em tempo real para evitar filas nos intervalos.

---

## 📋 Funcionalidades

### 👤 Área do Cliente (Estudante)
* **Autenticação e Perfil:** Cadastro de conta, login com token JWT e edição de dados cadastrais (nome, e-mail, telefone e campus).
* **Exploração de Catálogo:** Consulta de estabelecimentos por campus e visualização de cardápios/produtos disponíveis.
* **Pedidos e Acompanhamento:** Realização de pedidos antecipados e monitoramento do status de preparo até a retirada.

### 🏪 Painel da Empresa (Estabelecimento)
* **Gestão de Conta:** Cadastro comercial com CNPJ, horário de funcionamento, localização no campus e autenticação dedicada.
* **Controle de Cardápio:** Criação, edição e gerenciamento de produtos, preços e disponibilidade.
* **Gestão de Pedidos:** Recebimento de pedidos dos alunos e atualização do status de preparo.

---

## 🛠️ Tecnologias Utilizadas

| Camada | Tecnologias |
| :--- | :--- |
| **Front-end** | React, Vite, JavaScript (ES6+), HTML5, CSS3 |
| **Back-end** | Node.js, Express |
| **Banco de Dados** | PostgreSQL |
| **Segurança & Auth** | JSON Web Token (JWT), `bcrypt` |

---

## 📁 Estrutura do Projeto

```text
TI_PedeCampus/
├── backend/                # API REST em Node.js + Express
│   ├── src/
│   │   ├── routes/         # Rotas da aplicação (auth, clientes, empresas, produtos, pedidos)
│   │   └── server.js       # Ponto de entrada do servidor (porta 3001)
│   ├── .env                # Variáveis de ambiente (banco de dados, JWT, porta)
│   └── package.json
└── frontend/               # Aplicação web em React + Vite
    ├── src/
    │   └── ...             # Páginas e componentes (Login, Cadastro, Painel Empresa, Cliente)
    ├── vite.config.js      # Configuração do Vite e proxy para /api (porta 5173)
    └── package.json
