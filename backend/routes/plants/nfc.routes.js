const express = require('express');
const path = require('path');
const router = express.Router();
const { auth } = require('./helpers');
const { purgeServiceDir } = require('../../utils/freshRequire');

purgeServiceDir(path.join(__dirname, '../../services/plants'), ['nfc-']);

const { getFarmTags, lookupNfcUid, listUnassignedTrees } = require('../../services/plants/nfc-tag-lookup.service');
const { assignPlantNfc } = require('../../services/plants/nfc-plant-assign.service');
const { provisionNtag213, getSecurityLogs, verifyWrite } = require('../../services/plants/nfc-provision-verify.service');
const { verifyScan } = require('../../services/plants/nfc-scan-verify.service');
const { getInventory, syncInventory, batchAddInventory } = require('../../services/plants/nfc-inventory-crud.service');
const { unassignAllInventory, unassignSingleInventory, deleteInventoryTag } = require('../../services/plants/nfc-inventory-unassign.service');
const { importInventory } = require('../../services/plants/nfc-inventory-import.service');
const { tagNfcGps } = require('../../services/plants/nfc-tag-gps-bind.service');
const { bindTagQuick } = require('../../services/plants/nfc-bind-quick-reissue.service');
const { reissueNfcLevel } = require('../../services/plants/nfc-reissue.service');
const { singleProvision } = require('../../services/plants/nfc-single-provision.service');

router.get(['/farms/:farmId/tags', '/farm/:farmId/tags', '/nfc/farm/:farmId/tags'], auth, getFarmTags);
router.put('/:id/nfc', auth, assignPlantNfc);
router.post('/plants/:id/nfc/provision-ntag213', auth, provisionNtag213);
router.post('/plants/nfc/verify-scan', verifyScan);
router.get('/farms/:farmId/nfc-security-logs', auth, getSecurityLogs);

router.get('/farms/:farmId/nfc-inventory', auth, getInventory);
router.post('/farms/:farmId/nfc-inventory/sync', auth, syncInventory);
router.post('/farms/:farmId/nfc-inventory/batch', auth, batchAddInventory);
router.post('/farms/:farmId/nfc-inventory/import', auth, importInventory);
router.post('/farms/:farmId/nfc-inventory/unassign-all', auth, unassignAllInventory);
router.post('/farms/:farmId/nfc-inventory/:id/unassign', auth, unassignSingleInventory);
router.delete('/farms/:farmId/nfc-inventory/:id', auth, deleteInventoryTag);

router.post('/farms/:farmId/tag-nfc-gps', auth, tagNfcGps);
router.get('/nfc/:uid', lookupNfcUid);
router.get('/farms/:farmId/unassigned-trees', auth, listUnassignedTrees);
router.post('/farms/:farmId/bind-tag-quick', auth, bindTagQuick);
router.post(['/single-provision', '/plants/single-provision'], auth, singleProvision);
router.post(['/nfc/verify-write', '/plants/nfc/verify-write'], auth, verifyWrite);
router.post('/:id(\\d+)/nfc-reissue', auth, reissueNfcLevel);

module.exports = router;
