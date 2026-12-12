const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

const DOCTORS_FILE = path.join(__dirname, 'persistedDoctors.json');
const USERS_FILE = path.join(__dirname, 'persistedUsers.json');

const isDbConnected = () => mongoose.connection && mongoose.connection.readyState === 1;

// Active Doctors collection - initialized clean without any default/mock doctors
const memoryDoctors = [];

const savePersistedDoctors = () => {
    try {
        fs.writeFileSync(DOCTORS_FILE, JSON.stringify(memoryDoctors, null, 2), 'utf8');
    } catch (e) {
        console.warn('Could not write persistedDoctors.json:', e.message);
    }
};

const loadPersistedDoctors = () => {
    try {
        if (fs.existsSync(DOCTORS_FILE)) {
            const raw = fs.readFileSync(DOCTORS_FILE, 'utf8');
            const list = JSON.parse(raw);
            if (Array.isArray(list)) {
                // Ensure no old default/mock doctors (doc_001 to doc_006) linger
                const cleanList = list.filter(d => !d._id || !d._id.startsWith('doc_00'));
                memoryDoctors.length = 0;
                memoryDoctors.push(...cleanList);
            }
        }
    } catch (e) {
        console.warn('Could not read persistedDoctors.json:', e.message);
    }

    // Auto-sync any registered users that have role === 'Doctor' or doctorAccess === true
    try {
        if (fs.existsSync(USERS_FILE)) {
            const usersRaw = fs.readFileSync(USERS_FILE, 'utf8');
            const userList = JSON.parse(usersRaw);
            if (Array.isArray(userList)) {
                userList.forEach(u => {
                    if (u.role === 'Doctor' || (u.doctorAccess && u.role !== 'Admin')) {
                        const email = (u.email || '').toLowerCase().trim();
                        const exists = memoryDoctors.some(d => d.email && d.email.toLowerCase() === email);
                        if (!exists) {
                            const docName = (u.name || '').startsWith('Dr.') ? u.name : `Dr. ${u.name || 'Doctor'}`;
                            memoryDoctors.push({
                                _id: 'doc_' + (u.id || Date.now()),
                                name: docName,
                                email: email,
                                phone: u.phone || '',
                                experience: u.experience || '5+ Yrs Exp',
                                image: u.avatar || '/images/male-doctor.jpg',
                                specialization: u.specialization || 'General Physician',
                                department: u.department || 'Internal Medicine',
                                hospital: u.hospital || 'AIIMS New Delhi',
                                availability: 'Mon - Sat (09:00 AM - 05:00 PM)',
                                consultationFee: '₹500',
                                bio: u.bio || '',
                                createdAt: new Date()
                            });
                        }
                    }
                });
            }
        }
    } catch (err) {
        console.warn('Could not sync doctors from persistedUsers.json:', err.message);
    }
};

loadPersistedDoctors();

// Active transactional collections initialized completely clean (no default mock records)
const memoryAppointments = [];
const memoryDonors = [];
const memoryMedicines = [];
const memoryWellness = [];
const memoryRecords = [];

// ============================================================================
// BloodLink Emergency Blood Network Store (Memory + Optional JSON Persistence)
// ============================================================================
const BLOODLINK_FILE = path.join(__dirname, 'persistedBloodLink.json');

