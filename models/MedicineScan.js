const mongoose = require('mongoose');

const medicineScanSchema = new mongoose.Schema(
    {
        scanId: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },
        batchCode: {
            type: String,
            default: '',
            trim: true
        },
        medicineName: {
            type: String,
            required: true,
            trim: true
        },
        genericName: {
            type: String,
            default: '',
            trim: true
        },
        manufacturer: {
            type: String,
            default: '',
            trim: true
        },
        authenticityStatus: {
            type: String,
            enum: ['genuine', 'suspect', 'expired', 'unverified'],
            required: true
        },
        expiryStatus: {
            type: String,
            enum: ['valid', 'expiring_soon', 'expired', 'unknown'],
            default: 'valid'
        },
        expiryDate: {
            type: String,
            default: ''
        },
        scanSource: {
            type: String,
            default: 'manual'
        },
        scannedBy: {
            type: String,
            default: 'Guest Patient'
        },
        timestampMs: {
            type: Number,
            default: () => Date.now()
        }
    },
    { timestamps: true }
);

module.exports = mongoose.model('MedicineScan', medicineScanSchema);
