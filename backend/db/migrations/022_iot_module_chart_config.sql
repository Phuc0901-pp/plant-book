-- +migrate Up

ALTER TABLE public.farm_iot_modules
  ADD COLUMN IF NOT EXISTS chart_config JSONB NOT NULL DEFAULT '[]'::jsonb;
