const express = require('express');
const path = require('path');
const router = express.Router();
const { auth, admin, upload } = require('./helpers');
const { purgeServiceDir } = require('../../utils/freshRequire');

purgeServiceDir(path.join(__dirname, '../../services/plants'), ['plant-lifecycle', 'media-', 'batch-care', 'single-care', 'logs-', 'offline-']);
const {
  softDeletePlant,
  restorePlant
} = require('../../services/plants/plant-lifecycle.service');
const {
  getGrowthPhotos,
  getDiseaseMedia,
  getPlantMedia,
  uploadPlantMedia,
  deletePlantMedia,
  rejectDeletePlantMedia
} = require('../../services/plants/media-crud.service');
const { createBatchCareLogs } = require('../../services/plants/batch-care-logs-exec.service');
const { createSingleCareLog } = require('../../services/plants/single-care-log.service');
const { updateCareLog } = require('../../services/plants/logs-update.service');
const {
  previewBatchDeleteLogs,
  batchDeleteLogs
} = require('../../services/plants/logs-delete-batch.service');
const {
  restoreCareLog,
  deleteCareLog
} = require('../../services/plants/logs-restore-delete.service');
const { offlineBatchSync } = require('../../services/plants/offline-batch-sync.service');

router.delete('/:id', auth, admin, softDeletePlant);
router.post('/:id/restore', auth, admin, restorePlant);
router.get('/:id(\\d+)/growth-photos', auth, getGrowthPhotos);
router.get('/:id(\\d+)/disease-media', auth, getDiseaseMedia);
router.get('/:id(\\d+)/media', auth, getPlantMedia);
router.post(['/:id/media', '/:id/growth-photo'], auth, upload.array('files', 20), uploadPlantMedia);
router.delete('/:plantId/media/:mediaId', auth, deletePlantMedia);
router.post('/:plantId/media/:mediaId/reject-delete', auth, admin, rejectDeletePlantMedia);
router.post('/batch-care-logs', auth, createBatchCareLogs);
router.post(['/:id/logs', '/:id/care-log'], auth, createSingleCareLog);
router.put('/:plantId/logs/:logId', auth, updateCareLog);
router.post('/logs/batch-delete/preview', auth, previewBatchDeleteLogs);
router.post(['/logs/batch-delete', '/logs/batch-soft-delete'], auth, batchDeleteLogs);
router.post('/logs/:logId/restore', auth, restoreCareLog);
router.delete(['/:plantId/logs/:logId', '/logs/:logId'], auth, deleteCareLog);
router.post('/offline-batch-sync', auth, offlineBatchSync);

module.exports = router;
