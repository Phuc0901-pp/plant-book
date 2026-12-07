-- +migrate Up
-- Phase 3 GS1 / VNUID Harvest Lots (LGTIN) & EPCIS 2.0 Outbox (Dual-DB NAS PostgreSQL <-> Supabase)
-- Pure PostgreSQL, Natural-Key idempotent, no hardcoded domain URLs.

CREATE TABLE IF NOT EXISTS public.harvest_lots (
  id BIGSERIAL PRIMARY KEY,
  lot_uuid UUID NOT NULL DEFAULT gen_random_uuid(),
  farm_id BIGINT NOT NULL,
  lot_code VARCHAR(64) NOT NULL,
  gtin VARCHAR(14) NOT NULL,
  lgtin_path VARCHAR(255) NOT NULL,
  expiry_yymmdd VARCHAR(6),
  harvest_date DATE NOT NULL DEFAULT CURRENT_DATE,
  quantity_kg NUMERIC(14,3) NOT NULL DEFAULT 0 CHECK (quantity_kg >= 0),
  source_plant_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  phi_verified BOOLEAN NOT NULL DEFAULT true,
  status VARCHAR(24) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'shipped', 'recalled', 'archived')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_harvest_lots_farm_code UNIQUE (farm_id, lot_code),
  CONSTRAINT uq_harvest_lots_lgtin_path UNIQUE (lgtin_path),
  CONSTRAINT chk_harvest_lots_gtin_format CHECK (gtin ~ '^\d{8}(\d{4,6})?$'),
  CONSTRAINT chk_harvest_lots_expiry_format CHECK (expiry_yymmdd IS NULL OR expiry_yymmdd ~ '^\d{6}$')
);

CREATE INDEX IF NOT EXISTS idx_harvest_lots_farm_updated ON public.harvest_lots (farm_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_harvest_lots_gtin_lot ON public.harvest_lots (gtin, lot_code);

CREATE TABLE IF NOT EXISTS public.vnuid_sync_outbox (
  id BIGSERIAL PRIMARY KEY,
  event_id VARCHAR(128) NOT NULL,
  entity_type VARCHAR(32) NOT NULL CHECK (entity_type IN ('farm', 'plant', 'animal', 'lot', 'supply', 'plant_log')),
  entity_id BIGINT NOT NULL,
  farm_id BIGINT,
  gs1_path VARCHAR(255) NOT NULL,
  biz_step VARCHAR(128) NOT NULL,
  epcis_payload JSONB NOT NULL,
  payload_sha256 VARCHAR(64) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'anchored', 'failed', 'dry_run')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_retry_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  tx_hash VARCHAR(128),
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_vnuid_outbox_event_id UNIQUE (event_id)
);

CREATE INDEX IF NOT EXISTS idx_vnuid_outbox_poll ON public.vnuid_sync_outbox (status, next_retry_at ASC, id ASC);
CREATE INDEX IF NOT EXISTS idx_vnuid_outbox_farm_created ON public.vnuid_sync_outbox (farm_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_vnuid_outbox_gs1_path ON public.vnuid_sync_outbox (gs1_path);
