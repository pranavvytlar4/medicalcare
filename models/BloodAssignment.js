const mongoose = require('mongoose');

const bloodAssignmentSchema = new mongoose.Schema(
    {
        assignmentId: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },
        requestId: {
            type: String,
            required: true,
            trim: true
        },
        donorId: {
            type: String,
            required: true,
            trim: true
        },
        donorName: {
            type: String,
            required: true,
            trim: true
        },
        donorBloodGroup: {
            type: String,
            required: true,
            enum: ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-']
        },
        donorPhone: {
            type: String,
            default: ''
        },
        hospitalName: {
            type: String,
            required: true,
            trim: true
        },
        status: {
            type: String,
            enum: ['accepted', 'travelling', 'arrived', 'checked_in', 'donation_confirmed'],
            default: 'accepted'
        },
        consentGiven: {
            type: Boolean,
            default: true
        },
        etaMinutes: {
            type: Number,
            default: 12
        },
        distanceRemainingKm: {
            type: Number,
            default: 3.2
        },
        lat: {
            type: Number,
            default: 17.421
        },
        lng: {
            type: Number,
            default: 78.412
        },
        updatedAtMs: {
            type: Number,
            default: () => Date.now()
        }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model('BloodAssignment', bloodAssignmentSchema);
