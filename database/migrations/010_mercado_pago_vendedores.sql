BEGIN;

CREATE TABLE IF NOT EXISTS mercado_pago_vendedor (
  id_empresa INTEGER PRIMARY KEY REFERENCES estabelecimento(id_empresa),
  collector_id VARCHAR(30) NOT NULL UNIQUE,
  credenciais TEXT NOT NULL,
  expira_em TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS mercado_pago_autorizacao (
  id_empresa INTEGER PRIMARY KEY REFERENCES estabelecimento(id_empresa),
  estado_hash CHAR(64) NOT NULL UNIQUE,
  expira_em TIMESTAMPTZ NOT NULL
);

COMMIT;
