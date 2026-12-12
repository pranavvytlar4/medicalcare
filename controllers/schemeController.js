// ============================================================================
// Government Health, Welfare & Scholarship Scheme Eligibility Engine
// ============================================================================

const SCHEMES_CATALOG = [
    {
        id: 'pm_jay',
        name: 'Ayushman Bharat — PM-JAY Health Assurance',
        department: 'Ministry of Health & Family Welfare (NHA)',
        type: 'Health Insurance',
        benefit: 'Up to ₹5,00,000 per family per year for cashless secondary & tertiary hospitalization across 29,000+ empanelled hospitals.',
        states: ['All India'],
        maxIncomeLakh: 3.0,
        bplBoost: true,
        roles: ['adult', 'senior', 'pregnant', 'disability', 'farmer', 'student'],
        needs: ['hospitalization', 'medicines', 'maternity', 'senior_care'],
        portalUrl: 'https://pmjay.gov.in/',
        documentIds: ['aadhaar', 'ration_bpl', 'income_cert', 'family_id']
    },
    {
        id: 'aarogyasri_ts',
        name: 'Rajiv Aarogyasri Health Insurance Scheme (Telangana)',
        department: 'Aarogyasri Health Care Trust, Govt. of Telangana',
        type: 'State Health Coverage',
        benefit: 'Up to ₹10,00,000 cashless surgical & specialist inpatient treatment coverage at network hospitals in Telangana.',
        states: ['Telangana'],
        maxIncomeLakh: 3.0,
        bplBoost: true,
        roles: ['adult', 'senior', 'pregnant', 'disability', 'farmer', 'student'],
        needs: ['hospitalization', 'medicines', 'maternity'],
        portalUrl: 'https://aarogyasri.telangana.gov.in/',
        documentIds: ['aadhaar', 'ration_bpl', 'income_cert', 'residence_cert']
    },
    {
        id: 'pm_bjp_janaushadhi',
        name: 'Pradhan Mantri Bhartiya Janaushadhi Pariyojana (PMBJP)',
        department: 'Department of Pharmaceuticals, Govt. of India',
        type: 'Affordable Medicines',
        benefit: '50% to 80% savings on over 1,900 WHO-GMP certified generic medicines & 300 surgical items at Jan Aushadhi Kendras.',
        states: ['All India'],
        maxIncomeLakh: 99,
        bplBoost: false,
        roles: ['adult', 'senior', 'pregnant', 'disability', 'farmer', 'student'],
        needs: ['medicines', 'senior_care', 'hospitalization'],
        portalUrl: 'https://janaushadhi.gov.in/',
        documentIds: ['aadhaar', 'doctor_prescription']
    },
    {
        id: 'pmmvy_maternity',
        name: 'Pradhan Mantri Matru Vandana Yojana (PMMVY)',
        department: 'Ministry of Women & Child Development',
        type: 'Maternity & Nutrition Support',
        benefit: '₹5,000 direct cash benefit (₹6,000 for second girl child) for nutrition, antenatal checkups & safe institutional delivery.',
        states: ['All India'],
        maxIncomeLakh: 8.0,
        bplBoost: false,
        roles: ['pregnant'],
        needs: ['maternity', 'hospitalization'],
        portalUrl: 'https://pmmvy.wcd.gov.in/',
        documentIds: ['aadhaar', 'mcp_card', 'bank_npci', 'income_cert']
    },
    {
        id: 'jsy_maternity',
        name: 'Janani Suraksha Yojana (JSY) + Free Delivery Care',
        department: 'National Health Mission (NHM)',
        type: 'Safe Motherhood Grant',
        benefit: '₹1,400 (Rural) / ₹1,000 (Urban) cash incentive plus free transport & institutional delivery at public health centres.',
        states: ['All India'],
        maxIncomeLakh: 3.0,
        bplBoost: true,
        roles: ['pregnant'],
        needs: ['maternity', 'hospitalization'],
        portalUrl: 'https://nhm.gov.in/',
        documentIds: ['aadhaar', 'mcp_card', 'ration_bpl', 'bank_npci']
    },
    {
        id: 'nsp_scholarship',
        name: 'National Scholarship Portal (NSP) — Central Sector & Post-Matric',
        department: 'Ministry of Education / Social Justice',
        type: 'Education Scholarship',
        benefit: '₹12,000 to ₹20,000/year tuition & maintenance allowance transferred via DBT for Class 11–PG students.',
        states: ['All India'],
        maxIncomeLakh: 4.5,
        bplBoost: false,
        roles: ['student'],
        needs: ['scholarship'],
        portalUrl: 'https://scholarships.gov.in/',
        documentIds: ['aadhaar', 'income_cert', 'caste_cert', 'bonafide_marksheet', 'bank_npci']
    },
    {
        id: 'ts_epass',
        name: 'Telangana ePASS Post-Matric Scholarship & Fee Reimbursement',
        department: 'Govt. of Telangana Welfare Departments',
        type: 'State Scholarship',
        benefit: 'Full tuition fee reimbursement (RTF) + monthly mess/hostel charges (MTF) for BC, SC, ST, EBC & Minority college students.',
        states: ['Telangana'],
        maxIncomeLakh: 3.0,
        bplBoost: false,
        roles: ['student'],
        needs: ['scholarship'],
        portalUrl: 'https://telanganaepass.cgg.gov.in/',
        documentIds: ['aadhaar', 'income_cert', 'caste_cert', 'bonafide_marksheet', 'bank_npci', 'residence_cert']
    },
    {
        id: 'aicte_pragati_saksham',
        name: 'AICTE Saksham / Pragati Technical Scholarship',
        department: 'AICTE, Ministry of Education',
        type: 'Technical Education Grant',
        benefit: '₹50,000 per annum towards college fees, books, and laptop/equipment for eligible degree & diploma students.',
        states: ['All India'],
        maxIncomeLakh: 8.0,
        bplBoost: false,
        roles: ['student', 'disability'],
        needs: ['scholarship', 'disability_aid'],
        portalUrl: 'https://www.aicte-india.org/schemes/students-development-schemes',
        documentIds: ['aadhaar', 'income_cert', 'bonafide_marksheet', 'bank_npci', 'udid_cert']
    },
    {
        id: 'vayoshri_senior',
        name: 'Rashtriya Vayoshri Yojana (Senior Citizen Assistive Aids)',
        department: 'Ministry of Social Justice & Empowerment',
        type: 'Senior Care & Devices',
        benefit: 'Free walking sticks, hearing aids, spectacles, wheelchairs, and dentures for senior citizens (60+) via ALIMCO camps.',
        states: ['All India'],
        maxIncomeLakh: 2.5,
        bplBoost: true,
        minAge: 60,
        roles: ['senior'],
        needs: ['senior_care', 'disability_aid', 'hospitalization'],
        portalUrl: 'https://socialjustice.gov.in/',
        documentIds: ['aadhaar', 'age_proof', 'income_cert', 'ration_bpl']
    },
    {
        id: 'ignoaps_pension',
        name: 'Indira Gandhi National Old Age Pension (IGNOAPS)',
        department: 'Ministry of Rural Development (NSAP)',
        type: 'Senior Monthly Pension',
        benefit: 'Monthly pension support (₹200–₹2,016+ depending on State top-up such as Aasara / Cheyutha) for seniors aged 60+.',
        states: ['All India'],
        maxIncomeLakh: 2.0,
        bplBoost: true,
        minAge: 60,
        roles: ['senior'],
        needs: ['senior_care'],
        portalUrl: 'https://nsap.nic.in/',
        documentIds: ['aadhaar', 'age_proof', 'ration_bpl', 'bank_npci']
    },
    {
        id: 'adip_disability',
        name: 'ADIP Scheme — Assistance for Disabled Persons',
        department: 'DEPwD, Govt. of India',
        type: 'Disability & Mobility Aid',
        benefit: 'Free motorized tricycles, prosthetic limbs, Braille kits, and hearing aids up to ₹15,000+ subsidy.',
        states: ['All India'],
        maxIncomeLakh: 3.0,
        bplBoost: false,
        roles: ['disability', 'student', 'senior', 'adult'],
        needs: ['disability_aid', 'senior_care'],
        portalUrl: 'https://disabilityaffairs.gov.in/',
        documentIds: ['aadhaar', 'udid_cert', 'income_cert', 'bank_npci']
    },
    {
        id: 'pm_kisan',
        name: 'PM-KISAN & Farmer Health Welfare Support',
        department: 'Ministry of Agriculture & Farmers Welfare',
        type: 'Farmer Income & Care Support',
        benefit: '₹6,000/year direct income support in 3 installments to help cover farming & family medical expenses.',
        states: ['All India'],
        maxIncomeLakh: 6.0,
        bplBoost: false,
        roles: ['farmer'],
        needs: ['medicines', 'hospitalization', 'senior_care'],
        portalUrl: 'https://pmkisan.gov.in/',
        documentIds: ['aadhaar', 'land_record', 'bank_npci']
    }
];

