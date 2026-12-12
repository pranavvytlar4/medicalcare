/**
 * ============================================================================
 * Blood Donor & BloodLink Emergency Network Module (ES6)
 * Integrates Medical Care Donor CRUD + Real-Time BloodLink Emergency Dispatch
 * ============================================================================
 */

const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

const JOURNEY_STAGES = [
    {
        key: 'accepted',
        label: 'Accepted',
        desc: 'Donor confirmed availability & unlocked ward info'
    },
    {
        key: 'travelling',
        label: 'En Route',
        desc: 'Donor travelling to hospital with opt-in live GPS'
    },
    {
        key: 'arrived',
        label: 'Arrived',
        desc: 'Donor reached hospital blood bank entrance'
    },
    {
        key: 'checked_in',
        label: 'Checked In',
        desc: 'Pre-donation Hb & crossmatch screening in progress'
    },
    {
        key: 'donation_confirmed',
        label: 'Confirmed',
        desc: 'Verified by Hospital Staff · Life-saving unit logged'
    }
];

const escapeHtml = (val) => {
    return String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};

const notifyToast = (msg, type = 'success') => {
    if (typeof window.showToast === 'function') {
        window.showToast(msg, type);
    }
};

// ============================================================================
// PART 1: CLINIC DONOR DIRECTORY CRUD (Original /api/donors)
// ============================================================================

// 1. Handle Donor Registration (public/donor/register.html)
const handleRegisterDonor = async (e) => {
    e.preventDefault();
    const alertBox = document.getElementById('donorAlert');
    if (alertBox) alertBox.classList.add('d-none');

    const form = e.target;
    const name = form.name.value;
    const age = form.age.value;
    const bloodGroup = form.bloodGroup.value;
    const phone = form.phone.value;
    const location = form.location.value;
    const preferredRadiusKm = form.preferredRadiusKm ? form.preferredRadiusKm.value : 15;
    const organization = form.organization ? form.organization.value : 'Public Donor Network';
    const dpdpConsent = form.dpdpConsent ? form.dpdpConsent.checked : true;

    const { isValid, errors } = window.Validator.validateDonor({
        name,
        age,
        bloodGroup,
        phone,
        location
    });

    window.Validator.resetFormValidation(form);

    if (!isValid) {
        Object.entries(errors).forEach(([field, msg]) => {
            const input = form[field];
            if (input) window.Validator.setFieldError(input, msg);
        });
        return;
    }

    try {
        const submitBtn = form.querySelector('button[type="submit"]');
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Registering...';

        const { response, data } = await window.Auth.apiFetch('/api/donors', {
            method: 'POST',
            body: JSON.stringify({
                name,
                age,
                bloodGroup,
                phone,
                location,
                preferredRadiusKm,
                organization,
                dpdpConsent
            })
        });

        submitBtn.disabled = false;
        submitBtn.innerHTML = '<i class="bi bi-heart-fill me-1"></i> Register as Blood Donor';

        if (!response.ok) {
            if (alertBox) {
                alertBox.className = 'alert alert-danger';
                alertBox.innerHTML = `<i class="bi bi-exclamation-triangle-fill me-2"></i> ${escapeHtml(data.message || 'Failed to register donor')}`;
                alertBox.classList.remove('d-none');
            }
            return;
        }

        if (alertBox) {
            alertBox.className = 'alert alert-success';
            alertBox.innerHTML = `<i class="bi bi-check-circle-fill me-2"></i> Thank you! You have been successfully registered as a Blood Donor.`;
            alertBox.classList.remove('d-none');
        }

        form.reset();
        setTimeout(() => {
            window.location.href = 'donors.html#directory';
        }, 1500);
    } catch (error) {
        console.error('Donor Registration Error:', error);
        if (alertBox) {
            alertBox.className = 'alert alert-danger';
            alertBox.innerHTML = '<i class="bi bi-exclamation-triangle-fill me-2"></i> An unexpected error occurred. Please try again.';
            alertBox.classList.remove('d-none');
        }
    }
};

// 2. Fetch & Render Donors List
const renderDonorsList = async () => {
    const tableBody = document.getElementById('donorsTableBody');
    if (!tableBody) return;

    const searchInput = document.getElementById('donorSearch');
    const groupSelect = document.getElementById('bloodGroupFilter');

    const search = searchInput ? searchInput.value.trim() : '';
    const bloodGroup = groupSelect ? groupSelect.value : '';

    const tableResponsive = tableBody.closest('.table-responsive');

    if (tableResponsive) tableResponsive.classList.add('table-empty-view');
    tableBody.innerHTML = `
        <tr class="empty-state-row">
            <td colspan="6" class="text-center py-4 empty-state-cell">
                <div class="spinner-border text-danger" role="status"></div>
                <div class="text-muted mt-2">Loading blood donors...</div>
            </td>
        </tr>
    `;

    try {
        let url = '/api/donors';
        const params = new URLSearchParams();
        if (bloodGroup) params.append('bloodGroup', bloodGroup);
        if (search) params.append('search', search);
        if (params.toString()) url += `?${params.toString()}`;

        const { response, data } = await window.Auth.apiFetch(url);
        if (!response.ok) throw new Error(data.message);

        const donors = data.data || [];

        if (donors.length === 0) {
            if (tableResponsive) tableResponsive.classList.add('table-empty-view');
            tableBody.innerHTML = `
                <tr class="empty-state-row">
                    <td colspan="6" class="text-center py-5 text-muted empty-state-cell">
                        <i class="bi bi-droplet-half fs-1 d-block mb-2 text-danger opacity-50"></i>
                        <div class="fw-bold text-dark mb-1">No registered clinic donors match your filter</div>
                        <span class="small d-block mb-3">Register yourself as a voluntary donor or browse live BloodLink emergency requests.</span>
                        <a href="register.html" class="btn btn-sm btn-danger rounded-pill px-3 fw-bold">
                            <i class="bi bi-heart-pulse-fill me-1"></i> Register as Donor
                        </a>
                    </td>
                </tr>
            `;
            return;
        }

        if (tableResponsive) tableResponsive.classList.remove('table-empty-view');
        tableBody.innerHTML = donors.map((donor, index) => `
            <tr>
                <td class="fw-bold text-secondary">${index + 1}</td>
                <td>
                    <div class="fw-bold text-dark">${escapeHtml(donor.name)}</div>
                    <small class="text-muted">Age: ${donor.age ? escapeHtml(donor.age) + ' yrs' : 'N/A'}</small>
                </td>
                <td>
                    <span class="badge-blood">${escapeHtml(donor.bloodGroup)}</span>
                </td>
                <td>
                    <a href="tel:${escapeHtml(donor.phone)}" class="text-decoration-none text-primary fw-semibold">
                        <i class="bi bi-telephone-fill me-1 small"></i> ${escapeHtml(donor.phone)}
                    </a>
                </td>
                <td>
                    <i class="bi bi-geo-alt-fill me-1 text-danger"></i> ${escapeHtml(donor.location)}
                </td>
                <td class="text-end">
                    <div class="btn-group btn-action-group">
                        <button class="btn btn-outline-primary btn-sm" onclick="openEditDonorModal('${escapeHtml(donor._id)}', '${escapeHtml(donor.name).replace(/'/g, "\\'")}', ${donor.age || 'null'}, '${escapeHtml(donor.bloodGroup)}', '${escapeHtml(donor.phone)}', '${escapeHtml(donor.location).replace(/'/g, "\\'")}')">
                            <i class="bi bi-pencil-square"></i>
                        </button>
                        <button class="btn btn-outline-danger btn-sm" onclick="deleteDonor('${escapeHtml(donor._id)}')">
                            <i class="bi bi-trash"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `).join('');
    } catch (error) {
        console.error('renderDonorsList Error:', error);
        if (tableResponsive) tableResponsive.classList.add('table-empty-view');
        tableBody.innerHTML = `
            <tr class="empty-state-row">
                <td colspan="6" class="text-center py-4 text-danger empty-state-cell">
                    Failed to load donors: ${escapeHtml(error.message)}
                </td>
            </tr>
        `;
    }
};

