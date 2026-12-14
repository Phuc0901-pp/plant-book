const crypto = require('crypto');
const { normalizeSupplyCategory, normalizeSupplyUnit } = require('./supplies-helpers.service');

const scanResultCache = new Map();

async function scanSupplyImage(req, res) {
  try {
    let base64Image = '';
    let mimeType = 'image/jpeg';

    if (req.file) {
      base64Image = req.file.buffer.toString('base64');
      mimeType = req.file.mimetype || 'image/jpeg';
    } else if (req.body && req.body.image_base64) {
      base64Image = req.body.image_base64.replace(/^data:image\/\w+;base64,/, '');
      if (req.body.mime_type) mimeType = req.body.mime_type;
    } else {
      return res.status(400).json({ error: 'Vui lòng tải lên hoặc chụp ảnh bao bì phân bón / thuốc BVTV.' });
    }

    const imgHash = crypto.createHash('md5').update(base64Image).digest('hex');
    if (scanResultCache.has(imgHash)) {
      console.log('⚡ Serving scanned supply image from cache (0 API tokens consumed)');
      return res.json({
        success: true,
        used_ai: 'gemini_cache',
        data: scanResultCache.get(imgHash)
      });
    }

    const rawKeys = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
    const apiKeys = rawKeys.split(/[,;]/).map(k => k.trim()).filter(Boolean);
    let scannedData = null;

    if (apiKeys.length > 0) {
      const modelCandidates = ['gemini-1.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash-8b'];
      const promptText = `Bạn là chuyên gia bóc tách thông tin bao bì phân bón và thuốc bảo vệ thực vật tại Việt Nam. Hãy đọc kỹ ảnh chụp bao bì/chai thuốc và trả về duy nhất 1 chuỗi JSON thuần tuý (không thêm văn bản ngoài JSON):
{
  "name": "Tên đầy đủ và chuẩn xác của sản phẩm (ví dụ: Phân bón NPK Đầu Trâu 20-20-15 hoặc Thuốc trừ bệnh Anvil 5SC)",
  "category": "Bón phân" hoặc "Phun thuốc",
  "fertilizer_type": "Phân vô cơ (NPK / Hóa học)" hoặc "Phân hữu cơ" hoặc "Phân bón lá" hoặc "Phân vi lượng / Trung lượng" hoặc "Phân chuồng / Hoai mục" hoặc "Khác" hoặc null,
  "fertilizer_composition": "Thành phần định lượng nếu là phân bón (ví dụ: N: 20%, P2O5: 20%, K2O: 15% + TE hoặc Chất hữu cơ: 65%, Axit Humic: 5%)",
  "package_qty": 50,
  "package_unit": "kg" hoặc "lít" hoặc "chai" hoặc "gói" hoặc "can" hoặc "g" hoặc "ml",
  "package_size": "50 kg",
  "active_ingredient": "Tên hoạt chất chính nếu là thuốc BVTV (ví dụ: Hexaconazole 50g/l hoặc Mancozeb)",
  "target_pests": "Đối tượng phòng trừ (ví dụ: Bệnh thán thư, đốm lá, rỉ sắt)",
  "phi_days": 7,
  "manufacturer": "Tên nhà sản xuất nếu có"
}`;

      keyLoop:
      for (const apiKey of apiKeys) {
        for (const modelName of modelCandidates) {
          try {
            const geminiRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{
                  parts: [
                    { text: promptText },
                    { inline_data: { mime_type: mimeType, data: base64Image } }
                  ]
                }]
              })
            });

            if (geminiRes.ok) {
              const result = await geminiRes.json();
              const rawText = result.candidates?.[0]?.content?.parts?.[0]?.text || '';
              let cleanJson = rawText.replace(/```json/gi, '').replace(/```/gi, '').trim();
              const firstBrace = cleanJson.indexOf('{');
              const lastBrace = cleanJson.lastIndexOf('}');
              if (firstBrace !== -1 && lastBrace !== -1) {
                cleanJson = cleanJson.substring(firstBrace, lastBrace + 1);
              }
              scannedData = JSON.parse(cleanJson);
              if (scannedData && scannedData.name) {
                console.log(`Gemini Vision AI succeeded using model ${modelName}`);

                scannedData.category = normalizeSupplyCategory(scannedData.category, scannedData.name);
                scannedData.package_unit = normalizeSupplyUnit(scannedData.package_unit);
                if (scannedData.category === 'Phun thuốc' && (!scannedData.package_qty || scannedData.package_qty > 100)) {
                  if (scannedData.package_unit === 'chai' || scannedData.package_unit === 'can' || scannedData.package_unit === 'gói') {
                    scannedData.package_qty = 1;
                  }
                }

                if (scanResultCache.size > 150) {
                  const firstKey = scanResultCache.keys().next().value;
                  scanResultCache.delete(firstKey);
                }
                scanResultCache.set(imgHash, scannedData);
                break keyLoop;
              }
            } else {
              const errText = await geminiRes.text();
              console.warn(`Gemini API HTTP ${geminiRes.status} on key ending ...${apiKey.slice(-6)}:`, errText);
              if (geminiRes.status === 429 || geminiRes.status === 403) {
                break;
              }
            }
          } catch (mErr) {
            console.warn(`Gemini Model ${modelName} attempt failed:`, mErr.message);
          }
        }
      }
    }

    if (!scannedData) {
      return res.json({
        success: false,
        fallback_ocr: true,
        message: 'Không tìm thấy API Key Gemini hoặc xử lý AI gặp lỗi, chuyển sang OCR client-side'
      });
    }

    res.json({
      success: true,
      used_ai: 'gemini',
      data: scannedData
    });
  } catch (err) {
    console.error('Error scanning supply image:', err);
    res.status(500).json({ error: 'Lỗi xử lý hình ảnh bao bì: ' + err.message });
  }
}

module.exports = { scanSupplyImage };
