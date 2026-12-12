/**
 * ============================================================================
 * Medical Care - Government & Health Scheme Finder (ES6)
 * Simple Guided Eligibility Wizard + Pre-Filled Document Checklist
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

    const STORAGE_KEY = 'medical_care_scheme_docs_checked';

    const state = {
        role: 'student',
        category: 'obc',
        needs: ['hospitalization', 'scholarship'],
        lastResult: null,
        checkedDocIds: new Set()
    };

    const loadCheckedDocs = () => {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const arr = JSON.parse(raw);
                if (Array.isArray(arr)) {
                    state.checkedDocIds = new Set(arr);
                }
            }
        } catch (e) {
            // ignore
        }
    };

    const saveCheckedDocs = () => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(state.checkedDocIds)));
        } catch (e) {
            // ignore
        }
    };

    const findMatchingSchemes = async (showNotify = false) => {
        const payload = {
            role: state.role,
            age: Number(document.getElementById('schemeAge')?.value || 21),
            state: document.getElementById('schemeState')?.value || 'Telangana',
            areaType: document.getElementById('schemeAreaType')?.value || 'Urban',
            incomeBracket: document.getElementById('schemeIncome')?.value || '1_5_to_3',
            category: state.category,
            hasBplCard: document.getElementById('schemeBplCard')?.value || 'yes',
            needs: state.needs.length > 0 ? state.needs : ['hospitalization']
        };

        try {
            const res = await fetch('/api/schemes/match', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                notify('Could not calculate matching schemes.', 'danger');
                return;
            }

            state.lastResult = data;
            // Pre-check server defaults if user hasn't explicitly modified storage yet
            (data.documentChecklist || []).forEach((doc) => {
                if (doc.checked && !localStorage.getItem(STORAGE_KEY)) {
                    state.checkedDocIds.add(doc.id);
                }
            });

            renderResults(data);
            if (showNotify) {
                notify(`Found ${data.count} matching scheme(s) and built your document checklist!`, 'success');
            }
        } catch (err) {
            console.error('Scheme match error:', err);
            notify('Network error matching schemes.', 'danger');
        }
    };

    const renderResults = (data) => {
        const schemes = data.matchedSchemes || [];
        const checklist = data.documentChecklist || [];
        const p = data.profileSummary || {};

        const countBadge = document.getElementById('schemeMatchCountBadge');
        const subtitle = document.getElementById('schemeMatchSubtitle');
        if (countBadge) countBadge.textContent = `${schemes.length} Qualified`;
        if (subtitle) {
            subtitle.textContent = `Matched for ${p.roleLabel || 'Applicant'} · ${p.state || 'India'} · ${p.incomeLabel || ''}`;
        }

        const listEl = document.getElementById('schemeResultsList');
        if (listEl) {
            if (schemes.length === 0) {
                listEl.innerHTML = `
                    <div class="p-4 rounded-4 bg-light border text-center">
                        <i class="bi bi-info-circle fs-2 text-primary d-block mb-2"></i>
                        <h6 class="fw-bold mb-1">No Direct Income-Filtered Matches</h6>
                        <p class="text-muted small mb-0">Try toggling "Medicines" (PMBJP Jan Aushadhi has no income cap) or updating your applicant category/income bracket.</p>
                    </div>
                `;
            } else {
                listEl.innerHTML = schemes.map((s) => `
                    <div class="p-3 p-md-4 rounded-4 border bg-light">
                        <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
                            <div class="d-flex flex-wrap align-items-center gap-2">
                                <span class="badge ${s.matchLevel === 'Strong Match' ? 'bg-success text-white' : 'bg-primary-subtle text-primary border border-primary-subtle'} rounded-pill px-3 py-1 fw-bold">
                                    ${escapeHtml(s.matchLevel)} (${s.matchScore}%)
                                </span>
                                <span class="badge bg-white text-dark border rounded-pill px-3 py-1 fw-semibold">
                                    ${escapeHtml(s.type)}
                                </span>
                            </div>
                            <a href="${escapeHtml(s.portalUrl)}" target="_blank" rel="noreferrer" class="btn btn-sm btn-outline-primary rounded-pill px-3 py-1 fw-bold">
                                Official Portal <i class="bi bi-box-arrow-up-right ms-1"></i>
                            </a>
                        </div>

                        <h5 class="fw-bold text-dark mb-1">${escapeHtml(s.name)}</h5>
                        <div class="small text-muted mb-2">${escapeHtml(s.department)}</div>

                        <div class="p-3 rounded-3 bg-white border mb-2 small text-dark">
                            <strong class="text-primary">Benefit:</strong> ${escapeHtml(s.benefit)}
                        </div>

                        <div class="d-flex flex-wrap gap-2 mt-2">
                            ${(s.matchReasons || []).map((r) => `
                                <span class="small text-success fw-semibold">
                                    <i class="bi bi-check-circle-fill me-1"></i>${escapeHtml(r)}
                                </span>
                            `).join('')}
                        </div>
                    </div>
                `).join('');
            }
        }

        renderChecklist(checklist, p);
    };

    const renderChecklist = (checklist, profileSummary) => {
        const container = document.getElementById('schemeDocumentChecklist');
        const ctxEl = document.getElementById('checklistContextSummary');
        if (ctxEl && profileSummary) {
            ctxEl.textContent = `Pre-filled for ${profileSummary.state} (${profileSummary.areaType}) · ${(profileSummary.category || '').toUpperCase()} · ${profileSummary.incomeLabel}`;
        }

        if (!container) return;
        if (checklist.length === 0) {
            container.innerHTML = '<div class="text-muted small py-2">Select answers to generate your document checklist.</div>';
            updateChecklistProgress(0, 0);
            return;
        }

        container.innerHTML = checklist.map((doc) => {
            const isChecked = state.checkedDocIds.has(doc.id);
            return `
                <label class="scheme-checklist-item ${isChecked ? 'is-checked' : ''} d-flex align-items-start gap-3 mb-0" style="cursor: pointer;">
                    <input type="checkbox" class="form-check-input mt-1 flex-shrink-0 scheme-doc-checkbox"
                           data-doc-id="${escapeHtml(doc.id)}" ${isChecked ? 'checked' : ''} style="width: 1.25em; height: 1.25em;">
                    <div class="flex-grow-1">
                        <div class="d-flex flex-wrap justify-content-between align-items-center gap-1">
                            <span class="fw-bold small text-dark">${escapeHtml(doc.title)}</span>
                            <span class="badge ${isChecked ? 'bg-success text-white' : 'bg-white text-secondary border'} rounded-pill px-2 py-0" style="font-size: 0.7rem;">
                                ${isChecked ? 'Ready' : 'Needed'}
                            </span>
                        </div>
                        <div class="text-muted mt-1" style="font-size: 0.78rem;">
                            <strong>Where to get / verify:</strong> ${escapeHtml(doc.whereToGet)}
                        </div>
                        <div class="text-primary fw-semibold mt-1" style="font-size: 0.76rem;">
                            <i class="bi bi-info-circle me-1"></i>${escapeHtml(doc.prefillHint)}
                        </div>
                        <div class="text-muted mt-1" style="font-size: 0.72rem;">
                            Used for: ${escapeHtml((doc.requiredFor || []).join(', '))}
                        </div>
                    </div>
                </label>
            `;
        }).join('');

        container.querySelectorAll('.scheme-doc-checkbox').forEach((cb) => {
            cb.addEventListener('change', (e) => {
                const docId = e.target.dataset.docId;
                if (e.target.checked) state.checkedDocIds.add(docId);
                else state.checkedDocIds.delete(docId);
                saveCheckedDocs();
                renderChecklist(checklist, profileSummary);
            });
        });

        const readyCount = checklist.filter((d) => state.checkedDocIds.has(d.id)).length;
        updateChecklistProgress(readyCount, checklist.length);
    };

    const updateChecklistProgress = (ready, total) => {
        const badge = document.getElementById('checklistProgressBadge');
        const bar = document.getElementById('checklistProgressBar');
        const pct = total > 0 ? Math.round((ready / total) * 100) : 0;

        if (badge) badge.textContent = `${ready} / ${total} Ready`;
        if (bar) bar.style.width = `${pct}%`;
    };

    const downloadChecklistTxt = () => {
        if (!state.lastResult) return;
        const { profileSummary, matchedSchemes, documentChecklist } = state.lastResult;
        const lines = [
            'MEDICAL CARE - GOVERNMENT SCHEME & DOCUMENT CHECKLIST',
            '====================================================',
            `Applicant: ${profileSummary.roleLabel} (Age ${profileSummary.age})`,
            `Location: ${profileSummary.state} (${profileSummary.areaType})`,
            `Category: ${(profileSummary.category || '').toUpperCase()} | Income: ${profileSummary.incomeLabel}`,
            '',
            `QUALIFYING SCHEMES (${matchedSchemes.length}):`,
            ...matchedSchemes.map((s, i) => `${i + 1}. ${s.name} (${s.matchLevel})\n   Benefit: ${s.benefit}\n   Portal: ${s.portalUrl}`),
            '',
            `PRE-FILLED DOCUMENT CHECKLIST (${documentChecklist.length} items):`,
            ...documentChecklist.map((d) => {
                const mark = state.checkedDocIds.has(d.id) ? '[READY]' : '[NEEDED]';
                return `${mark} ${d.title}\n   Where: ${d.whereToGet}\n   Note: ${d.prefillHint}`;
            })
        ];

        const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'medical-care-scheme-checklist.txt';
        a.click();
        URL.revokeObjectURL(url);
        notify('Downloaded pre-filled scheme & document checklist!', 'success');
    };

    document.addEventListener('DOMContentLoaded', () => {
        loadCheckedDocs();

        // Role cards
        document.querySelectorAll('#schemeRoleGrid .scheme-option-card').forEach((btn) => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('#schemeRoleGrid .scheme-option-card').forEach((b) => b.classList.remove('active'));
                btn.classList.add('active');
                state.role = btn.dataset.role;

                // Helpful age & need preset adjustments when switching persona
                const ageInput = document.getElementById('schemeAge');
                if (state.role === 'senior' && Number(ageInput.value) < 60) ageInput.value = 64;
                if (state.role === 'student' && Number(ageInput.value) > 35) ageInput.value = 21;
                findMatchingSchemes(false);
            });
        });

        // Category chips
        document.querySelectorAll('#schemeCategoryChips .tool-chip-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('#schemeCategoryChips .tool-chip-btn').forEach((b) => b.classList.remove('active'));
                btn.classList.add('active');
                state.category = btn.dataset.cat;
                findMatchingSchemes(false);
            });
        });

        // Multi-select Needs chips
        document.querySelectorAll('#schemeNeedsChips .tool-chip-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                const need = btn.dataset.need;
                if (state.needs.includes(need)) {
                    if (state.needs.length > 1) {
                        state.needs = state.needs.filter((n) => n !== need);
                        btn.classList.remove('active');
                    }
                } else {
                    state.needs.push(need);
                    btn.classList.add('active');
                }
                findMatchingSchemes(false);
            });
        });

        // Dropdown/input listeners
        ['schemeState', 'schemeAreaType', 'schemeIncome', 'schemeBplCard', 'schemeAge'].forEach((id) => {
            document.getElementById(id)?.addEventListener('change', () => findMatchingSchemes(false));
        });

        document.getElementById('schemeWizardForm')?.addEventListener('submit', (e) => {
            e.preventDefault();
            findMatchingSchemes(true);
        });

        document.getElementById('btnPrintChecklist')?.addEventListener('click', () => window.print());
        document.getElementById('btnDownloadChecklist')?.addEventListener('click', downloadChecklistTxt);

        // Initial load
        findMatchingSchemes(false);
    });
})();
