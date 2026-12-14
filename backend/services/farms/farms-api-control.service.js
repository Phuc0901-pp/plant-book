const crypto = require('crypto');
const pool = require('../../config/db');
const { delCacheByPattern } = require('../../config/redis');

let _farmApiColumnsEnsured = false;
async function ensureFarmApiColumns() {
  if (_farmApiColumnsEnsured) return;
  try {
    await pool.query(`
      ALTER TABLE farms ADD COLUMN IF NOT EXISTS api_enabled BOOLEAN DEFAULT true;
      ALTER TABLE farms ADD COLUMN IF NOT EXISTS api_key_version INTEGER DEFAULT 1;
      ALTER TABLE farms ADD COLUMN IF NOT EXISTS global_did VARCHAR(120);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS sub_role VARCHAR(40) DEFAULT 'owner';
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS global_did VARCHAR(120);
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS entity_class VARCHAR(30) DEFAULT 'plant';
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS biomass_dbh_cm NUMERIC(8,2) DEFAULT 18.5;
      ALTER TABLE plants ADD COLUMN IF NOT EXISTS canopy_height_m NUMERIC(8,2) DEFAULT 4.5;
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS issue_level INTEGER DEFAULT 1;
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS card_type VARCHAR(50) DEFAULT 'NTAG213_CRYPTO';
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS trace_flag BOOLEAN DEFAULT false;
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS chuid_hash VARCHAR(128);
      ALTER TABLE plant_logs ADD COLUMN IF NOT EXISTS prev_log_hash VARCHAR(64);
      ALTER TABLE plant_logs ADD COLUMN IF NOT EXISTS record_hash VARCHAR(64);
      ALTER TABLE plant_logs ADD COLUMN IF NOT EXISTS is_locked BOOLEAN DEFAULT true;
    `);
    _farmApiColumnsEnsured = true;
  } catch (e) {
    console.warn('Warning ensuring farm API columns:', e.message);
  }
}

function generateFarmLiveApiKey(farmId, keyVersion = 1) {
  const secret = process.env.JWT_SECRET || 'tanbao-agtech-erp-secret';
  const ver = parseInt(keyVersion, 10) || 1;
  const hmac = crypto.createHmac('sha256', secret).update(`farm_live_dataset_v${ver}_${farmId}`).digest('hex').slice(0, 32);
  return `tb_live_${farmId}_v${ver}_${hmac}`;
}

async function getFarmApiLink(req, res) {
  try {
    await ensureFarmApiColumns();
    const farmId = parseInt(req.params.id, 10);
    if (isNaN(farmId)) return res.status(400).json({ error: 'Mã trang trại không hợp lệ.' });

    const farmRes = await pool.query('SELECT id, name, user_id, COALESCE(api_enabled, true) as api_enabled, COALESCE(api_key_version, 1) as api_key_version FROM farms WHERE id = $1 LIMIT 1', [farmId]);
    if (farmRes.rows.length === 0) return res.status(404).json({ error: 'Không tìm thấy trang trại.' });
    const farm = farmRes.rows[0];

    const isAssigned = req.user.farm_id && Number(farm.id) === Number(req.user.farm_id);
    if (req.user.role !== 'admin' && Number(farm.user_id) !== Number(req.user.id) && !isAssigned) {
      return res.status(403).json({ error: 'Bạn không có quyền lấy API Key của trang trại này.' });
    }

    const apiKey = generateFarmLiveApiKey(farmId, farm.api_key_version);
    const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'https';
    const host = req.get('host');
    const liveUrl = `${protocol}://${host}/api/farms/${farmId}/full-dataset?api_key=${apiKey}`;

    res.json({
      success: true,
      farm_id: farmId,
      farm_name: farm.name,
      api_enabled: farm.api_enabled !== false,
      api_key_version: farm.api_key_version || 1,
      api_key: apiKey,
      live_dataset_url: liveUrl,
      usage_note: 'URL này trả về dữ liệu JSON thời gian thực (Real-time Live Data) chuẩn Quốc tế của toàn bộ trang trại. Admin có thể ngắt kết nối hoặc thu hồi mã API Key bất cứ lúc nào.'
    });
  } catch (err) {
    console.error('Error generating farm API link:', err);
    res.status(500).json({ error: 'Lỗi server khi tạo API Link.' });
  }
}

async function controlFarmApi(req, res) {
  try {
    await ensureFarmApiColumns();
    const farmId = parseInt(req.params.id, 10);
    if (isNaN(farmId)) return res.status(400).json({ error: 'Mã trang trại không hợp lệ.' });

    const { action } = req.body;
    const farmRes = await pool.query('SELECT id, name, COALESCE(api_enabled, true) as api_enabled, COALESCE(api_key_version, 1) as api_key_version FROM farms WHERE id = $1 LIMIT 1', [farmId]);
    if (farmRes.rows.length === 0) return res.status(404).json({ error: 'Không tìm thấy trang trại.' });
    const farm = farmRes.rows[0];

    let newEnabled = farm.api_enabled !== false;
    let newVersion = parseInt(farm.api_key_version, 10) || 1;
    let msg = '';

    if (action === 'disable') {
      newEnabled = false;
      msg = `Đã NGẮT đường dẫn API dữ liệu của trang trại "${farm.name}"! Mọi truy cập qua link API sẽ bị chặn ngay lập tức.`;
    } else if (action === 'enable') {
      newEnabled = true;
      msg = `Đã MỞ LẠI đường dẫn API dữ liệu của trang trại "${farm.name}"!`;
    } else if (action === 'rotate_key') {
      newVersion += 1;
      newEnabled = true;
      msg = `Đã HỦY link API cũ và tạo mã API Key mới (v${newVersion}) cho trang trại "${farm.name}"!`;
    } else {
      newEnabled = !newEnabled;
      msg = newEnabled
        ? `Đã MỞ LẠI đường dẫn API dữ liệu của trang trại "${farm.name}"!`
        : `Đã NGẮT đường dẫn API dữ liệu của trang trại "${farm.name}"! Mọi truy cập qua link API sẽ bị chặn ngay lập tức.`;
    }

    await pool.query(
      'UPDATE farms SET api_enabled = $1, api_key_version = $2, updated_at = NOW() WHERE id = $3',
      [newEnabled, newVersion, farmId]
    );
    await delCacheByPattern('farms_');

    const apiKey = generateFarmLiveApiKey(farmId, newVersion);
    const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'https';
    const host = req.get('host');
    const liveUrl = `${protocol}://${host}/api/farms/${farmId}/full-dataset?api_key=${apiKey}`;

    res.json({
      success: true,
      message: msg,
      farm_id: farmId,
      farm_name: farm.name,
      api_enabled: newEnabled,
      api_key_version: newVersion,
      api_key: apiKey,
      live_dataset_url: liveUrl
    });
  } catch (err) {
    console.error('Error controlling farm API access:', err);
    res.status(500).json({ error: 'Lỗi server khi điều khiển trạng thái API: ' + err.message });
  }
}

module.exports = { ensureFarmApiColumns, generateFarmLiveApiKey, getFarmApiLink, controlFarmApi };
