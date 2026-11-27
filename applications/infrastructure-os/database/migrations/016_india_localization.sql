-- 016_india_localization.sql
-- India-first defaults and GST fields.
--
-- Additive only: no table is dropped, no existing value is rewritten and no
-- column is removed. Defaults apply to new records; existing showcase amounts
-- are restated deliberately by the showcase localization step.

-- Company master -----------------------------------------------------------
ALTER TABLE companies ALTER COLUMN currency SET DEFAULT 'INR';
ALTER TABLE companies ALTER COLUMN timezone SET DEFAULT 'Asia/Kolkata';
ALTER TABLE companies ADD COLUMN IF NOT EXISTS state_code text;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS district text;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS locality text;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS gstin text;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS pan text;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS billing_address_line1 text;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS billing_address_line2 text;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS billing_city text;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS billing_state_code text;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS billing_postal_code text;

-- Projects -----------------------------------------------------------------
ALTER TABLE projects ALTER COLUMN currency SET DEFAULT 'INR';
ALTER TABLE projects ADD COLUMN IF NOT EXISTS state_code text;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS district text;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS pin_code text;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS site_gstin text;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS place_of_supply text;

-- Commercial ---------------------------------------------------------------
ALTER TABLE boqs ALTER COLUMN currency SET DEFAULT 'INR';
ALTER TABLE boqs ADD COLUMN IF NOT EXISTS place_of_supply text;
ALTER TABLE boq_items ADD COLUMN IF NOT EXISTS hsn_sac text;
ALTER TABLE boq_items ADD COLUMN IF NOT EXISTS tax_treatment text NOT NULL DEFAULT 'taxable';
ALTER TABLE boq_items ADD COLUMN IF NOT EXISTS gst_rate numeric(6, 3) NOT NULL DEFAULT 18;

ALTER TABLE contracts ALTER COLUMN currency SET DEFAULT 'INR';
ALTER TABLE expenses ALTER COLUMN currency SET DEFAULT 'INR';

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS taxable_value numeric(16, 2) NOT NULL DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS cgst_amount numeric(16, 2) NOT NULL DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS sgst_amount numeric(16, 2) NOT NULL DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS igst_amount numeric(16, 2) NOT NULL DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS place_of_supply text;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS counterparty_gstin text;
ALTER TABLE invoice_lines ADD COLUMN IF NOT EXISTS hsn_sac text;
ALTER TABLE invoice_lines ADD COLUMN IF NOT EXISTS gst_rate numeric(6, 3) NOT NULL DEFAULT 18;
ALTER TABLE invoice_lines ADD COLUMN IF NOT EXISTS tax_treatment text NOT NULL DEFAULT 'taxable';

-- Procurement --------------------------------------------------------------
ALTER TABLE purchase_orders ALTER COLUMN currency SET DEFAULT 'INR';
ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS taxable_value numeric(16, 2) NOT NULL DEFAULT 0;
ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS cgst_amount numeric(16, 2) NOT NULL DEFAULT 0;
ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS sgst_amount numeric(16, 2) NOT NULL DEFAULT 0;
ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS igst_amount numeric(16, 2) NOT NULL DEFAULT 0;
ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS place_of_supply text;
ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS supplier_gstin text;
ALTER TABLE purchase_order_lines ADD COLUMN IF NOT EXISTS hsn_sac text;
ALTER TABLE purchase_order_lines ADD COLUMN IF NOT EXISTS gst_rate numeric(6, 3) NOT NULL DEFAULT 18;

ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS gstin text;
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS pan text;
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS state_code text;
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS district text;
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS postal_code text;
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS country text DEFAULT 'India';

-- Indian address on client records, when that table is present -------------
DO $$
BEGIN
  IF to_regclass('public.clients') IS NOT NULL THEN
    ALTER TABLE clients ADD COLUMN IF NOT EXISTS state_code text;
    ALTER TABLE clients ADD COLUMN IF NOT EXISTS gstin text;
    ALTER TABLE clients ADD COLUMN IF NOT EXISTS postal_code text;
    ALTER TABLE clients ADD COLUMN IF NOT EXISTS country text DEFAULT 'India';
  END IF;
END $$;

-- Configurable tax master ---------------------------------------------------
CREATE TABLE IF NOT EXISTS tax_rates (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  rate_percent numeric(6, 3) NOT NULL DEFAULT 18,
  kind text NOT NULL DEFAULT 'goods' CHECK (kind IN ('goods', 'services')),
  hsn_sac text,
  treatment text NOT NULL DEFAULT 'taxable',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS tax_rates_company_code_unique ON tax_rates (company_id, code);
