const { pool, invalidateAndBroadcast, queueService } = require('../../routes/plants/helpers');
const { syncSingleOfflineCareLog } = require('./offline-sync-care-log.service');
const { syncSingleFieldMutation } = require('./offline-sync-mutations.service');

async function offlineBatchSync(req, res) {
  if (req.user.role !== 'admin' && req.user.sub_role === 'auditor_readonly') {
    return res.status(403).json({
      error: 'Tài khoản Chỉ đọc (Auditor) không được phép đồng bộ ngoại tuyến.',
      code: 'READONLY_ROLE_FORBIDDEN'
    });
  }

  let client = null;
  let usingTxn = false;
  let db = pool;

  try {
    if (typeof pool.connect === 'function') {
      client = await pool.connect();
      if (client && typeof client.query === 'function') {
        await client.query('BEGIN');
        usingTxn = true;
        db = client;
      }
    }

    const careLogs = Array.isArray(req.body?.care_logs) ? req.body.care_logs : [];
    const fieldMutations = Array.isArray(req.body?.field_mutations) ? req.body.field_mutations : [];

    let spCounter = 0;
    const runInSavepoint = async (fn) => {
      if (!usingTxn) return await fn();
      const spName = `sp_offline_${++spCounter}`;
      await client.query(`SAVEPOINT ${spName}`);
      try {
        const out = await fn();
        await client.query(`RELEASE SAVEPOINT ${spName}`);
        return out;
      } catch (spErr) {
        await client.query(`ROLLBACK TO SAVEPOINT ${spName}`).catch(() => {});
        throw spErr;
      }
    };

    const syncedUuids = [];
    const rejectedItems = [];
    const affectedPlantIds = new Set();
    let syncedLogs = 0;
    let syncedMutations = 0;
    const nowIso = new Date().toISOString();

    for (const item of careLogs) {
      const baseClientUuid = item.client_uuid ? String(item.client_uuid).trim() : (item.id ? String(item.id).trim() : null);
      const targetIds = Array.isArray(item.plant_ids) && item.plant_ids.length > 0 ? item.plant_ids : (item.plant_id ? [item.plant_id] : []);

      if (targetIds.length === 0) {
        rejectedItems.push({ client_uuid: baseClientUuid, plant_id: null, code: 'INVALID_PLANT_ID', error: 'Thiếu mã cây trồng để đồng bộ nhật ký.' });
        continue;
      }

      let itemHasRejection = false;
      const isMultiTarget = targetIds.length > 1;

      for (const rawPid of targetIds) {
        const pid = parseInt(rawPid, 10);
        if (isNaN(pid) || pid <= 0) {
          rejectedItems.push({ client_uuid: baseClientUuid, plant_id: rawPid, code: 'INVALID_PLANT_ID', error: 'Mã cây trồng không hợp lệ.' });
          itemHasRejection = true;
          continue;
        }

        const rowClientUuid = baseClientUuid ? (isMultiTarget ? `${baseClientUuid}::${pid}` : baseClientUuid) : null;
        let outcome;
        try {
          outcome = await runInSavepoint(() => syncSingleOfflineCareLog(db, req, item, baseClientUuid, pid, rowClientUuid, nowIso));
        } catch (spErr) {
          if (spErr && spErr.code === '23505' && rowClientUuid) outcome = { duplicate: true };
          else throw spErr;
        }

        if (outcome && outcome.rejected) {
          rejectedItems.push(outcome.rejected);
          itemHasRejection = true;
        } else if (outcome && outcome.synced) {
          syncedLogs++;
          affectedPlantIds.add(pid);
        }
      }

      if (!itemHasRejection && baseClientUuid) syncedUuids.push(baseClientUuid);
    }

    for (const mut of fieldMutations) {
      const mutUuid = mut.client_uuid ? String(mut.client_uuid).trim() : (mut.id ? String(mut.id).trim() : null);
      const pid = parseInt(mut.plant_id, 10);
      if (isNaN(pid) || pid <= 0) {
        rejectedItems.push({ client_uuid: mutUuid, plant_id: mut.plant_id ?? null, code: 'INVALID_PLANT_ID', error: 'Mã cây trồng không hợp lệ.' });
        continue;
      }

      const outcome = await runInSavepoint(() => syncSingleFieldMutation(db, req, mut, mutUuid, pid));
      if (outcome && outcome.rejected) {
        rejectedItems.push(outcome.rejected);
      } else if (outcome && outcome.synced) {
        syncedMutations++;
        affectedPlantIds.add(pid);
        if (mutUuid) syncedUuids.push(mutUuid);
      }
    }

    if (usingTxn) await client.query('COMMIT');

    if (syncedLogs > 0 || syncedMutations > 0) {
      await invalidateAndBroadcast('plants_updated', {
        plant_ids: Array.from(affectedPlantIds),
        user_id: req.user.id,
        action: 'offline_batch_sync'
      }, ['plants_', 'supplies_']).catch(() => {});
    }

    await queueService.publish('care_log.batch_synced', {
      user_id: req.user.id,
      synced_logs: syncedLogs,
      synced_mutations: syncedMutations
    }).catch(() => {});

    if (syncedMutations > 0) {
      await queueService.publish('gis.spatial_index_refresh', { user_id: req.user.id }).catch(() => {});
    }

    res.json({
      success: true,
      synced_logs: syncedLogs,
      synced_mutations: syncedMutations,
      synced_uuids: Array.from(new Set(syncedUuids)),
      rejected_items: rejectedItems,
      message: rejectedItems.length > 0
        ? `Đã đồng bộ ${syncedLogs} nhật ký và ${syncedMutations} thao tác (${rejectedItems.length} mục bị từ chối theo quy chuẩn VietGAP/RBAC).`
        : `Đã đồng bộ hàng loạt ${syncedLogs} nhật ký và ${syncedMutations} thao tác thực địa thành công!`
    });
  } catch (err) {
    if (usingTxn && client) await client.query('ROLLBACK').catch(() => {});
    console.error('Error in offline-batch-sync:', err);
    res.status(500).json({ error: 'Lỗi đồng bộ hàng loạt: ' + err.message });
  } finally {
    if (client && typeof client.release === 'function') client.release();
  }
}

module.exports = { offlineBatchSync };
