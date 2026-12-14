const express = require('express');
const path = require('path');
const router = express.Router();
const auth = require('../middleware/auth');
const admin = require('../middleware/admin');
const { purgeServiceDir } = require('../utils/freshRequire');

purgeServiceDir(path.join(__dirname, '../services/farms'));

const { listFarms, getFarmById, createFarm } = require('../services/farms/farms-crud.service');
const { updateFarm } = require('../services/farms/farms-update.service');
const { getFarmApiLink, controlFarmApi } = require('../services/farms/farms-api-control.service');
const { exportFullDataset } = require('../services/farms/farms-dataset-export.service');
const { selfInitFarm, restoreFarm } = require('../services/farms/farms-lifecycle.service');
const { deleteFarm } = require('../services/farms/farms-delete.service');
const { clearFarmGps } = require('../services/farms/farms-gps-clear.service');
const { getFarmIotData } = require('../services/farms/farms-iot-data.service');
const { refreshFarmIotData } = require('../services/farms/farms-iot-pull.service');
const { auditNormalizeAreas } = require('../services/farms/farms-area-audit.service');

router.get('/', auth, listFarms);
router.get('/:id', auth, getFarmById);
router.get('/:id/api-link', auth, getFarmApiLink);
router.post('/:id/api-control', auth, admin, controlFarmApi);
router.get(['/:id/full-dataset', '/:id/export-json'], exportFullDataset);
router.post('/self-init', auth, selfInitFarm);
router.post('/', auth, admin, createFarm);
router.put('/:id', auth, updateFarm);
router.post('/:id/clear-gps', auth, clearFarmGps);
router.get('/:id/iot-data', auth, getFarmIotData);
router.post('/:id/iot-data/refresh', auth, refreshFarmIotData);
router.delete('/:id', auth, deleteFarm);
router.post('/:id/restore', auth, restoreFarm);
router.post('/audit-normalize-areas', auth, admin, auditNormalizeAreas);

module.exports = router;
