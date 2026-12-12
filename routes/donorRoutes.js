const express = require('express');
const router = express.Router();
const {
    getDonors,
    getDonorById,
    createDonor,
    updateDonor,
    deleteDonor,
    getNetworkState,
    createEmergencyRequest,
    verifyEmergencyRequest,
    acceptEmergencyRequest,
    declineEmergencyRequest,
    updateAssignmentStage,
    toggleAssignmentConsent,
    updateNetworkProfile,
    verifyNetworkDonor
} = require('../controllers/donorController');
const { protect, optionalProtect } = require('../middleware/authMiddleware');

// BloodLink Real-Time Emergency Network Routes (placed before /:id)
router.get('/network/state', optionalProtect, getNetworkState);
router.post('/network/requests', optionalProtect, createEmergencyRequest);
router.post('/network/requests/:id/verify', optionalProtect, verifyEmergencyRequest);
router.post('/network/requests/:id/accept', optionalProtect, acceptEmergencyRequest);
router.post('/network/requests/:id/decline', optionalProtect, declineEmergencyRequest);
router.put('/network/assignments/:id/stage', optionalProtect, updateAssignmentStage);
router.put('/network/assignments/:id/consent', optionalProtect, toggleAssignmentConsent);
router.put('/network/profile', optionalProtect, updateNetworkProfile);
router.put('/network/donors/:id/verify', optionalProtect, verifyNetworkDonor);

// Standard Clinic Blood Donors CRUD
router.route('/')
    .get(getDonors)
    .post(protect, createDonor);

router.route('/:id')
    .get(getDonorById)
    .put(protect, updateDonor)
    .delete(protect, deleteDonor);

module.exports = router;
