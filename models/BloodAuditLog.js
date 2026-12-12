const mongoose = require('mongoose');

const bloodAuditLogSchema = new mongoose.Schema(
    {
        action: {
            type: String,
            required: true,
            trim: true
        },
        actor: {
            type: String,
            required: true,
            trim: true
        },
        detail: {
            type: String,
            required: true,
            trim: true
        },
        timestampMs: {
            type: Number,
            default: () => Date.now()
        }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model('BloodAuditLog', bloodAuditLogSchema);
