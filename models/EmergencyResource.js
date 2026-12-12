const mongoose = require('mongoose');

const emergencyResourceSchema = new mongoose.Schema(
    {
        resourceId: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },
        name: {
            type: String,
            required: true,
            trim: true
        },
        category: {
            type: String,
            enum: ['shelter', 'water', 'medical', 'power'],
            required: true
        },
        status: {
            type: String,
            enum: ['open', 'limited', 'closed'],
            default: 'open'
        },
        area: {
            type: String,
            required: true,
            trim: true
        },
        address: {
            type: String,
            required: true,
            trim: true
        },
        lat: {
            type: Number,
            required: true
        },
        lng: {
            type: Number,
            required: true
        },
        capacityInfo: {
            type: String,
            default: 'Available'
        },
        supplies: {
            type: [String],
            default: []
        },
        phone: {
            type: String,
            default: '112'
        },
        reportedBy: {
            type: String,
            default: 'Community Responder'
        },
        confirmations: {
            type: Number,
            default: 1
        },
        notes: {
            type: String,
            default: ''
        },
        lastVerifiedMs: {
            type: Number,
            default: () => Date.now()
        }
    },
    { timestamps: true }
);

module.exports = mongoose.model('EmergencyResource', emergencyResourceSchema);
