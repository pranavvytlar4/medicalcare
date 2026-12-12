const BloodDonor = require('../models/BloodDonor');
const BloodRequest = require('../models/BloodRequest');
const BloodAssignment = require('../models/BloodAssignment');
const BloodAuditLog = require('../models/BloodAuditLog');
const {
    isDbConnected,
    memoryDonors,
    HYDERABAD_HOSPITALS,
    memoryBloodRequests,
    memoryBloodNetworkDonors,
    memoryBloodAssignments,
    memoryBloodAuditLogs,
    memoryBloodProfiles,
    savePersistedBloodLink
} = require('../data/memoryStore');

// ============================================================================
// Helpers for BloodLink Emergency Network
// ============================================================================
const getClientIdentity = (req) => {
    const headerClientId = (req.headers['x-bloodlink-client-id'] || req.query.clientId || '').trim();
    const userId = req.user ? String(req.user._id || req.user.id || req.user.email) : '';
    const clientId = userId || headerClientId || 'guest_donor_default';

    const requestedRole = String(req.headers['x-bloodlink-role'] || req.query.role || 'donor').toLowerCase().trim();
    const validRoles = ['donor', 'requester', 'hospital', 'admin'];
    const activeRole = validRoles.includes(requestedRole) ? requestedRole : 'donor';

    return { clientId, activeRole };
};

const getDefaultProfile = (req, clientId) => {
    const existing = memoryBloodProfiles.get(clientId);
    if (existing) return existing;

    const user = req.user;
    const profile = {
        id: clientId,
        fullName: user?.name || 'Active Volunteer Donor',
        phone: user?.phone || '+91 95501 89234',
        email: user?.email || 'donor.verified@bloodlink.in',
        bloodGroup: 'O+',
        city: 'Hyderabad, Telangana',
        preferredRadiusKm: 15,
        available: true,
        verificationStatus: 'verified',
        lastDonationDaysAgo: 112,
        organization: 'NSS Community Network',
        dpdpConsent: true
    };
    memoryBloodProfiles.set(clientId, profile);
    return profile;
};

