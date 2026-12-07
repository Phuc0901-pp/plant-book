const pool = require('../config/db');
const bcrypt = require('bcryptjs');
require('dotenv').config();

async function initDB() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        full_name VARCHAR(255),
        role VARCHAR(50) DEFAULT 'farmer',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS plant_schemas (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        fields JSONB NOT NULL DEFAULT '[]',
        created_by INTEGER REFERENCES users(id),
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS plants (
        id SERIAL PRIMARY KEY,
        public_slug VARCHAR(100) UNIQUE NOT NULL,
        schema_id INTEGER REFERENCES plant_schemas(id),
        plant_type VARCHAR(255),
        plant_variety VARCHAR(255),
        plant_age VARCHAR(100),
        health_status VARCHAR(100) DEFAULT 'Tốt',
        location TEXT,
        data JSONB NOT NULL DEFAULT '{}',
        cover_image TEXT,
        created_by INTEGER REFERENCES users(id),
        is_public BOOLEAN DEFAULT true,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS plant_media (
        id SERIAL PRIMARY KEY,
        plant_id INTEGER REFERENCES plants(id) ON DELETE CASCADE,
        object_name VARCHAR(500) NOT NULL,
        url TEXT NOT NULL,
        media_type VARCHAR(50) DEFAULT 'image',
        caption TEXT,
        uploaded_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS plant_logs (
        id SERIAL PRIMARY KEY,
        plant_id INTEGER REFERENCES plants(id) ON DELETE CASCADE,
        log_date DATE DEFAULT CURRENT_DATE,
        log_type VARCHAR(100),
        note TEXT,
        media_urls JSONB DEFAULT '[]',
        created_by INTEGER REFERENCES users(id),
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      ALTER TABLE plant_logs ADD COLUMN IF NOT EXISTS details JSONB DEFAULT '{}'
    `);
    await client.query(`
      ALTER TABLE plant_media ADD COLUMN IF NOT EXISTS delete_pending BOOLEAN DEFAULT false
    `);
    await client.query(`
      ALTER TABLE plant_logs ALTER COLUMN created_by DROP NOT NULL
    `);
    await client.query(`
      ALTER TABLE plant_logs ADD COLUMN IF NOT EXISTS edit_history JSONB DEFAULT '[]';
      ALTER TABLE plant_logs ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
      ALTER TABLE plant_logs ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN DEFAULT false;
      ALTER TABLE plant_logs ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL;
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS system_configs (
        key VARCHAR(255) PRIMARY KEY,
        value JSONB NOT NULL DEFAULT '[]',
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS app_versions (
        id SERIAL PRIMARY KEY,
        version_tag VARCHAR(50) NOT NULL UNIQUE,
        version_number VARCHAR(50) NOT NULL,
        build_number INTEGER DEFAULT 1,
        platform VARCHAR(50) DEFAULT 'all',
        min_supported_version VARCHAR(50) DEFAULT '1.0.0',
        apk_url TEXT DEFAULT '/PlantBook-Mobile-ERP-v1.3.5-universal.apk',
        release_notes TEXT,
        force_update BOOLEAN DEFAULT FALSE,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_app_versions_active ON app_versions(is_active, id DESC);
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS password_reset_requests (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        identity VARCHAR(255) NOT NULL,
        token VARCHAR(255) UNIQUE NOT NULL,
        note TEXT,
        status VARCHAR(50) DEFAULT 'pending',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        approved_at TIMESTAMPTZ
      )
    `);

    await client.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS is_online BOOLEAN DEFAULT false;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ DEFAULT NOW();
      ALTER TABLE users ADD COLUMN IF NOT EXISTS account_tier VARCHAR(20) DEFAULT 'normal';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS tier_expires_at TIMESTAMPTZ NULL;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS tier_admin_note TEXT NULL;
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS user_activities (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        activity_type VARCHAR(100) NOT NULL,
        description TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS data_audit_logs (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        user_name VARCHAR(255),
        action_type VARCHAR(50) NOT NULL,
        target_type VARCHAR(100) NOT NULL,
        record_id INTEGER,
        title VARCHAR(500) NOT NULL,
        old_data JSONB DEFAULT '{}',
        new_data JSONB DEFAULT '{}',
        note TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS farms (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        polygon_coordinates JSONB NOT NULL DEFAULT '[]',
        area NUMERIC,
        created_by INTEGER REFERENCES users(id),
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS farm_id INTEGER REFERENCES farms(id) ON DELETE SET NULL;
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS latitude NUMERIC;
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS longitude NUMERIC;
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS tree_code VARCHAR(100);
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS assigned_to_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;
    `);

    await client.query(`
      ALTER TABLE farms ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;
      ALTER TABLE farms ADD COLUMN IF NOT EXISTS latitude NUMERIC;
      ALTER TABLE farms ADD COLUMN IF NOT EXISTS longitude NUMERIC;
      ALTER TABLE farms ADD COLUMN IF NOT EXISTS puc_code VARCHAR(100);
      ALTER TABLE farms ADD COLUMN IF NOT EXISTS vietgap_cert_number VARCHAR(100);
      ALTER TABLE farms ADD COLUMN IF NOT EXISTS vietgap_cert_org VARCHAR(255);
      ALTER TABLE farms ADD COLUMN IF NOT EXISTS address TEXT;
      ALTER TABLE farms ADD COLUMN IF NOT EXISTS allow_view_plants BOOLEAN DEFAULT true;
      ALTER TABLE farms ADD COLUMN IF NOT EXISTS allow_shared_history BOOLEAN DEFAULT true;
      ALTER TABLE farms ADD COLUMN IF NOT EXISTS allow_shared_supplies BOOLEAN DEFAULT true;
      ALTER TABLE farms ADD COLUMN IF NOT EXISTS total_plants INTEGER DEFAULT 0;
      ALTER TABLE farms ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN DEFAULT false;
      ALTER TABLE farms ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL;
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS farm_iot_sensors (
        id SERIAL PRIMARY KEY,
        farm_id INTEGER UNIQUE REFERENCES farms(id) ON DELETE CASCADE,
        air_data JSONB NOT NULL DEFAULT '{}',
        soil_data JSONB NOT NULL DEFAULT '{}',
        water_data JSONB NOT NULL DEFAULT '{}',
        weather_forecast JSONB NOT NULL DEFAULT '[]',
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS user_notifications (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        farm_id INTEGER REFERENCES farms(id) ON DELETE SET NULL,
        title VARCHAR(255) NOT NULL,
        message TEXT NOT NULL,
        type VARCHAR(50) DEFAULT 'warning',
        is_read BOOLEAN DEFAULT false,
        is_archived BOOLEAN DEFAULT false,
        archived_at TIMESTAMPTZ NULL,
        rule_id INTEGER NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      ALTER TABLE user_notifications ADD COLUMN IF NOT EXISTS is_archived BOOLEAN DEFAULT false;
      ALTER TABLE user_notifications ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ NULL;
      ALTER TABLE user_notifications ADD COLUMN IF NOT EXISTS rule_id INTEGER NULL;
      ALTER TABLE user_notifications ADD COLUMN IF NOT EXISTS event_code VARCHAR(80);
      ALTER TABLE user_notifications ADD COLUMN IF NOT EXISTS severity VARCHAR(30) DEFAULT 'info';
      ALTER TABLE user_notifications ADD COLUMN IF NOT EXISTS sound_profile VARCHAR(30) DEFAULT 'chime';
      ALTER TABLE user_notifications ADD COLUMN IF NOT EXISTS entity_type VARCHAR(50);
      ALTER TABLE user_notifications ADD COLUMN IF NOT EXISTS entity_id INTEGER;
      ALTER TABLE user_notifications ADD COLUMN IF NOT EXISTS actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;
      ALTER TABLE user_notifications ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb;
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS user_notification_preferences (
        user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        sound_enabled BOOLEAN DEFAULT true,
        sound_profile VARCHAR(30) DEFAULT 'chime',
        quiet_hours_enabled BOOLEAN DEFAULT false,
        quiet_start VARCHAR(10) DEFAULT '22:00',
        quiet_end VARCHAR(10) DEFAULT '06:00',
        muted_categories JSONB DEFAULT '[]'::jsonb,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS user_push_tokens (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        platform VARCHAR(30) NOT NULL,
        token TEXT NOT NULL,
        device_label VARCHAR(120),
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(user_id, platform, token)
      );
      CREATE INDEX IF NOT EXISTS idx_user_notifications_user_unread ON user_notifications(user_id, is_read, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_user_push_tokens_user ON user_push_tokens(user_id, is_active);
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS user_alert_rules (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        farm_id INTEGER REFERENCES farms(id) ON DELETE CASCADE,
        title VARCHAR(255),
        category_type VARCHAR(50) DEFAULT 'warning',
        metric_key VARCHAR(100),
        metric_name VARCHAR(255),
        operator VARCHAR(10),
        threshold_value NUMERIC,
        unit VARCHAR(50) DEFAULT '%',
        action_type VARCHAR(100) DEFAULT 'Tưới nước',
        action_recommendation TEXT NOT NULL,
        alert_level VARCHAR(50) DEFAULT 'warning',
        conditions_json JSONB DEFAULT '[]',
        check_offline_iot BOOLEAN DEFAULT false,
        check_disease_history BOOLEAN DEFAULT false,
        reconfirm_event_type VARCHAR(100) NULL,
        is_enabled BOOLEAN DEFAULT true,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      ALTER TABLE user_alert_rules ADD COLUMN IF NOT EXISTS title VARCHAR(255);
      ALTER TABLE user_alert_rules ADD COLUMN IF NOT EXISTS category_type VARCHAR(50) DEFAULT 'warning';
      ALTER TABLE user_alert_rules ADD COLUMN IF NOT EXISTS conditions_json JSONB DEFAULT '[]';
      ALTER TABLE user_alert_rules ADD COLUMN IF NOT EXISTS check_offline_iot BOOLEAN DEFAULT false;
      ALTER TABLE user_alert_rules ADD COLUMN IF NOT EXISTS check_disease_history BOOLEAN DEFAULT false;
      ALTER TABLE user_alert_rules ADD COLUMN IF NOT EXISTS reconfirm_event_type VARCHAR(100) NULL;
      ALTER TABLE user_alert_rules ADD COLUMN IF NOT EXISTS match_type VARCHAR(10) DEFAULT 'AND';
      ALTER TABLE user_alert_rules ADD COLUMN IF NOT EXISTS notify_time_type VARCHAR(50) DEFAULT 'instant';
      ALTER TABLE user_alert_rules ADD COLUMN IF NOT EXISTS custom_time VARCHAR(20) DEFAULT '07:00';
      ALTER TABLE user_alert_rules ADD COLUMN IF NOT EXISTS frequency VARCHAR(50) DEFAULT 'always';
    `);

    await client.query(`
      ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(50);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS address TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS city VARCHAR(100);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS country VARCHAR(100);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS gender VARCHAR(20);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS approved BOOLEAN DEFAULT true;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS dob VARCHAR(50);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS plant_type VARCHAR(255);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS plant_variety VARCHAR(255);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS plant_age VARCHAR(100);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS farm_area NUMERIC;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS farm_id INTEGER REFERENCES farms(id) ON DELETE SET NULL;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS view_plants_scope VARCHAR(20) DEFAULT 'all';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS view_history_from_date DATE DEFAULT NULL;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS allow_shared_history BOOLEAN DEFAULT true;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS allow_view_supplies BOOLEAN DEFAULT true;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS rules_initialized BOOLEAN DEFAULT false;
    `);

    await client.query(`
      UPDATE users u
      SET farm_id = (SELECT id FROM farms WHERE user_id = u.id ORDER BY id ASC LIMIT 1)
      WHERE u.farm_id IS NULL AND EXISTS (SELECT 1 FROM farms WHERE user_id = u.id);
    `);

    await client.query(`
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS nfc_uid VARCHAR(100) UNIQUE;
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS planting_date DATE;
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS plot_code VARCHAR(100);
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS row_number INTEGER;
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS public_url TEXT;
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS gps_accuracy NUMERIC;
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS nfc_tagged_at TIMESTAMPTZ;
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS nfc_tagged_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS initial_yield NUMERIC DEFAULT 0;
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS past_diseases JSONB DEFAULT '[]';
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS initial_growth_stage VARCHAR(255);
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS notes TEXT;
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN DEFAULT false;
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL;
      CREATE INDEX IF NOT EXISTS idx_plants_farm_nfc ON plants (farm_id, UPPER(nfc_uid)) WHERE deleted_at IS NULL;
      CREATE INDEX IF NOT EXISTS idx_plants_unassigned_trees ON plants (farm_id, tree_code) WHERE (nfc_uid IS NULL OR nfc_uid = '') AND deleted_at IS NULL;
      CREATE INDEX IF NOT EXISTS idx_plants_farm_plot ON plants (farm_id, plot_code);

      CREATE TABLE IF NOT EXISTS farm_plots (
        id SERIAL PRIMARY KEY,
        farm_id INTEGER REFERENCES farms(id) ON DELETE CASCADE,
        plot_code VARCHAR(100) NOT NULL,
        plot_name VARCHAR(255),
        description TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(farm_id, plot_code)
      );
      ALTER TABLE farm_plots ADD COLUMN IF NOT EXISTS total_rows INTEGER DEFAULT 10;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_farm_plots_unique ON farm_plots(farm_id, plot_code);
      CREATE INDEX IF NOT EXISTS idx_farm_plots_farm ON farm_plots(farm_id);
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS devices (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        device_type VARCHAR(100) NOT NULL,
        status VARCHAR(50) DEFAULT 'Hoạt động',
        farm_id INTEGER REFERENCES farms(id) ON DELETE SET NULL,
        last_connection TIMESTAMPTZ DEFAULT NOW(),
        ip_address VARCHAR(50),
        battery_level INTEGER,
        secret_token VARCHAR(255),
        last_seen TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS farm_iot_modules (
        id SERIAL PRIMARY KEY,
        customer_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        farm_id INTEGER NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
        device_id INTEGER REFERENCES devices(id) ON DELETE SET NULL,
        device_name VARCHAR(160) NOT NULL,
        device_type VARCHAR(80) NOT NULL DEFAULT 'weather_station',
        vendor_name VARCHAR(120) NOT NULL DEFAULT '',
        vendor_logo_url TEXT NOT NULL DEFAULT '',
        protocol_preset VARCHAR(40) NOT NULL DEFAULT 'custom',
        http_method VARCHAR(10) NOT NULL DEFAULT 'GET' CHECK (http_method IN ('GET', 'POST')),
        api_page_url TEXT NOT NULL,
        telemetry_api_url TEXT NOT NULL DEFAULT '',
        request_body_encrypted TEXT NOT NULL DEFAULT '',
        headers_encrypted TEXT NOT NULL DEFAULT '',
        poll_interval_sec INTEGER NOT NULL DEFAULT 300,
        render_mode VARCHAR(32) NOT NULL DEFAULT 'AUTO',
        iframe_blocked BOOLEAN NOT NULL DEFAULT false,
        last_response_type VARCHAR(64) NOT NULL DEFAULT '',
        last_http_status INTEGER,
        last_error TEXT NOT NULL DEFAULT '',
        last_pulled_at TIMESTAMPTZ,
        is_active BOOLEAN NOT NULL DEFAULT true,
        chart_config JSONB NOT NULL DEFAULT '[]'::jsonb,
        uid_bindings JSONB NOT NULL DEFAULT '[]'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_farm_iot_modules_farm_active ON farm_iot_modules (farm_id, is_active);
      ALTER TABLE farm_iot_modules ADD COLUMN IF NOT EXISTS chart_config JSONB NOT NULL DEFAULT '[]'::jsonb;
      ALTER TABLE farm_iot_modules ADD COLUMN IF NOT EXISTS uid_bindings JSONB NOT NULL DEFAULT '[]'::jsonb;
      ALTER TABLE farm_iot_sensors ADD COLUMN IF NOT EXISTS normalized_readings JSONB DEFAULT '[]'::jsonb;
      ALTER TABLE farm_iot_sensors ADD COLUMN IF NOT EXISTS device_meta JSONB DEFAULT '{}'::jsonb;
      ALTER TABLE farm_iot_sensors ADD COLUMN IF NOT EXISTS source_module_id INTEGER REFERENCES farm_iot_modules(id) ON DELETE SET NULL;
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS supplies (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        category VARCHAR(50) NOT NULL,
        name VARCHAR(255) NOT NULL,
        unit VARCHAR(50) NOT NULL,
        package_size VARCHAR(100),
        unit_price NUMERIC NOT NULL DEFAULT 0,
        stock_quantity NUMERIC DEFAULT 0,
        note TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    await client.query(`
      ALTER TABLE supplies ADD COLUMN IF NOT EXISTS package_size VARCHAR(100);
      ALTER TABLE supplies ADD COLUMN IF NOT EXISTS package_qty NUMERIC DEFAULT 1;
      ALTER TABLE supplies ADD COLUMN IF NOT EXISTS package_unit VARCHAR(50);
      ALTER TABLE supplies ADD COLUMN IF NOT EXISTS package_price NUMERIC DEFAULT 0;
      ALTER TABLE supplies ADD COLUMN IF NOT EXISTS unit_price_small NUMERIC DEFAULT 0;
      ALTER TABLE supplies ADD COLUMN IF NOT EXISTS image_url TEXT;
      ALTER TABLE supplies ADD COLUMN IF NOT EXISTS fertilizer_type VARCHAR(100);
      ALTER TABLE supplies ADD COLUMN IF NOT EXISTS farm_id INTEGER REFERENCES farms(id) ON DELETE CASCADE;

      UPDATE supplies
      SET
        package_price = CASE WHEN COALESCE(package_price, 0) = 0 THEN unit_price ELSE package_price END,
        unit_price = CASE WHEN COALESCE(package_qty, 1) > 1 AND unit_price >= COALESCE(package_price, unit_price) THEN (CASE WHEN COALESCE(package_price, 0) > 0 THEN package_price ELSE unit_price END) / package_qty ELSE unit_price END,
        unit_price_small = CASE WHEN COALESCE(package_qty, 1) > 1 THEN (CASE WHEN COALESCE(package_price, 0) > 0 THEN package_price ELSE unit_price END) / (package_qty * 1000) ELSE unit_price END
      WHERE COALESCE(package_qty, 1) > 1;
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS supply_usages (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        supply_id INTEGER REFERENCES supplies(id) ON DELETE CASCADE,
        farm_id INTEGER REFERENCES farms(id) ON DELETE SET NULL,
        plant_id INTEGER REFERENCES plants(id) ON DELETE SET NULL,
        usage_date DATE NOT NULL DEFAULT CURRENT_DATE,
        quantity NUMERIC NOT NULL DEFAULT 1,
        unit_price NUMERIC NOT NULL DEFAULT 0,
        total_cost NUMERIC NOT NULL DEFAULT 0,
        note TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS fixed_assets (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        farm_id INTEGER REFERENCES farms(id) ON DELETE SET NULL,
        name VARCHAR(255) NOT NULL,
        category VARCHAR(100) NOT NULL,
        year INTEGER NOT NULL DEFAULT 2024,
        cost NUMERIC NOT NULL DEFAULT 0,
        life INTEGER NOT NULL DEFAULT 5,
        note TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      ALTER TABLE supplies ADD COLUMN IF NOT EXISTS phi_days INTEGER DEFAULT 0;
      ALTER TABLE supplies ADD COLUMN IF NOT EXISTS active_ingredient VARCHAR(255);
      ALTER TABLE supplies ADD COLUMN IF NOT EXISTS target_pests VARCHAR(255);
      ALTER TABLE supplies ADD COLUMN IF NOT EXISTS safety_interval_note TEXT;
      ALTER TABLE supplies ADD COLUMN IF NOT EXISTS fertilizer_composition TEXT;
      ALTER TABLE supplies ADD COLUMN IF NOT EXISTS updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
      ALTER TABLE supplies ADD COLUMN IF NOT EXISTS updated_by_name VARCHAR(255);
      ALTER TABLE supplies ADD COLUMN IF NOT EXISTS batch_no VARCHAR(120);
      ALTER TABLE supplies ADD COLUMN IF NOT EXISTS expiry_date DATE;
      ALTER TABLE supplies ADD COLUMN IF NOT EXISTS min_stock_alert NUMERIC(12,3) DEFAULT 0;

      CREATE TABLE IF NOT EXISTS supply_restock_logs (
        id SERIAL PRIMARY KEY,
        supply_id INTEGER REFERENCES supplies(id) ON DELETE CASCADE,
        farm_id INTEGER REFERENCES farms(id) ON DELETE SET NULL,
        user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        operator_name VARCHAR(255),
        added_qty NUMERIC(12,3) NOT NULL,
        added_base_qty NUMERIC(12,3) NOT NULL,
        package_price NUMERIC(15,2) DEFAULT 0,
        unit_price NUMERIC(15,2) DEFAULT 0,
        batch_no VARCHAR(120),
        expiry_date DATE,
        note TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      ALTER TABLE farms ADD COLUMN IF NOT EXISTS puc_code VARCHAR(100);
      ALTER TABLE farms ADD COLUMN IF NOT EXISTS vietgap_cert_number VARCHAR(100);
      ALTER TABLE farms ADD COLUMN IF NOT EXISTS vietgap_cert_date DATE;
      ALTER TABLE farms ADD COLUMN IF NOT EXISTS vietgap_cert_org VARCHAR(255);

      ALTER TABLE plants ADD COLUMN IF NOT EXISTS phi_until_date DATE;
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS phi_status VARCHAR(50) DEFAULT 'safe';
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS last_pesticide_date DATE;
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS last_pesticide_name VARCHAR(255);

      ALTER TABLE plant_logs ADD COLUMN IF NOT EXISTS batch_code VARCHAR(150);
      ALTER TABLE plant_logs ADD COLUMN IF NOT EXISTS puc_code VARCHAR(100);
      ALTER TABLE plant_logs ADD COLUMN IF NOT EXISTS operator_name VARCHAR(255);
      ALTER TABLE plant_logs ADD COLUMN IF NOT EXISTS equipment_used VARCHAR(255);
      ALTER TABLE plant_logs ADD COLUMN IF NOT EXISTS is_phi_violation BOOLEAN DEFAULT false;
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS ai_knowledge_articles (
        id SERIAL PRIMARY KEY,
        category VARCHAR(100) NOT NULL DEFAULT 'Kỹ thuật Canh tác',
        title VARCHAR(255) NOT NULL,
        topic_keywords TEXT,
        content TEXT NOT NULL,
        priority INTEGER NOT NULL DEFAULT 5,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS ai_training_qa (
        id SERIAL PRIMARY KEY,
        category VARCHAR(100) NOT NULL DEFAULT 'Hỏi Đáp Thường Gặp',
        sample_questions TEXT NOT NULL,
        expected_answer TEXT NOT NULL,
        keywords VARCHAR(255),
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS ai_training_logs (
        id SERIAL PRIMARY KEY,
        action VARCHAR(50) NOT NULL,
        target_type VARCHAR(50) NOT NULL,
        target_id INTEGER,
        details JSONB DEFAULT '{}',
        admin_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        ip_address VARCHAR(100),
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS ai_unanswered_queries (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        user_query TEXT NOT NULL,
        bot_response TEXT,
        user_feedback VARCHAR(20) DEFAULT 'unanswered',
        status VARCHAR(50) DEFAULT 'pending',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      -- NFC Tags Inventory & NTAG213 Security Architecture
      CREATE TABLE IF NOT EXISTS nfc_tags_inventory (
        id SERIAL PRIMARY KEY,
        farm_id INTEGER REFERENCES farms(id) ON DELETE CASCADE,
        nfc_uid VARCHAR(100) UNIQUE NOT NULL,
        status VARCHAR(50) DEFAULT 'unassigned',
        plant_id INTEGER REFERENCES plants(id) ON DELETE SET NULL,
        last_counter INT DEFAULT 0,
        hmac_signature VARCHAR(128) NULL,
        signature VARCHAR(128) NULL,
        lock_password_hash VARCHAR(128) NULL,
        last_scanned_lat NUMERIC NULL,
        last_scanned_lng NUMERIC NULL,
        last_scanned_at TIMESTAMPTZ NULL,
        scanned_at TIMESTAMPTZ DEFAULT NOW(),
        assigned_at TIMESTAMPTZ DEFAULT NOW(),
        tagged_at TIMESTAMPTZ NULL,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        created_by INTEGER REFERENCES users(id)
      );

      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS farm_id INTEGER REFERENCES farms(id) ON DELETE CASCADE;
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'unassigned';
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS plant_id INTEGER REFERENCES plants(id) ON DELETE SET NULL;
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS last_counter INT DEFAULT 0;
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS hmac_signature VARCHAR(128) NULL;
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS signature VARCHAR(128) NULL;
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS lock_password_hash VARCHAR(128) NULL;
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS last_scanned_lat NUMERIC NULL;
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS last_scanned_lng NUMERIC NULL;
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS last_scanned_at TIMESTAMPTZ NULL;
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS scanned_at TIMESTAMPTZ DEFAULT NOW();
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS assigned_at TIMESTAMPTZ DEFAULT NOW();
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS tagged_at TIMESTAMPTZ NULL;
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES users(id);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_nfc_tags_inventory_uid_uniq ON nfc_tags_inventory(nfc_uid);
      CREATE INDEX IF NOT EXISTS idx_nfc_inventory_farm ON nfc_tags_inventory(farm_id);
      CREATE INDEX IF NOT EXISTS idx_nfc_inventory_uid ON nfc_tags_inventory(nfc_uid);
      CREATE INDEX IF NOT EXISTS idx_nfc_inventory_status ON nfc_tags_inventory(status);

      ALTER TABLE farms ADD COLUMN IF NOT EXISTS geofence_radius_meters NUMERIC DEFAULT 8.0;
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS geofence_radius_meters NUMERIC DEFAULT 8.0;

      -- NFC Security Audit Logs Table
      CREATE TABLE IF NOT EXISTS nfc_security_audit_logs (
        id SERIAL PRIMARY KEY,
        farm_id INTEGER REFERENCES farms(id) ON DELETE CASCADE,
        plant_id INTEGER REFERENCES plants(id) ON DELETE SET NULL,
        nfc_uid VARCHAR(100) NOT NULL,
        scanned_counter INT,
        last_counter INT,
        scanned_lat NUMERIC,
        scanned_lng NUMERIC,
        plant_lat NUMERIC,
        plant_lng NUMERIC,
        distance_meters NUMERIC,
        status VARCHAR(50) NOT NULL,
        severity VARCHAR(20) DEFAULT 'INFO',
        notes TEXT,
        scanned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_plants_farm_id ON plants(farm_id);
      CREATE INDEX IF NOT EXISTS idx_plants_health ON plants(health_status);
      CREATE INDEX IF NOT EXISTS idx_plants_phi_status ON plants(phi_status);
      CREATE INDEX IF NOT EXISTS idx_farms_user_id ON farms(user_id);
      CREATE INDEX IF NOT EXISTS idx_supply_usages_farm_date ON supply_usages(farm_id, usage_date);
      CREATE INDEX IF NOT EXISTS idx_fixed_assets_farm_year ON fixed_assets(farm_id, year);

      -- GIN Index for JSONB details and data
      CREATE INDEX IF NOT EXISTS idx_plant_logs_details_gin ON plant_logs USING gin (details jsonb_path_ops);
      CREATE INDEX IF NOT EXISTS idx_plants_data_gin ON plants USING gin (data jsonb_path_ops);

      -- Composite indexes for time series and GPS spatial mapping
      CREATE INDEX IF NOT EXISTS idx_plant_logs_plant_date ON plant_logs(plant_id, log_date DESC);
      CREATE INDEX IF NOT EXISTS idx_plant_logs_type ON plant_logs(log_type);
      CREATE INDEX IF NOT EXISTS idx_plant_logs_is_deleted ON plant_logs(is_deleted) WHERE is_deleted IS TRUE;
      CREATE INDEX IF NOT EXISTS idx_plants_coords ON plants(latitude, longitude) WHERE latitude IS NOT NULL AND longitude IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_ai_knowledge_active ON ai_knowledge_articles(is_active, priority DESC);
      CREATE INDEX IF NOT EXISTS idx_ai_training_qa_active ON ai_training_qa(is_active);
      CREATE TABLE IF NOT EXISTS saved_reports (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        farm_id INTEGER REFERENCES farms(id) ON DELETE SET NULL,
        plant_id INTEGER REFERENCES plants(id) ON DELETE SET NULL,
        title VARCHAR(255) NOT NULL,
        standard_code VARCHAR(80) DEFAULT 'vietgap_globalgap_iso',
        standard_label TEXT DEFAULT '',
        categories JSONB DEFAULT '[]'::jsonb,
        from_date VARCHAR(20),
        to_date VARCHAR(20),
        total_logs INTEGER DEFAULT 0,
        report_html TEXT NOT NULL,
        report_meta JSONB DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_saved_reports_user_created ON saved_reports(user_id, created_at DESC);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS failed_login_attempts INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ;
      CREATE INDEX IF NOT EXISTS idx_plant_logs_plant_active_latest ON plant_logs(plant_id, log_date DESC, id DESC) WHERE is_deleted IS NOT TRUE;
      CREATE INDEX IF NOT EXISTS idx_supply_restock_logs_supply ON supply_restock_logs(supply_id, created_at DESC);
      ALTER TABLE devices ADD COLUMN IF NOT EXISTS secret_token VARCHAR(255);
      ALTER TABLE devices ADD COLUMN IF NOT EXISTS last_seen TIMESTAMPTZ;
      CREATE TABLE IF NOT EXISTS iot_readings (
        id SERIAL PRIMARY KEY,
        device_id INTEGER REFERENCES devices(id) ON DELETE CASCADE,
        farm_id INTEGER REFERENCES farms(id) ON DELETE CASCADE,
        metric_key VARCHAR(100) NOT NULL,
        metric_value NUMERIC(12, 4) NOT NULL,
        unit VARCHAR(32),
        battery_level INTEGER,
        recorded_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_iot_readings_farm_recorded ON iot_readings(farm_id, recorded_at DESC);
      ALTER TABLE plant_logs ADD COLUMN IF NOT EXISTS cost NUMERIC(14,2) DEFAULT 0;
      ALTER TABLE plant_logs ADD COLUMN IF NOT EXISTS client_uuid VARCHAR(100);
      ALTER TABLE plant_logs ADD COLUMN IF NOT EXISTS prev_log_hash VARCHAR(64);
      ALTER TABLE plant_logs ADD COLUMN IF NOT EXISTS record_hash VARCHAR(64);
      ALTER TABLE plant_logs ADD COLUMN IF NOT EXISTS is_locked BOOLEAN DEFAULT true;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_plant_logs_client_uuid_uniq ON plant_logs(client_uuid) WHERE client_uuid IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_plants_farm_plot_type ON plants(farm_id, plot_code, plant_type) WHERE deleted_at IS NULL;
      CREATE INDEX IF NOT EXISTS idx_plant_logs_date_type ON plant_logs(log_date DESC, log_type) WHERE is_deleted IS NOT TRUE;
    `);

    const defaultConfigs = [
      { key: 'fertilizers', value: JSON.stringify(["Phân NPK 16-16-8", "Phân hữu cơ trùn quế", "Phân bón lá Đầu Trâu", "Phân chuồng hoai mục"]) },
      { key: 'pesticides', value: JSON.stringify(["Thuốc trừ sâu sinh học", "Thuốc trừ bệnh Anvil", "Thuốc trừ nấm Ridomil Gold", "Chất kích thích sinh trưởng Atonik"]) },
      { key: 'water_methods', value: JSON.stringify(["Tưới tay thủ công", "Tưới nhỏ giọt", "Tưới phun mưa", "Tưới phun sương"]) },
      { key: 'leaf_cut_reasons', value: JSON.stringify(["Lá già úa/vàng", "Lá bị sâu bệnh hại", "Tỉa cành tạo tán", "Tỉa bớt lá thông thoáng"]) },
      { key: 'flower_prune_reasons', value: JSON.stringify(["Tỉa hoa tàn", "Tỉa bớt nụ còi", "Tỉa cành tạo dáng", "Kích thích ra chồi mới"]) },
      { key: 'labor_work_types', value: JSON.stringify(["Cắt cành / Tỉa lá tạo tán", "Tỉa hoa / Tỉa trái non", "Làm cỏ / Vệ sinh gốc", "Bao trái / Chống cành", "Thụ phấn bổ sung", "Bón phân / Phun thuốc thuê ngoài"]) },
      { key: 'fruit_audit_stages', value: JSON.stringify(["Đậu quả", "Quả non", "Quả chín"]) }
    ];

    for (const config of defaultConfigs) {
      await client.query(`
        INSERT INTO system_configs (key, value)
        VALUES ($1, $2)
        ON CONFLICT (key) DO NOTHING
      `, [config.key, config.value]);
    }

    await client.query(`
      INSERT INTO app_versions (
        version_tag, version_number, build_number, platform,
        min_supported_version, apk_url, release_notes, force_update, is_active
      )
      VALUES (
        'v1.3.5',
        '1.3.5',
        19,
        'all',
        '1.0.0',
        '/PlantBook-Mobile-ERP-v1.3.5-universal.apk',
        'Chuẩn hóa kiến trúc Gallagher 8.30, Bảo mật phần cứng NTAG213 4 lớp, Chuỗi băm bất biến ISO 27001 & Tín chỉ Carbon IPCC Tier-2.',
        FALSE,
        TRUE
      )
      ON CONFLICT (version_tag) DO NOTHING;
    `);

    await client.query(`
      INSERT INTO system_configs (key, value, updated_at)
      VALUES ('app_version', '{"version": "1.3.5", "versionTag": "v1.3.5", "buildNumber": 19, "releaseDate": "2026-10-16"}'::jsonb, NOW())
      ON CONFLICT (key) DO NOTHING;
    `);

    const adminEmail = process.env.ADMIN_EMAIL || 'admin@tanbaocorp.vn';
    const adminPass = process.env.ADMIN_PASSWORD || 'Tanbao@123';
    const existing = await client.query('SELECT id FROM users WHERE email=$1', [adminEmail]);
    if (existing.rows.length === 0) {
      const hash = await bcrypt.hash(adminPass, 12);
      await client.query(
        'INSERT INTO users (email, password_hash, full_name, role) VALUES ($1,$2,$3,$4)',
        [adminEmail, hash, 'Quản trị viên Tanbao Corp', 'admin']
      );
      console.log(`✅ Admin user created: ${adminEmail}`);
    } else {
      console.log(`ℹ️  Admin user already exists: ${adminEmail}`);
    }

    await client.query(`
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL;

      CREATE TABLE IF NOT EXISTS audit_logs (
        id SERIAL PRIMARY KEY,
        action_type VARCHAR(100) NOT NULL,
        table_name VARCHAR(100) NOT NULL,
        record_id VARCHAR(100),
        user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        old_data JSONB,
        new_data JSONB,
        ip_address VARCHAR(100),
        notes TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_plants_farm_deleted ON plants(farm_id, deleted_at);
      CREATE INDEX IF NOT EXISTS idx_plants_tree_code ON plants(tree_code);
      CREATE INDEX IF NOT EXISTS idx_plants_gps ON plants(latitude, longitude) WHERE latitude IS NOT NULL AND longitude IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_audit_logs_table_record ON audit_logs(table_name, record_id);
      CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action_type);
      CREATE INDEX IF NOT EXISTS idx_plant_logs_hashchain ON plant_logs(id DESC) WHERE is_deleted IS NOT TRUE AND record_hash IS NOT NULL;
    `);

    let shouldRunLegacyCleanup = true;
    try {
      const flagRes = await client.query(`SELECT value FROM system_configs WHERE key = 'legacy_data_normalization_v135' LIMIT 1`);
      if (flagRes.rows.length > 0 && flagRes.rows[0].value === 'done') {
        shouldRunLegacyCleanup = false;
      }
    } catch (_) {}

    if (shouldRunLegacyCleanup) {
      try {
        await client.query(`
          UPDATE plants
          SET latitude = longitude, longitude = latitude
          WHERE latitude > 90 AND longitude <= 90;
        `);
      } catch (_) {}

      try {
        await client.query(`
          UPDATE farms f
          SET user_id = u.id
          FROM users u
          WHERE u.farm_id = f.id AND u.role != 'admin' AND (f.user_id IS NULL OR f.user_id IN (SELECT id FROM users WHERE role = 'admin'));
        `);
      } catch (_) {}

      try {
        await client.query(`
          UPDATE plant_logs SET log_type = 'Thu hoạch' WHERE (log_type ILIKE '%thu%ho%ch%' OR log_type ILIKE '%harvest%' OR details::text ILIKE '%fruit_count%' OR details::text ILIKE '%price_per_tree%') AND log_type != 'Thu hoạch' AND log_type != 'Kiểm toán quả' AND NOT (details ? 'audit_stage') AND details->>'fruit_stage' IS NULL;
          UPDATE plant_logs SET log_type = 'Bón phân' WHERE (log_type ILIKE '%ph%n%' AND log_type ILIKE '%B%') AND log_type NOT ILIKE '%thu%ho%ch%' AND log_type != 'Bón phân';
          UPDATE plant_logs SET log_type = 'Phun thuốc' WHERE (log_type ILIKE '%phun%' OR (log_type ILIKE '%thu%c%' AND log_type NOT ILIKE '%thu%ho%ch%' AND log_type NOT ILIKE '%harvest%')) AND log_type != 'Phun thuốc';
          UPDATE plant_logs SET log_type = 'Tưới nước' WHERE (log_type ILIKE '%t%i%n%c%' OR log_type ILIKE '%t%i%') AND log_type != 'Tưới nước';
          UPDATE plant_logs SET log_type = 'Cắt lá' WHERE log_type ILIKE '%c%t%l%' AND log_type != 'Cắt lá';
          UPDATE plant_logs SET log_type = 'Tỉa hoa' WHERE (log_type ILIKE '%t%a%hoa%' OR log_type ILIKE '%t%a%') AND log_type != 'Tỉa hoa';
          UPDATE plant_logs SET log_type = 'Thụ phấn' WHERE log_type ILIKE '%th%ph%n%' AND log_type != 'Thụ phấn';
          UPDATE plant_logs SET log_type = 'Bệnh cây' WHERE (log_type ILIKE '%b%nh%c%y%' OR log_type ILIKE '%b%nh%') AND log_type != 'Bệnh cây';

          UPDATE plant_logs
          SET log_type = 'Thu hoạch'
          WHERE (
            details::text ILIKE '%fruit_count%'
            OR details::text ILIKE '%price_per_tree%'
            OR details::text ILIKE '%total_revenue%'
            OR details::text ILIKE '%avg_price_per_fruit%'
            OR (details::text ILIKE '%"quality"%' AND details::text ILIKE '%Loại%')
            OR (equipment_used ILIKE '%kéo%' AND details::text ILIKE '%"kg"%' AND log_type = 'Phun thuốc')
          ) AND log_type != 'Thu hoạch' AND log_type != 'Kiểm toán quả' AND NOT (details ? 'audit_stage') AND details->>'fruit_stage' IS NULL;

          UPDATE supply_usages SET note = 'Tự động từ nhật ký [Bón phân] tại vườn' WHERE note LIKE '%T%đ%ng t%nh%t k%[B%' OR note LIKE '%[B%n%ph%n]%';
        `);
        await client.query(`
          INSERT INTO system_configs (key, value)
          VALUES ('legacy_data_normalization_v135', '"done"'::jsonb)
          ON CONFLICT (key) DO UPDATE SET value = '"done"'::jsonb, updated_at = NOW();
        `);
        console.log('✅ Đã chạy 1 lần chuẩn hóa toàn bộ dữ liệu lịch sử & UTF-8 trong CSDL (Migration v1.3.5).');
      } catch (utfErr) {
        console.warn('Cảnh báo chuẩn hóa UTF-8 DB:', utfErr.message);
      }
    }

    try {
      await client.query(`
        ALTER TABLE users ADD COLUMN IF NOT EXISTS sub_role VARCHAR(50) DEFAULT 'farm_owner';
        ALTER TABLE users ADD COLUMN IF NOT EXISTS parent_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS allow_view_finance BOOLEAN DEFAULT true;
        ALTER TABLE farms ADD COLUMN IF NOT EXISTS global_did VARCHAR(140);
        ALTER TABLE farms ADD COLUMN IF NOT EXISTS api_enabled BOOLEAN DEFAULT true;
        ALTER TABLE farms ADD COLUMN IF NOT EXISTS api_key_version INTEGER DEFAULT 1;
        ALTER TABLE plants ADD COLUMN IF NOT EXISTS global_did VARCHAR(140);
        ALTER TABLE plants ADD COLUMN IF NOT EXISTS entity_class VARCHAR(30) DEFAULT 'plant';
        ALTER TABLE plants ADD COLUMN IF NOT EXISTS biomass_dbh_cm NUMERIC(8,2);
        ALTER TABLE plants ADD COLUMN IF NOT EXISTS canopy_height_m NUMERIC(8,2);
        ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS issue_level INTEGER DEFAULT 1;
        ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS card_type VARCHAR(50) DEFAULT 'NTAG213_HMAC_GEOFENCE';
        ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS trace_flag BOOLEAN DEFAULT false;
        ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS valid_from TIMESTAMPTZ DEFAULT NOW();
        ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS valid_until TIMESTAMPTZ;
        ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS chuid_hash VARCHAR(128);
        ALTER TABLE plant_logs ADD COLUMN IF NOT EXISTS prev_log_hash VARCHAR(64);
        ALTER TABLE plant_logs ADD COLUMN IF NOT EXISTS record_hash VARCHAR(64);
        ALTER TABLE plant_logs ADD COLUMN IF NOT EXISTS is_locked BOOLEAN DEFAULT true;

        UPDATE farms
        SET global_did = 'did:agtech:vn:' || COALESCE(NULLIF(REGEXP_REPLACE(puc_code, '[^a-zA-Z0-9_-]', '', 'g'), ''), 'farm-' || id::text)
        WHERE global_did IS NULL;

        UPDATE plants
        SET global_did = 'did:agtech:vn:farm-' || COALESCE(farm_id::text, '0') || ':' || COALESCE(entity_class, 'plant') || ':' || COALESCE(public_slug::text, id::text)
        WHERE global_did IS NULL;
      `);
    } catch (migErr) {
      console.warn('Cảnh báo khởi tạo cột Gallagher 8.30 / ISO 27001:', migErr.message);
    }

    try {
      await client.query(`
        UPDATE nfc_tags_inventory n
        SET farm_id = COALESCE(p.farm_id, n.farm_id),
            plant_id = p.id,
            status = 'assigned',
            tagged_at = COALESCE(n.tagged_at, p.updated_at, NOW()),
            assigned_at = COALESCE(n.assigned_at, p.updated_at, NOW()),
            last_scanned_lat = COALESCE(p.latitude, n.last_scanned_lat),
            last_scanned_lng = COALESCE(p.longitude, n.last_scanned_lng),
            updated_at = NOW()
        FROM plants p
        WHERE p.deleted_at IS NULL
          AND p.nfc_uid IS NOT NULL
          AND TRIM(p.nfc_uid) != ''
          AND (
            UPPER(TRIM(n.nfc_uid)) = UPPER(TRIM(p.nfc_uid))
            OR UPPER(regexp_replace(n.nfc_uid, '[^A-Za-z0-9]', '', 'g')) = UPPER(regexp_replace(p.nfc_uid, '[^A-Za-z0-9]', '', 'g'))
          )
          AND (n.plant_id IS DISTINCT FROM p.id OR n.farm_id IS DISTINCT FROM p.farm_id OR n.status != 'assigned');

        INSERT INTO nfc_tags_inventory (nfc_uid, farm_id, plant_id, status, assigned_at, tagged_at, last_scanned_lat, last_scanned_lng, created_by)
        SELECT DISTINCT ON (UPPER(TRIM(p.nfc_uid)))
          UPPER(TRIM(p.nfc_uid)),
          p.farm_id,
          p.id,
          'assigned',
          COALESCE(p.updated_at, NOW()),
          COALESCE(p.updated_at, NOW()),
          p.latitude,
          p.longitude,
          p.created_by
        FROM plants p
        WHERE p.nfc_uid IS NOT NULL
          AND TRIM(p.nfc_uid) != ''
          AND p.deleted_at IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM nfc_tags_inventory n
            WHERE UPPER(regexp_replace(n.nfc_uid, '[^A-Za-z0-9]', '', 'g')) = UPPER(regexp_replace(p.nfc_uid, '[^A-Za-z0-9]', '', 'g'))
          )
        ORDER BY UPPER(TRIM(p.nfc_uid)), p.id DESC
        ON CONFLICT (nfc_uid) DO UPDATE
        SET farm_id = COALESCE(EXCLUDED.farm_id, nfc_tags_inventory.farm_id),
            plant_id = EXCLUDED.plant_id,
            status = 'assigned',
            assigned_at = COALESCE(nfc_tags_inventory.assigned_at, EXCLUDED.assigned_at),
            tagged_at = COALESCE(nfc_tags_inventory.tagged_at, EXCLUDED.tagged_at),
            last_scanned_lat = COALESCE(EXCLUDED.last_scanned_lat, nfc_tags_inventory.last_scanned_lat),
            last_scanned_lng = COALESCE(EXCLUDED.last_scanned_lng, nfc_tags_inventory.last_scanned_lng),
            updated_at = NOW();
      `);
      console.log('✅ Đã đối soát và đồng bộ 2 chiều Kho Thẻ NFC (nfc_tags_inventory <-> plants).');
    } catch (nfcSyncErr) {
      console.warn('Cảnh báo đồng bộ kho thẻ NFC khi khởi động:', nfcSyncErr.message);
    }

    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS signed_report_certificates (
          id SERIAL PRIMARY KEY,
          cert_uuid VARCHAR(64) UNIQUE NOT NULL,
          farm_id INTEGER REFERENCES farms(id) ON DELETE SET NULL,
          plant_id INTEGER REFERENCES plants(id) ON DELETE SET NULL,
          standard_code VARCHAR(80) DEFAULT 'vietgap_globalgap_iso',
          document_sha256 VARCHAR(64) NOT NULL,
          merkle_root VARCHAR(64) NOT NULL,
          signature_b64 TEXT NOT NULL,
          signer_cn VARCHAR(255) NOT NULL,
          signer_org VARCHAR(255) DEFAULT 'Tan Bao Sai Gon AgTech',
          cert_serial VARCHAR(128) NOT NULL,
          cert_fingerprint_sha256 VARCHAR(64) NOT NULL,
          total_logs INTEGER DEFAULT 0,
          issued_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
          issued_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_signed_pdf_cert_uuid ON signed_report_certificates(cert_uuid);
        CREATE INDEX IF NOT EXISTS idx_signed_pdf_doc_sha256 ON signed_report_certificates(document_sha256);
        CREATE INDEX IF NOT EXISTS idx_signed_pdf_farm_id ON signed_report_certificates(farm_id);
      `);
    } catch (pdfMigErr) {
      console.warn('Cảnh báo khởi tạo bảng signed_report_certificates:', pdfMigErr.message);
    }

    try {
      await client.query(`
        ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_enabled BOOLEAN DEFAULT false;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret_enc TEXT;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_backup_codes_hash JSONB DEFAULT '[]'::jsonb;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS allowed_ips TEXT[];
        CREATE TABLE IF NOT EXISTS security_incidents (
          id SERIAL PRIMARY KEY,
          event_type VARCHAR(80) NOT NULL,
          severity VARCHAR(20) DEFAULT 'high',
          user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
          ip_address VARCHAR(80),
          route_path VARCHAR(255),
          details JSONB DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_security_incidents_created_at ON security_incidents(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_security_incidents_user_id ON security_incidents(user_id);
      `);
    } catch (secMigErr) {
      console.warn('Cảnh báo khởi tạo bảng security_incidents:', secMigErr.message);
    }

    await client.query('COMMIT');
    console.log('✅ Database schema initialized');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ DB init error:', err);
    throw err;
  } finally {
    client.release();
  }

  if (process.env.ENABLE_DEMO_SEED === 'true') {
    try {
      const { seedDurianRi6LK } = require('../scripts/seed_durian_ri6_lk');
      await seedDurianRi6LK();
      console.log('✅ Dữ liệu mẫu Cây Sầu Riêng Ri6 20 năm tuổi (Trang trại Long Khánh) đã được cập nhật vào CSDL');
    } catch (seedErr) {
      console.warn('⚠️ Cảnh báo khởi tạo dữ liệu mẫu sầu riêng:', seedErr.message);
    }
  }
}

module.exports = initDB;
