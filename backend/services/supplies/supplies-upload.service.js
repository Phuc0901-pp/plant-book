const path = require('path');
const { v4: uuidv4 } = require('uuid');
const multer = require('multer');
const storageService = require('../storageService');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedExt = /\.(jpg|jpeg|png|webp|gif)$/i;
    const isImgMime = file.mimetype && file.mimetype.startsWith('image/');
    if (allowedExt.test(path.extname(file.originalname || '')) && isImgMime) {
      cb(null, true);
    } else {
      cb(new Error('Chỉ chấp nhận tệp hình ảnh hợp lệ (jpg, jpeg, png, webp, gif).'));
    }
  }
});

async function uploadSupplyImage(req, res) {
  try {
    if (!req.file) return res.status(400).json({ error: 'Vui lòng chọn một tệp hình ảnh.' });
    const ext = path.extname(req.file.originalname) || '.jpg';
    const objectName = `supplies/${uuidv4()}${ext}`;
    const publicUrl = await storageService.uploadFile(objectName, req.file.buffer, req.file.mimetype);
    res.json({ url: publicUrl });
  } catch (err) {
    console.error('Error uploading supply image:', err);
    res.status(500).json({ error: 'Lỗi server khi tải ảnh vật tư lên: ' + err.message });
  }
}

module.exports = { upload, uploadSupplyImage };
