-- Checkout support. Prepared for manual application; do not run automatically.
BEGIN;

DO $$
BEGIN
    IF EXISTS (
        SELECT codigo_retirada FROM PEDIDO
        WHERE codigo_retirada IS NOT NULL
        GROUP BY codigo_retirada HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION 'Cannot add unique pickup-code constraint: legacy duplicate codigo_retirada values exist';
    END IF;
END $$;

ALTER TABLE PEDIDO ADD COLUMN idempotency_key UUID;
ALTER TABLE PEDIDO ADD COLUMN payload_hash CHAR(64);
ALTER TABLE PEDIDO ADD COLUMN nome_estabelecimento_snapshot VARCHAR(100);
ALTER TABLE PEDIDO ADD COLUMN local_retirada_snapshot VARCHAR(255);
ALTER TABLE ITEM_PEDIDO ADD COLUMN nome_produto_snapshot VARCHAR(100);

ALTER TABLE PEDIDO ADD CONSTRAINT pedido_customer_idempotency_key_unique
    UNIQUE (FK_CLIENTE_id_cliente, idempotency_key);
ALTER TABLE PEDIDO ADD CONSTRAINT pedido_idempotency_pair_check
    CHECK ((idempotency_key IS NULL) = (payload_hash IS NULL));
ALTER TABLE PEDIDO ADD CONSTRAINT pedido_pickup_code_unique
    UNIQUE (codigo_retirada);

CREATE SEQUENCE IF NOT EXISTS pedido_id_pedido_seq;
ALTER SEQUENCE pedido_id_pedido_seq OWNED BY PEDIDO.id_pedido;
ALTER TABLE PEDIDO ALTER COLUMN id_pedido SET DEFAULT nextval('pedido_id_pedido_seq');
SELECT setval('pedido_id_pedido_seq', COALESCE((SELECT MAX(id_pedido) FROM PEDIDO), 0) + 1, false);

CREATE SEQUENCE IF NOT EXISTS item_pedido_id_item_pedido_seq;
ALTER SEQUENCE item_pedido_id_item_pedido_seq OWNED BY ITEM_PEDIDO.id_item_pedido;
ALTER TABLE ITEM_PEDIDO ALTER COLUMN id_item_pedido SET DEFAULT nextval('item_pedido_id_item_pedido_seq');
SELECT setval('item_pedido_id_item_pedido_seq', COALESCE((SELECT MAX(id_item_pedido) FROM ITEM_PEDIDO), 0) + 1, false);

CREATE SEQUENCE IF NOT EXISTS pagamento_id_pagamento_seq;
ALTER SEQUENCE pagamento_id_pagamento_seq OWNED BY PAGAMENTO.id_pagamento;
ALTER TABLE PAGAMENTO ALTER COLUMN id_pagamento SET DEFAULT nextval('pagamento_id_pagamento_seq');
SELECT setval('pagamento_id_pagamento_seq', COALESCE((SELECT MAX(id_pagamento) FROM PAGAMENTO), 0) + 1, false);

COMMENT ON COLUMN PEDIDO.status IS 'Checkout orders can remain aguardando_pagamento and retain reserved stock until manual cancellation or pickup; no expiration scheduler is configured.';

COMMIT;
