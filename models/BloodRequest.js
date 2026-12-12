const mongoose = require('mongoose');

const bloodRequestSchema = new mongoose.Schema(
    {
        requestId: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },
        requesterId: {
            type: String,
            required: true,
            trim: true
        },
        requesterName: {
            type: String,
            required: true,
            trim: true
        },
        requesterPhone: {
            type: String,
            required: true,
            trim: true
        },
        bloodGroup: {
            type: String,
            required: true,
            enum: ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-']
        },
        unitsRequired: {
            type: Number,
            required: true,
            min: 1,
            max: 20
        },
        unitsFulfilled: {
            type: Number,
            default: 0,
            min: 0
        },
        hospitalId: {
            type: String,
            required: true,
            trim: true
        },
        hospitalName: {
            type: String,
            required: true,
            trim: true
        },
        hospitalArea: {
            type: String,
            required: true,
            trim: true
        },
        distanceKm: {
            type: Number,
            default: 3.2
        },
        urgency: {
            type: String,
            required: true,
            trim: true
        },
        status: {
            type: String,
            enum: ['active', 'pending_verification', 'fulfilled'],
            default: 'pending_verification'
        },
        verified: {
            type: Boolean,
            default: false
        },
        verifiedBy: {
            type: String,
            default: ''
        },
        matchingDonorsCount: {
            type: Number,
            default: 12
        },
        notificationsAttempted: {
            type: Number,
            default: 0
        },
        acceptedCount: {
            type: Number,
            default: 0
        },
        declinedCount: {
            type: Number,
            default: 0
        },
        // DPDP Restricted Patient Sub-Record
        patientName: {
            type: String,
            required: true,
            trim: true
        },
        wardNumber: {
            type: String,
            required: true,
            trim: true
        },
        roomNumber: {
            type: String,
            default: 'ICU-02',
            trim: true
        },
        medicalReason: {
            type: String,
            default: 'Emergency Surgical Blood Requirement',
            trim: true
        },
        createdAtMs: {
            type: Number,
            default: () => Date.now()
        },
        expiresAtMs: {
            type: Number,
            default: () => Date.now() + 1000 * 60 * 180
        }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model('BloodRequest', bloodRequestSchema);
