const { pool, logAuditAction, buildLogFilterQuery } = require('../../routes/plants/helpers');

async function previewBatchDeleteLogs(req, res) {
  try {
    const { baseQuery, params } = buildLogFilterQuery(req, req.body || {});
    const countRes = await pool.query(`SELECT COUNT(pl.id)::int as count ${baseQuery}`, params);
    const sampleRes = await pool.query(
      `SELECT pl.id, pl.log_date, pl.log_type, pl.note, COALESCE(p.tree_code, 'Toàn vườn') as tree_code, COALESCE(f.name, 'Trang trại') as farm_name ${baseQuery} ORDER BY pl.log_date DESC, pl.id DESC LIMIT 5`,
      params
    );
    res.json({
      count: countRes.rows[0]?.count || 0,
      samples: sampleRes.rows
    });
  } catch (err) {
    console.error('Batch delete preview error:', err);
    res.status(500).json({ error: 'Lỗi server khi tính toán số lượng bản ghi: ' + err.message });
  }
}

async function batchDeleteLogs(req, res) {
  try {
    if (req.user.role !== 'admin' && ['auditor_readonly', 'care_worker'].includes(req.user.sub_role)) {
      return res.status(403).json({ error: 'Vai trò của bạn không có quyền xóa hàng loạt nhật ký canh tác.' });
    }
    const { baseQuery, params } = buildLogFilterQuery(req, req.body || {});
    const isPermanent = req.body.permanent === true && req.user.role === 'admin';

    const findRes = await pool.query(`SELECT pl.id, pl.plant_id, pl.log_type, pl.log_date, pl.note, pl.details ${baseQuery}`, params);
    const matchedLogs = findRes.rows;

    if (matchedLogs.length === 0) {
      return res.json({ success: true, count: 0, message: 'Không có nhật ký nào khớp với điều kiện lọc.' });
    }

    const logIds = matchedLogs.map(l => l.id);

    if (isPermanent) {
      await pool.query('DELETE FROM plant_logs WHERE id = ANY($1::int[])', [logIds]);
    } else {
      await pool.query('UPDATE plant_logs SET is_deleted = true, deleted_at = NOW() WHERE id = ANY($1::int[])', [logIds]);
    }

    const filterDesc = [];
    if (req.body.date) filterDesc.push(`Ngày: ${req.body.date}`);
    if (req.body.from_date || req.body.to_date) filterDesc.push(`Từ ${req.body.from_date || '...'} đến ${req.body.to_date || '...'}`);
    if (req.body.log_type && req.body.log_type !== 'all') filterDesc.push(`Loại: ${req.body.log_type}`);
    if (req.body.plant_id && req.body.plant_id !== 'all') filterDesc.push(`Cây: #${req.body.plant_id}`);
    const filterStr = filterDesc.length > 0 ? ` (${filterDesc.join(', ')})` : '';

    logAuditAction(
      req.user.id,
      req.user.full_name || req.user.email,
      isPermanent ? 'DELETE' : 'DELETE_SOFT',
      'Nhật ký canh tác',
      logIds.length === 1 ? logIds[0] : 0,
      `Xóa ${isPermanent ? 'vĩnh viễn' : 'mềm'} ${logIds.length} nhật ký canh tác${filterStr}`,
      { deleted_count: logIds.length, sample_ids: logIds.slice(0, 50), deleted_ids: logIds },
      {},
      `Xóa ${isPermanent ? 'vĩnh viễn' : 'mềm'} qua bộ lọc chọn lọc`
    );

    const broadcast = req.app.get('broadcast');
    if (broadcast) {
      broadcast('plants_updated', { message: `Batch ${logIds.length} care logs deleted` });
      broadcast('supplies_updated', { message: `Batch ${logIds.length} care logs deleted` });
    }

    res.json({
      success: true,
      count: logIds.length,
      message: `Đã ${isPermanent ? 'xóa vĩnh viễn' : 'xóa mềm'} thành công ${logIds.length} bản ghi nhật ký canh tác.`
    });
  } catch (err) {
    console.error('Batch delete logs error:', err);
    res.status(500).json({ error: 'Lỗi server khi xóa nhật ký: ' + err.message });
  }
}

module.exports = {
  previewBatchDeleteLogs,
  batchDeleteLogs
};
