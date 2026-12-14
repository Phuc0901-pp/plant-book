const pool = require('../../config/db');

async function fetchProfitUsageSummary(reqUser, isAssignedScope, user_id, filterFarmId, filterYear) {
  let usageQuery = `
    SELECT su.id, su.supply_id, su.farm_id, su.plant_id, su.usage_date, su.quantity, su.unit_price, su.total_cost, su.note,
           COALESCE(s.name, 'Vật tư') as supply_name,
           COALESCE(s.category, 'Khác') as supply_category,
           COALESCE(s.unit, 'đơn vị') as supply_unit,
           p.assigned_to_user_id
    FROM supply_usages su
    LEFT JOIN supplies s ON su.supply_id = s.id
    LEFT JOIN plants p ON su.plant_id = p.id
    WHERE 1=1
  `;
  const usageParams = [];
  let uIdx = 1;

  if (reqUser.role === 'admin' && user_id && user_id !== 'all') {
    usageQuery += ` AND (su.user_id = $${uIdx} OR su.farm_id IN (SELECT id FROM farms WHERE user_id = $${uIdx}))`;
    usageParams.push(parseInt(user_id));
    uIdx++;
  } else if (reqUser.role !== 'admin') {
    if (isAssignedScope) {
      usageQuery += ` AND (p.assigned_to_user_id = $${uIdx} OR (su.plant_id IS NULL AND su.user_id = $${uIdx}) OR p.farm_id IN (SELECT id FROM farms WHERE user_id = $${uIdx}))`;
      usageParams.push(reqUser.id);
      uIdx++;
    } else {
      usageQuery += ` AND (
        su.user_id = $${uIdx}
        OR su.user_id = COALESCE($${uIdx + 1}::int, 0)
        OR su.user_id IN (SELECT user_id FROM farms WHERE id = (SELECT farm_id FROM users WHERE id = $${uIdx}))
        OR su.user_id IN (SELECT id FROM users WHERE farm_id IN (SELECT id FROM farms WHERE user_id = $${uIdx}))
        OR su.farm_id IN (SELECT id FROM farms WHERE user_id = $${uIdx} OR user_id = COALESCE($${uIdx + 1}::int, 0) OR id = (SELECT farm_id FROM users WHERE id = $${uIdx}))
        OR p.farm_id IN (SELECT id FROM farms WHERE user_id = $${uIdx} OR id = (SELECT farm_id FROM users WHERE id = $${uIdx}))
        OR p.created_by = $${uIdx}
        OR su.plant_id IN (SELECT id FROM plants WHERE created_by = $${uIdx} OR farm_id IN (SELECT id FROM farms WHERE user_id = $${uIdx} OR id = (SELECT farm_id FROM users WHERE id = $${uIdx})))
      )`;
      usageParams.push(reqUser.id, reqUser.parent_user_id || null);
      uIdx += 2;
    }
  }

  if (filterFarmId) {
    usageQuery += ` AND (su.farm_id = $${uIdx} OR p.farm_id = $${uIdx} OR su.plant_id IN (SELECT id FROM plants WHERE farm_id = $${uIdx}) OR su.farm_id IS NULL)`;
    usageParams.push(filterFarmId);
    uIdx++;
  }

  if (filterYear) {
    usageQuery += ` AND (EXTRACT(YEAR FROM su.usage_date::timestamp) = $${uIdx} OR su.usage_date::text LIKE $${uIdx + 1} || '%')`;
    usageParams.push(filterYear, String(filterYear));
    uIdx += 2;
  }

  const usageRes = await pool.query(usageQuery, usageParams);
  let totalSpent = 0;
  const usageCount = usageRes.rows.length;
  const categorySpent = {
    'Bón phân': 0,
    'Phun thuốc': 0,
    'Tiền nước': 0,
    'Nhân công': 0
  };
  const categoryUsageCount = {
    'Bón phân': 0,
    'Phun thuốc': 0,
    'Tiền nước': 0,
    'Nhân công': 0
  };

  usageRes.rows.forEach(u => {
    const cost = parseFloat(u.total_cost) || 0;
    totalSpent += cost;
    let cat = u.supply_category;
    if (!cat || cat === 'Khác' || cat === 'Vật tư khác') {
      const n = (u.note || '').toLowerCase();
      if (n.includes('tưới') || n.includes('nuoc') || n.includes('nước')) cat = 'Tiền nước';
      else if (n.includes('phân') || n.includes('phan')) cat = 'Bón phân';
      else if (n.includes('thuốc') || n.includes('thuoc') || n.includes('sâu') || n.includes('bệnh')) cat = 'Phun thuốc';
      else if (n.includes('công') || n.includes('cong') || n.includes('nhân công')) cat = 'Nhân công';
      else cat = 'Khác';
    }
    if (categorySpent[cat] !== undefined) {
      categorySpent[cat] += cost;
    } else {
      categorySpent[cat] = (categorySpent[cat] || 0) + cost;
    }
    if (categoryUsageCount[cat] !== undefined) {
      categoryUsageCount[cat] += 1;
    } else {
      categoryUsageCount[cat] = (categoryUsageCount[cat] || 0) + 1;
    }
  });

  return { totalSpent, usageCount, categorySpent, categoryUsageCount };
}

module.exports = { fetchProfitUsageSummary };