const HYDERABAD_HOSPITALS = [
    {
        id: 'hosp_apollo_jh',
        name: 'Apollo Hospitals, Jubilee Hills',
        area: 'Jubilee Hills, Hyderabad',
        lat: 17.4156,
        lng: 78.4092,
        distanceKm: 3.2,
        verified: true,
        phone: '+91 40 2360 7777'
    },
    {
        id: 'hosp_nims_pj',
        name: 'NIMS (Nizam’s Institute of Medical Sciences)',
        area: 'Punjagutta, Hyderabad',
        lat: 17.4226,
        lng: 78.4526,
        distanceKm: 4.8,
        verified: true,
        phone: '+91 40 2348 9000'
    },
    {
        id: 'hosp_yashoda_sec',
        name: 'Yashoda Hospitals, Secunderabad',
        area: 'SP Road, Secunderabad',
        lat: 17.4399,
        lng: 78.4983,
        distanceKm: 7.4,
        verified: true,
        phone: '+91 40 4567 4567'
    },
    {
        id: 'hosp_care_bh',
        name: 'CARE Hospitals, Banjara Hills',
        area: 'Road No. 1, Banjara Hills, Hyderabad',
        lat: 17.4111,
        lng: 78.4487,
        distanceKm: 2.5,
        verified: true,
        phone: '+91 40 6165 6565'
    },
    {
        id: 'hosp_osmania',
        name: 'Osmania General Hospital',
        area: 'Afzal Gunj, Hyderabad',
        lat: 17.3753,
        lng: 78.4744,
        distanceKm: 8.9,
        verified: true,
        phone: '+91 40 2460 0146'
    },
    {
        id: 'hosp_kims',
        name: 'KIMS Hospitals, Kondapur',
        area: 'HITEC City / Kondapur, Hyderabad',
        lat: 17.4665,
        lng: 78.3672,
        distanceKm: 6.1,
        verified: true,
        phone: '+91 40 6750 5050'
    }
];

const getInitialSeedRequests = () => ([
    {
        id: 'req_seed_1',
        requesterId: 'system_seed_req_1',
        requesterName: 'Dr. Ramesh Rao (Duty Coordinator)',
        requesterPhone: '+91 98480 32109',
        bloodGroup: 'O+',
        unitsRequired: 2,
        unitsFulfilled: 0,
        hospitalId: 'hosp_apollo_jh',
        hospitalName: 'Apollo Hospitals, Jubilee Hills',
        hospitalArea: 'Jubilee Hills, Hyderabad',
        distanceKm: 3.2,
        urgency: 'Critical Emergency (Within 2 Hrs)',
        status: 'active',
        verified: true,
        verifiedBy: 'Apollo Blood Centre Desk',
        matchingDonorsCount: 120,
        notificationsAttempted: 120,
        acceptedCount: 1,
        declinedCount: 8,
        patientName: 'Ananya Reddy',
        wardNumber: 'ICU Block C, 3rd Floor',
        roomNumber: 'Bed 14B',
        medicalReason: 'Post-partum hemorrhage emergency transfusion',
        createdAtMs: Date.now() - 1000 * 60 * 18,
        expiresAtMs: Date.now() + 1000 * 60 * 120
    },
    {
        id: 'req_seed_2',
        requesterId: 'system_seed_req_2',
        requesterName: 'Karthik Varma (Patient Attendant)',
        requesterPhone: '+91 90001 44821',
        bloodGroup: 'B-',
        unitsRequired: 1,
        unitsFulfilled: 0,
        hospitalId: 'hosp_nims_pj',
        hospitalName: 'NIMS (Nizam’s Institute of Medical Sciences)',
        hospitalArea: 'Punjagutta, Hyderabad',
        distanceKm: 4.8,
        urgency: 'Rare Group Urgent (Within 3 Hrs)',
        status: 'active',
        verified: true,
        verifiedBy: 'NSS CMR Volunteer Coordinator',
        matchingDonorsCount: 19,
        notificationsAttempted: 19,
        acceptedCount: 0,
        declinedCount: 2,
        patientName: 'Srinivasulu Goud',
        wardNumber: 'Cardiothoracic Wing',
        roomNumber: 'Ward 4, Bed 08',
        medicalReason: 'Scheduled bypass surgery rare negative unit standby',
        createdAtMs: Date.now() - 1000 * 60 * 42,
        expiresAtMs: Date.now() + 1000 * 60 * 180
    },
    {
        id: 'req_seed_3',
        requesterId: 'system_seed_req_3',
        requesterName: 'Syed Farhan',
        requesterPhone: '+91 91234 55678',
        bloodGroup: 'A+',
        unitsRequired: 3,
        unitsFulfilled: 0,
        hospitalId: 'hosp_care_bh',
        hospitalName: 'CARE Hospitals, Banjara Hills',
        hospitalArea: 'Road No. 1, Banjara Hills, Hyderabad',
        distanceKm: 2.5,
        urgency: 'High Priority (Within 4 Hrs)',
        status: 'pending_verification',
        verified: false,
        verifiedBy: '',
        matchingDonorsCount: 84,
        notificationsAttempted: 0,
        acceptedCount: 0,
        declinedCount: 0,
        patientName: 'Mohammed Zubair',
        wardNumber: 'Trauma Emergency Unit',
        roomNumber: 'ER Bay 03',
        medicalReason: 'Road traffic trauma blood loss stabilization',
        createdAtMs: Date.now() - 1000 * 60 * 7,
        expiresAtMs: Date.now() + 1000 * 60 * 240
    }
]);

