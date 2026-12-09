BEGIN;
ALTER TABLE PRODUTO
  ADD COLUMN IF NOT EXISTS imagem_bytes BYTEA,
  ADD COLUMN IF NOT EXISTS imagem_versao UUID;
ALTER TABLE PRODUTO ADD CONSTRAINT produto_foto_consistente CHECK (
  (imagem_bytes IS NULL AND imagem_versao IS NULL)
  OR (imagem_bytes IS NOT NULL AND imagem_versao IS NOT NULL AND imagem_path IS NULL
    AND octet_length(imagem_bytes) BETWEEN 1 AND 1048576)
);
COMMIT;
