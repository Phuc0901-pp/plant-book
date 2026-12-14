const express = require('express');
const path = require('path');
const router = express.Router();
const pool = require('../config/db');
const auth = require('../middleware/auth');
const { purgeServiceDir } = require('../utils/freshRequire');

purgeServiceDir(path.join(__dirname, '../services/supplies'));

const { listSupplies } = require('../services/supplies/supplies-list.service');
const { createSupply } = require('../services/supplies/supplies-create.service');
const { updateSupply, deleteSupply } = require('../services/supplies/supplies-update-delete.service');
const { upload, uploadSupplyImage } = require('../services/supplies/supplies-upload.service');
const { scanSupplyImage } = require('../services/supplies/supplies-media-scan.service');
const { restockSupply } = require('../services/supplies/supplies-restock.service');
const { getRestockHistory } = require('../services/supplies/supplies-restock-history.service');
const { listUsages, deleteUsage } = require('../services/supplies/supplies-usages.service');
const { createUsage } = require('../services/supplies/supplies-usage-create.service');
const { getSuppliesAnalytics } = require('../services/supplies/supplies-analytics.service');
const { recalculateStock } = require('../services/supplies/supplies-reconcile.service');
const { getProfitOverview } = require('../services/supplies/supplies-profit.service');

pool.query('ALTER TABLE supplies ADD COLUMN IF NOT EXISTS fertilizer_composition TEXT').catch(err => console.warn('Schema check warning:', err.message));

router.get('/', auth, listSupplies);
router.post('/upload-image', auth, upload.single('file'), uploadSupplyImage);
router.post('/scan-image', auth, upload.single('file'), scanSupplyImage);
router.post('/', auth, createSupply);
router.put('/:id', auth, updateSupply);
router.delete('/:id', auth, deleteSupply);
router.post('/:id/restock', auth, restockSupply);
router.get('/:id(\\d+)/restock-history', auth, getRestockHistory);
router.get('/usages', auth, listUsages);
router.post('/usages', auth, createUsage);
router.delete('/usages/:id', auth, deleteUsage);
router.get('/analytics', auth, getSuppliesAnalytics);
router.post('/recalculate-stock', auth, recalculateStock);
router.get('/profit-overview', auth, getProfitOverview);

module.exports = router;
