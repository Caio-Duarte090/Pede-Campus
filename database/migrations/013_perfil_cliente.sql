BEGIN;
ALTER TABLE CLIENTE ADD COLUMN IF NOT EXISTS matricula VARCHAR(40);
CREATE UNIQUE INDEX IF NOT EXISTS cliente_email_normalizado_unique ON CLIENTE (LOWER(TRIM(email))) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS estabelecimento_cnpj_normalizado_unique ON ESTABELECIMENTO ((regexp_replace(cnpj, '[^0-9]', '', 'g')))
  WHERE regexp_replace(cnpj, '[^0-9]', '', 'g') <> '';
COMMIT;