const getInitialSeedNetworkDonors = () => ([
    {
        id: 'donor_seed_1',
        fullName: 'Vikramaditya Chary',
        bloodGroup: 'O+',
        city: 'Hyderabad',
        area: 'Madhapur',
        preferredRadiusKm: 15,
        available: true,
        verificationStatus: 'verified',
        lastDonationDaysAgo: 118,
        organization: 'NSS Tech Chapter Volunteer',
        phone: '+91 99887 76655'
    },
    {
        id: 'donor_seed_2',
        fullName: 'Sneha Nambiar',
        bloodGroup: 'B-',
        city: 'Hyderabad',
        area: 'Begumpet',
        preferredRadiusKm: 20,
        available: true,
        verificationStatus: 'verified',
        lastDonationDaysAgo: 142,
        organization: 'Red Cross Youth Wing',
        phone: '+91 98765 12340'
    },
    {
        id: 'donor_seed_3',
        fullName: 'Rohan Deshmukh',
        bloodGroup: 'A+',
        city: 'Hyderabad',
        area: 'Kukatpally',
        preferredRadiusKm: 10,
        available: true,
        verificationStatus: 'unverified',
        lastDonationDaysAgo: 95,
        organization: 'Public Donor Network',
        phone: '+91 91212 34345'
    },
    {
        id: 'donor_seed_4',
        fullName: 'Priyanka Sharma',
        bloodGroup: 'O-',
        city: 'Hyderabad',
        area: 'Gachibowli',
        preferredRadiusKm: 25,
        available: false,
        verificationStatus: 'verified',
        lastDonationDaysAgo: 32,
        organization: 'Universal Donor Club',
        phone: '+91 94400 11223'
    }
]);

const getInitialSeedAssignments = () => ([
    {
        id: 'assign_seed_1',
        requestId: 'req_seed_1',
        donorId: 'donor_seed_1',
        donorName: 'Vikramaditya Chary',
        donorBloodGroup: 'O+',
        donorPhone: '+91 99887 76655',
        hospitalName: 'Apollo Hospitals, Jubilee Hills',
        status: 'travelling',
        consentGiven: true,
        etaMinutes: 11,
        distanceRemainingKm: 1.9,
        lat: 17.4281,
        lng: 78.3985,
        updatedAtMs: Date.now() - 1000 * 60 * 4
    }
]);

const getInitialSeedAuditLogs = () => ([
    {
        id: 'audit_seed_1',
        action: 'SYSTEM_BOOT_DPDP_CHECK',
        actor: 'Medical Care BloodLink Engine',
        detail: 'Initialized encrypted patient sub-record locks & 90-day cooldown filters',
        timestampMs: Date.now() - 1000 * 60 * 30
    }
]);

const memoryBloodRequests = getInitialSeedRequests();
const memoryBloodNetworkDonors = getInitialSeedNetworkDonors();
const memoryBloodAssignments = getInitialSeedAssignments();
const memoryBloodAuditLogs = getInitialSeedAuditLogs();
const memoryBloodProfiles = new Map();

const savePersistedBloodLink = () => {
    try {
        const payload = {
            requests: memoryBloodRequests,
            networkDonors: memoryBloodNetworkDonors,
            assignments: memoryBloodAssignments,
            auditLogs: memoryBloodAuditLogs.slice(0, 100),
            profiles: Array.from(memoryBloodProfiles.entries())
        };
        fs.writeFileSync(BLOODLINK_FILE, JSON.stringify(payload, null, 2), 'utf8');
    } catch (e) {
        // Ignore read-only filesystem errors on serverless deployments
    }
};

