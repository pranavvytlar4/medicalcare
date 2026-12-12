const EmergencyResource = require('../models/EmergencyResource');
const {
    isDbConnected,
    memoryEmergencyResources,
    savePersistedTools
} = require('../data/memoryStore');

const ensureEmergencyResourcesSeeded = async () => {
    if (!isDbConnected()) return;
    try {
        const count = await EmergencyResource.countDocuments();
        if (count === 0 && memoryEmergencyResources.length > 0) {
            await EmergencyResource.insertMany(
                memoryEmergencyResources.map((r) => ({ ...r, resourceId: r.id }))
            );
        }
    } catch (err) {
        console.warn('EmergencyResource seed warning:', err.message);
    }
};

const haversineKm = (lat1, lng1, lat2, lng2) => {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return Number((2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
};

/**
 * @desc    Get crowdsourced local emergency resources (shelters, water, medical, power)
 * @route   GET /api/emergency/resources
 * @access  Public (Optional Auth)
 */
const getEmergencyResources = async (req, res, next) => {
    try {
        const { category, status, search, lat, lng } = req.query;

        let list = [];
        if (isDbConnected()) {
            await ensureEmergencyResourcesSeeded();
            const docs = await EmergencyResource.find().sort({ lastVerifiedMs: -1 });
            list = docs.map((d) => ({ ...d.toObject(), id: d.resourceId }));
        } else {
            list = [...memoryEmergencyResources].sort(
                (a, b) => (b.lastVerifiedMs || 0) - (a.lastVerifiedMs || 0)
            );
        }

        if (category && category !== 'all') {
            list = list.filter((r) => r.category === category);
        }
        if (status && status !== 'all') {
            list = list.filter((r) => r.status === status);
        }
        if (search && search.trim()) {
            const q = search.trim().toLowerCase();
            list = list.filter(
                (r) =>
                    (r.name || '').toLowerCase().includes(q) ||
                    (r.area || '').toLowerCase().includes(q) ||
                    (r.address || '').toLowerCase().includes(q) ||
                    (r.notes || '').toLowerCase().includes(q) ||
                    (Array.isArray(r.supplies) && r.supplies.some((s) => s.toLowerCase().includes(q)))
            );
        }

        const refLat = Number(lat);
        const refLng = Number(lng);
        if (!Number.isNaN(refLat) && !Number.isNaN(refLng) && refLat !== 0 && refLng !== 0) {
            list = list
                .map((r) => ({ ...r, distanceKm: haversineKm(refLat, refLng, r.lat, r.lng) }))
                .sort((a, b) => a.distanceKm - b.distanceKm);
        }

        return res.status(200).json({
            success: true,
            count: list.length,
            data: list
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Crowdsource a new emergency shelter, water point, medical camp, or power hub
 * @route   POST /api/emergency/resources
 * @access  Public (Optional Auth)
 */
const createEmergencyResource = async (req, res, next) => {
    try {
        const {
            name,
            category,
            status = 'open',
            area,
            address,
            lat,
            lng,
            capacityInfo,
            supplies,
            phone,
            notes
        } = req.body;

        if (!name?.trim() || !category || !area?.trim()) {
            return res.status(400).json({
                success: false,
                message: 'Please provide resource name, category, and area/landmark.'
            });
        }

        const validCategories = ['shelter', 'water', 'medical', 'power'];
        if (!validCategories.includes(category)) {
            return res.status(400).json({ success: false, message: 'Invalid resource category.' });
        }

        const parsedSupplies = Array.isArray(supplies)
            ? supplies
            : String(supplies || '')
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);

        // Default around central Hyderabad if coordinates were omitted
        const parsedLat = Number(lat);
        const parsedLng = Number(lng);
        const finalLat = !Number.isNaN(parsedLat) && parsedLat !== 0 ? parsedLat : 17.424 + (Math.random() - 0.5) * 0.04;
        const finalLng = !Number.isNaN(parsedLng) && parsedLng !== 0 ? parsedLng : 78.448 + (Math.random() - 0.5) * 0.04;

        const id = `res_${Date.now()}`;
        const payload = {
            id,
            resourceId: id,
            name: name.trim(),
            category,
            status: ['open', 'limited', 'closed'].includes(status) ? status : 'open',
            area: area.trim(),
            address: (address || area).trim(),
            lat: Number(finalLat.toFixed(5)),
            lng: Number(finalLng.toFixed(5)),
            capacityInfo: (capacityInfo || 'Available Now').trim(),
            supplies: parsedSupplies.length > 0 ? parsedSupplies : ['Basic Emergency Relief'],
            phone: (phone || '112').trim(),
            reportedBy: req.user?.name || 'Community Responder',
            confirmations: 1,
            notes: (notes || '').trim(),
            lastVerifiedMs: Date.now()
        };

        if (isDbConnected()) {
            await EmergencyResource.create(payload);
        } else {
            memoryEmergencyResources.unshift(payload);
            savePersistedTools();
        }

        return res.status(201).json({
            success: true,
            message: 'Emergency resource mapped and shared with the community!',
            data: payload
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Community verify / update status of an emergency resource
 * @route   POST /api/emergency/resources/:id/verify
 * @access  Public (Optional Auth)
 */
const verifyEmergencyResource = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { action = 'confirm_open' } = req.body;

        const statusMap = {
            confirm_open: 'open',
            report_limited: 'limited',
            mark_closed: 'closed'
        };
        const nextStatus = statusMap[action] || 'open';

        let updated = null;

        if (isDbConnected()) {
            const doc = await EmergencyResource.findOne({ resourceId: id });
            if (!doc) {
                return res.status(404).json({ success: false, message: 'Resource not found.' });
            }
            doc.status = nextStatus;
            doc.confirmations = (doc.confirmations || 0) + 1;
            doc.lastVerifiedMs = Date.now();
            await doc.save();
            updated = { ...doc.toObject(), id: doc.resourceId };
        } else {
            const target = memoryEmergencyResources.find((r) => r.id === id);
            if (!target) {
                return res.status(404).json({ success: false, message: 'Resource not found.' });
            }
            target.status = nextStatus;
            target.confirmations = (target.confirmations || 0) + 1;
            target.lastVerifiedMs = Date.now();
            updated = target;
            savePersistedTools();
        }

        return res.status(200).json({
            success: true,
            message: `Community status updated to ${nextStatus.toUpperCase()} (${updated.confirmations} confirmations).`,
            data: updated
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getEmergencyResources,
    createEmergencyResource,
    verifyEmergencyResource
};