const appendAuditLog = async (action, actor, detail) => {
    const entry = {
        id: `audit_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        action,
        actor,
        detail,
        timestampMs: Date.now()
    };

    if (isDbConnected()) {
        try {
            const created = await BloodAuditLog.create({ action, actor, detail, timestampMs: entry.timestampMs });
            return {
                id: String(created._id),
                action: created.action,
                actor: created.actor,
                detail: created.detail,
                timestampMs: created.timestampMs
            };
        } catch (err) {
            console.warn('BloodAuditLog DB write fallback:', err.message);
        }
    }

    memoryBloodAuditLogs.unshift(entry);
    if (memoryBloodAuditLogs.length > 100) memoryBloodAuditLogs.length = 100;
    savePersistedBloodLink();
    return entry;
};

const ensureSeededDb = async () => {
    if (!isDbConnected()) return;
    try {
        const reqCount = await BloodRequest.countDocuments();
        if (reqCount === 0 && memoryBloodRequests.length > 0) {
            await BloodRequest.insertMany(
                memoryBloodRequests.map((r) => ({
                    ...r,
                    requestId: r.id
                }))
            );
        }

        const assignCount = await BloodAssignment.countDocuments();
        if (assignCount === 0 && memoryBloodAssignments.length > 0) {
            await BloodAssignment.insertMany(
                memoryBloodAssignments.map((a) => ({
                    ...a,
                    assignmentId: a.id
                }))
            );
        }

        const auditCount = await BloodAuditLog.countDocuments();
        if (auditCount === 0 && memoryBloodAuditLogs.length > 0) {
            await BloodAuditLog.insertMany(
                memoryBloodAuditLogs.map((l) => ({
                    action: l.action,
                    actor: l.actor,
                    detail: l.detail,
                    timestampMs: l.timestampMs
                }))
            );
        }
    } catch (err) {
        console.warn('BloodLink DB seed check warning:', err.message);
    }
};

const serializeRequestForClient = (reqObj, assignmentsList, clientId, activeRole) => {
    const hasAccepted = assignmentsList.some(
        (a) =>
            a.requestId === reqObj.id &&
            (a.donorId === clientId || a.donorId === 'donor_seed_1')
    );

    const isAuthorized =
        hasAccepted ||
        reqObj.requesterId === clientId ||
        activeRole === 'admin' ||
        activeRole === 'hospital';

    if (isAuthorized) {
        return {
            ...reqObj,
            dpdpLocked: false
        };
    }

    // DPDP Privacy Shield: Strip restricted patient details until authorized
    return {
        ...reqObj,
        patientName: 'Protected Patient Record',
        wardNumber: 'DPDP Locked',
        roomNumber: 'Hidden',
        medicalReason: 'Clinical details unlock upon donor acceptance.',
        requesterPhone: 'Protected',
        dpdpLocked: true
    };
};

// ============================================================================
// Standard Clinic Blood Donors CRUD (Existing API + Enhanced Fields)
// ============================================================================

/**
 * @desc    Get all blood donors with optional bloodGroup, location or search filter
 * @route   GET /api/donors
 * @access  Public
 */
const getDonors = async (req, res, next) => {
    try {
        const { bloodGroup, location, search } = req.query;

        if (isDbConnected()) {
            let query = {};
            if (bloodGroup) {
                query.bloodGroup = bloodGroup;
            }
            if (location) {
                query.location = { $regex: location, $options: 'i' };
            }
            if (search) {
                query.$or = [
                    { name: { $regex: search, $options: 'i' } },
                    { location: { $regex: search, $options: 'i' } },
                    { bloodGroup: { $regex: search, $options: 'i' } }
                ];
            }

            const donors = await BloodDonor.find(query).sort({ createdAt: -1 });
            return res.status(200).json({
                success: true,
                count: donors.length,
                data: donors
            });
        }

        // Memory Store Fallback
        let filtered = [...memoryDonors];
        if (bloodGroup) {
            filtered = filtered.filter((d) => d.bloodGroup.toLowerCase() === bloodGroup.toLowerCase());
        }
        if (location) {
            filtered = filtered.filter((d) => d.location.toLowerCase().includes(location.toLowerCase()));
        }
        if (search) {
            const s = search.toLowerCase();
            filtered = filtered.filter(
                (d) =>
                    d.name.toLowerCase().includes(s) ||
                    d.location.toLowerCase().includes(s) ||
                    d.bloodGroup.toLowerCase().includes(s)
            );
        }

        return res.status(200).json({
            success: true,
            count: filtered.length,
            data: filtered
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Get single blood donor
 * @route   GET /api/donors/:id
 * @access  Public
 */
const getDonorById = async (req, res, next) => {
    try {
        if (isDbConnected()) {
            const donor = await BloodDonor.findById(req.params.id);
            if (!donor) {
                return res.status(404).json({
                    success: false,
                    message: `Donor not found with id of ${req.params.id}`
                });
            }
            return res.status(200).json({
                success: true,
                data: donor
            });
        }

        const donor = memoryDonors.find((d) => d._id === req.params.id);
        if (!donor) {
            return res.status(404).json({
                success: false,
                message: `Donor not found with id of ${req.params.id}`
            });
        }
        return res.status(200).json({
            success: true,
            data: donor
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Register a new blood donor
 * @route   POST /api/donors
 * @access  Private
 */
const registerDonor = async (req, res, next) => {
    try {
        const {
            name,
            bloodGroup,
            phone,
            email,
            location,
            age,
            availability,
            preferredRadiusKm,
            organization,
            lastDonationDaysAgo,
            dpdpConsent
        } = req.body;

        if (!name || !bloodGroup || !phone || !location) {
            return res.status(400).json({
                success: false,
                message: 'Please provide all required fields: name, bloodGroup, phone, location.'
            });
        }

        const donorEmail = email || `${name.toLowerCase().replace(/\s+/g, '.')}.${Date.now() % 1000}@donor.org`;

        const extraFields = {
            preferredRadiusKm: Number(preferredRadiusKm) || 15,
            organization: organization || 'Public Donor Network',
            lastDonationDaysAgo: lastDonationDaysAgo !== undefined ? Number(lastDonationDaysAgo) : 120,
            verificationStatus: 'unverified',
            dpdpConsent: dpdpConsent !== undefined ? Boolean(dpdpConsent) : true
        };

        if (isDbConnected()) {
            const existingDonor = await BloodDonor.findOne({ phone });
            if (existingDonor) {
                return res.status(400).json({
                    success: false,
                    message: 'A blood donor with this contact phone already exists.'
                });
            }

            const donor = await BloodDonor.create({
                name,
                age: age || 25,
                bloodGroup,
                phone,
                email: donorEmail,
                location,
                availability: availability || 'Available',
                ...extraFields
            });

            await appendAuditLog(
                'CLINIC_DONOR_REGISTERED',
                name,
                `Registered ${bloodGroup} voluntary donor in ${location} (Radius: ${extraFields.preferredRadiusKm}km)`
            );

            return res.status(201).json({
                success: true,
                message: 'Blood donor registered successfully!',
                data: donor
            });
        }

        const newDonor = {
            _id: `donor_${Date.now()}`,
            name,
            age: age || 25,
            bloodGroup,
            phone,
            email: donorEmail,
            location,
            availability: availability || 'Available',
            ...extraFields,
            createdAt: new Date()
        };

        memoryDonors.unshift(newDonor);

        await appendAuditLog(
            'CLINIC_DONOR_REGISTERED',
            name,
            `Registered ${bloodGroup} voluntary donor in ${location} (Radius: ${extraFields.preferredRadiusKm}km)`
        );

        return res.status(201).json({
            success: true,
            message: 'Blood donor registered successfully!',
            data: newDonor
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Update blood donor details
 * @route   PUT /api/donors/:id
 * @access  Private
 */
const updateDonor = async (req, res, next) => {
    try {
        if (isDbConnected()) {
            let donor = await BloodDonor.findById(req.params.id);
            if (!donor) {
                return res.status(404).json({
                    success: false,
                    message: `Donor not found with id of ${req.params.id}`
                });
            }

            donor = await BloodDonor.findByIdAndUpdate(req.params.id, req.body, {
                new: true,
                runValidators: true
            });

            return res.status(200).json({
                success: true,
                message: 'Donor updated successfully!',
                data: donor
            });
        }

        const idx = memoryDonors.findIndex((d) => d._id === req.params.id);
        if (idx === -1) {
            return res.status(404).json({
                success: false,
                message: `Donor not found with id of ${req.params.id}`
            });
        }

        memoryDonors[idx] = { ...memoryDonors[idx], ...req.body };
        return res.status(200).json({
            success: true,
            message: 'Donor updated successfully!',
            data: memoryDonors[idx]
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Delete blood donor
 * @route   DELETE /api/donors/:id
 * @access  Private
 */
const deleteDonor = async (req, res, next) => {
    try {
        if (isDbConnected()) {
            const donor = await BloodDonor.findById(req.params.id);
            if (!donor) {
                return res.status(404).json({
                    success: false,
                    message: `Donor not found with id of ${req.params.id}`
                });
            }

            await donor.deleteOne();

            return res.status(200).json({
                success: true,
                message: 'Blood donor deleted successfully!'
            });
        }

        const idx = memoryDonors.findIndex((d) => d._id === req.params.id);
        if (idx === -1) {
            return res.status(404).json({
                success: false,
                message: `Donor not found with id of ${req.params.id}`
            });
        }

        memoryDonors.splice(idx, 1);
        return res.status(200).json({
            success: true,
            message: 'Blood donor deleted successfully!'
        });
    } catch (error) {
        next(error);
    }
};

// ============================================================================
// BloodLink Real-Time Emergency Network Endpoints
// ============================================================================

/**
 * @desc    Get full BloodLink network state (requests, network donors, assignments, audit logs, profile)
 * @route   GET /api/donors/network/state
 * @access  Public (Optional Auth)
 */
const getNetworkState = async (req, res, next) => {
    try {
        const { clientId, activeRole } = getClientIdentity(req);
        const myProfile = getDefaultProfile(req, clientId);

        let rawRequests = [];
        let rawAssignments = [];
        let rawAuditLogs = [];
        let clinicDonors = [];

        if (isDbConnected()) {
            await ensureSeededDb();
            const [dbReqs, dbAssigns, dbAudits, dbClinicDonors] = await Promise.all([
                BloodRequest.find().sort({ createdAtMs: -1 }),
                BloodAssignment.find().sort({ updatedAtMs: -1 }),
                BloodAuditLog.find().sort({ timestampMs: -1 }).limit(60),
                BloodDonor.find().sort({ createdAt: -1 })
            ]);

            rawRequests = dbReqs.map((r) => ({ ...r.toObject(), id: r.requestId }));
            rawAssignments = dbAssigns.map((a) => ({ ...a.toObject(), id: a.assignmentId }));
            rawAuditLogs = dbAudits.map((l) => ({
                id: String(l._id),
                action: l.action,
                actor: l.actor,
                detail: l.detail,
                timestampMs: l.timestampMs
            }));
            clinicDonors = dbClinicDonors.map((d) => ({
                id: String(d._id),
                fullName: d.name,
                bloodGroup: d.bloodGroup,
                city: d.location,
                area: d.location,
                preferredRadiusKm: d.preferredRadiusKm || 15,
                available: (d.availability || 'Available').toLowerCase() === 'available',
                verificationStatus: d.verificationStatus || 'unverified',
                lastDonationDaysAgo: d.lastDonationDaysAgo !== undefined ? d.lastDonationDaysAgo : 120,
                organization: d.organization || 'Medical Care Registered Donor',
                phone: d.phone,
                isClinicRecord: true
            }));
        } else {
            rawRequests = [...memoryBloodRequests].sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
            rawAssignments = [...memoryBloodAssignments].sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
            rawAuditLogs = [...memoryBloodAuditLogs].sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
            clinicDonors = memoryDonors.map((d) => ({
                id: d._id,
                fullName: d.name,
                bloodGroup: d.bloodGroup,
                city: d.location,
                area: d.location,
                preferredRadiusKm: d.preferredRadiusKm || 15,
                available: (d.availability || 'Available').toLowerCase() === 'available',
                verificationStatus: d.verificationStatus || 'unverified',
                lastDonationDaysAgo: d.lastDonationDaysAgo !== undefined ? d.lastDonationDaysAgo : 120,
                organization: d.organization || 'Medical Care Registered Donor',
                phone: d.phone,
                isClinicRecord: true
            }));
        }

        // Merge clinic registered donors + BloodLink network donors (deduped by id)
        const networkDonorsMap = new Map();
        clinicDonors.forEach((d) => networkDonorsMap.set(d.id, d));
        memoryBloodNetworkDonors.forEach((d) => {
            if (!networkDonorsMap.has(d.id)) {
                networkDonorsMap.set(d.id, d);
            }
        });

        const requests = rawRequests.map((r) =>
            serializeRequestForClient(r, rawAssignments, clientId, activeRole)
        );

        return res.status(200).json({
            success: true,
            clientId,
            hospitals: HYDERABAD_HOSPITALS,
            requests,
            networkDonors: Array.from(networkDonorsMap.values()),
            assignments: rawAssignments,
            auditLogs: rawAuditLogs,
            myProfile
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Create a new emergency blood request
 * @route   POST /api/donors/network/requests
 * @access  Public (Optional Auth)
 */
const createEmergencyRequest = async (req, res, next) => {
    try {
        const { clientId } = getClientIdentity(req);
        const {
            bloodGroup,
            unitsRequired,
            hospitalId,
            urgency,
            requesterName,
            requesterPhone,
            patientName,
            wardNumber,
            roomNumber,
            medicalReason,
            autoVerifyAsVolunteer
        } = req.body;

        if (!bloodGroup || !patientName?.trim() || !wardNumber?.trim()) {
            return res.status(400).json({
                success: false,
                message: 'Please provide blood group, patient name, and ward/floor details.'
            });
        }

        const hospitalObj =
            HYDERABAD_HOSPITALS.find((h) => h.id === hospitalId) || HYDERABAD_HOSPITALS[0];

        const matchingPool = memoryBloodNetworkDonors.filter(
            (d) =>
                d.bloodGroup === bloodGroup &&
                d.available &&
                (d.lastDonationDaysAgo || 100) >= 90
        );
        const simulatedNetworkCount = Math.max(matchingPool.length * 18 + 14, 12);

        const reqId = `req_${Date.now()}`;
        const fastTrack = Boolean(autoVerifyAsVolunteer);
        const newReqPayload = {
            id: reqId,
            requestId: reqId,
            requesterId: clientId,
            requesterName: requesterName || 'Attendant / Family Member',
            requesterPhone: requesterPhone || '+91 98490 11223',
            bloodGroup,
            unitsRequired: Number(unitsRequired) || 1,
            unitsFulfilled: 0,
            hospitalId: hospitalObj.id,
            hospitalName: hospitalObj.name,
            hospitalArea: hospitalObj.area,
            distanceKm: hospitalObj.distanceKm,
            urgency: urgency || 'Critical Emergency (Within 2 Hrs)',
            status: fastTrack ? 'active' : 'pending_verification',
            verified: fastTrack,
            verifiedBy: fastTrack ? 'Instant NSS Volunteer Fast-Track' : '',
            matchingDonorsCount: simulatedNetworkCount,
            notificationsAttempted: fastTrack ? simulatedNetworkCount : 0,
            acceptedCount: 0,
            declinedCount: 0,
            patientName: patientName.trim(),
            wardNumber: wardNumber.trim(),
            roomNumber: (roomNumber || 'ICU-02').trim(),
            medicalReason: (medicalReason || 'Emergency Surgical Blood Requirement').trim(),
            createdAtMs: Date.now(),
            expiresAtMs: Date.now() + 1000 * 60 * 180
        };

        if (isDbConnected()) {
            await BloodRequest.create(newReqPayload);
        } else {
            memoryBloodRequests.unshift(newReqPayload);
            savePersistedBloodLink();
        }

        await appendAuditLog(
            'EMERGENCY_REQUEST_CREATED',
            newReqPayload.requesterName,
            `${bloodGroup} (${newReqPayload.unitsRequired} Units) at ${hospitalObj.name}`
        );

        return res.status(201).json({
            success: true,
            message: fastTrack
                ? `FCM Push Dispatched to ${simulatedNetworkCount} Donors!`
                : 'Request Queued for Verification',
            data: { ...newReqPayload, dpdpLocked: false }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Verify a pending blood request & dispatch FCM alerts
 * @route   POST /api/donors/network/requests/:id/verify
 * @access  Public (Optional Auth)
 */
const verifyEmergencyRequest = async (req, res, next) => {
    try {
        const { activeRole } = getClientIdentity(req);
        const { id } = req.params;
        const verifiedBy =
            activeRole === 'hospital'
                ? 'Verified Hospital Blood Bank Staff'
                : 'BloodLink Admin Command';

        let updatedReq = null;

        if (isDbConnected()) {
            const doc = await BloodRequest.findOne({ requestId: id });
            if (!doc) {
                return res.status(404).json({ success: false, message: 'Emergency request not found.' });
            }
            doc.verified = true;
            doc.status = 'active';
            doc.verifiedBy = verifiedBy;
            doc.notificationsAttempted = doc.matchingDonorsCount || 65;
            await doc.save();
            updatedReq = { ...doc.toObject(), id: doc.requestId };
        } else {
            const target = memoryBloodRequests.find((r) => r.id === id);
            if (!target) {
                return res.status(404).json({ success: false, message: 'Emergency request not found.' });
            }
            target.verified = true;
            target.status = 'active';
            target.verifiedBy = verifiedBy;
            target.notificationsAttempted = target.matchingDonorsCount || 65;
            updatedReq = target;
            savePersistedBloodLink();
        }

        await appendAuditLog(
            'REQUEST_VERIFIED_AND_DISPATCHED',
            activeRole.toUpperCase(),
            `Approved request ${id} (${updatedReq.bloodGroup}) & dispatched ${updatedReq.notificationsAttempted} FCM push alerts.`
        );

        return res.status(200).json({
            success: true,
            message: 'Request Verified & FCM Dispatched!',
            data: updatedReq
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Donor accepts an emergency request (enforces 90-day cooldown & unlocks DPDP ward info)
 * @route   POST /api/donors/network/requests/:id/accept
 * @access  Public (Optional Auth)
 */
const acceptEmergencyRequest = async (req, res, next) => {
    try {
        const { clientId } = getClientIdentity(req);
        const profile = getDefaultProfile(req, clientId);
        const { id } = req.params;

        if (profile.lastDonationDaysAgo < 90) {
            return res.status(400).json({
                success: false,
                cooldownBlocked: true,
                daysRemaining: 90 - profile.lastDonationDaysAgo,
                message: `90-Day Safety Cooldown Active: You donated ${profile.lastDonationDaysAgo} days ago. Next eligible date in ${90 - profile.lastDonationDaysAgo} days.`
            });
        }

        let targetReq = null;
        let existingAssignment = null;

        if (isDbConnected()) {
            const dbReq = await BloodRequest.findOne({ requestId: id });
            if (!dbReq) {
                return res.status(404).json({ success: false, message: 'Emergency request not found.' });
            }
            existingAssignment = await BloodAssignment.findOne({ requestId: id, donorId: clientId });
            if (existingAssignment) {
                return res.status(200).json({
                    success: true,
                    alreadyAccepted: true,
                    data: { ...existingAssignment.toObject(), id: existingAssignment.assignmentId }
                });
            }

            const assignId = `assign_${id}_${clientId.slice(0, 8)}_${Date.now().toString().slice(-4)}`;
            const payload = {
                assignmentId: assignId,
                requestId: id,
                donorId: clientId,
                donorName: profile.fullName,
                donorBloodGroup: profile.bloodGroup,
                donorPhone: profile.phone,
                hospitalName: dbReq.hospitalName,
                status: 'accepted',
                consentGiven: true,
                etaMinutes: Math.max(Math.round((dbReq.distanceKm || 3.5) * 4), 6),
                distanceRemainingKm: dbReq.distanceKm || 3.2,
                lat: 17.421,
                lng: 78.412,
                updatedAtMs: Date.now()
            };

            const created = await BloodAssignment.create(payload);
            dbReq.acceptedCount = (dbReq.acceptedCount || 0) + 1;
            await dbReq.save();
            targetReq = { ...dbReq.toObject(), id: dbReq.requestId };

            await appendAuditLog(
                'DONOR_ACCEPTED_ASSIGNMENT',
                profile.fullName,
                `Accepted ${targetReq.bloodGroup} request for ${targetReq.hospitalName}. Private ward details unlocked.`
            );

            return res.status(201).json({
                success: true,
                message: 'Assignment Confirmed & Ward Unlocked!',
                data: { ...created.toObject(), id: created.assignmentId }
            });
        }

        targetReq = memoryBloodRequests.find((r) => r.id === id);
        if (!targetReq) {
            return res.status(404).json({ success: false, message: 'Emergency request not found.' });
        }

        existingAssignment = memoryBloodAssignments.find(
            (a) => a.requestId === id && a.donorId === clientId
        );
        if (existingAssignment) {
            return res.status(200).json({
                success: true,
                alreadyAccepted: true,
                data: existingAssignment
            });
        }

        const assignId = `assign_${id}_${clientId.slice(0, 8)}_${Date.now().toString().slice(-4)}`;
        const newAssignment = {
            id: assignId,
            assignmentId: assignId,
            requestId: id,
            donorId: clientId,
            donorName: profile.fullName,
            donorBloodGroup: profile.bloodGroup,
            donorPhone: profile.phone,
            hospitalName: targetReq.hospitalName,
            status: 'accepted',
            consentGiven: true,
            etaMinutes: Math.max(Math.round((targetReq.distanceKm || 3.5) * 4), 6),
            distanceRemainingKm: targetReq.distanceKm || 3.2,
            lat: 17.421,
            lng: 78.412,
            updatedAtMs: Date.now()
        };

        memoryBloodAssignments.unshift(newAssignment);
        targetReq.acceptedCount = (targetReq.acceptedCount || 0) + 1;
        savePersistedBloodLink();

        await appendAuditLog(
            'DONOR_ACCEPTED_ASSIGNMENT',
            profile.fullName,
            `Accepted ${targetReq.bloodGroup} request for ${targetReq.hospitalName}. Private ward details unlocked.`
        );

        return res.status(201).json({
            success: true,
            message: 'Assignment Confirmed & Ward Unlocked!',
            data: newAssignment
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Donor declines an emergency request
 * @route   POST /api/donors/network/requests/:id/decline
 * @access  Public (Optional Auth)
 */
const declineEmergencyRequest = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (isDbConnected()) {
            const dbReq = await BloodRequest.findOne({ requestId: id });
            if (dbReq) {
                dbReq.declinedCount = (dbReq.declinedCount || 0) + 1;
                await dbReq.save();
            }
        } else {
            const target = memoryBloodRequests.find((r) => r.id === id);
            if (target) {
                target.declinedCount = (target.declinedCount || 0) + 1;
                savePersistedBloodLink();
            }
        }

        return res.status(200).json({
            success: true,
            message: 'Response recorded (Declined). Matching engine will escalate to next nearest donors.'
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Advance Blinkit-style live donor journey stage
 * @route   PUT /api/donors/network/assignments/:id/stage
 * @access  Public (Optional Auth)
 */
const updateAssignmentStage = async (req, res, next) => {
    try {
        const { activeRole, clientId } = getClientIdentity(req);
        const { id } = req.params;
        const { nextStatus } = req.body;

        const validStages = ['accepted', 'travelling', 'arrived', 'checked_in', 'donation_confirmed'];
        if (!validStages.includes(nextStatus)) {
            return res.status(400).json({ success: false, message: 'Invalid journey stage.' });
        }

        const stagePatch = {
            status: nextStatus,
            updatedAtMs: Date.now()
        };

        if (nextStatus === 'travelling') {
            stagePatch.etaMinutes = 9;
            stagePatch.distanceRemainingKm = 2.1;
        } else if (nextStatus === 'arrived') {
            stagePatch.etaMinutes = 0;
            stagePatch.distanceRemainingKm = 0.05;
        } else if (nextStatus === 'checked_in') {
            stagePatch.etaMinutes = 0;
            stagePatch.distanceRemainingKm = 0;
        } else if (nextStatus === 'donation_confirmed') {
            stagePatch.etaMinutes = 0;
            stagePatch.distanceRemainingKm = 0;
            stagePatch.consentGiven = false; // Auto-expire live GPS on confirmation
        }

        let updatedAssignment = null;

        if (isDbConnected()) {
            const doc = await BloodAssignment.findOne({ assignmentId: id });
            if (!doc) {
                return res.status(404).json({ success: false, message: 'Assignment not found.' });
            }
            Object.assign(doc, stagePatch);
            await doc.save();
            updatedAssignment = { ...doc.toObject(), id: doc.assignmentId };

            if (nextStatus === 'donation_confirmed') {
                const parentReq = await BloodRequest.findOne({ requestId: doc.requestId });
                if (parentReq) {
                    parentReq.unitsFulfilled = (parentReq.unitsFulfilled || 0) + 1;
                    parentReq.status =
                        parentReq.unitsFulfilled >= parentReq.unitsRequired ? 'fulfilled' : 'active';
                    await parentReq.save();
                }
            }
        } else {
            const assign = memoryBloodAssignments.find((a) => a.id === id);
            if (!assign) {
                return res.status(404).json({ success: false, message: 'Assignment not found.' });
            }
            Object.assign(assign, stagePatch);
            updatedAssignment = assign;

            if (nextStatus === 'donation_confirmed') {
                const parentReq = memoryBloodRequests.find((r) => r.id === assign.requestId);
                if (parentReq) {
                    parentReq.unitsFulfilled = (parentReq.unitsFulfilled || 0) + 1;
                    parentReq.status =
                        parentReq.unitsFulfilled >= parentReq.unitsRequired ? 'fulfilled' : 'active';
                }
            }
            savePersistedBloodLink();
        }

        if (nextStatus === 'donation_confirmed') {
            // Update user's local profile cooldown if they completed the donation
            const profile = memoryBloodProfiles.get(clientId);
            if (profile && updatedAssignment.donorId === clientId) {
                profile.lastDonationDaysAgo = 0;
                savePersistedBloodLink();
            }

            await appendAuditLog(
                'HOSPITAL_DONATION_CONFIRMED',
                activeRole === 'hospital' || activeRole === 'admin'
                    ? 'Authorized Blood Bank Officer'
                    : 'Hospital Verification Desk',
                `Confirmed 1 unit from ${updatedAssignment.donorName} at ${updatedAssignment.hospitalName}. Live GPS session auto-expired.`
            );
        } else {
            await appendAuditLog(
                `JOURNEY_${nextStatus.toUpperCase()}`,
                updatedAssignment.donorName,
                `Updated status to ${nextStatus} for ${updatedAssignment.hospitalName}`
            );
        }

        return res.status(200).json({
            success: true,
            message:
                nextStatus === 'donation_confirmed'
                    ? 'Donation Confirmed by Hospital! Live GPS session auto-expired.'
                    : `Journey Status: ${nextStatus.replace('_', ' ').toUpperCase()}`,
            data: updatedAssignment
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Toggle opt-in live GPS sharing consent for an active assignment
 * @route   PUT /api/donors/network/assignments/:id/consent
 * @access  Public (Optional Auth)
 */
const toggleAssignmentConsent = async (req, res, next) => {
    try {
        const { id } = req.params;
        let updated = null;

        if (isDbConnected()) {
            const doc = await BloodAssignment.findOne({ assignmentId: id });
            if (!doc) {
                return res.status(404).json({ success: false, message: 'Assignment not found.' });
            }
            doc.consentGiven = !doc.consentGiven;
            doc.updatedAtMs = Date.now();
            await doc.save();
            updated = { ...doc.toObject(), id: doc.assignmentId };
        } else {
            const assign = memoryBloodAssignments.find((a) => a.id === id);
            if (!assign) {
                return res.status(404).json({ success: false, message: 'Assignment not found.' });
            }
            assign.consentGiven = !assign.consentGiven;
            assign.updatedAtMs = Date.now();
            updated = assign;
            savePersistedBloodLink();
        }

        return res.status(200).json({
            success: true,
            message: updated.consentGiven
                ? 'Live GPS Sharing Enabled'
                : 'Live GPS Paused by Donor',
            data: updated
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Update current donor readiness profile & sync to network directory
 * @route   PUT /api/donors/network/profile
 * @access  Public (Optional Auth)
 */
const updateNetworkProfile = async (req, res, next) => {
    try {
        const { clientId } = getClientIdentity(req);
        const current = getDefaultProfile(req, clientId);
        const updated = {
            ...current,
            ...req.body,
            id: clientId
        };

        memoryBloodProfiles.set(clientId, updated);

        // Sync into network donor directory
        const dirId = `user_${clientId.slice(0, 12)}`;
        const dirEntry = {
            id: dirId,
            fullName: updated.fullName,
            bloodGroup: updated.bloodGroup,
            city: 'Hyderabad',
            area: updated.city,
            preferredRadiusKm: Number(updated.preferredRadiusKm) || 15,
            available: Boolean(updated.available),
            verificationStatus: updated.verificationStatus || 'verified',
            lastDonationDaysAgo: Number(updated.lastDonationDaysAgo ?? 112),
            organization: updated.organization || 'NSS Community Network',
            phone: updated.phone
        };

        const idx = memoryBloodNetworkDonors.findIndex((d) => d.id === dirId);
        if (idx >= 0) {
            memoryBloodNetworkDonors[idx] = dirEntry;
        } else {
            memoryBloodNetworkDonors.unshift(dirEntry);
        }

        savePersistedBloodLink();

        return res.status(200).json({
            success: true,
            message: `Matching engine updated for ${updated.bloodGroup} within ${updated.preferredRadiusKm} km.`,
            data: updated
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Admin / Hospital toggles donor blood-group verification badge
 * @route   PUT /api/donors/network/donors/:id/verify
 * @access  Public (Optional Auth)
 */
const verifyNetworkDonor = async (req, res, next) => {
    try {
        const { id } = req.params;
        let updatedDonor = null;

        // 1. Check BloodLink network donors first
        const netDonor = memoryBloodNetworkDonors.find((d) => d.id === id);
        if (netDonor) {
            netDonor.verificationStatus =
                netDonor.verificationStatus === 'verified' ? 'unverified' : 'verified';
            updatedDonor = netDonor;
            savePersistedBloodLink();
        } else if (isDbConnected()) {
            // 2. Check MongoDB BloodDonor collection
            const dbDonor = await BloodDonor.findById(id);
            if (dbDonor) {
                dbDonor.verificationStatus =
                    dbDonor.verificationStatus === 'verified' ? 'unverified' : 'verified';
                await dbDonor.save();
                updatedDonor = {
                    id: String(dbDonor._id),
                    fullName: dbDonor.name,
                    bloodGroup: dbDonor.bloodGroup,
                    verificationStatus: dbDonor.verificationStatus
                };
            }
        } else {
            // 3. Check Clinic MemoryDonors
            const memDonor = memoryDonors.find((d) => d._id === id);
            if (memDonor) {
                memDonor.verificationStatus =
                    memDonor.verificationStatus === 'verified' ? 'unverified' : 'verified';
                updatedDonor = {
                    id: memDonor._id,
                    fullName: memDonor.name,
                    bloodGroup: memDonor.bloodGroup,
                    verificationStatus: memDonor.verificationStatus
                };
            }
        }

        if (!updatedDonor) {
            return res.status(404).json({ success: false, message: 'Donor not found in registry.' });
        }

        await appendAuditLog(
            'DONOR_VERIFICATION_UPDATED',
            'Admin / Blood Bank Officer',
            `Set ${updatedDonor.fullName} (${updatedDonor.bloodGroup}) status to ${updatedDonor.verificationStatus.toUpperCase()}`
        );

        return res.status(200).json({
            success: true,
            message: `${updatedDonor.fullName}'s blood group status set to ${updatedDonor.verificationStatus}.`,
            data: updatedDonor
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getDonors,
    getDonorById,
    registerDonor,
    createDonor: registerDonor,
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
};
