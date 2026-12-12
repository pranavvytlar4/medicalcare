const Medicine = require('../models/Medicine');
const MedicineScan = require('../models/MedicineScan');
const {
    isDbConnected,
    memoryMedicines,
    MEDICINE_VERIFIER_CATALOG,
    memoryMedicineScans,
    savePersistedTools
} = require('../data/memoryStore');

/**
 * @desc    Get medicine reminders for current user
 * @route   GET /api/medicines
 * @access  Private
 */
const getMedicines = async (req, res, next) => {
    try {
        if (isDbConnected()) {
            let query = {};
            if (req.user.role === 'Patient') {
                query.user = req.user._id;
            } else if (req.query.patientId) {
                query.user = req.query.patientId;
            }

            const medicines = await Medicine.find(query).sort({ date: 1, time: 1 });
            return res.status(200).json({
                success: true,
                count: medicines.length,
                data: medicines
            });
        }

        // Memory Store Fallback
        let meds = [...memoryMedicines];
        if (req.user && req.user.role === 'Patient') {
            meds = meds.filter(m => m.user === req.user._id || m.user === req.user.id || !m.user);
        } else if (req.query.patientId) {
            meds = meds.filter(m => m.user === req.query.patientId);
        }

        const normalized = meds.map(m => ({
            ...m,
            medicineName: m.medicineName || m.name,
            name: m.medicineName || m.name
        }));

        return res.status(200).json({
            success: true,
            count: normalized.length,
            data: normalized
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Get single medicine reminder by ID
 * @route   GET /api/medicines/:id
 * @access  Private
 */
const getMedicineById = async (req, res, next) => {
    try {
        if (isDbConnected()) {
            const medicine = await Medicine.findById(req.params.id);

            if (!medicine) {
                return res.status(404).json({
                    success: false,
                    message: `Medicine reminder not found with id of ${req.params.id}`
                });
            }

            if (
                req.user.role !== 'Admin' &&
                medicine.user.toString() !== req.user._id.toString()
            ) {
                return res.status(403).json({
                    success: false,
                    message: 'Not authorized to access this medicine reminder.'
                });
            }

            return res.status(200).json({
                success: true,
                data: medicine
            });
        }

        const med = memoryMedicines.find(m => m._id === req.params.id);
        if (!med) {
            return res.status(404).json({
                success: false,
                message: `Medicine reminder not found with id of ${req.params.id}`
            });
        }

        return res.status(200).json({
            success: true,
            data: med
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Create new medicine reminder
 * @route   POST /api/medicines
 * @access  Private
 */
const createMedicine = async (req, res, next) => {
    try {
        const medicineName = req.body.medicineName || req.body.name;
        const { dosage, time, date } = req.body;
        const frequency = req.body.frequency || 'Weekly';
        const reminderDay = req.body.reminderDay || '';
        const instructions = req.body.instructions || '';

        if (!medicineName || !dosage || !date || !time) {
            return res.status(400).json({
                success: false,
                message: 'Please provide medicine name, dosage, reminder date, and reminder time.'
            });
        }

        const targetUser = (req.user && (req.user.role === 'Doctor' || req.user.role === 'Admin') && req.body.patientId)
            ? req.body.patientId
            : (req.user ? (req.user._id || req.user.id) : 'mem_patient_001');

        if (isDbConnected()) {
            const medicine = await Medicine.create({
                user: targetUser,
                medicineName,
                dosage,
                date,
                time,
                frequency,
                reminderDay
            });

            return res.status(201).json({
                success: true,
                message: 'Medicine reminder created successfully!',
                data: medicine
            });
        }

        const newMed = {
            _id: `med_${Date.now()}`,
            user: targetUser,
            medicineName,
            name: medicineName,
            dosage,
            frequency,
            reminderDay,
            time,
            date,
            instructions,
            createdAt: new Date()
        };

        memoryMedicines.unshift(newMed);

        return res.status(201).json({
            success: true,
            message: 'Medicine reminder created successfully!',
            data: newMed
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Update medicine reminder
 * @route   PUT /api/medicines/:id
 * @access  Private
 */
const updateMedicine = async (req, res, next) => {
    try {
        const medicineName = req.body.medicineName || req.body.name;
        const updateData = { ...req.body };
        if (medicineName) {
            updateData.medicineName = medicineName;
            updateData.name = medicineName;
        }

        if (isDbConnected()) {
            let medicine = await Medicine.findById(req.params.id);

            if (!medicine) {
                return res.status(404).json({
                    success: false,
                    message: `Medicine reminder not found with id of ${req.params.id}`
                });
            }

            if (
                req.user.role !== 'Admin' &&
                medicine.user.toString() !== req.user._id.toString()
            ) {
                return res.status(403).json({
                    success: false,
                    message: 'Not authorized to update this medicine reminder.'
                });
            }

            medicine = await Medicine.findByIdAndUpdate(req.params.id, updateData, {
                new: true,
                runValidators: true
            });

            return res.status(200).json({
                success: true,
                message: 'Medicine reminder updated successfully!',
                data: medicine
            });
        }

        const idx = memoryMedicines.findIndex(m => m._id === req.params.id);
        if (idx === -1) {
            return res.status(404).json({
                success: false,
                message: `Medicine reminder not found with id of ${req.params.id}`
            });
        }

        memoryMedicines[idx] = { ...memoryMedicines[idx], ...updateData };
        return res.status(200).json({
            success: true,
            message: 'Medicine reminder updated successfully!',
            data: memoryMedicines[idx]
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Delete medicine reminder
 * @route   DELETE /api/medicines/:id
 * @access  Private
 */
const deleteMedicine = async (req, res, next) => {
    try {
        if (isDbConnected()) {
            const medicine = await Medicine.findById(req.params.id);

            if (!medicine) {
                return res.status(404).json({
                    success: false,
                    message: `Medicine reminder not found with id of ${req.params.id}`
                });
            }

            if (
                req.user.role !== 'Admin' &&
                medicine.user.toString() !== req.user._id.toString()
            ) {
                return res.status(403).json({
                    success: false,
                    message: 'Not authorized to delete this medicine reminder.'
                });
            }

            await medicine.deleteOne();

            return res.status(200).json({
                success: true,
                message: 'Medicine reminder deleted successfully!'
            });
        }

        const idx = memoryMedicines.findIndex(m => m._id === req.params.id);
        if (idx === -1) {
            return res.status(404).json({
                success: false,
                message: `Medicine reminder not found with id of ${req.params.id}`
            });
        }

        memoryMedicines.splice(idx, 1);
        return res.status(200).json({
            success: true,
            message: 'Medicine reminder deleted successfully!'
        });
    } catch (error) {
        next(error);
    }
};

// ============================================================================
// Medicine Verifier (Strip / Box Authenticity, Expiry & Plain-Language Guide)
// ============================================================================
const parseExpiryStatus = (expiryStr) => {
    const clean = String(expiryStr || '').trim();
    if (!clean) return { expiryStatus: 'unknown', label: 'Not Specified', monthsLeft: null };

    // Accept YYYY-MM or MM/YYYY or MM-YYYY
    let year = null;
    let month = null;
    const isoMatch = clean.match(/^(\d{4})[-/](\d{1,2})/);
    const slashMatch = clean.match(/^(\d{1,2})[-/](\d{4})/);
    const shortSlashMatch = clean.match(/^(\d{1,2})[-/](\d{2})$/);

    if (isoMatch) {
        year = Number(isoMatch[1]);
        month = Number(isoMatch[2]);
    } else if (slashMatch) {
        month = Number(slashMatch[1]);
        year = Number(slashMatch[2]);
    } else if (shortSlashMatch) {
        month = Number(shortSlashMatch[1]);
        year = 2000 + Number(shortSlashMatch[2]);
    }

    if (!year || !month || month < 1 || month > 12) {
        return { expiryStatus: 'unknown', label: clean, monthsLeft: null };
    }

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    const monthsLeft = (year - currentYear) * 12 + (month - currentMonth);

    const formatted = `${String(month).padStart(2, '0')}/${year}`;
    if (monthsLeft < 0) {
        return {
            expiryStatus: 'expired',
            label: `Expired (${formatted})`,
            monthsLeft
        };
    }
    if (monthsLeft <= 2) {
        return {
            expiryStatus: 'expiring_soon',
            label: `Expiring Soon (${formatted} · ${monthsLeft} mo left)`,
            monthsLeft
        };
    }
    return {
        expiryStatus: 'valid',
        label: `Valid until ${formatted} (${monthsLeft} months left)`,
        monthsLeft
    };
};

/**
 * @desc    Get curated medicine verification catalog & recent scan history
 * @route   GET /api/medicines/verify/catalog
 * @access  Public (Optional Auth)
 */
const getMedicineVerifierCatalog = async (req, res, next) => {
    try {
        let scans = [];
        if (isDbConnected()) {
            const dbScans = await MedicineScan.find().sort({ timestampMs: -1 }).limit(15);
            if (dbScans.length === 0 && memoryMedicineScans.length > 0) {
                await MedicineScan.insertMany(
                    memoryMedicineScans.map((s) => ({ ...s, scanId: s.id }))
                );
                scans = memoryMedicineScans;
            } else {
                scans = dbScans.map((s) => ({ ...s.toObject(), id: s.scanId }));
            }
        } else {
            scans = [...memoryMedicineScans].sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
        }

        return res.status(200).json({
            success: true,
            catalog: MEDICINE_VERIFIER_CATALOG,
            recentScans: scans.slice(0, 12)
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Verify medicine strip/box authenticity, expiry, and return plain-language instructions
 * @route   POST /api/medicines/verify
 * @access  Public (Optional Auth)
 */
const verifyMedicinePackage = async (req, res, next) => {
    try {
        const {
            batchCode = '',
            barcodeData = '',
            medicineName = '',
            printedExpiry = '',
            scanSource = 'Manual / Strip Entry'
        } = req.body;

        const cleanBatch = String(batchCode).trim().toUpperCase();
        const cleanBarcode = String(barcodeData).trim();
        const cleanName = String(medicineName).trim();

        if (!cleanBatch && !cleanBarcode && !cleanName) {
            return res.status(400).json({
                success: false,
                message: 'Please scan a barcode/strip or enter a batch number or medicine name.'
            });
        }

        const combinedQuery = `${cleanBatch} ${cleanBarcode} ${cleanName}`.toLowerCase();

        // Check known counterfeit/tampered/recalled batch signatures
        const isFlaggedCounterfeit = /(fake|suspect|counterfeit|recall|invalid|tamper|999|404)/i.test(
            `${cleanBatch} ${cleanBarcode}`
        );

        // Match medicine in registry by batch, GTIN prefix, brand, or generic name
        let matched = MEDICINE_VERIFIER_CATALOG.find((item) => {
            const batchMatch = cleanBatch && item.validBatches.some((b) => b.toUpperCase() === cleanBatch);
            const gtinMatch = cleanBarcode && cleanBarcode.includes(item.gtinPrefix);
            const nameMatch =
                cleanName &&
                (item.brandName.toLowerCase().includes(cleanName.toLowerCase()) ||
                    cleanName.toLowerCase().includes(item.brandName.toLowerCase()) ||
                    item.genericName.toLowerCase().includes(cleanName.toLowerCase()));
            const combinedMatch =
                combinedQuery.includes(item.brandName.toLowerCase()) ||
                item.validBatches.some((b) => combinedQuery.includes(b.toLowerCase()));
            return batchMatch || gtinMatch || nameMatch || combinedMatch;
        });

        const effectiveExpiry = printedExpiry || matched?.sampleExpiry || '';
        const expiryInfo = parseExpiryStatus(effectiveExpiry);

        let authenticityStatus = 'unverified';
        let verdictTitle = 'Batch Not Found in Registered Sample Registry';
        let verdictSummary =
            'This medicine name or batch code could not be matched to our verified manufacturer batch registry. Inspect physical hologram seals and buy only from a licensed pharmacy with a GST bill.';

        if (isFlaggedCounterfeit) {
            authenticityStatus = 'suspect';
            verdictTitle = 'Counterfeit / Recalled Batch Alert — Do Not Consume';
            verdictSummary =
                'This batch code matches a flagged counterfeit or recalled pattern. Stop immediately, keep the strip intact, and report to the pharmacy or CDSCO toll-free helpline (1800-180-3024).';
        } else if (matched) {
            const exactBatchVerified =
                !cleanBatch ||
                matched.validBatches.some((b) => b.toUpperCase() === cleanBatch) ||
                (cleanBarcode && cleanBarcode.includes(matched.gtinPrefix));

            if (expiryInfo.expiryStatus === 'expired') {
                authenticityStatus = 'expired';
                verdictTitle = 'Authentic Medicine — EXPIRED (Do Not Take)';
                verdictSummary = `Matched ${matched.brandName} by ${matched.manufacturer}, but the printed expiry (${expiryInfo.label}) has already passed. Expired medicines can lose strength or cause harm.`;
            } else if (exactBatchVerified) {
                authenticityStatus = 'genuine';
                verdictTitle = 'Genuine & Verified Manufacturer Batch';
                verdictSummary = `Verified ${matched.brandName} (${matched.genericName}) manufactured by ${matched.manufacturer} under CDSCO License ${matched.cdscoLicense}.`;
            } else {
                authenticityStatus = 'unverified';
                verdictTitle = 'Brand Found — Batch Number Unconfirmed';
                verdictSummary = `Recognized ${matched.brandName}, but batch "${cleanBatch}" was not in our pre-loaded sample list. Confirm the printed hologram, foil embossing, and pharmacy invoice before taking.`;
            }
        } else if (expiryInfo.expiryStatus === 'expired') {
            authenticityStatus = 'expired';
            verdictTitle = 'Expired Medicine Detected — Do Not Use';
            verdictSummary = `The entered expiry date (${expiryInfo.label}) has passed. Dispose of this strip safely.`;
        }

        const plainLanguageGuide = matched
            ? {
                  whatItDoes: matched.whatItDoes,
                  howToTake: matched.howToTake,
                  maxDailyDose: matched.maxDailyDose,
                  foodTiming: matched.foodTiming,
                  avoidMixing: matched.avoidMixing,
                  whenToCallDoctor: matched.whenToCallDoctor,
                  stripChecks: matched.stripChecks
              }
            : {
                  whatItDoes: 'Always verify the active generic salt printed below the brand name before consuming.',
                  howToTake: 'Follow the exact tablet count and timing written on your doctor’s prescription.',
                  maxDailyDose: 'Do not exceed the maximum daily dose shown on the strip or carton.',
                  foodTiming: 'Check the label for "After Food" or "Before Breakfast (Empty Stomach)" guidance.',
                  avoidMixing: 'Avoid doubling up medicines with the same active ingredient (such as Paracetamol).',
                  whenToCallDoctor: 'Ask a licensed pharmacist or doctor before use if the strip lacks a clear batch number or expiry date.',
                  stripChecks: [
                      'Verify sharp printing without smudged ink or spelling mistakes',
                      'Ensure Batch No. and Expiry Date match on both outer carton and inner foil',
                      'Check that tamper-evident hologram and foil blister pockets are intact'
                  ]
              };

        const scanRecord = {
            id: `scan_${Date.now()}`,
            scanId: `scan_${Date.now()}`,
            batchCode: cleanBatch || (matched ? matched.validBatches[0] : 'UNSPECIFIED'),
            medicineName: matched ? matched.brandName : cleanName || 'Unknown Strip',
            genericName: matched ? matched.genericName : 'Check active ingredient on foil',
            manufacturer: matched ? matched.manufacturer : 'Verify manufacturer license on carton',
            cdscoLicense: matched ? matched.cdscoLicense : 'Not matched',
            category: matched ? matched.category : 'General Medicine',
            authenticityStatus,
            expiryStatus: expiryInfo.expiryStatus,
            expiryLabel: expiryInfo.label,
            expiryDate: effectiveExpiry,
            scanSource,
            scannedBy: req.user?.name || 'Medical Care Visitor',
            timestampMs: Date.now()
        };

        if (isDbConnected()) {
            try {
                await MedicineScan.create(scanRecord);
            } catch (err) {
                console.warn('MedicineScan DB save fallback:', err.message);
            }
        } else {
            memoryMedicineScans.unshift(scanRecord);
            if (memoryMedicineScans.length > 60) memoryMedicineScans.length = 60;
            savePersistedTools();
        }

        return res.status(200).json({
            success: true,
            result: {
                ...scanRecord,
                verdictTitle,
                verdictSummary,
                plainLanguageGuide
            }
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getMedicines,
    getMedicineById,
    createMedicine,
    updateMedicine,
    deleteMedicine,
    getMedicineVerifierCatalog,
    verifyMedicinePackage
};