const DOCUMENT_TEMPLATES = {
    aadhaar: {
        id: 'aadhaar',
        title: 'Aadhaar Card (Mobile Number Linked)',
        whereToGet: 'UIDAI / Aadhaar Seva Kendra or DigiLocker App',
        prefillHint: (p) => `Primary identity proof for ${p.roleLabel} (${p.state})`
    },
    income_cert: {
        id: 'income_cert',
        title: 'Valid Family Income Certificate (Current FY)',
        whereToGet: (p) => (p.state === 'Telangana' ? 'Telangana MeeSeva Portal / Tahsildar Office' : 'State e-District / Tehsildar Portal'),
        prefillHint: (p) => `Must show annual family income under ${p.incomeLabel}`
    },
    ration_bpl: {
        id: 'ration_bpl',
        title: 'Ration Card / White Food Security / BPL Card',
        whereToGet: 'Civil Supplies Department / State PDS Portal',
        prefillHint: (p) => (p.hasBplCard === 'yes' ? 'Marked Ready — BPL/Antyodaya priority verification' : 'Check NFSA / State ration portal if eligible')
    },
    caste_cert: {
        id: 'caste_cert',
        title: 'Community / Caste / EWS Certificate',
        whereToGet: (p) => (p.state === 'Telangana' ? 'MeeSeva Centre (Integrated Certificate)' : 'State Revenue / e-District Portal'),
        prefillHint: (p) => `Required for ${p.category.toUpperCase()} category quota / fee reimbursement`
    },
    bonafide_marksheet: {
        id: 'bonafide_marksheet',
        title: 'Bonafide Certificate, Latest Marksheet & Fee Receipt',
        whereToGet: 'School / College Principal or Registrar Office',
        prefillHint: () => 'Obtain stamped institution bonafide + previous year passing memo'
    },
    bank_npci: {
        id: 'bank_npci',
        title: 'Bank Account Passbook (Aadhaar-Seeded / NPCI DBT Enabled)',
        whereToGet: 'Applicant’s Bank Branch (verify Aadhaar DBT seeding)',
        prefillHint: () => 'Direct Benefit Transfer (DBT) fails if NPCI Aadhaar mapping is inactive'
    },
    residence_cert: {
        id: 'residence_cert',
        title: 'Residence / Domicile Proof (Last 7 Years / Utility Bill)',
        whereToGet: 'MeeSeva / Municipal Ward Office',
        prefillHint: (p) => `Confirms local domicile status in ${p.state} (${p.areaType})`
    },
    mcp_card: {
        id: 'mcp_card',
        title: 'Mother & Child Protection (MCP) Card + ANC Checkup Slip',
        whereToGet: 'Nearest Anganwadi Centre / Govt. Maternity Hospital',
        prefillHint: () => 'Contains pregnancy registration ID & tetanus/ANC visit dates'
    },
    doctor_prescription: {
        id: 'doctor_prescription',
        title: 'Doctor’s Prescription (Generic / Salt Name Recommended)',
        whereToGet: 'Hospital / Registered Medical Practitioner',
        prefillHint: () => 'Show at any Jan Aushadhi Kendra for 50–80% cheaper generic medicines'
    },
    age_proof: {
        id: 'age_proof',
        title: 'Senior Age Proof (Aadhaar / Voter ID / Birth Record)',
        whereToGet: 'DigiLocker or Aadhaar Card',
        prefillHint: (p) => `Verifies applicant age (${p.age || 60}+ years)`
    },
    udid_cert: {
        id: 'udid_cert',
        title: 'UDID Card / Medical Disability Certificate (≥ 40%)',
        whereToGet: 'Swavlamban Portal (swavlambancard.gov.in) / District Medical Board',
        prefillHint: () => 'Required for ADIP assistive devices & Saksham scholarship'
    },
    land_record: {
        id: 'land_record',
        title: 'Land Passbook / Pattadar Khatauni Record',
        whereToGet: (p) => (p.state === 'Telangana' ? 'Dharani / Bhu Bharati Revenue Portal' : 'State Bhulekh / Village Revenue Office'),
        prefillHint: () => 'Verifies cultivable farmer household status'
    },
    family_id: {
        id: 'family_id',
        title: 'Passport Size Photo + Family Member Details',
        whereToGet: 'Self / Family Record',
        prefillHint: () => 'Needed for e-KYC card printing at Ayushman Mitra desk'
    }
};

