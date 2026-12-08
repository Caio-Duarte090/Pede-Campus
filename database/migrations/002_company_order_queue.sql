-- Company order queue, durable notifications, and append-only preparation history.
-- Prepared for manual application after 001_checkout_support.sql; do not run automatically.
BEGIN;

ALTER TABLE PEDIDO
    ADD COLUMN status_preparo VARCHAR(30) NOT NULL DEFAULT 'recebido';

ALTER TABLE PEDIDO
    ADD CONSTRAINT pedido_status_preparo_check
    CHECK (status_preparo IN ('recebido', 'em_preparo', 'pronto', 'cancelado'));

UPDATE PEDIDO
   SET status_preparo = CASE
       WHEN status = 'em_preparo' THEN 'em_preparo'
       WHEN status IN ('concluido', 'pronto') THEN 'pronto'
       WHEN status = 'cancelado' THEN 'cancelado'
       ELSE 'recebido'
   END;

CREATE TABLE PEDIDO_STATUS_HISTORICO (
    id_status_historico SERIAL PRIMARY KEY,
    FK_PEDIDO_id_pedido INTEGER NOT NULL REFERENCES PEDIDO(id_pedido),
    status_preparo VARCHAR(30) NOT NULL,
    ator_tipo VARCHAR(20) NOT NULL,
    ator_id INTEGER,
    data_hora_status TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pedido_status_historico_status_check
        CHECK (status_preparo IN ('recebido', 'em_preparo', 'pronto', 'cancelado')),
    CONSTRAINT pedido_status_historico_actor_check
        CHECK (ator_tipo IN ('cliente', 'empresa', 'sistema'))
);

CREATE INDEX pedido_status_historico_pedido_idx
    ON PEDIDO_STATUS_HISTORICO (FK_PEDIDO_id_pedido, data_hora_status DESC);

-- Establish a baseline for orders that existed before preparation tracking.
INSERT INTO PEDIDO_STATUS_HISTORICO (FK_PEDIDO_id_pedido, status_preparo, ator_tipo, data_hora_status)
SELECT id_pedido, status_preparo, 'sistema', COALESCE(data_hora_pedido, CURRENT_TIMESTAMP) FROM PEDIDO;

CREATE TABLE NOTIFICACAO_EMPRESA (
    id_notificacao SERIAL PRIMARY KEY,
    FK_ESTABELECIMENTO_id_empresa INTEGER NOT NULL REFERENCES ESTABELECIMENTO(id_empresa),
    FK_PEDIDO_id_pedido INTEGER NOT NULL REFERENCES PEDIDO(id_pedido),
    tipo VARCHAR(40) NOT NULL,
    mensagem VARCHAR(255) NOT NULL,
    data_hora_criacao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    data_hora_lida TIMESTAMP,
    CONSTRAINT notificacao_empresa_pedido_tipo_unique UNIQUE (FK_PEDIDO_id_pedido, tipo)
);

CREATE INDEX notificacao_empresa_inbox_idx
    ON NOTIFICACAO_EMPRESA (FK_ESTABELECIMENTO_id_empresa, data_hora_criacao DESC);

COMMIT;
