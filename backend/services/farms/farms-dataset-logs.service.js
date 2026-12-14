function buildNormalizedLogsAndIncidents(allLogs, isRestrictedCareWorker) {
  const logsByPlant = {};
  const diseaseRecords = [];
  const harvestRecords = [];

  let totalRevenue = 0;
  let totalHarvestWeightKg = 0;
  let totalHarvestFruits = 0;

  allLogs.forEach(log => {
    let details = log.details;
    if (typeof details === 'string') {
      try { details = JSON.parse(details); } catch (_) { details = {}; }
    }
    details = details || {};

    const logMedia = [];
    if (log.image_url) logMedia.push({ type: 'image', url: log.image_url });
    if (log.video_url) logMedia.push({ type: 'video', url: log.video_url });
    if (Array.isArray(details.images)) {
      details.images.forEach(u => logMedia.push({ type: 'image', url: u }));
    }
    if (Array.isArray(details.videos)) {
      details.videos.forEach(u => logMedia.push({ type: 'video', url: u }));
    }

    const safeDetails = isRestrictedCareWorker
      ? (() => {
          const copy = { ...details };
          delete copy.unit_price;
          delete copy.total_cost;
          delete copy.total_revenue;
          delete copy.price_per_tree;
          delete copy.revenue;
          return copy;
        })()
      : details;

    const normalizedLog = {
      log_id: log.id,
      plant_id: log.plant_id,
      log_type: log.log_type,
      log_date: log.log_date,
      batch_code: log.batch_code || null,
      equipment_used: log.equipment_used || null,
      description: log.description || log.note || details.note || '',
      cost_vnd: isRestrictedCareWorker ? null : (parseFloat(log.cost) || parseFloat(details.total_cost) || 0),
      phi_days: (log.phi_days !== undefined && log.phi_days !== null) ? log.phi_days : (details.phi_days !== undefined ? details.phi_days : null),
      quarantine_until: details.phi_until_date || log.quarantine_until || null,
      technical_details: safeDetails,
      media_attachments: logMedia,
      iso27001_audit: {
        prev_log_hash: log.prev_log_hash,
        record_hash: log.record_hash,
        is_locked: log.is_locked
      },
      recorded_by: log.actor_name || log.operator_name || null,
      created_at: log.created_at
    };

    if (!logsByPlant[log.plant_id]) logsByPlant[log.plant_id] = [];
    logsByPlant[log.plant_id].push(normalizedLog);

    const lTypeLower = String(log.log_type || '').toLowerCase();
    if (lTypeLower.includes('bệnh') || lTypeLower.includes('sâu') || lTypeLower.includes('disease') || details.disease_name) {
      diseaseRecords.push({
        log_id: log.id,
        plant_id: log.plant_id,
        detected_date: log.log_date,
        disease_name: details.disease_name || log.description || log.note || log.log_type,
        severity: details.severity || details.level || 'Cần theo dõi',
        treatment_measure: details.treatment || details.medicine || log.description || log.note || null,
        media: logMedia
      });
    }

    const isFruitAuditLog = lTypeLower.includes('kiểm toán quả') || lTypeLower.includes('kiem toan qua') || Boolean(details.audit_stage || details.fruit_stage);
    if (
      !isFruitAuditLog && (
        lTypeLower.includes('thu hoạch') ||
        lTypeLower.includes('thu') ||
        lTypeLower.includes('harvest') ||
        details.total_revenue ||
        details.price_per_tree ||
        details.fruit_count
      )
    ) {
      const rev = parseFloat(details.total_revenue) || parseFloat(details.price_per_tree) || parseFloat(details.revenue) || parseFloat(log.cost) || 0;
      const weightKg = parseFloat(details.amount) || parseFloat(details.yield_kg) || parseFloat(details.quantity) || 0;
      const fruits = parseFloat(details.fruit_count) || 0;

      totalRevenue += rev;
      totalHarvestWeightKg += weightKg;
      totalHarvestFruits += fruits;

      harvestRecords.push({
        log_id: log.id,
        plant_id: log.plant_id,
        batch_code: log.batch_code || null,
        harvest_date: log.log_date,
        yield_weight_kg: weightKg,
        fruit_count: fruits,
        revenue_vnd: isRestrictedCareWorker ? null : rev,
        buyer_or_note: details.buyer || log.description || log.note || null,
        media: logMedia
      });
    }
  });

  return { logsByPlant, diseaseRecords, harvestRecords, totalRevenue, totalHarvestWeightKg, totalHarvestFruits };
}

module.exports = { buildNormalizedLogsAndIncidents };
