-- +migrate Up
-- Phase 1 GS1 / VNUID Dual-DB Core (NAS PostgreSQL + Supabase compatible)
-- Pure PostgreSQL, Natural-Key idempotent, no hardcoded domain URLs.

CREATE TABLE IF NOT EXISTS public.gs1_identities (
  id BIGSERIAL PRIMARY KEY,
  identity_uuid UUID NOT NULL DEFAULT gen_random_uuid(),
  entity_type VARCHAR(32) NOT NULL CHECK (entity_type IN ('farm', 'plant', 'animal', 'lot', 'supply')),
  entity_id BIGINT NOT NULL,
  farm_id BIGINT,
  gln VARCHAR(13),
  gtin VARCHAR(14),
  lot_code VARCHAR(64),
  serial_number VARCHAR(64),
  expiry_yymmdd VARCHAR(6),
  gs1_path VARCHAR(255) NOT NULL,
  mode VARCHAR(16) NOT NULL DEFAULT 'sandbox' CHECK (mode IN ('sandbox', 'official')),
  vnuid_hash VARCHAR(128),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_gs1_identities_entity UNIQUE (entity_type, entity_id),
  CONSTRAINT uq_gs1_identities_path UNIQUE (gs1_path),
  CONSTRAINT chk_gs1_gln_format CHECK (gln IS NULL OR gln ~ '^\d{13}$'),
  CONSTRAINT chk_gs1_gtin_format CHECK (gtin IS NULL OR gtin ~ '^\d{8}(\d{4,6})?$'),
  CONSTRAINT chk_gs1_expiry_format CHECK (expiry_yymmdd IS NULL OR expiry_yymmdd ~ '^\d{6}$')
);

CREATE INDEX IF NOT EXISTS idx_gs1_identities_farm_id ON public.gs1_identities (farm_id);
CREATE INDEX IF NOT EXISTS idx_gs1_identities_gtin_serial ON public.gs1_identities (gtin, serial_number);
CREATE INDEX IF NOT EXISTS idx_gs1_identities_gln ON public.gs1_identities (gln);
CREATE INDEX IF NOT EXISTS idx_gs1_identities_updated_at ON public.gs1_identities (updated_at DESC);

CREATE TABLE IF NOT EXISTS public.rfid_epc_mapping (
  id BIGSERIAL PRIMARY KEY,
  rfid_15_digit VARCHAR(15) NOT NULL,
  rfid_hex VARCHAR(64),
  animal_id BIGINT,
  farm_id BIGINT,
  sgtin_path VARCHAR(255),
  country_code VARCHAR(3) NOT NULL DEFAULT '704',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_rfid_epc_15_digit UNIQUE (rfid_15_digit),
  CONSTRAINT chk_rfid_15_digit_format CHECK (rfid_15_digit ~ '^\d{15}$'),
  CONSTRAINT chk_rfid_country_code CHECK (country_code ~ '^\d{3}$')
);

CREATE INDEX IF NOT EXISTS idx_rfid_epc_animal_id ON public.rfid_epc_mapping (animal_id);
CREATE INDEX IF NOT EXISTS idx_rfid_epc_farm_id ON public.rfid_epc_mapping (farm_id);
CREATE INDEX IF NOT EXISTS idx_rfid_epc_sgtin_path ON public.rfid_epc_mapping (sgtin_path);
