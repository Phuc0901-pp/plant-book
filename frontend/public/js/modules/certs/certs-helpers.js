(function (root) {
  const LEGACY_LABOR_ALIASES = ['Nhân công', 'Cắt lá', 'Cắt tỉa', 'Cắt cành', 'Tỉa cành/lá', 'Tỉa hoa', 'Tỉa quả', 'Tỉa quả/hoa', 'Thụ phấn', 'Làm cỏ'];

  function getPlantData() {
    if (typeof currentPlantData !== 'undefined' && currentPlantData) return currentPlantData;
    return root.currentPlantData || null;
  }

  function escHtml(val) {
    if (typeof esc === 'function') return esc(val);
    if (typeof root.esc === 'function') return root.esc(val);
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDateSafe(val) {
    if (typeof fmtDate === 'function') return fmtDate(val);
    if (typeof root.fmtDate === 'function') return root.fmtDate(val);
    return val ? String(val) : '';
  }

  function getTargetPlantId(plant) {
    if (plant && (plant.nfc_uid || plant.public_slug || plant.id)) {
      return plant.nfc_uid || plant.public_slug || plant.id;
    }
    if (typeof slugInfo !== 'undefined' && slugInfo) return slugInfo.slug || slugInfo.plantId;
    if (root.slugInfo) return root.slugInfo.slug || root.slugInfo.plantId;
    if (typeof slug !== 'undefined' && slug) return slug;
    return root.slug || '';
  }

  function notify(msg, type, toastOnly) {
    const kind = type || 'info';
    if (typeof root.LucianToast435 === 'function') {
      root.LucianToast435(msg, kind);
      return true;
    }
    if (root.LucianToast435 && typeof root.LucianToast435.show === 'function') {
      root.LucianToast435.show(msg, kind);
      return true;
    }
    if (typeof root.__lucianToast === 'function') {
      root.__lucianToast(msg, kind);
      return true;
    }
    if (typeof root.toast === 'function') {
      root.toast(msg, kind);
      return true;
    }
    if (!toastOnly && typeof root.alert === 'function') {
      root.alert(msg);
    }
    return false;
  }

  function isPublicFruitAuditLog(logOrType) {
    if (!logOrType) return false;
    const lt = typeof logOrType === 'string' ? logOrType : (logOrType.log_type || '');
    const norm = String(lt).trim().toLowerCase();
    if (norm === 'kiểm toán quả' || norm === 'kiểm đếm quả' || norm === 'fruit_audit' || norm === 'fruit audit' || norm.startsWith('kiểm toán quả')) {
      return true;
    }
    if (typeof logOrType === 'object' && logOrType.details && (logOrType.details.audit_stage || logOrType.details.fruit_stage) && norm !== 'thu hoạch') {
      return true;
    }
    return false;
  }

  function toPublicLocalYmd(dVal) {
    if (!dVal) return '';
    const s = String(dVal).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    if (/^\d{4}-\d{2}-\d{2}T00:00:00(\.000)?Z$/i.test(s)) return s.slice(0, 10);
    const d = new Date(dVal);
    if (isNaN(d.getTime())) return s.slice(0, 10);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function matchesExportCategory(checkedCats, logOrType) {
    if (!checkedCats) return true;
    if (checkedCats.length === 0) return false;
    const logType = typeof logOrType === 'string' ? logOrType : (logOrType && logOrType.log_type ? logOrType.log_type : '');
    if (checkedCats.includes(logType)) return true;
    if (checkedCats.includes('Kiểm toán quả') && isPublicFruitAuditLog(logOrType)) return true;
    if (checkedCats.includes('Nhân công') && LEGACY_LABOR_ALIASES.includes(logType)) return true;
    return false;
  }

  root.PBCertsHelpers = {
    LEGACY_LABOR_ALIASES: LEGACY_LABOR_ALIASES,
    getPlantData: getPlantData,
    escHtml: escHtml,
    formatDateSafe: formatDateSafe,
    getTargetPlantId: getTargetPlantId,
    notify: notify,
    isPublicFruitAuditLog: isPublicFruitAuditLog,
    toPublicLocalYmd: toPublicLocalYmd,
    matchesExportCategory: matchesExportCategory
  };
})(typeof window !== 'undefined' ? window : globalThis);
