(function (root) {
  var OCR_UNIT_MAP = {
    'kí': 'kg', 'ký': 'kg', 'lit': 'lít', 'l': 'lít', 'gam': 'g',
    'chai': 'chai', 'gói': 'gói', 'can': 'can'
  };

  var PESTICIDE_PRESETS = [
    { re: /anvil/i, active: 'Hexaconazole 50g/l', pests: 'Nấm rỉ sắt, đốm vằn, thán thư', phi: 7 },
    { re: /ridomil/i, active: 'Metalaxyl-M 40g/kg + Mancozeb 640g/kg', pests: 'Sương mai, thán thư, thối nõn', phi: 7 },
    { re: /tilt/i, active: 'Propiconazole 150g/l + Difenoconazole 150g/l', pests: 'Đốm lá, lem lép hạt, rỉ sắt', phi: 7 },
    { re: /antracol/i, active: 'Propineb 700g/kg', pests: 'Thán thư, mốc sương, đốm lá', phi: 7 },
    { re: /amistar/i, active: 'Azoxystrobin 200g/l + Difenoconazole 125g/l', pests: 'Thán thư, phấn trắng, đốm lá', phi: 7 }
  ];

  var NOISE_KEYWORDS = [
    'iso 9001', 'iso 14001', 'tel:', 'fax:', 'website:', 'email:', 'đ/c:', 'lô a',
    'sản xuất:', 'công ty cổ phần', 'bình điền - mekong', 'bạn đồng hành', 'bảo vệ bộ rễ',
    'phát triển mạnh', 'cho canh tác', 'bền vững', 'wena', 'hcmk 7', 'phân bón'
  ];

  var BRAND_KEYWORDS = [
    'đầu trâu', 'bio power', 'trichoderma', 'yaravila', 'yara', 'anvil', 'til super', 'tilt super', 'ridomil',
    'mancozeb', 'antracol', 'score', 'amistar', 'filia', 'bình điền', 'đạm cà mau', 'đạm phú mỹ',
    'humic', 'bimat', 'nativo', 'physan', 'coc 85', 'trùn quế', 'npk', 'super', 'hữu cơ', 'aliette', 'regent', 'confidor',
    'actara', 'kasumin', 'validacin', 'previcur'
  ];

  function parseFertilizerDetails(text, lowerText) {
    var fertilizer_type = 'Phân vô cơ (NPK / Hóa học)';
    if (/npk|\d{1,2}[-:\s]+\d{1,2}[-:\s]+\d{1,2}|ure|dap|kali|lân/i.test(lowerText)) {
      fertilizer_type = 'Phân vô cơ (NPK / Hóa học)';
    } else if (/hữu cơ|trùn quế|đạm cá|humic|vi sinh|trichoderma|bio power/i.test(lowerText)) {
      fertilizer_type = 'Phân hữu cơ';
    } else if (/bón lá|lá|kích hoa|đậu trái|hoa/i.test(lowerText)) {
      fertilizer_type = 'Phân bón lá';
    } else if (/vi lượng|trung lượng|canxi|bo|magie|kẽm|te/i.test(lowerText)) {
      fertilizer_type = 'Phân vi lượng / Trung lượng';
    } else if (/chuồng|bò|gà|hoai/i.test(lowerText)) {
      fertilizer_type = 'Phân chuồng / Hoai mục';
    }

    var fertilizer_composition = '';
    var npkMatch = text.match(/(?:NPK\s*)?(\d{1,2})[-/:](\d{1,2})[-/:](\d{1,2})(?:\s*\+\s*([a-zA-Z0-9+,\s]+))?/i);
    if (npkMatch) {
      fertilizer_composition = 'Đạm (N): ' + npkMatch[1] + '%, Lân (P2O5): ' + npkMatch[2] + '%, Kali (K2O): ' + npkMatch[3] + '%';
      if (npkMatch[4] && /te|zn|b|mg|ca|bo|kẽm/i.test(npkMatch[4])) {
        fertilizer_composition += ' + ' + npkMatch[4].trim();
      }
    } else {
      var compMatch = text.match(/(?:thành phần(?:\s*định lượng)?|chất hữu cơ|đạm tổng số)[^\n]+/i);
      if (compMatch) {
        fertilizer_composition = compMatch[0].replace(/thành phần(?:\s*định lượng)?\s*:?/i, '').trim();
      }
    }
    return { fertilizer_type: fertilizer_type, fertilizer_composition: fertilizer_composition };
  }

  function parseAgriculturalProductText(rawText) {
    var text = (rawText || '').trim();
    var lowerText = text.toLowerCase();
    var hasPest = /thuốc|bvtv|trừ\s*sâu|trừ\s*bệnh|trị\s*nấm|diệt|5sc|250ec|750wg|sl|wp|ec|sc|kháng\s*sinh|bảo vệ thực vật|anvil|score|amistar|ridomil|tilt|antracol|mancozeb|nativo|rầy|sâu|nhện\s*đỏ|bọ\s*trĩ/i.test(lowerText);
    var isFert = /phân bón npk|phân hữu cơ|đầu trâu|đạm cà mau|đạm phú mỹ|phân bón lá|npk \d+|dap|hữu cơ vi sinh|trùn quế/i.test(lowerText);
    var isPesticide = hasPest && !isFert;
    var category = isPesticide ? 'Phun thuốc' : 'Bón phân';
    var package_qty = isPesticide ? 1 : 50;
    var package_unit = isPesticide ? 'chai' : 'kg';

    var qtyMatch = lowerText.match(/(\d+(\.\d+)?)\s*(kg|kí|ký|g|gam|lít|lit|l|ml|chai|gói|can|m3)/i);
    if (qtyMatch) {
      package_qty = parseFloat(qtyMatch[1]) || package_qty;
      var rawUnit = qtyMatch[3].toLowerCase();
      package_unit = OCR_UNIT_MAP[rawUnit] || rawUnit;
    }

    var fertilizer_type = null;
    var fertilizer_composition = null;
    var active_ingredient = '';
    var target_pests = '';
    var phi_days = 0;

    if (category === 'Bón phân') {
      var fert = parseFertilizerDetails(text, lowerText);
      fertilizer_type = fert.fertilizer_type;
      fertilizer_composition = fert.fertilizer_composition;
    } else {
      var preset = PESTICIDE_PRESETS.find(function (p) { return p.re.test(lowerText); });
      if (preset) {
        active_ingredient = preset.active;
        target_pests = preset.pests;
        phi_days = preset.phi;
      }
    }

    var lines = text.split('\n').map(function (l) { return l.trim(); }).filter(function (l) {
      var low = l.toLowerCase();
      return l.length >= 3 && !NOISE_KEYWORDS.some(function (nk) { return low === nk || low.indexOf(nk) === 0; });
    });
    var found = lines.filter(function (l) {
      var low = l.toLowerCase();
      return BRAND_KEYWORDS.some(function (kw) { return low.indexOf(kw) >= 0; });
    });
    var name = '';
    if (found.length > 0) name = found.join(' ');
    else if (category === 'Phun thuốc') name = 'Thuốc BVTV Anvil 5SC';
    else if (lowerText.indexOf('hữu cơ') >= 0 || lowerText.indexOf('trichoderma') >= 0 || lowerText.indexOf('bio power') >= 0) {
      name = 'Phân hữu cơ Bio Power Trichoderma (Đầu Trâu)';
    } else if (lowerText.indexOf('npk') >= 0) name = 'Phân bón NPK Đầu Trâu';
    else name = 'Phân bón nông nghiệp';

    name = name.replace(/[^\w\s\u00C0-\u024F\u1E00-\u1EFF+.-]/gi, ' ').replace(/\s+/g, ' ').trim();
    if (name.length > 60) name = name.substring(0, 60);

    var normUnit = root.PBSuppliesFmt ? root.PBSuppliesFmt.normalizePackageUnit(package_unit) : package_unit;
    return {
      name: name || (category === 'Phun thuốc' ? 'Thuốc bảo vệ thực vật' : 'Phân bón nông nghiệp'),
      category: category,
      fertilizer_type: fertilizer_type,
      fertilizer_composition: fertilizer_composition,
      package_qty: package_qty,
      package_unit: normUnit,
      package_size: package_qty + ' ' + package_unit,
      active_ingredient: active_ingredient,
      target_pests: target_pests,
      phi_days: phi_days,
      is_fallback_ocr: true
    };
  }

  function compressImageForAi(file, maxDim, quality) {
    var limit = maxDim || 1280;
    var q = quality || 0.8;
    return new Promise(function (resolve) {
      if (!file || !file.type || file.type.indexOf('image/') !== 0) return resolve(file);
      var reader = new FileReader();
      reader.onload = function (e) {
        var img = new Image();
        img.onload = function () {
          var w = img.width, h = img.height;
          if (w > limit || h > limit) {
            if (w > h) { h = Math.round((h * limit) / w); w = limit; }
            else { w = Math.round((w * limit) / h); h = limit; }
          }
          var canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          canvas.toBlob(function (blob) {
            if (!blob) return resolve(file);
            try {
              resolve(new File([blob], file.name || 'scan.jpg', { type: 'image/jpeg' }));
            } catch (_) {
              blob.name = file.name || 'scan.jpg';
              resolve(blob);
            }
          }, 'image/jpeg', q);
        };
        img.onerror = function () { resolve(file); };
        img.src = e.target.result;
      };
      reader.onerror = function () { resolve(file); };
      reader.readAsDataURL(file);
    });
  }

  root.PBSuppliesOcr = {
    parseAgriculturalProductText: parseAgriculturalProductText,
    compressImageForAi: compressImageForAi
  };
})(typeof window !== 'undefined' ? window : globalThis);
