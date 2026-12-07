BEGIN;

ALTER TABLE PAGAMENTO
  ADD COLUMN IF NOT EXISTS asaas_charge_attempted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS asaas_cancel_after TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS pagamento_asaas_cancel_after_idx
  ON PAGAMENTO (asaas_cancel_after)
  WHERE asaas_cancel_after IS NOT NULL;

COMMIT;
