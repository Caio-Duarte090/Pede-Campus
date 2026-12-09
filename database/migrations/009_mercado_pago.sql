BEGIN;
ALTER TABLE PAGAMENTO
  ADD COLUMN IF NOT EXISTS mercado_pago_preference_id VARCHAR(120),
  ADD COLUMN IF NOT EXISTS mercado_pago_payment_id VARCHAR(120),
  ADD COLUMN IF NOT EXISTS mercado_pago_checkout_url TEXT,
  ADD COLUMN IF NOT EXISTS mercado_pago_preference_attempted_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS pagamento_mp_preference_unique
  ON PAGAMENTO(mercado_pago_preference_id) WHERE mercado_pago_preference_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS pagamento_mp_payment_unique
  ON PAGAMENTO(mercado_pago_payment_id) WHERE mercado_pago_payment_id IS NOT NULL;
COMMIT;
