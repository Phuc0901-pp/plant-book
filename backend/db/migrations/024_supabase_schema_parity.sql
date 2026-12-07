-- +migrate Up

ALTER TABLE public.plants
  ADD COLUMN IF NOT EXISTS phi_active_supply_name VARCHAR(255);

CREATE TABLE IF NOT EXISTS public.livestock_animals (
  id SERIAL PRIMARY KEY,
  farm_id INTEGER REFERENCES public.farms(id) ON DELETE CASCADE,
  tag_code VARCHAR(120),
  name VARCHAR(160),
  species VARCHAR(120),
  breed VARCHAR(120),
  gender VARCHAR(40),
  birth_date DATE,
  weight_kg DOUBLE PRECISION,
  health_status VARCHAR(80),
  vaccine_status VARCHAR(120),
  notes TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  is_deleted BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
