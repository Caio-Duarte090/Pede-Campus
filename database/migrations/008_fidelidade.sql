BEGIN;

ALTER TABLE ESTABELECIMENTO
  ADD COLUMN IF NOT EXISTS fidelidade_ativa BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS fidelidade_produto_id INTEGER,
  ADD COLUMN IF NOT EXISTS fidelidade_custo INTEGER;
ALTER TABLE ESTABELECIMENTO DROP CONSTRAINT IF EXISTS estabelecimento_fidelidade_produto_fk;
ALTER TABLE ESTABELECIMENTO
  ADD CONSTRAINT estabelecimento_fidelidade_produto_fk FOREIGN KEY (fidelidade_produto_id) REFERENCES PRODUTO(id_produto);
ALTER TABLE ESTABELECIMENTO DROP CONSTRAINT IF EXISTS estabelecimento_fidelidade_custo_check;
ALTER TABLE ESTABELECIMENTO
  ADD CONSTRAINT estabelecimento_fidelidade_custo_check CHECK (fidelidade_custo IS NULL OR fidelidade_custo BETWEEN 1 AND 2147483647);
CREATE INDEX IF NOT EXISTS pedido_cliente_data_idx
  ON PEDIDO (FK_CLIENTE_id_cliente, data_hora_pedido DESC NULLS LAST, id_pedido DESC);

ALTER TABLE PEDIDO DROP CONSTRAINT IF EXISTS pedido_status_preparo_check;
ALTER TABLE PEDIDO ADD CONSTRAINT pedido_status_preparo_check CHECK (status_preparo IN ('recebido','em_preparo','pronto','concluido','cancelado'));
ALTER TABLE PEDIDO_STATUS_HISTORICO DROP CONSTRAINT IF EXISTS pedido_status_historico_status_check;
ALTER TABLE PEDIDO_STATUS_HISTORICO ADD CONSTRAINT pedido_status_historico_status_check CHECK (status_preparo IN ('recebido','em_preparo','pronto','concluido','cancelado'));

CREATE TABLE IF NOT EXISTS FIDELIDADE_SELO (
  id_selo SERIAL PRIMARY KEY,
  FK_CLIENTE_id_cliente INTEGER NOT NULL REFERENCES CLIENTE(id_cliente),
  FK_ESTABELECIMENTO_id_empresa INTEGER NOT NULL REFERENCES ESTABELECIMENTO(id_empresa),
  FK_PEDIDO_id_pedido INTEGER NOT NULL UNIQUE REFERENCES PEDIDO(id_pedido),
  data_hora_criacao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS fidelidade_selo_saldo_idx ON FIDELIDADE_SELO(FK_CLIENTE_id_cliente, FK_ESTABELECIMENTO_id_empresa);

CREATE TABLE IF NOT EXISTS FIDELIDADE_RESGATE (
  id_resgate SERIAL PRIMARY KEY,
  FK_CLIENTE_id_cliente INTEGER NOT NULL REFERENCES CLIENTE(id_cliente),
  FK_ESTABELECIMENTO_id_empresa INTEGER NOT NULL REFERENCES ESTABELECIMENTO(id_empresa),
  idempotency_key UUID NOT NULL,
  FK_PEDIDO_id_pedido INTEGER NOT NULL UNIQUE REFERENCES PEDIDO(id_pedido),
  selos_debitados INTEGER NOT NULL,
  data_hora_criacao TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(FK_CLIENTE_id_cliente, FK_ESTABELECIMENTO_id_empresa, idempotency_key)
);
ALTER TABLE FIDELIDADE_RESGATE DROP CONSTRAINT IF EXISTS fidelidade_resgate_selos_check;
ALTER TABLE FIDELIDADE_RESGATE ADD CONSTRAINT fidelidade_resgate_selos_check CHECK (selos_debitados > 0);
COMMIT;