const loadPersistedBloodLink = () => {
    try {
        if (fs.existsSync(BLOODLINK_FILE)) {
            const raw = fs.readFileSync(BLOODLINK_FILE, 'utf8');
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed.requests) && parsed.requests.length > 0) {
                memoryBloodRequests.length = 0;
                memoryBloodRequests.push(...parsed.requests);
            }
            if (Array.isArray(parsed.networkDonors) && parsed.networkDonors.length > 0) {
                memoryBloodNetworkDonors.length = 0;
                memoryBloodNetworkDonors.push(...parsed.networkDonors);
            }
            if (Array.isArray(parsed.assignments)) {
                memoryBloodAssignments.length = 0;
                memoryBloodAssignments.push(...parsed.assignments);
            }
            if (Array.isArray(parsed.auditLogs) && parsed.auditLogs.length > 0) {
                memoryBloodAuditLogs.length = 0;
                memoryBloodAuditLogs.push(...parsed.auditLogs);
            }
            if (Array.isArray(parsed.profiles)) {
                memoryBloodProfiles.clear();
                parsed.profiles.forEach(([k, v]) => memoryBloodProfiles.set(k, v));
            }
        }
    } catch (e) {
        console.warn('Could not read persistedBloodLink.json:', e.message);
    }
};

loadPersistedBloodLink();

// ============================================================================
// Medicine Verifier Catalog & Emergency Resources Store
// ============================================================================
const TOOLS_FILE = path.join(__dirname, 'persistedTools.json');

