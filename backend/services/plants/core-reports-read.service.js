const { pool } = require('../../routes/plants/helpers');
const { queryIsoCareReport } = require('../../services/reportQueryService');

async function queryIsoReports(req, res) {
  try {
    const report = await queryIsoCareReport(pool, req.user, req.query);
    res.json({ success: true, ...report });
  } catch (err) {
    console.error('Error in GET /plants/reports/query:', err);
    res.status(500).json({ error: 'Lỗi truy vấn báo cáo ISO: ' + err.message });
  }
}

async function listSavedReports(req, res) {
  try {
    const isAdmin = req.user.role === 'admin';
    const query = isAdmin
      ? `SELECT sr.id, sr.user_id, sr.farm_id, sr.plant_id, sr.title, sr.standard_code, sr.standard_label, sr.categories, sr.from_date, sr.to_date, sr.total_logs, sr.report_meta, sr.created_at, sr.updated_at, f.name as farm_name, u.full_name as creator_name
         FROM saved_reports sr
         LEFT JOIN farms f ON f.id = sr.farm_id
         LEFT JOIN users u ON u.id = sr.user_id
         ORDER BY sr.updated_at DESC, sr.id DESC
         LIMIT 200`
      : `SELECT sr.id, sr.user_id, sr.farm_id, sr.plant_id, sr.title, sr.standard_code, sr.standard_label, sr.categories, sr.from_date, sr.to_date, sr.total_logs, sr.report_meta, sr.created_at, sr.updated_at, f.name as farm_name, u.full_name as creator_name
         FROM saved_reports sr
         LEFT JOIN farms f ON f.id = sr.farm_id
         LEFT JOIN users u ON u.id = sr.user_id
         WHERE sr.user_id = $1 OR f.user_id = $1
         ORDER BY sr.updated_at DESC, sr.id DESC
         LIMIT 200`;
    const params = isAdmin ? [] : [req.user.id];
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server khi tải thư viện báo cáo: ' + err.message });
  }
}

async function getSavedReportById(req, res) {
  try {
    const reportId = parseInt(req.params.id, 10);
    const result = await pool.query(
      `SELECT sr.*, f.user_id as farm_owner_id, f.name as farm_name
       FROM saved_reports sr
       LEFT JOIN farms f ON f.id = sr.farm_id
       WHERE sr.id = $1`,
      [reportId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy báo cáo trong thư viện.' });
    }
    const row = result.rows[0];
    if (req.user.role !== 'admin' && row.user_id !== req.user.id && row.farm_owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Bạn không có quyền truy cập báo cáo này.' });
    }
    res.json(row);
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server khi tải chi tiết báo cáo: ' + err.message });
  }
}

module.exports = {
  queryIsoReports,
  listSavedReports,
  getSavedReportById
};