const INCOME_MAP = {
    below_1_5: { max: 1.5, label: 'Below ₹1.5 Lakh / yr' },
    '1_5_to_3': { max: 3.0, label: '₹1.5 – ₹3.0 Lakh / yr' },
    '3_to_6': { max: 6.0, label: '₹3.0 – ₹6.0 Lakh / yr' },
    '6_to_8': { max: 8.0, label: '₹6.0 – ₹8.0 Lakh / yr' },
    above_8: { max: 12.0, label: 'Above ₹8.0 Lakh / yr' }
};

const ROLE_LABELS = {
    student: 'Student / Youth',
    adult: 'Working Adult',
    senior: 'Senior Citizen (60+)',
    pregnant: 'Pregnant / New Mother',
    disability: 'Person with Disability',
    farmer: 'Farmer / Rural Worker'
};

/**
 * @desc    List full catalog of supported welfare & health schemes
 * @route   GET /api/schemes
 * @access  Public
 */
const getAllSchemes = async (req, res) => {
    return res.status(200).json({
        success: true,
        count: SCHEMES_CATALOG.length,
        data: SCHEMES_CATALOG
    });
};

/**
 * @desc    Evaluate eligibility and generate pre-filled document checklist
 * @route   POST /api/schemes/match
 * @access  Public
 */
