const express = require('express');
const router = express.Router();
const {
    getMedicines,
    getMedicineById,
    createMedicine,
    updateMedicine,
    deleteMedicine,
    getMedicineVerifierCatalog,
    verifyMedicinePackage
} = require('../controllers/medicineController');
const { protect, optionalProtect } = require('../middleware/authMiddleware');

// Public / Optional-Auth Medicine Verifier Endpoints (before router.use(protect))
router.get('/verify/catalog', optionalProtect, getMedicineVerifierCatalog);
router.post('/verify', optionalProtect, verifyMedicinePackage);

router.use(protect); // All personal medicine reminder CRUD routes require authentication

router.route('/')
    .get(getMedicines)
    .post(createMedicine);

router.route('/:id')
    .get(getMedicineById)
    .put(updateMedicine)
    .delete(deleteMedicine);

module.exports = router;
