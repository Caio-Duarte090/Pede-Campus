BEGIN;
ALTER TABLE PEDIDO DROP CONSTRAINT IF EXISTS pedido_status_preparo_check;
ALTER TABLE PEDIDO ADD CONSTRAINT pedido_status_preparo_check CHECK (status_preparo IN ('recebido', 'em_preparo', 'pronto', 'retirado', 'cancelado'));
ALTER TABLE PEDIDO_STATUS_HISTORICO DROP CONSTRAINT IF EXISTS pedido_status_historico_status_check;
ALTER TABLE PEDIDO_STATUS_HISTORICO ADD CONSTRAINT pedido_status_historico_status_check CHECK (status_preparo IN ('recebido', 'em_preparo', 'pronto', 'retirado', 'cancelado'));
COMMIT;
