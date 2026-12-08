BEGIN;
-- Datas de validade dos produtos e movimentos de estoque.
ALTER TABLE PRODUTO ADD COLUMN IF NOT EXISTS data_validade DATE;
ALTER TABLE ESTOQUE ADD COLUMN IF NOT EXISTS observacao VARCHAR(255);
-- A tabela PROMOCAO já existe no esquema-base; garante sequência para novos cadastros.
CREATE SEQUENCE IF NOT EXISTS promocao_id_promocao_seq;
ALTER SEQUENCE promocao_id_promocao_seq OWNED BY PROMOCAO.id_promocao;
SELECT setval('promocao_id_promocao_seq', COALESCE((SELECT MAX(id_promocao) FROM PROMOCAO), 1), EXISTS (SELECT 1 FROM PROMOCAO));
ALTER TABLE PROMOCAO ALTER COLUMN id_promocao SET DEFAULT nextval('promocao_id_promocao_seq');
COMMIT;
