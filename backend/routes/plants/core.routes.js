const express = require('express');
const path = require('path');
const router = express.Router();
const { auth, admin } = require('./helpers');
const { purgeServiceDir } = require('../../utils/freshRequire');

purgeServiceDir(path.join(__dirname, '../../services/plants'), ['core-']);
const {
  listPlants,
  getNearbyGpsPlants,
  getSmartReminders
} = require('../../services/plants/core-list-nearby.service');
const {
  getRecentLogs,
  getAllMedia,
  getFarmLogs
} = require('../../services/plants/core-logs-query.service');
const {
  getPlantById,
  getPlantLogs
} = require('../../services/plants/core-plant-detail.service');
const {
  batchImportPlants,
  batchCreatePlantsRange
} = require('../../services/plants/core-batch-range.service');
const { createPlant } = require('../../services/plants/core-crud-create.service');
const { updatePlant } = require('../../services/plants/core-crud-update.service');
const {
  getFarmPlots,
  updatePlantGps
} = require('../../services/plants/core-crud-gps.service');
const { reorderFarmPlantsByGps } = require('../../services/plants/core-gps-reorder.service');
const {
  queryIsoReports,
  listSavedReports,
  getSavedReportById
} = require('../../services/plants/core-reports-read.service');
const {
  createSavedReport,
  renameSavedReport,
  deleteSavedReport
} = require('../../services/plants/core-reports-write.service');

router.get('/', auth, listPlants);
router.get('/nearby-gps', auth, getNearbyGpsPlants);
router.get('/smart-reminders', auth, getSmartReminders);
router.get('/logs/recent', auth, getRecentLogs);
router.get('/media/all', auth, getAllMedia);
router.get('/reports/query', auth, queryIsoReports);
router.get('/logs/farm/:farmId(\\d+)', auth, getFarmLogs);
router.get('/:id(\\d+)', auth, getPlantById);
router.get('/:id(\\d+)/logs', auth, getPlantLogs);
router.post('/batch', auth, admin, batchImportPlants);
router.post('/batch-range', auth, batchCreatePlantsRange);
router.get('/farms/:farmId/plots', auth, getFarmPlots);
router.post('/', auth, createPlant);
router.put('/:id', auth, admin, updatePlant);
router.put('/:id/gps', auth, updatePlantGps);
router.post('/farms/:farmId/reorder-by-gps', auth, reorderFarmPlantsByGps);
router.get('/reports', auth, listSavedReports);
router.get('/reports/:id(\\d+)', auth, getSavedReportById);
router.post('/reports', auth, createSavedReport);
router.patch('/reports/:id(\\d+)', auth, renameSavedReport);
router.delete('/reports/:id(\\d+)', auth, deleteSavedReport);

module.exports = router;
