/**
 * ============================================================================
 * Medical Care - Local Emergency Resource Finder (ES6)
 * Interactive Leaflet Map + Low-Bandwidth Sector Radar Fallback + Crowdsourcing
 * ============================================================================
 */

(function () {
    'use strict';

    const escapeHtml = (val) =>
        String(val ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');

    const notify = (msg, type = 'success') => {
        if (typeof window.showToast === 'function') {
            window.showToast(msg, type);
        }
    };

    const CATEGORY_META = {
        shelter: { label: 'Shelter', icon: 'bi-house-heart-fill', badge: 'bg-primary-subtle text-primary border-primary-subtle', color: '#2563eb' },
        water:   { label: 'Water & Food', icon: 'bi-droplet-fill', badge: 'bg-info-subtle text-info border-info-subtle', color: '#0d9488' },
        medical: { label: 'Medical Help', icon: 'bi-bandaid-fill', badge: 'bg-danger-subtle text-danger border-danger-subtle', color: '#ef4444' },
        power:   { label: 'Power / Charging', icon: 'bi-lightning-charge-fill', badge: 'bg-warning-subtle text-warning-emphasis border-warning-subtle', color: '#f59e0b' }
    };

    const STATUS_META = {
        open:    { label: 'OPEN NOW', badge: 'bg-success-subtle text-success border-success-subtle' },
        limited: { label: 'LIMITED', badge: 'bg-warning-subtle text-warning-emphasis border-warning-subtle' },
        closed:  { label: 'FULL / CLOSED', badge: 'bg-secondary-subtle text-secondary' }
    };

    const state = {
        allResources: [],
        category: 'all',
        status: 'all',
        search: '',
        userLat: null,
        userLng: null,
        selectedId: null,
        radarMode: false
    };

    let mapInstance = null;
    let markersLayer = null;
    let addModalInstance = null;

    const initMap = () => {
        const mapEl = document.getElementById('emergencyLeafletMap');
        if (!mapEl || typeof window.L === 'undefined') {
            enableRadarFallback(true);
            return;
        }

        try {
            mapInstance = window.L.map(mapEl).setView([17.4326, 78.448], 12);
            const tiles = window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '&copy; OpenStreetMap contributors',
                maxZoom: 19
            });
            tiles.on('tileerror', () => {
                // Keep functional markers or allow switching smoothly if tiles fail offline
            });
            tiles.addTo(mapInstance);
            markersLayer = window.L.layerGroup().addTo(mapInstance);
        } catch (err) {
            enableRadarFallback(true);
        }
    };

    const enableRadarFallback = (forceRadar) => {
        state.radarMode = forceRadar;
        const leafEl = document.getElementById('emergencyLeafletMap');
        const radarEl = document.getElementById('emergencyRadarFallback');
        const toggleBtn = document.getElementById('btnToggleMapMode');

        if (leafEl && radarEl) {
            leafEl.classList.toggle('d-none', state.radarMode);
            radarEl.classList.toggle('d-none', !state.radarMode);
        }

        if (toggleBtn) {
            toggleBtn.innerHTML = state.radarMode
                ? '<i class="bi bi-map me-1"></i> Street Map'
                : '<i class="bi bi-radar me-1"></i> Sector Radar';
        }

        if (!state.radarMode && mapInstance) {
            setTimeout(() => mapInstance.invalidateSize(), 120);
        }
        renderRadarPins();
    };

    const loadResources = async () => {
        try {
            const params = new URLSearchParams();
            if (state.category !== 'all') params.append('category', state.category);
            if (state.status !== 'all') params.append('status', state.status);
            if (state.search.trim()) params.append('search', state.search.trim());
            if (state.userLat && state.userLng) {
                params.append('lat', state.userLat);
                params.append('lng', state.userLng);
            }

            const res = await fetch(`/api/emergency/resources?${params.toString()}`);
            const data = await res.json();
            if (!res.ok || !data.success) return;

            state.allResources = data.data || [];
            renderAll();
        } catch (err) {
            console.error('Emergency resources fetch error:', err);
        }
    };

    const renderAll = () => {
        renderKPIs();
        renderMapPins();
        renderRadarPins();
        renderResourceList();
    };

    const renderKPIs = () => {
        // Fetch unfiltered counts from current list if unfiltered, or compute cleanly
        const countCat = (c) => state.allResources.filter((r) => r.category === c).length;
        const setTxt = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.textContent = val;
        };
        setTxt('kpiShelters', countCat('shelter'));
        setTxt('kpiWater', countCat('water'));
        setTxt('kpiMedical', countCat('medical'));
        setTxt('kpiPower', countCat('power'));
    };

    const renderMapPins = () => {
        if (!mapInstance || !markersLayer || typeof window.L === 'undefined') return;
        markersLayer.clearLayers();

        state.allResources.forEach((r) => {
            const cat = CATEGORY_META[r.category] || CATEGORY_META.shelter;
            const marker = window.L.circleMarker([r.lat, r.lng], {
                radius: r.id === state.selectedId ? 12 : 9,
                fillColor: cat.color,
                color: '#ffffff',
                weight: 3,
                opacity: 1,
                fillOpacity: 0.95
            });

            marker.bindPopup(`
                <div style="min-width: 190px; font-family: Lato, sans-serif;">
                    <strong style="font-size: 0.9rem;">${escapeHtml(r.name)}</strong><br>
                    <span style="font-size: 0.78rem; color: #475569;">${escapeHtml(r.area)}</span><br>
                    <span style="font-size: 0.78rem; font-weight: 700; color: ${cat.color};">${escapeHtml(cat.label)} · ${escapeHtml(r.capacityInfo)}</span>
                </div>
            `);

            marker.on('click', () => selectResource(r.id));
            marker.addTo(markersLayer);
        });
    };

    const renderRadarPins = () => {
        const layer = document.getElementById('erRadarPinsLayer');
        if (!layer) return;

        if (state.allResources.length === 0) {
            layer.innerHTML = '';
            return;
        }

        const lats = state.allResources.map((r) => r.lat);
        const lngs = state.allResources.map((r) => r.lng);
        const minLat = Math.min(...lats) - 0.012;
        const maxLat = Math.max(...lats) + 0.012;
        const minLng = Math.min(...lngs) - 0.012;
        const maxLng = Math.max(...lngs) + 0.012;

        layer.innerHTML = state.allResources.map((r) => {
            const xPct = Math.max(12, Math.min(88, ((r.lng - minLng) / (maxLng - minLng || 0.05)) * 100));
            const yPct = Math.max(14, Math.min(86, 100 - ((r.lat - minLat) / (maxLat - minLat || 0.05)) * 100));
            const cat = CATEGORY_META[r.category] || CATEGORY_META.shelter;

            return `
                <button type="button"
                        class="er-radar-pin er-pin-${escapeHtml(r.category)} ${r.id === state.selectedId ? 'is-selected' : ''}"
                        style="left: ${xPct.toFixed(1)}%; top: ${yPct.toFixed(1)}%;"
                        onclick="window.EmergencyFinder.selectResource('${escapeHtml(r.id)}')">
                    <i class="bi ${cat.icon}"></i>
                    <span>${escapeHtml(cat.label)}</span>
                </button>
            `;
        }).join('');
    };

    const selectResource = (id) => {
        state.selectedId = id;
        const target = state.allResources.find((r) => r.id === id);
        if (!target) return;

        if (mapInstance && !state.radarMode) {
            mapInstance.flyTo([target.lat, target.lng], 14, { duration: 0.6 });
        }

        const banner = document.getElementById('erSelectedPinBanner');
        if (banner) {
            const cat = CATEGORY_META[target.category] || CATEGORY_META.shelter;
            const st = STATUS_META[target.status] || STATUS_META.open;
            banner.classList.remove('d-none');
            banner.innerHTML = `
                <div class="d-flex flex-wrap justify-content-between align-items-start gap-2">
                    <div>
                        <span class="badge border rounded-pill px-2 py-0 ${cat.badge} me-1">${cat.label}</span>
                        <span class="badge border rounded-pill px-2 py-0 ${st.badge}">${st.label}</span>
                        <div class="fw-bold text-dark mt-1">${escapeHtml(target.name)}</div>
                        <div class="small text-muted">${escapeHtml(target.address)} · <strong>${escapeHtml(target.capacityInfo)}</strong></div>
                    </div>
                    <a href="https://www.google.com/maps/dir/?api=1&destination=${target.lat},${target.lng}"
                       target="_blank" rel="noreferrer"
                       class="btn btn-sm btn-primary rounded-pill px-3 fw-bold">
                        <i class="bi bi-sign-turn-right-fill me-1"></i> Directions
                    </a>
                </div>
            `;
        }

        renderMapPins();
        renderRadarPins();
        renderResourceList();
    };

    const formatRelativeTime = (ts) => {
        if (!ts) return 'Just now';
        const mins = Math.max(1, Math.round((Date.now() - ts) / 60000));
        if (mins < 60) return `${mins}m ago`;
        const hrs = Math.round(mins / 60);
        return `${hrs}h ago`;
    };

    const renderResourceList = () => {
        const container = document.getElementById('erResourceList');
        if (!container) return;

        if (state.allResources.length === 0) {
            container.innerHTML = `
                <div class="custom-card p-5 text-center">
                    <i class="bi bi-geo-alt fs-1 text-muted d-block mb-2"></i>
                    <h5 class="fw-bold mb-1">No Matching Resources Found</h5>
                    <p class="text-muted small mb-3">Try clearing filters or crowdsource a new shelter/water point.</p>
                    <button type="button" class="btn btn-danger btn-sm rounded-pill px-3 fw-bold" onclick="document.getElementById('btnOpenAddResource').click()">
                        <i class="bi bi-plus-circle me-1"></i> Add Relief Point
                    </button>
                </div>
            `;
            return;
        }

        container.innerHTML = state.allResources.map((r) => {
            const cat = CATEGORY_META[r.category] || CATEGORY_META.shelter;
            const st = STATUS_META[r.status] || STATUS_META.open;
            const suppliesHtml = (r.supplies || [])
                .map((s) => `<span class="badge bg-light text-dark border rounded-pill px-2 py-1 fw-semibold" style="font-size: 0.72rem;">${escapeHtml(s)}</span>`)
                .join('');

            return `
                <div class="er-resource-card ${r.id === state.selectedId ? 'is-selected' : ''}" onclick="window.EmergencyFinder.selectResource('${escapeHtml(r.id)}')" style="cursor: pointer;">
                    <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
                        <div class="d-flex flex-wrap align-items-center gap-2">
                            <span class="badge border rounded-pill px-3 py-1 fw-bold ${cat.badge}">
                                <i class="bi ${cat.icon} me-1"></i> ${cat.label}
                            </span>
                            <span class="badge border rounded-pill px-3 py-1 fw-bold ${st.badge}">
                                ${st.label}
                            </span>
                            ${r.distanceKm !== undefined ? `
                                <span class="badge bg-primary-subtle text-primary rounded-pill px-2 py-1 fw-bold">${r.distanceKm} km away</span>
                            ` : ''}
                        </div>
                        <span class="text-muted small fw-semibold">
                            <i class="bi bi-patch-check-fill text-success me-1"></i> ${r.confirmations || 1} verified · ${formatRelativeTime(r.lastVerifiedMs)}
                        </span>
                    </div>

                    <h5 class="fw-bold text-dark mb-1">${escapeHtml(r.name)}</h5>
                    <p class="small text-muted mb-2">
                        <i class="bi bi-geo-alt-fill text-danger me-1"></i> ${escapeHtml(r.address)} · <strong class="text-dark">${escapeHtml(r.capacityInfo)}</strong>
                    </p>
                    ${r.notes ? `<p class="small text-secondary mb-2">${escapeHtml(r.notes)}</p>` : ''}

                    <div class="d-flex flex-wrap gap-1 mb-3">${suppliesHtml}</div>

                    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 pt-2 border-top" onclick="event.stopPropagation()">
                        <div class="d-flex flex-wrap gap-1">
                            <button type="button" class="btn btn-outline-success btn-sm rounded-pill px-2 py-1 fw-bold" style="font-size: 0.74rem;"
                                    onclick="window.EmergencyFinder.verifyResource('${escapeHtml(r.id)}', 'confirm_open')">
                                <i class="bi bi-hand-thumbs-up-fill me-1"></i> Confirm Open
                            </button>
                            <button type="button" class="btn btn-outline-warning text-dark btn-sm rounded-pill px-2 py-1 fw-bold" style="font-size: 0.74rem;"
                                    onclick="window.EmergencyFinder.verifyResource('${escapeHtml(r.id)}', 'report_limited')">
                                Limited
                            </button>
                            <button type="button" class="btn btn-outline-secondary btn-sm rounded-pill px-2 py-1 fw-bold" style="font-size: 0.74rem;"
                                    onclick="window.EmergencyFinder.verifyResource('${escapeHtml(r.id)}', 'mark_closed')">
                                Full
                            </button>
                        </div>

                        <div class="d-flex gap-2">
                            <a href="tel:${escapeHtml(r.phone)}" class="btn btn-light border btn-sm rounded-pill px-3 py-1 fw-bold">
                                <i class="bi bi-telephone-fill text-primary"></i> ${escapeHtml(r.phone)}
                            </a>
                            <a href="https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lng}" target="_blank" rel="noreferrer"
                               class="btn btn-primary btn-sm rounded-pill px-3 py-1 fw-bold">
                                <i class="bi bi-compass-fill"></i> Map
                            </a>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    };

    const verifyResource = async (id, action) => {
        try {
            const res = await fetch(`/api/emergency/resources/${encodeURIComponent(id)}/verify`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action })
            });
            const data = await res.json();
            if (res.ok && data.success) {
                notify(data.message, 'success');
                await loadResources();
            }
        } catch (err) {
            notify('Could not update community verification.', 'danger');
        }
    };

    const handleCreateResource = async (e) => {
        e.preventDefault();
        const payload = {
            name: document.getElementById('resName').value.trim(),
            category: document.getElementById('resCategory').value,
            area: document.getElementById('resArea').value.trim(),
            status: document.getElementById('resStatus').value,
            address: document.getElementById('resAddress').value.trim(),
            capacityInfo: document.getElementById('resCapacity').value.trim(),
            phone: document.getElementById('resPhone').value.trim(),
            supplies: document.getElementById('resSupplies').value.trim(),
            lat: document.getElementById('resLat').value,
            lng: document.getElementById('resLng').value,
            notes: document.getElementById('resNotes').value.trim()
        };

        try {
            const headers = { 'Content-Type': 'application/json' };
            const token = window.Auth?.getToken?.();
            if (token) headers['Authorization'] = `Bearer ${token}`;

            const res = await fetch('/api/emergency/resources', {
                method: 'POST',
                headers,
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                notify(data.message || 'Could not publish resource.', 'danger');
                return;
            }

            addModalInstance?.hide();
            document.getElementById('addResourceForm').reset();
            notify(data.message, 'success');
            await loadResources();
            if (data.data?.id) selectResource(data.data.id);
        } catch (err) {
            notify('Network error publishing emergency resource.', 'danger');
        }
    };

    const requestUserGps = (fillModalInputs = false) => {
        if (!navigator.geolocation) {
            notify('Geolocation not supported in this browser.', 'warning');
            return;
        }
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const { latitude, longitude } = pos.coords;
                if (fillModalInputs) {
                    document.getElementById('resLat').value = latitude.toFixed(5);
                    document.getElementById('resLng').value = longitude.toFixed(5);
                    notify('Current GPS coordinates filled!', 'success');
                } else {
                    state.userLat = latitude;
                    state.userLng = longitude;
                    const lbl = document.getElementById('erGpsStatusLabel');
                    if (lbl) {
                        lbl.innerHTML = `<i class="bi bi-crosshair text-success me-1"></i> Sorted by distance from your GPS (${latitude.toFixed(3)}, ${longitude.toFixed(3)})`;
                    }
                    loadResources();
                    notify('Sorted relief centers closest to your GPS!', 'success');
                }
            },
            () => {
                notify('Location permission denied — showing Hyderabad relief grid.', 'warning');
            },
            { timeout: 6000 }
        );
    };

    document.addEventListener('DOMContentLoaded', () => {
        initMap();

        const modalEl = document.getElementById('addEmergencyResourceModal');
        if (modalEl && window.bootstrap) {
            addModalInstance = bootstrap.Modal.getOrCreateInstance(modalEl);
        }

        document.getElementById('btnOpenAddResource')?.addEventListener('click', () => {
            addModalInstance?.show();
        });

        document.getElementById('btnToggleMapMode')?.addEventListener('click', () => {
            enableRadarFallback(!state.radarMode);
        });

        document.getElementById('btnUseMyGps')?.addEventListener('click', () => requestUserGps(false));
        document.getElementById('btnFillModalGps')?.addEventListener('click', () => requestUserGps(true));

        document.querySelectorAll('#erCategoryFilters .tool-chip-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('#erCategoryFilters .tool-chip-btn').forEach((b) => b.classList.remove('active'));
                btn.classList.add('active');
                state.category = btn.dataset.cat;
                loadResources();
            });
        });

        document.getElementById('erStatusFilter')?.addEventListener('change', (e) => {
            state.status = e.target.value;
            loadResources();
        });

        document.getElementById('erSearchInput')?.addEventListener('input', (e) => {
            state.search = e.target.value;
            loadResources();
        });

        document.getElementById('addResourceForm')?.addEventListener('submit', handleCreateResource);

        loadResources();
    });

    window.EmergencyFinder = {
        selectResource,
        verifyResource
    };
})();