// 3. Delete Donor
const deleteDonor = async (id) => {
    const confirmed = await window.showConfirmDialog({
        title: 'Remove Blood Donor',
        message: 'Are you sure you want to remove this donor record?',
        subtext: 'This registration will be removed from the blood network.',
        confirmText: 'Yes, Remove Donor',
        cancelText: 'Cancel',
        confirmBtnClass: 'btn-danger',
        icon: 'bi-droplet-slash',
        iconColor: 'text-danger',
        iconBg: 'bg-danger-subtle'
    });
    if (!confirmed) return;

    try {
        const { response, data } = await window.Auth.apiFetch(`/api/donors/${id}`, {
            method: 'DELETE'
        });

        if (response.ok) {
            notifyToast('Donor record deleted successfully.', 'success');
            renderDonorsList();
            if (window.BloodLink) window.BloodLink.refreshState();
        } else {
            notifyToast(data.message || 'Could not delete donor record.', 'danger');
        }
    } catch (error) {
        notifyToast('Network error while deleting donor.', 'danger');
    }
};

// 4. Open Edit Donor Modal & Handle Update
const openEditDonorModal = (id, name, age, bloodGroup, phone, location) => {
    const modalEl = document.getElementById('editDonorModal');
    if (!modalEl) return;

    document.getElementById('editDonorId').value = id;
    document.getElementById('editDonorName').value = name;
    document.getElementById('editDonorAge').value = age;
    const bgSelect = document.getElementById('editDonorBloodGroup');
    if (bgSelect) {
        bgSelect.value = bloodGroup;
        bgSelect.dispatchEvent(new Event('change'));
    }
    document.getElementById('editDonorPhone').value = phone;
    document.getElementById('editDonorLocation').value = location;

    const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
    modal.show();
};

const handleUpdateDonor = async (e) => {
    e.preventDefault();
    const id = document.getElementById('editDonorId').value;
    const name = document.getElementById('editDonorName').value;
    const age = document.getElementById('editDonorAge').value;
    const bloodGroup = document.getElementById('editDonorBloodGroup').value;
    const phone = document.getElementById('editDonorPhone').value;
    const location = document.getElementById('editDonorLocation').value;

    try {
        const { response, data } = await window.Auth.apiFetch(`/api/donors/${id}`, {
            method: 'PUT',
            body: JSON.stringify({ name, age, bloodGroup, phone, location })
        });

        if (response.ok) {
            bootstrap.Modal.getInstance(document.getElementById('editDonorModal'))?.hide();
            notifyToast('Donor record updated successfully!', 'success');
            renderDonorsList();
            if (window.BloodLink) window.BloodLink.refreshState();
        } else {
            notifyToast(data.message || 'Failed to update donor', 'danger');
        }
    } catch (error) {
        notifyToast('Error updating donor record.', 'danger');
    }
};

window.openEditDonorModal = openEditDonorModal;
window.deleteDonor = deleteDonor;
window.DonorModule = {
    handleRegisterDonor,
    renderDonorsList,
    deleteDonor,
    openEditDonorModal,
    handleUpdateDonor
};