const MEDICINE_VERIFIER_CATALOG = [
    {
        id: 'med_dolo650',
        brandName: 'Dolo-650',
        genericName: 'Paracetamol (Acetaminophen) 650 mg',
        manufacturer: 'Micro Labs Ltd., Bengaluru',
        cdscoLicense: 'KTK/25/489/2018',
        gtinPrefix: '8901234',
        validBatches: ['DL6524A', 'DL6526B', 'DOLO2611', 'ML6509X'],
        sampleExpiry: '2027-09',
        category: 'Fever & Pain Relief',
        whatItDoes: 'Lowers high fever and eases body aches, headaches, toothaches, and post-vaccination soreness.',
        howToTake: 'Swallow 1 whole tablet with water after a light meal. Keep at least 4 to 6 hours between two doses.',
        maxDailyDose: 'Do not take more than 3 to 4 tablets (2,600–3,000 mg) in 24 hours unless prescribed.',
        foodTiming: 'Take after food or milk if you have a sensitive stomach.',
        avoidMixing: 'Avoid alcohol and do NOT combine with other cold/flu tablets that also contain Paracetamol.',
        whenToCallDoctor: 'See a doctor if fever stays above 101°F for more than 3 days, or if you notice yellow eyes or skin rash.',
        stripChecks: [
            'Blue & white blister foil with sharp micro-printed "Dolo-650" text',
            'Embossed batch number and MM/YYYY expiry cleanly aligned on foil edge',
            '3D color-shifting Micro Labs hologram on the outer box flap'
        ]
    },
    {
        id: 'med_augmentin625',
        brandName: 'Augmentin 625 Duo',
        genericName: 'Amoxycillin 500 mg + Clavulanic Acid 125 mg',
        manufacturer: 'GlaxoSmithKline (GSK) Pharmaceuticals Ltd.',
        cdscoLicense: 'MH/102944/2019',
        gtinPrefix: '8901571',
        validBatches: ['AUG2608', 'GSK625Z', 'AX2512M'],
        sampleExpiry: '2027-06',
        category: 'Prescription Antibiotic',
        whatItDoes: 'Treats bacterial infections of the throat, sinuses, lungs, ears, skin, and urinary tract.',
        howToTake: 'Take 1 tablet twice a day (every 12 hours) at the start of a meal. Finish the entire prescribed course even if you feel better.',
        maxDailyDose: 'Usually 2 tablets per day (every 12 hours), strictly as advised by your doctor.',
        foodTiming: 'Always take right at the beginning of a meal so it absorbs smoothly and prevents stomach upset.',
        avoidMixing: 'Never skip doses or stop halfway. Inform your doctor if you have ever had a Penicillin allergy.',
        whenToCallDoctor: 'Stop immediately and seek emergency care if you develop hives, lip/face swelling, breathing trouble, or severe watery diarrhea.',
        stripChecks: [
            'Schedule-H red prescription box with unique GS1 QR code on outer carton',
            'Moisture-tight aluminium desiccant blister strip (pills should not look damp or yellowed)',
            'Crisp GSK embossed seal with matching batch number on inner foil and outer box'
        ]
    },
    {
        id: 'med_pand',
        brandName: 'Pan-D Capsule',
        genericName: 'Pantoprazole 40 mg + Domperidone 30 mg SR',
        manufacturer: 'Alkem Laboratories Ltd., Mumbai',
        cdscoLicense: 'DD/214/AL-2020',
        gtinPrefix: '8904002',
        validBatches: ['PND2604', 'ALK4030', 'PD2511K'],
        sampleExpiry: '2027-11',
        category: 'Acidity & Reflux Relief',
        whatItDoes: 'Calms excess stomach acid, heartburn, acid reflux (GERD), bloating, and nausea.',
        howToTake: 'Swallow 1 whole capsule with plain water 30 to 45 minutes BEFORE breakfast. Do not crush or chew it.',
        maxDailyDose: '1 capsule once daily before breakfast (unless your doctor specifies twice daily).',
        foodTiming: 'Must be taken on an empty stomach, 30–45 minutes before eating.',
        avoidMixing: 'Avoid heavy spicy/fried meals right after taking; check with your doctor if taking heart rhythm medicines.',
        whenToCallDoctor: 'Consult a doctor if you have trouble swallowing, black stools, or persistent chest/stomach pain.',
        stripChecks: [
            'Alu-Alu silver blister strip with clear "Pan-D" branding and Alkem logo',
            'Two-tone capsule intact without powder leakage',
            'Dot-matrix batch and MRP print matches Alkem standard formatting'
        ]
    },
    {
        id: 'med_azithral500',
        brandName: 'Azithral 500',
        genericName: 'Azithromycin 500 mg',
        manufacturer: 'Alembic Pharmaceuticals Ltd., Vadodara',
        cdscoLicense: 'G/25/1843',
        gtinPrefix: '8901148',
        validBatches: ['AZ50026', 'ALM2509', 'AZT2603'],
        sampleExpiry: '2028-02',
        category: 'Macrolide Antibiotic',
        whatItDoes: 'Clears bacterial chest, throat, tonsil, ear, and skin infections.',
        howToTake: 'Take 1 tablet once daily at the same time each day for the 3-day or 5-day course your doctor prescribed.',
        maxDailyDose: '1 tablet (500 mg) once per day.',
        foodTiming: 'Can be taken with or without food; taking after food reduces stomach cramps.',
        avoidMixing: 'Wait at least 2 hours before or after taking aluminium/magnesium antacid syrups.',
        whenToCallDoctor: 'Contact a doctor if symptoms worsen after 48 hours or if you notice dizziness or irregular heartbeat.',
        stripChecks: [
            'Alembic tamper-evident hologram and 5-tablet or 3-tablet sealed blister',
            'Clear laser-etched Batch No., Mfg Date, and Expiry Date',
            'Verify QR scan redirects or matches Alembic Pharmaceuticals batch format'
        ]
    },
    {
        id: 'med_glycomet500',
        brandName: 'Glycomet 500 SR',
        genericName: 'Metformin Hydrochloride 500 mg Sustained Release',
        manufacturer: 'USV Private Limited, Mumbai',
        cdscoLicense: 'MH/DRUGS/KD-421',
        gtinPrefix: '8902441',
        validBatches: ['GLY2601', 'USV500SR', 'MTF2510'],
        sampleExpiry: '2027-08',
        category: 'Blood Sugar Control (Type 2 Diabetes)',
        whatItDoes: 'Helps keep blood sugar steady throughout the day by improving how your body uses insulin.',
        howToTake: 'Swallow 1 tablet whole with your evening meal or as advised by your doctor. Do not break or crush SR tablets.',
        maxDailyDose: 'Follow your doctor’s exact daily tablet count based on your HbA1c & blood sugar chart.',
        foodTiming: 'Always take with or immediately after a meal to prevent mild nausea or loose stools.',
        avoidMixing: 'Limit alcohol and tell doctors before any contrast dye CT scan or surgery.',
        whenToCallDoctor: 'Get urgent medical help if you feel extreme weakness, rapid breathing, severe vomiting, or unusually cold/dizzy.',
        stripChecks: [
            'USV silver-red blister pack with clean "Glycomet 500 SR" diagonal watermark',
            'Batch code, Mfg Date, and Exp Date sharply printed without smudging',
            'Uniform white oval sustained-release tablets without chipping'
        ]
    },
    {
        id: 'med_crocin_exp',
        brandName: 'Crocin Advance 500',
        genericName: 'Paracetamol 500 mg Optizorb',
        manufacturer: 'Haleon / GSK Consumer Healthcare',
        cdscoLicense: 'HP/25/1120',
        gtinPrefix: '8901571',
        validBatches: ['CRC2605', 'EXP-2023', 'CR2301A'],
        sampleExpiry: '2023-08',
        category: 'Fever & Mild Pain Relief',
        whatItDoes: 'Provides fast relief from mild fever, cold discomfort, headache, and muscle aches.',
        howToTake: 'Take 1 to 2 tablets with water every 6 hours only when fever or pain is present.',
        maxDailyDose: 'Maximum 8 tablets (4,000 mg) in 24 hours; lower for low body weight.',
        foodTiming: 'Can be taken before or after meals.',
        avoidMixing: 'Do not take alongside Dolo-650 or multi-symptom cold syrups containing Paracetamol.',
        whenToCallDoctor: 'Seek care if fever persists beyond 3 days or worsens.',
        stripChecks: [
            'Check expiry date carefully — expired tablets lose potency and must be safely discarded',
            'Verify blue Haleon/Crocin foil seal has no pinholes or discoloration'
        ]
    }
];

