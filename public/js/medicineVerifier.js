/**
 * ============================================================================
 * Medical Care - Medicine Authenticity Verifier Module (ES6)
 * Camera QR/Barcode Scanner, Strip Photo Upload, Batch Check & Plain Guide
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

    let mediaStream = null;
    let scanTimer = null;
    let lastResult = null;

    const getBarcodeDetector = () => {
        if ('BarcodeDetector' in window) {
            try {
                return new window.BarcodeDetector({
                    formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'data_matrix', 'upc_a']
                });
            } catch (e) {
                return new window.BarcodeDetector();
            }
        }
        return null;
    };

    const parseScannedText = (rawValue) => {
        const text = String(rawValue || '').trim();
        const batchInput = document.getElementById('verifyBatchCode');
        const nameInput = document.getElementById('verifyMedicineName');
        const barcodeInput = document.getElementById('verifyBarcodeData');
        const expiryInput = document.getElementById('verifyExpiryDate');

        if (barcodeInput) barcodeInput.value = text;

        // Try parsing key/value or GS1 patterns if QR contains structured text
        const batchMatch = text.match(/(?:batch|lot|bn)[:=\s-]*([A-Z0-9-]{4,16})/i);
        const expMatch = text.match(/(?:exp|expiry)[:=\s-]*(\d{4}[-/]\d{2}|\d{2}[-/]\d{4})/i);
        if (batchMatch && batchInput) batchInput.value = batchMatch[1].toUpperCase();
        else if (batchInput && /^[A-Z0-9-]{4,14}$/i.test(text)) batchInput.value = text.toUpperCase();

        if (expMatch && expiryInput) expiryInput.value = expMatch[1];
        if (nameInput && !nameInput.value.trim() && text.length > 2 && !/^\d+$/.test(text)) {
            nameInput.value = text.slice(0, 60);
        }
    };

    const stopCamera = () => {
        if (scanTimer) {
            clearInterval(scanTimer);
            scanTimer = null;
        }
        if (mediaStream) {
            mediaStream.getTracks().forEach((t) => t.stop());
            mediaStream = null;
        }

        const video = document.getElementById('cameraVideo');
        const reticle = document.getElementById('scannerReticle');
        const laser = document.getElementById('scannerLaser');
        const placeholder = document.getElementById('scannerPlaceholder');
        const startBtn = document.getElementById('btnStartCamera');
        const stopBtn = document.getElementById('btnStopCamera');

        if (video) {
            video.srcObject = null;
            video.classList.add('d-none');
        }
        reticle?.classList.add('d-none');
        laser?.classList.add('d-none');
        if (document.getElementById('uploadedStripPreview')?.classList.contains('d-none')) {
            placeholder?.classList.remove('d-none');
        }
        startBtn?.classList.remove('d-none');
        stopBtn?.classList.add('d-none');
    };

    const startCamera = async () => {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            notify('Camera access requires HTTPS or localhost. You can upload a photo or use batch presets.', 'warning');
            return;
        }

        try {
            mediaStream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: 'environment' } },
                audio: false
            });

            const video = document.getElementById('cameraVideo');
            const previewImg = document.getElementById('uploadedStripPreview');
            const reticle = document.getElementById('scannerReticle');
            const laser = document.getElementById('scannerLaser');
            const placeholder = document.getElementById('scannerPlaceholder');

            previewImg?.classList.add('d-none');
            placeholder?.classList.add('d-none');
            video.srcObject = mediaStream;
            video.classList.remove('d-none');
            reticle?.classList.remove('d-none');
            laser?.classList.remove('d-none');

            document.getElementById('btnStartCamera')?.classList.add('d-none');
            document.getElementById('btnStopCamera')?.classList.remove('d-none');

            const detector = getBarcodeDetector();
            if (detector) {
                scanTimer = setInterval(async () => {
                    if (!video || video.readyState < 2) return;
                    try {
                        const codes = await detector.detect(video);
                        if (codes && codes.length > 0 && codes[0].rawValue) {
                            const raw = codes[0].rawValue;
                            stopCamera();
                            document.getElementById('verifyScanSource').value = 'Live Camera QR/Barcode';
                            parseScannedText(raw);
                            notify(`Detected code: ${raw}`, 'success');
                            await submitVerification();
                        }
                    } catch (err) {
                        // Frame detect skip
                    }
                }, 450);
            } else {
                notify('Camera active. Enter batch/name below or upload a photo if your browser lacks native BarcodeDetector.', 'info');
            }
        } catch (err) {
            notify('Camera permission denied or unavailable. Upload a strip photo or use manual/preset verification.', 'warning');
        }
    };

    const handleImageFile = async (file) => {
        if (!file || !file.type.startsWith('image/')) {
            notify('Please upload a valid medicine strip or box image.', 'danger');
            return;
        }

        stopCamera();
        const previewImg = document.getElementById('uploadedStripPreview');
        const placeholder = document.getElementById('scannerPlaceholder');
        const reader = new FileReader();

        reader.onload = async (ev) => {
            if (previewImg) {
                previewImg.src = ev.target.result;
                previewImg.classList.remove('d-none');
            }
            placeholder?.classList.add('d-none');
            document.getElementById('verifyScanSource').value = `Strip Photo (${file.name})`;

            // Attempt BarcodeDetector on uploaded image
            const detector = getBarcodeDetector();
            if (detector && previewImg) {
                try {
                    await previewImg.decode();
                    const codes = await detector.detect(previewImg);
                    if (codes && codes.length > 0 && codes[0].rawValue) {
                        parseScannedText(codes[0].rawValue);
                        notify(`Barcode extracted from image: ${codes[0].rawValue}`, 'success');
                        await submitVerification();
                        return;
                    }
                } catch (e) {
                    // Fallback to filename hints or user confirmation
                }
            }

            // Helpful hint extraction from filename (e.g. dolo-650-strip.jpg)
            const lowerName = file.name.toLowerCase();
            const nameInput = document.getElementById('verifyMedicineName');
            if (nameInput && !nameInput.value.trim()) {
                if (lowerName.includes('dolo')) nameInput.value = 'Dolo-650';
                else if (lowerName.includes('augmentin')) nameInput.value = 'Augmentin 625 Duo';
                else if (lowerName.includes('pan')) nameInput.value = 'Pan-D Capsule';
                else if (lowerName.includes('azithral')) nameInput.value = 'Azithral 500';
                else if (lowerName.includes('glycomet')) nameInput.value = 'Glycomet 500 SR';
                else if (lowerName.includes('crocin')) nameInput.value = 'Crocin Advance 500';
            }

            notify('Strip photo loaded! Confirm batch or medicine name below and click Verify.', 'success');
        };

        reader.readAsDataURL(file);
    };

    const loadCatalogAndHistory = async () => {
        try {
            const res = await fetch('/api/medicines/verify/catalog');
            const data = await res.json();
            if (!res.ok || !data.success) return;
            renderRecentScans(data.recentScans || []);
        } catch (err) {
            console.warn('Catalog load error:', err);
        }
    };

    const renderRecentScans = (scans) => {
        const container = document.getElementById('recentScansList');
        if (!container) return;

        if (!scans || scans.length === 0) {
            container.innerHTML = '<div class="text-muted small">No verification scans logged yet.</div>';
            return;
        }

        container.innerHTML = scans.slice(0, 6).map((s) => {
            const statusMap = {
                genuine: { cls: 'bg-success-subtle text-success border-success-subtle', label: 'Genuine' },
                suspect: { cls: 'bg-danger-subtle text-danger border-danger-subtle', label: 'Counterfeit Alert' },
                expired: { cls: 'bg-warning-subtle text-warning-emphasis border-warning-subtle', label: 'Expired' },
                unverified: { cls: 'bg-secondary-subtle text-secondary', label: 'Unverified' }
            };
            const st = statusMap[s.authenticityStatus] || statusMap.unverified;
            return `
                <div class="p-2 px-3 rounded-4 bg-light border d-flex justify-content-between align-items-center gap-2">
                    <div>
                        <div class="fw-bold small text-dark">${escapeHtml(s.medicineName)}</div>
                        <div class="text-muted" style="font-size: 0.74rem;">
                            Batch: ${escapeHtml(s.batchCode)} · ${escapeHtml(s.expiryDate || 'No exp')}
                        </div>
                    </div>
                    <span class="badge border rounded-pill px-2 py-1 ${st.cls}" style="font-size: 0.7rem;">
                        ${st.label}
                    </span>
                </div>
            `;
        }).join('');
    };

    const renderVerificationResult = (r) => {
        lastResult = r;
        document.getElementById('verifyEmptyState')?.classList.add('d-none');
        const box = document.getElementById('verifyResultContent');
        if (!box) return;
        box.classList.remove('d-none');

        const bannerStyles = {
            genuine: {
                bg: 'bg-success-subtle border-success-subtle',
                iconBg: 'bg-success text-white',
                icon: 'bi-patch-check-fill',
                textCls: 'text-success',
                badgeText: 'VERIFIED GENUINE'
            },
            suspect: {
                bg: 'bg-danger-subtle border-danger-subtle',
                iconBg: 'bg-danger text-white',
                icon: 'bi-shield-fill-exclamation',
                textCls: 'text-danger',
                badgeText: 'COUNTERFEIT / RECALLED ALERT'
            },
            expired: {
                bg: 'bg-warning-subtle border-warning-subtle',
                iconBg: 'bg-warning text-dark',
                icon: 'bi-calendar-x-fill',
                textCls: 'text-warning-emphasis',
                badgeText: 'EXPIRED — DO NOT CONSUME'
            },
            unverified: {
                bg: 'bg-light border',
                iconBg: 'bg-secondary text-white',
                icon: 'bi-question-circle-fill',
                textCls: 'text-secondary',
                badgeText: 'BATCH NOT IN REGISTRY'
            }
        };

        const ui = bannerStyles[r.authenticityStatus] || bannerStyles.unverified;
        const expiryBadgeCls =
            r.expiryStatus === 'valid'
                ? 'bg-success-subtle text-success border-success-subtle'
                : r.expiryStatus === 'expired'
                ? 'bg-danger-subtle text-danger border-danger-subtle'
                : 'bg-warning-subtle text-warning-emphasis border-warning-subtle';

        const guide = r.plainLanguageGuide || {};
        const checks = Array.isArray(guide.stripChecks) ? guide.stripChecks : [];

        box.innerHTML = `
            <!-- Verdict Hero Banner -->
            <div class="p-4 rounded-4 border ${ui.bg} mb-4">
                <div class="d-flex flex-wrap align-items-start gap-3">
                    <div class="rounded-4 d-flex align-items-center justify-content-center flex-shrink-0 ${ui.iconBg}" style="width: 54px; height: 54px;">
                        <i class="bi ${ui.icon} fs-3"></i>
                    </div>
                    <div class="flex-grow-1">
                        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-1">
                            <span class="badge bg-white border rounded-pill px-3 py-1 fw-bold ${ui.textCls}">
                                ${ui.badgeText}
                            </span>
                            <span class="badge border rounded-pill px-3 py-1 fw-bold ${expiryBadgeCls}">
                                <i class="bi bi-calendar-check me-1"></i> ${escapeHtml(r.expiryLabel || 'Expiry Unconfirmed')}
                            </span>
                        </div>
                        <h4 class="fw-bold text-dark mb-1">${escapeHtml(r.verdictTitle)}</h4>
                        <p class="small text-dark mb-0">${escapeHtml(r.verdictSummary)}</p>
                    </div>
                </div>
            </div>

            <!-- Medicine Metadata Summary -->
            <div class="row g-2 mb-4">
                <div class="col-sm-6">
                    <div class="p-3 rounded-4 bg-light border h-100">
                        <div class="text-muted text-uppercase fw-bold" style="font-size: 0.7rem;">Medicine &amp; Salt</div>
                        <div class="fw-bold text-dark">${escapeHtml(r.medicineName)}</div>
                        <div class="small text-muted">${escapeHtml(r.genericName)}</div>
                    </div>
                </div>
                <div class="col-sm-6">
                    <div class="p-3 rounded-4 bg-light border h-100">
                        <div class="text-muted text-uppercase fw-bold" style="font-size: 0.7rem;">Manufacturer &amp; Batch</div>
                        <div class="fw-bold text-dark">${escapeHtml(r.manufacturer)}</div>
                        <div class="small text-muted">Batch: <strong>${escapeHtml(r.batchCode)}</strong> · Lic: ${escapeHtml(r.cdscoLicense)}</div>
                    </div>
                </div>
            </div>

            <!-- Plain-Language Usage Instructions -->
            <div class="mb-4">
                <div class="d-flex justify-content-between align-items-center mb-3">
                    <h5 class="fw-bold mb-0"><i class="bi bi-chat-heart-fill text-primary me-2"></i>Plain-Language Usage Guide</h5>
                    <span class="badge bg-primary-subtle text-primary rounded-pill px-3 py-1">${escapeHtml(r.category || 'Patient Guide')}</span>
                </div>
                <div class="row g-3">
                    <div class="col-md-6">
                        <div class="plain-guide-tile">
                            <div class="fw-bold small text-primary mb-1"><i class="bi bi-info-circle-fill me-1"></i> What It Does</div>
                            <p class="small text-dark mb-0">${escapeHtml(guide.whatItDoes)}</p>
                        </div>
                    </div>
                    <div class="col-md-6">
                        <div class="plain-guide-tile">
                            <div class="fw-bold small text-success mb-1"><i class="bi bi-check2-circle me-1"></i> How To Take It</div>
                            <p class="small text-dark mb-0">${escapeHtml(guide.howToTake)}</p>
                        </div>
                    </div>
                    <div class="col-md-6">
                        <div class="plain-guide-tile">
                            <div class="fw-bold small text-dark mb-1"><i class="bi bi-cup-hot-fill text-warning me-1"></i> Food &amp; Timing</div>
                            <p class="small text-dark mb-1">${escapeHtml(guide.foodTiming)}</p>
                            <div class="text-muted" style="font-size: 0.76rem;"><strong>Daily limit:</strong> ${escapeHtml(guide.maxDailyDose)}</div>
                        </div>
                    </div>
                    <div class="col-md-6">
                        <div class="plain-guide-tile">
                            <div class="fw-bold small text-danger mb-1"><i class="bi bi-exclamation-octagon-fill me-1"></i> Avoid Mixing &amp; Warnings</div>
                            <p class="small text-dark mb-1">${escapeHtml(guide.avoidMixing)}</p>
                            <div class="text-muted" style="font-size: 0.76rem;"><strong>Call doctor if:</strong> ${escapeHtml(guide.whenToCallDoctor)}</div>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Physical Strip Inspection Checklist -->
            <div class="p-3 rounded-4 bg-light border mb-4">
                <div class="fw-bold small text-dark mb-2"><i class="bi bi-eye-fill text-primary me-1"></i> Quick Physical Strip Check</div>
                <div class="d-flex flex-column gap-2">
                    ${checks.map((c, idx) => `
                        <label class="d-flex align-items-start gap-2 small text-dark mb-0" style="cursor: pointer;">
                            <input class="form-check-input mt-1 flex-shrink-0" type="checkbox" ${r.authenticityStatus === 'genuine' && idx === 0 ? 'checked' : ''}>
                            <span>${escapeHtml(c)}</span>
                        </label>
                    `).join('')}
                </div>
            </div>

            <!-- Action Row -->
            <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 pt-3 border-top">
                <span class="text-muted" style="font-size: 0.76rem;">
                    Educational safety summary — always follow your doctor’s prescribed dose.
                </span>
                ${r.authenticityStatus === 'genuine' ? `
                    <a href="add.html?medicine=${encodeURIComponent(r.medicineName)}" class="btn btn-warning text-dark btn-sm rounded-pill px-4 fw-bold">
                        <i class="bi bi-alarm-fill me-1"></i> Add to Medicine Reminders
                    </a>
                ` : `
                    <a href="tel:18001803024" class="btn btn-outline-danger btn-sm rounded-pill px-4 fw-bold">
                        <i class="bi bi-telephone-fill me-1"></i> Report to CDSCO (1800-180-3024)
                    </a>
                `}
            </div>
        `;
    };

    const submitVerification = async (e) => {
        if (e) e.preventDefault();

        const medicineName = document.getElementById('verifyMedicineName')?.value?.trim() || '';
        const batchCode = document.getElementById('verifyBatchCode')?.value?.trim() || '';
        const printedExpiry = document.getElementById('verifyExpiryDate')?.value?.trim() || '';
        const barcodeData = document.getElementById('verifyBarcodeData')?.value?.trim() || '';
        const scanSource = document.getElementById('verifyScanSource')?.value || 'Manual / Strip Entry';

        if (!medicineName && !batchCode && !barcodeData) {
            notify('Enter a medicine name, batch code, or pick a sample strip first.', 'warning');
            return;
        }

        try {
            const headers = { 'Content-Type': 'application/json' };
            const token = window.Auth?.getToken?.();
            if (token) headers['Authorization'] = `Bearer ${token}`;

            const res = await fetch('/api/medicines/verify', {
                method: 'POST',
                headers,
                body: JSON.stringify({ medicineName, batchCode, printedExpiry, barcodeData, scanSource })
            });
            const data = await res.json();

            if (!res.ok || !data.success) {
                notify(data.message || 'Verification failed.', 'danger');
                return;
            }

            renderVerificationResult(data.result);
            loadCatalogAndHistory();
            notify(data.result.verdictTitle, data.result.authenticityStatus === 'genuine' ? 'success' : 'warning');
        } catch (err) {
            console.error('Verify error:', err);
            notify('Network error verifying medicine strip.', 'danger');
        }
    };

    document.addEventListener('DOMContentLoaded', () => {
        if (!('BarcodeDetector' in window)) {
            const badge = document.getElementById('scannerCapabilityBadge');
            if (badge) badge.textContent = 'Photo + Batch Ready';
        }

        document.getElementById('btnStartCamera')?.addEventListener('click', startCamera);
        document.getElementById('btnStopCamera')?.addEventListener('click', stopCamera);
        document.getElementById('medicineVerifyForm')?.addEventListener('submit', submitVerification);

        const fileInput = document.getElementById('stripImageInput');
        fileInput?.addEventListener('change', (e) => {
            if (e.target.files && e.target.files[0]) {
                handleImageFile(e.target.files[0]);
            }
        });

        const dropZone = document.getElementById('stripUploadZone');
        if (dropZone) {
            dropZone.addEventListener('dragover', (e) => {
                e.preventDefault();
                dropZone.classList.add('is-dragover');
            });
            dropZone.addEventListener('dragleave', () => dropZone.classList.remove('is-dragover'));
            dropZone.addEventListener('drop', (e) => {
                e.preventDefault();
                dropZone.classList.remove('is-dragover');
                if (e.dataTransfer?.files?.[0]) {
                    handleImageFile(e.dataTransfer.files[0]);
                }
            });
        }

        document.querySelectorAll('#samplePresetChips .tool-chip-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('#samplePresetChips .tool-chip-btn').forEach((b) => b.classList.remove('active'));
                btn.classList.add('active');

                document.getElementById('verifyMedicineName').value = btn.dataset.name || '';
                document.getElementById('verifyBatchCode').value = btn.dataset.batch || '';
                document.getElementById('verifyExpiryDate').value = btn.dataset.expiry || '';
                document.getElementById('verifyScanSource').value = 'Sample Strip Preset';
                submitVerification();
            });
        });

        loadCatalogAndHistory();
    });
})();