// ============================================================================
// PART 2: BLOODLINK REAL-TIME EMERGENCY DISPATCH ENGINE
// ============================================================================
const BloodLink = (() => {
    const state = {
        activeRole: 'donor', // 'donor' | 'requester' | 'hospital' | 'admin'
        activeTab: 'feed',   // 'feed' | 'create' | 'tracking' | 'directory' | 'profile' | 'admin'
        mobilePreview: false,
        clientId: null,
        hospitals: [],
        requests: [],
        networkDonors: [],
        assignments: [],
        auditLogs: [],
        declinedIds: [],
        createBloodGroup: 'O+',
        myProfile: {
            fullName: 'Active Volunteer Donor',
            phone: '+91 95501 89234',
            email: 'donor.verified@bloodlink.in',
            bloodGroup: 'O+',
            city: 'Hyderabad, Telangana',
            preferredRadiusKm: 15,
            available: true,
            verificationStatus: 'verified',
            lastDonationDaysAgo: 112,
            organization: 'NSS Community Network',
            dpdpConsent: true
        }
    };

    let pollTimer = null;
    let fcmModalInstance = null;

    const getOrCreateClientId = () => {
        const user = window.Auth?.getCurrentUser?.();
        if (user && (user.id || user._id || user.email)) {
            return String(user.id || user._id || user.email);
        }
        let cid = localStorage.getItem('bloodlink_client_id');
        if (!cid) {
            cid = 'bl_guest_' + Math.random().toString(36).slice(2, 10);
            localStorage.setItem('bloodlink_client_id', cid);
        }
        return cid;
    };

    const blFetch = async (url, options = {}) => {
        const headers = {
            'Content-Type': 'application/json',
            'x-bloodlink-client-id': state.clientId || getOrCreateClientId(),
            'x-bloodlink-role': state.activeRole,
            ...(options.headers || {})
        };
        const token = window.Auth?.getToken?.();
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }
        const response = await fetch(url, { ...options, headers });
        const data = await response.json();
        return { response, data };
    };

    const init = () => {
        if (!document.getElementById('bloodlinkWorkspace')) return;

        state.clientId = getOrCreateClientId();

        // Check if current logged-in Medical Care user is Admin/Doctor to set helpful defaults
        const currentUser = window.Auth?.getCurrentUser?.();
        if (currentUser) {
            state.myProfile.fullName = currentUser.name || state.myProfile.fullName;
            state.myProfile.phone = currentUser.phone || state.myProfile.phone;
            state.myProfile.email = currentUser.email || state.myProfile.email;
        }

        // Bind Role Switcher
        document.querySelectorAll('#blRoleSwitcher .bl-role-pill').forEach((btn) => {
            btn.addEventListener('click', () => {
                switchRole(btn.dataset.role);
            });
        });

        // Bind Tab Pills
        document.querySelectorAll('#blTabsBar .bl-tab-pill').forEach((btn) => {
            btn.addEventListener('click', () => {
                switchTab(btn.dataset.tab);
            });
        });

        // Bind Mobile Frame Preview Toggle
        document.getElementById('btnToggleViewport')?.addEventListener('click', toggleViewportMode);

        // Bind Test FCM Alert button
        document.getElementById('btnTestFcmAlert')?.addEventListener('click', () => {
            const activeReqs = state.requests.filter((r) => r.status === 'active');
            const target = activeReqs[0] || state.requests[0];
            if (target) {
                openFcmModal(target);
            } else {
                notifyToast('No emergency requests available to preview.', 'warning');
            }
        });

        // Bind Donor Readiness Controls
        document.getElementById('btnToggleAvailability')?.addEventListener('click', () => {
            updateProfile({ available: !state.myProfile.available });
        });

        document.getElementById('readinessRadiusRange')?.addEventListener('input', (e) => {
            document.getElementById('readinessRadiusLabel').textContent = `${e.target.value} km`;
        });
        document.getElementById('readinessRadiusRange')?.addEventListener('change', (e) => {
            updateProfile({ preferredRadiusKm: Number(e.target.value) });
        });

        document.getElementById('btnSimulateCooldown')?.addEventListener('click', () => {
            const nextDays = state.myProfile.lastDonationDaysAgo >= 90 ? 35 : 120;
            updateProfile({ lastDonationDaysAgo: nextDays });
        });

        // Bind Create Emergency Request Form
        document.getElementById('blCreateRequestForm')?.addEventListener('submit', handleCreateEmergencyRequest);

        // Bind Profile Form Save
        document.getElementById('btnSaveProfile')?.addEventListener('click', () => {
            updateProfile({
                fullName: document.getElementById('blProfFullName').value.trim() || state.myProfile.fullName,
                phone: document.getElementById('blProfPhone').value.trim() || state.myProfile.phone,
                city: document.getElementById('blProfCity').value.trim() || state.myProfile.city,
                organization: document.getElementById('blProfOrg').value.trim() || state.myProfile.organization,
                dpdpConsent: Boolean(document.getElementById('blProfDpdpConsent')?.checked)
            });
        });

        // Render initial static blood group pickers
        renderBloodGroupSelectors();

        // Check URL hash (#feed, #create, #tracking, #directory, #profile, #admin)
        const hashTab = (window.location.hash || '').replace('#', '').trim().toLowerCase();
        if (['feed', 'create', 'tracking', 'directory', 'profile', 'admin'].includes(hashTab)) {
            switchTab(hashTab, false);
        }

        // Load initial state from backend
        refreshState();

        // Gentle polling for multi-tab/multi-role real-time sync
        if (pollTimer) clearInterval(pollTimer);
        pollTimer = setInterval(() => {
            if (document.visibilityState === 'visible') {
                refreshState(true);
            }
        }, 8000);
    };

    const toggleViewportMode = () => {
        state.mobilePreview = !state.mobilePreview;
        const workspace = document.getElementById('bloodlinkWorkspace');
        const btn = document.getElementById('btnToggleViewport');
        if (workspace) {
            workspace.classList.toggle('bl-mobile-frame', state.mobilePreview);
        }
        if (btn) {
            btn.innerHTML = state.mobilePreview
                ? '<i class="bi bi-display me-1 text-primary"></i> <span>Full View</span>'
                : '<i class="bi bi-phone me-1"></i> <span>Mobile Frame</span>';
        }
    };

    const switchRole = (role) => {
        state.activeRole = role;
        document.querySelectorAll('#blRoleSwitcher .bl-role-pill').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.role === role);
        });

        if (role === 'requester') switchTab('create');
        else if (role === 'hospital' || role === 'admin') switchTab('admin');
        else switchTab('feed');

        refreshState(true);
    };

    const switchTab = (tabName, updateHash = true) => {
        state.activeTab = tabName;

        document.querySelectorAll('#blTabsBar .bl-tab-pill').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.tab === tabName);
        });

        document.querySelectorAll('.bl-tab-pane').forEach((pane) => {
            const isTarget = pane.id === `blTab-${tabName}`;
            pane.classList.toggle('d-none', !isTarget);
            if (isTarget) {
                // Ensure auth.js reveal-on-scroll never hides elements inside newly opened tabs
                pane.querySelectorAll('.reveal-on-scroll').forEach((el) => {
                    el.classList.add('is-visible');
                });
            }
        });

        if (updateHash && window.history && window.history.replaceState) {
            window.history.replaceState(null, '', `#${tabName}`);
        }

        if (tabName === 'directory' && window.DonorModule) {
            window.DonorModule.renderDonorsList();
        }
    };

    const refreshState = async (silent = false) => {
        try {
            const { response, data } = await blFetch(
                `/api/donors/network/state?clientId=${encodeURIComponent(state.clientId)}&role=${encodeURIComponent(state.activeRole)}`
            );
            if (!response.ok || !data.success) return;

            state.hospitals = data.hospitals || [];
            state.requests = data.requests || [];
            state.networkDonors = data.networkDonors || [];
            state.assignments = data.assignments || [];
            state.auditLogs = data.auditLogs || [];

            if (data.myProfile) {
                state.myProfile = { ...state.myProfile, ...data.myProfile };
            }

            renderAll();
        } catch (err) {
            if (!silent) {
                console.error('BloodLink refresh error:', err);
            }
        }
    };

    const renderAll = () => {
        renderKPIs();
        renderReadinessCard();
        renderVerifiedHospitals();
        renderHospitalSelect();
        renderEmergencyFeed();
        renderTrackingList();
        renderProfileForm();
        renderAdminConsole();
    };

    const renderKPIs = () => {
        const activeReqs = state.requests.filter((r) => r.status === 'active');
        const pendingReqs = state.requests.filter((r) => !r.verified || r.status === 'pending_verification');

        const setTxt = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.textContent = val;
        };

        setTxt('kpiActiveEmergencies', activeReqs.length);
        setTxt('kpiDonorGroup', state.myProfile.bloodGroup);
        setTxt('kpiLiveJourneys', state.assignments.length);
        setTxt('kpiPendingReviews', pendingReqs.length);

        setTxt('tabCountEmergencies', activeReqs.length);
        setTxt('tabCountTracking', state.assignments.length);
        setTxt('tabCountPending', pendingReqs.length);

        const verifyBadge = document.getElementById('kpiDonorVerifyBadge');
        if (verifyBadge) {
            const isVerified = state.myProfile.verificationStatus === 'verified';
            verifyBadge.className = isVerified
                ? 'badge bg-success-subtle text-success border border-success-subtle rounded-pill px-2 py-0 mt-1'
                : 'badge bg-warning-subtle text-warning-emphasis border border-warning-subtle rounded-pill px-2 py-0 mt-1';
            verifyBadge.textContent = isVerified ? 'Verified' : 'Unverified';
        }
    };

    const renderBloodGroupSelectors = () => {
        const readinessGrid = document.getElementById('readinessBloodGroupGrid');
        if (readinessGrid) {
            readinessGrid.innerHTML = BLOOD_GROUPS.map((bg) => `
                <button type="button" class="bl-blood-chip ${state.myProfile.bloodGroup === bg ? 'active' : ''}" data-bg="${bg}">
                    ${bg}
                </button>
            `).join('');
            readinessGrid.querySelectorAll('.bl-blood-chip').forEach((btn) => {
                btn.addEventListener('click', () => updateProfile({ bloodGroup: btn.dataset.bg }));
            });
        }

        const createGrid = document.getElementById('createBloodGroupGrid');
        if (createGrid) {
            createGrid.innerHTML = BLOOD_GROUPS.map((bg) => `
                <button type="button" class="bl-blood-chip ${state.createBloodGroup === bg ? 'active' : ''}" data-bg="${bg}">
                    ${bg}
                </button>
            `).join('');
            createGrid.querySelectorAll('.bl-blood-chip').forEach((btn) => {
                btn.addEventListener('click', () => {
                    state.createBloodGroup = btn.dataset.bg;
                    renderBloodGroupSelectors();
                });
            });
        }
    };

    const renderReadinessCard = () => {
        renderBloodGroupSelectors();

        const availBtn = document.getElementById('btnToggleAvailability');
        if (availBtn) {
            if (state.myProfile.available) {
                availBtn.className = 'btn btn-sm rounded-pill px-3 fw-bold bg-success-subtle text-success border border-success-subtle';
                availBtn.innerHTML = '<span class="bl-live-dot green me-1"></span> Available for Alerts';
            } else {
                availBtn.className = 'btn btn-sm rounded-pill px-3 fw-bold bg-secondary-subtle text-secondary border';
                availBtn.innerHTML = '<i class="bi bi-pause-circle me-1"></i> Paused';
            }
        }

        const range = document.getElementById('readinessRadiusRange');
        const rangeLabel = document.getElementById('readinessRadiusLabel');
        if (range) range.value = state.myProfile.preferredRadiusKm || 15;
        if (rangeLabel) rangeLabel.textContent = `${state.myProfile.preferredRadiusKm || 15} km`;

        const daysAgo = Number(state.myProfile.lastDonationDaysAgo ?? 112);
        const isEligible = daysAgo >= 90;
        const pct = Math.min(Math.round((daysAgo / 90) * 100), 100);

        const daysBadge = document.getElementById('cooldownDaysBadge');
        const bar = document.getElementById('cooldownProgressBar');
        const statusTxt = document.getElementById('cooldownStatusText');

        if (daysBadge) {
            daysBadge.className = isEligible ? 'fw-bold text-success' : 'fw-bold text-warning-emphasis';
            daysBadge.textContent = `${daysAgo} days ago`;
        }
        if (bar) {
            bar.className = isEligible ? 'progress-bar bg-success' : 'progress-bar bg-warning';
            bar.style.width = `${pct}%`;
        }
        if (statusTxt) {
            statusTxt.textContent = isEligible
                ? 'Eligible for whole blood donation'
                : `In recovery cooldown (${90 - daysAgo}d remaining)`;
        }
    };

    const renderVerifiedHospitals = () => {
        const container = document.getElementById('blVerifiedHospitalsList');
        if (!container) return;

        container.innerHTML = state.hospitals.slice(0, 4).map((h) => `
            <div class="bl-hospital-item d-flex align-items-center justify-content-between gap-2">
                <div>
                    <div class="fw-bold text-dark small d-flex align-items-center gap-1">
                        <span>${escapeHtml(h.name)}</span>
                        <i class="bi bi-patch-check-fill text-success flex-shrink-0"></i>
                    </div>
                    <div class="text-muted" style="font-size: 0.76rem;">
                        ${escapeHtml(h.area)} · ${h.distanceKm} km
                    </div>
                </div>
                <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(h.name + ' ' + h.area)}"
                   target="_blank" rel="noreferrer"
                   class="btn btn-sm btn-light border rounded-circle p-2 text-danger"
                   title="Open in Google Maps">
                    <i class="bi bi-geo-alt-fill"></i>
                </a>
            </div>
        `).join('');
    };

    const renderHospitalSelect = () => {
        const select = document.getElementById('blReqHospital');
        if (!select || state.hospitals.length === 0) return;

        // Only populate if option count differs to avoid resetting user selection
        if (select.options.length === state.hospitals.length) return;

        select.innerHTML = state.hospitals.map((h) => `
            <option value="${escapeHtml(h.id)}">${escapeHtml(h.name)} — ${escapeHtml(h.area)} (${h.distanceKm} km)</option>
        `).join('');
    };

    const getMyAssignmentForRequest = (requestId) => {
        return state.assignments.find(
            (a) =>
                a.requestId === requestId &&
                (a.donorId === state.clientId || a.donorId === 'donor_seed_1')
        );
    };

    const renderEmergencyFeed = () => {
        const container = document.getElementById('blEmergencyFeedList');
        if (!container) return;

        const visible = state.requests.filter((r) => !state.declinedIds.includes(r.id));
        if (visible.length === 0) {
            container.innerHTML = `
                <div class="custom-card p-5 text-center">
                    <i class="bi bi-check-circle-fill fs-1 text-success mb-2"></i>
                    <h5 class="fw-bold mb-1">All Active Alerts Handled</h5>
                    <p class="text-muted small mb-3">Create a new emergency blood request or reset declined items by refreshing.</p>
                    <button type="button" class="btn btn-danger btn-sm rounded-pill px-4 fw-bold" onclick="window.BloodLink.switchTab('create')">
                        <i class="bi bi-plus-circle me-1"></i> Create Emergency Request
                    </button>
                </div>
            `;
            return;
        }

        container.innerHTML = visible.map((req) => {
            const myAssignment = getMyAssignmentForRequest(req.id);
            const isExactBloodMatch =
                req.bloodGroup === state.myProfile.bloodGroup || state.myProfile.bloodGroup === 'O-';
            const isAuthorized = !req.dpdpLocked ||
                Boolean(myAssignment) ||
                req.requesterId === state.clientId ||
                state.activeRole === 'admin' ||
                state.activeRole === 'hospital';

            const pendingCount = Math.max(
                (req.matchingDonorsCount || 120) - (req.acceptedCount || 0) - (req.declinedCount || 0),
                0
            );

            return `
                <div class="bl-request-card ${req.status === 'fulfilled' ? 'is-fulfilled' : (isExactBloodMatch ? 'is-match' : '')}">
                    <!-- Top Status Badges -->
                    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 pb-3 border-bottom">
                        <div class="d-flex flex-wrap align-items-center gap-2">
                            ${req.verified ? `
                                <span class="badge bg-success-subtle text-success border border-success-subtle rounded-pill px-3 py-1 fw-bold">
                                    <i class="bi bi-shield-check me-1"></i> Verified: ${escapeHtml(req.verifiedBy || 'Hospital Desk')}
                                </span>
                            ` : `
                                <span class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle rounded-pill px-3 py-1 fw-bold">
                                    <i class="bi bi-hourglass-split me-1"></i> Pending Verification
                                </span>
                            `}
                            <span class="badge bg-danger-subtle text-danger border border-danger-subtle rounded-pill px-3 py-1 fw-semibold">
                                ${escapeHtml(req.urgency)}
                            </span>
                            ${isExactBloodMatch ? `
                                <span class="badge bg-danger text-white rounded-pill px-3 py-1 fw-bold">
                                    Matches Your Blood (${escapeHtml(state.myProfile.bloodGroup)})
                                </span>
                            ` : ''}
                            ${req.status === 'fulfilled' ? `
                                <span class="badge bg-success text-white rounded-pill px-3 py-1 fw-bold">
                                    Fulfilled
                                </span>
                            ` : ''}
                        </div>
                        <span class="small text-muted fw-semibold">
                            <i class="bi bi-geo-alt-fill text-danger me-1"></i> ${req.distanceKm || 3.2} km · within radius
                        </span>
                    </div>

                    <!-- Hospital & Telemetry Row -->
                    <div class="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mt-3">
                        <div class="d-flex align-items-start gap-3">
                            <div class="bl-blood-tile">
                                <span class="bl-blood-tile-group">${escapeHtml(req.bloodGroup)}</span>
                                <span class="bl-blood-tile-units">${req.unitsFulfilled || 0}/${req.unitsRequired} Units</span>
                            </div>
                            <div>
                                <h5 class="fw-bold text-dark mb-1">${escapeHtml(req.hospitalName)}</h5>
                                <p class="text-muted small mb-1">
                                    <i class="bi bi-pin-map-fill text-danger me-1"></i> ${escapeHtml(req.hospitalArea)}
                                </p>
                                <p class="text-muted small mb-0">
                                    Coordinator: <strong class="text-dark">${escapeHtml(req.requesterName)}</strong>
                                </p>
                            </div>
                        </div>

                        <div class="bl-telemetry-strip">
                            <div class="bl-telemetry-cell">
                                <div class="bl-telemetry-val text-dark">${req.matchingDonorsCount || 120}</div>
                                <div class="bl-telemetry-lbl">Alerted</div>
                            </div>
                            <div class="bl-telemetry-cell">
                                <div class="bl-telemetry-val text-success">${req.acceptedCount || 0}</div>
                                <div class="bl-telemetry-lbl">Accepted</div>
                            </div>
                            <div class="bl-telemetry-cell">
                                <div class="bl-telemetry-val text-warning-emphasis">${pendingCount}</div>
                                <div class="bl-telemetry-lbl">Pending</div>
                            </div>
                        </div>
                    </div>

                    <!-- DPDP Restricted Patient Box -->
                    <div class="bl-dpdp-box ${isAuthorized ? 'is-unlocked' : ''} mt-3">
                        ${isAuthorized ? `
                            <div class="d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-2">
                                <div>
                                    <div class="small fw-bold text-success mb-1">
                                        <i class="bi bi-unlock-fill me-1"></i> Authorized Access — Restricted Patient Record Unlocked
                                    </div>
                                    <div class="small text-dark">
                                        <strong>Patient:</strong> ${escapeHtml(req.patientName)} ·
                                        <strong>Ward:</strong> ${escapeHtml(req.wardNumber)} (${escapeHtml(req.roomNumber)})
                                    </div>
                                    <div class="small text-muted">
                                        <strong>Clinical Note:</strong> ${escapeHtml(req.medicalReason)}
                                    </div>
                                </div>
                                <a href="tel:${escapeHtml(req.requesterPhone)}" class="btn btn-sm btn-success rounded-pill px-3 fw-bold flex-shrink-0">
                                    <i class="bi bi-telephone-fill me-1"></i> ${escapeHtml(req.requesterPhone)}
                                </a>
                            </div>
                        ` : `
                            <div class="d-flex justify-content-between align-items-center gap-3">
                                <div class="d-flex align-items-center gap-3">
                                    <div class="rounded-3 bg-white border d-flex align-items-center justify-content-center flex-shrink-0" style="width: 38px; height: 38px;">
                                        <i class="bi bi-lock-fill text-danger"></i>
                                    </div>
                                    <div>
                                        <div class="small fw-bold text-dark">Patient Name, Ward &amp; Room Number Protected</div>
                                        <div class="text-muted" style="font-size: 0.78rem;">
                                            Accept this request or switch to Hospital/Admin role to unlock private ward details.
                                        </div>
                                    </div>
                                </div>
                                <span class="badge bg-white text-secondary border rounded-pill px-2 py-1 flex-shrink-0">DPDP Locked</span>
                            </div>
                        `}
                    </div>

                    <!-- Action Buttons -->
                    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-3 pt-2">
                        <span class="text-muted" style="font-size: 0.76rem;">
                            Eligibility determined by licensed hospital blood bank upon check-in.
                        </span>
                        <div class="d-flex flex-wrap align-items-center gap-2">
                            ${(!req.verified && (state.activeRole === 'admin' || state.activeRole === 'hospital')) ? `
                                <button type="button" class="btn btn-success btn-sm rounded-pill px-3 fw-bold" onclick="window.BloodLink.verifyRequest('${escapeHtml(req.id)}')">
                                    <i class="bi bi-shield-check me-1"></i> Verify &amp; Dispatch FCM
                                </button>
                            ` : ''}
                            ${myAssignment ? `
                                <button type="button" class="btn btn-success btn-sm rounded-pill px-3 fw-bold" onclick="window.BloodLink.switchTab('tracking')">
                                    <i class="bi bi-compass-fill me-1"></i> Live Tracker (${escapeHtml(myAssignment.status.replace('_', ' ').toUpperCase())})
                                </button>
                            ` : `
                                <button type="button" class="btn btn-outline-secondary btn-sm rounded-pill px-3" onclick="window.BloodLink.declineRequest('${escapeHtml(req.id)}')">
                                    Decline
                                </button>
                                <button type="button" class="btn btn-danger btn-sm rounded-pill px-3 fw-bold shadow-sm" onclick="window.BloodLink.acceptRequest('${escapeHtml(req.id)}')">
                                    <i class="bi bi-check-circle-fill me-1"></i> Accept Emergency Request
                                </button>
                            `}
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    };

    const renderTrackingList = () => {
        const container = document.getElementById('blTrackingList');
        if (!container) return;

        if (state.assignments.length === 0) {
            container.innerHTML = `
                <div class="custom-card p-5 text-center">
                    <i class="bi bi-compass fs-1 text-muted mb-2"></i>
                    <h5 class="fw-bold mb-1">No Active Donor Journeys Yet</h5>
                    <p class="text-muted small mb-3 mx-auto" style="max-width: 440px;">
                        Accept any emergency request from the feed to unlock restricted patient details and launch the live journey tracker.
                    </p>
                    <button type="button" class="btn btn-danger btn-sm rounded-pill px-4 fw-bold" onclick="window.BloodLink.switchTab('feed')">
                        Browse Emergency Requests
                    </button>
                </div>
            `;
            return;
        }

        container.innerHTML = state.assignments.map((assign) => {
            const parentReq = state.requests.find((r) => r.id === assign.requestId) || state.requests[0];
            const currentStageIdx = JOURNEY_STAGES.findIndex((s) => s.key === assign.status);
            const isConfirmed = assign.status === 'donation_confirmed';

            return `
                <div class="custom-card p-4 shadow-sm">
                    <!-- Header Row -->
                    <div class="d-flex flex-wrap justify-content-between align-items-center gap-3 pb-3 border-bottom">
                        <div class="d-flex align-items-center gap-3">
                            <div class="bl-blood-tile" style="width: 58px; height: 58px;">
                                <span class="bl-blood-tile-group" style="font-size: 1.15rem;">${escapeHtml(assign.donorBloodGroup)}</span>
                                <span class="bl-blood-tile-units">Donor</span>
                            </div>
                            <div>
                                <div class="d-flex flex-wrap align-items-center gap-2">
                                    <h5 class="fw-bold mb-0">${escapeHtml(assign.donorName)}</h5>
                                    <span class="badge bg-success-subtle text-success border border-success-subtle rounded-pill px-3 py-1 fw-bold">
                                        ${escapeHtml(assign.status.replace('_', ' ').toUpperCase())}
                                    </span>
                                </div>
                                <div class="small text-muted mt-1">
                                    Destination: <strong class="text-dark">${escapeHtml(assign.hospitalName)}</strong>
                                </div>
                            </div>
                        </div>

                        <!-- Opt-In Live GPS Consent Toggle -->
                        <div class="d-flex align-items-center gap-3 bg-light border rounded-4 px-3 py-2">
                            <i class="bi bi-broadcast fs-5 ${assign.consentGiven && !isConfirmed ? 'text-success' : 'text-secondary'}"></i>
                            <div>
                                <div class="small fw-bold text-dark">
                                    ${isConfirmed ? 'GPS Session Auto-Expired' : (assign.consentGiven ? 'Opt-In Live GPS Active' : 'Live GPS Paused')}
                                </div>
                                <div class="text-muted" style="font-size: 0.72rem;">
                                    ${isConfirmed ? 'Ended upon hospital confirmation' : 'Consent-based session'}
                                </div>
                            </div>
                            ${!isConfirmed ? `
                                <button type="button" class="btn btn-sm btn-outline-primary rounded-pill px-3 py-1 fw-bold"
                                        onclick="window.BloodLink.toggleGpsConsent('${escapeHtml(assign.id)}')">
                                    ${assign.consentGiven ? 'Pause' : 'Share'}
                                </button>
                            ` : ''}
                        </div>
                    </div>

                    <!-- Blinkit-Style Route & 5-Stage Progress -->
                    <div class="bl-journey-box mt-4">
                        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                            <div class="small">
                                <strong class="text-dark me-1">Live Telemetry:</strong>
                                ${isConfirmed ? `
                                    <span class="fw-bold text-success">Transfusion Unit Verified at Blood Bank</span>
                                ` : `
                                    <span class="fw-bold text-warning-emphasis">ETA ~${assign.etaMinutes} mins · ${assign.distanceRemainingKm} km remaining</span>
                                `}
                            </div>
                            <a href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(assign.hospitalName)}"
                               target="_blank" rel="noreferrer"
                               class="btn btn-sm btn-outline-danger rounded-pill px-3 py-1 fw-bold">
                                <i class="bi bi-sign-turn-right-fill me-1"></i> Google Maps Turn-by-Turn
                            </a>
                        </div>

                        <div class="bl-stage-grid">
                            ${JOURNEY_STAGES.map((stage, idx) => {
                                const isDone = idx <= currentStageIdx;
                                const isCurrent = idx === currentStageIdx;
                                return `
                                    <div class="bl-stage-card ${isCurrent ? 'is-current' : (isDone ? 'is-done' : '')}">
                                        <div class="d-flex justify-content-between align-items-center mb-1">
                                            <span class="text-muted fw-bold" style="font-size: 0.7rem;">STEP 0${idx + 1}</span>
                                            <i class="bi ${isDone ? 'bi-check-circle-fill' : 'bi-clock'} ${isCurrent ? 'text-danger' : (isDone ? 'text-success' : 'text-muted')}"></i>
                                        </div>
                                        <div class="fw-bold small text-dark">${escapeHtml(stage.label)}</div>
                                        <div class="text-muted mt-1" style="font-size: 0.74rem; line-height: 1.35;">${escapeHtml(stage.desc)}</div>
                                    </div>
                                `;
                            }).join('')}
                        </div>

                        ${parentReq ? `
                            <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-3 pt-3 border-top small">
                                <div>
                                    <strong class="text-success">Unlocked Patient Destination:</strong>
                                    <span class="text-dark">${escapeHtml(parentReq.patientName)} · ${escapeHtml(parentReq.wardNumber)} (${escapeHtml(parentReq.roomNumber)})</span>
                                </div>
                                <div class="text-muted">
                                    Coordinator: ${escapeHtml(parentReq.requesterName)} (${escapeHtml(parentReq.requesterPhone)})
                                </div>
                            </div>
                        ` : ''}
                    </div>

                    <!-- 4 Interactive Milestone Buttons -->
                    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-4">
                        <span class="small text-muted fw-semibold">Update Live Journey Milestone:</span>
                        <div class="d-flex flex-wrap gap-2">
                            <button type="button"
                                    class="btn btn-sm rounded-pill px-3 fw-bold ${assign.status === 'accepted' ? 'btn-danger' : 'btn-light border text-muted'}"
                                    ${assign.status !== 'accepted' ? 'disabled' : ''}
                                    onclick="window.BloodLink.advanceStage('${escapeHtml(assign.id)}', 'travelling')">
                                1. Start Journey
                            </button>
                            <button type="button"
                                    class="btn btn-sm rounded-pill px-3 fw-bold ${assign.status === 'travelling' ? 'btn-danger' : 'btn-light border text-muted'}"
                                    ${assign.status !== 'travelling' ? 'disabled' : ''}
                                    onclick="window.BloodLink.advanceStage('${escapeHtml(assign.id)}', 'arrived')">
                                2. Reached Hospital
                            </button>
                            <button type="button"
                                    class="btn btn-sm rounded-pill px-3 fw-bold ${assign.status === 'arrived' ? 'btn-danger' : 'btn-light border text-muted'}"
                                    ${assign.status !== 'arrived' ? 'disabled' : ''}
                                    onclick="window.BloodLink.advanceStage('${escapeHtml(assign.id)}', 'checked_in')">
                                3. Check In at Blood Bank
                            </button>
                            <button type="button"
                                    class="btn btn-sm rounded-pill px-3 fw-bold ${assign.status === 'checked_in' ? 'btn-success' : (isConfirmed ? 'btn-light border text-muted' : 'btn-outline-success')}"
                                    ${isConfirmed ? 'disabled' : ''}
                                    onclick="window.BloodLink.advanceStage('${escapeHtml(assign.id)}', 'donation_confirmed')">
                                <i class="bi bi-shield-check me-1"></i> 4. Hospital Confirms Donation
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    };

    const renderProfileForm = () => {
        const avatar = document.getElementById('blProfileAvatarGroup');
        const dispName = document.getElementById('blProfileDisplayName');
        const verifyBadge = document.getElementById('blProfileVerifyBadge');
        const subline = document.getElementById('blProfileSubline');

        if (avatar) avatar.textContent = state.myProfile.bloodGroup || 'O+';
        if (dispName) dispName.textContent = state.myProfile.fullName || 'Active Volunteer Donor';
        if (subline) subline.textContent = `${state.myProfile.organization} · ${state.myProfile.city}`;
        if (verifyBadge) {
            const isVerified = state.myProfile.verificationStatus === 'verified';
            verifyBadge.className = isVerified
                ? 'badge bg-success-subtle text-success border border-success-subtle rounded-pill px-3 py-1'
                : 'badge bg-warning-subtle text-warning-emphasis border border-warning-subtle rounded-pill px-3 py-1';
            verifyBadge.innerHTML = `<i class="bi bi-shield-check me-1"></i> ${(state.myProfile.verificationStatus || 'verified').toUpperCase()}`;
        }

        const setInput = (id, val) => {
            const el = document.getElementById(id);
            if (el && document.activeElement !== el) {
                el.value = val ?? '';
            }
        };

        setInput('blProfFullName', state.myProfile.fullName);
        setInput('blProfPhone', state.myProfile.phone);
        setInput('blProfCity', state.myProfile.city);
        setInput('blProfOrg', state.myProfile.organization);

        const consentEl = document.getElementById('blProfDpdpConsent');
        if (consentEl) consentEl.checked = Boolean(state.myProfile.dpdpConsent);
    };

    const renderAdminConsole = () => {
        const queueEl = document.getElementById('blAdminRequestQueue');
        const donorsEl = document.getElementById('blAdminDonorRegistry');
        const logsEl = document.getElementById('blAdminAuditLogs');
        const queueBadge = document.getElementById('adminQueueBadge');

        const pendingCount = state.requests.filter((r) => !r.verified || r.status === 'pending_verification').length;
        if (queueBadge) queueBadge.textContent = `${pendingCount} Pending`;

        if (queueEl) {
            queueEl.innerHTML = state.requests.map((r) => `
                <div class="p-3 rounded-4 bg-light border d-flex flex-wrap justify-content-between align-items-center gap-2">
                    <div>
                        <div class="d-flex align-items-center gap-2 mb-1">
                            <span class="badge bg-danger text-white rounded-pill px-2 py-1 fw-bold">${escapeHtml(r.bloodGroup)} (${r.unitsRequired}U)</span>
                            <span class="fw-bold small text-dark">${escapeHtml(r.hospitalName)}</span>
                        </div>
                        <div class="text-muted" style="font-size: 0.78rem;">
                            Patient: ${escapeHtml(r.patientName)} · Ward: ${escapeHtml(r.wardNumber)} · Phone: ${escapeHtml(r.requesterPhone)}
                        </div>
                    </div>
                    ${r.verified ? `
                        <span class="badge bg-success-subtle text-success border border-success-subtle rounded-pill px-3 py-2 fw-bold">
                            <i class="bi bi-check2-circle me-1"></i> Verified
                        </span>
                    ` : `
                        <button type="button" class="btn btn-success btn-sm rounded-pill px-3 fw-bold" onclick="window.BloodLink.verifyRequest('${escapeHtml(r.id)}')">
                            <i class="bi bi-shield-check me-1"></i> Approve &amp; Dispatch FCM
                        </button>
                    `}
                </div>
            `).join('');
        }

        if (donorsEl) {
            donorsEl.innerHTML = state.networkDonors.map((d) => `
                <div class="p-3 rounded-4 bg-light border d-flex flex-wrap justify-content-between align-items-center gap-2">
                    <div class="d-flex align-items-center gap-3">
                        <span class="badge-blood">${escapeHtml(d.bloodGroup)}</span>
                        <div>
                            <div class="fw-bold small text-dark d-flex align-items-center gap-2">
                                <span>${escapeHtml(d.fullName)}</span>
                                ${d.lastDonationDaysAgo < 90 ? `
                                    <span class="badge bg-warning-subtle text-warning-emphasis rounded-pill px-2 py-0" style="font-size: 0.7rem;">
                                        Cooldown (${d.lastDonationDaysAgo}d)
                                    </span>
                                ` : ''}
                            </div>
                            <div class="text-muted" style="font-size: 0.76rem;">
                                ${escapeHtml(d.area)}, ${escapeHtml(d.city)} · Radius ${d.preferredRadiusKm}km
                            </div>
                        </div>
                    </div>
                    <button type="button"
                            class="btn btn-sm rounded-pill px-3 fw-bold ${d.verificationStatus === 'verified' ? 'btn-outline-success' : 'btn-outline-warning text-dark'}"
                            onclick="window.BloodLink.toggleDonorVerify('${escapeHtml(d.id)}')">
                        ${d.verificationStatus === 'verified' ? '✓ Verified Donor' : 'Verify Blood Group'}
                    </button>
                </div>
            `).join('');
        }

        if (logsEl) {
            logsEl.innerHTML = state.auditLogs.map((log) => {
                const timeStr = log.timestampMs
                    ? new Date(log.timestampMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                    : '';
                return `
                    <div class="bl-audit-item d-flex flex-wrap justify-content-between align-items-center gap-2">
                        <div class="d-flex flex-wrap align-items-center gap-2">
                            <span class="badge bg-danger-subtle text-danger border border-danger-subtle rounded-pill px-2 py-1 fw-bold" style="font-size: 0.7rem;">
                                ${escapeHtml(log.action)}
                            </span>
                            <strong class="text-dark">${escapeHtml(log.actor)}:</strong>
                            <span class="text-muted">${escapeHtml(log.detail)}</span>
                        </div>
                        <span class="text-muted small">${escapeHtml(timeStr)}</span>
                    </div>
                `;
            }).join('');
        }
    };

    const openFcmModal = (req) => {
        const modalEl = document.getElementById('fcmEmergencyModal');
        const bodyEl = document.getElementById('fcmModalBody');
        if (!modalEl || !bodyEl || !req) return;

        const pending = Math.max(
            (req.matchingDonorsCount || 120) - (req.acceptedCount || 0) - (req.declinedCount || 0),
            0
        );

        bodyEl.innerHTML = `
            <div class="d-flex justify-content-between align-items-center mb-3">
                <span class="small fw-bold text-danger text-uppercase">Simultaneous Emergency Alert</span>
                <span class="badge bg-light text-dark border rounded-pill px-3 py-1">${req.distanceKm || 3.2} km away</span>
            </div>

            <div class="d-flex align-items-center gap-3 mb-4">
                <div class="bl-blood-tile" style="width: 78px; height: 78px;">
                    <span class="bl-blood-tile-group">${escapeHtml(req.bloodGroup)}</span>
                    <span class="bl-blood-tile-units">${req.unitsRequired} Units</span>
                </div>
                <div>
                    <h5 class="fw-bold text-dark mb-1">${escapeHtml(req.hospitalName)}</h5>
                    <p class="small text-muted mb-1">
                        <i class="bi bi-geo-alt-fill text-danger me-1"></i> ${escapeHtml(req.hospitalArea)}
                    </p>
                    <span class="badge bg-warning-subtle text-warning-emphasis rounded-pill px-2 py-1 fw-semibold">
                        ${escapeHtml(req.urgency)}
                    </span>
                </div>
            </div>

            <div class="p-3 rounded-4 bg-light border mb-3 d-flex align-items-start gap-2">
                <i class="bi bi-lock-fill text-success mt-1"></i>
                <div class="small text-muted" style="line-height: 1.45;">
                    <strong class="text-dark">DPDP Privacy Shield Active:</strong>
                    Patient name, ICU ward, and room number are hidden in public push previews and unlock immediately once you accept the assignment.
                </div>
            </div>

            <div class="row g-2 text-center mb-4">
                <div class="col-4">
                    <div class="p-2 rounded-3 bg-light border">
                        <div class="fw-bold text-dark">${req.matchingDonorsCount || 120}</div>
                        <div class="text-muted" style="font-size: 0.72rem;">Matched</div>
                    </div>
                </div>
                <div class="col-4">
                    <div class="p-2 rounded-3 bg-light border">
                        <div class="fw-bold text-success">${req.acceptedCount || 0}</div>
                        <div class="text-muted" style="font-size: 0.72rem;">Accepted</div>
                    </div>
                </div>
                <div class="col-4">
                    <div class="p-2 rounded-3 bg-light border">
                        <div class="fw-bold text-warning-emphasis">${pending}</div>
                        <div class="text-muted" style="font-size: 0.72rem;">Pending</div>
                    </div>
                </div>
            </div>

            <div class="d-flex gap-2">
                <button type="button" class="btn btn-outline-secondary rounded-pill flex-fill fw-semibold" id="fcmBtnDecline">
                    Decline Alert
                </button>
                <button type="button" class="btn btn-danger rounded-pill flex-grow-1 fw-bold shadow-sm" id="fcmBtnAccept">
                    <i class="bi bi-check-circle-fill me-1"></i> Accept &amp; Unlock Ward Details
                </button>
            </div>
        `;

        fcmModalInstance = bootstrap.Modal.getOrCreateInstance(modalEl);
        fcmModalInstance.show();

        document.getElementById('fcmBtnDecline')?.addEventListener('click', () => {
            fcmModalInstance.hide();
            declineRequest(req.id);
        });

        document.getElementById('fcmBtnAccept')?.addEventListener('click', () => {
            fcmModalInstance.hide();
            acceptRequest(req.id);
        });
    };

    const handleCreateEmergencyRequest = async (e) => {
        e.preventDefault();
        const patientName = document.getElementById('blReqPatientName')?.value?.trim();
        const wardNumber = document.getElementById('blReqWardNumber')?.value?.trim();

        if (!patientName || !wardNumber) {
            notifyToast('Please enter the patient name and hospital ward/room number.', 'danger');
            return;
        }

        const payload = {
            bloodGroup: state.createBloodGroup,
            unitsRequired: Number(document.getElementById('blReqUnits')?.value || 2),
            urgency: document.getElementById('blReqUrgency')?.value || 'Critical Emergency (Within 2 Hrs)',
            hospitalId: document.getElementById('blReqHospital')?.value || 'hosp_apollo_jh',
            requesterName: document.getElementById('blReqRequesterName')?.value?.trim() || 'Attendant / Family Member',
            requesterPhone: document.getElementById('blReqRequesterPhone')?.value?.trim() || '+91 98490 11223',
            patientName,
            wardNumber,
            roomNumber: document.getElementById('blReqRoomNumber')?.value?.trim() || 'ICU-02',
            medicalReason: document.getElementById('blReqMedicalReason')?.value?.trim() || 'Emergency Surgical Blood Requirement',
            autoVerifyAsVolunteer: Boolean(document.getElementById('blReqAutoVerify')?.checked)
        };

        try {
            const { response, data } = await blFetch('/api/donors/network/requests', {
                method: 'POST',
                body: JSON.stringify(payload)
            });

            if (!response.ok || !data.success) {
                notifyToast(data.message || 'Failed to broadcast emergency request.', 'danger');
                return;
            }

            document.getElementById('blReqPatientName').value = '';
            document.getElementById('blReqWardNumber').value = '';
            document.getElementById('blReqRoomNumber').value = '';
            document.getElementById('blReqMedicalReason').value = '';

            await refreshState(true);
            switchTab('feed');

            if (payload.autoVerifyAsVolunteer && data.data) {
                openFcmModal(data.data);
                notifyToast(data.message, 'success');
            } else {
                notifyToast('Request queued for Hospital/Admin verification.', 'warning');
            }
        } catch (err) {
            console.error('Create emergency request error:', err);
            notifyToast('Network error broadcasting blood request.', 'danger');
        }
    };

    const acceptRequest = async (requestId) => {
        try {
            const { response, data } = await blFetch(`/api/donors/network/requests/${encodeURIComponent(requestId)}/accept`, {
                method: 'POST'
            });

            if (!response.ok || !data.success) {
                notifyToast(data.message || 'Unable to accept request.', 'danger');
                return;
            }

            await refreshState(true);
            switchTab('tracking');
            notifyToast(data.message || 'Assignment Confirmed & Ward Unlocked!', 'success');
        } catch (err) {
            console.error('Accept request error:', err);
            notifyToast('Network error accepting emergency request.', 'danger');
        }
    };

    const declineRequest = async (requestId) => {
        if (!state.declinedIds.includes(requestId)) {
            state.declinedIds.push(requestId);
        }
        renderEmergencyFeed();

        try {
            await blFetch(`/api/donors/network/requests/${encodeURIComponent(requestId)}/decline`, {
                method: 'POST'
            });
            await refreshState(true);
            notifyToast('Response recorded (Declined). Escalating to next nearest donors.', 'warning');
        } catch (err) {
            console.error('Decline error:', err);
        }
    };

    const verifyRequest = async (requestId) => {
        try {
            const { response, data } = await blFetch(`/api/donors/network/requests/${encodeURIComponent(requestId)}/verify`, {
                method: 'POST'
            });
            if (!response.ok || !data.success) {
                notifyToast(data.message || 'Verification failed.', 'danger');
                return;
            }
            await refreshState(true);
            notifyToast(data.message || 'Request Verified & FCM Dispatched!', 'success');
        } catch (err) {
            console.error('Verify error:', err);
        }
    };

    const advanceStage = async (assignmentId, nextStatus) => {
        try {
            const { response, data } = await blFetch(`/api/donors/network/assignments/${encodeURIComponent(assignmentId)}/stage`, {
                method: 'PUT',
                body: JSON.stringify({ nextStatus })
            });
            if (!response.ok || !data.success) {
                notifyToast(data.message || 'Could not update journey stage.', 'danger');
                return;
            }
            await refreshState(true);
            notifyToast(data.message, 'success');
        } catch (err) {
            console.error('Stage update error:', err);
        }
    };

    const toggleGpsConsent = async (assignmentId) => {
        try {
            const { response, data } = await blFetch(`/api/donors/network/assignments/${encodeURIComponent(assignmentId)}/consent`, {
                method: 'PUT'
            });
            if (response.ok && data.success) {
                await refreshState(true);
                notifyToast(data.message, 'success');
            }
        } catch (err) {
            console.error('Consent toggle error:', err);
        }
    };

    const updateProfile = async (patch) => {
        state.myProfile = { ...state.myProfile, ...patch };
        renderKPIs();
        renderReadinessCard();
        renderProfileForm();

        try {
            const { response, data } = await blFetch('/api/donors/network/profile', {
                method: 'PUT',
                body: JSON.stringify(state.myProfile)
            });
            if (response.ok && data.success) {
                await refreshState(true);
                notifyToast(data.message || 'Donor profile synced.', 'success');
            }
        } catch (err) {
            console.error('Update profile error:', err);
        }
    };

    const toggleDonorVerify = async (donorId) => {
        try {
            const { response, data } = await blFetch(`/api/donors/network/donors/${encodeURIComponent(donorId)}/verify`, {
                method: 'PUT'
            });
            if (response.ok && data.success) {
                await refreshState(true);
                notifyToast(data.message || 'Donor verification updated.', 'success');
            }
        } catch (err) {
            console.error('Verify donor error:', err);
        }
    };

    return {
        init,
        refreshState,
        switchRole,
        switchTab,
        acceptRequest,
        declineRequest,
        verifyRequest,
        advanceStage,
        toggleGpsConsent,
        updateProfile,
        toggleDonorVerify,
        openFcmModal
    };
})();

window.BloodLink = BloodLink;