const memoryMedicineScans = [
    {
        id: 'scan_seed_1',
        batchCode: 'DL6526B',
        medicineName: 'Dolo-650',
        genericName: 'Paracetamol (Acetaminophen) 650 mg',
        manufacturer: 'Micro Labs Ltd., Bengaluru',
        authenticityStatus: 'genuine',
        expiryStatus: 'valid',
        expiryDate: '2027-09',
        scanSource: 'GS1 QR / Strip Preset',
        scannedBy: 'Medical Care Verifier',
        timestampMs: Date.now() - 1000 * 60 * 24
    }
];

const getInitialEmergencyResources = () => ([
    {
        id: 'res_seed_1',
        name: 'GHMC Flood Relief Shelter — Yousufguda Indoor Stadium',
        category: 'shelter',
        status: 'open',
        area: 'Yousufguda, Hyderabad',
        address: 'Kotla Vijayabhaskara Reddy Indoor Stadium, Yousufguda, Hyderabad',
        lat: 17.4348,
        lng: 78.4316,
        capacityInfo: '140 / 300 Beds Available',
        supplies: ['Dry Cots & Blankets', 'Solar Charging Bank', 'Hot Meals', 'Wheelchair Ramp'],
        phone: '040-21111111',
        reportedBy: 'GHMC Disaster Response Team',
        confirmations: 28,
        notes: 'Ground floor accessible for seniors and infants; dry storage lockers active.',
        lastVerifiedMs: Date.now() - 1000 * 60 * 12
    },
    {
        id: 'res_seed_2',
        name: 'HMWSSB Emergency Clean Water Tanker & RO Hub',
        category: 'water',
        status: 'open',
        area: 'Ameerpet Metro Station East Gate',
        address: 'Satyam Theatre Road, Near Ameerpet Metro Exit B, Hyderabad',
        lat: 17.4375,
        lng: 78.4483,
        capacityInfo: '5,000L Tanker + Chlorine Drops',
        supplies: ['Potable Drinking Water', 'ORS Packets', 'Jerrycan Refill', 'Water Purification Tabs'],
        phone: '155313',
        reportedBy: 'HMWSSB Mobile Unit #09',
        confirmations: 41,
        notes: 'Bring clean containers; free 20L limit per family during flood alert.',
        lastVerifiedMs: Date.now() - 1000 * 60 * 8
    },
    {
        id: 'res_seed_3',
        name: '24/7 Flood Triage & First-Aid Medical Camp',
        category: 'medical',
        status: 'open',
        area: 'Punjagutta / Khairatabad Flyover Zone',
        address: 'NIMS Outpost Relief Tent, Punjagutta Main Rd, Hyderabad',
        lat: 17.4221,
        lng: 78.4534,
        capacityInfo: '3 Doctors + 2 Ambulances Ready',
        supplies: ['Oxygen Cylinders', 'Tetanus & Wound Care', 'Insulin Cold Chain', '108 Dispatch'],
        phone: '108',
        reportedBy: 'Medical Care Volunteer Squad',
        confirmations: 35,
        notes: 'Emergency nebulizer, wound dressing, and free fever/waterborne medicine starter packs.',
        lastVerifiedMs: Date.now() - 1000 * 60 * 5
    },
    {
        id: 'res_seed_4',
        name: 'Community Backup Generator & Oxygen Charging Point',
        category: 'power',
        status: 'limited',
        area: 'Madhapur / Jubilee Hills Checkpost',
        address: 'Community Hall Annex, Road No. 36, Jubilee Hills, Hyderabad',
        lat: 17.4312,
        lng: 78.4071,
        capacityInfo: '18 Charging Ports (Priority: Medical Devices)',
        supplies: ['CPAP/Oxygen Concentrator Power', 'Phone Charging', 'Emergency Wi-Fi', 'Drinking Water'],
        phone: '112',
        reportedBy: 'Local Ward Volunteers',
        confirmations: 16,
        notes: 'Priority sockets reserved for home oxygen machines, nebulizers, and insulin coolers.',
        lastVerifiedMs: Date.now() - 1000 * 60 * 21
    },
    {
        id: 'res_seed_5',
        name: 'Secunderabad Railway Community Relief Shelter & Kitchen',
        category: 'shelter',
        status: 'open',
        area: 'Secunderabad',
        address: 'Clock Tower Municipal Community Hall, Secunderabad',
        lat: 17.4418,
        lng: 78.4991,
        capacityInfo: '95 Beds Open · Family Partition Available',
        supplies: ['Drinking Water', 'Cooked Meals', 'First Aid Kit', 'Baby Milk Formula'],
        phone: '1070',
        reportedBy: 'Red Cross Hyderabad',
        confirmations: 19,
        notes: 'Separated quiet area for pregnant women, infants, and elderly residents.',
        lastVerifiedMs: Date.now() - 1000 * 60 * 16
    }
]);

