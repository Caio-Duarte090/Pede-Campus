CREATE TABLE CAMPUS (
    id_campus INTEGER PRIMARY KEY,
    nome VARCHAR(100),
    localizacao VARCHAR(255)
);

CREATE TABLE ESTABELECIMENTO (
    id_empresa INTEGER PRIMARY KEY,
    nome VARCHAR(100),
    localizacao_campus VARCHAR(255),
    cnpj VARCHAR(20),
    horario_funcionamento VARCHAR(100),
    FK_CAMPUS_id_campus INTEGER,

    FOREIGN KEY (FK_CAMPUS_id_campus)
        REFERENCES CAMPUS(id_campus)
);

CREATE TABLE CLIENTE (
    id_cliente INTEGER PRIMARY KEY,
    nome VARCHAR(100),
    senha VARCHAR(255),
    email VARCHAR(150),
    telefone VARCHAR(20),
    FK_CAMPUS_id_campus INTEGER,

    FOREIGN KEY (FK_CAMPUS_id_campus)
        REFERENCES CAMPUS(id_campus)
);

CREATE TABLE PROMOCAO (
    id_promocao INTEGER PRIMARY KEY,
    nome VARCHAR(100),
    percentual_desconto DECIMAL(5,2),
    data_inicio DATE,
    data_fim DATE,
    ativo BOOLEAN,
    FK_ESTABELECIMENTO_id_empresa INTEGER,

    FOREIGN KEY (FK_ESTABELECIMENTO_id_empresa)
        REFERENCES ESTABELECIMENTO(id_empresa)
);

CREATE TABLE PEDIDO (
    id_pedido SERIAL PRIMARY KEY,
    valor_total DECIMAL(10,2),
    codigo_retirada VARCHAR(50),
    data_hora_pedido TIMESTAMP,
    status VARCHAR(50),
    FK_CLIENTE_id_cliente INTEGER,
    FK_ESTABELECIMENTO_id_empresa INTEGER,
    FK_PROMOCAO_id_promocao INTEGER,
    idempotency_key UUID,
    payload_hash CHAR(64),
    nome_estabelecimento_snapshot VARCHAR(100),
    local_retirada_snapshot VARCHAR(255),
    status_preparo VARCHAR(30) NOT NULL DEFAULT 'recebido',

    FOREIGN KEY (FK_CLIENTE_id_cliente)
        REFERENCES CLIENTE(id_cliente),

    FOREIGN KEY (FK_ESTABELECIMENTO_id_empresa)
        REFERENCES ESTABELECIMENTO(id_empresa),

    FOREIGN KEY (FK_PROMOCAO_id_promocao)
        REFERENCES PROMOCAO(id_promocao),

    CONSTRAINT pedido_customer_idempotency_key_unique UNIQUE (FK_CLIENTE_id_cliente, idempotency_key),
    CONSTRAINT pedido_idempotency_pair_check CHECK ((idempotency_key IS NULL) = (payload_hash IS NULL)),
    CONSTRAINT pedido_pickup_code_unique UNIQUE (codigo_retirada),
    CONSTRAINT pedido_status_preparo_check CHECK (status_preparo IN ('recebido', 'em_preparo', 'pronto', 'cancelado'))
);

CREATE TABLE PEDIDO_STATUS_HISTORICO (
    id_status_historico SERIAL PRIMARY KEY,
    FK_PEDIDO_id_pedido INTEGER NOT NULL,
    status_preparo VARCHAR(30) NOT NULL,
    ator_tipo VARCHAR(20) NOT NULL,
    ator_id INTEGER,
    data_hora_status TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (FK_PEDIDO_id_pedido)
        REFERENCES PEDIDO(id_pedido),

    CONSTRAINT pedido_status_historico_status_check CHECK (status_preparo IN ('recebido', 'em_preparo', 'pronto', 'cancelado')),
    CONSTRAINT pedido_status_historico_actor_check CHECK (ator_tipo IN ('cliente', 'empresa', 'sistema'))
);

CREATE INDEX pedido_status_historico_pedido_idx
    ON PEDIDO_STATUS_HISTORICO (FK_PEDIDO_id_pedido, data_hora_status DESC);

CREATE TABLE NOTIFICACAO_EMPRESA (
    id_notificacao SERIAL PRIMARY KEY,
    FK_ESTABELECIMENTO_id_empresa INTEGER NOT NULL,
    FK_PEDIDO_id_pedido INTEGER NOT NULL,
    tipo VARCHAR(40) NOT NULL,
    mensagem VARCHAR(255) NOT NULL,
    data_hora_criacao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    data_hora_lida TIMESTAMP,

    FOREIGN KEY (FK_ESTABELECIMENTO_id_empresa)
        REFERENCES ESTABELECIMENTO(id_empresa),
    FOREIGN KEY (FK_PEDIDO_id_pedido)
        REFERENCES PEDIDO(id_pedido),

    CONSTRAINT notificacao_empresa_pedido_tipo_unique UNIQUE (FK_PEDIDO_id_pedido, tipo)
);

CREATE INDEX notificacao_empresa_inbox_idx
    ON NOTIFICACAO_EMPRESA (FK_ESTABELECIMENTO_id_empresa, data_hora_criacao DESC);

CREATE TABLE PAGAMENTO (
    id_pagamento SERIAL PRIMARY KEY,
    forma_pagamento VARCHAR(50),
    valor DECIMAL(10,2),
    status_pagamento VARCHAR(50),
    data_hora_pagamento TIMESTAMP,
    FK_PEDIDO_id_pedido INTEGER UNIQUE NOT NULL,

    FOREIGN KEY (FK_PEDIDO_id_pedido)
        REFERENCES PEDIDO(id_pedido)
);

CREATE TABLE PRODUTO (
    id_produto INTEGER PRIMARY KEY,
    descricao VARCHAR(255),
    nome VARCHAR(100),
    categoria VARCHAR(100),
    qtd_estoque INTEGER,
    preco_base DECIMAL(10,2),
    FK_ESTABELECIMENTO_id_empresa INTEGER,

    FOREIGN KEY (FK_ESTABELECIMENTO_id_empresa)
        REFERENCES ESTABELECIMENTO(id_empresa)
);

CREATE TABLE ITEM_PEDIDO (
    id_item_pedido SERIAL PRIMARY KEY,
    quantidade INTEGER,
    preco_unitario DECIMAL(10,2),
    FK_PRODUTO_id_produto INTEGER,
    FK_PEDIDO_id_pedido INTEGER,
    nome_produto_snapshot VARCHAR(100),

    FOREIGN KEY (FK_PRODUTO_id_produto)
        REFERENCES PRODUTO(id_produto),

    FOREIGN KEY (FK_PEDIDO_id_pedido)
        REFERENCES PEDIDO(id_pedido)
);

CREATE TABLE ESTOQUE (
    id_movimento INTEGER PRIMARY KEY,
    quantidade_atual INTEGER,
    data_atualizacao DATE,
    tipo_entrada_saida VARCHAR(50),
    FK_PRODUTO_id_produto INTEGER,

    FOREIGN KEY (FK_PRODUTO_id_produto)
        REFERENCES PRODUTO(id_produto)
);
