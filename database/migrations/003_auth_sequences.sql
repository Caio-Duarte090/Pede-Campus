
BEGIN;

-- Sequência automática para CLIENTE
CREATE SEQUENCE IF NOT EXISTS cliente_id_cliente_seq;

ALTER SEQUENCE cliente_id_cliente_seq
    OWNED BY CLIENTE.id_cliente;

SELECT setval(
    'cliente_id_cliente_seq',
    COALESCE((SELECT MAX(id_cliente) FROM CLIENTE), 1),
    EXISTS (SELECT 1 FROM CLIENTE)
);

ALTER TABLE CLIENTE
    ALTER COLUMN id_cliente
    SET DEFAULT nextval('cliente_id_cliente_seq');


-- Sequência automática para ESTABELECIMENTO
CREATE SEQUENCE IF NOT EXISTS estabelecimento_id_empresa_seq;

ALTER SEQUENCE estabelecimento_id_empresa_seq
    OWNED BY ESTABELECIMENTO.id_empresa;

SELECT setval(
    'estabelecimento_id_empresa_seq',
    COALESCE((SELECT MAX(id_empresa) FROM ESTABELECIMENTO), 1),
    EXISTS (SELECT 1 FROM ESTABELECIMENTO)
);

ALTER TABLE ESTABELECIMENTO
    ALTER COLUMN id_empresa
    SET DEFAULT nextval('estabelecimento_id_empresa_seq');

COMMIT;