const matchSchemes = async (req, res) => {
    const {
        role = 'student',
        age = 21,
        state = 'Telangana',
        areaType = 'Urban',
        incomeBracket = '1_5_to_3',
        category = 'obc',
        hasBplCard = 'yes',
        needs = ['hospitalization', 'scholarship']
    } = req.body;

    const numericAge = Number(age) || 25;
    const incomeInfo = INCOME_MAP[incomeBracket] || INCOME_MAP['1_5_to_3'];
    const selectedNeeds = Array.isArray(needs) && needs.length > 0 ? needs : ['hospitalization'];

    const profileSummary = {
        role,
        roleLabel: ROLE_LABELS[role] || 'Applicant',
        age: numericAge,
        state,
        areaType,
        incomeBracket,
        incomeLabel: incomeInfo.label,
        category,
        hasBplCard
    };

    const matchedSchemes = [];

    for (const scheme of SCHEMES_CATALOG) {
        // State eligibility check
        const stateMatch = scheme.states.includes('All India') || scheme.states.includes(state);
        if (!stateMatch) continue;

        // Minimum age check
        if (scheme.minAge && numericAge < scheme.minAge && role !== 'senior') continue;

        // Income limit check
        if (incomeInfo.max > scheme.maxIncomeLakh && scheme.maxIncomeLakh < 50) continue;

        // Role or Need alignment check
        const roleHit = scheme.roles.includes(role);
        const needHits = scheme.needs.filter((n) => selectedNeeds.includes(n));

        // Skip unrelated specialized schemes (e.g. maternity scheme if not pregnant & not needing maternity)
        if (!roleHit && needHits.length === 0) continue;
        if (scheme.roles.length === 1 && !roleHit) continue;

        let score = 50;
        const reasons = [];

        if (scheme.states.includes(state)) {
            score += 18;
            reasons.push(`Dedicated ${state} state scheme`);
        } else {
            reasons.push('Available nationwide across India');
        }

        if (roleHit) {
            score += 15;
            reasons.push(`Designed for ${profileSummary.roleLabel}`);
        }

        if (needHits.length > 0) {
            score += Math.min(needHits.length * 10, 20);
            reasons.push(`Matches selected need (${needHits.join(', ').replace(/_/g, ' ')})`);
        }

        if (scheme.bplBoost && hasBplCard === 'yes') {
            score += 8;
            reasons.push('BPL / Ration card priority verified');
        }

        if (scheme.maxIncomeLakh < 50) {
            reasons.push(`Income (${incomeInfo.label}) fits within ₹${scheme.maxIncomeLakh}L limit`);
        } else {
            reasons.push('Open to all income groups');
        }

        matchedSchemes.push({
            ...scheme,
            matchScore: Math.min(score, 99),
            matchLevel: score >= 82 ? 'Strong Match' : 'Eligible',
            matchReasons: reasons
        });
    }

    matchedSchemes.sort((a, b) => b.matchScore - a.matchScore);

    // Build deduplicated pre-filled document checklist tailored to matched schemes & profile
    const docMap = new Map();
    for (const scheme of matchedSchemes) {
        for (const docId of scheme.documentIds) {
            // Skip caste cert for General if not needed, unless user is OBC/SC/ST/EWS
            if (docId === 'caste_cert' && category === 'general') continue;
            // Skip BPL ration card if user explicitly said 'no' and scheme isn't strictly BPL
            if (docId === 'ration_bpl' && hasBplCard === 'no' && !scheme.bplBoost) continue;

            const tpl = DOCUMENT_TEMPLATES[docId];
            if (!tpl) continue;

            if (!docMap.has(docId)) {
                docMap.set(docId, {
                    id: tpl.id,
                    title: tpl.title,
                    whereToGet: typeof tpl.whereToGet === 'function' ? tpl.whereToGet(profileSummary) : tpl.whereToGet,
                    prefillHint: typeof tpl.prefillHint === 'function' ? tpl.prefillHint(profileSummary) : tpl.prefillHint,
                    requiredFor: [scheme.name],
                    checked: docId === 'aadhaar' // Aadhaar pre-checked as common primary ID, user can toggle any item
                });
            } else {
                const entry = docMap.get(docId);
                if (!entry.requiredFor.includes(scheme.name)) {
                    entry.requiredFor.push(scheme.name);
                }
            }
        }
    }

    return res.status(200).json({
        success: true,
        profileSummary,
        count: matchedSchemes.length,
        matchedSchemes,
        documentChecklist: Array.from(docMap.values())
    });
};

module.exports = {
    getAllSchemes,
    matchSchemes
};
