const express = require('express');
const router = express.Router();
const {
    getEmergencyResources,
    createEmergencyResource,
    verifyEmergencyResource
} = require('../controllers/emergencyController');
const { optionalProtect } = require('../middleware/authMiddleware');

router.get('/resources', optionalProtect, getEmergencyResources);
router.post('/resources', optionalProtect, createEmergencyResource);
router.post('/resources/:id/verify', optionalProtect, verifyEmergencyResource);

module.exports = router;
