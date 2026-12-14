function convertSupplyQtyToBaseUnit(rawAmount, rawUnit, supplyUnit) {
  const amt = parseFloat(rawAmount) || 0;
  if (amt <= 0) return 0;
  const rUnit = (rawUnit || '').toLowerCase().trim();
  const sUnit = (supplyUnit || 'kg').toLowerCase().trim();

  if (sUnit === 'kg' || sUnit === 'kilogram' || sUnit === 'ký' || sUnit === 'ky') {
    if (rUnit === 'gam' || rUnit === 'g' || rUnit === 'gram' || rUnit === 'gr') return amt / 1000;
    if (rUnit === 'mg' || rUnit === 'miligam') return amt / 1000000;
    if (rUnit === 'tạ' || rUnit === 'ta') return amt * 100;
    if (rUnit === 'tấn' || rUnit === 'tan') return amt * 1000;
    return amt;
  }
  if (sUnit === 'lít' || sUnit === 'lit' || sUnit === 'l') {
    if (rUnit === 'ml' || rUnit === 'cc' || rUnit === 'mililit') return amt / 1000;
    if (rUnit === 'm3' || rUnit === 'm³' || rUnit === 'khối') return amt * 1000;
    return amt;
  }
  if (sUnit === 'm3' || sUnit === 'm³' || sUnit === 'khối') {
    if (rUnit === 'lít' || rUnit === 'lit' || rUnit === 'l') return amt / 1000;
    if (rUnit === 'ml' || rUnit === 'cc') return amt / 1000000;
    return amt;
  }
  if (sUnit === 'gam' || sUnit === 'g' || sUnit === 'gram') {
    if (rUnit === 'kg' || rUnit === 'kilogram' || rUnit === 'ký') return amt * 1000;
    return amt;
  }
  if (sUnit === 'ml') {
    if (rUnit === 'lít' || rUnit === 'lit' || rUnit === 'l') return amt * 1000;
    return amt;
  }
  return amt;
}

function isSupplyFinanceRedacted(user, queryRole) {
  if (!user || user.role === 'admin') return false;
  if (user.allow_view_finance === false) return true;
  if (queryRole === 'care_worker' || queryRole === 'auditor_readonly') return true;
  if (['care_worker', 'auditor_readonly'].includes(user.sub_role) && user.allow_view_finance !== true) return true;
  return false;
}

function isSupplyExpired(supply) {
  if (!supply || !supply.expiry_date) return false;
  const expStr = supply.expiry_date instanceof Date
    ? supply.expiry_date.toISOString().slice(0, 10)
    : String(supply.expiry_date).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expStr)) return false;
  return expStr < new Date().toISOString().slice(0, 10);
}

function isSupplyLowStock(supply) {
  if (!supply) return false;
  if (['Tiền nước', 'Nhân công'].includes(supply.category)) return false;
  const alertMin = parseFloat(supply.min_stock_alert) || 0;
  if (alertMin <= 0) return false;
  return (parseFloat(supply.stock_quantity) || 0) <= alertMin;
}

function normalizeSupplyCategory(cat, name = '') {
  const text = `${cat || ''} ${name || ''}`.toLowerCase();
  if (/thuốc|bvtv|trừ\s*sâu|trừ\s*bệnh|trị\s*nấm|diệt|anvil|score|amistar|ridomil|tilt|antracol|mancozeb|nativo|pes|fungi|hoạt chất|phun|kháng\s*sinh|rầy|sâu/i.test(text)) {
    return 'Phun thuốc';
  }
  if (/nước|tưới|thủy lợi/i.test(text) && !/phân|thuốc/i.test(text)) {
    return 'Tiền nước';
  }
  if (/nhân\s*công|tiền\s*công|lao\s*động|công\s*nhân/i.test(text)) {
    return 'Nhân công';
  }
  return 'Bón phân';
}

function normalizeSupplyUnit(rawUnit) {
  if (!rawUnit) return 'kg';
  const u = rawUnit.toString().toLowerCase().trim();
  if (['chai', 'lọ', 'bình', 'ống'].includes(u)) return 'chai';
  if (['gói', 'bịch', 'túi'].includes(u)) return 'gói';
  if (['can', 'thùng'].includes(u)) return 'can';
  if (['lít', 'lit', 'l'].includes(u)) return 'lít';
  if (['ml', 'mililit', 'cc'].includes(u)) return 'ml';
  if (['g', 'gam', 'gram'].includes(u)) return 'g';
  if (['kg', 'kí', 'ký', 'bao'].includes(u)) return 'kg';
  if (['m3', 'm³', 'khối'].includes(u)) return 'm3';
  if (['ngày công', 'công'].includes(u)) return 'ngày công';
  return 'khác';
}

function resolveSupplyActorName(reqUser) {
  return String((reqUser && (reqUser.full_name || reqUser.name || reqUser.email)) || 'Chủ trang trại').trim();
}

function canUserAccessSupply(reqUser, supplyRow) {
  if (!reqUser || !supplyRow) return false;
  if (reqUser.role === 'admin') return true;
  if (Number(supplyRow.user_id) === Number(reqUser.id)) return true;
  if (reqUser.parent_user_id && Number(supplyRow.user_id) === Number(reqUser.parent_user_id)) return true;
  if (reqUser.farm_id && supplyRow.farm_id && Number(supplyRow.farm_id) === Number(reqUser.farm_id)) return true;
  return false;
}

module.exports = {
  convertSupplyQtyToBaseUnit,
  isSupplyFinanceRedacted,
  isSupplyExpired,
  isSupplyLowStock,
  normalizeSupplyCategory,
  normalizeSupplyUnit,
  resolveSupplyActorName,
  canUserAccessSupply
};
