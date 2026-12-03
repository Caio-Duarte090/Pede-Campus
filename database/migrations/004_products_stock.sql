BEGIN;

-- Sequência automática para PRODUTO
CREATE SEQUENCE IF NOT EXISTS produto_id_produto_seq;

ALTER SEQUENCE produto_id_produto_seq
    OWNED BY PRODUTO.id_produto;

SELECT setval(
    'produto_id_produto_seq',
    COALESCE((SELECT MAX(id_produto) FROM PRODUTO), 1),
    EXISTS (SELECT 1 FROM PRODUTO)
);

ALTER TABLE PRODUTO
    ALTER COLUMN id_produto
    SET DEFAULT nextval('produto_id_produto_seq');


-- Sequência automática para ESTOQUE
CREATE SEQUENCE IF NOT EXISTS estoque_id_movimento_seq;

ALTER SEQUENCE estoque_id_movimento_seq
    OWNED BY ESTOQUE.id_movimento;

SELECT setval(
    'estoque_id_movimento_seq',
    COALESCE((SELECT MAX(id_movimento) FROM ESTOQUE), 1),
    EXISTS (SELECT 1 FROM ESTOQUE)
);

ALTER TABLE ESTOQUE
    ALTER COLUMN id_movimento
    SET DEFAULT nextval('estoque_id_movimento_seq');


-- Controle de ativação dos produtos
ALTER TABLE PRODUTO
    ADD COLUMN IF NOT EXISTS ativo BOOLEAN NOT NULL DEFAULT TRUE;

COMMIT;
