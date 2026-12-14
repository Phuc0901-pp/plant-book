const { pool, authorizeFarmAccess, authorizePlantAccess } = require('../../routes/plants/helpers');

async function createSavedReport(req, res) {
  try {
    if (req.user.role !== 'admin' && req.user.sub_role === 'auditor_readonly') {
      return res.status(403).json({ error: 'Tài khoản Chỉ đọc (Auditor) không được phép lưu báo cáo mới.' });
    }
    const {
      title, farm_id, plant_id, standard_code, standard_label,
      categories, from_date, to_date, total_logs, report_html, report_meta
    } = req.body || {};

    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) {
      return res.status(400).json({ error: 'Vui lòng nhập tiêu đề báo cáo.' });
    }
    if (!report_html || typeof report_html !== 'string') {
      return res.status(400).json({ error: 'Nội dung báo cáo không hợp lệ.' });
    }

    const parsedFarmId = (farm_id && farm_id !== 'all' && !isNaN(parseInt(farm_id, 10))) ? parseInt(farm_id, 10) : null;
    const parsedPlantId = (plant_id && plant_id !== 'all' && !isNaN(parseInt(plant_id, 10))) ? parseInt(plant_id, 10) : null;
    if (parsedFarmId && req.user.role !== 'admin') {
      const farmCheck = await authorizeFarmAccess(pool, req.user, parsedFarmId, false);
      if (!farmCheck.ok) return res.status(farmCheck.status).json({ error: farmCheck.error, code: farmCheck.code });
    }
    if (parsedPlantId && req.user.role !== 'admin') {
      const plantCheck = await authorizePlantAccess(pool, req.user, parsedPlantId, false);
      if (!plantCheck.ok) return res.status(plantCheck.status).json({ error: plantCheck.error, code: plantCheck.code });
    }

    const safeReportHtml = report_html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript\s*:/gi, '');
    const catsJson = JSON.stringify(Array.isArray(categories) ? categories : []);
    const metaJson = JSON.stringify(report_meta && typeof report_meta === 'object' ? report_meta : {});

    const insertRes = await pool.query(
      `INSERT INTO saved_reports (
        user_id, farm_id, plant_id, title, standard_code, standard_label,
        categories, from_date, to_date, total_logs, report_html, report_meta
      ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12::jsonb)
      RETURNING id, user_id, farm_id, plant_id, title, standard_code, standard_label, categories, from_date, to_date, total_logs, report_meta, created_at, updated_at`,
      [
        req.user.id,
        parsedFarmId,
        parsedPlantId,
        cleanTitle.slice(0, 255),
        String(standard_code || 'vietgap_globalgap_iso').slice(0, 80),
        String(standard_label || ''),
        catsJson,
        from_date ? String(from_date).slice(0, 20) : null,
        to_date ? String(to_date).slice(0, 20) : null,
        parseInt(total_logs, 10) || 0,
        safeReportHtml,
        metaJson
      ]
    );
    res.status(201).json(insertRes.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server khi lưu báo cáo vào thư viện: ' + err.message });
  }
}

async function renameSavedReport(req, res) {
  try {
    const reportId = parseInt(req.params.id, 10);
    const cleanTitle = String(req.body?.title || '').trim();
    if (!cleanTitle) {
      return res.status(400).json({ error: 'Tiêu đề báo cáo không được để trống.' });
    }
    const existing = await pool.query(
      `SELECT sr.id, sr.user_id, f.user_id as farm_owner_id FROM saved_reports sr LEFT JOIN farms f ON f.id = sr.farm_id WHERE sr.id = $1`,
      [reportId]
    );
    if (existing.rows.length === 0) return res.status(404).json({ error: 'Không tìm thấy báo cáo.' });
    const row = existing.rows[0];
    if (req.user.role !== 'admin' && row.user_id !== req.user.id && row.farm_owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Bạn không có quyền đổi tên báo cáo này.' });
    }
    const updated = await pool.query(
      `UPDATE saved_reports SET title = $1, updated_at = NOW() WHERE id = $2
       RETURNING id, user_id, farm_id, plant_id, title, standard_code, standard_label, categories, from_date, to_date, total_logs, report_meta, created_at, updated_at`,
      [cleanTitle.slice(0, 255), reportId]
    );
    res.json(updated.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server khi đổi tên báo cáo: ' + err.message });
  }
}

async function deleteSavedReport(req, res) {
  try {
    const reportId = parseInt(req.params.id, 10);
    const existing = await pool.query(
      `SELECT sr.id, sr.user_id, f.user_id as farm_owner_id FROM saved_reports sr LEFT JOIN farms f ON f.id = sr.farm_id WHERE sr.id = $1`,
      [reportId]
    );
    if (existing.rows.length === 0) return res.status(404).json({ error: 'Không tìm thấy báo cáo.' });
    const row = existing.rows[0];
    if (req.user.role !== 'admin' && row.user_id !== req.user.id && row.farm_owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Bạn không có quyền xóa báo cáo này.' });
    }
    await pool.query(`DELETE FROM saved_reports WHERE id = $1`, [reportId]);
    res.json({ success: true, id: reportId });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server khi xóa báo cáo: ' + err.message });
  }
}

module.exports = {
  createSavedReport,
  renameSavedReport,
  deleteSavedReport
};