const memoryEmergencyResources = getInitialEmergencyResources();

const savePersistedTools = () => {
    try {
        fs.writeFileSync(
            TOOLS_FILE,
            JSON.stringify(
                {
                    medicineScans: memoryMedicineScans.slice(0, 60),
                    emergencyResources: memoryEmergencyResources
                },
                null,
                2
            ),
            'utf8'
        );
    } catch (e) {
        // Ignore read-only filesystem errors on serverless deployments
    }
};

const loadPersistedTools = () => {
    try {
        if (fs.existsSync(TOOLS_FILE)) {
            const raw = fs.readFileSync(TOOLS_FILE, 'utf8');
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed.medicineScans) && parsed.medicineScans.length > 0) {
                memoryMedicineScans.length = 0;
                memoryMedicineScans.push(...parsed.medicineScans);
            }
            if (Array.isArray(parsed.emergencyResources) && parsed.emergencyResources.length > 0) {
                memoryEmergencyResources.length = 0;
                memoryEmergencyResources.push(...parsed.emergencyResources);
            }
        }
    } catch (e) {
        console.warn('Could not read persistedTools.json:', e.message);
    }
};

loadPersistedTools();

module.exports = {
    isDbConnected,
    memoryDoctors,
    memoryAppointments,
    memoryDonors,
    memoryMedicines,
    memoryWellness,
    memoryRecords,
    savePersistedDoctors,
    loadPersistedDoctors,
    HYDERABAD_HOSPITALS,
    memoryBloodRequests,
    memoryBloodNetworkDonors,
    memoryBloodAssignments,
    memoryBloodAuditLogs,
    memoryBloodProfiles,
    savePersistedBloodLink,
    MEDICINE_VERIFIER_CATALOG,
    memoryMedicineScans,
    memoryEmergencyResources,
    savePersistedTools
};

