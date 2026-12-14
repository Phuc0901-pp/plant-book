const {
  pool, uploadFile, deleteFile, uuidv4, path, authorizePlantAccess
} = require('../../routes/plants/helpers');

async function getGrowthPhotos(req, res) {
  try {
    const plantId = req.params.id;
    const access = await authorizePlantAccess(pool, req.user, plantId, false);
    if (!access.ok) return res.status(access.status).json({ error: access.error, code: access.code });
    const media = await pool.query(
      `SELECT * FROM plant_media
       WHERE plant_id=$1
         AND (object_name NOT LIKE '%/disease/%' AND (caption IS NULL OR caption NOT ILIKE 'Bệnh cây%'))
         AND media_type != 'video'
       ORDER BY uploaded_at DESC`,
      [plantId]
    );
    res.json({ success: true, count: media.rows.length, media: media.rows });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi truy xuất lịch sử ảnh sinh trưởng: ' + err.message });
  }
}

async function getDiseaseMedia(req, res) {
  try {
    const plantId = req.params.id;
    const access = await authorizePlantAccess(pool, req.user, plantId, false);
    if (!access.ok) return res.status(access.status).json({ error: access.error, code: access.code });
    const media = await pool.query(
      `SELECT * FROM plant_media
       WHERE plant_id=$1
         AND (object_name LIKE '%/disease/%' OR caption ILIKE 'Bệnh cây%' OR caption ILIKE '%sâu bệnh%')
       ORDER BY uploaded_at DESC`,
      [plantId]
    );
    res.json({ success: true, count: media.rows.length, media: media.rows });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi truy xuất media bệnh cây: ' + err.message });
  }
}

async function getPlantMedia(req, res) {
  try {
    const plantId = req.params.id;
    const access = await authorizePlantAccess(pool, req.user, plantId, false);
    if (!access.ok) return res.status(access.status).json({ error: access.error, code: access.code });
    const media = await pool.query('SELECT * FROM plant_media WHERE plant_id=$1 ORDER BY uploaded_at DESC', [plantId]);
    res.json({ success: true, count: media.rows.length, media: media.rows });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi truy xuất thư viện media: ' + err.message });
  }
}

async function uploadPlantMedia(req, res) {
  try {
    const plantId = req.params.id;
    const access = await authorizePlantAccess(pool, req.user, plantId, true);
    if (!access.ok) return res.status(access.status).json({ error: access.error, code: access.code });
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: 'Vui lòng chọn ít nhất một tệp ảnh hoặc video.' });
    }

    const uploaded = [];
    const growthStage = (req.body.growth_stage || req.body.caption || 'Cập nhật sinh trưởng').trim();

    for (const file of req.files) {
      const ext = path.extname(file.originalname).toLowerCase();
      const objectName = `plants/${plantId}/${uuidv4()}${ext}`;
      const url = await uploadFile(objectName, file.buffer, file.mimetype);
      const mediaType = file.mimetype.startsWith('video') ? 'video' : 'image';

      const result = await pool.query(
        'INSERT INTO plant_media (plant_id, object_name, url, media_type, caption) VALUES ($1,$2,$3,$4,$5) RETURNING *',
        [plantId, objectName, url, mediaType, growthStage]
      );
      uploaded.push(result.rows[0]);
    }

    if (uploaded.length > 0 && uploaded[0].media_type === 'image') {
      await pool.query('UPDATE plants SET cover_image=$1, updated_at=NOW() WHERE id=$2', [uploaded[0].url, plantId]);
    }

    if (uploaded.length > 0) {
      await pool.query(
        `INSERT INTO user_activities (user_id, activity_type, description)
         VALUES ($1, 'Tải lên hình ảnh sinh trưởng', $2)`,
        [req.user.id, `Tải lên ${uploaded.length} ảnh sinh trưởng (${growthStage}) cho cây #${plantId}`]
      );
    }

    const allMedia = await pool.query('SELECT * FROM plant_media WHERE plant_id=$1 ORDER BY uploaded_at DESC', [plantId]);
    res.json({
      success: true,
      uploaded,
      cover_image: uploaded.length > 0 ? uploaded[0].url : null,
      all_media: allMedia.rows
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi upload ảnh sinh trưởng: ' + err.message });
  }
}

async function deletePlantMedia(req, res) {
  try {
    const { plantId, mediaId } = req.params;
    const plant = await pool.query(
      `SELECT p.id, f.user_id as farm_owner_id FROM plants p LEFT JOIN farms f ON f.id = p.farm_id WHERE p.id=$1`,
      [plantId]
    );
    if (plant.rows.length === 0) return res.status(404).json({ error: 'Không tìm thấy cây.' });

    const row = plant.rows[0];
    if (req.user.role !== 'admin' && row.farm_owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Bạn không có quyền quản lý ảnh của cây này.' });
    }

    const media = await pool.query('SELECT * FROM plant_media WHERE id=$1 AND plant_id=$2', [mediaId, plantId]);
    if (media.rows.length === 0) return res.status(404).json({ error: 'Không tìm thấy.' });

    if (req.user.role === 'admin') {
      await deleteFile(media.rows[0].object_name);
      await pool.query('DELETE FROM plant_media WHERE id=$1', [mediaId]);
      res.json({ message: 'Đã xóa vĩnh viễn khỏi hệ thống.' });
    } else {
      await pool.query('UPDATE plant_media SET delete_pending = true WHERE id=$1', [mediaId]);
      res.json({ message: 'Đã gửi yêu cầu xóa lên quản trị viên phê duyệt.' });
    }
  } catch (err) {
    console.error('Delete media error:', err);
    res.status(500).json({ error: 'Lỗi server.' });
  }
}

async function rejectDeletePlantMedia(req, res) {
  try {
    const { plantId, mediaId } = req.params;
    const media = await pool.query('SELECT * FROM plant_media WHERE id=$1 AND plant_id=$2', [mediaId, plantId]);
    if (media.rows.length === 0) return res.status(404).json({ error: 'Không tìm thấy phương tiện.' });

    await pool.query('UPDATE plant_media SET delete_pending = false WHERE id=$1', [mediaId]);
    res.json({ message: 'Đã khôi phục ảnh/video thành công.' });
  } catch (err) {
    console.error('Reject delete media error:', err);
    res.status(500).json({ error: 'Lỗi server.' });
  }
}

module.exports = {
  getGrowthPhotos,
  getDiseaseMedia,
  getPlantMedia,
  uploadPlantMedia,
  deletePlantMedia,
  rejectDeletePlantMedia
};
