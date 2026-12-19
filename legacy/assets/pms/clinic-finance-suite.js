(function () {
  'use strict';

  var ROOT_ID = 'pms-clinic-suite-root';
  var STYLE_ID = 'pms-clinic-suite-styles';
  var LAUNCHER_ID = 'pms-clinic-admin-launcher';
  var PRINT_AREA_ID = 'pms-clinic-print-sheet';
  var PRINT_IFRAME_ID = 'pms-print-iframe';
  var VAULT_STORAGE_KEY = 'pms_clinic_vault_v1';
  var DRAFT_STORAGE_KEY = 'pms_clinic_draft_v1';

  var MONTH_NAMES_FR = [
    'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
    'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
  ];

  var DARK_MODE_STORAGE_KEY = 'pms-clinic-dark-mode';
  var TICKET_WIDTH_STORAGE_KEY = 'pms-clinic-ticket-width';
  var DYNAMIC_PAGE_STYLE_ID = 'pms-clinic-dynamic-page-style';

  function loadDarkModePref() {
    try {
      var saved = window.localStorage.getItem(DARK_MODE_STORAGE_KEY);
      if (saved === '0' || saved === 'false') return false;
      if (saved === '1' || saved === 'true') return true;
    } catch (_e) {}
    return true; // Default: Frosted Night Glass matching reference aesthetic
  }

  function loadTicketWidthPref() {
    try {
      var saved = window.localStorage.getItem(TICKET_WIDTH_STORAGE_KEY);
      if (saved === '58mm' || saved === '80mm') return saved;
    } catch (_e) {}
    return '80mm'; // Default Epson TM-T20II standard 80mm thermal roll
  }

  function saveTicketWidthPref(width) {
    var normalized = width === '58mm' ? '58mm' : '80mm';
    state.ticketPaperWidth = normalized;
    try {
      window.localStorage.setItem(TICKET_WIDTH_STORAGE_KEY, normalized);
    } catch (_e) {}
    return normalized;
  }

  var ORIGINAL_LOGO_DATA_URL = 'data:image/webp;base64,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';

  function preloadTicketLogoDataUrl() {
    // Original full-color logo is permanently embedded inline (no async fetch needed).
  }

  function getTicketLogoSrc() {
    if (ORIGINAL_LOGO_DATA_URL && ORIGINAL_LOGO_DATA_URL.indexOf('data:image/') === 0) {
      return ORIGINAL_LOGO_DATA_URL;
    }
    return (window.location.origin || '') + '/assets/pms/logo.webp';
  }

  var PAYMENT_STATUS_META = {
    paye: { label: 'Payé', color: 'var(--pcs-pos)', dot: '#22c55e' },
    partiel: { label: 'Partiel', color: 'var(--pcs-warn)', dot: '#f59e0b' },
    impaye: { label: 'Impayé', color: 'var(--pcs-neg)', dot: '#ef4444' },
  };

  var RDV_STATUS_META = {
    nouveau: { label: 'Nouveau', color: 'var(--pcs-accent)', dot: '#38bdf8' },
    en_attente: { label: 'En attente', color: 'var(--pcs-warn)', dot: '#f59e0b' },
    confirme: { label: 'Confirmé', color: 'var(--pcs-pos)', dot: '#22c55e' },
    termine: { label: 'Terminé', color: 'var(--pcs-muted)', dot: '#94a3b8' },
    annule: { label: 'Annulé', color: 'var(--pcs-neg)', dot: '#ef4444' },
  };

  var state = {
    mounted: false,
    loading: false,
    activeTab: 'dashboard',
    selectedMonth: currentMonthYm(),
    mobileMenuOpen: false,
    darkMode: loadDarkModePref(),
    ticketPaperWidth: loadTicketWidthPref(),
    sidebarCollapsed: false,
    sidebarPanel: 'main', // 'main' | 'activity'
    sidebarFinanceOpen: true,
    sidebarSearch: '',
    dashboardData: null,
    patients: [],
    visits: [],
    expenses: [],
    patientSearch: '',
    visitSearch: '',
    visitStatusFilter: 'all',
    tariffSearch: '',
    tariffCategoryFilter: 'all',
    opsSubTab: 'rdvs',
    dashboardChartMode: 'monthly', // 'monthly' | 'daily'
    quickExpenseOpen: false,
    expenseSearch: '',
    expenseCategoryFilter: 'all',
    expenseDraft: {
      label: '',
      amount: '',
      category: '',
      date: '',
      paymentMethod: 'especes',
      notes: '',
    },
    selectedPatientProfile: null,
    activeReceiptVisit: null,
    toast: null,
    // Billing draft state
    billing: {
      mode: 'existing', // 'existing' | 'new'
      selectedPatientId: '',
      patientQuery: '',
      newPatient: {
        name: '',
        phone: '',
        address: '',
        gender: '',
        birthDate: '',
        insuranceType: 'Particulier',
        insuranceName: '',
      },
      visitDate: todayYmd(),
      practitioner: '',
      categoryFilter: 'all',
      serviceSearch: '',
      items: [],
      discount: 0,
      insuranceCoverage: 0,
      paymentMethod: 'especes',
      amountPaid: '',
      amountPaidTouched: false,
      notes: '',
      sourceRdvId: '',
      sourceQuoteId: '',
      supplementDraft: {
        open: false,
        name: '',
        details: '',
        price: '',
      },
    },
    editingTariffId: null,
    addingTariff: false,
    addingPatient: false,
  };

  var mountCheckTimer = null;
  var toastTimer = null;
  var adminOverlayForcedOpen = false;
  var isRendering = false;
  var pendingRender = false;
  var pendingMutations = new Set();
  var serverSyncAttemptedForMount = false;
  var dirtyVaultSync = false;
  var vaultSyncPromise = null;
  var isExitingSuite = false;
  var draftSaveSuspended = false;

  function todayYmd() {
    return new Date().toISOString().slice(0, 10);
  }

  function currentMonthYm() {
    return new Date().toISOString().slice(0, 7);
  }

  function formatFcfa(amount) {
    var n = Math.round(Number(amount) || 0);
    var sign = n < 0 ? '-' : '';
    var abs = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return sign + abs + ' FCFA';
  }

  function formatCompactFcfa(amount) {
    var n = Math.round(Number(amount) || 0);
    if (Math.abs(n) >= 1000000) {
      return (n / 1000000).toFixed(1).replace('.0', '') + ' M';
    }
    if (Math.abs(n) >= 1000) {
      return Math.round(n / 1000) + ' k';
    }
    return String(n);
  }

  function formatMonthLabel(ym) {
    if (!ym || ym === 'all') return 'Toutes périodes';
    var parts = String(ym).split('-');
    if (parts.length !== 2) return ym;
    var y = parts[0];
    var mIdx = parseInt(parts[1], 10) - 1;
    if (mIdx >= 0 && mIdx < 12) return MONTH_NAMES_FR[mIdx] + ' ' + y;
    return ym;
  }

  function formatDateFr(ymd) {
    if (!ymd) return '—';
    var s = String(ymd).slice(0, 10);
    var p = s.split('-');
    if (p.length === 3) return p[2] + '/' + p[1] + '/' + p[0];
    return s;
  }

  function formatShortMonth(ym) {
    if (!ym) return '';
    var parts = String(ym).split('-');
    if (parts.length !== 2) return ym;
    var mIdx = parseInt(parts[1], 10) - 1;
    var shortNames = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];
    if (mIdx >= 0 && mIdx < 12) return shortNames[mIdx] + ' ' + parts[0].slice(2);
    return ym;
  }

  function buildReceiptSummaryText(visit) {
    var payLabels = (state.dashboardData && state.dashboardData.paymentMethodLabels) || {};
    var statusMeta = PAYMENT_STATUS_META[visit.paymentStatus] || { label: visit.paymentStatus || 'Payé' };
    var lines = [
      'PLATEAU MÉDICAL SOKHNA — TICKET DE CAISSE',
      'Almadies 2, Sortie 9 péage, Rufisque · Tél : 33 817 73 17 / 77 900 53 62',
      'Ticket N° : ' + (visit.invoiceNumber || '') + ' · Statut : ' + statusMeta.label,
      'Date : ' + formatDateFr(visit.visitDate),
      'Patient : ' + (visit.patientName || '') + ' (' + (visit.patientCode || '') + ')',
      'Règlement : ' + (payLabels[visit.paymentMethod] || visit.paymentMethod || 'Espèces'),
      '--------------------------------',
    ];
    (visit.items || []).forEach(function (it) {
      var prefix = it.isSupplement ? '[SUPPL.] ' : '';
      var qty = it.quantity > 1 ? it.quantity + 'x ' : '';
      lines.push(prefix + qty + it.serviceName + ' : ' + formatFcfa(it.lineTotal));
      if (it.details) lines.push('  -> ' + it.details);
    });
    lines.push('--------------------------------');
    if (visit.discount > 0 || visit.insuranceCoverage > 0) {
      lines.push('Sous-total : ' + formatFcfa(visit.grossAmount));
    }
    if (visit.discount > 0) lines.push('Remise : -' + formatFcfa(visit.discount));
    if (visit.insuranceCoverage > 0) lines.push('Part IPM/Ass. : -' + formatFcfa(visit.insuranceCoverage));
    lines.push('TOTAL NET : ' + formatFcfa(visit.totalAmount));
    lines.push('MONTANT RÉGLÉ : ' + formatFcfa(visit.amountPaid));
    if (visit.balanceDue > 0) lines.push('RESTE À PAYER : ' + formatFcfa(visit.balanceDue));
    lines.push('--------------------------------');
    lines.push('Merci pour votre confiance — Ouvert 24h/24');
    return lines.join('\n');
  }

  function isAdminRoute() {
    var p = window.location.pathname || '/';
    return p === '/admin' || p === '/admin.html';
  }

  function isGestionHash() {
    return window.location.hash === '#gestion';
  }

  function getActiveCreds() {
    var pass = '';
    var email = '';
    try {
      pass = window.sessionStorage.getItem('pms-admin-pass') || '';
      email = window.sessionStorage.getItem('pms-admin-email') || '';
    } catch (_e) {}
    return { pass: pass, email: email };
  }

  function isGestionAuthenticated() {
    if (!isGestionHash()) return false;
    var creds = getActiveCreds();
    if (!creds.pass) return false;
    var dialog = document.querySelector('[role="dialog"]');
    if (!dialog) return false;
    var hasPassInput = Boolean(dialog.querySelector('input[type="password"]'));
    return !hasPassInput;
  }

  function isAdminAuthenticated() {
    if (!isAdminRoute()) return false;
    return Boolean(document.querySelector('aside') && !document.querySelector('input[type="password"]'));
  }

  function getRequestHeaders(includeJson) {
    var headers = { 'X-Requested-With': 'XMLHttpRequest' };
    if (includeJson) headers['Content-Type'] = 'application/json';
    var creds = getActiveCreds();
    if (creds.pass) {
      headers['x-admin-pass'] = creds.pass;
      if (creds.email) headers['x-admin-email'] = creds.email;
    }
    return headers;
  }

  function readVault() {
    try {
      var raw = window.localStorage.getItem(VAULT_STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_e) {
      return null;
    }
  }

  function writeVault(vault) {
    try {
      window.localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(vault));
    } catch (_e) {}
  }

  function clearVault() {
    try {
      window.localStorage.removeItem(VAULT_STORAGE_KEY);
    } catch (_e) {}
  }

  function mergeRecordsById(existingList, incomingList, preferIncoming) {
    var map = Object.create(null);
    var order = [];
    (existingList || []).forEach(function (item) {
      if (!item || !item.id) return;
      map[item.id] = item;
      order.push(item.id);
    });
    (incomingList || []).forEach(function (item) {
      if (!item || !item.id) return;
      if (!map[item.id]) order.push(item.id);
      if (preferIncoming || !map[item.id]) {
        map[item.id] = item;
      }
    });
    return order.map(function (id) {
      return map[id];
    });
  }

  function parseTsMs(val) {
    if (!val) return 0;
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
    var parsed = Date.parse(String(val));
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function saveVaultSnapshot(opts) {
    var options = opts || {};
    var existing = readVault() || {};
    var dash = state.dashboardData || {};
    var serverTariffs = dash.tariffs || [];
    var nextPatients = options.replacePatients
      ? state.patients.slice()
      : mergeRecordsById(existing.patients, state.patients, true);
    var nextVisits = options.replaceAll
      ? state.visits.slice()
      : mergeRecordsById(existing.visits, state.visits, true);
    var nextExpenses = options.replaceAll
      ? state.expenses.slice()
      : mergeRecordsById(existing.expenses, state.expenses, true);
    var nextTariffs = serverTariffs.length > 0 ? serverTariffs.slice() : existing.tariffs || [];
    var nextResetAt = dash.lastResetAt || existing.lastResetAt || null;

    var snapshot = {
      savedAt: new Date().toISOString(),
      lastResetAt: nextResetAt,
      patients: nextPatients,
      visits: nextVisits,
      expenses: nextExpenses,
      tariffs: nextTariffs,
    };
    writeVault(snapshot);
    return snapshot;
  }

  function removeFromVaultById(collectionName, itemId) {
    var existing = readVault();
    if (!existing || !Array.isArray(existing[collectionName])) return;
    existing[collectionName] = existing[collectionName].filter(function (item) {
      return item && item.id !== itemId;
    });
    existing.savedAt = new Date().toISOString();
    writeVault(existing);
  }

  function upsertVaultItem(collectionName, item) {
    if (!item || !item.id) return;
    var existing = readVault() || {
      savedAt: new Date().toISOString(),
      lastResetAt: (state.dashboardData && state.dashboardData.lastResetAt) || null,
      patients: [],
      visits: [],
      expenses: [],
      tariffs: (state.dashboardData && state.dashboardData.tariffs) || [],
    };
    existing[collectionName] = mergeRecordsById(existing[collectionName], [item], true);
    existing.savedAt = new Date().toISOString();
    writeVault(existing);
  }

  function saveDraftState() {
    if (draftSaveSuspended) return;
    try {
      var payload = {
        updatedAt: Date.now(),
        activeTab: state.activeTab || 'dashboard',
        selectedMonth: state.selectedMonth || currentMonthYm(),
        opsSubTab: state.opsSubTab || 'rdvs',
        dashboardChartMode: state.dashboardChartMode || 'monthly',
        quickExpenseOpen: Boolean(state.quickExpenseOpen),
        expenseDraft: state.expenseDraft,
        billing: state.billing,
      };
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
    } catch (_e) {}
  }

  function restoreDraftState() {
    try {
      var raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      var d = JSON.parse(raw);
      if (!d || typeof d !== 'object') return;
      var validTabs = ['dashboard', 'billing', 'patients', 'operations', 'expenses', 'finance', 'tariffs'];
      if (d.activeTab && validTabs.indexOf(d.activeTab) !== -1) {
        state.activeTab = d.activeTab;
      }
      if (d.selectedMonth) state.selectedMonth = String(d.selectedMonth);
      if (d.opsSubTab === 'rdvs' || d.opsSubTab === 'quotes') state.opsSubTab = d.opsSubTab;
      if (d.dashboardChartMode === 'monthly' || d.dashboardChartMode === 'daily') {
        state.dashboardChartMode = d.dashboardChartMode;
      }
      if (d.expenseDraft && typeof d.expenseDraft === 'object') {
        state.expenseDraft = Object.assign({}, state.expenseDraft, d.expenseDraft);
      }
      state.quickExpenseOpen = Boolean(d.quickExpenseOpen);
      if (d.billing && typeof d.billing === 'object') {
        state.billing = Object.assign({}, state.billing, d.billing, {
          newPatient: Object.assign({}, state.billing.newPatient, d.billing.newPatient || {}),
          supplementDraft: Object.assign({}, state.billing.supplementDraft, d.billing.supplementDraft || {}),
          items: Array.isArray(d.billing.items) ? d.billing.items : state.billing.items,
        });
      }
    } catch (_e) {}
  }

  function hasMissingRecordsForServer(vault, serverPatients, serverVisits, serverExpenses) {
    if (!vault) return false;
    var patIds = Object.create(null);
    (serverPatients || []).forEach(function (p) {
      if (p && p.id) patIds[p.id] = true;
    });
    for (var i = 0; i < (vault.patients || []).length; i++) {
      if (vault.patients[i] && vault.patients[i].id && !patIds[vault.patients[i].id]) return true;
    }

    var month = state.selectedMonth || 'all';
    var visitIds = Object.create(null);
    (serverVisits || []).forEach(function (v) {
      if (v && v.id) visitIds[v.id] = true;
    });
    for (var j = 0; j < (vault.visits || []).length; j++) {
      var vv = vault.visits[j];
      if (!vv || !vv.id) continue;
      if (month !== 'all' && String(vv.visitDate || '').slice(0, 7) !== month) continue;
      if (!visitIds[vv.id]) return true;
    }

    var expIds = Object.create(null);
    (serverExpenses || []).forEach(function (e) {
      if (e && e.id) expIds[e.id] = true;
    });
    for (var k = 0; k < (vault.expenses || []).length; k++) {
      var ee = vault.expenses[k];
      if (!ee || !ee.id) continue;
      if (month !== 'all' && String(ee.date || '').slice(0, 7) !== month) continue;
      if (!expIds[ee.id]) return true;
    }
    return false;
  }

  function syncVaultToServer(vault, useKeepalive) {
    if (!vault) return Promise.resolve({ ok: true, skipped: true });
    var hasAnyData =
      (vault.patients && vault.patients.length > 0) ||
      (vault.visits && vault.visits.length > 0) ||
      (vault.expenses && vault.expenses.length > 0);
    if (!hasAnyData && !(vault.tariffs && vault.tariffs.length > 0)) {
      return Promise.resolve({ ok: true, empty: true });
    }
    var payload = {
      savedAt: typeof vault.savedAt === 'string' ? vault.savedAt : new Date(vault.savedAt || Date.now()).toISOString(),
      lastResetAt: vault.lastResetAt || null,
      patients: vault.patients || [],
      visits: vault.visits || [],
      expenses: vault.expenses || [],
      tariffs: vault.tariffs || [],
    };
    return apiFetch('/api/clinic/sync', {
      method: 'POST',
      body: payload,
      keepalive: Boolean(useKeepalive),
    });
  }

  function flushClinicData(_opts) {
    if (state.mounted) {
      saveDraftState();
    }
    var vault = readVault();
    if (state.mounted && (state.patients.length > 0 || state.visits.length > 0 || state.expenses.length > 0 || (state.dashboardData && state.dashboardData.tariffs))) {
      vault = saveVaultSnapshot();
    }

    var tasks = Array.from(pendingMutations);
    var creds = getActiveCreds();
    var canSendKeepalive = Boolean(creds.pass || isAdminAuthenticated() || isGestionAuthenticated());

    if ((dirtyVaultSync || tasks.length > 0) && vault && canSendKeepalive && !vaultSyncPromise) {
      dirtyVaultSync = false;
      vaultSyncPromise = syncVaultToServer(vault, true)
        .catch(function () {})
        .finally(function () {
          vaultSyncPromise = null;
        });
      tasks.push(vaultSyncPromise);
    }

    if (tasks.length === 0) return Promise.resolve();
    return Promise.all(
      tasks.map(function (p) {
        return Promise.resolve(p).catch(function () {});
      }),
    );
  }

  try {
    window.__pmsFlushClinicData = flushClinicData;
  } catch (_e) {}

  function apiFetch(url, options) {
    var opts = options || {};
    var method = String(opts.method || 'GET').toUpperCase();
    var includeJson = opts.body !== undefined;
    var bodyStr = includeJson ? JSON.stringify(opts.body) : undefined;
    var fetchOpts = {
      method: method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: getRequestHeaders(includeJson),
    };
    if (includeJson) {
      fetchOpts.body = bodyStr;
    }
    if (opts.keepalive || (method !== 'GET' && (!bodyStr || bodyStr.length < 58000))) {
      fetchOpts.keepalive = true;
    }
    var reqPromise = fetch(url, fetchOpts).then(function (res) {
      if (res.status === 204) return { ok: true, status: 204, data: null };
      return res
        .json()
        .catch(function () {
          return {};
        })
        .then(function (data) {
          return { ok: res.ok, status: res.status, data: data };
        });
    });

    if (method !== 'GET') {
      pendingMutations.add(reqPromise);
      reqPromise.then(
        function () {
          pendingMutations.delete(reqPromise);
        },
        function () {
          pendingMutations.delete(reqPromise);
        },
      );
    }
    return reqPromise;
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function createSvgIcon(paths, size) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', String(size || 18));
    svg.setAttribute('height', String(size || 18));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < paths.length; i++) {
      var p = document.createElementNS(ns, 'path');
      p.setAttribute('d', paths[i]);
      svg.appendChild(p);
    }
    return svg;
  }

  var ICONS = {
    dashboard: ['M3 13h8V3H3v10z', 'M13 21h8V11h-8v10z', 'M13 3v6h8V3h-8z', 'M3 21h8v-6H3v6z'],
    billing: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6', 'M16 13H8', 'M16 17H8', 'M10 9H8'],
    patients: ['M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2', 'M9 7a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M23 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
    operations: ['M8 2v4', 'M16 2v4', 'M3 10h18', 'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z'],
    finance: ['M12 1v22', 'M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6'],
    expenses: ['M21 12V7H5a2 2 0 0 1 0-4h14v4', 'M3 5v14a2 2 0 0 0 2 2h16v-5', 'M18 12a2 2 0 0 0 0 4h4v-4h-4z'],
    tariffs: ['M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z', 'M7 7h.01'],
    plus: ['M12 5v14', 'M5 12h14'],
    menu: ['M3 12h18', 'M3 6h18', 'M3 18h18'],
    close: ['M18 6L6 18', 'M6 6l12 12'],
    logout: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'M16 17l5-5-5-5', 'M21 12H9'],
    download: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'M7 10l5 5 5-5', 'M12 15V3'],
    print: ['M6 9V2h12v7', 'M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2', 'M6 14h12v8H6z'],
    trend: ['M23 6l-9.5 9.5-5-5L1 18', 'M17 6h6v6'],
    check: ['M20 6L9 17l-5-5'],
    users: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M22 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
    trash: ['M3 6h18', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6', 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'],
    search: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'M21 21l-4.35-4.35'],
    chevronLeft: ['M15 18l-6-6 6-6'],
    chevronRight: ['M9 18l6-6-6-6'],
    chevronDown: ['M6 9l6 6 6-6'],
    chevronUp: ['M18 15l-6-6-6 6'],
    moon: ['M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z'],
    sun: ['M12 1v2', 'M12 21v2', 'M4.22 4.22l1.42 1.42', 'M18.36 18.36l1.42 1.42', 'M1 12h2', 'M21 12h2', 'M4.22 19.78l1.42-1.42', 'M18.36 5.64l1.42-1.42', 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z'],
    bell: ['M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9', 'M13.73 21a2 2 0 0 1-3.46 0'],
  };

  function syncToastInDom() {
    var root = document.getElementById(ROOT_ID);
    if (!root) return;
    var existing = root.querySelector('.pcs-toast');
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
    if (state.toast) {
      var toastEl = el('div', 'pcs-toast' + (state.toast.isError ? ' is-error' : ''), state.toast.message);
      root.appendChild(toastEl);
    }
  }

  function showToast(message, isError) {
    state.toast = { message: message, isError: Boolean(isError) };
    if (toastTimer) window.clearTimeout(toastTimer);
    syncToastInDom();
    toastTimer = window.setTimeout(function () {
      state.toast = null;
      syncToastInDom();
    }, 3600);
  }

  function copyToClipboard(text, successMsg) {
    var done = function () {
      showToast(successMsg || 'Copié dans le presse-papiers.', false);
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(done).catch(function () {
        fallbackCopy(text);
        done();
      });
    } else {
      fallbackCopy(text);
      done();
    }
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
    } catch (_e) {}
    document.body.removeChild(ta);
  }

  function isCurrentUserAdmin() {
    var user = state.dashboardData && state.dashboardData.currentUser;
    return Boolean(user && (user.role === 'super_admin' || user.role === 'admin'));
  }

  function isCurrentUserReadOnly() {
    var user = state.dashboardData && state.dashboardData.currentUser;
    return Boolean(user && user.role === 'lecteur');
  }

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent =
      'body.pcs-suite-active > *:not(#pms-clinic-suite-root):not(#pms-clinic-print-sheet):not(#pms-team-manager-overlay):not(#pms-first-run-setup-overlay) { display: none !important; }' +
      /* Root Theme Tokens — Luminous Day Frosted Glass */
      '#pms-clinic-suite-root {' +
        '--pcs-ink: #0b1f3a; --pcs-ink-2: #334155; --pcs-muted: #52657c;' +
        '--pcs-accent: #0284c7; --pcs-accent-deep: #0e2a4a; --pcs-pos: #15803d; --pcs-neg: #b91c1c; --pcs-warn: #b45309;' +
        '--pcs-glass-side: linear-gradient(168deg, rgba(255, 255, 255, 0.72) 0%, rgba(242, 247, 254, 0.56) 100%);' +
        '--pcs-glass-card: linear-gradient(155deg, rgba(255, 255, 255, 0.78) 0%, rgba(255, 255, 255, 0.60) 100%);' +
        '--pcs-glass-top: linear-gradient(180deg, rgba(255, 255, 255, 0.76) 0%, rgba(255, 255, 255, 0.58) 100%);' +
        '--pcs-glass-modal: linear-gradient(160deg, rgba(255, 255, 255, 0.92) 0%, rgba(245, 249, 255, 0.86) 100%);' +
        '--pcs-surface-inner: rgba(255, 255, 255, 0.64); --pcs-surface-hover: rgba(255, 255, 255, 0.88);' +
        '--pcs-surface-input: rgba(255, 255, 255, 0.84); --pcs-table-head: rgba(241, 245, 249, 0.72);' +
        '--pcs-border: rgba(255, 255, 255, 0.90); --pcs-border-inner: rgba(14, 42, 74, 0.08);' +
        '--pcs-specular: rgba(255, 255, 255, 0.96); --pcs-shadow: 0 18px 46px rgba(14, 42, 74, 0.10);' +
        '--pcs-shadow-card: 0 12px 32px rgba(14, 42, 74, 0.07);' +
        '--pcs-nav-active-bg: linear-gradient(135deg, #0e2a4a 0%, #19477c 100%); --pcs-nav-active-fg: #ffffff; --pcs-nav-active-border: rgba(255,255,255,0.28);' +
        '--pcs-nav-hover: rgba(255, 255, 255, 0.72); --pcs-nav-icon-bg: rgba(14, 42, 74, 0.07); --pcs-nav-icon-fg: #0e2a4a;' +
        '--pcs-bar-track: rgba(14, 42, 74, 0.09); --pcs-seg-bg: rgba(14, 42, 74, 0.08); --pcs-seg-active: #ffffff;' +
        '--pcs-svg-grid: rgba(14, 42, 74, 0.08); --pcs-svg-grid-zero: rgba(14, 42, 74, 0.18); --pcs-dot-fill: #ffffff;' +
        '--pcs-supp-bg: rgba(239, 246, 255, 0.72); --pcs-supp-border: rgba(0, 122, 255, 0.24);' +
        '--pcs-backdrop-filter: blur(36px) saturate(1.28) brightness(1.06);' +
        '--pcs-scrim: radial-gradient(960px 600px at 14% 12%, rgba(56, 189, 248, 0.24) 0%, transparent 62%), radial-gradient(840px 560px at 88% 82%, rgba(59, 130, 246, 0.20) 0%, transparent 64%), linear-gradient(155deg, rgba(238, 245, 252, 0.76) 0%, rgba(226, 238, 250, 0.70) 100%);' +
        'position: fixed; inset: 0; z-index: 9600; display: flex; pointer-events: auto !important; overflow: hidden; box-sizing: border-box;' +
        'color: var(--pcs-ink); font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "SF Pro Display", Poppins, Manrope, system-ui, sans-serif;' +
        'background: #dce8f6; transition: color 0.28s ease, background-color 0.32s ease;' +
      '}' +
      /* Smoked Night Frosted Glass Tokens (Video Aesthetic) */
      '#pms-clinic-suite-root.is-dark {' +
        '--pcs-ink: #f8fafc; --pcs-ink-2: #cbd5e1; --pcs-muted: #94a3b8;' +
        '--pcs-accent: #38bdf8; --pcs-accent-deep: #7dd3fc; --pcs-pos: #4ade80; --pcs-neg: #f87171; --pcs-warn: #fbbf24;' +
        '--pcs-glass-side: linear-gradient(168deg, rgba(28, 33, 44, 0.62) 0%, rgba(16, 20, 28, 0.50) 100%);' +
        '--pcs-glass-card: linear-gradient(155deg, rgba(30, 36, 48, 0.58) 0%, rgba(18, 22, 32, 0.46) 100%);' +
        '--pcs-glass-top: linear-gradient(180deg, rgba(30, 36, 48, 0.60) 0%, rgba(20, 25, 34, 0.48) 100%);' +
        '--pcs-glass-modal: linear-gradient(160deg, rgba(26, 32, 44, 0.88) 0%, rgba(15, 20, 30, 0.82) 100%);' +
        '--pcs-surface-inner: rgba(10, 14, 22, 0.44); --pcs-surface-hover: rgba(255, 255, 255, 0.08);' +
        '--pcs-surface-input: rgba(15, 20, 30, 0.58); --pcs-table-head: rgba(10, 14, 22, 0.56);' +
        '--pcs-border: rgba(255, 255, 255, 0.16); --pcs-border-inner: rgba(255, 255, 255, 0.10);' +
        '--pcs-specular: rgba(255, 255, 255, 0.24); --pcs-shadow: 0 24px 56px rgba(0, 0, 0, 0.48);' +
        '--pcs-shadow-card: 0 16px 36px rgba(0, 0, 0, 0.30);' +
        '--pcs-nav-active-bg: linear-gradient(135deg, rgba(255, 255, 255, 0.18) 0%, rgba(255, 255, 255, 0.09) 100%); --pcs-nav-active-fg: #ffffff; --pcs-nav-active-border: rgba(255,255,255,0.28);' +
        '--pcs-nav-hover: rgba(255, 255, 255, 0.09); --pcs-nav-icon-bg: rgba(255, 255, 255, 0.09); --pcs-nav-icon-fg: #e2e8f0;' +
        '--pcs-bar-track: rgba(255, 255, 255, 0.10); --pcs-seg-bg: rgba(255, 255, 255, 0.08); --pcs-seg-active: rgba(255, 255, 255, 0.18);' +
        '--pcs-svg-grid: rgba(255, 255, 255, 0.10); --pcs-svg-grid-zero: rgba(255, 255, 255, 0.24); --pcs-dot-fill: #0f172a;' +
        '--pcs-supp-bg: rgba(56, 189, 248, 0.12); --pcs-supp-border: rgba(56, 189, 248, 0.30);' +
        '--pcs-backdrop-filter: blur(34px) saturate(1.55) brightness(0.62);' +
        '--pcs-scrim: radial-gradient(880px 540px at 14% 22%, rgba(56, 189, 248, 0.28) 0%, transparent 60%), radial-gradient(760px 520px at 84% 74%, rgba(163, 230, 53, 0.16) 0%, transparent 62%), radial-gradient(640px 460px at 52% 48%, rgba(245, 158, 11, 0.12) 0%, transparent 64%), linear-gradient(155deg, rgba(8, 12, 20, 0.48) 0%, rgba(12, 16, 26, 0.58) 100%);' +
        'background: #090d16;' +
      '}' +
      /* Blurred Photo Backdrop & Ambient Refraction Scrim */
      '#pms-clinic-suite-root::before {' +
        'content: ""; position: fixed; inset: -32px; z-index: 0; pointer-events: none;' +
        'background-image: url("/assets/pms/hero-fond-floute5.webp"); background-size: cover; background-position: center;' +
        'filter: var(--pcs-backdrop-filter); transform: scale(1.06); transition: filter 0.38s ease;' +
      '}' +
      '#pms-clinic-suite-root::after {' +
        'content: ""; position: fixed; inset: 0; z-index: 0; pointer-events: none;' +
        'background: var(--pcs-scrim); transition: background 0.38s ease;' +
      '}' +
      '#pms-clinic-suite-root > .pcs-main { position: relative; z-index: 1; }' +
      '#pms-clinic-suite-root > .pcs-sidebar { z-index: 50; }' +
      '#pms-clinic-suite-root > .pcs-mobile-backdrop { display: none; position: fixed; inset: 0; z-index: 9650; background: rgba(6, 12, 24, 0.52); -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); border: none; padding: 0; margin: 0; }' +
      '#pms-clinic-suite-root *, #pms-clinic-suite-root *::before, #pms-clinic-suite-root *::after { box-sizing: border-box; }' +
      '#pms-clinic-suite-root :is(button, a, input, select, textarea):focus-visible {' +
        'outline: none; box-shadow: 0 0 0 3.5px rgba(56, 189, 248, 0.45);' +
      '}' +
      '.pcs-num { font-variant-numeric: tabular-nums; }' +
      /* Keyframes (Compositor-Friendly Animations) */
      '@keyframes pcsCardEnter { from { opacity: 0; transform: translateY(10px) scale(0.992); } to { opacity: 1; transform: translateY(0) scale(1); } }' +
      '@keyframes pcsModalPop { from { opacity: 0; transform: translateY(14px) scale(0.97); } to { opacity: 1; transform: translateY(0) scale(1); } }' +
      '@keyframes pcsCurveDraw { from { stroke-dashoffset: 1600; opacity: 0.35; } to { stroke-dashoffset: 0; opacity: 1; } }' +
      '@keyframes pcsPulseOnline { 0%, 100% { box-shadow: 0 0 0 0 rgba(74, 222, 128, 0.55); } 50% { box-shadow: 0 0 0 5px rgba(74, 222, 128, 0); } }' +
      '.pcs-curve-stroke { stroke-dasharray: 1600; stroke-dashoffset: 0; animation: pcsCurveDraw 0.9s cubic-bezier(0.22, 1, 0.36, 1) both; }' +
      /* Floating Frosted Glass Collapsible Capsule Sidebar (Matching Reference Video) */
      '.pcs-sidebar {' +
        'position: relative; width: 274px; flex-shrink: 0; margin: 14px 0 14px 14px; height: calc(100% - 28px); border-radius: 28px;' +
        'background: var(--pcs-glass-side);' +
        '-webkit-backdrop-filter: blur(30px) saturate(185%); backdrop-filter: blur(30px) saturate(185%);' +
        'border: 1px solid var(--pcs-border);' +
        'box-shadow: var(--pcs-shadow), inset 0 1px 0 var(--pcs-specular);' +
        'color: var(--pcs-ink); display: flex; flex-direction: column; overflow: visible; z-index: 50;' +
        'transition: width 0.32s cubic-bezier(0.22, 1, 0.36, 1), border-radius 0.32s cubic-bezier(0.22, 1, 0.36, 1), background 0.30s ease, border-color 0.30s ease;' +
      '}' +
      '.pcs-sidebar.is-collapsed { width: 72px; border-radius: 36px; }' +
      /* Circular Edge Expand/Collapse Chevron Button (> / <) */
      '.pcs-collapse-toggle {' +
        'position: absolute; top: 24px; right: -13px; z-index: 65; width: 26px; height: 26px; border-radius: 999px;' +
        'display: inline-flex; align-items: center; justify-content: center; cursor: pointer; padding: 0;' +
        'background: rgba(255, 255, 255, 0.92); color: #0f172a; border: 1px solid rgba(255, 255, 255, 0.96);' +
        'box-shadow: 0 6px 16px rgba(0, 0, 0, 0.22); transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), background 0.18s ease;' +
      '}' +
      '.pcs-collapse-toggle:hover { transform: scale(1.1); background: #ffffff; }' +
      '.pcs-collapse-toggle:active { transform: scale(0.95); }' +
      '.pcs-collapse-toggle .pcs-rail-tip { left: calc(100% + 10px); }' +
      '.pcs-collapse-toggle:hover .pcs-rail-tip { opacity: 1; transform: translateY(-50%) translateX(0); }' +
      /* Floating Frosted Tooltip on Rail Hover */
      '.pcs-rail-tip {' +
        'position: absolute; left: calc(100% + 14px); top: 50%; transform: translateY(-50%) translateX(-6px);' +
        'padding: 6px 11px; border-radius: 11px; white-space: nowrap; pointer-events: none; opacity: 0; z-index: 90;' +
        'font-size: 12px; font-weight: 700; color: #f8fafc; background: rgba(15, 23, 42, 0.92);' +
        '-webkit-backdrop-filter: blur(18px); backdrop-filter: blur(18px); border: 1px solid rgba(255, 255, 255, 0.24);' +
        'box-shadow: 0 12px 28px rgba(0, 0, 0, 0.36); transition: opacity 0.18s ease, transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);' +
      '}' +
      '.pcs-sidebar.is-collapsed .pcs-nav-btn:hover .pcs-rail-tip,' +
      '.pcs-sidebar.is-collapsed .pcs-side-search-pill:hover .pcs-rail-tip,' +
      '.pcs-sidebar.is-collapsed .pcs-mode-row:hover .pcs-rail-tip,' +
      '.pcs-sidebar.is-collapsed .pcs-side-action:hover .pcs-rail-tip { opacity: 1; transform: translateY(-50%) translateX(0); }' +
      '.pcs-sidebar:not(.is-collapsed) .pcs-nav-btn .pcs-rail-tip,' +
      '.pcs-sidebar:not(.is-collapsed) .pcs-side-search-pill .pcs-rail-tip,' +
      '.pcs-sidebar:not(.is-collapsed) .pcs-mode-row .pcs-rail-tip,' +
      '.pcs-sidebar:not(.is-collapsed) .pcs-side-action .pcs-rail-tip { display: none; }' +
      /* Brand Header */
      '.pcs-brand {' +
        'display: flex; align-items: center; gap: 11px; padding: 16px 16px 14px;' +
        'border-bottom: 1px solid var(--pcs-border-inner); transition: padding 0.28s ease;' +
      '}' +
      '.pcs-sidebar.is-collapsed .pcs-brand { justify-content: center; padding: 14px 8px; gap: 0; }' +
      '.pcs-brand img { width: auto; height: 48px; max-width: 48px; object-fit: contain; flex-shrink: 0; transition: height 0.28s ease; }' +
      '.pcs-sidebar.is-collapsed .pcs-brand img { height: 40px; max-width: 40px; }' +
      '.pcs-brand-text { min-width: 0; flex: 1; transition: opacity 0.2s ease, max-width 0.28s ease; overflow: hidden; }' +
      '.pcs-sidebar.is-collapsed .pcs-brand-text { opacity: 0; max-width: 0; pointer-events: none; }' +
      '.pcs-brand-title { margin: 0; font-size: 13px; font-weight: 800; color: var(--pcs-ink); letter-spacing: -0.015em; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }' +
      '.pcs-brand-sub { margin: 2px 0 0; font-size: 11px; color: var(--pcs-muted); font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }' +
      /* Sidebar Horizontal Slide Track Viewport (Panel 1 <-> Panel 2 File active) */
      '.pcs-side-viewport { flex: 1; min-height: 0; overflow: hidden; display: flex; flex-direction: column; }' +
      '.pcs-side-track {' +
        'display: flex; width: 200%; flex: 1; min-height: 0;' +
        'transform: translateX(0%); transition: transform 0.34s cubic-bezier(0.22, 1, 0.36, 1);' +
      '}' +
      '.pcs-sidebar.is-activity:not(.is-collapsed) .pcs-side-track { transform: translateX(-50%); }' +
      '.pcs-side-panel { width: 50%; flex-shrink: 0; display: flex; flex-direction: column; min-height: 0; overflow-y: auto; overflow-x: hidden; padding: 10px 10px 6px; scrollbar-width: none; }' +
      '.pcs-side-panel::-webkit-scrollbar { display: none; }' +
      '.pcs-sidebar.is-collapsed .pcs-side-viewport { overflow: visible; }' +
      '.pcs-sidebar.is-collapsed .pcs-side-track { width: 100%; transform: none !important; }' +
      '.pcs-sidebar.is-collapsed .pcs-side-panel-main { width: 100%; overflow: visible; padding: 10px 10px 6px; }' +
      '.pcs-sidebar.is-collapsed .pcs-side-panel-activity { display: none; }' +
      /* Search Input Pill inside Sidebar */
      '.pcs-side-search-wrap { position: relative; margin-bottom: 8px; }' +
      '.pcs-side-search-pill {' +
        'position: relative; display: flex; align-items: center; gap: 8px; height: 38px; padding: 0 11px;' +
        'border-radius: 13px; background: var(--pcs-surface-inner); border: 1px solid var(--pcs-border-inner);' +
        'color: var(--pcs-muted); transition: all 0.22s ease;' +
      '}' +
      '.pcs-side-search-pill:focus-within { border-color: var(--pcs-accent); box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.22); }' +
      '.pcs-side-search-inp {' +
        'flex: 1; min-width: 0; border: none; background: transparent; color: var(--pcs-ink); font-size: 12.5px; font-weight: 600; outline: none;' +
      '}' +
      '.pcs-side-search-inp::placeholder { color: var(--pcs-muted); font-weight: 500; }' +
      '.pcs-kbd-hint {' +
        'font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 6px; background: var(--pcs-nav-icon-bg);' +
        'color: var(--pcs-muted); letter-spacing: 0.02em; flex-shrink: 0;' +
      '}' +
      '.pcs-sidebar.is-collapsed .pcs-side-search-pill { width: 46px; height: 42px; margin: 0 auto; padding: 0; justify-content: center; cursor: pointer; border-radius: 14px; }' +
      '.pcs-sidebar.is-collapsed .pcs-side-search-inp, .pcs-sidebar.is-collapsed .pcs-kbd-hint { display: none; }' +
      /* Navigation Items & Rail Alignment */
      '.pcs-nav { display: flex; flex-direction: column; gap: 3px; }' +
      '.pcs-nav-section {' +
        'display: flex; align-items: center; justify-content: space-between; font-size: 10px; font-weight: 800;' +
        'text-transform: uppercase; letter-spacing: 0.06em; color: var(--pcs-muted); padding: 10px 10px 4px;' +
      '}' +
      '.pcs-sidebar.is-collapsed .pcs-nav-section { display: none; }' +
      '.pcs-group-toggle {' +
        'width: 100%; display: flex; align-items: center; justify-content: space-between; padding: 9px 10px 5px;' +
        'border: none; background: transparent; color: var(--pcs-muted); font-size: 10px; font-weight: 800; text-transform: uppercase;' +
        'letter-spacing: 0.06em; cursor: pointer; border-radius: 10px; transition: color 0.16s ease, background 0.16s ease;' +
      '}' +
      '.pcs-group-toggle:hover { color: var(--pcs-ink); background: var(--pcs-nav-hover); }' +
      '.pcs-group-chev { transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1); display: inline-flex; }' +
      '.pcs-group-wrap:not(.is-open) .pcs-group-chev { transform: rotate(180deg); }' +
      '.pcs-group-collapse { display: grid; grid-template-rows: 1fr; transition: grid-template-rows 0.30s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease; opacity: 1; }' +
      '.pcs-group-wrap:not(.is-open) .pcs-group-collapse { grid-template-rows: 0fr; opacity: 0; pointer-events: none; }' +
      '.pcs-group-inner { overflow: hidden; display: flex; flex-direction: column; gap: 3px; }' +
      '.pcs-sidebar.is-collapsed .pcs-group-toggle { display: none; }' +
      '.pcs-sidebar.is-collapsed .pcs-group-wrap:not(.is-open) .pcs-group-collapse { grid-template-rows: 1fr; opacity: 1; pointer-events: auto; }' +
      '.pcs-sidebar.is-collapsed .pcs-group-inner { overflow: visible; }' +
      '.pcs-nav-btn {' +
        'position: relative; width: 100%; min-height: 41px; display: flex; align-items: center; justify-content: space-between; gap: 9px;' +
        'padding: 7px 10px; border: 1px solid transparent; border-radius: 14px; background: transparent; color: var(--pcs-ink-2);' +
        'font-size: 13px; font-weight: 600; cursor: pointer; text-align: left; white-space: nowrap;' +
        'transition: background 0.18s cubic-bezier(0.22, 1, 0.36, 1), color 0.18s ease, transform 0.16s ease, border-color 0.18s ease, box-shadow 0.18s ease;' +
      '}' +
      '.pcs-nav-btn:hover { background: var(--pcs-nav-hover); border-color: var(--pcs-border-inner); color: var(--pcs-ink); }' +
      '.pcs-nav-btn:active { transform: scale(0.985); }' +
      '.pcs-nav-btn.is-active {' +
        'background: var(--pcs-nav-active-bg); color: var(--pcs-nav-active-fg);' +
        'border-color: var(--pcs-nav-active-border);' +
        'box-shadow: 0 8px 20px rgba(0, 0, 0, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.28);' +
      '}' +
      '.pcs-nav-left { display: flex; align-items: center; gap: 10px; min-width: 0; }' +
      '.pcs-nav-label { overflow: hidden; text-overflow: ellipsis; }' +
      '.pcs-nav-icon {' +
        'position: relative; width: 28px; height: 28px; border-radius: 10px; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;' +
        'background: var(--pcs-nav-icon-bg); color: var(--pcs-nav-icon-fg); transition: background 0.18s, color 0.18s;' +
      '}' +
      '.pcs-nav-btn.is-active .pcs-nav-icon { background: rgba(255, 255, 255, 0.20); color: #ffffff; }' +
      '.pcs-nav-right { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; }' +
      '.pcs-nav-count {' +
        'font-size: 11px; font-weight: 800; padding: 2px 7px; border-radius: 999px;' +
        'background: rgba(56, 189, 248, 0.16); color: var(--pcs-accent); font-variant-numeric: tabular-nums;' +
      '}' +
      '.pcs-nav-btn.is-active .pcs-nav-count { background: rgba(255, 255, 255, 0.20); color: #ffffff; }' +
      '.pcs-nav-alert-dot { display: none; position: absolute; top: -2px; right: -2px; width: 8px; height: 8px; border-radius: 50%; background: #a3e635; border: 1.5px solid #0f172a; }' +
      '.pcs-sidebar.is-collapsed .pcs-nav-btn { width: 46px; height: 42px; margin: 0 auto; padding: 0; justify-content: center; border-radius: 14px; }' +
      '.pcs-sidebar.is-collapsed .pcs-nav-label, .pcs-sidebar.is-collapsed .pcs-nav-right { display: none; }' +
      '.pcs-sidebar.is-collapsed .pcs-nav-btn.has-badge .pcs-nav-alert-dot { display: block; }' +
      '.pcs-sidebar.is-collapsed .pcs-nav-icon { background: transparent; }' +
      '.pcs-sidebar.is-collapsed .pcs-nav-btn.is-active .pcs-nav-icon { background: transparent; }' +
      /* Slide-in Panel 2: File active & Alertes (Video Messages Drawer) */
      '.pcs-subpanel-head { display: flex; align-items: center; gap: 10px; padding: 4px 2px 12px; border-bottom: 1px solid var(--pcs-border-inner); margin-bottom: 10px; }' +
      '.pcs-subpanel-back {' +
        'width: 34px; height: 34px; border-radius: 12px; border: 1px solid var(--pcs-border-inner);' +
        'background: var(--pcs-surface-inner); color: var(--pcs-ink); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0;' +
        'transition: transform 0.16s ease, background 0.16s ease;' +
      '}' +
      '.pcs-subpanel-back:hover { background: var(--pcs-nav-hover); transform: translateX(-2px); }' +
      '.pcs-subpanel-list { display: flex; flex-direction: column; gap: 7px; flex: 1; }' +
      '.pcs-sub-item {' +
        'width: 100%; display: flex; align-items: center; gap: 10px; padding: 9px 10px; border-radius: 14px;' +
        'border: 1px solid var(--pcs-border-inner); background: var(--pcs-surface-inner); color: var(--pcs-ink);' +
        'cursor: pointer; text-align: left; transition: background 0.16s ease, transform 0.14s ease, border-color 0.16s ease;' +
      '}' +
      '.pcs-sub-item:hover { background: var(--pcs-nav-hover); border-color: var(--pcs-border); transform: translateX(2px); }' +
      '.pcs-sub-avatar {' +
        'width: 32px; height: 32px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center;' +
        'font-size: 12px; font-weight: 800; color: #0b1f3a; flex-shrink: 0;' +
      '}' +
      '.pcs-sub-cta {' +
        'margin-top: 12px; width: 100%; min-height: 40px; border-radius: 999px; border: none; cursor: pointer;' +
        'background: linear-gradient(135deg, #a3e635 0%, #4ade80 100%); color: #052e16; font-size: 12.5px; font-weight: 800;' +
        'display: inline-flex; align-items: center; justify-content: center; gap: 6px;' +
        'box-shadow: 0 10px 24px rgba(74, 222, 128, 0.28); transition: transform 0.16s ease, box-shadow 0.16s ease;' +
      '}' +
      '.pcs-sub-cta:hover { transform: translateY(-1px); box-shadow: 0 14px 28px rgba(74, 222, 128, 0.36); }' +
      /* Night Mode Switch & Sidebar Footer */
      '.pcs-sidebar-foot { padding: 10px 10px 12px; border-top: 1px solid var(--pcs-border-inner); display: flex; flex-direction: column; gap: 7px; }' +
      '.pcs-mode-row {' +
        'position: relative; width: 100%; min-height: 38px; display: flex; align-items: center; justify-content: space-between; gap: 8px;' +
        'padding: 6px 10px; border-radius: 13px; border: 1px solid transparent; background: transparent; color: var(--pcs-ink-2);' +
        'font-size: 12.5px; font-weight: 600; cursor: pointer; transition: background 0.16s ease, color 0.16s ease;' +
      '}' +
      '.pcs-mode-row:hover { background: var(--pcs-nav-hover); color: var(--pcs-ink); }' +
      '.pcs-mode-left { display: flex; align-items: center; gap: 9px; }' +
      '.pcs-switch {' +
        'position: relative; width: 38px; height: 21px; border-radius: 999px; flex-shrink: 0;' +
        'background: rgba(148, 163, 184, 0.36); border: 1px solid var(--pcs-border-inner); transition: background 0.24s ease;' +
      '}' +
      '.pcs-switch.is-on { background: #65a30d; border-color: rgba(163, 230, 53, 0.55); }' +
      '.pcs-switch-thumb {' +
        'position: absolute; top: 2px; left: 2px; width: 15px; height: 15px; border-radius: 50%; background: #ffffff;' +
        'box-shadow: 0 2px 6px rgba(0, 0, 0, 0.28); transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);' +
      '}' +
      '.pcs-switch.is-on .pcs-switch-thumb { transform: translateX(17px); }' +
      '.pcs-sidebar.is-collapsed .pcs-mode-row { width: 46px; height: 40px; margin: 0 auto; padding: 0; justify-content: center; }' +
      '.pcs-sidebar.is-collapsed .pcs-mode-label, .pcs-sidebar.is-collapsed .pcs-switch { display: none; }' +
      '.pcs-user-meta {' +
        'display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 15px; background: var(--pcs-surface-inner);' +
        'border: 1px solid var(--pcs-border-inner);' +
      '}' +
      '.pcs-user-avatar {' +
        'position: relative; width: 32px; height: 32px; border-radius: 50%; flex-shrink: 0;' +
        'display: inline-flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 800;' +
        'background: linear-gradient(135deg, #0284c7 0%, #38bdf8 100%); color: #ffffff;' +
      '}' +
      '.pcs-user-online {' +
        'position: absolute; bottom: -1px; right: -1px; width: 9px; height: 9px; border-radius: 50%;' +
        'background: #4ade80; border: 2px solid var(--pcs-dot-fill); animation: pcsPulseOnline 2.4s infinite;' +
      '}' +
      '.pcs-user-text { min-width: 0; flex: 1; }' +
      '.pcs-sidebar.is-collapsed .pcs-user-meta { justify-content: center; padding: 6px; background: transparent; border-color: transparent; }' +
      '.pcs-sidebar.is-collapsed .pcs-user-text { display: none; }' +
      '.pcs-user-name { font-size: 12.5px; font-weight: 800; color: var(--pcs-ink); margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }' +
      '.pcs-user-role { font-size: 10.5px; color: var(--pcs-muted); margin: 1px 0 0; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }' +
      '.pcs-side-actions-row { display: flex; flex-direction: column; gap: 6px; }' +
      '.pcs-side-action {' +
        'position: relative; width: 100%; min-height: 36px; display: flex; align-items: center; gap: 8px; padding: 7px 11px; border-radius: 13px;' +
        'border: 1px solid var(--pcs-border-inner); background: var(--pcs-surface-inner); color: var(--pcs-ink);' +
        'font-size: 12px; font-weight: 700; cursor: pointer; white-space: nowrap;' +
        'transition: background 0.15s, border-color 0.15s, transform 0.14s;' +
      '}' +
      '.pcs-side-action:hover { background: var(--pcs-nav-hover); border-color: var(--pcs-border); }' +
      '.pcs-side-action:active { transform: scale(0.985); }' +
      '.pcs-side-logout { border-color: rgba(248, 113, 113, 0.28); background: rgba(239, 68, 68, 0.12); color: var(--pcs-neg); }' +
      '.pcs-side-logout:hover { background: rgba(239, 68, 68, 0.22); border-color: rgba(248, 113, 113, 0.48); }' +
      '.pcs-sidebar.is-collapsed .pcs-side-action { width: 42px; height: 36px; margin: 0 auto; padding: 0; justify-content: center; }' +
      '.pcs-sidebar.is-collapsed .pcs-side-action-label { display: none; }' +
      /* Main shell */
      '.pcs-main { flex: 1; min-width: 0; display: flex; flex-direction: column; height: 100%; overflow: hidden; }' +
      /* Floating Frosted Glass Topbar */
      '.pcs-topbar {' +
        'min-height: 66px; flex-shrink: 0; margin: 14px 20px 0 16px; border-radius: 22px;' +
        'background: var(--pcs-glass-top);' +
        '-webkit-backdrop-filter: blur(28px) saturate(180%); backdrop-filter: blur(28px) saturate(180%);' +
        'border: 1px solid var(--pcs-border);' +
        'box-shadow: var(--pcs-shadow-card), inset 0 1px 0 var(--pcs-specular);' +
        'padding: 10px 20px; display: flex; align-items: center; justify-content: space-between; gap: 14px;' +
        'transition: background 0.30s ease, border-color 0.30s ease;' +
      '}' +
      '.pcs-topbar-left { display: flex; align-items: center; gap: 12px; min-width: 0; }' +
      '.pcs-menu-toggle {' +
        'display: none; align-items: center; justify-content: center; width: 42px; height: 42px;' +
        'border: 1px solid var(--pcs-border-inner); border-radius: 13px; background: var(--pcs-surface-inner); color: var(--pcs-ink); cursor: pointer; flex-shrink: 0;' +
      '}' +
      '.pcs-page-title { margin: 0; font-size: 18px; font-weight: 800; color: var(--pcs-ink); letter-spacing: -0.02em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }' +
      '.pcs-page-sub { margin: 2px 0 0; font-size: 12px; color: var(--pcs-muted); font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }' +
      '.pcs-topbar-right { display: flex; align-items: center; gap: 10px; flex-shrink: 0; }' +
      '.pcs-select-sm {' +
        'height: 40px; padding: 0 14px; border: 1px solid var(--pcs-border-inner); border-radius: 13px; background: var(--pcs-surface-input);' +
        'color: var(--pcs-ink); font-size: 13px; font-weight: 700; outline: none; cursor: pointer;' +
      '}' +
      '.pcs-btn {' +
        'display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 40px; padding: 0 16px;' +
        'border-radius: 13px; font-size: 13px; font-weight: 700; cursor: pointer; white-space: nowrap; border: 1px solid transparent;' +
        'transition: background 0.18s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.18s, color 0.18s, transform 0.14s, box-shadow 0.18s; text-decoration: none;' +
      '}' +
      '.pcs-btn:active { transform: scale(0.98); }' +
      '.pcs-btn-primary {' +
        'background: linear-gradient(135deg, #0284c7 0%, #0e2a4a 100%); color: #ffffff;' +
        'box-shadow: 0 8px 18px rgba(2, 132, 199, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.28);' +
      '}' +
      '.pcs-btn-primary:hover { filter: brightness(1.08); transform: translateY(-1px); }' +
      '.pcs-btn-accent {' +
        'background: linear-gradient(135deg, #b91c1c 0%, #dc2626 100%); color: #ffffff;' +
        'box-shadow: 0 6px 16px rgba(185, 28, 28, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.24);' +
      '}' +
      '.pcs-btn-accent:hover { filter: brightness(1.08); transform: translateY(-1px); }' +
      '.pcs-btn-success {' +
        'background: linear-gradient(135deg, #15803d 0%, #16a34a 100%); color: #ffffff;' +
        'box-shadow: 0 6px 16px rgba(21, 128, 61, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.26);' +
      '}' +
      '.pcs-btn-success:hover { filter: brightness(1.08); transform: translateY(-1px); }' +
      '.pcs-btn-outline {' +
        'background: var(--pcs-surface-inner); color: var(--pcs-ink); border-color: var(--pcs-border-inner);' +
        'box-shadow: inset 0 1px 0 var(--pcs-specular);' +
      '}' +
      '.pcs-btn-outline:hover { background: var(--pcs-surface-hover); border-color: var(--pcs-border); }' +
      '.pcs-btn-ghost { background: transparent; color: var(--pcs-muted); border-color: transparent; min-height: 34px; padding: 0 10px; font-size: 12.5px; border-radius: 10px; }' +
      '.pcs-btn-ghost:hover { background: var(--pcs-nav-hover); color: var(--pcs-ink); }' +
      '.pcs-btn-danger-ghost { background: rgba(239, 68, 68, 0.14); color: var(--pcs-neg); border-color: rgba(248, 113, 113, 0.28); min-height: 34px; padding: 0 10px; font-size: 12.5px; border-radius: 10px; }' +
      '.pcs-btn-danger-ghost:hover { background: rgba(239, 68, 68, 0.24); }' +
      '.pcs-btn:disabled { opacity: 0.5; cursor: not-allowed; }' +
      /* Content viewport */
      '.pcs-content { flex: 1; overflow-y: auto; overflow-x: hidden; padding: 18px 20px 36px 16px; }' +
      '.pcs-container { max-width: 1280px; width: 100%; min-width: 0; margin: 0 auto; display: flex; flex-direction: column; gap: 18px; }' +
      /* Frosted Glass Bento Cards with Smooth Entrance */
      '.pcs-kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; min-width: 0; }' +
      '.pcs-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; min-width: 0; }' +
      '.pcs-grid-billing { display: grid; grid-template-columns: minmax(0, 1.32fr) minmax(340px, 0.92fr); gap: 18px; align-items: start; min-width: 0; }' +
      '.pcs-card {' +
        'position: relative; min-width: 0; max-width: 100%; overflow: hidden; border-radius: 24px; padding: 20px;' +
        'background: var(--pcs-glass-card);' +
        '-webkit-backdrop-filter: blur(26px) saturate(175%); backdrop-filter: blur(26px) saturate(175%);' +
        'border: 1px solid var(--pcs-border);' +
        'box-shadow: var(--pcs-shadow-card), inset 0 1px 0 var(--pcs-specular);' +
        'animation: pcsCardEnter 0.36s cubic-bezier(0.22, 1, 0.36, 1) both;' +
        'transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.25s ease, background 0.30s ease;' +
      '}' +
      '.pcs-card:hover { transform: translateY(-2px); }' +
      '.pcs-kpi-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }' +
      '.pcs-kpi-text { min-width: 0; flex: 1; }' +
      '.pcs-kpi-label { font-size: 12px; font-weight: 700; color: var(--pcs-muted); margin: 0; letter-spacing: -0.005em; }' +
      '.pcs-kpi-val { font-size: 24px; font-weight: 800; color: var(--pcs-ink); margin: 7px 0 6px; line-height: 1.12; letter-spacing: -0.025em; }' +
      '.pcs-kpi-val-sm { font-size: 17px; font-weight: 800; color: var(--pcs-ink); margin: 7px 0 6px; line-height: 1.24; letter-spacing: -0.015em; }' +
      '.pcs-kpi-meta { font-size: 12px; color: var(--pcs-muted); margin: 0; line-height: 1.45; }' +
      '.pcs-kpi-visual { flex-shrink: 0; display: flex; align-items: center; justify-content: center; }' +
      '.pcs-card-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; flex-wrap: wrap; }' +
      '.pcs-card-head > :first-child { flex: 1 1 200px; min-width: 0; }' +
      '.pcs-card-head > :not(:first-child) { flex-shrink: 0; }' +
      '.pcs-card-title { margin: 0; font-size: 15px; font-weight: 800; color: var(--pcs-ink); letter-spacing: -0.015em; }' +
      '.pcs-card-sub { margin: 2px 0 0; font-size: 12px; color: var(--pcs-muted); font-weight: 500; }' +
      /* Inner Translucent Chart Stage */
      '.pcs-chart-stage {' +
        'border-radius: 16px; padding: 14px 12px 10px; background: var(--pcs-surface-inner);' +
        'border: 1px solid var(--pcs-border-inner); transition: background 0.30s ease;' +
      '}' +
      '.pcs-donut-wrap { display: flex; align-items: center; gap: 20px; flex-wrap: wrap; }' +
      '.pcs-donut-legend { flex: 1; min-width: 185px; display: flex; flex-direction: column; gap: 9px; }' +
      '.pcs-legend-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 12.5px; }' +
      '.pcs-legend-left { display: flex; align-items: center; gap: 8px; min-width: 0; }' +
      '.pcs-legend-swatch { width: 10px; height: 10px; border-radius: 3px; flex-shrink: 0; }' +
      '.pcs-legend-name { font-weight: 700; color: var(--pcs-ink-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }' +
      '.pcs-legend-val { font-weight: 800; color: var(--pcs-ink); white-space: nowrap; flex-shrink: 0; }' +
      /* Ranking bars */
      '.pcs-rank-list { display: flex; flex-direction: column; gap: 14px; }' +
      '.pcs-rank-item { display: flex; flex-direction: column; gap: 6px; }' +
      '.pcs-rank-row { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; font-size: 13px; }' +
      '.pcs-rank-name { font-weight: 700; color: var(--pcs-ink); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }' +
      '.pcs-rank-idx { color: var(--pcs-muted); font-weight: 800; margin-right: 6px; font-size: 11.5px; }' +
      '.pcs-rank-meta { font-size: 11.5px; color: var(--pcs-muted); font-weight: 500; }' +
      '.pcs-rank-val { font-weight: 800; color: var(--pcs-ink); white-space: nowrap; flex-shrink: 0; }' +
      '.pcs-bar-track { height: 9px; border-radius: 999px; background: var(--pcs-bar-track); overflow: hidden; }' +
      '.pcs-bar-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #0284c7 0%, #38bdf8 100%); transition: width 0.36s cubic-bezier(0.22, 1, 0.36, 1); }' +
      '.pcs-bar-fill-revenue { background: linear-gradient(90deg, #16a34a 0%, #4ade80 100%); }' +
      '.pcs-bar-fill-accent { background: linear-gradient(90deg, #dc2626 0%, #f87171 100%); }' +
      /* iOS Grouped Inset Surface */
      '.pcs-ios-group {' +
        'border-radius: 16px; background: var(--pcs-surface-inner); border: 1px solid var(--pcs-border-inner); overflow: hidden;' +
      '}' +
      '.pcs-ios-row {' +
        'display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 14px;' +
        'border-bottom: 1px solid var(--pcs-border-inner);' +
      '}' +
      '.pcs-ios-row:last-child { border-bottom: none; }' +
      /* Tables */
      '.pcs-table-wrap { width: 100%; overflow-x: auto; border-radius: 14px; background: var(--pcs-surface-inner); border: 1px solid var(--pcs-border-inner); }' +
      '.pcs-table { width: 100%; border-collapse: collapse; font-size: 13px; }' +
      '.pcs-table th {' +
        'text-align: left; padding: 11px 13px; font-size: 11px; font-weight: 700;' +
        'letter-spacing: 0.03em; color: var(--pcs-muted); border-bottom: 1px solid var(--pcs-border-inner); white-space: nowrap; background: var(--pcs-table-head);' +
      '}' +
      '.pcs-table td { padding: 11px 13px; border-bottom: 1px solid var(--pcs-border-inner); color: var(--pcs-ink); vertical-align: middle; }' +
      '.pcs-table tbody tr:last-child td { border-bottom: none; }' +
      '.pcs-table tbody tr:hover { background: var(--pcs-surface-hover); }' +
      '.pcs-table th.is-right, .pcs-table td.is-right { text-align: right; }' +
      /* Status indicator (unboxed semantic text) */
      '.pcs-status { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 700; white-space: nowrap; }' +
      '.pcs-dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }' +
      /* Form controls */
      '.pcs-form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; align-items: end; }' +
      '.pcs-form-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; align-items: end; }' +
      '.pcs-field { display: flex; flex-direction: column; gap: 5px; }' +
      '.pcs-field-full { grid-column: 1 / -1; }' +
      '.pcs-label { font-size: 11.5px; font-weight: 700; color: var(--pcs-ink-2); letter-spacing: 0.01em; }' +
      '.pcs-input, .pcs-select, .pcs-textarea {' +
        'width: 100%; min-height: 41px; padding: 9px 12px; font-size: 13.5px; color: var(--pcs-ink); background: var(--pcs-surface-input);' +
        'border: 1px solid var(--pcs-border-inner); border-radius: 12px; outline: none; font-family: inherit;' +
        'transition: border-color 0.16s, box-shadow 0.16s, background 0.16s;' +
      '}' +
      '.pcs-input:focus, .pcs-select:focus, .pcs-textarea:focus { border-color: var(--pcs-accent); box-shadow: 0 0 0 3.5px rgba(56, 189, 248, 0.24); }' +
      /* Authentic iOS Segmented Control */
      '.pcs-segmented, .pcs-seg { display: inline-flex; padding: 3px; gap: 2px; border-radius: 12px; background: var(--pcs-seg-bg); border: 1px solid var(--pcs-border-inner); }' +
      '.pcs-seg-btn {' +
        'min-height: 34px; padding: 6px 14px; border: none; border-radius: 9px; background: transparent; color: var(--pcs-muted); font-size: 12.5px; font-weight: 700; cursor: pointer; white-space: nowrap;' +
        'transition: background 0.18s, color 0.18s, box-shadow 0.18s;' +
      '}' +
      '.pcs-seg-btn.is-active { background: var(--pcs-seg-active); color: var(--pcs-ink); box-shadow: 0 2px 10px rgba(0, 0, 0, 0.14); }' +
      /* Service picker list */
      '.pcs-service-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; max-height: 310px; overflow-y: auto; padding-right: 4px; }' +
      '.pcs-service-btn {' +
        'display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 54px; padding: 10px 13px;' +
        'border: 1px solid var(--pcs-border-inner); border-radius: 14px; background: var(--pcs-surface-inner); cursor: pointer; text-align: left;' +
        'transition: border-color 0.16s, background 0.16s, transform 0.16s, box-shadow 0.16s;' +
      '}' +
      '.pcs-service-btn:hover { border-color: var(--pcs-accent); background: var(--pcs-surface-hover); box-shadow: 0 8px 18px rgba(0, 0, 0, 0.12); transform: translateY(-1px); }' +
      '.pcs-service-btn:active { transform: scale(0.985); }' +
      '.pcs-service-btn-name { font-size: 13px; font-weight: 700; color: var(--pcs-ink); line-height: 1.28; }' +
      '.pcs-service-btn-cat { font-size: 11px; color: var(--pcs-muted); margin-top: 2px; font-weight: 500; }' +
      '.pcs-service-btn-price { font-size: 12.5px; font-weight: 800; color: var(--pcs-accent); white-space: nowrap; flex-shrink: 0; }' +
      /* Supplement inline drawer */
      '.pcs-supp-box {' +
        'margin-top: 14px; padding: 14px; border-radius: 16px; background: var(--pcs-supp-bg);' +
        'border: 1px solid var(--pcs-supp-border);' +
      '}' +
      /* Selected cart rows */
      '.pcs-cart-list { display: flex; flex-direction: column; gap: 9px; }' +
      '.pcs-cart-item {' +
        'display: flex; flex-direction: column; gap: 7px; padding: 10px 12px; border-radius: 14px;' +
        'border: 1px solid var(--pcs-border-inner); background: var(--pcs-surface-inner);' +
      '}' +
      '.pcs-cart-row { display: grid; grid-template-columns: minmax(0, 1fr) 62px 104px 32px; gap: 8px; align-items: center; }' +
      '.pcs-cart-detail-inp {' +
        'width: 100%; min-height: 34px; padding: 6px 10px; font-size: 12px; color: var(--pcs-ink-2); background: var(--pcs-surface-input);' +
        'border: 1px solid var(--pcs-border-inner); border-radius: 9px; outline: none; font-family: inherit;' +
      '}' +
      '.pcs-cart-detail-inp:focus { border-color: var(--pcs-accent); }' +
      '.pcs-summary-line { display: flex; justify-content: space-between; align-items: center; font-size: 13px; color: var(--pcs-ink-2); padding: 5px 0; gap: 10px; }' +
      '.pcs-summary-total { border-top: 1px solid var(--pcs-border-inner); margin-top: 8px; padding-top: 10px; font-size: 16px; font-weight: 800; color: var(--pcs-ink); }' +
      /* Patient autocomplete list */
      '.pcs-pat-results { border: 1px solid var(--pcs-border-inner); border-radius: 14px; max-height: 180px; overflow-y: auto; margin-top: 8px; background: var(--pcs-surface-inner); }' +
      '.pcs-pat-option {' +
        'width: 100%; display: flex; justify-content: space-between; align-items: center; gap: 10px;' +
        'padding: 10px 13px; border: none; border-bottom: 1px solid var(--pcs-border-inner); background: transparent; cursor: pointer; text-align: left;' +
      '}' +
      '.pcs-pat-option:last-child { border-bottom: none; }' +
      '.pcs-pat-option:hover, .pcs-pat-option.is-selected { background: rgba(56, 189, 248, 0.14); }' +
      /* Empty state */
      '.pcs-empty { text-align: center; padding: 30px 18px; color: var(--pcs-muted); }' +
      '.pcs-empty-title { margin: 0 0 6px; font-size: 15px; font-weight: 800; color: var(--pcs-ink); }' +
      '.pcs-empty-desc { margin: 0 0 14px; font-size: 13px; color: var(--pcs-muted); max-width: 460px; margin-left: auto; margin-right: auto; line-height: 1.55; }' +
      /* Toolbar row */
      '.pcs-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }' +
      '.pcs-toolbar-left { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; flex: 1; min-width: 200px; }' +
      /* iOS Frosted Modal Sheet */
      '.pcs-modal-backdrop {' +
        'position: fixed; inset: 0; z-index: 9800; background: rgba(6, 12, 24, 0.56);' +
        '-webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px);' +
        'display: flex; align-items: center; justify-content: center; padding: 16px; overflow-y: auto;' +
      '}' +
      '.pcs-modal {' +
        'width: 100%; max-width: 680px; max-height: 92vh; overflow-y: auto; color: var(--pcs-ink);' +
        'background: var(--pcs-glass-modal);' +
        '-webkit-backdrop-filter: blur(30px) saturate(180%); backdrop-filter: blur(30px) saturate(180%);' +
        'border-radius: 26px; border: 1px solid var(--pcs-border); padding: 24px;' +
        'box-shadow: var(--pcs-shadow), inset 0 1px 0 var(--pcs-specular);' +
        'animation: pcsModalPop 0.28s cubic-bezier(0.22, 1, 0.36, 1) both;' +
      '}' +
      '.pcs-modal-wide { max-width: 840px; }' +
      '.pcs-receipt-box {' +
        'border: 1px solid var(--pcs-border-inner); border-radius: 16px; padding: 16px; background: var(--pcs-surface-inner); margin: 12px 0;' +
        'display: flex; justify-content: center;' +
      '}' +
      '.pcs-ticket-paper {' +
        'width: 100%; max-width: 72mm; background: #ffffff; color: #000000; border-radius: 4px; padding: 14px 12px 18px;' +
        'box-shadow: 0 10px 28px rgba(0, 0, 0, 0.22); border: 1px solid #cbd5e1;' +
        'font-family: "SF Mono", "Consolas", "Liberation Mono", "DejaVu Sans Mono", "Courier New", ui-monospace, monospace;' +
        'font-size: 11.5px; line-height: 1.38;' +
      '}' +
      '.pcs-ticket-paper.is-58mm { max-width: 52mm; font-size: 10.5px; padding: 10px 8px 14px; }' +
      '.pcs-ticket-logo-wrap { text-align: center; margin-bottom: 6px; }' +
      '.pcs-ticket-logo { display: inline-block; max-width: 48mm; max-height: 18mm; width: auto; height: auto; object-fit: contain; border: none; background: transparent; padding: 0; border-radius: 0; }' +
      '.pcs-ticket-paper.is-58mm .pcs-ticket-logo { max-width: 36mm; max-height: 14mm; }' +
      '.pcs-ticket-head { text-align: center; }' +
      '.pcs-ticket-clinic { font-size: 13px; font-weight: 800; letter-spacing: 0.02em; text-transform: uppercase; color: #000000; margin: 0; }' +
      '.pcs-ticket-clinic-sub { font-size: 10px; line-height: 1.35; color: #000000; margin: 2px 0 0; }' +
      '.pcs-ticket-rule { border: none; border-top: 1px dashed #000000; margin: 7px 0; }' +
      '.pcs-ticket-rule-solid { border: none; border-top: 1.5px solid #000000; margin: 7px 0; }' +
      '.pcs-ticket-title-bar { text-align: center; font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; margin: 2px 0 4px; color: #000000; }' +
      '.pcs-ticket-kv { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; font-size: 11px; margin: 2px 0; color: #000000; }' +
      '.pcs-ticket-kv-lbl { font-weight: 600; flex-shrink: 0; }' +
      '.pcs-ticket-kv-val { font-weight: 700; text-align: right; word-break: break-word; }' +
      '.pcs-ticket-item { margin: 5px 0; color: #000000; }' +
      '.pcs-ticket-item-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; font-weight: 700; }' +
      '.pcs-ticket-item-name { flex: 1; min-width: 0; word-break: break-word; }' +
      '.pcs-ticket-item-amt { white-space: nowrap; font-variant-numeric: tabular-nums; flex-shrink: 0; }' +
      '.pcs-ticket-item-sub { font-size: 10px; padding-left: 8px; color: #000000; margin-top: 1px; }' +
      '.pcs-ticket-tot-row { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; font-size: 11.5px; margin: 3px 0; color: #000000; }' +
      '.pcs-ticket-tot-net { font-size: 13.5px; font-weight: 800; margin: 5px 0; }' +
      '.pcs-ticket-tot-due { font-size: 12px; font-weight: 800; border: 1px solid #000000; padding: 3px 5px; margin-top: 5px; }' +
      '.pcs-ticket-foot { text-align: center; font-size: 10px; line-height: 1.4; color: #000000; margin-top: 6px; }' +
      '.pcs-ticket-width-bar { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-top: 8px; padding: 8px 12px; border-radius: 12px; background: var(--pcs-surface-inner); border: 1px solid var(--pcs-border-inner); }' +
      '.pcs-quick-strip {' +
        'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;' +
        'padding: 13px 16px; border-radius: 20px; background: var(--pcs-glass-card);' +
        '-webkit-backdrop-filter: blur(22px) saturate(165%); backdrop-filter: blur(22px) saturate(165%);' +
        'border: 1px solid var(--pcs-border); box-shadow: var(--pcs-shadow-card), inset 0 1px 0 var(--pcs-specular);' +
        'animation: pcsCardEnter 0.28s cubic-bezier(0.22, 1, 0.36, 1) both;' +
      '}' +
      '.pcs-quick-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }' +
      '.pcs-curve-legend { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; margin-bottom: 10px; font-size: 12px; font-weight: 600; color: var(--pcs-ink-2); }' +
      '.pcs-curve-leg-item { display: inline-flex; align-items: center; gap: 6px; }' +
      '.pcs-curve-line-dot { width: 14px; height: 4px; border-radius: 999px; display: inline-block; }' +
      '.pcs-cash-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-bottom: 14px; }' +
      '.pcs-cash-tile {' +
        'padding: 12px 13px; border-radius: 14px; background: var(--pcs-surface-inner);' +
        'border: 1px solid var(--pcs-border-inner); box-shadow: inset 0 1px 0 var(--pcs-specular);' +
      '}' +
      '.pcs-cash-tile-lbl { font-size: 11px; font-weight: 700; color: var(--pcs-muted); text-transform: uppercase; letter-spacing: 0.04em; margin: 0; }' +
      '.pcs-cash-tile-val { font-size: 16px; font-weight: 800; color: var(--pcs-ink); margin: 4px 0 0; }' +
      /* Floating Frosted Glass Toast */
      '.pcs-toast {' +
        'position: fixed; bottom: 22px; right: 22px; z-index: 9950; padding: 12px 18px; border-radius: 16px;' +
        'font-size: 13px; font-weight: 700; color: #ffffff; background: rgba(15, 23, 42, 0.90);' +
        '-webkit-backdrop-filter: blur(20px); backdrop-filter: blur(20px);' +
        'border: 1px solid rgba(255, 255, 255, 0.22); box-shadow: 0 16px 34px rgba(0, 0, 0, 0.34); max-width: 400px;' +
        'animation: pcsModalPop 0.24s cubic-bezier(0.22, 1, 0.36, 1) both;' +
      '}' +
      '.pcs-toast.is-error { background: rgba(185, 28, 28, 0.94); }' +
      '.pcs-srv-search { flex: 1 1 190px; min-width: 170px; min-height: 38px; padding: 0 11px; font-size: 12.5px; }' +
      '.pcs-filter-inp { width: 230px; min-height: 36px; }' +
      '.pcs-exp-mini-grid { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 8px; margin-bottom: 14px; padding: 14px; background: var(--pcs-surface-inner); border-radius: 16px; border: 1px solid var(--pcs-border-inner); box-shadow: inset 0 1px 0 var(--pcs-specular); }' +
      '.pcs-mobile-close { display: none; margin-left: auto; width: 34px; height: 34px; border-radius: 10px; border: 1px solid var(--pcs-border-inner); background: var(--pcs-surface-inner); color: var(--pcs-ink); align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0; }' +
      '.pcs-paid-hint { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; font-size: 11px; color: var(--pcs-muted); margin-top: 2px; }' +
      '.pcs-paid-sync-btn { border: none; background: transparent; padding: 0; color: var(--pcs-accent); font-size: 11px; font-weight: 700; cursor: pointer; text-decoration: underline; }' +
      /* Admin route launcher button */
      '#pms-clinic-admin-launcher {' +
        'position: fixed; bottom: 18px; left: 18px; z-index: 9500; display: inline-flex; align-items: center; gap: 8px;' +
        'min-height: 44px; padding: 10px 16px; border-radius: 15px; border: 1px solid rgba(255, 255, 255, 0.3);' +
        'background: linear-gradient(135deg, #0e2a4a 0%, #19477c 100%); color: #ffffff;' +
        'font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, Poppins, sans-serif; font-size: 13px; font-weight: 700; cursor: pointer;' +
        'box-shadow: 0 12px 28px rgba(14, 42, 74, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.28); white-space: nowrap;' +
      '}' +
      '#pms-clinic-admin-launcher:hover { background: linear-gradient(135deg, #12365e 0%, #1d5594 100%); }' +
      /* Print area hidden normally */
      '#pms-clinic-print-sheet { display: none; }' +
      /* OS Accessibility Overrides (Apple HIG) */
      '@media (prefers-reduced-transparency: reduce) {' +
        '.pcs-sidebar, .pcs-topbar, .pcs-card, .pcs-modal { -webkit-backdrop-filter: none !important; backdrop-filter: none !important; background: #ffffff !important; border-color: #cbd5e1 !important; color: #0f172a !important; }' +
        '#pms-clinic-suite-root.is-dark .pcs-sidebar, #pms-clinic-suite-root.is-dark .pcs-topbar, #pms-clinic-suite-root.is-dark .pcs-card, #pms-clinic-suite-root.is-dark .pcs-modal { background: #111827 !important; border-color: #334155 !important; color: #f8fafc !important; }' +
      '}' +
      '@media (prefers-reduced-motion: reduce) {' +
        '#pms-clinic-suite-root *, #pms-clinic-suite-root::before, #pms-clinic-suite-root::after { transition: none !important; animation: none !important; }' +
      '}' +
      /* Responsive */
      '@media (max-width: 1180px) {' +
        '.pcs-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }' +
        '.pcs-grid-billing { grid-template-columns: 1fr; }' +
      '}' +
      '@media (max-width: 860px) {' +
        '#pms-clinic-suite-root > .pcs-mobile-backdrop.is-open { display: block; }' +
        '#pms-clinic-suite-root > .pcs-sidebar {' +
          'position: fixed; top: 10px; bottom: 10px; left: 10px; margin: 0; height: calc(100dvh - 20px); max-width: calc(100vw - 24px); z-index: 9700 !important;' +
          'width: 280px !important; border-radius: 26px !important; overflow: hidden !important;' +
          'transform: translateX(calc(-100% - 36px)); transition: transform 0.26s cubic-bezier(0.22, 1, 0.36, 1);' +
        '}' +
        '#pms-clinic-suite-root > .pcs-sidebar.is-open { transform: translateX(0); box-shadow: 18px 0 50px rgba(0, 0, 0, 0.42); }' +
        '.pcs-main { width: 100%; max-width: 100%; }' +
        '.pcs-mobile-close { display: inline-flex; }' +
        '.pcs-sidebar.is-collapsed .pcs-brand { justify-content: flex-start; padding: 14px 14px 12px; gap: 11px; }' +
        '.pcs-sidebar.is-collapsed .pcs-brand-text { opacity: 1; max-width: 220px; pointer-events: auto; }' +
        '.pcs-sidebar.is-collapsed .pcs-side-viewport { overflow: hidden; }' +
        '.pcs-sidebar.is-collapsed .pcs-side-track { width: 200%; }' +
        '.pcs-sidebar.is-collapsed.is-activity .pcs-side-track { transform: translateX(-50%) !important; }' +
        '.pcs-sidebar.is-collapsed .pcs-side-panel-main { width: 50%; overflow-y: auto; }' +
        '.pcs-sidebar.is-collapsed .pcs-side-panel-activity { display: flex; width: 50%; }' +
        '.pcs-sidebar.is-collapsed .pcs-side-search-pill { width: 100%; height: 38px; padding: 0 11px; justify-content: flex-start; }' +
        '.pcs-sidebar.is-collapsed .pcs-side-search-inp, .pcs-sidebar.is-collapsed .pcs-kbd-hint { display: block; }' +
        '.pcs-sidebar.is-collapsed .pcs-nav-section, .pcs-sidebar.is-collapsed .pcs-group-toggle { display: flex; }' +
        '.pcs-sidebar.is-collapsed .pcs-nav-btn { width: 100%; min-height: 41px; height: auto; padding: 7px 10px; justify-content: space-between; }' +
        '.pcs-sidebar.is-collapsed .pcs-nav-label, .pcs-sidebar.is-collapsed .pcs-nav-right { display: inline-flex; }' +
        '.pcs-sidebar.is-collapsed .pcs-mode-row { width: 100%; padding: 6px 10px; justify-content: space-between; }' +
        '.pcs-sidebar.is-collapsed .pcs-mode-label, .pcs-sidebar.is-collapsed .pcs-switch { display: inline-flex; }' +
        '.pcs-sidebar.is-collapsed .pcs-user-meta { justify-content: flex-start; padding: 8px 10px; background: var(--pcs-surface-inner); border-color: var(--pcs-border-inner); }' +
        '.pcs-sidebar.is-collapsed .pcs-user-text { display: block; }' +
        '.pcs-sidebar.is-collapsed .pcs-side-action { width: 100%; padding: 7px 11px; justify-content: flex-start; }' +
        '.pcs-sidebar.is-collapsed .pcs-side-action-label { display: inline; }' +
        '.pcs-collapse-toggle { display: none; }' +
        '.pcs-menu-toggle { display: inline-flex; }' +
        '.pcs-grid-2 { grid-template-columns: 1fr; }' +
        '.pcs-form-grid-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); }' +
        '.pcs-service-grid { grid-template-columns: 1fr; }' +
        '.pcs-topbar { margin: 10px 12px 0; padding: 10px 12px; border-radius: 18px; }' +
        '.pcs-content { padding: 12px 12px 28px; }' +
        '.pcs-page-sub { display: none; }' +
      '}' +
      '@media (max-width: 560px) {' +
        '.pcs-topbar { min-height: auto; margin: 8px 10px 0; padding: 10px 11px; flex-wrap: wrap; row-gap: 8px; border-radius: 16px; }' +
        '.pcs-topbar-left { width: 100%; gap: 10px; }' +
        '.pcs-menu-toggle { width: 40px; height: 40px; border-radius: 11px; }' +
        '.pcs-page-title { font-size: 15.5px; }' +
        '.pcs-topbar-right { width: 100%; flex-wrap: wrap; gap: 7px; }' +
        '.pcs-topbar-right .pcs-select-sm { flex: 1 0 100%; min-width: 0; height: 40px; font-size: 13px; }' +
        '.pcs-topbar-right .pcs-btn { flex: 1 1 calc(50% - 4px); min-height: 42px; padding: 0 10px; justify-content: center; font-size: 12.5px; }' +
        '.pcs-content { padding: 10px 10px 26px; }' +
        '.pcs-container { gap: 12px; }' +
        '.pcs-btn { min-height: 42px; }' +
        '.pcs-card { padding: 15px 13px; border-radius: 18px; }' +
        '.pcs-card:hover { transform: none; }' +
        '.pcs-card-head { gap: 10px; margin-bottom: 12px; }' +
        '.pcs-card-head > :first-child { flex: 1 1 100%; }' +
        '.pcs-card-head > :not(:first-child) { width: 100%; }' +
        '.pcs-kpi-grid { grid-template-columns: 1fr; gap: 10px; }' +
        '.pcs-kpi-val { font-size: 21px; }' +
        '.pcs-cash-grid { grid-template-columns: 1fr; }' +
        '.pcs-form-grid, .pcs-form-grid-3, .pcs-exp-mini-grid { grid-template-columns: 1fr; }' +
        '.pcs-segmented, .pcs-seg { width: 100%; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }' +
        '.pcs-seg-btn { white-space: normal; line-height: 1.2; padding: 7px 6px; font-size: 12px; text-align: center; min-height: 38px; }' +
        '.pcs-srv-search, .pcs-filter-inp { width: 100% !important; flex: 1 1 100% !important; min-width: 0 !important; }' +
        '.pcs-toolbar { align-items: stretch; }' +
        '.pcs-toolbar-left { width: 100%; min-width: 0; }' +
        '.pcs-toolbar-left .pcs-input, .pcs-toolbar-left .pcs-select-sm { width: 100%; max-width: none !important; }' +
        '.pcs-service-grid { max-height: 260px; padding-right: 0; }' +
        '.pcs-service-btn { padding: 10px 11px; min-height: 50px; }' +
        '.pcs-cart-item { padding: 10px; }' +
        '.pcs-cart-row { grid-template-columns: 70px minmax(0, 1fr) 36px; gap: 8px; }' +
        '.pcs-cart-row > :first-child { grid-column: 1 / -1; }' +
        '.pcs-donut-wrap { flex-direction: column; align-items: center; gap: 14px; }' +
        '.pcs-donut-legend { min-width: 0; width: 100%; }' +
        '.pcs-ios-row { flex-wrap: wrap; gap: 8px; padding: 11px 12px; }' +
        '.pcs-quick-strip { padding: 13px; border-radius: 18px; }' +
        '.pcs-quick-actions { width: 100%; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }' +
        '.pcs-quick-actions .pcs-btn { width: 100%; padding: 6px 8px; font-size: 11.5px; white-space: normal; text-align: center; line-height: 1.2; }' +
        '.pcs-table-wrap { -webkit-overflow-scrolling: touch; }' +
        '.pcs-table th, .pcs-table td { padding: 9px 10px; font-size: 12.5px; }' +
        '.pcs-modal-backdrop { padding: 8px; align-items: flex-end; }' +
        '.pcs-modal { padding: 18px 14px; border-radius: 22px; max-height: 92dvh; }' +
        '.pcs-toast { left: 10px; right: 10px; bottom: 12px; max-width: none; font-size: 12.5px; text-align: center; }' +
        '.pcs-topbar-right .pcs-btn-label-full { display: none; }' +
      '}' +
      '#pms-print-iframe { position: fixed; right: 0; bottom: 0; width: 0; height: 0; border: 0; opacity: 0; pointer-events: none; }' +
      '@media print {' +
        'html, body { background: #ffffff !important; color: #000000 !important; margin: 0 !important; padding: 0 !important; height: auto !important; min-height: 0 !important; overflow: visible !important; display: block !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }' +
        'html body > *:not(#pms-clinic-print-sheet) { display: none !important; }' +
        'html body #pms-clinic-print-sheet { display: block !important; position: static !important; visibility: visible !important; opacity: 1 !important; background: #ffffff !important; color: #000000 !important; padding: 0 !important; margin: 0 auto !important; }' +
        'html body #pms-clinic-print-sheet.is-ticket-80mm { width: 72mm !important; max-width: 72mm !important; }' +
        'html body #pms-clinic-print-sheet.is-ticket-58mm { width: 48mm !important; max-width: 48mm !important; }' +
        'html body #pms-clinic-print-sheet.is-report-a4 { padding: 12mm !important; max-width: 780px !important; width: 100% !important; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif !important; }' +
      '}';
    document.head.appendChild(style);
  }

  function loadAllData(silent) {
    if (!silent) {
      state.loading = true;
      render();
    }
    var monthParam = encodeURIComponent(state.selectedMonth || currentMonthYm());
    return Promise.all([
      apiFetch('/api/clinic/dashboard?month=' + monthParam),
      apiFetch('/api/clinic/patients'),
      apiFetch('/api/clinic/visits?month=' + monthParam),
      apiFetch('/api/clinic/expenses?month=' + monthParam),
    ])
      .then(function (results) {
        state.loading = false;
        var dashRes = results[0];
        if (!dashRes.ok) {
          if (dashRes.status === 401) {
            unmountSuite();
          }
          return;
        }
        var serverDash = dashRes.data || {};
        var serverPatients = (results[1].ok && results[1].data && results[1].data.patients) || [];
        var serverVisits = (results[2].ok && results[2].data && results[2].data.visits) || [];
        var serverExpenses = (results[3].ok && results[3].data && results[3].data.expenses) || [];

        var vault = readVault();
        var serverResetMs = parseTsMs(serverDash.lastResetAt);
        if (vault && serverResetMs > parseTsMs(vault.savedAt)) {
          clearVault();
          vault = null;
        }

        if (
          vault &&
          !serverSyncAttemptedForMount &&
          hasMissingRecordsForServer(vault, serverPatients, serverVisits, serverExpenses)
        ) {
          serverSyncAttemptedForMount = true;
          return syncVaultToServer(vault, false)
            .then(function (syncRes) {
              if (syncRes && syncRes.ok && syncRes.data && syncRes.data.ignoredStale) {
                clearVault();
              }
              return loadAllData(true);
            })
            .catch(function () {
              state.dashboardData = serverDash;
              state.patients = serverPatients;
              state.visits = serverVisits;
              state.expenses = serverExpenses;
              render();
            });
        }

        state.dashboardData = serverDash;
        state.patients = serverPatients;
        state.visits = serverVisits;
        state.expenses = serverExpenses;

        saveVaultSnapshot({
          replaceAll: (state.selectedMonth || currentMonthYm()) === 'all',
          replacePatients: true,
        });

        if (state.patients.length === 0 && !state.billing.selectedPatientId && !state.billing.patientQuery) {
          state.billing.mode = 'new';
        }
        render();
      })
      .catch(function () {
        state.loading = false;
        render();
      });
  }

  function computeBillingDraftTotals() {
    var items = state.billing.items || [];
    var gross = 0;
    for (var i = 0; i < items.length; i++) {
      gross += (Number(items[i].unitPrice) || 0) * (Number(items[i].quantity) || 1);
    }
    var discount = Math.min(gross, Math.max(0, Math.round(Number(state.billing.discount) || 0)));
    var total = Math.max(0, gross - discount);
    var insurance = Math.min(total, Math.max(0, Math.round(Number(state.billing.insuranceCoverage) || 0)));
    var patientDue = Math.max(0, total - insurance);
    var amountPaid = state.billing.amountPaidTouched
      ? Math.min(patientDue, Math.max(0, Math.round(Number(state.billing.amountPaid) || 0)))
      : patientDue;
    var balanceDue = Math.max(0, patientDue - amountPaid);
    return {
      gross: gross,
      discount: discount,
      total: total,
      insurance: insurance,
      patientDue: patientDue,
      amountPaid: amountPaid,
      balanceDue: balanceDue,
    };
  }

  function resetBillingDraft(prefill) {
    state.billing = {
      mode: prefill && prefill.patientId ? 'existing' : state.patients.length > 0 && !(prefill && prefill.newPatient) ? 'existing' : 'new',
      selectedPatientId: (prefill && prefill.patientId) || '',
      patientQuery: '',
      newPatient: {
        name: (prefill && prefill.newPatient && prefill.newPatient.name) || '',
        phone: (prefill && prefill.newPatient && prefill.newPatient.phone) || '',
        address: (prefill && prefill.newPatient && prefill.newPatient.address) || '',
        gender: '',
        birthDate: '',
        insuranceType: 'Particulier',
        insuranceName: '',
      },
      visitDate: todayYmd(),
      practitioner: (prefill && prefill.practitioner) || '',
      categoryFilter: 'all',
      serviceSearch: '',
      items: (prefill && prefill.items) || [],
      discount: 0,
      insuranceCoverage: 0,
      paymentMethod: 'especes',
      amountPaid: '',
      amountPaidTouched: false,
      notes: (prefill && prefill.notes) || '',
      sourceRdvId: (prefill && prefill.sourceRdvId) || '',
      sourceQuoteId: (prefill && prefill.sourceQuoteId) || '',
      supplementDraft: {
        open: false,
        name: '',
        details: '',
        price: '',
      },
    };
  }

  function startBillingFromAppointment(rdv) {
    var matchedTariff = null;
    var tariffs = (state.dashboardData && state.dashboardData.tariffs) || [];
    var spec = String(rdv.specialty || '').toLowerCase();
    for (var i = 0; i < tariffs.length; i++) {
      if (tariffs[i].active && spec && tariffs[i].name.toLowerCase().indexOf(spec) !== -1) {
        matchedTariff = tariffs[i];
        break;
      }
    }
    var items = matchedTariff
      ? [{
          tariffId: matchedTariff.id,
          serviceCode: matchedTariff.code,
          serviceName: matchedTariff.name,
          category: matchedTariff.category,
          unitPrice: matchedTariff.price,
          quantity: 1,
          details: '',
          isSupplement: false,
        }]
      : [];

    // Check if patient already registered by phone
    var normPhone = String(rdv.phone || '').replace(/\s+/g, '');
    var existingPat = null;
    for (var j = 0; j < state.patients.length; j++) {
      if (state.patients[j].phone.replace(/\s+/g, '') === normPhone) {
        existingPat = state.patients[j];
        break;
      }
    }

    resetBillingDraft({
      patientId: existingPat ? existingPat.id : '',
      newPatient: existingPat ? null : { name: rdv.name || '', phone: rdv.phone || '' },
      items: items,
      notes: rdv.specialty ? 'Suite RDV : ' + rdv.specialty : '',
      sourceRdvId: rdv.id || '',
    });
    state.activeTab = 'billing';
    render();
  }

  function startBillingFromQuote(q) {
    var tariffs = (state.dashboardData && state.dashboardData.tariffs) || [];
    var optTariff = null;
    for (var i = 0; i < tariffs.length; i++) {
      if (tariffs[i].category === 'PMS Optique' && tariffs[i].active) {
        optTariff = tariffs[i];
        break;
      }
    }
    var items = optTariff
      ? [{
          tariffId: optTariff.id,
          serviceCode: optTariff.code,
          serviceName: optTariff.name,
          category: optTariff.category,
          unitPrice: optTariff.price,
          quantity: 1,
          details: q.notes ? String(q.notes).slice(0, 200) : '',
          isSupplement: false,
        }]
      : [];
    resetBillingDraft({
      newPatient: { name: q.name || '', phone: q.phone || '' },
      items: items,
      notes: q.notes ? 'PMS Optique : ' + q.notes : 'Suite demande devis PMS Optique',
      sourceQuoteId: q.id || '',
    });
    state.activeTab = 'billing';
    render();
  }

  function addTariffToCart(tariff) {
    var items = state.billing.items;
    var wasEmpty = items.length === 0;
    for (var i = 0; i < items.length; i++) {
      if (items[i].tariffId === tariff.id && !items[i].isSupplement) {
        items[i].quantity += 1;
        render();
        return;
      }
    }
    if (wasEmpty) {
      state.billing.amountPaidTouched = false;
      state.billing.amountPaid = '';
    }
    items.push({
      tariffId: tariff.id,
      serviceCode: tariff.code,
      serviceName: tariff.name,
      category: tariff.category,
      details: '',
      isSupplement: false,
      unitPrice: tariff.price,
      quantity: 1,
    });
    render();
  }

  function addSupplementToCart() {
    var sd = state.billing.supplementDraft;
    var name = String(sd.name || '').trim();
    var price = Math.max(0, Math.round(Number(sd.price) || 0));
    if (!name) {
      showToast('Indiquez le libellé du supplément (ex : Verres anti-reflets, Consommables...).', true);
      return;
    }
    if (state.billing.items.length === 0) {
      state.billing.amountPaidTouched = false;
      state.billing.amountPaid = '';
    }
    state.billing.items.push({
      tariffId: null,
      serviceCode: 'SUPP',
      serviceName: name,
      category: 'Suppléments',
      details: String(sd.details || '').trim(),
      isSupplement: true,
      unitPrice: price,
      quantity: 1,
    });
    state.billing.supplementDraft = { open: false, name: '', details: '', price: '' };
      showToast('Supplément ajouté au ticket : ' + name, false);
    render();
  }

  function submitBillingVisit() {
    var b = state.billing;
    if (b.items.length === 0) {
      showToast('Ajoutez au moins un service ou supplément effectué par le patient.', true);
      return;
    }

    var totals = computeBillingDraftTotals();
    var payload = {
      visitDate: b.visitDate || todayYmd(),
      practitioner: b.practitioner,
      items: b.items.map(function (it) {
        return {
          tariffId: it.tariffId || undefined,
          serviceCode: it.serviceCode,
          serviceName: it.serviceName,
          category: it.category,
          details: it.details || '',
          isSupplement: Boolean(it.isSupplement),
          unitPrice: Number(it.unitPrice) || 0,
          quantity: Number(it.quantity) || 1,
        };
      }),
      discount: totals.discount,
      insuranceCoverage: totals.insurance,
      amountPaid: totals.amountPaid,
      paymentMethod: b.paymentMethod,
      notes: b.notes,
      sourceRdvId: b.sourceRdvId || undefined,
      sourceQuoteId: b.sourceQuoteId || undefined,
    };

    if (b.mode === 'existing') {
      if (!b.selectedPatientId) {
        showToast('Sélectionnez un patient existant ou créez une nouvelle fiche patient.', true);
        return;
      }
      payload.patientId = b.selectedPatientId;
    } else {
      if (!b.newPatient.name.trim() || !b.newPatient.phone.trim()) {
        showToast('Le nom complet et le téléphone du patient sont obligatoires.', true);
        return;
      }
      payload.patient = {
        name: b.newPatient.name.trim(),
        phone: b.newPatient.phone.trim(),
        address: b.newPatient.address.trim(),
        gender: b.newPatient.gender,
        birthDate: b.newPatient.birthDate,
        insuranceType: b.newPatient.insuranceType,
        insuranceName: b.newPatient.insuranceName.trim(),
      };
    }

    dirtyVaultSync = true;
    saveDraftState();

    apiFetch('/api/clinic/visits', { method: 'POST', body: payload }).then(function (res) {
      if (!res.ok) {
        showToast((res.data && res.data.error) || 'Erreur lors de l\'enregistrement.', true);
        return;
      }
      var recordedVisit = res.data.visit;
      if (res.data.patient) upsertVaultItem('patients', res.data.patient);
      upsertVaultItem('visits', recordedVisit);
      dirtyVaultSync = false;
      resetBillingDraft();
      state.activeReceiptVisit = recordedVisit;
      saveDraftState();
      showToast('Passage enregistré (' + recordedVisit.invoiceNumber + '). Ticket de caisse prêt à imprimer.', false);
      loadAllData(true);
    });
  }

  function openQuickExpenseModal() {
    var expCategories = (state.dashboardData && state.dashboardData.expenseCategories) || [];
    state.expenseDraft = {
      label: '',
      amount: '',
      category: expCategories[0] || 'Consommables médicaux',
      date: todayYmd(),
      paymentMethod: 'especes',
      notes: '',
    };
    state.quickExpenseOpen = true;
    render();
  }

  function submitQuickExpense(draft, onSuccess) {
    var lbl = String(draft.label || '').trim();
    var amt = Math.round(Number(draft.amount) || 0);
    if (!lbl || amt <= 0) {
      showToast('Veuillez saisir un libellé et un montant en FCFA supérieur à 0.', true);
      return;
    }
    dirtyVaultSync = true;
    apiFetch('/api/clinic/expenses', {
      method: 'POST',
      body: {
        label: lbl,
        amount: amt,
        category: draft.category || 'Autres charges',
        date: draft.date || todayYmd(),
        paymentMethod: draft.paymentMethod || 'especes',
        notes: String(draft.notes || '').trim(),
      },
    }).then(function (res) {
      if (!res.ok) {
        showToast((res.data && res.data.error) || 'Erreur lors de l\'enregistrement de la dépense.', true);
        return;
      }
      if (res.data && res.data.expense) upsertVaultItem('expenses', res.data.expense);
      dirtyVaultSync = false;
      showToast('Dépense enregistrée (' + formatFcfa(res.data.expense.amount) + '). Courbes et bilan mis à jour.', false);
      if (typeof onSuccess === 'function') onSuccess(res.data.expense);
      saveDraftState();
      loadAllData(true);
    });
  }

  function settleVisitBalance(visit) {
    dirtyVaultSync = true;
    apiFetch('/api/clinic/visits/' + encodeURIComponent(visit.id), {
      method: 'PATCH',
      body: { settleBalance: true },
    }).then(function (res) {
      if (!res.ok) {
        showToast((res.data && res.data.error) || 'Impossible d\'encaisser le solde.', true);
        return;
      }
      if (res.data && res.data.visit) upsertVaultItem('visits', res.data.visit);
      dirtyVaultSync = false;
      showToast('Solde encaissé pour ' + visit.invoiceNumber + ' (' + visit.patientName + ').', false);
      if (state.activeReceiptVisit && state.activeReceiptVisit.id === visit.id && res.data && res.data.visit) {
        state.activeReceiptVisit = res.data.visit;
      }
      loadAllData(true);
    });
  }

  function openPatientProfile(patientId) {
    apiFetch('/api/clinic/patients/' + encodeURIComponent(patientId)).then(function (res) {
      if (!res.ok || !res.data || !res.data.profile) {
        showToast('Impossible de charger le dossier patient.', true);
        return;
      }
      state.selectedPatientProfile = res.data.profile;
      render();
    });
  }

  function downloadMonthlyCsv() {
    var monthParam = encodeURIComponent(state.selectedMonth || currentMonthYm());
    fetch('/api/clinic/report.csv?month=' + monthParam, {
      credentials: 'same-origin',
      headers: getRequestHeaders(false),
    })
      .then(function (res) {
        if (!res.ok) throw new Error('export');
        return res.blob();
      })
      .then(function (blob) {
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'bilan-financier-pms-sokhna-' + (state.selectedMonth || 'complet') + '.csv';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.setTimeout(function () {
          URL.revokeObjectURL(url);
        }, 1200);
        showToast('Export CSV Excel téléchargé.', false);
      })
      .catch(function () {
        showToast('Erreur lors de l\'export CSV.', true);
      });
  }

  function escHtml(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function setDynamicPrintPageRule(pageRuleCss) {
    var st = document.getElementById(DYNAMIC_PAGE_STYLE_ID);
    if (!st) {
      st = document.createElement('style');
      st.id = DYNAMIC_PAGE_STYLE_ID;
      document.head.appendChild(st);
    }
    st.textContent = pageRuleCss || '';
  }

  function formatTicketTime(isoStr) {
    try {
      var d = isoStr ? new Date(isoStr) : new Date();
      if (isNaN(d.getTime())) d = new Date();
      var hh = String(d.getHours()).padStart(2, '0');
      var mm = String(d.getMinutes()).padStart(2, '0');
      return hh + ':' + mm;
    } catch (_e) {
      return '';
    }
  }

  function buildThermalTicketCss(paperWidth) {
    var is58 = paperWidth === '58mm';
    var pageRollMm = is58 ? '58mm' : '80mm';
    var printableMm = is58 ? '48mm' : '72mm';
    var logoMaxW = is58 ? '36mm' : '48mm';
    var logoMaxH = is58 ? '14mm' : '18mm';
    var baseFontSize = is58 ? '10px' : '11px';
    var clinicFontSize = is58 ? '11.5px' : '13px';
    var netFontSize = is58 ? '12px' : '13.5px';

    return (
      '@page { size: ' + pageRollMm + ' auto; margin: 2mm 3mm; }' +
      '* { box-sizing: border-box; }' +
      'html, body {' +
        'margin: 0; padding: 0; background: #ffffff; color: #000000;' +
        'font-family: "SF Mono", "Consolas", "Liberation Mono", "DejaVu Sans Mono", "Courier New", ui-monospace, monospace;' +
        'font-size: ' + baseFontSize + '; line-height: 1.35;' +
        '-webkit-print-color-adjust: exact; print-color-adjust: exact;' +
      '}' +
      '.ticket-sheet {' +
        'width: ' + printableMm + '; max-width: 100%; margin: 0 auto;' +
        'padding: 1.5mm 0.5mm 10mm; background: #ffffff; color: #000000;' +
      '}' +
      '.tk-logo-wrap { text-align: center; margin: 0 0 2mm; }' +
      '.tk-logo { display: inline-block; max-width: ' + logoMaxW + '; max-height: ' + logoMaxH + '; width: auto; height: auto; object-fit: contain; border: none; background: transparent; padding: 0; border-radius: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }' +
      '.tk-center { text-align: center; }' +
      '.tk-clinic { margin: 0; font-size: ' + clinicFontSize + '; font-weight: 800; letter-spacing: 0.02em; text-transform: uppercase; color: #000000; }' +
      '.tk-sub { margin: 1mm 0 0; font-size: ' + (is58 ? '9px' : '9.5px') + '; line-height: 1.3; color: #000000; }' +
      '.tk-rule { border: none; border-top: 1px dashed #000000; margin: 2.2mm 0; }' +
      '.tk-rule-solid { border: none; border-top: 1.5px solid #000000; margin: 2.2mm 0; }' +
      '.tk-title { margin: 1mm 0 1.5mm; text-align: center; font-size: ' + (is58 ? '11px' : '12px') + '; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; }' +
      '.tk-kv { display: flex; justify-content: space-between; align-items: baseline; gap: 2mm; margin: 0.8mm 0; font-size: ' + baseFontSize + '; }' +
      '.tk-kv-lbl { font-weight: 600; flex-shrink: 0; }' +
      '.tk-kv-val { font-weight: 700; text-align: right; word-break: break-word; }' +
      '.tk-notes { margin: 1.5mm 0 0; font-size: ' + (is58 ? '9px' : '9.5px') + '; word-break: break-word; }' +
      '.tk-items-head { display: flex; justify-content: space-between; font-size: ' + (is58 ? '9px' : '9.5px') + '; font-weight: 800; text-transform: uppercase; letter-spacing: 0.03em; margin-bottom: 1mm; }' +
      '.tk-item { margin: 1.8mm 0; }' +
      '.tk-item-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 2.5mm; font-weight: 700; }' +
      '.tk-item-name { flex: 1; min-width: 0; word-break: break-word; }' +
      '.tk-item-amt { white-space: nowrap; font-variant-numeric: tabular-nums; flex-shrink: 0; }' +
      '.tk-item-sub { font-size: ' + (is58 ? '9px' : '9.5px') + '; padding-left: 2.5mm; margin-top: 0.5mm; word-break: break-word; }' +
      '.tk-tot-row { display: flex; justify-content: space-between; align-items: baseline; gap: 2mm; margin: 1mm 0; }' +
      '.tk-tot-net { font-size: ' + netFontSize + '; font-weight: 800; margin: 1.6mm 0; }' +
      '.tk-tot-due { font-size: ' + baseFontSize + '; font-weight: 800; border: 1px solid #000000; padding: 1.2mm 1.8mm; margin-top: 1.5mm; }' +
      '.tk-foot { text-align: center; font-size: ' + (is58 ? '9px' : '9.5px') + '; line-height: 1.38; margin-top: 2mm; }' +
      '@media print { html, body { width: ' + pageRollMm + '; } .ticket-sheet { width: ' + printableMm + '; padding-bottom: 10mm; } }'
    );
  }

  function buildThermalTicketBodyHtml(visit) {
    var payLabels = (state.dashboardData && state.dashboardData.paymentMethodLabels) || {};
    var statusMeta = PAYMENT_STATUS_META[visit.paymentStatus] || { label: visit.paymentStatus || 'Payé' };
    var logoAbs = getTicketLogoSrc();
    var payLabel = payLabels[visit.paymentMethod] || visit.paymentMethod || 'Espèces';
    var visitTime = formatTicketTime(visit.createdAt);
    var editTime = formatTicketTime();

    var itemsHtml = (visit.items || [])
      .map(function (it) {
        var qty = Math.max(1, Number(it.quantity) || 1);
        var prefix = it.isSupplement ? '[SUPPL.] ' : '';
        var qtyTag = qty > 1 ? qty + 'x ' : '';
        var subLines = '';
        if (qty > 1) {
          subLines += '<div class="tk-item-sub">' + escHtml(qty + ' x ' + formatFcfa(it.unitPrice)) + '</div>';
        }
        if (it.details) {
          subLines += '<div class="tk-item-sub">' + escHtml(it.details) + '</div>';
        }
        return (
          '<div class="tk-item">' +
            '<div class="tk-item-row">' +
              '<span class="tk-item-name">' + escHtml(prefix + qtyTag + (it.serviceName || '')) + '</span>' +
              '<span class="tk-item-amt">' + escHtml(formatFcfa(it.lineTotal)) + '</span>' +
            '</div>' +
            subLines +
          '</div>'
        );
      })
      .join('');

    var hasAdjustments = Number(visit.discount) > 0 || Number(visit.insuranceCoverage) > 0;
    var totalsHtml =
      (hasAdjustments
        ? '<div class="tk-tot-row"><span>Sous-total</span><span>' + escHtml(formatFcfa(visit.grossAmount)) + '</span></div>'
        : '') +
      (visit.discount > 0
        ? '<div class="tk-tot-row"><span>Remise</span><span>-' + escHtml(formatFcfa(visit.discount)) + '</span></div>'
        : '') +
      (visit.insuranceCoverage > 0
        ? '<div class="tk-tot-row"><span>Part IPM / Ass.</span><span>-' + escHtml(formatFcfa(visit.insuranceCoverage)) + '</span></div>'
        : '') +
      '<hr class="tk-rule-solid">' +
      '<div class="tk-tot-row tk-tot-net"><span>TOTAL À PAYER</span><span>' + escHtml(formatFcfa(visit.totalAmount)) + '</span></div>' +
      '<div class="tk-tot-row"><span>Réglé (' + escHtml(payLabel) + ')</span><span><strong>' + escHtml(formatFcfa(visit.amountPaid)) + '</strong></span></div>' +
      (visit.balanceDue > 0
        ? '<div class="tk-tot-row tk-tot-due"><span>RESTE À PAYER</span><span>' + escHtml(formatFcfa(visit.balanceDue)) + '</span></div>'
        : '');

    return (
      '<div class="ticket-sheet">' +
        '<div class="tk-logo-wrap">' +
          '<img class="tk-logo" src="' + escHtml(logoAbs) + '" alt="Plateau Médical SOKHNA">' +
        '</div>' +
        '<div class="tk-center">' +
          '<h1 class="tk-clinic">PLATEAU MÉDICAL SOKHNA</h1>' +
          '<p class="tk-sub">Almadies 2, Sortie 9 péage, Rufisque<br>Tél : 33 817 73 17 / 77 900 53 62<br>Ouvert 24h/24 · Dakar</p>' +
        '</div>' +
        '<hr class="tk-rule">' +
        '<div class="tk-title">TICKET DE CAISSE</div>' +
        '<div class="tk-kv"><span class="tk-kv-lbl">Ticket N°</span><span class="tk-kv-val">' + escHtml(visit.invoiceNumber || '') + '</span></div>' +
        '<div class="tk-kv"><span class="tk-kv-lbl">Date</span><span class="tk-kv-val">' + escHtml(formatDateFr(visit.visitDate) + (visitTime ? ' ' + visitTime : '')) + '</span></div>' +
        '<div class="tk-kv"><span class="tk-kv-lbl">Statut</span><span class="tk-kv-val">' + escHtml(String(statusMeta.label || 'Payé').toUpperCase()) + '</span></div>' +
        '<hr class="tk-rule">' +
        '<div class="tk-kv"><span class="tk-kv-lbl">Patient</span><span class="tk-kv-val">' + escHtml((visit.patientName || '') + (visit.patientCode ? ' (' + visit.patientCode + ')' : '')) + '</span></div>' +
        (visit.patientPhone ? '<div class="tk-kv"><span class="tk-kv-lbl">Tél</span><span class="tk-kv-val">' + escHtml(visit.patientPhone) + '</span></div>' : '') +
        (visit.practitioner && visit.practitioner !== 'Non précisé'
          ? '<div class="tk-kv"><span class="tk-kv-lbl">Praticien</span><span class="tk-kv-val">' + escHtml(visit.practitioner) + '</span></div>'
          : '') +
        (visit.notes ? '<div class="tk-notes"><strong>Obs. :</strong> ' + escHtml(visit.notes) + '</div>' : '') +
        '<hr class="tk-rule">' +
        '<div class="tk-items-head"><span>Prestation</span><span>Montant</span></div>' +
        itemsHtml +
        '<hr class="tk-rule">' +
        totalsHtml +
        '<hr class="tk-rule">' +
        '<div class="tk-foot">' +
          '<div><strong>Merci pour votre confiance</strong></div>' +
          '<div>Votre santé mérite l\'excellence</div>' +
          '<div>Édité le ' + escHtml(formatDateFr(todayYmd()) + (editTime ? ' à ' + editTime : '')) + '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function buildPrintableDocumentHtml(title, bodyHtml) {
    return (
      '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>' + escHtml(title) + '</title>' +
      '<style>' +
        '@page { size: A4; margin: 12mm; }' +
        '* { box-sizing: border-box; }' +
        'html, body { margin: 0; padding: 0; background: #ffffff; color: #0f172a; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif; font-size: 13px; line-height: 1.45; -webkit-print-color-adjust: exact; print-color-adjust: exact; }' +
        '.doc-shell { max-width: 780px; margin: 0 auto; padding: 18px 20px; background: #ffffff; }' +
        '.doc-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; border-bottom: 2px solid #0e2a4a; padding-bottom: 12px; margin-bottom: 16px; }' +
        '.doc-brand { display: flex; align-items: center; gap: 12px; }' +
        '.doc-logo { height: 52px; width: auto; object-fit: contain; }' +
        '.doc-title { margin: 0; font-size: 18px; font-weight: 800; color: #0e2a4a; letter-spacing: -0.01em; }' +
        '.doc-sub { margin: 3px 0 0; font-size: 11.5px; color: #475569; }' +
        '.doc-meta { text-align: right; }' +
        '.doc-badge { display: inline-block; padding: 3px 9px; border-radius: 6px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; background: #e0f2fe; color: #0369a1; margin-bottom: 4px; }' +
        '.doc-inv { font-size: 16px; font-weight: 800; color: #0e2a4a; }' +
        '.info-box { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 18px; padding: 12px 14px; border: 1px solid #cbd5e1; border-radius: 10px; background: #f8fafc; margin-bottom: 16px; }' +
        '.info-row { font-size: 12.5px; }' +
        '.info-lbl { color: #64748b; font-weight: 600; }' +
        '.info-val { color: #0f172a; font-weight: 700; }' +
        'table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }' +
        'th { background: #f1f5f9; color: #0e2a4a; font-size: 11.5px; text-transform: uppercase; letter-spacing: 0.03em; padding: 8px 8px; border-bottom: 1.5px solid #0e2a4a; text-align: left; }' +
        'td { padding: 8px 8px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }' +
        '.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }' +
        '.det { display: block; font-size: 11.5px; color: #475569; margin-top: 2px; }' +
        '.totals { width: 310px; max-width: 100%; margin-left: auto; border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px 14px; background: #f8fafc; }' +
        '.tot-row { display: flex; justify-content: space-between; padding: 4px 0; font-size: 13px; }' +
        '.tot-main { border-top: 1.5px solid #cbd5e1; margin-top: 5px; padding-top: 7px; font-size: 14.5px; font-weight: 800; color: #0e2a4a; }' +
        '.tot-due { color: #b91c1c; font-weight: 800; }' +
        '.doc-foot { margin-top: 24px; padding-top: 10px; border-top: 1px dashed #cbd5e1; display: flex; justify-content: space-between; gap: 12px; font-size: 11.5px; color: #475569; }' +
        '@media print { .doc-shell { padding: 0; max-width: none; } }' +
      '</style></head><body><div class="doc-shell">' + bodyHtml + '</div></body></html>'
    );
  }

  function buildPrintableReceiptHtml(visit, paperWidthOverride) {
    var width = paperWidthOverride || state.ticketPaperWidth || '80mm';
    var normalizedWidth = width === '58mm' ? '58mm' : '80mm';
    return (
      '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>' + escHtml('Ticket de caisse ' + (visit.invoiceNumber || 'PMS SOKHNA')) + '</title>' +
      '<style>' + buildThermalTicketCss(normalizedWidth) + '</style>' +
      '</head><body>' +
      buildThermalTicketBodyHtml(visit) +
      '</body></html>'
    );
  }

  function buildPrintableReportHtml(a) {
    var k = a.kpis || {};
    var logoAbs = getTicketLogoSrc();
    var kpiRows = [
      ['Chiffre d\'affaires facturé', formatFcfa(k.totalBilled)],
      ['Recettes encaissées', formatFcfa(k.totalCollected)],
      ['Créances IPM / Assurances', formatFcfa(k.totalInsuranceDue)],
      ['Impayés patients restants', formatFcfa(k.totalPatientBalance)],
      ['Charges & dépenses opérationnelles', formatFcfa(k.totalExpenses)],
      ['Résultat net de la période', formatFcfa(k.netResult) + ' (Marge : ' + k.netMarginPct + '%)'],
      ['Nombre de passages / actes médicaux', k.visitCount + ' passages · ' + k.totalActs + ' actes'],
    ]
      .map(function (pair) {
        return '<tr><td>' + escHtml(pair[0]) + '</td><td class="num"><strong>' + escHtml(pair[1]) + '</strong></td></tr>';
      })
      .join('');

    var srvRows = (a.topServicesByRevenue || [])
      .map(function (s) {
        return (
          '<tr>' +
            '<td>' + escHtml(s.serviceName) + '</td>' +
            '<td>' + escHtml(s.category) + '</td>' +
            '<td class="num">' + escHtml(s.count + ' fois') + '</td>' +
            '<td class="num"><strong>' + escHtml(formatFcfa(s.revenue)) + '</strong></td>' +
            '<td class="num">' + escHtml(s.revenueSharePct + '%') + '</td>' +
          '</tr>'
        );
      })
      .join('');

    var body =
      '<div class="doc-head">' +
        '<div class="doc-brand">' +
          '<img class="doc-logo" src="' + escHtml(logoAbs) + '" alt="Plateau Médical SOKHNA">' +
          '<div>' +
            '<h1 class="doc-title">BILAN FINANCIER MENSUEL — PLATEAU MÉDICAL SOKHNA</h1>' +
            '<p class="doc-sub">Période : ' + escHtml(formatMonthLabel(a.month)) + ' · Almadies 2, Rufisque, Dakar</p>' +
          '</div>' +
        '</div>' +
        '<div class="doc-meta">' +
          '<div class="doc-badge">Comptabilité Clinique</div>' +
          '<div class="doc-sub">Édité le ' + escHtml(formatDateFr(todayYmd())) + '</div>' +
        '</div>' +
      '</div>' +
      '<table><thead><tr><th>Indicateur financier</th><th class="num">Valeur</th></tr></thead><tbody>' + kpiRows + '</tbody></table>' +
      '<h3 style="margin:14px 0 8px;color:#0e2a4a;">Classement des services (Demande & Chiffre d\'affaires)</h3>' +
      '<table><thead><tr><th>Service médical</th><th>Pôle</th><th class="num">Sollicitations</th><th class="num">Revenu généré</th><th class="num">Part CA</th></tr></thead><tbody>' + srvRows + '</tbody></table>' +
      '<div class="doc-foot"><span>Plateau Médical SOKHNA — Administration & Finances</span><span>Période : ' + escHtml(formatMonthLabel(a.month)) + '</span></div>';

    return buildPrintableDocumentHtml('Bilan financier ' + formatMonthLabel(a.month), body);
  }

  function downloadPrintableHtml(htmlContent, filename) {
    try {
      var blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename || 'ticket-pms-sokhna.html';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 1500);
      showToast('Document téléchargé (' + a.download + '). Ouvrez-le pour imprimer si besoin.', false);
    } catch (_e) {
      showToast('Impossible de télécharger le fichier HTML.', true);
    }
  }

  function waitForIframeImages(doc, callback) {
    try {
      if (!doc || !doc.images || doc.images.length === 0) {
        callback();
        return;
      }
      var pending = 0;
      var done = false;
      var finish = function () {
        if (done) return;
        done = true;
        callback();
      };
      var timer = window.setTimeout(finish, 600);
      for (var i = 0; i < doc.images.length; i++) {
        var img = doc.images[i];
        if (!img.complete) {
          pending++;
          var onReady = function () {
            pending--;
            if (pending <= 0) {
              window.clearTimeout(timer);
              finish();
            }
          };
          img.addEventListener('load', onReady, { once: true });
          img.addEventListener('error', onReady, { once: true });
        }
      }
      if (pending === 0) {
        window.clearTimeout(timer);
        finish();
      }
    } catch (_e) {
      callback();
    }
  }

  function buildThermalTicketPrintDom(visit) {
    var payLabels = (state.dashboardData && state.dashboardData.paymentMethodLabels) || {};
    var statusMeta = PAYMENT_STATUS_META[visit.paymentStatus] || { label: visit.paymentStatus || 'Payé' };
    var logoAbs = getTicketLogoSrc();
    var payLabel = payLabels[visit.paymentMethod] || visit.paymentMethod || 'Espèces';
    var visitTime = formatTicketTime(visit.createdAt);
    var editTime = formatTicketTime();

    var root = el('div', 'ticket-sheet');

    var logoWrap = el('div', 'tk-logo-wrap');
    var logoImg = el('img', 'tk-logo');
    logoImg.src = logoAbs;
    logoImg.alt = 'Plateau Médical SOKHNA';
    logoWrap.appendChild(logoImg);
    root.appendChild(logoWrap);

    var center = el('div', 'tk-center');
    center.appendChild(el('h1', 'tk-clinic', 'PLATEAU MÉDICAL SOKHNA'));
    var sub = el('p', 'tk-sub');
    sub.appendChild(document.createTextNode('Almadies 2, Sortie 9 péage, Rufisque'));
    sub.appendChild(el('br'));
    sub.appendChild(document.createTextNode('Tél : 33 817 73 17 / 77 900 53 62'));
    sub.appendChild(el('br'));
    sub.appendChild(document.createTextNode('Ouvert 24h/24 · Dakar'));
    center.appendChild(sub);
    root.appendChild(center);

    root.appendChild(el('hr', 'tk-rule'));
    root.appendChild(el('div', 'tk-title', 'TICKET DE CAISSE'));

    var addKv = function (k, v) {
      var r = el('div', 'tk-kv');
      r.appendChild(el('span', 'tk-kv-lbl', k));
      r.appendChild(el('span', 'tk-kv-val', v));
      root.appendChild(r);
    };
    addKv('Ticket N°', visit.invoiceNumber || '');
    addKv('Date', formatDateFr(visit.visitDate) + (visitTime ? ' ' + visitTime : ''));
    addKv('Statut', String(statusMeta.label || 'Payé').toUpperCase());

    root.appendChild(el('hr', 'tk-rule'));
    addKv('Patient', (visit.patientName || '') + (visit.patientCode ? ' (' + visit.patientCode + ')' : ''));
    if (visit.patientPhone) addKv('Tél', visit.patientPhone);
    if (visit.practitioner && visit.practitioner !== 'Non précisé') addKv('Praticien', visit.practitioner);
    if (visit.notes) {
      var notesDiv = el('div', 'tk-notes');
      var obsB = el('strong', '', 'Obs. : ');
      notesDiv.appendChild(obsB);
      notesDiv.appendChild(document.createTextNode(visit.notes));
      root.appendChild(notesDiv);
    }

    root.appendChild(el('hr', 'tk-rule'));
    var itemsHead = el('div', 'tk-items-head');
    itemsHead.appendChild(el('span', '', 'Prestation'));
    itemsHead.appendChild(el('span', '', 'Montant'));
    root.appendChild(itemsHead);

    (visit.items || []).forEach(function (it) {
      var qty = Math.max(1, Number(it.quantity) || 1);
      var prefix = it.isSupplement ? '[SUPPL.] ' : '';
      var qtyTag = qty > 1 ? qty + 'x ' : '';
      var itemDiv = el('div', 'tk-item');
      var rowDiv = el('div', 'tk-item-row');
      rowDiv.appendChild(el('span', 'tk-item-name', prefix + qtyTag + (it.serviceName || '')));
      rowDiv.appendChild(el('span', 'tk-item-amt', formatFcfa(it.lineTotal)));
      itemDiv.appendChild(rowDiv);
      if (qty > 1) {
        itemDiv.appendChild(el('div', 'tk-item-sub', qty + ' x ' + formatFcfa(it.unitPrice)));
      }
      if (it.details) {
        itemDiv.appendChild(el('div', 'tk-item-sub', it.details));
      }
      root.appendChild(itemDiv);
    });

    root.appendChild(el('hr', 'tk-rule'));
    var addTot = function (lbl, val, cls) {
      var r = el('div', 'tk-tot-row' + (cls ? ' ' + cls : ''));
      r.appendChild(el('span', '', lbl));
      r.appendChild(el('span', '', val));
      root.appendChild(r);
    };
    if (Number(visit.discount) > 0 || Number(visit.insuranceCoverage) > 0) {
      addTot('Sous-total', formatFcfa(visit.grossAmount));
    }
    if (visit.discount > 0) addTot('Remise', '-' + formatFcfa(visit.discount));
    if (visit.insuranceCoverage > 0) addTot('Part IPM / Ass.', '-' + formatFcfa(visit.insuranceCoverage));

    root.appendChild(el('hr', 'tk-rule-solid'));
    addTot('TOTAL À PAYER', formatFcfa(visit.totalAmount), 'tk-tot-net');
    addTot('Réglé (' + payLabel + ')', formatFcfa(visit.amountPaid));
    if (visit.balanceDue > 0) addTot('RESTE À PAYER', formatFcfa(visit.balanceDue), 'tk-tot-due');

    root.appendChild(el('hr', 'tk-rule'));
    var foot = el('div', 'tk-foot');
    var fTop = el('div');
    fTop.appendChild(el('strong', '', 'Merci pour votre confiance'));
    foot.appendChild(fTop);
    foot.appendChild(el('div', '', 'Votre santé mérite l\'excellence'));
    foot.appendChild(el('div', '', 'Édité le ' + formatDateFr(todayYmd()) + (editTime ? ' à ' + editTime : '')));
    root.appendChild(foot);

    return root;
  }

  function triggerIframePrint(htmlContent, toastMessage) {
    var existing = document.getElementById(PRINT_IFRAME_ID);
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }
    var iframe = document.createElement('iframe');
    iframe.id = PRINT_IFRAME_ID;
    iframe.setAttribute('aria-hidden', 'true');
    iframe.tabIndex = -1;

    var fired = false;
    var runPrint = function () {
      if (fired) return;
      fired = true;
      var doc = iframe.contentDocument || (iframe.contentWindow && iframe.contentWindow.document);
      waitForIframeImages(doc, function () {
        window.setTimeout(function () {
          try {
            var win = iframe.contentWindow;
            if (win && typeof win.print === 'function') {
              win.focus();
              win.print();
              showToast(toastMessage || 'Impression lancée.', false);
              return;
            }
          } catch (_e) {}
          try {
            window.print();
          } catch (_e2) {
            showToast('Impression bloquée par ce navigateur : cliquez sur "Télécharger (.html)".', true);
          }
        }, 60);
      });
    };

    iframe.addEventListener('load', runPrint);
    document.body.appendChild(iframe);

    try {
      var doc = iframe.contentDocument || (iframe.contentWindow && iframe.contentWindow.document);
      if (doc) {
        doc.open();
        doc.write(htmlContent);
        doc.close();
        if (doc.readyState === 'complete') {
          runPrint();
        }
        return;
      }
    } catch (_e) {}

    iframe.srcdoc = htmlContent;
  }

  function executeDirectPrint(htmlFallback, filenameFallback, toastMessage) {
    // Synchronously trigger window.print() inside the user's click event
    // so browsers & POS terminals immediately open the printer options dialog.
    var printedSynchronously = false;
    try {
      if (typeof window.print === 'function') {
        try {
          window.focus();
        } catch (_f) {}
        window.print();
        printedSynchronously = true;
      }
    } catch (_e) {
      printedSynchronously = false;
    }

    if (printedSynchronously) {
      showToast(toastMessage || 'Options d\'impression ouvertes.', false);
      return;
    }

    try {
      if (document.execCommand && document.execCommand('print', false, null)) {
        showToast(toastMessage || 'Options d\'impression ouvertes.', false);
        return;
      }
    } catch (_e2) {}

    if (htmlFallback) {
      triggerIframePrint(htmlFallback, toastMessage);
    } else if (filenameFallback) {
      showToast('Utilisez "Télécharger (.html)" pour ouvrir et imprimer ce document.', true);
    }
  }

  function printOfficialReceipt(visit) {
    if (!visit) return;
    preloadTicketLogoDataUrl();
    var paperWidth = state.ticketPaperWidth === '58mm' ? '58mm' : '80mm';
    setDynamicPrintPageRule(
      '@media print {' +
        '@page { size: ' + paperWidth + ' auto; margin: 2mm 3mm; }' +
        'html, body { width: ' + paperWidth + ' !important; max-width: ' + paperWidth + ' !important; }' +
      '}'
    );

    var sheet = document.getElementById(PRINT_AREA_ID);
    if (!sheet) {
      sheet = el('div');
      sheet.id = PRINT_AREA_ID;
      document.body.appendChild(sheet);
    }
    sheet.className = 'is-ticket-' + paperWidth;
    while (sheet.firstChild) sheet.removeChild(sheet.firstChild);

    var scopedStyle = document.createElement('style');
    scopedStyle.textContent =
      '#pms-clinic-print-sheet .ticket-sheet { width: 100%; margin: 0 auto; color: #000000; font-family: "SF Mono", "Consolas", "Liberation Mono", "DejaVu Sans Mono", "Courier New", ui-monospace, monospace; font-size: ' + (paperWidth === '58mm' ? '10px' : '11px') + '; line-height: 1.35; }' +
      '#pms-clinic-print-sheet .tk-logo-wrap { text-align: center; margin: 0 0 2mm; }' +
      '#pms-clinic-print-sheet .tk-logo { display: inline-block; max-width: ' + (paperWidth === '58mm' ? '36mm' : '48mm') + '; max-height: ' + (paperWidth === '58mm' ? '14mm' : '18mm') + '; width: auto; height: auto; object-fit: contain; border: none; background: transparent; padding: 0; border-radius: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }' +
      '#pms-clinic-print-sheet .tk-center { text-align: center; }' +
      '#pms-clinic-print-sheet .tk-clinic { margin: 0; font-size: ' + (paperWidth === '58mm' ? '11.5px' : '13px') + '; font-weight: 800; text-transform: uppercase; }' +
      '#pms-clinic-print-sheet .tk-sub { margin: 1mm 0 0; font-size: 9.5px; line-height: 1.3; }' +
      '#pms-clinic-print-sheet .tk-rule { border: none; border-top: 1px dashed #000000; margin: 2mm 0; }' +
      '#pms-clinic-print-sheet .tk-rule-solid { border: none; border-top: 1.5px solid #000000; margin: 2mm 0; }' +
      '#pms-clinic-print-sheet .tk-title { margin: 1mm 0 1.5mm; text-align: center; font-size: 12px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; }' +
      '#pms-clinic-print-sheet .tk-kv { display: flex; justify-content: space-between; gap: 2mm; margin: 0.8mm 0; }' +
      '#pms-clinic-print-sheet .tk-kv-val { font-weight: 700; text-align: right; }' +
      '#pms-clinic-print-sheet .tk-items-head { display: flex; justify-content: space-between; font-size: 9.5px; font-weight: 800; text-transform: uppercase; }' +
      '#pms-clinic-print-sheet .tk-item { margin: 1.6mm 0; }' +
      '#pms-clinic-print-sheet .tk-item-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 2mm; font-weight: 700; }' +
      '#pms-clinic-print-sheet .tk-item-amt { white-space: nowrap; }' +
      '#pms-clinic-print-sheet .tk-item-sub { font-size: 9.5px; padding-left: 2.5mm; }' +
      '#pms-clinic-print-sheet .tk-tot-row { display: flex; justify-content: space-between; margin: 1mm 0; }' +
      '#pms-clinic-print-sheet .tk-tot-net { font-size: ' + (paperWidth === '58mm' ? '12px' : '13.5px') + '; font-weight: 800; }' +
      '#pms-clinic-print-sheet .tk-tot-due { font-weight: 800; border: 1px solid #000000; padding: 1mm 1.5mm; }' +
      '#pms-clinic-print-sheet .tk-foot { text-align: center; font-size: 9.5px; line-height: 1.38; margin-top: 2mm; padding-bottom: 10mm; }';
    sheet.appendChild(scopedStyle);
    sheet.appendChild(buildThermalTicketPrintDom(visit));

    executeDirectPrint(
      buildPrintableReceiptHtml(visit, paperWidth),
      'ticket-' + (visit.invoiceNumber || 'pms-sokhna') + '.html',
      'Impression du ticket de caisse ouverte (Epson TM-T20II ' + paperWidth + ').'
    );
  }

  function printMonthlyFinancialReport() {
    var dash = state.dashboardData;
    if (!dash || !dash.analytics) return;
    preloadTicketLogoDataUrl();
    var a = dash.analytics;
    var k = a.kpis;
    setDynamicPrintPageRule('@media print { @page { size: A4; margin: 12mm; } }');

    var sheet = document.getElementById(PRINT_AREA_ID);
    if (!sheet) {
      sheet = el('div');
      sheet.id = PRINT_AREA_ID;
      document.body.appendChild(sheet);
    }
    sheet.className = 'is-report-a4';
    while (sheet.firstChild) sheet.removeChild(sheet.firstChild);

    var rptHead = el('div');
    rptHead.style.display = 'flex';
    rptHead.style.alignItems = 'center';
    rptHead.style.gap = '12px';
    rptHead.style.borderBottom = '2px solid #0e2a4a';
    rptHead.style.paddingBottom = '10px';
    rptHead.style.marginBottom = '12px';
    var rptLogo = el('img');
    rptLogo.src = getTicketLogoSrc();
    rptLogo.alt = 'Plateau Médical SOKHNA';
    rptLogo.style.height = '44px';
    rptLogo.style.width = 'auto';
    rptHead.appendChild(rptLogo);
    var rptTitleWrap = el('div');
    var h1 = el('h2', '', 'BILAN FINANCIER MENSUEL — PLATEAU MÉDICAL SOKHNA');
    h1.style.margin = '0 0 3px';
    h1.style.fontSize = '16px';
    h1.style.color = '#0e2a4a';
    rptTitleWrap.appendChild(h1);
    var rptSub = el('p', '', 'Période : ' + formatMonthLabel(a.month) + ' · Almadies 2, Rufisque, Dakar');
    rptSub.style.margin = '0';
    rptSub.style.fontSize = '12px';
    rptTitleWrap.appendChild(rptSub);
    rptHead.appendChild(rptTitleWrap);
    sheet.appendChild(rptHead);

    var kpiTable = el('table');
    kpiTable.style.width = '100%';
    kpiTable.style.borderCollapse = 'collapse';
    kpiTable.style.margin = '14px 0 20px';
    kpiTable.style.fontSize = '13px';
    [
      ['Chiffre d\'affaires facturé', formatFcfa(k.totalBilled)],
      ['Recettes encaissées', formatFcfa(k.totalCollected)],
      ['Créances IPM / Assurances', formatFcfa(k.totalInsuranceDue)],
      ['Impayés patients restants', formatFcfa(k.totalPatientBalance)],
      ['Charges & dépenses opérationnelles', formatFcfa(k.totalExpenses)],
      ['Résultat net de la période', formatFcfa(k.netResult) + ' (Marge : ' + k.netMarginPct + '%)'],
      ['Nombre de passages / actes médicaux', k.visitCount + ' passages · ' + k.totalActs + ' actes'],
    ].forEach(function (pair) {
      var tr = el('tr');
      var td1 = el('td', '', pair[0]);
      td1.style.padding = '7px';
      td1.style.borderBottom = '1px solid #cbd5e1';
      var td2 = el('td', '', pair[1]);
      td2.style.padding = '7px';
      td2.style.borderBottom = '1px solid #cbd5e1';
      td2.style.textAlign = 'right';
      td2.style.fontWeight = 'bold';
      tr.appendChild(td1);
      tr.appendChild(td2);
      kpiTable.appendChild(tr);
    });
    sheet.appendChild(kpiTable);

    var h2 = el('h3', '', 'Classement des services (Demande & Chiffre d\'affaires)');
    sheet.appendChild(h2);
    var srvTable = el('table');
    srvTable.style.width = '100%';
    srvTable.style.borderCollapse = 'collapse';
    srvTable.style.fontSize = '12.5px';
    var trHead = el('tr');
    ['Service médical', 'Pôle', 'Sollicitations', 'Revenu généré', 'Part CA'].forEach(function (lbl, idx) {
      var th = el('th', '', lbl);
      th.style.padding = '6px';
      th.style.borderBottom = '1px solid #334155';
      th.style.textAlign = idx >= 2 ? 'right' : 'left';
      trHead.appendChild(th);
    });
    srvTable.appendChild(trHead);
    (a.topServicesByRevenue || []).forEach(function (s) {
      var tr = el('tr');
      [s.serviceName, s.category, s.count + ' fois', formatFcfa(s.revenue), s.revenueSharePct + '%'].forEach(function (val, idx) {
        var td = el('td', '', val);
        td.style.padding = '6px';
        td.style.borderBottom = '1px solid #e2e8f0';
        td.style.textAlign = idx >= 2 ? 'right' : 'left';
        tr.appendChild(td);
      });
      srvTable.appendChild(tr);
    });
    sheet.appendChild(srvTable);

    executeDirectPrint(
      buildPrintableReportHtml(a),
      'bilan-financier-' + (a.month || 'pms') + '.html',
      'Boîte d\'impression du bilan financier ouverte.'
    );
  }

  function renderStatusSpan(meta) {
    var m = meta || { label: '—', color: 'var(--pcs-muted)', dot: '#94a3b8' };
    var span = el('span', 'pcs-status');
    span.style.color = m.color;
    var dot = el('span', 'pcs-dot');
    dot.style.background = m.dot;
    span.appendChild(dot);
    span.appendChild(document.createTextNode(m.label));
    return span;
  }

  var CHART_PALETTE = [
    '#38bdf8',
    '#22c55e',
    '#f59e0b',
    '#818cf8',
    '#14b8a6',
    '#f43f5e',
  ];

  function buildProgressRingSvg(percent, strokeColor, size) {
    var ns = 'http://www.w3.org/2000/svg';
    var dim = size || 54;
    var r = (dim - 10) / 2;
    var c = 2 * Math.PI * r;
    var pct = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
    var offset = c - (pct / 100) * c;

    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', String(dim));
    svg.setAttribute('height', String(dim));
    svg.setAttribute('viewBox', '0 0 ' + dim + ' ' + dim);
    svg.setAttribute('aria-label', pct + '%');

    var bg = document.createElementNS(ns, 'circle');
    bg.setAttribute('cx', String(dim / 2));
    bg.setAttribute('cy', String(dim / 2));
    bg.setAttribute('r', String(r));
    bg.setAttribute('fill', 'none');
    bg.setAttribute('stroke', 'var(--pcs-svg-grid)');
    bg.setAttribute('stroke-width', '5.5');
    svg.appendChild(bg);

    var fg = document.createElementNS(ns, 'circle');
    fg.setAttribute('cx', String(dim / 2));
    fg.setAttribute('cy', String(dim / 2));
    fg.setAttribute('r', String(r));
    fg.setAttribute('fill', 'none');
    fg.setAttribute('stroke', strokeColor || 'var(--pcs-accent)');
    fg.setAttribute('stroke-width', '5.5');
    fg.setAttribute('stroke-linecap', 'round');
    fg.setAttribute('stroke-dasharray', String(c.toFixed(2)));
    fg.setAttribute('stroke-dashoffset', String(offset.toFixed(2)));
    fg.setAttribute('transform', 'rotate(-90 ' + (dim / 2) + ' ' + (dim / 2) + ')');
    svg.appendChild(fg);

    var txt = document.createElementNS(ns, 'text');
    txt.setAttribute('x', String(dim / 2));
    txt.setAttribute('y', String(dim / 2 + 4));
    txt.setAttribute('text-anchor', 'middle');
    txt.setAttribute('font-size', '11');
    txt.setAttribute('font-weight', '800');
    txt.setAttribute('fill', 'var(--pcs-ink)');
    txt.textContent = pct + '%';
    svg.appendChild(txt);

    return svg;
  }

  function buildSparklineSvg(dailySeries, strokeColor) {
    var ns = 'http://www.w3.org/2000/svg';
    var w = 74;
    var h = 42;
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', String(w));
    svg.setAttribute('height', String(h));
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    svg.setAttribute('aria-hidden', 'true');

    var pts = (dailySeries || []).slice(-8).map(function (d) {
      return Number(d.visits) || 0;
    });
    if (pts.length === 0) pts = [0, 0, 0, 0];
    if (pts.length === 1) pts = [0, pts[0]];
    var maxV = Math.max.apply(null, pts.concat([1]));
    var coords = pts.map(function (val, idx) {
      var x = 4 + (idx / Math.max(1, pts.length - 1)) * (w - 8);
      var y = h - 6 - (val / maxV) * (h - 14);
      return [x, y];
    });

    var lineD = coords
      .map(function (c, i) {
        return (i === 0 ? 'M' : 'L') + c[0].toFixed(1) + ' ' + c[1].toFixed(1);
      })
      .join(' ');
    var areaD = lineD + ' L' + coords[coords.length - 1][0].toFixed(1) + ' ' + (h - 4) + ' L' + coords[0][0].toFixed(1) + ' ' + (h - 4) + ' Z';

    var area = document.createElementNS(ns, 'path');
    area.setAttribute('d', areaD);
    area.setAttribute('fill', strokeColor || '#0284c7');
    area.setAttribute('fill-opacity', '0.14');
    svg.appendChild(area);

    var path = document.createElementNS(ns, 'path');
    path.setAttribute('d', lineD);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', strokeColor || '#0284c7');
    path.setAttribute('stroke-width', '2.2');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(path);

    var last = coords[coords.length - 1];
    var dot = document.createElementNS(ns, 'circle');
    dot.setAttribute('cx', last[0].toFixed(1));
    dot.setAttribute('cy', last[1].toFixed(1));
    dot.setAttribute('r', '3.2');
    dot.setAttribute('fill', strokeColor || '#0284c7');
    svg.appendChild(dot);

    return svg;
  }

  function buildDonutChartSvg(segments, centerVal, centerSub) {
    var ns = 'http://www.w3.org/2000/svg';
    var size = 166;
    var r = 60;
    var strokeW = 19;
    var c = 2 * Math.PI * r;

    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
    svg.style.flexShrink = '0';

    var track = document.createElementNS(ns, 'circle');
    track.setAttribute('cx', String(size / 2));
    track.setAttribute('cy', String(size / 2));
    track.setAttribute('r', String(r));
    track.setAttribute('fill', 'none');
    track.setAttribute('stroke', 'var(--pcs-svg-grid)');
    track.setAttribute('stroke-width', String(strokeW));
    svg.appendChild(track);

    var total = 0;
    for (var i = 0; i < segments.length; i++) total += Math.max(0, Number(segments[i].value) || 0);

    var acc = 0;
    if (total > 0) {
      for (var s = 0; s < segments.length; s++) {
        var seg = segments[s];
        var val = Math.max(0, Number(seg.value) || 0);
        if (val <= 0) continue;
        var frac = val / total;
        var arcLen = Math.max(2, frac * c - (segments.length > 1 ? 2.5 : 0));
        var circle = document.createElementNS(ns, 'circle');
        circle.setAttribute('cx', String(size / 2));
        circle.setAttribute('cy', String(size / 2));
        circle.setAttribute('r', String(r));
        circle.setAttribute('fill', 'none');
        circle.setAttribute('stroke', seg.color || CHART_PALETTE[s % CHART_PALETTE.length]);
        circle.setAttribute('stroke-width', String(strokeW));
        circle.setAttribute('stroke-dasharray', arcLen.toFixed(2) + ' ' + (c - arcLen).toFixed(2));
        circle.setAttribute('stroke-dashoffset', String((-acc).toFixed(2)));
        circle.setAttribute('transform', 'rotate(-90 ' + (size / 2) + ' ' + (size / 2) + ')');
        var tt = document.createElementNS(ns, 'title');
        tt.textContent = seg.label + ' : ' + formatFcfa(val) + ' (' + Math.round(frac * 100) + '%)';
        circle.appendChild(tt);
        svg.appendChild(circle);
        acc += frac * c;
      }
    }

    var t1 = document.createElementNS(ns, 'text');
    t1.setAttribute('x', String(size / 2));
    t1.setAttribute('y', String(size / 2 - 2));
    t1.setAttribute('text-anchor', 'middle');
    t1.setAttribute('font-size', '15');
    t1.setAttribute('font-weight', '800');
    t1.setAttribute('fill', 'var(--pcs-ink)');
    t1.textContent = centerVal || '0 FCFA';
    svg.appendChild(t1);

    var t2 = document.createElementNS(ns, 'text');
    t2.setAttribute('x', String(size / 2));
    t2.setAttribute('y', String(size / 2 + 15));
    t2.setAttribute('text-anchor', 'middle');
    t2.setAttribute('font-size', '10.5');
    t2.setAttribute('font-weight', '600');
    t2.setAttribute('fill', 'var(--pcs-muted)');
    t2.textContent = centerSub || 'CA Total';
    svg.appendChild(t2);

    return svg;
  }

  function buildStackedBarSvg(segments) {
    var wrap = el('div');
    wrap.style.display = 'flex';
    wrap.style.width = '100%';
    wrap.style.height = '14px';
    wrap.style.borderRadius = '999px';
    wrap.style.overflow = 'hidden';
    wrap.style.background = 'var(--pcs-bar-track)';
    wrap.style.gap = '2px';
    wrap.style.marginBottom = '14px';

    var total = 0;
    for (var i = 0; i < segments.length; i++) total += Math.max(0, Number(segments[i].value) || 0);
    if (total <= 0) return wrap;

    segments.forEach(function (seg, idx) {
      var val = Math.max(0, Number(seg.value) || 0);
      if (val <= 0) return;
      var piece = el('div');
      piece.style.width = Math.max(3, (val / total) * 100) + '%';
      piece.style.height = '100%';
      piece.style.background = seg.color || CHART_PALETTE[idx % CHART_PALETTE.length];
      piece.title = seg.label + ' : ' + formatFcfa(val);
      wrap.appendChild(piece);
    });
    return wrap;
  }

  function buildDailyChartSvg(dailySeries) {
    var ns = 'http://www.w3.org/2000/svg';
    var width = 620;
    var height = 205;
    var padL = 56;
    var padR = 18;
    var padT = 18;
    var padB = 34;
    var plotW = width - padL - padR;
    var plotH = height - padT - padB;

    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    svg.style.width = '100%';
    svg.style.height = 'auto';
    svg.style.display = 'block';

    // Gradient defs for Liquid Glass column fill & trend area
    var defs = document.createElementNS(ns, 'defs');
    var barGrad = document.createElementNS(ns, 'linearGradient');
    barGrad.setAttribute('id', 'pcsColGrad');
    barGrad.setAttribute('x1', '0');
    barGrad.setAttribute('y1', '0');
    barGrad.setAttribute('x2', '0');
    barGrad.setAttribute('y2', '1');
    var s1 = document.createElementNS(ns, 'stop');
    s1.setAttribute('offset', '0%');
    s1.setAttribute('stop-color', '#0284c7');
    var s2 = document.createElementNS(ns, 'stop');
    s2.setAttribute('offset', '100%');
    s2.setAttribute('stop-color', '#0e2a4a');
    barGrad.appendChild(s1);
    barGrad.appendChild(s2);
    defs.appendChild(barGrad);

    var areaGrad = document.createElementNS(ns, 'linearGradient');
    areaGrad.setAttribute('id', 'pcsAreaGrad');
    areaGrad.setAttribute('x1', '0');
    areaGrad.setAttribute('y1', '0');
    areaGrad.setAttribute('x2', '0');
    areaGrad.setAttribute('y2', '1');
    var a1 = document.createElementNS(ns, 'stop');
    a1.setAttribute('offset', '0%');
    a1.setAttribute('stop-color', '#007aff');
    a1.setAttribute('stop-opacity', '0.20');
    var a2 = document.createElementNS(ns, 'stop');
    a2.setAttribute('offset', '100%');
    a2.setAttribute('stop-color', '#007aff');
    a2.setAttribute('stop-opacity', '0.01');
    areaGrad.appendChild(a1);
    areaGrad.appendChild(a2);
    defs.appendChild(areaGrad);
    svg.appendChild(defs);

    var data = dailySeries.slice(-14);
    var maxVal = 10000;
    for (var i = 0; i < data.length; i++) {
      if (data[i].billed > maxVal) maxVal = data[i].billed;
      if (data[i].collected > maxVal) maxVal = data[i].collected;
    }

    // Horizontal dashed gridlines
    for (var g = 0; g <= 3; g++) {
      var ratio = g / 3;
      var y = padT + plotH - ratio * plotH;
      var line = document.createElementNS(ns, 'line');
      line.setAttribute('x1', String(padL));
      line.setAttribute('x2', String(width - padR));
      line.setAttribute('y1', String(y));
      line.setAttribute('y2', String(y));
      line.setAttribute('stroke', g === 0 ? 'var(--pcs-svg-grid-zero)' : 'var(--pcs-svg-grid)');
      line.setAttribute('stroke-width', '1');
      if (g > 0) line.setAttribute('stroke-dasharray', '4 4');
      svg.appendChild(line);

      var tickLbl = document.createElementNS(ns, 'text');
      tickLbl.setAttribute('x', String(padL - 8));
      tickLbl.setAttribute('y', String(y + 4));
      tickLbl.setAttribute('text-anchor', 'end');
      tickLbl.setAttribute('font-size', '10.5');
      tickLbl.setAttribute('font-weight', '600');
      tickLbl.setAttribute('fill', 'var(--pcs-muted)');
      tickLbl.textContent = formatCompactFcfa(maxVal * ratio);
      svg.appendChild(tickLbl);
    }

    var slotW = plotW / Math.max(1, data.length);
    var barW = Math.min(34, Math.max(12, slotW * 0.44));
    var trendPts = [];

    for (var d = 0; d < data.length; d++) {
      var pt = data[d];
      var cx = padL + slotW * d + slotW / 2;

      var billedH = Math.max(3, (pt.billed / maxVal) * plotH);
      var colH = Math.max(pt.collected > 0 ? 3 : 0, (pt.collected / maxVal) * plotH);
      var colTopY = padT + plotH - colH;
      trendPts.push([cx, colTopY]);

      var rectBilled = document.createElementNS(ns, 'rect');
      rectBilled.setAttribute('x', String(cx - barW / 2));
      rectBilled.setAttribute('y', String(padT + plotH - billedH));
      rectBilled.setAttribute('width', String(barW));
      rectBilled.setAttribute('height', String(billedH));
      rectBilled.setAttribute('rx', '6');
      rectBilled.setAttribute('fill', 'rgba(148, 163, 184, 0.34)');
      var titleB = document.createElementNS(ns, 'title');
      titleB.textContent = formatDateFr(pt.date) + ' — Facturé : ' + formatFcfa(pt.billed) + ' · Encaissé : ' + formatFcfa(pt.collected);
      rectBilled.appendChild(titleB);
      svg.appendChild(rectBilled);

      if (colH > 0) {
        var rectCol = document.createElementNS(ns, 'rect');
        rectCol.setAttribute('x', String(cx - barW / 2));
        rectCol.setAttribute('y', String(colTopY));
        rectCol.setAttribute('width', String(barW));
        rectCol.setAttribute('height', String(colH));
        rectCol.setAttribute('rx', '6');
        rectCol.setAttribute('fill', 'url(#pcsColGrad)');
        var titleC = document.createElementNS(ns, 'title');
        titleC.textContent = formatDateFr(pt.date) + ' — Encaissé : ' + formatFcfa(pt.collected) + ' (' + pt.visits + ' passage(s))';
        rectCol.appendChild(titleC);
        svg.appendChild(rectCol);
      }

      var xLbl = document.createElementNS(ns, 'text');
      xLbl.setAttribute('x', String(cx));
      xLbl.setAttribute('y', String(height - 10));
      xLbl.setAttribute('text-anchor', 'middle');
      xLbl.setAttribute('font-size', '10.5');
      xLbl.setAttribute('font-weight', '600');
      xLbl.setAttribute('fill', 'var(--pcs-muted)');
      xLbl.textContent = pt.date.slice(8, 10) + '/' + pt.date.slice(5, 7);
      svg.appendChild(xLbl);
    }

    // Smooth overlay trend curve when >= 2 days
    if (trendPts.length >= 2) {
      var lineD = trendPts
        .map(function (c, idx) {
          return (idx === 0 ? 'M' : 'L') + c[0].toFixed(1) + ' ' + c[1].toFixed(1);
        })
        .join(' ');
      var areaD = lineD + ' L' + trendPts[trendPts.length - 1][0].toFixed(1) + ' ' + (padT + plotH) + ' L' + trendPts[0][0].toFixed(1) + ' ' + (padT + plotH) + ' Z';

      var areaPath = document.createElementNS(ns, 'path');
      areaPath.setAttribute('d', areaD);
      areaPath.setAttribute('fill', 'url(#pcsAreaGrad)');
      areaPath.setAttribute('pointer-events', 'none');
      svg.appendChild(areaPath);

      var linePath = document.createElementNS(ns, 'path');
      linePath.setAttribute('d', lineD);
      linePath.setAttribute('class', 'pcs-curve-stroke');
      linePath.setAttribute('fill', 'none');
      linePath.setAttribute('stroke', '#38bdf8');
      linePath.setAttribute('stroke-width', '2.4');
      linePath.setAttribute('stroke-linecap', 'round');
      linePath.setAttribute('stroke-linejoin', 'round');
      linePath.setAttribute('pointer-events', 'none');
      svg.appendChild(linePath);

      trendPts.forEach(function (c) {
        var node = document.createElementNS(ns, 'circle');
        node.setAttribute('cx', c[0].toFixed(1));
        node.setAttribute('cy', c[1].toFixed(1));
        node.setAttribute('r', '4');
        node.setAttribute('fill', 'var(--pcs-dot-fill)');
        node.setAttribute('stroke', '#38bdf8');
        node.setAttribute('stroke-width', '2.2');
        node.setAttribute('pointer-events', 'none');
        svg.appendChild(node);
      });
    }

    return svg;
  }

  /* Smooth Multi-Series Financial Curve Chart (Recettes vs Dépenses vs Résultat Net) */
  function buildSmoothPath(coords) {
    if (!coords || coords.length === 0) return '';
    if (coords.length === 1) return 'M' + coords[0][0].toFixed(1) + ' ' + coords[0][1].toFixed(1);
    var d = 'M' + coords[0][0].toFixed(1) + ' ' + coords[0][1].toFixed(1);
    for (var i = 0; i < coords.length - 1; i++) {
      var p0 = coords[i];
      var p1 = coords[i + 1];
      var midX = ((p0[0] + p1[0]) / 2).toFixed(1);
      d += ' C' + midX + ' ' + p0[1].toFixed(1) + ', ' + midX + ' ' + p1[1].toFixed(1) + ', ' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1);
    }
    return d;
  }

  function buildFinancialCurvesSvg(series, mode) {
    var ns = 'http://www.w3.org/2000/svg';
    var width = 660;
    var height = 228;
    var padL = 64;
    var padR = 32;
    var padT = 18;
    var padB = 34;
    var plotW = width - padL - padR;
    var plotH = height - padT - padB;

    var wrap = el('div');

    // Legend row
    var legend = el('div', 'pcs-curve-legend');
    [
      { lbl: 'Recettes encaissées', color: '#0284c7' },
      { lbl: 'Dépenses', color: '#dc2626' },
      { lbl: 'Résultat net', color: '#16a34a' },
    ].forEach(function (item) {
      var li = el('span', 'pcs-curve-leg-item');
      var bar = el('span', 'pcs-curve-line-dot');
      bar.style.background = item.color;
      li.appendChild(bar);
      li.appendChild(document.createTextNode(item.lbl));
      legend.appendChild(li);
    });
    wrap.appendChild(legend);

    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    svg.setAttribute('class', 'pcs-finance-curve-svg');
    svg.style.width = '100%';
    svg.style.height = 'auto';
    svg.style.display = 'block';

    var uid = 'fc' + Math.floor(Math.random() * 100000);
    var defs = document.createElementNS(ns, 'defs');
    var makeAreaGrad = function (id, hex, topOp) {
      var g = document.createElementNS(ns, 'linearGradient');
      g.setAttribute('id', id);
      g.setAttribute('x1', '0');
      g.setAttribute('y1', '0');
      g.setAttribute('x2', '0');
      g.setAttribute('y2', '1');
      var st1 = document.createElementNS(ns, 'stop');
      st1.setAttribute('offset', '0%');
      st1.setAttribute('stop-color', hex);
      st1.setAttribute('stop-opacity', String(topOp));
      var st2 = document.createElementNS(ns, 'stop');
      st2.setAttribute('offset', '100%');
      st2.setAttribute('stop-color', hex);
      st2.setAttribute('stop-opacity', '0.01');
      g.appendChild(st1);
      g.appendChild(st2);
      defs.appendChild(g);
    };
    makeAreaGrad(uid + 'Rev', '#0284c7', 0.22);
    makeAreaGrad(uid + 'Exp', '#dc2626', 0.14);
    makeAreaGrad(uid + 'Net', '#16a34a', 0.16);
    svg.appendChild(defs);

    var data = (series || []).slice(mode === 'daily' ? -14 : -6);
    if (data.length === 0) {
      data = [{ month: currentMonthYm(), date: todayYmd(), collected: 0, expenses: 0, net: 0, billed: 0 }];
    }

    var maxVal = 10000;
    var minVal = 0;
    for (var i = 0; i < data.length; i++) {
      var d = data[i];
      if (d.collected > maxVal) maxVal = d.collected;
      if (d.expenses > maxVal) maxVal = d.expenses;
      if (d.net > maxVal) maxVal = d.net;
      if (d.net < minVal) minVal = d.net;
    }
    var span = Math.max(1000, maxVal - minVal);
    var toY = function (val) {
      return padT + plotH - ((val - minVal) / span) * plotH;
    };
    var zeroY = toY(0);

    // Horizontal gridlines & FCFA Y-axis
    for (var g = 0; g <= 4; g++) {
      var ratio = g / 4;
      var tickVal = minVal + span * ratio;
      var y = toY(tickVal);
      var line = document.createElementNS(ns, 'line');
      line.setAttribute('x1', String(padL));
      line.setAttribute('x2', String(width - padR));
      line.setAttribute('y1', String(y));
      line.setAttribute('y2', String(y));
      line.setAttribute('stroke', Math.abs(tickVal) < 1 ? 'var(--pcs-svg-grid-zero)' : 'var(--pcs-svg-grid)');
      line.setAttribute('stroke-width', '1');
      if (Math.abs(tickVal) >= 1) line.setAttribute('stroke-dasharray', '4 4');
      svg.appendChild(line);

      var tickLbl = document.createElementNS(ns, 'text');
      tickLbl.setAttribute('x', String(padL - 8));
      tickLbl.setAttribute('y', String(y + 4));
      tickLbl.setAttribute('text-anchor', 'end');
      tickLbl.setAttribute('font-size', '11.5');
      tickLbl.setAttribute('font-weight', '600');
      tickLbl.setAttribute('fill', 'var(--pcs-muted)');
      tickLbl.textContent = formatCompactFcfa(tickVal);
      svg.appendChild(tickLbl);
    }

    var revPts = [];
    var expPts = [];
    var netPts = [];
    var stepX = data.length > 1 ? plotW / (data.length - 1) : 0;

    for (var k = 0; k < data.length; k++) {
      var pt = data[k];
      var cx = data.length > 1 ? padL + stepX * k : padL + plotW / 2;
      revPts.push([cx, toY(pt.collected || 0), pt]);
      expPts.push([cx, toY(pt.expenses || 0), pt]);
      netPts.push([cx, toY(pt.net || 0), pt]);

      var xLbl = document.createElementNS(ns, 'text');
      xLbl.setAttribute('x', String(cx));
      xLbl.setAttribute('y', String(height - 9));
      xLbl.setAttribute('text-anchor', 'middle');
      xLbl.setAttribute('font-size', '11.5');
      xLbl.setAttribute('font-weight', '600');
      xLbl.setAttribute('fill', 'var(--pcs-muted)');
      xLbl.textContent = mode === 'daily'
        ? String(pt.date || '').slice(8, 10) + '/' + String(pt.date || '').slice(5, 7)
        : formatShortMonth(pt.month);
      svg.appendChild(xLbl);
    }

    var drawSeries = function (pts, strokeColor, areaGradId, keyLabel, valueField) {
      if (pts.length >= 2) {
        var pathD = buildSmoothPath(pts);
        var areaD = pathD + ' L' + pts[pts.length - 1][0].toFixed(1) + ' ' + zeroY.toFixed(1) + ' L' + pts[0][0].toFixed(1) + ' ' + zeroY.toFixed(1) + ' Z';
        var area = document.createElementNS(ns, 'path');
        area.setAttribute('d', areaD);
        area.setAttribute('fill', 'url(#' + areaGradId + ')');
        svg.appendChild(area);

        var curve = document.createElementNS(ns, 'path');
        curve.setAttribute('d', pathD);
        curve.setAttribute('class', 'pcs-curve-stroke');
        curve.setAttribute('fill', 'none');
        curve.setAttribute('stroke', strokeColor);
        curve.setAttribute('stroke-width', '2.6');
        curve.setAttribute('stroke-linecap', 'round');
        curve.setAttribute('stroke-linejoin', 'round');
        svg.appendChild(curve);
      }

      pts.forEach(function (c) {
        var dot = document.createElementNS(ns, 'circle');
        dot.setAttribute('cx', c[0].toFixed(1));
        dot.setAttribute('cy', c[1].toFixed(1));
        dot.setAttribute('r', '4.2');
        dot.setAttribute('fill', 'var(--pcs-dot-fill)');
        dot.setAttribute('stroke', strokeColor);
        dot.setAttribute('stroke-width', '2.4');
        var t = document.createElementNS(ns, 'title');
        var when = mode === 'daily' ? formatDateFr(c[2].date) : formatMonthLabel(c[2].month);
        t.textContent = when + ' — ' + keyLabel + ' : ' + formatFcfa(c[2][valueField] || 0);
        dot.appendChild(t);
        svg.appendChild(dot);
      });
    };

    drawSeries(revPts, '#38bdf8', uid + 'Rev', 'Recettes encaissées', 'collected');
    drawSeries(expPts, '#f87171', uid + 'Exp', 'Dépenses', 'expenses');
    drawSeries(netPts, '#4ade80', uid + 'Net', 'Résultat net', 'net');

    wrap.appendChild(svg);
    return wrap;
  }

  /* =========================================================================
   * VIEW 1: TABLEAU DE BORD COMPLET (iOS Liquid Glass, Courbes & Pilotage)
   * ========================================================================= */
  function renderDashboardView() {
    var wrap = el('div', 'pcs-container');
    var dash = state.dashboardData;
    if (!dash || !dash.analytics) {
      wrap.appendChild(el('div', 'pcs-card pcs-empty', 'Chargement du tableau de bord clinique...'));
      return wrap;
    }

    var a = dash.analytics;
    var k = a.kpis;
    var collectionPct = typeof k.collectionRatePct === 'number'
      ? k.collectionRatePct
      : (k.totalBilled > 0 ? Math.min(100, Math.round((k.totalCollected / k.totalBilled) * 100)) : 0);

    // Quick Clinic Command Strip (Essential 1-click actions)
    var quickStrip = el('div', 'pcs-quick-strip');
    var qMeta = el('div');
    var qTitle = el('div', '', 'Actions rapides · ' + formatMonthLabel(a.month));
    qTitle.style.fontWeight = '800';
    qTitle.style.fontSize = '13.5px';
    qTitle.style.color = 'var(--pcs-ink)';
    qMeta.appendChild(qTitle);
    qMeta.appendChild(
      el(
        'div',
        'pcs-rank-meta pcs-num',
        'Caisse du jour : ' + formatFcfa(k.todayNetCash || 0) + ' net · ' + k.todayVisitsCount + ' passage(s) aujourd\'hui',
      ),
    );
    quickStrip.appendChild(qMeta);

    var qBtns = el('div', 'pcs-quick-actions');
    if (!isCurrentUserReadOnly()) {
      var qBill = el('button', 'pcs-btn pcs-btn-primary');
      qBill.type = 'button';
      qBill.appendChild(createSvgIcon(ICONS.plus, 14));
      qBill.appendChild(document.createTextNode('Nouveau passage'));
      qBill.addEventListener('click', function () {
        state.activeTab = 'billing';
        render();
      });
      qBtns.appendChild(qBill);
    }
    if (isCurrentUserAdmin()) {
      var qExp = el('button', 'pcs-btn pcs-btn-accent');
      qExp.type = 'button';
      qExp.appendChild(createSvgIcon(ICONS.expenses, 14));
      qExp.appendChild(document.createTextNode('Enregistrer une dépense'));
      qExp.addEventListener('click', openQuickExpenseModal);
      qBtns.appendChild(qExp);
    }
    var qFin = el('button', 'pcs-btn pcs-btn-outline');
    qFin.type = 'button';
    qFin.appendChild(createSvgIcon(ICONS.trend, 14));
    qFin.appendChild(document.createTextNode('Bilan & Courbes'));
    qFin.addEventListener('click', function () {
      state.activeTab = 'finance';
      render();
    });
    qBtns.appendChild(qFin);

    var qCsv = el('button', 'pcs-btn pcs-btn-outline');
    qCsv.type = 'button';
    qCsv.appendChild(createSvgIcon(ICONS.download, 14));
    qCsv.appendChild(document.createTextNode('Export CSV'));
    qCsv.addEventListener('click', downloadMonthlyCsv);
    qBtns.appendChild(qCsv);

    quickStrip.appendChild(qBtns);
    wrap.appendChild(quickStrip);

    // 4-KPI Executive Strip with Vector Progress Rings & Sparkline
    var kpiGrid = el('div', 'pcs-kpi-grid');

    // KPI 1: Recettes encaissées + Radial Collection Rate Ring
    var c1 = el('div', 'pcs-card');
    var top1 = el('div', 'pcs-kpi-top');
    var txt1 = el('div', 'pcs-kpi-text');
    txt1.appendChild(el('p', 'pcs-kpi-label', 'Recettes encaissées'));
    var v1 = el('p', 'pcs-kpi-val pcs-num', formatFcfa(k.totalCollected));
    v1.style.color = 'var(--pcs-pos)';
    txt1.appendChild(v1);
    txt1.appendChild(
      el(
        'p',
        'pcs-kpi-meta pcs-num',
        'Facturé : ' + formatFcfa(k.totalBilled) + ' · Recouvrement : ' + collectionPct + '%',
      ),
    );
    top1.appendChild(txt1);
    var vis1 = el('div', 'pcs-kpi-visual');
    vis1.appendChild(buildProgressRingSvg(collectionPct, 'var(--pcs-pos)', 54));
    top1.appendChild(vis1);
    c1.appendChild(top1);
    kpiGrid.appendChild(c1);

    // KPI 2: Résultat net mensuel + Net Margin Ring
    var c2 = el('div', 'pcs-card');
    var top2 = el('div', 'pcs-kpi-top');
    var txt2 = el('div', 'pcs-kpi-text');
    txt2.appendChild(el('p', 'pcs-kpi-label', 'Résultat net mensuel'));
    var v2 = el('p', 'pcs-kpi-val pcs-num', formatFcfa(k.netResult));
    v2.style.color = k.netResult < 0 ? 'var(--pcs-neg)' : 'var(--pcs-ink)';
    txt2.appendChild(v2);
    txt2.appendChild(
      el(
        'p',
        'pcs-kpi-meta pcs-num',
        'Dépenses : ' + formatFcfa(k.totalExpenses) + ' · Marge : ' + k.netMarginPct + '%',
      ),
    );
    top2.appendChild(txt2);
    var vis2 = el('div', 'pcs-kpi-visual');
    vis2.appendChild(buildProgressRingSvg(Math.max(0, k.netMarginPct), k.netResult < 0 ? 'var(--pcs-neg)' : 'var(--pcs-accent)', 54));
    top2.appendChild(vis2);
    c2.appendChild(top2);
    kpiGrid.appendChild(c2);

    // KPI 3: Activité clinique + Mini Sparkline
    var c3 = el('div', 'pcs-card');
    var top3 = el('div', 'pcs-kpi-top');
    var txt3 = el('div', 'pcs-kpi-text');
    txt3.appendChild(el('p', 'pcs-kpi-label', 'Passages & actes médicaux'));
    txt3.appendChild(el('p', 'pcs-kpi-val pcs-num', k.visitCount + (k.visitCount === 1 ? ' passage' : ' passages')));
    txt3.appendChild(
      el(
        'p',
        'pcs-kpi-meta pcs-num',
        k.totalActs + (k.totalActs === 1 ? ' acte · ' : ' actes · ') + k.totalRegisteredPatients + (k.totalRegisteredPatients === 1 ? ' patient' : ' patients') + ' · Panier moy. ' + formatFcfa(k.averageTicket),
      ),
    );
    top3.appendChild(txt3);
    var vis3 = el('div', 'pcs-kpi-visual');
    vis3.appendChild(buildSparklineSvg(a.dailySeries, 'var(--pcs-accent)'));
    top3.appendChild(vis3);
    c3.appendChild(top3);
    kpiGrid.appendChild(c3);

    // KPI 4: Service leader + Share Ring
    var c4 = el('div', 'pcs-card');
    var top4 = el('div', 'pcs-kpi-top');
    var txt4 = el('div', 'pcs-kpi-text');
    txt4.appendChild(el('p', 'pcs-kpi-label', 'Service leader en temps réel'));
    if (a.topRevenueService) {
      txt4.appendChild(el('p', 'pcs-kpi-val-sm', a.topRevenueService.serviceName));
      var leadMeta = 'N°1 CA : ' + formatFcfa(a.topRevenueService.revenue);
      if (a.topRequestedService) {
        leadMeta += ' · N°1 Demande : ' + a.topRequestedService.serviceName + ' (' + a.topRequestedService.count + '×)';
      }
      txt4.appendChild(el('p', 'pcs-kpi-meta pcs-num', leadMeta));
      top4.appendChild(txt4);
      var vis4 = el('div', 'pcs-kpi-visual');
      vis4.appendChild(buildProgressRingSvg(a.topRevenueService.revenueSharePct || 0, 'var(--pcs-accent)', 54));
      top4.appendChild(vis4);
    } else {
      txt4.appendChild(el('p', 'pcs-kpi-val-sm', 'Aucune prestation'));
      txt4.appendChild(el('p', 'pcs-kpi-meta', 'Enregistrez un passage pour suivre le classement en direct.'));
      top4.appendChild(txt4);
    }
    c4.appendChild(top4);
    kpiGrid.appendChild(c4);

    wrap.appendChild(kpiGrid);

    // Visual Analytics Row: Multi-Series Financial Curves + Department Donut Chart
    var chartsGrid = el('div', 'pcs-grid-2');

    var chartCard = el('div', 'pcs-card');
    var ch = el('div', 'pcs-card-head');
    var chl = el('div');
    chl.appendChild(
      el(
        'h3',
        'pcs-card-title',
        state.dashboardChartMode === 'monthly'
          ? 'Courbe financière (6 derniers mois)'
          : 'Courbe financière journalière',
      ),
    );
    chl.appendChild(
      el(
        'p',
        'pcs-card-sub',
        'Suivi comparé des recettes encaissées, des dépenses et du résultat net en FCFA',
      ),
    );
    ch.appendChild(chl);

    var modeSeg = el('div', 'pcs-seg');
    [
      { id: 'monthly', lbl: '6 mois' },
      { id: 'daily', lbl: 'Journalier' },
    ].forEach(function (opt) {
      var sb = el('button', 'pcs-seg-btn' + (state.dashboardChartMode === opt.id ? ' is-active' : ''), opt.lbl);
      sb.type = 'button';
      sb.style.minHeight = '32px';
      sb.style.padding = '5px 12px';
      sb.style.fontSize = '12px';
      sb.addEventListener('click', function () {
        state.dashboardChartMode = opt.id;
        render();
      });
      modeSeg.appendChild(sb);
    });
    ch.appendChild(modeSeg);
    chartCard.appendChild(ch);

    var stage1 = el('div', 'pcs-chart-stage');
    if (state.dashboardChartMode === 'monthly') {
      stage1.appendChild(buildFinancialCurvesSvg(a.monthlyTrend || [], 'monthly'));
    } else if (a.dailySeries && a.dailySeries.length > 0) {
      stage1.appendChild(buildFinancialCurvesSvg(a.dailySeries, 'daily'));
    } else {
      var empC = el('div', 'pcs-empty');
      empC.appendChild(el('p', 'pcs-empty-desc', 'Enregistrez un passage ou une dépense pour afficher la courbe journalière.'));
      stage1.appendChild(empC);
    }
    chartCard.appendChild(stage1);
    chartsGrid.appendChild(chartCard);

    // Department Donut Chart Card
    var donutCard = el('div', 'pcs-card');
    var dnh = el('div', 'pcs-card-head');
    var dnhl = el('div');
    dnhl.appendChild(el('h3', 'pcs-card-title', 'Répartition du CA par pôle'));
    dnhl.appendChild(el('p', 'pcs-card-sub', 'Part de chaque pôle médical et de PMS Optique sur ' + formatMonthLabel(a.month)));
    dnh.appendChild(dnhl);
    donutCard.appendChild(dnh);

    if (a.byCategory && a.byCategory.length > 0) {
      var donutStage = el('div', 'pcs-chart-stage');
      var donutWrap = el('div', 'pcs-donut-wrap');
      var segs = a.byCategory.map(function (cat, idx) {
        return {
          label: cat.category,
          value: cat.revenue,
          count: cat.count,
          share: cat.revenueSharePct,
          color: CHART_PALETTE[idx % CHART_PALETTE.length],
        };
      });
      donutWrap.appendChild(buildDonutChartSvg(segs, formatCompactFcfa(k.totalBilled), 'CA Facturé'));
      var leg = el('div', 'pcs-donut-legend');
      segs.forEach(function (sg) {
        var row = el('div', 'pcs-legend-row');
        var lft = el('div', 'pcs-legend-left');
        var sw = el('span', 'pcs-legend-swatch');
        sw.style.background = sg.color;
        lft.appendChild(sw);
        lft.appendChild(el('span', 'pcs-legend-name', sg.label));
        row.appendChild(lft);
        row.appendChild(el('span', 'pcs-legend-val pcs-num', formatFcfa(sg.value) + ' · ' + sg.share + '%'));
        leg.appendChild(row);
      });
      donutWrap.appendChild(leg);
      donutStage.appendChild(donutWrap);
      donutCard.appendChild(donutStage);
    } else {
      var empDn = el('div', 'pcs-empty');
      empDn.appendChild(el('p', 'pcs-empty-desc', 'Le graphique circulaire par pôle se remplit automatiquement à chaque passage facturé.'));
      donutCard.appendChild(empDn);
    }
    chartsGrid.appendChild(donutCard);
    wrap.appendChild(chartsGrid);

    // Essential Clinic Row: Clôture de Caisse du Jour + Suivi des Impayés & IPM
    var cashGrid = el('div', 'pcs-grid-2');

    // Left: Daily Cash Register Reconciliation (Clôture de caisse)
    var cashCard = el('div', 'pcs-card');
    var cashH = el('div', 'pcs-card-head');
    var cashHl = el('div');
    cashHl.appendChild(el('h3', 'pcs-card-title', 'Caisse du jour (' + formatDateFr(todayYmd()) + ')'));
    cashHl.appendChild(el('p', 'pcs-card-sub', 'Contrôle quotidien : entrées encaissées, sorties de caisse et solde net'));
    cashH.appendChild(cashHl);
    if (isCurrentUserAdmin()) {
      var addDayExp = el('button', 'pcs-btn pcs-btn-outline', '+ Dépense');
      addDayExp.type = 'button';
      addDayExp.style.minHeight = '34px';
      addDayExp.style.fontSize = '12px';
      addDayExp.style.padding = '0 12px';
      addDayExp.addEventListener('click', openQuickExpenseModal);
      cashH.appendChild(addDayExp);
    }
    cashCard.appendChild(cashH);

    var cTiles = el('div', 'pcs-cash-grid');
    [
      { lbl: 'Entrées du jour', val: formatFcfa(k.todayCollected || 0), color: 'var(--pcs-pos)' },
      { lbl: 'Dépenses du jour', val: formatFcfa(k.todayExpenses || 0), color: 'var(--pcs-neg)' },
      { lbl: 'Solde net caisse', val: formatFcfa(k.todayNetCash || 0), color: (k.todayNetCash || 0) < 0 ? 'var(--pcs-neg)' : 'var(--pcs-ink)' },
    ].forEach(function (t) {
      var tile = el('div', 'pcs-cash-tile');
      tile.appendChild(el('p', 'pcs-cash-tile-lbl', t.lbl));
      var tv = el('p', 'pcs-cash-tile-val pcs-num', t.val);
      tv.style.color = t.color;
      tile.appendChild(tv);
      cTiles.appendChild(tile);
    });
    cashCard.appendChild(cTiles);

    if (a.todayByPaymentMethod && a.todayByPaymentMethod.length > 0) {
      var tGroup = el('div', 'pcs-ios-group');
      a.todayByPaymentMethod.forEach(function (pm) {
        var r = el('div', 'pcs-ios-row');
        var l = el('span', '', pm.label + ' (' + pm.count + (pm.count > 1 ? ' encaissements)' : ' encaissement)'));
        l.style.fontWeight = '600';
        l.style.fontSize = '13px';
        l.style.color = 'var(--pcs-ink-2)';
        var v = el('span', 'pcs-num', formatFcfa(pm.amount));
        v.style.fontWeight = '800';
        v.style.color = 'var(--pcs-ink)';
        r.appendChild(l);
        r.appendChild(v);
        tGroup.appendChild(r);
      });
      cashCard.appendChild(tGroup);
    } else {
      var empDay = el('p', 'pcs-rank-meta', 'Aucun encaissement enregistré aujourd\'hui. La ventilation Espèces / Wave / Orange Money / Carte s\'affiche automatiquement.');
      cashCard.appendChild(empDay);
    }
    cashGrid.appendChild(cashCard);

    // Right: Unpaid Invoices & IPM Claims Tracking
    var arCard = el('div', 'pcs-card');
    var arH = el('div', 'pcs-card-head');
    var arHl = el('div');
    arHl.appendChild(el('h3', 'pcs-card-title', 'Impayés patients & Créances IPM'));
    arHl.appendChild(
      el(
        'p',
        'pcs-card-sub',
        'Reste patients : ' + formatFcfa(k.totalPatientBalance) + ' · Créances IPM (' + (k.ipmClaimsCount || 0) + ') : ' + formatFcfa(k.totalInsuranceDue),
      ),
    );
    arH.appendChild(arHl);
    arCard.appendChild(arH);

    if (a.unpaidVisits && a.unpaidVisits.length > 0) {
      var arList = el('div', 'pcs-ios-group');
      a.unpaidVisits.slice(0, 5).forEach(function (uv) {
        var r = el('div', 'pcs-ios-row');
        var l = el('div');
        var nm = el('div', '', uv.patientName + ' · ' + uv.invoiceNumber);
        nm.style.fontWeight = '700';
        nm.style.fontSize = '13px';
        nm.style.color = 'var(--pcs-ink)';
        var ageLbl = uv.daysSince === 0 ? 'Aujourd\'hui' : 'Il y a ' + uv.daysSince + ' j';
        l.appendChild(nm);
        l.appendChild(el('div', 'pcs-rank-meta pcs-num', uv.patientPhone + ' · ' + ageLbl + ' · Facture ' + formatFcfa(uv.totalAmount)));
        r.appendChild(l);

        var rAct = el('div');
        rAct.style.display = 'flex';
        rAct.style.alignItems = 'center';
        rAct.style.gap = '10px';
        var due = el('span', 'pcs-num', formatFcfa(uv.balanceDue));
        due.style.fontWeight = '800';
        due.style.color = 'var(--pcs-neg)';
        due.style.fontSize = '13px';
        rAct.appendChild(due);
        if (!isCurrentUserReadOnly()) {
          var bSet = el('button', 'pcs-btn pcs-btn-success', 'Encaisser');
          bSet.type = 'button';
          bSet.style.minHeight = '32px';
          bSet.style.padding = '0 11px';
          bSet.style.fontSize = '12px';
          bSet.addEventListener('click', function () {
            settleVisitBalance(uv);
          });
          rAct.appendChild(bSet);
        }
        r.appendChild(rAct);
        arList.appendChild(r);
      });
      arCard.appendChild(arList);
    } else {
      var empAr = el('div', 'pcs-empty');
      empAr.style.padding = '18px 12px';
      empAr.appendChild(el('p', 'pcs-empty-title', 'Aucun impayé en attente'));
      empAr.appendChild(el('p', 'pcs-empty-desc', 'Toutes les factures patients de la période sont intégralement soldées.'));
      arCard.appendChild(empAr);
    }
    cashGrid.appendChild(arCard);
    wrap.appendChild(cashGrid);

    // Side-by-side: Services les plus demandés vs Services les plus rentables
    var rankGrid = el('div', 'pcs-grid-2');

    // Left: Most Requested Services (count)
    var demandCard = el('div', 'pcs-card');
    var dh = el('div', 'pcs-card-head');
    var dhl = el('div');
    dhl.appendChild(el('h3', 'pcs-card-title', 'Services les plus demandés'));
    dhl.appendChild(el('p', 'pcs-card-sub', 'Nombre exact de sollicitations en temps réel (' + formatMonthLabel(a.month) + ')'));
    dh.appendChild(dhl);
    demandCard.appendChild(dh);

    if (a.topServicesByDemand && a.topServicesByDemand.length > 0) {
      var listD = el('div', 'pcs-rank-list');
      var maxCount = a.topServicesByDemand[0].count || 1;
      a.topServicesByDemand.slice(0, 7).forEach(function (srv, idx) {
        var item = el('div', 'pcs-rank-item');
        var row = el('div', 'pcs-rank-row');
        var nameSpan = el('span', 'pcs-rank-name');
        nameSpan.appendChild(el('span', 'pcs-rank-idx pcs-num', String(idx + 1).padStart(2, '0')));
        nameSpan.appendChild(document.createTextNode(srv.serviceName));
        var valSpan = el('span', 'pcs-rank-val pcs-num', srv.count + ' fois · ' + srv.demandSharePct + '%');
        row.appendChild(nameSpan);
        row.appendChild(valSpan);
        item.appendChild(row);
        var meta = el('div', 'pcs-rank-meta pcs-num', srv.category + ' · CA généré : ' + formatFcfa(srv.revenue));
        item.appendChild(meta);
        var track = el('div', 'pcs-bar-track');
        var fill = el('div', 'pcs-bar-fill');
        fill.style.width = Math.max(6, Math.round((srv.count / maxCount) * 100)) + '%';
        track.appendChild(fill);
        item.appendChild(track);
        listD.appendChild(item);
      });
      demandCard.appendChild(listD);
    } else {
      var empD = el('div', 'pcs-empty');
      empD.appendChild(el('p', 'pcs-empty-title', 'Aucune prestation enregistrée sur cette période'));
      empD.appendChild(el('p', 'pcs-empty-desc', 'Dès qu\'un patient effectue une prestation PMS ou PMS Optique, son classement apparaît ici en temps réel.'));
      if (!isCurrentUserReadOnly()) {
        var btnStart = el('button', 'pcs-btn pcs-btn-primary', 'Enregistrer le premier passage patient');
        btnStart.type = 'button';
        btnStart.addEventListener('click', function () {
          state.activeTab = 'billing';
          render();
        });
        empD.appendChild(btnStart);
      }
      demandCard.appendChild(empD);
    }
    rankGrid.appendChild(demandCard);

    // Right: Highest Revenue Services (FCFA)
    var revCard = el('div', 'pcs-card');
    var rh = el('div', 'pcs-card-head');
    var rhl = el('div');
    rhl.appendChild(el('h3', 'pcs-card-title', 'Services qui rapportent le plus'));
    rhl.appendChild(el('p', 'pcs-card-sub', 'Classement par chiffre d\'affaires net généré (FCFA)'));
    rh.appendChild(rhl);
    revCard.appendChild(rh);

    if (a.topServicesByRevenue && a.topServicesByRevenue.length > 0) {
      var listR = el('div', 'pcs-rank-list');
      var maxRev = a.topServicesByRevenue[0].revenue || 1;
      a.topServicesByRevenue.slice(0, 7).forEach(function (srv, idx) {
        var item = el('div', 'pcs-rank-item');
        var row = el('div', 'pcs-rank-row');
        var nameSpan = el('span', 'pcs-rank-name');
        nameSpan.appendChild(el('span', 'pcs-rank-idx pcs-num', String(idx + 1).padStart(2, '0')));
        nameSpan.appendChild(document.createTextNode(srv.serviceName));
        var valSpan = el('span', 'pcs-rank-val pcs-num', formatFcfa(srv.revenue));
        valSpan.style.color = 'var(--pcs-pos)';
        row.appendChild(nameSpan);
        row.appendChild(valSpan);
        item.appendChild(row);
        var meta = el('div', 'pcs-rank-meta pcs-num', srv.count + ' sollicitation(s) · ' + srv.revenueSharePct + '% du CA · Tarif moy. ' + formatFcfa(srv.avgPrice));
        item.appendChild(meta);
        var track = el('div', 'pcs-bar-track');
        var fill = el('div', 'pcs-bar-fill pcs-bar-fill-revenue');
        fill.style.width = Math.max(6, Math.round((srv.revenue / maxRev) * 100)) + '%';
        track.appendChild(fill);
        item.appendChild(track);
        listR.appendChild(item);
      });
      revCard.appendChild(listR);
    } else {
      var empR = el('div', 'pcs-empty');
      empR.appendChild(el('p', 'pcs-empty-title', 'Suivi de rentabilité prêt'));
      empR.appendChild(el('p', 'pcs-empty-desc', 'Identifiez automatiquement les services et suppléments qui contribuent le plus au chiffre d\'affaires mensuel.'));
      revCard.appendChild(empR);
    }
    rankGrid.appendChild(revCard);

    wrap.appendChild(rankGrid);

    // Operational pulse card (iOS Grouped Inset List)
    var pulseCard = el('div', 'pcs-card');
    var ph = el('div', 'pcs-card-head');
    var phl = el('div');
    phl.appendChild(el('h3', 'pcs-card-title', 'File active clinique & dépenses'));
    phl.appendChild(el('p', 'pcs-card-sub', 'Rendez-vous en ligne, devis PMS Optique et suivi des charges de la clinique'));
    ph.appendChild(phl);
    pulseCard.appendChild(ph);

    var pulseRows = [
      {
        label: 'Rendez-vous en attente de confirmation',
        value: k.pendingRdvs + ' en attente / ' + k.totalRdvs + ' total',
        actionLabel: 'Gérer RDV',
        onClick: function () {
          state.activeTab = 'operations';
          state.opsSubTab = 'rdvs';
          render();
        },
      },
      {
        label: 'Devis & ordonnances PMS Optique',
        value: k.pendingQuotes + ' à traiter / ' + k.totalQuotes + ' total',
        actionLabel: 'Voir Optique',
        onClick: function () {
          state.activeTab = 'operations';
          state.opsSubTab = 'quotes';
          render();
        },
      },
      {
        label: 'Dépenses & charges de la période',
        value: formatFcfa(k.totalExpenses) + ' (' + state.expenses.length + ' écriture(s))',
        actionLabel: 'Ouvrir Dépenses',
        onClick: function () {
          state.activeTab = 'expenses';
          render();
        },
      },
    ];

    var iosGroup = el('div', 'pcs-ios-group');
    pulseRows.forEach(function (pr) {
      var r = el('div', 'pcs-ios-row');
      var left = el('div');
      var l1 = el('div', '', pr.label);
      l1.style.fontWeight = '600';
      l1.style.color = 'var(--pcs-muted)';
      l1.style.fontSize = '12.5px';
      var l2 = el('div', 'pcs-num', pr.value);
      l2.style.fontWeight = '800';
      l2.style.color = 'var(--pcs-ink)';
      l2.style.fontSize = '14px';
      l2.style.marginTop = '2px';
      left.appendChild(l1);
      left.appendChild(l2);
      r.appendChild(left);
      var btn = el('button', 'pcs-btn pcs-btn-outline', pr.actionLabel);
      btn.type = 'button';
      btn.style.minHeight = '34px';
      btn.style.padding = '0 12px';
      btn.style.fontSize = '12px';
      btn.addEventListener('click', pr.onClick);
      r.appendChild(btn);
      iosGroup.appendChild(r);
    });
    pulseCard.appendChild(iosGroup);
    wrap.appendChild(pulseCard);

    // Recent visits table
    var recentCard = el('div', 'pcs-card');
    var recH = el('div', 'pcs-card-head');
    var recHl = el('div');
    recHl.appendChild(el('h3', 'pcs-card-title', 'Passages patients récents'));
    recHl.appendChild(el('p', 'pcs-card-sub', 'Détail des services réalisés, suppléments, coûts exacts et statut de règlement'));
    recH.appendChild(recHl);
    var recBtn = el('button', 'pcs-btn pcs-btn-outline', 'Voir tout le journal');
    recBtn.type = 'button';
    recBtn.addEventListener('click', function () {
      state.activeTab = 'finance';
      render();
    });
    recH.appendChild(recBtn);
    recentCard.appendChild(recH);

    if (a.recentVisits && a.recentVisits.length > 0) {
      recentCard.appendChild(renderVisitsTable(a.recentVisits));
    } else {
      var empV = el('div', 'pcs-empty');
      empV.appendChild(el('p', 'pcs-empty-desc', 'Aucun passage patient enregistré pour le moment sur ' + formatMonthLabel(a.month) + '.'));
      recentCard.appendChild(empV);
    }
    wrap.appendChild(recentCard);

    return wrap;
  }

  function renderVisitsTable(visits) {
    var tableWrap = el('div', 'pcs-table-wrap');
    var table = el('table', 'pcs-table');
    var thead = el('thead');
    var hr = el('tr');
    ['Date / Reçu', 'Patient', 'Services & détails', 'Montant', 'Statut', 'Actions'].forEach(function (lbl, idx) {
      var th = el('th', idx === 3 ? 'is-right' : '', lbl);
      hr.appendChild(th);
    });
    thead.appendChild(hr);
    table.appendChild(thead);

    var tbody = el('tbody');
    var payLabels = (state.dashboardData && state.dashboardData.paymentMethodLabels) || {};

    visits.forEach(function (v) {
      var tr = el('tr');

      // Date & Invoice
      var tdDate = el('td');
      var invDiv = el('div', 'pcs-num', v.invoiceNumber);
      invDiv.style.fontWeight = '700';
      invDiv.style.color = 'var(--pcs-ink)';
      tdDate.appendChild(invDiv);
      var dtDiv = el('div', 'pcs-rank-meta pcs-num', formatDateFr(v.visitDate));
      tdDate.appendChild(dtDiv);
      tr.appendChild(tdDate);

      // Patient
      var tdPat = el('td');
      var patBtn = el('button', 'pcs-btn pcs-btn-ghost', v.patientName);
      patBtn.type = 'button';
      patBtn.style.padding = '0';
      patBtn.style.minHeight = 'auto';
      patBtn.style.fontWeight = '700';
      patBtn.style.color = 'var(--pcs-ink)';
      patBtn.addEventListener('click', function () {
        openPatientProfile(v.patientId);
      });
      tdPat.appendChild(patBtn);
      tdPat.appendChild(el('div', 'pcs-rank-meta pcs-num', v.patientCode + ' · ' + v.patientPhone));
      tr.appendChild(tdPat);

      // Services performed + inline details & supplements
      var tdSrv = el('td');
      var srvText = (v.items || [])
        .map(function (it) {
          var prefix = it.isSupplement ? '[Supplément] ' : '';
          var qty = it.quantity > 1 ? it.quantity + '× ' : '';
          var det = it.details ? ' (' + it.details + ')' : '';
          return prefix + qty + it.serviceName + det;
        })
        .join(' + ');
      var srvMain = el('div', '', srvText);
      srvMain.style.fontWeight = '600';
      tdSrv.appendChild(srvMain);
      tdSrv.appendChild(el('div', 'pcs-rank-meta', v.practitioner));
      tr.appendChild(tdSrv);

      // Amount
      var tdAmt = el('td', 'is-right pcs-num');
      var amtStrong = el('div', '', formatFcfa(v.totalAmount));
      amtStrong.style.fontWeight = '800';
      amtStrong.style.color = 'var(--pcs-ink)';
      tdAmt.appendChild(amtStrong);
      var subAmt = (payLabels[v.paymentMethod] || v.paymentMethod);
      if (v.balanceDue > 0) subAmt += ' · Reste ' + formatFcfa(v.balanceDue);
      tdAmt.appendChild(el('div', 'pcs-rank-meta', subAmt));
      tr.appendChild(tdAmt);

      // Payment status
      var tdSt = el('td');
      tdSt.appendChild(renderStatusSpan(PAYMENT_STATUS_META[v.paymentStatus]));
      tr.appendChild(tdSt);

      // Actions
      var tdAct = el('td');
      var actRow = el('div');
      actRow.style.display = 'flex';
      actRow.style.gap = '6px';
      actRow.style.flexWrap = 'wrap';

      var btnReceipt = el('button', 'pcs-btn pcs-btn-outline', 'Voir ticket');
      btnReceipt.type = 'button';
      btnReceipt.style.minHeight = '32px';
      btnReceipt.style.fontSize = '11.5px';
      btnReceipt.style.padding = '0 10px';
      btnReceipt.addEventListener('click', function () {
        state.activeReceiptVisit = v;
        render();
      });
      actRow.appendChild(btnReceipt);

      var btnRowPrint = el('button', 'pcs-btn pcs-btn-primary');
      btnRowPrint.type = 'button';
      btnRowPrint.style.minHeight = '32px';
      btnRowPrint.style.fontSize = '11.5px';
      btnRowPrint.style.padding = '0 10px';
      btnRowPrint.appendChild(createSvgIcon(ICONS.print, 13));
      btnRowPrint.appendChild(document.createTextNode('Imprimer'));
      btnRowPrint.setAttribute('aria-label', 'Imprimer le ticket ' + (v.invoiceNumber || ''));
      btnRowPrint.addEventListener('click', function () {
        printOfficialReceipt(v);
      });
      actRow.appendChild(btnRowPrint);

      if (v.balanceDue > 0 && !isCurrentUserReadOnly()) {
        var btnSettle = el('button', 'pcs-btn pcs-btn-success', 'Encaisser');
        btnSettle.type = 'button';
        btnSettle.style.minHeight = '32px';
        btnSettle.style.fontSize = '11.5px';
        btnSettle.style.padding = '0 10px';
        btnSettle.addEventListener('click', function () {
          settleVisitBalance(v);
        });
        actRow.appendChild(btnSettle);
      }

      tdAct.appendChild(actRow);
      tr.appendChild(tdAct);
      tbody.appendChild(tr);
    });

    table.appendChild(tbody);
    tableWrap.appendChild(table);
    return tableWrap;
  }

  /* =========================================================================
   * VIEW 2: ACCUEIL & FACTURATION (Enregistrer patient + services + coût exact)
   * ========================================================================= */
  function renderBillingView() {
    var wrap = el('div', 'pcs-container');
    var b = state.billing;
    var tariffs = (state.dashboardData && state.dashboardData.tariffs) || [];
    var categories = (state.dashboardData && state.dashboardData.serviceCategories) || [];
    var practitioners = (state.dashboardData && state.dashboardData.practitioners) || [];
    var payLabels = (state.dashboardData && state.dashboardData.paymentMethodLabels) || {};
    var totals = computeBillingDraftTotals();

    var grid = el('div', 'pcs-grid-billing');

    // LEFT COLUMN: Step 1 Patient Identification + Step 2 Services Selection
    var leftCol = el('div');
    leftCol.style.display = 'flex';
    leftCol.style.flexDirection = 'column';
    leftCol.style.gap = '16px';

    // Card 1: Patient Identification
    var patCard = el('div', 'pcs-card');
    var ph = el('div', 'pcs-card-head');
    var phl = el('div');
    phl.appendChild(el('h3', 'pcs-card-title', '1. Identification du patient'));
    phl.appendChild(el('p', 'pcs-card-sub', 'Sélectionnez un dossier existant ou enregistrez un nouveau patient'));
    ph.appendChild(phl);

    var seg = el('div', 'pcs-segmented');
    var btnExist = el('button', 'pcs-seg-btn' + (b.mode === 'existing' ? ' is-active' : ''), 'Patient existant (' + state.patients.length + ')');
    btnExist.type = 'button';
    btnExist.addEventListener('click', function () {
      b.mode = 'existing';
      render();
    });
    var btnNew = el('button', 'pcs-seg-btn' + (b.mode === 'new' ? ' is-active' : ''), '+ Nouveau patient');
    btnNew.type = 'button';
    btnNew.addEventListener('click', function () {
      b.mode = 'new';
      b.selectedPatientId = '';
      render();
    });
    seg.appendChild(btnExist);
    seg.appendChild(btnNew);
    ph.appendChild(seg);
    patCard.appendChild(ph);

    if (b.mode === 'existing') {
      var searchField = el('div', 'pcs-field');
      searchField.appendChild(el('label', 'pcs-label', 'Rechercher par nom, téléphone ou code dossier (PMS-PAT-...)'));
      var searchInput = el('input', 'pcs-input');
      searchInput.type = 'search';
      searchInput.placeholder = 'Ex : Fatou Diop, 77 123 45 67, PMS-PAT-0001...';
      searchInput.value = b.patientQuery;
      searchInput.addEventListener('input', function (e) {
        b.patientQuery = e.target.value;
        render();
      });
      searchField.appendChild(searchInput);
      patCard.appendChild(searchField);

      var q = b.patientQuery.trim().toLowerCase();
      var matches = state.patients.filter(function (p) {
        if (!q) return true;
        return (p.code + ' ' + p.name + ' ' + p.phone + ' ' + (p.address || '')).toLowerCase().indexOf(q) !== -1;
      });

      if (matches.length > 0) {
        var resBox = el('div', 'pcs-pat-results');
        matches.slice(0, 8).forEach(function (p) {
          var isSel = b.selectedPatientId === p.id;
          var opt = el('button', 'pcs-pat-option' + (isSel ? ' is-selected' : ''));
          opt.type = 'button';
          var left = el('div');
          var nm = el('div', '', p.name);
          nm.style.fontWeight = '700';
          nm.style.fontSize = '13px';
          nm.style.color = 'var(--pcs-ink)';
          left.appendChild(nm);
          left.appendChild(el('div', 'pcs-rank-meta pcs-num', p.code + ' · ' + p.phone + (p.address ? ' · ' + p.address : '')));
          opt.appendChild(left);
          var right = el('span', 'pcs-rank-meta', isSel ? 'Sélectionné' : p.visitCount + ' passage(s)');
          if (isSel) {
            right.style.color = 'var(--pcs-pos)';
            right.style.fontWeight = '700';
          }
          opt.appendChild(right);
          opt.addEventListener('click', function () {
            b.selectedPatientId = p.id;
            render();
          });
          resBox.appendChild(opt);
        });
        patCard.appendChild(resBox);
      } else {
        var noPat = el('div', 'pcs-empty');
        noPat.style.padding = '16px';
        noPat.appendChild(el('p', 'pcs-empty-desc', 'Aucun dossier patient trouvé. Passez en mode "+ Nouveau patient" pour créer sa fiche immédiatement.'));
        var toNewBtn = el('button', 'pcs-btn pcs-btn-outline', 'Créer une nouvelle fiche patient');
        toNewBtn.type = 'button';
        toNewBtn.addEventListener('click', function () {
          b.mode = 'new';
          b.newPatient.name = b.patientQuery;
          render();
        });
        noPat.appendChild(toNewBtn);
        patCard.appendChild(noPat);
      }
    } else {
      var fg = el('div', 'pcs-form-grid');

      var mkInput = function (label, key, placeholder, type, full) {
        var f = el('div', 'pcs-field' + (full ? ' pcs-field-full' : ''));
        f.appendChild(el('label', 'pcs-label', label));
        var inp = el('input', 'pcs-input');
        inp.type = type || 'text';
        inp.placeholder = placeholder || '';
        inp.value = b.newPatient[key] || '';
        inp.addEventListener('input', function (e) {
          b.newPatient[key] = e.target.value;
        });
        f.appendChild(inp);
        return f;
      };

      fg.appendChild(mkInput('Nom complet du patient *', 'name', 'Ex : Aminata Ndiaye'));
      fg.appendChild(mkInput('Téléphone *', 'phone', 'Ex : 77 123 45 67', 'tel'));
      fg.appendChild(mkInput('Quartier / Adresse', 'address', 'Ex : Almadies 2, Rufisque, Keur Massar...'));

      var gField = el('div', 'pcs-field');
      gField.appendChild(el('label', 'pcs-label', 'Sexe'));
      var gSel = el('select', 'pcs-select');
      [
        { v: '', l: 'Non précisé' },
        { v: 'femme', l: 'Femme' },
        { v: 'homme', l: 'Homme' },
      ].forEach(function (o) {
        var op = el('option', '', o.l);
        op.value = o.v;
        if (b.newPatient.gender === o.v) op.selected = true;
        gSel.appendChild(op);
      });
      gSel.addEventListener('change', function (e) {
        b.newPatient.gender = e.target.value;
      });
      gField.appendChild(gSel);
      fg.appendChild(gField);

      var insTypeField = el('div', 'pcs-field');
      insTypeField.appendChild(el('label', 'pcs-label', 'Couverture / Prise en charge'));
      var insSel = el('select', 'pcs-select');
      ['Particulier', 'IPM', 'Assurance Privée', 'Mutuelle de santé'].forEach(function (t) {
        var op = el('option', '', t);
        op.value = t;
        if (b.newPatient.insuranceType === t) op.selected = true;
        insSel.appendChild(op);
      });
      insSel.addEventListener('change', function (e) {
        b.newPatient.insuranceType = e.target.value;
      });
      insTypeField.appendChild(insSel);
      fg.appendChild(insTypeField);

      fg.appendChild(mkInput('Nom IPM / Assurance (si applicable)', 'insuranceName', 'Ex : IPM SONATEL, AXA, SUNU...'));

      patCard.appendChild(fg);
    }
    leftCol.appendChild(patCard);

    // Card 2: Official PMS & PMS Optique Services + Custom Supplement/Details Drawer
    var srvCard = el('div', 'pcs-card');
    var sh = el('div', 'pcs-card-head');
    var shl = el('div');
    shl.appendChild(el('h3', 'pcs-card-title', '2. Services PMS & PMS Optique'));
    shl.appendChild(el('p', 'pcs-card-sub', 'Sélectionnez les services officiels réalisés ou ajoutez un supplément / détail'));
    sh.appendChild(shl);

    var srvFilterWrap = el('div');
    srvFilterWrap.style.display = 'flex';
    srvFilterWrap.style.gap = '8px';
    srvFilterWrap.style.flexWrap = 'wrap';
    srvFilterWrap.style.alignItems = 'center';

    var srvSearch = el('input', 'pcs-input pcs-srv-search');
    srvSearch.type = 'search';
    srvSearch.placeholder = 'Filtrer (écho, optique, cardio...)';
    srvSearch.setAttribute('data-pcs-focus-key', 'billing-service-search');
    srvSearch.value = b.serviceSearch || '';
    srvSearch.addEventListener('input', function (e) {
      b.serviceSearch = e.target.value;
      render();
    });
    srvFilterWrap.appendChild(srvSearch);

    var catSel = el('select', 'pcs-select-sm');
    var allCatOpt = el('option', '', 'Tous les pôles');
    allCatOpt.value = 'all';
    catSel.appendChild(allCatOpt);
    categories
      .filter(function (c) {
        return c !== 'Suppléments';
      })
      .forEach(function (c) {
        var op = el('option', '', c);
        op.value = c;
        if (b.categoryFilter === c) op.selected = true;
        catSel.appendChild(op);
      });
    catSel.addEventListener('change', function (e) {
      b.categoryFilter = e.target.value;
      render();
    });
    srvFilterWrap.appendChild(catSel);
    sh.appendChild(srvFilterWrap);
    srvCard.appendChild(sh);

    var srvQ = (b.serviceSearch || '').trim().toLowerCase();
    var srvGrid = el('div', 'pcs-service-grid');
    tariffs
      .filter(function (t) {
        if (!t.active) return false;
        if (b.categoryFilter !== 'all' && t.category !== b.categoryFilter) return false;
        if (srvQ && (t.name + ' ' + t.category + ' ' + t.code).toLowerCase().indexOf(srvQ) === -1) return false;
        return true;
      })
      .forEach(function (t) {
        var btn = el('button', 'pcs-service-btn');
        btn.type = 'button';
        var info = el('div');
        info.style.minWidth = '0';
        info.appendChild(el('div', 'pcs-service-btn-name', t.name));
        info.appendChild(el('div', 'pcs-service-btn-cat', t.category + ' · ' + t.code));
        btn.appendChild(info);
        btn.appendChild(el('span', 'pcs-service-btn-price pcs-num', formatFcfa(t.price)));
        btn.addEventListener('click', function () {
          addTariffToCart(t);
        });
        srvGrid.appendChild(btn);
      });
    srvCard.appendChild(srvGrid);

    // Supplement / Custom Detail Toggle & Drawer
    var suppActionRow = el('div');
    suppActionRow.style.marginTop = '12px';
    suppActionRow.style.display = 'flex';
    suppActionRow.style.alignItems = 'center';
    suppActionRow.style.justifyContent = 'space-between';
    suppActionRow.style.gap = '10px';
    suppActionRow.style.flexWrap = 'wrap';
    suppActionRow.appendChild(
      el('span', 'pcs-rank-meta', 'Besoin d\'un supplément (verres spéciaux, consommables, cliché) ou d\'une précision ?'),
    );
    var toggleSuppBtn = el(
      'button',
      'pcs-btn pcs-btn-outline',
      b.supplementDraft.open ? 'Fermer le supplément' : '+ Ajouter un supplément / détail',
    );
    toggleSuppBtn.type = 'button';
    toggleSuppBtn.style.minHeight = '36px';
    toggleSuppBtn.style.fontSize = '12.5px';
    toggleSuppBtn.addEventListener('click', function () {
      b.supplementDraft.open = !b.supplementDraft.open;
      render();
    });
    suppActionRow.appendChild(toggleSuppBtn);
    srvCard.appendChild(suppActionRow);

    if (b.supplementDraft.open) {
      var suppBox = el('div', 'pcs-supp-box');
      var suppGrid = el('div', 'pcs-form-grid');

      var sNameF = el('div', 'pcs-field');
      sNameF.appendChild(el('label', 'pcs-label', 'Libellé du supplément *'));
      var sNameI = el('input', 'pcs-input');
      sNameI.type = 'text';
      sNameI.placeholder = 'Ex : Verres anti-reflets, Consommables, Cliché...';
      sNameI.value = b.supplementDraft.name || '';
      sNameI.addEventListener('input', function (e) {
        b.supplementDraft.name = e.target.value;
      });
      sNameF.appendChild(sNameI);
      suppGrid.appendChild(sNameF);

      var sPriceF = el('div', 'pcs-field');
      sPriceF.appendChild(el('label', 'pcs-label', 'Montant supplément (FCFA) *'));
      var sPriceI = el('input', 'pcs-input pcs-num');
      sPriceI.type = 'number';
      sPriceI.min = '0';
      sPriceI.step = '1';
      sPriceI.placeholder = 'Ex : 5000';
      sPriceI.value = b.supplementDraft.price || '';
      sPriceI.addEventListener('input', function (e) {
        b.supplementDraft.price = e.target.value;
      });
      sPriceF.appendChild(sPriceI);
      suppGrid.appendChild(sPriceF);

      var sDetF = el('div', 'pcs-field pcs-field-full');
      sDetF.appendChild(el('label', 'pcs-label', 'Détails / précision (affiché sur le ticket patient)'));
      var sDetI = el('input', 'pcs-input');
      sDetI.type = 'text';
      sDetI.placeholder = 'Ex : Traitement anti-lumière bleue, correction OD/OG, 2 clichés...';
      sDetI.value = b.supplementDraft.details || '';
      sDetI.addEventListener('input', function (e) {
        b.supplementDraft.details = e.target.value;
      });
      sDetF.appendChild(sDetI);
      suppGrid.appendChild(sDetF);

      suppBox.appendChild(suppGrid);

      var sBtnRow = el('div');
      sBtnRow.style.marginTop = '10px';
      sBtnRow.style.display = 'flex';
      sBtnRow.style.gap = '8px';
      var addSuppConfirm = el('button', 'pcs-btn pcs-btn-primary', 'Ajouter le supplément au ticket');
      addSuppConfirm.type = 'button';
      addSuppConfirm.style.minHeight = '38px';
      addSuppConfirm.addEventListener('click', addSupplementToCart);
      sBtnRow.appendChild(addSuppConfirm);
      suppBox.appendChild(sBtnRow);

      srvCard.appendChild(suppBox);
    }

    leftCol.appendChild(srvCard);

    grid.appendChild(leftCol);

    // RIGHT COLUMN: Ticket en cours & Validation du passage
    var rightCard = el('div', 'pcs-card');
    var rh = el('div', 'pcs-card-head');
    var rhl = el('div');
    rhl.appendChild(el('h3', 'pcs-card-title', '3. Encaissement & ticket de caisse'));
    rhl.appendChild(el('p', 'pcs-card-sub', 'Précisez les détails par acte avant d\'éditer et imprimer le ticket thermique (Epson TM-T20II)'));
    rh.appendChild(rhl);
    rightCard.appendChild(rh);

    // Date + Practitioner
    var metaGrid = el('div', 'pcs-form-grid');
    metaGrid.style.marginBottom = '14px';

    var dtField = el('div', 'pcs-field');
    dtField.appendChild(el('label', 'pcs-label', 'Date du passage'));
    var dtInp = el('input', 'pcs-input');
    dtInp.type = 'date';
    dtInp.value = b.visitDate;
    dtInp.addEventListener('change', function (e) {
      b.visitDate = e.target.value;
    });
    dtField.appendChild(dtInp);
    metaGrid.appendChild(dtField);

    var prField = el('div', 'pcs-field');
    prField.appendChild(el('label', 'pcs-label', 'Médecin / Praticien (optionnel)'));
    var prSel = el('select', 'pcs-select');
    var prDefaultOpt = el('option', '', 'Non précisé (optionnel)');
    prDefaultOpt.value = '';
    if (!b.practitioner) prDefaultOpt.selected = true;
    prSel.appendChild(prDefaultOpt);
    practitioners.forEach(function (p) {
      var op = el('option', '', p);
      op.value = p;
      if (b.practitioner === p) op.selected = true;
      prSel.appendChild(op);
    });
    prSel.addEventListener('change', function (e) {
      b.practitioner = e.target.value;
    });
    prField.appendChild(prSel);
    metaGrid.appendChild(prField);
    rightCard.appendChild(metaGrid);

    // Selected services cart (with per-item clinical/optical details input!)
    if (b.items.length > 0) {
      var cart = el('div', 'pcs-cart-list');
      b.items.forEach(function (it, idx) {
        var itemCard = el('div', 'pcs-cart-item');
        var row = el('div', 'pcs-cart-row');
        var nameDiv = el('div');
        nameDiv.style.minWidth = '0';
        var n1 = el('div', '', (it.isSupplement ? '[Supplément] ' : '') + it.serviceName);
        n1.style.fontSize = '13px';
        n1.style.fontWeight = '700';
        n1.style.color = it.isSupplement ? 'var(--pcs-accent)' : 'var(--pcs-ink)';
        var n2 = el('div', 'pcs-rank-meta pcs-num', it.category + ' · ' + formatFcfa(it.unitPrice) + ' / unité');
        nameDiv.appendChild(n1);
        nameDiv.appendChild(n2);
        row.appendChild(nameDiv);

        var qtyInp = el('input', 'pcs-input pcs-num');
        qtyInp.type = 'number';
        qtyInp.min = '1';
        qtyInp.max = '50';
        qtyInp.value = String(it.quantity);
        qtyInp.style.minHeight = '36px';
        qtyInp.style.padding = '4px 6px';
        qtyInp.style.textAlign = 'center';
        qtyInp.setAttribute('aria-label', 'Quantité');
        qtyInp.addEventListener('change', function (e) {
          it.quantity = Math.max(1, parseInt(e.target.value, 10) || 1);
          render();
        });
        row.appendChild(qtyInp);

        var priceInp = el('input', 'pcs-input pcs-num');
        priceInp.type = 'number';
        priceInp.min = '0';
        priceInp.step = '1';
        priceInp.value = String(it.unitPrice);
        priceInp.style.minHeight = '36px';
        priceInp.style.padding = '4px 7px';
        priceInp.style.textAlign = 'right';
        priceInp.setAttribute('aria-label', 'Prix unitaire FCFA');
        priceInp.addEventListener('change', function (e) {
          it.unitPrice = Math.max(0, Math.round(Number(e.target.value) || 0));
          render();
        });
        row.appendChild(priceInp);

        var delBtn = el('button', 'pcs-btn pcs-btn-ghost');
        delBtn.type = 'button';
        delBtn.style.padding = '0';
        delBtn.style.color = 'var(--pcs-neg)';
        delBtn.setAttribute('aria-label', 'Retirer ' + it.serviceName);
        delBtn.appendChild(createSvgIcon(ICONS.close, 15));
        delBtn.addEventListener('click', function () {
          b.items.splice(idx, 1);
          if (b.items.length === 0) {
            b.amountPaidTouched = false;
            b.amountPaid = '';
          }
          render();
        });
        row.appendChild(delBtn);

        itemCard.appendChild(row);

        var detInp = el('input', 'pcs-cart-detail-inp');
        detInp.type = 'text';
        detInp.placeholder = 'Détails / précision (ex : Écho obstétricale, Monture + verres anti-reflets...)';
        detInp.value = it.details || '';
        detInp.setAttribute('aria-label', 'Détails pour ' + it.serviceName);
        detInp.addEventListener('input', function (e) {
          it.details = e.target.value;
        });
        itemCard.appendChild(detInp);

        cart.appendChild(itemCard);
      });
      rightCard.appendChild(cart);
    } else {
      var empCart = el('div', 'pcs-empty');
      empCart.style.padding = '22px 14px';
      empCart.style.border = '1px dashed var(--pcs-border-inner)';
      empCart.style.borderRadius = '14px';
      empCart.style.background = 'var(--pcs-surface-inner)';
      empCart.appendChild(el('p', 'pcs-empty-desc', 'Sélectionnez les services officiels PMS / PMS Optique à gauche ou ajoutez un supplément pour composer la facture.'));
      rightCard.appendChild(empCart);
    }

    // Adjustments: Remise, Prise en charge IPM, Mode de règlement, Montant encaissé
    var adjGrid = el('div', 'pcs-form-grid');
    adjGrid.style.marginTop = '14px';

    var sumBox = el('div');
    sumBox.style.marginTop = '14px';
    sumBox.style.paddingTop = '10px';
    sumBox.style.borderTop = '1px solid var(--pcs-border-inner)';

    var renderSummaryBox = function () {
      var curTotals = computeBillingDraftTotals();
      sumBox.textContent = '';
      var addLine = function (lbl, val, cls) {
        var l = el('div', 'pcs-summary-line' + (cls ? ' ' + cls : ''));
        l.appendChild(el('span', '', lbl));
        l.appendChild(el('span', 'pcs-num', val));
        sumBox.appendChild(l);
      };
      addLine('Sous-total actes', formatFcfa(curTotals.gross));
      if (curTotals.discount > 0) addLine('Remise accordée', '-' + formatFcfa(curTotals.discount));
      if (curTotals.insurance > 0) addLine('Prise en charge IPM / Assurance', '-' + formatFcfa(curTotals.insurance));
      addLine('Total net à payer par le patient', formatFcfa(curTotals.patientDue), 'pcs-summary-total');
      if (curTotals.balanceDue > 0) {
        var balLine = el('div', 'pcs-summary-line');
        balLine.style.color = 'var(--pcs-neg)';
        balLine.style.fontWeight = '700';
        balLine.appendChild(el('span', '', 'Reste à régler (impayé)'));
        balLine.appendChild(el('span', 'pcs-num', formatFcfa(curTotals.balanceDue)));
        sumBox.appendChild(balLine);
      }
      if (!b.amountPaidTouched && paidInp) {
        paidInp.value = String(curTotals.patientDue);
      }
      if (paidHint) {
        paidHint.textContent = '';
        if (curTotals.patientDue > 0 && !b.amountPaidTouched) {
          paidHint.appendChild(el('span', '', 'Pré-rempli selon les services : ' + formatFcfa(curTotals.patientDue)));
        } else if (b.amountPaidTouched && curTotals.patientDue > 0) {
          paidHint.appendChild(el('span', '', 'Montant personnalisé'));
          var syncBtn = el('button', 'pcs-paid-sync-btn', 'Remplir ' + formatFcfa(curTotals.patientDue));
          syncBtn.type = 'button';
          syncBtn.addEventListener('click', function () {
            b.amountPaidTouched = false;
            b.amountPaid = '';
            renderSummaryBox();
          });
          paidHint.appendChild(syncBtn);
        }
      }
    };

    var discField = el('div', 'pcs-field');
    discField.appendChild(el('label', 'pcs-label', 'Remise (FCFA)'));
    var discInp = el('input', 'pcs-input pcs-num');
    discInp.type = 'number';
    discInp.min = '0';
    discInp.step = '1';
    discInp.value = String(b.discount || 0);
    discInp.addEventListener('input', function (e) {
      b.discount = Math.max(0, Math.round(Number(e.target.value) || 0));
      renderSummaryBox();
    });
    discField.appendChild(discInp);
    adjGrid.appendChild(discField);

    var ipmField = el('div', 'pcs-field');
    ipmField.appendChild(el('label', 'pcs-label', 'Part IPM / Assurance (FCFA)'));
    var ipmInp = el('input', 'pcs-input pcs-num');
    ipmInp.type = 'number';
    ipmInp.min = '0';
    ipmInp.step = '1';
    ipmInp.value = String(b.insuranceCoverage || 0);
    ipmInp.addEventListener('input', function (e) {
      b.insuranceCoverage = Math.max(0, Math.round(Number(e.target.value) || 0));
      renderSummaryBox();
    });
    ipmField.appendChild(ipmInp);
    adjGrid.appendChild(ipmField);

    var pmField = el('div', 'pcs-field');
    pmField.appendChild(el('label', 'pcs-label', 'Mode de paiement'));
    var pmSel = el('select', 'pcs-select');
    Object.keys(payLabels).forEach(function (k) {
      var op = el('option', '', payLabels[k]);
      op.value = k;
      if (b.paymentMethod === k) op.selected = true;
      pmSel.appendChild(op);
    });
    pmSel.addEventListener('change', function (e) {
      b.paymentMethod = e.target.value;
    });
    pmField.appendChild(pmSel);
    adjGrid.appendChild(pmField);

    var paidField = el('div', 'pcs-field');
    paidField.appendChild(el('label', 'pcs-label', 'Montant réglé (FCFA)'));
    var paidInp = el('input', 'pcs-input pcs-num');
    paidInp.type = 'number';
    paidInp.min = '0';
    paidInp.step = '1';
    paidInp.value = String(b.amountPaidTouched ? b.amountPaid : totals.patientDue);
    paidInp.addEventListener('input', function (e) {
      if (String(e.target.value).trim() === '') {
        b.amountPaidTouched = false;
        b.amountPaid = '';
      } else {
        b.amountPaidTouched = true;
        b.amountPaid = e.target.value;
      }
      renderSummaryBox();
    });
    paidField.appendChild(paidInp);
    var paidHint = el('div', 'pcs-paid-hint');
    paidField.appendChild(paidHint);
    adjGrid.appendChild(paidField);

    var noteField = el('div', 'pcs-field pcs-field-full');
    noteField.appendChild(el('label', 'pcs-label', 'Observations / Motif clinique (optionnel)'));
    var noteInp = el('input', 'pcs-input');
    noteInp.type = 'text';
    noteInp.placeholder = 'Ex : Contrôle grossesse T2, suivi tension...';
    noteInp.value = b.notes || '';
    noteInp.addEventListener('input', function (e) {
      b.notes = e.target.value;
    });
    noteField.appendChild(noteInp);
    adjGrid.appendChild(noteField);

    rightCard.appendChild(adjGrid);

    // Live totals summary
    renderSummaryBox();
    rightCard.appendChild(sumBox);

    var submitBtn = el('button', 'pcs-btn pcs-btn-primary', 'Enregistrer le passage & Éditer le ticket');
    submitBtn.type = 'button';
    submitBtn.style.width = '100%';
    submitBtn.style.minHeight = '44px';
    submitBtn.style.marginTop = '14px';
    submitBtn.disabled = isCurrentUserReadOnly();
    submitBtn.addEventListener('click', submitBillingVisit);
    rightCard.appendChild(submitBtn);

    grid.appendChild(rightCard);
    wrap.appendChild(grid);
    return wrap;
  }

  /* =========================================================================
   * VIEW 3: DOSSIERS PATIENTS
   * ========================================================================= */
  function renderPatientsView() {
    var wrap = el('div', 'pcs-container');

    var card = el('div', 'pcs-card');
    var tb = el('div', 'pcs-toolbar');
    tb.style.marginBottom = '16px';

    var left = el('div', 'pcs-toolbar-left');
    var search = el('input', 'pcs-input');
    search.type = 'search';
    search.placeholder = 'Rechercher un patient (nom, code PMS-PAT-..., téléphone, quartier)...';
    search.style.maxWidth = '420px';
    search.value = state.patientSearch;
    search.addEventListener('input', function (e) {
      state.patientSearch = e.target.value;
      render();
    });
    left.appendChild(search);
    tb.appendChild(left);

    if (!isCurrentUserReadOnly()) {
      var addBtn = el('button', 'pcs-btn pcs-btn-primary', '+ Enregistrer un patient');
      addBtn.type = 'button';
      addBtn.addEventListener('click', function () {
        state.addingPatient = !state.addingPatient;
        render();
      });
      tb.appendChild(addBtn);
    }
    card.appendChild(tb);

    // Inline quick add patient form
    if (state.addingPatient && !isCurrentUserReadOnly()) {
      var formBox = el('form');
      formBox.style.padding = '16px';
      formBox.style.marginBottom = '16px';
      formBox.style.background = 'var(--pcs-surface-inner)';
      formBox.style.border = '1px solid var(--pcs-border-inner)';
      formBox.style.boxShadow = 'inset 0 1px 0 var(--pcs-specular)';
      formBox.style.borderRadius = '16px';

      var fg = el('div', 'pcs-form-grid');
      var fName = el('input', 'pcs-input');
      fName.placeholder = 'Nom complet *';
      fName.required = true;
      var fPhone = el('input', 'pcs-input');
      fPhone.placeholder = 'Téléphone *';
      fPhone.required = true;
      var fAddr = el('input', 'pcs-input');
      fAddr.placeholder = 'Quartier (Almadies 2, Rufisque, Keur Massar...)';
      var fIns = el('input', 'pcs-input');
      fIns.placeholder = 'IPM / Assurance (optionnel)';

      [
        ['Nom complet *', fName],
        ['Téléphone *', fPhone],
        ['Quartier / Adresse', fAddr],
        ['IPM / Assurance', fIns],
      ].forEach(function (pair) {
        var f = el('div', 'pcs-field');
        f.appendChild(el('label', 'pcs-label', pair[0]));
        f.appendChild(pair[1]);
        fg.appendChild(f);
      });
      formBox.appendChild(fg);

      var actRow = el('div');
      actRow.style.display = 'flex';
      actRow.style.gap = '8px';
      actRow.style.marginTop = '12px';
      var saveP = el('button', 'pcs-btn pcs-btn-primary', 'Créer le dossier patient');
      saveP.type = 'submit';
      var cancelP = el('button', 'pcs-btn pcs-btn-outline', 'Annuler');
      cancelP.type = 'button';
      cancelP.addEventListener('click', function () {
        state.addingPatient = false;
        render();
      });
      actRow.appendChild(saveP);
      actRow.appendChild(cancelP);
      formBox.appendChild(actRow);

      formBox.addEventListener('submit', function (e) {
        e.preventDefault();
        dirtyVaultSync = true;
        apiFetch('/api/clinic/patients', {
          method: 'POST',
          body: {
            name: fName.value.trim(),
            phone: fPhone.value.trim(),
            address: fAddr.value.trim(),
            insuranceName: fIns.value.trim(),
            insuranceType: fIns.value.trim() ? 'IPM / Assurance' : 'Particulier',
          },
        }).then(function (res) {
          if (!res.ok) {
            showToast((res.data && res.data.error) || 'Erreur création dossier.', true);
            return;
          }
          if (res.data && res.data.patient) upsertVaultItem('patients', res.data.patient);
          dirtyVaultSync = false;
          state.addingPatient = false;
          showToast('Dossier créé : ' + res.data.patient.code + ' — ' + res.data.patient.name, false);
          loadAllData(true);
        });
      });
      card.appendChild(formBox);
    }

    var q = state.patientSearch.trim().toLowerCase();
    var rows = state.patients.filter(function (p) {
      if (!q) return true;
      return (p.code + ' ' + p.name + ' ' + p.phone + ' ' + (p.address || '') + ' ' + (p.insuranceName || '')).toLowerCase().indexOf(q) !== -1;
    });

    if (rows.length > 0) {
      var tw = el('div', 'pcs-table-wrap');
      var tbl = el('table', 'pcs-table');
      var thead = el('thead');
      var hr = el('tr');
      ['Code dossier', 'Patient & Contact', 'Quartier / Couverture', 'Passages', 'Total facturé', 'Solde dû', 'Actions'].forEach(function (lbl, idx) {
        hr.appendChild(el('th', idx >= 3 && idx <= 5 ? 'is-right' : '', lbl));
      });
      thead.appendChild(hr);
      tbl.appendChild(thead);

      var tbody = el('tbody');
      rows.forEach(function (p) {
        var tr = el('tr');
        var tdCode = el('td', 'pcs-num', p.code);
        tdCode.style.fontWeight = '700';
        tdCode.style.color = 'var(--pcs-accent)';
        tr.appendChild(tdCode);

        var tdName = el('td');
        var nm = el('div', '', p.name);
        nm.style.fontWeight = '700';
        tdName.appendChild(nm);
        tdName.appendChild(el('div', 'pcs-rank-meta pcs-num', p.phone));
        tr.appendChild(tdName);

        var tdMeta = el('td');
        tdMeta.appendChild(el('div', '', p.address || '—'));
        tdMeta.appendChild(el('div', 'pcs-rank-meta', p.insuranceName ? p.insuranceType + ' · ' + p.insuranceName : p.insuranceType || 'Particulier'));
        tr.appendChild(tdMeta);

        var tdCnt = el('td', 'is-right pcs-num', String(p.visitCount || 0));
        tdCnt.style.fontWeight = '700';
        tr.appendChild(tdCnt);

        tr.appendChild(el('td', 'is-right pcs-num', formatFcfa(p.totalBilled || 0)));

        var tdBal = el('td', 'is-right pcs-num', formatFcfa(p.balanceDue || 0));
        tdBal.style.color = p.balanceDue > 0 ? 'var(--pcs-neg)' : 'var(--pcs-muted)';
        tdBal.style.fontWeight = p.balanceDue > 0 ? '700' : '500';
        tr.appendChild(tdBal);

        var tdAct = el('td');
        var actRow = el('div');
        actRow.style.display = 'flex';
        actRow.style.gap = '6px';
        var btnView = el('button', 'pcs-btn pcs-btn-outline', 'Dossier');
        btnView.type = 'button';
        btnView.style.height = '30px';
        btnView.style.fontSize = '12px';
        btnView.addEventListener('click', function () {
          openPatientProfile(p.id);
        });
        actRow.appendChild(btnView);

        if (!isCurrentUserReadOnly()) {
          var btnBill = el('button', 'pcs-btn pcs-btn-primary', '+ Passage');
          btnBill.type = 'button';
          btnBill.style.height = '30px';
          btnBill.style.fontSize = '12px';
          btnBill.addEventListener('click', function () {
            resetBillingDraft({ patientId: p.id });
            state.activeTab = 'billing';
            render();
          });
          actRow.appendChild(btnBill);
        }
        tdAct.appendChild(actRow);
        tr.appendChild(tdAct);
        tbody.appendChild(tr);
      });
      tbl.appendChild(tbody);
      tw.appendChild(tbl);
      card.appendChild(tw);
    } else {
      var emp = el('div', 'pcs-empty');
      emp.appendChild(el('p', 'pcs-empty-title', 'Aucun dossier patient enregistré'));
      emp.appendChild(el('p', 'pcs-empty-desc', 'Chaque patient accueilli à la clinique reçoit un numéro de dossier unique (PMS-PAT-0001) avec l\'historique complet de ses prestations et reçus.'));
      card.appendChild(emp);
    }

    wrap.appendChild(card);
    return wrap;
  }

  /* =========================================================================
   * VIEW 4: RENDEZ-VOUS & PMS OPTIQUE (Opérations cliniques)
   * ========================================================================= */
  function renderOperationsView() {
    var wrap = el('div', 'pcs-container');
    var dash = state.dashboardData || {};
    var rdvs = dash.appointments || [];
    var quotes = dash.quotes || [];

    var card = el('div', 'pcs-card');
    var head = el('div', 'pcs-card-head');
    var hl = el('div');
    hl.appendChild(el('h3', 'pcs-card-title', 'File active : Rendez-vous & PMS Optique'));
    hl.appendChild(el('p', 'pcs-card-sub', 'Confirmez les demandes reçues du site et convertissez-les en 1 clic vers la facturation patient'));
    head.appendChild(hl);

    var seg = el('div', 'pcs-segmented');
    var btnRdv = el('button', 'pcs-seg-btn' + (state.opsSubTab === 'rdvs' ? ' is-active' : ''), 'Rendez-vous (' + rdvs.length + ')');
    btnRdv.type = 'button';
    btnRdv.addEventListener('click', function () {
      state.opsSubTab = 'rdvs';
      render();
    });
    var btnQ = el('button', 'pcs-seg-btn' + (state.opsSubTab === 'quotes' ? ' is-active' : ''), 'Devis Optique (' + quotes.length + ')');
    btnQ.type = 'button';
    btnQ.addEventListener('click', function () {
      state.opsSubTab = 'quotes';
      render();
    });
    seg.appendChild(btnRdv);
    seg.appendChild(btnQ);
    head.appendChild(seg);
    card.appendChild(head);

    if (state.opsSubTab === 'rdvs') {
      if (rdvs.length === 0) {
        var empR = el('div', 'pcs-empty');
        empR.appendChild(el('p', 'pcs-empty-title', 'Aucun rendez-vous enregistré'));
        empR.appendChild(el('p', 'pcs-empty-desc', 'Les demandes soumises depuis le site internet apparaissent ici en temps réel.'));
        card.appendChild(empR);
      } else {
        var tw = el('div', 'pcs-table-wrap');
        var tbl = el('table', 'pcs-table');
        var thead = el('thead');
        var hr = el('tr');
        ['Patient', 'Spécialité & Date souhaitée', 'Statut', 'Actions'].forEach(function (l) {
          hr.appendChild(el('th', '', l));
        });
        thead.appendChild(hr);
        tbl.appendChild(thead);

        var tbody = el('tbody');
        rdvs.forEach(function (r) {
          var tr = el('tr');
          var tdP = el('td');
          var nm = el('div', '', r.name);
          nm.style.fontWeight = '700';
          tdP.appendChild(nm);
          tdP.appendChild(el('div', 'pcs-rank-meta pcs-num', r.phone + (r.email ? ' · ' + r.email : '')));
          tr.appendChild(tdP);

          var tdS = el('td');
          var sp = el('div', '', r.specialty || 'Médecine Générale');
          sp.style.fontWeight = '600';
          tdS.appendChild(sp);
          tdS.appendChild(el('div', 'pcs-rank-meta', (r.preferredDate ? formatDateFr(r.preferredDate) : 'Dès que possible') + (r.notes ? ' · ' + r.notes : '')));
          tr.appendChild(tdS);

          var tdSt = el('td');
          tdSt.appendChild(renderStatusSpan(RDV_STATUS_META[r.status] || RDV_STATUS_META.nouveau));
          tr.appendChild(tdSt);

          var tdA = el('td');
          var row = el('div');
          row.style.display = 'flex';
          row.style.gap = '6px';
          row.style.flexWrap = 'wrap';

          if (!isCurrentUserReadOnly()) {
            if (r.status !== 'confirme' && r.status !== 'termine') {
              var bConf = el('button', 'pcs-btn pcs-btn-outline', 'Confirmer');
              bConf.type = 'button';
              bConf.style.height = '30px';
              bConf.style.fontSize = '12px';
              bConf.addEventListener('click', function () {
                apiFetch('/api/appointments', { method: 'PATCH', body: { id: r.id, status: 'confirme' } }).then(function () {
                  showToast('Rendez-vous confirmé.', false);
                  loadAllData(true);
                });
              });
              row.appendChild(bConf);
            }
            var bBill = el('button', 'pcs-btn pcs-btn-primary', 'Facturer ce patient');
            bBill.type = 'button';
            bBill.style.height = '30px';
            bBill.style.fontSize = '12px';
            bBill.addEventListener('click', function () {
              startBillingFromAppointment(r);
            });
            row.appendChild(bBill);
          }

          var phoneDigits = String(r.phone || '').replace(/[^\d+]+/g, '');
          if (phoneDigits.length >= 7) {
            var aTel = el('a', 'pcs-btn pcs-btn-outline', 'Appeler');
            aTel.href = 'tel:' + phoneDigits;
            aTel.style.minHeight = '32px';
            aTel.style.fontSize = '12px';
            row.appendChild(aTel);
          }

          tdA.appendChild(row);
          tr.appendChild(tdA);
          tbody.appendChild(tr);
        });
        tbl.appendChild(tbody);
        tw.appendChild(tbl);
        card.appendChild(tw);
      }
    } else {
      if (quotes.length === 0) {
        var empQ = el('div', 'pcs-empty');
        empQ.appendChild(el('p', 'pcs-empty-title', 'Aucune demande PMS Optique'));
        empQ.appendChild(el('p', 'pcs-empty-desc', 'Les ordonnances et demandes de devis lunetterie envoyées depuis le site s\'affichent ici.'));
        card.appendChild(empQ);
      } else {
        var twQ = el('div', 'pcs-table-wrap');
        var tblQ = el('table', 'pcs-table');
        var theadQ = el('thead');
        var hrQ = el('tr');
        ['Patient', 'Demande / Ordonnance', 'Statut', 'Actions'].forEach(function (l) {
          hrQ.appendChild(el('th', '', l));
        });
        theadQ.appendChild(hrQ);
        tblQ.appendChild(theadQ);

        var tbodyQ = el('tbody');
        quotes.forEach(function (q) {
          var tr = el('tr');
          var tdP = el('td');
          var nm = el('div', '', q.name);
          nm.style.fontWeight = '700';
          tdP.appendChild(nm);
          tdP.appendChild(el('div', 'pcs-rank-meta pcs-num', q.phone));
          tr.appendChild(tdP);

          var tdD = el('td');
          tdD.appendChild(el('div', '', q.fileName || 'Demande devis optique'));
          if (q.notes) tdD.appendChild(el('div', 'pcs-rank-meta', q.notes));
          tr.appendChild(tdD);

          var tdS = el('td');
          tdS.appendChild(renderStatusSpan(RDV_STATUS_META[q.status] || RDV_STATUS_META.nouveau));
          tr.appendChild(tdS);

          var tdA = el('td');
          var row = el('div');
          row.style.display = 'flex';
          row.style.gap = '6px';
          if (!isCurrentUserReadOnly()) {
            var bBill = el('button', 'pcs-btn pcs-btn-primary', 'Facturer Optique');
            bBill.type = 'button';
            bBill.style.height = '30px';
            bBill.style.fontSize = '12px';
            bBill.addEventListener('click', function () {
              startBillingFromQuote(q);
            });
            row.appendChild(bBill);
          }
          tdA.appendChild(row);
          tr.appendChild(tdA);
          tbodyQ.appendChild(tr);
        });
        tblQ.appendChild(tbodyQ);
        twQ.appendChild(tblQ);
        card.appendChild(twQ);
      }
    }

    wrap.appendChild(card);
    return wrap;
  }

  /* =========================================================================
   * VIEW 5A: DÉPENSES & CHARGES (Accès direct, saisie rapide & graphique)
   * ========================================================================= */
  function renderExpensesView() {
    var wrap = el('div', 'pcs-container');
    var dash = state.dashboardData;
    if (!dash || !dash.analytics) return wrap;
    var a = dash.analytics;
    var k = a.kpis;
    var expCategories = dash.expenseCategories || [];
    var payLabels = dash.paymentMethodLabels || {};
    var isAdmin = isCurrentUserAdmin();

    // 4-KPI Summary Strip for Expenses
    var kpiGrid = el('div', 'pcs-kpi-grid');
    var avgExp = state.expenses.length > 0 ? Math.round(k.totalExpenses / state.expenses.length) : 0;
    var topCat = (a.expensesByCategory && a.expensesByCategory[0]) || null;
    [
      { lbl: 'Total dépenses (' + formatMonthLabel(a.month) + ')', val: formatFcfa(k.totalExpenses), sub: state.expenses.length + ' écriture(s) enregistrée(s)', color: 'var(--pcs-neg)' },
      { lbl: 'Dépenses du jour', val: formatFcfa(k.todayExpenses || 0), sub: 'Solde caisse jour : ' + formatFcfa(k.todayNetCash || 0), color: 'var(--pcs-ink)' },
      { lbl: 'Montant moyen / charge', val: formatFcfa(avgExp), sub: 'Ratio charges / recettes : ' + (k.totalCollected > 0 ? Math.round((k.totalExpenses / k.totalCollected) * 100) : 0) + '%', color: 'var(--pcs-accent)' },
      { lbl: 'Poste de dépense n°1', val: topCat ? topCat.category : 'Aucune charge', sub: topCat ? formatFcfa(topCat.amount) + ' · ' + (topCat.sharePct || 0) + '%' : 'Enregistrez une charge ci-dessous', color: 'var(--pcs-ink)' },
    ].forEach(function (m) {
      var card = el('div', 'pcs-card');
      card.appendChild(el('p', 'pcs-kpi-label', m.lbl));
      var val = el('p', m.val.length > 18 ? 'pcs-kpi-val-sm pcs-num' : 'pcs-kpi-val pcs-num', m.val);
      val.style.color = m.color;
      card.appendChild(val);
      card.appendChild(el('p', 'pcs-kpi-meta pcs-num', m.sub));
      kpiGrid.appendChild(card);
    });
    wrap.appendChild(kpiGrid);

    // Prominent Direct Expense Entry Card (always at the top!)
    var entryCard = el('div', 'pcs-card');
    var eh = el('div', 'pcs-card-head');
    var ehl = el('div');
    ehl.appendChild(el('h3', 'pcs-card-title', 'Enregistrer une nouvelle dépense'));
    ehl.appendChild(el('p', 'pcs-card-sub', 'Saisie directe des charges cliniques (consommables, réactifs, salaires, loyer, optique, maintenance)'));
    eh.appendChild(ehl);
    entryCard.appendChild(eh);

    if (isAdmin) {
      var form = el('form');
      var fg = el('div', 'pcs-form-grid-3');

      var fLbl = el('div', 'pcs-field');
      fLbl.appendChild(el('label', 'pcs-label', 'Libellé de la dépense *'));
      var iLbl = el('input', 'pcs-input');
      iLbl.type = 'text';
      iLbl.required = true;
      iLbl.placeholder = 'Ex : Réactifs glycémie, Loyer mensuel, Gel écho...';
      fLbl.appendChild(iLbl);
      fg.appendChild(fLbl);

      var fAmt = el('div', 'pcs-field');
      fAmt.appendChild(el('label', 'pcs-label', 'Montant (FCFA) *'));
      var iAmt = el('input', 'pcs-input pcs-num');
      iAmt.type = 'number';
      iAmt.min = '1';
      iAmt.step = '1';
      iAmt.required = true;
      iAmt.placeholder = 'Ex : 25000';
      fAmt.appendChild(iAmt);
      fg.appendChild(fAmt);

      var fCat = el('div', 'pcs-field');
      fCat.appendChild(el('label', 'pcs-label', 'Catégorie'));
      var iCat = el('select', 'pcs-select');
      expCategories.forEach(function (c) {
        var op = el('option', '', c);
        op.value = c;
        iCat.appendChild(op);
      });
      fCat.appendChild(iCat);
      fg.appendChild(fCat);

      var fDate = el('div', 'pcs-field');
      fDate.appendChild(el('label', 'pcs-label', 'Date'));
      var iDate = el('input', 'pcs-input');
      iDate.type = 'date';
      iDate.value = todayYmd();
      fDate.appendChild(iDate);
      fg.appendChild(fDate);

      var fPm = el('div', 'pcs-field');
      fPm.appendChild(el('label', 'pcs-label', 'Mode de règlement'));
      var iPm = el('select', 'pcs-select');
      Object.keys(payLabels).forEach(function (pk) {
        var op = el('option', '', payLabels[pk]);
        op.value = pk;
        iPm.appendChild(op);
      });
      fPm.appendChild(iPm);
      fg.appendChild(fPm);

      var fNote = el('div', 'pcs-field');
      fNote.appendChild(el('label', 'pcs-label', 'Fournisseur / note (optionnel)'));
      var iNote = el('input', 'pcs-input');
      iNote.type = 'text';
      iNote.placeholder = 'Ex : Pharmacie Darou Salam, Facture n°...';
      fNote.appendChild(iNote);
      fg.appendChild(fNote);

      form.appendChild(fg);

      var subRow = el('div');
      subRow.style.marginTop = '12px';
      subRow.style.display = 'flex';
      subRow.style.justifyContent = 'flex-end';
      var subBtn = el('button', 'pcs-btn pcs-btn-accent');
      subBtn.type = 'submit';
      subBtn.appendChild(createSvgIcon(ICONS.plus, 15));
      subBtn.appendChild(document.createTextNode('Valider et enregistrer la dépense'));
      subRow.appendChild(subBtn);
      form.appendChild(subRow);

      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        submitQuickExpense(
          {
            label: iLbl.value,
            amount: iAmt.value,
            category: iCat.value,
            date: iDate.value,
            paymentMethod: iPm.value,
            notes: iNote.value,
          },
          function () {
            iLbl.value = '';
            iAmt.value = '';
            iNote.value = '';
          },
        );
      });
      entryCard.appendChild(form);
    } else {
      var roInfo = el('p', 'pcs-empty-desc', 'L\'enregistrement des dépenses est réservé aux profils Direction et Administrateur.');
      entryCard.appendChild(roInfo);
    }
    wrap.appendChild(entryCard);

    // Visual Analytics Row: Expense Category Donut + 6-Month Financial Curve
    var visGrid = el('div', 'pcs-grid-2');

    var expDonutCard = el('div', 'pcs-card');
    expDonutCard.appendChild(el('h3', 'pcs-card-title', 'Répartition des charges par catégorie'));
    expDonutCard.appendChild(el('p', 'pcs-card-sub', 'Visualisation des postes de dépenses sur ' + formatMonthLabel(a.month)));
    if (a.expensesByCategory && a.expensesByCategory.length > 0) {
      var eStage = el('div', 'pcs-chart-stage');
      eStage.style.marginTop = '14px';
      var eWrap = el('div', 'pcs-donut-wrap');
      var eSegs = a.expensesByCategory.map(function (c, idx) {
        return {
          label: c.category + ' (' + c.count + ')',
          value: c.amount,
          share: c.sharePct || 0,
          color: CHART_PALETTE[(idx + 2) % CHART_PALETTE.length],
        };
      });
      eWrap.appendChild(buildDonutChartSvg(eSegs, formatCompactFcfa(k.totalExpenses), 'Dépenses'));
      var eLeg = el('div', 'pcs-donut-legend');
      eSegs.forEach(function (sg) {
        var r = el('div', 'pcs-legend-row');
        var lft = el('div', 'pcs-legend-left');
        var sw = el('span', 'pcs-legend-swatch');
        sw.style.background = sg.color;
        lft.appendChild(sw);
        lft.appendChild(el('span', 'pcs-legend-name', sg.label));
        r.appendChild(lft);
        r.appendChild(el('span', 'pcs-legend-val pcs-num', formatFcfa(sg.value) + ' · ' + sg.share + '%'));
        eLeg.appendChild(r);
      });
      eWrap.appendChild(eLeg);
      eStage.appendChild(eWrap);
      expDonutCard.appendChild(eStage);
    } else {
      var empED = el('div', 'pcs-empty');
      empED.appendChild(el('p', 'pcs-empty-desc', 'Le graphique des postes de dépenses apparaît dès la première charge enregistrée.'));
      expDonutCard.appendChild(empED);
    }
    visGrid.appendChild(expDonutCard);

    var curveCard = el('div', 'pcs-card');
    curveCard.appendChild(el('h3', 'pcs-card-title', 'Courbe Recettes vs Dépenses (6 mois)'));
    curveCard.appendChild(el('p', 'pcs-card-sub', 'Impact des charges sur la trésorerie et le résultat net mensuel'));
    var cStage = el('div', 'pcs-chart-stage');
    cStage.style.marginTop = '14px';
    cStage.appendChild(buildFinancialCurvesSvg(a.monthlyTrend || [], 'monthly'));
    curveCard.appendChild(cStage);
    visGrid.appendChild(curveCard);
    wrap.appendChild(visGrid);

    // Searchable & Filterable Expenses Ledger
    var listCard = el('div', 'pcs-card');
    var tb = el('div', 'pcs-toolbar');
    tb.style.marginBottom = '14px';
    var tblHead = el('div');
    tblHead.appendChild(el('h3', 'pcs-card-title', 'Journal complet des dépenses (' + state.expenses.length + ')'));
    tb.appendChild(tblHead);

    var flt = el('div');
    flt.style.display = 'flex';
    flt.style.gap = '8px';
    flt.style.flexWrap = 'wrap';

    var sInp = el('input', 'pcs-input pcs-filter-inp');
    sInp.type = 'search';
    sInp.placeholder = 'Rechercher une dépense...';
    sInp.value = state.expenseSearch;
    sInp.addEventListener('input', function (e) {
      state.expenseSearch = e.target.value;
      render();
    });
    flt.appendChild(sInp);

    var cSel = el('select', 'pcs-select-sm');
    var oAll = el('option', '', 'Toutes catégories');
    oAll.value = 'all';
    cSel.appendChild(oAll);
    expCategories.forEach(function (c) {
      var op = el('option', '', c);
      op.value = c;
      if (state.expenseCategoryFilter === c) op.selected = true;
      cSel.appendChild(op);
    });
    cSel.addEventListener('change', function (e) {
      state.expenseCategoryFilter = e.target.value;
      render();
    });
    flt.appendChild(cSel);
    tb.appendChild(flt);
    listCard.appendChild(tb);

    var eq = state.expenseSearch.trim().toLowerCase();
    var filteredExp = state.expenses.filter(function (e) {
      if (state.expenseCategoryFilter !== 'all' && e.category !== state.expenseCategoryFilter) return false;
      if (!eq) return true;
      return (e.label + ' ' + e.category + ' ' + (e.notes || '')).toLowerCase().indexOf(eq) !== -1;
    });

    if (filteredExp.length > 0) {
      var tw = el('div', 'pcs-table-wrap');
      var tbl = el('table', 'pcs-table');
      var thead = el('thead');
      var hr = el('tr');
      ['Date', 'Libellé & note', 'Catégorie', 'Mode', 'Montant', ''].forEach(function (l, idx) {
        hr.appendChild(el('th', idx === 4 ? 'is-right' : '', l));
      });
      thead.appendChild(hr);
      tbl.appendChild(thead);

      var tbody = el('tbody');
      filteredExp.forEach(function (e) {
        var tr = el('tr');
        tr.appendChild(el('td', 'pcs-num', formatDateFr(e.date)));
        var tdL = el('td');
        var lbl = el('div', '', e.label);
        lbl.style.fontWeight = '700';
        tdL.appendChild(lbl);
        if (e.notes) tdL.appendChild(el('div', 'pcs-rank-meta', e.notes));
        tr.appendChild(tdL);
        tr.appendChild(el('td', '', e.category));
        tr.appendChild(el('td', '', payLabels[e.paymentMethod] || e.paymentMethod));
        var tdM = el('td', 'is-right pcs-num', '-' + formatFcfa(e.amount));
        tdM.style.color = 'var(--pcs-neg)';
        tdM.style.fontWeight = '800';
        tr.appendChild(tdM);
        var tdDel = el('td', 'is-right');
        if (isAdmin) {
          var del = el('button', 'pcs-btn pcs-btn-ghost');
          del.type = 'button';
          del.style.color = 'var(--pcs-neg)';
          del.setAttribute('aria-label', 'Supprimer la dépense ' + e.label);
          del.appendChild(createSvgIcon(ICONS.trash, 15));
          del.addEventListener('click', function () {
            apiFetch('/api/clinic/expenses/' + encodeURIComponent(e.id), { method: 'DELETE' }).then(function (res) {
              if (res.ok) {
                removeFromVaultById('expenses', e.id);
                showToast('Dépense supprimée.', false);
                loadAllData(true);
              }
            });
          });
          tdDel.appendChild(del);
        }
        tr.appendChild(tdDel);
        tbody.appendChild(tr);
      });
      tbl.appendChild(tbody);
      tw.appendChild(tbl);
      listCard.appendChild(tw);
    } else {
      var empL = el('div', 'pcs-empty');
      empL.appendChild(el('p', 'pcs-empty-desc', 'Aucune dépense ne correspond aux filtres sélectionnés.'));
      listCard.appendChild(empL);
    }
    wrap.appendChild(listCard);
    return wrap;
  }

  /* =========================================================================
   * VIEW 5B: BILAN FINANCIER MENSUEL & COURBES
   * ========================================================================= */
  function renderFinanceView() {
    var wrap = el('div', 'pcs-container');
    var dash = state.dashboardData;
    if (!dash || !dash.analytics) return wrap;
    var a = dash.analytics;
    var k = a.kpis;
    var expCategories = dash.expenseCategories || [];
    var payLabels = dash.paymentMethodLabels || {};

    // Top Action Bar for Monthly Statement
    var headCard = el('div', 'pcs-card');
    var topRow = el('div', 'pcs-toolbar');
    var hl = el('div');
    hl.appendChild(el('h3', 'pcs-card-title', 'Bilan financier — ' + formatMonthLabel(a.month)));
    hl.appendChild(el('p', 'pcs-card-sub', 'Synthèse comptable complète : courbes financières, recettes, charges, créances IPM et résultat net'));
    topRow.appendChild(hl);

    var exportRow = el('div');
    exportRow.style.display = 'flex';
    exportRow.style.gap = '8px';
    exportRow.style.flexWrap = 'wrap';

    if (isCurrentUserAdmin()) {
      var btnAddExp = el('button', 'pcs-btn pcs-btn-accent');
      btnAddExp.type = 'button';
      btnAddExp.appendChild(createSvgIcon(ICONS.plus, 15));
      btnAddExp.appendChild(document.createTextNode('Nouvelle dépense'));
      btnAddExp.addEventListener('click', openQuickExpenseModal);
      exportRow.appendChild(btnAddExp);
    }

    var btnCsv = el('button', 'pcs-btn pcs-btn-outline');
    btnCsv.type = 'button';
    btnCsv.appendChild(createSvgIcon(ICONS.download, 15));
    btnCsv.appendChild(document.createTextNode('Exporter Excel (CSV)'));
    btnCsv.addEventListener('click', downloadMonthlyCsv);
    exportRow.appendChild(btnCsv);

    var btnPrint = el('button', 'pcs-btn pcs-btn-primary');
    btnPrint.type = 'button';
    btnPrint.appendChild(createSvgIcon(ICONS.print, 15));
    btnPrint.appendChild(document.createTextNode('Imprimer le bilan'));
    btnPrint.addEventListener('click', printMonthlyFinancialReport);
    exportRow.appendChild(btnPrint);

    var btnDlReport = el('button', 'pcs-btn pcs-btn-outline');
    btnDlReport.type = 'button';
    btnDlReport.appendChild(createSvgIcon(ICONS.download, 15));
    btnDlReport.appendChild(document.createTextNode('Télécharger (.html)'));
    btnDlReport.addEventListener('click', function () {
      downloadPrintableHtml(buildPrintableReportHtml(a), 'bilan-financier-' + (a.month || 'pms') + '.html');
    });
    exportRow.appendChild(btnDlReport);

    topRow.appendChild(exportRow);
    headCard.appendChild(topRow);

    // 4-Metric Financial P&L Strip
    var pnlGrid = el('div', 'pcs-kpi-grid');
    pnlGrid.style.marginTop = '16px';
    [
      { lbl: 'Chiffre d\'affaires facturé', val: formatFcfa(k.totalBilled), sub: k.visitCount + (k.visitCount === 1 ? ' facture · ' : ' factures · ') + k.totalActs + (k.totalActs === 1 ? ' acte' : ' actes'), color: 'var(--pcs-ink)' },
      { lbl: 'Recettes encaissées', val: formatFcfa(k.totalCollected), sub: 'Taux de recouvrement : ' + (k.collectionRatePct || 0) + '%', color: 'var(--pcs-pos)' },
      { lbl: 'Charges & dépenses', val: formatFcfa(k.totalExpenses), sub: state.expenses.length + ' écriture(s) de charge', color: 'var(--pcs-neg)' },
      { lbl: 'Résultat net (' + k.netMarginPct + '%)', val: formatFcfa(k.netResult), sub: 'IPM : ' + formatFcfa(k.totalInsuranceDue) + ' · Impayés : ' + formatFcfa(k.totalPatientBalance), color: k.netResult < 0 ? 'var(--pcs-neg)' : 'var(--pcs-ink)' },
    ].forEach(function (m) {
      var box = el('div');
      box.style.padding = '16px';
      box.style.border = '1px solid var(--pcs-border-inner)';
      box.style.borderRadius = '18px';
      box.style.background = 'var(--pcs-surface-inner)';
      box.style.boxShadow = 'inset 0 1px 0 var(--pcs-specular)';
      box.appendChild(el('p', 'pcs-kpi-label', m.lbl));
      var v = el('p', 'pcs-kpi-val pcs-num', m.val);
      v.style.fontSize = '20px';
      v.style.color = m.color;
      box.appendChild(v);
      box.appendChild(el('p', 'pcs-kpi-meta pcs-num', m.sub));
      pnlGrid.appendChild(box);
    });
    headCard.appendChild(pnlGrid);
    wrap.appendChild(headCard);

    // Financial Curves Row: 6-Month Multi-Series Curve + Daily Cashflow Chart
    var finCurvesGrid = el('div', 'pcs-grid-2');

    var mCurveCard = el('div', 'pcs-card');
    mCurveCard.appendChild(el('h3', 'pcs-card-title', 'Courbe du bilan financier (6 mois)'));
    mCurveCard.appendChild(el('p', 'pcs-card-sub', 'Évolution comparée des recettes encaissées, des dépenses et du résultat net mensuel'));
    var mcStage = el('div', 'pcs-chart-stage');
    mcStage.style.marginTop = '12px';
    mcStage.appendChild(buildFinancialCurvesSvg(a.monthlyTrend || [], 'monthly'));
    mCurveCard.appendChild(mcStage);
    finCurvesGrid.appendChild(mCurveCard);

    var dCurveCard = el('div', 'pcs-card');
    dCurveCard.appendChild(el('h3', 'pcs-card-title', 'Évolution journalière (Encaissé vs Facturé)'));
    dCurveCard.appendChild(el('p', 'pcs-card-sub', 'Suivi quotidien des encaissements et du volume facturé sur ' + formatMonthLabel(a.month)));
    if (a.dailySeries && a.dailySeries.length > 0) {
      var dcStage = el('div', 'pcs-chart-stage');
      dcStage.style.marginTop = '12px';
      dcStage.appendChild(buildDailyChartSvg(a.dailySeries));
      dCurveCard.appendChild(dcStage);
    } else {
      var empDc = el('div', 'pcs-empty');
      empDc.appendChild(el('p', 'pcs-empty-desc', 'La courbe journalière s\'affiche dès le premier passage encaissé sur la période.'));
      dCurveCard.appendChild(empDc);
    }
    finCurvesGrid.appendChild(dCurveCard);
    wrap.appendChild(finCurvesGrid);

    // Breakdown by Medical Pole (Donut Chart + Bars) + Payment Method (Visual Stacked Bar)
    var splitGrid = el('div', 'pcs-grid-2');

    // Pole breakdown with Donut Chart
    var catCard = el('div', 'pcs-card');
    catCard.appendChild(el('h3', 'pcs-card-title', 'Recettes par pôle médical'));
    catCard.appendChild(el('p', 'pcs-card-sub', 'Répartition du chiffre d\'affaires entre les pôles PMS, PMS Optique et suppléments'));
    if (a.byCategory && a.byCategory.length > 0) {
      var finDonutStage = el('div', 'pcs-chart-stage');
      finDonutStage.style.marginTop = '14px';
      var finDonutWrap = el('div', 'pcs-donut-wrap');
      var finSegs = a.byCategory.map(function (c, idx) {
        return {
          label: c.category + ' (' + c.count + (c.count > 1 ? ' actes)' : ' acte)'),
          value: c.revenue,
          share: c.revenueSharePct,
          color: CHART_PALETTE[idx % CHART_PALETTE.length],
        };
      });
      finDonutWrap.appendChild(buildDonutChartSvg(finSegs, formatCompactFcfa(k.totalBilled), 'CA Facturé'));
      var finLeg = el('div', 'pcs-donut-legend');
      finSegs.forEach(function (sg) {
        var r = el('div', 'pcs-legend-row');
        var lft = el('div', 'pcs-legend-left');
        var sw = el('span', 'pcs-legend-swatch');
        sw.style.background = sg.color;
        lft.appendChild(sw);
        lft.appendChild(el('span', 'pcs-legend-name', sg.label));
        r.appendChild(lft);
        r.appendChild(el('span', 'pcs-legend-val pcs-num', formatFcfa(sg.value) + ' · ' + sg.share + '%'));
        finLeg.appendChild(r);
      });
      finDonutWrap.appendChild(finLeg);
      finDonutStage.appendChild(finDonutWrap);
      catCard.appendChild(finDonutStage);
    } else {
      var catEmpty = el('div', 'pcs-empty');
      catEmpty.appendChild(el('p', 'pcs-empty-desc', 'Aucune recette enregistrée sur cette période.'));
      catCard.appendChild(catEmpty);
    }
    splitGrid.appendChild(catCard);

    // Payment modes breakdown with Visual Stacked Bar
    var pmCard = el('div', 'pcs-card');
    pmCard.appendChild(el('h3', 'pcs-card-title', 'Encaissements par mode de règlement'));
    pmCard.appendChild(el('p', 'pcs-card-sub', 'Ventilation de caisse (Espèces, Wave, Orange Money, Carte, IPM)'));
    var pmBody = el('div', 'pcs-rank-list');
    pmBody.style.marginTop = '14px';
    if (a.byPaymentMethod && a.byPaymentMethod.length > 0) {
      var pmSegs = a.byPaymentMethod.map(function (p, idx) {
        return { label: p.label, value: p.amount, color: CHART_PALETTE[idx % CHART_PALETTE.length] };
      });
      pmBody.appendChild(buildStackedBarSvg(pmSegs));
      var maxPm = a.byPaymentMethod[0].amount || 1;
      a.byPaymentMethod.forEach(function (p, idx) {
        var it = el('div', 'pcs-rank-item');
        var r = el('div', 'pcs-rank-row');
        var nm = el('span', 'pcs-rank-name');
        var dot = el('span', 'pcs-legend-swatch');
        dot.style.display = 'inline-block';
        dot.style.marginRight = '7px';
        dot.style.background = CHART_PALETTE[idx % CHART_PALETTE.length];
        nm.appendChild(dot);
        nm.appendChild(document.createTextNode(p.label + ' (' + p.count + ')'));
        r.appendChild(nm);
        r.appendChild(el('span', 'pcs-rank-val pcs-num', formatFcfa(p.amount) + ' · ' + p.sharePct + '%'));
        it.appendChild(r);
        var trk = el('div', 'pcs-bar-track');
        var fl = el('div', 'pcs-bar-fill pcs-bar-fill-revenue');
        fl.style.width = Math.max(6, Math.round((p.amount / maxPm) * 100)) + '%';
        trk.appendChild(fl);
        it.appendChild(trk);
        pmBody.appendChild(it);
      });
    } else {
      pmBody.appendChild(el('p', 'pcs-empty-desc', 'Aucun encaissement enregistré sur cette période.'));
    }
    pmCard.appendChild(pmBody);
    splitGrid.appendChild(pmCard);
    wrap.appendChild(splitGrid);

    // Practitioner performance + Expenses management
    var opsGrid = el('div', 'pcs-grid-2');

    // Practitioner table
    var pracCard = el('div', 'pcs-card');
    pracCard.appendChild(el('h3', 'pcs-card-title', 'Activité par praticien'));
    pracCard.appendChild(el('p', 'pcs-card-sub', 'Suivi des passages, actes et chiffre d\'affaires généré par membre médical'));
    if (a.byPractitioner && a.byPractitioner.length > 0) {
      var twP = el('div', 'pcs-table-wrap');
      twP.style.marginTop = '12px';
      var tblP = el('table', 'pcs-table');
      var thP = el('thead');
      var rP = el('tr');
      ['Praticien', 'Passages', 'Actes', 'CA généré'].forEach(function (l, i) {
        rP.appendChild(el('th', i > 0 ? 'is-right' : '', l));
      });
      thP.appendChild(rP);
      tblP.appendChild(thP);
      var tbP = el('tbody');
      a.byPractitioner.forEach(function (pr) {
        var tr = el('tr');
        tr.appendChild(el('td', '', pr.practitioner));
        tr.appendChild(el('td', 'is-right pcs-num', String(pr.visits)));
        tr.appendChild(el('td', 'is-right pcs-num', String(pr.acts)));
        var tdRev = el('td', 'is-right pcs-num', formatFcfa(pr.revenue));
        tdRev.style.fontWeight = '700';
        tr.appendChild(tdRev);
        tbP.appendChild(tr);
      });
      tblP.appendChild(tbP);
      twP.appendChild(tblP);
      pracCard.appendChild(twP);
    } else {
      var empPr = el('div', 'pcs-empty');
      empPr.appendChild(el('p', 'pcs-empty-desc', 'Les statistiques par praticien apparaissent dès le premier passage facturé.'));
      pracCard.appendChild(empPr);
    }
    opsGrid.appendChild(pracCard);

    // Operating Expenses Card (Add & List)
    var expCard = el('div', 'pcs-card');
    var expH = el('div', 'pcs-card-head');
    var expHl = el('div');
    expHl.appendChild(el('h3', 'pcs-card-title', 'Charges & dépenses opérationnelles'));
    expHl.appendChild(el('p', 'pcs-card-sub', 'Consommables, réactifs labo, salaires, loyer, maintenance imagerie'));
    expH.appendChild(expHl);
    expCard.appendChild(expH);

    if (isCurrentUserAdmin()) {
      var expForm = el('form', 'pcs-exp-mini-grid');

      var eLabel = el('input', 'pcs-input');
      eLabel.placeholder = 'Libellé de la dépense *';
      eLabel.required = true;
      var eAmt = el('input', 'pcs-input pcs-num');
      eAmt.type = 'number';
      eAmt.min = '1';
      eAmt.step = '1';
      eAmt.placeholder = 'Montant (FCFA) *';
      eAmt.required = true;

      var eCat = el('select', 'pcs-select');
      expCategories.forEach(function (c) {
        var op = el('option', '', c);
        op.value = c;
        eCat.appendChild(op);
      });

      var eDate = el('input', 'pcs-input');
      eDate.type = 'date';
      eDate.value = todayYmd();

      var ePm = el('select', 'pcs-select');
      Object.keys(payLabels).forEach(function (pk) {
        var op = el('option', '', payLabels[pk]);
        op.value = pk;
        ePm.appendChild(op);
      });

      var eSub = el('button', 'pcs-btn pcs-btn-accent', '+ Enregistrer la charge');
      eSub.type = 'submit';

      expForm.appendChild(eLabel);
      expForm.appendChild(eAmt);
      expForm.appendChild(eCat);
      expForm.appendChild(eDate);
      expForm.appendChild(ePm);
      expForm.appendChild(eSub);

      expForm.addEventListener('submit', function (ev) {
        ev.preventDefault();
        dirtyVaultSync = true;
        apiFetch('/api/clinic/expenses', {
          method: 'POST',
          body: {
            label: eLabel.value.trim(),
            amount: Number(eAmt.value) || 0,
            category: eCat.value,
            date: eDate.value,
            paymentMethod: ePm.value,
          },
        }).then(function (res) {
          if (!res.ok) {
            showToast((res.data && res.data.error) || 'Erreur ajout dépense.', true);
            return;
          }
          if (res.data && res.data.expense) upsertVaultItem('expenses', res.data.expense);
          dirtyVaultSync = false;
          showToast('Charge enregistrée (' + formatFcfa(res.data.expense.amount) + '). Bilan recalculé.', false);
          loadAllData(true);
        });
      });
      expCard.appendChild(expForm);
    }

    if (state.expenses.length > 0) {
      var twE = el('div', 'pcs-table-wrap');
      var tblE = el('table', 'pcs-table');
      var thE = el('thead');
      var rE = el('tr');
      ['Date', 'Charge / Catégorie', 'Montant', ''].forEach(function (l, i) {
        rE.appendChild(el('th', i === 2 ? 'is-right' : '', l));
      });
      thE.appendChild(rE);
      tblE.appendChild(thE);

      var tbE = el('tbody');
      state.expenses.forEach(function (e) {
        var tr = el('tr');
        tr.appendChild(el('td', 'pcs-num', formatDateFr(e.date)));
        var tdL = el('td');
        var lbl = el('div', '', e.label);
        lbl.style.fontWeight = '600';
        tdL.appendChild(lbl);
        tdL.appendChild(el('div', 'pcs-rank-meta', e.category));
        tr.appendChild(tdL);
        var tdM = el('td', 'is-right pcs-num', '-' + formatFcfa(e.amount));
        tdM.style.color = 'var(--pcs-neg)';
        tdM.style.fontWeight = '700';
        tr.appendChild(tdM);
        var tdDel = el('td', 'is-right');
        if (isCurrentUserAdmin()) {
          var del = el('button', 'pcs-btn pcs-btn-ghost');
          del.type = 'button';
          del.style.color = 'var(--pcs-neg)';
          del.setAttribute('aria-label', 'Supprimer la dépense');
          del.appendChild(createSvgIcon(ICONS.trash, 14));
          del.addEventListener('click', function () {
            apiFetch('/api/clinic/expenses/' + encodeURIComponent(e.id), { method: 'DELETE' }).then(function (res) {
              if (res.ok) {
                removeFromVaultById('expenses', e.id);
                showToast('Dépense supprimée.', false);
                loadAllData(true);
              }
            });
          });
          tdDel.appendChild(del);
        }
        tr.appendChild(tdDel);
        tbE.appendChild(tr);
      });
      tblE.appendChild(tbE);
      twE.appendChild(tblE);
      expCard.appendChild(twE);
    } else {
      var empE = el('div', 'pcs-empty');
      empE.style.padding = '16px';
      empE.appendChild(el('p', 'pcs-empty-desc', 'Aucune dépense enregistrée sur cette période.'));
      expCard.appendChild(empE);
    }

    opsGrid.appendChild(expCard);
    wrap.appendChild(opsGrid);

    // Full Invoice Ledger with Search & Status Filter
    var ledgerCard = el('div', 'pcs-card');
    var lh = el('div', 'pcs-toolbar');
    lh.style.marginBottom = '14px';
    var lhl = el('div');
    lhl.appendChild(el('h3', 'pcs-card-title', 'Journal complet des factures & passages (' + state.visits.length + ')'));
    lh.appendChild(lhl);

    var filters = el('div');
    filters.style.display = 'flex';
    filters.style.gap = '8px';
    filters.style.flexWrap = 'wrap';

    var vSearch = el('input', 'pcs-input pcs-filter-inp');
    vSearch.type = 'search';
    vSearch.placeholder = 'Filtrer facture, patient, service...';
    vSearch.value = state.visitSearch;
    vSearch.addEventListener('input', function (e) {
      state.visitSearch = e.target.value;
      render();
    });
    filters.appendChild(vSearch);

    var stSel = el('select', 'pcs-select-sm');
    [
      { v: 'all', l: 'Tous statuts' },
      { v: 'paye', l: 'Payé' },
      { v: 'partiel', l: 'Partiel' },
      { v: 'impaye', l: 'Impayé' },
    ].forEach(function (o) {
      var op = el('option', '', o.l);
      op.value = o.v;
      if (state.visitStatusFilter === o.v) op.selected = true;
      stSel.appendChild(op);
    });
    stSel.addEventListener('change', function (e) {
      state.visitStatusFilter = e.target.value;
      render();
    });
    filters.appendChild(stSel);
    lh.appendChild(filters);
    ledgerCard.appendChild(lh);

    var vq = state.visitSearch.trim().toLowerCase();
    var filteredVisits = state.visits.filter(function (v) {
      if (state.visitStatusFilter !== 'all' && v.paymentStatus !== state.visitStatusFilter) return false;
      if (!vq) return true;
      var srvs = (v.items || []).map(function (i) { return i.serviceName; }).join(' ');
      return (v.invoiceNumber + ' ' + v.patientName + ' ' + v.patientCode + ' ' + v.patientPhone + ' ' + srvs).toLowerCase().indexOf(vq) !== -1;
    });

    if (filteredVisits.length > 0) {
      ledgerCard.appendChild(renderVisitsTable(filteredVisits));
    } else {
      var empL = el('div', 'pcs-empty');
      empL.appendChild(el('p', 'pcs-empty-desc', 'Aucune facture ne correspond aux critères sélectionnés.'));
      ledgerCard.appendChild(empL);
    }
    wrap.appendChild(ledgerCard);

    return wrap;
  }

  /* =========================================================================
   * VIEW 6: GRILLE TARIFAIRE OFFICIELLE
   * ========================================================================= */
  function renderTariffsView() {
    var wrap = el('div', 'pcs-container');
    var dash = state.dashboardData || {};
    var tariffs = dash.tariffs || [];
    var categories = dash.serviceCategories || [];
    var isAdmin = isCurrentUserAdmin();

    var card = el('div', 'pcs-card');
    var tb = el('div', 'pcs-toolbar');
    tb.style.marginBottom = '16px';

    var left = el('div', 'pcs-toolbar-left');
    var sInp = el('input', 'pcs-input');
    sInp.type = 'search';
    sInp.placeholder = 'Rechercher un service (échographie, radio, consultation...)';
    sInp.style.maxWidth = '340px';
    sInp.value = state.tariffSearch;
    sInp.addEventListener('input', function (e) {
      state.tariffSearch = e.target.value;
      render();
    });
    left.appendChild(sInp);

    var cSel = el('select', 'pcs-select-sm');
    var opAll = el('option', '', 'Tous les pôles');
    opAll.value = 'all';
    cSel.appendChild(opAll);
    categories
      .filter(function (c) {
        return c !== 'Suppléments';
      })
      .forEach(function (c) {
        var op = el('option', '', c);
        op.value = c;
        if (state.tariffCategoryFilter === c) op.selected = true;
        cSel.appendChild(op);
      });
    cSel.addEventListener('change', function (e) {
      state.tariffCategoryFilter = e.target.value;
      render();
    });
    left.appendChild(cSel);
    tb.appendChild(left);

    var infoNote = el('span', 'pcs-rank-meta', 'Catalogue officiel PMS & PMS Optique · Suppléments ajoutables lors de la facturation');
    tb.appendChild(infoNote);
    card.appendChild(tb);

    var tq = state.tariffSearch.trim().toLowerCase();
    var rows = tariffs.filter(function (t) {
      if (state.tariffCategoryFilter !== 'all' && t.category !== state.tariffCategoryFilter) return false;
      if (!tq) return true;
      return (t.code + ' ' + t.name + ' ' + t.category).toLowerCase().indexOf(tq) !== -1;
    });

    var tw = el('div', 'pcs-table-wrap');
    var tbl = el('table', 'pcs-table');
    var thead = el('thead');
    var hr = el('tr');
    ['Code', 'Prestation médicale', 'Pôle', 'Tarif officiel (FCFA)', isAdmin ? 'Action' : ''].forEach(function (l, i) {
      hr.appendChild(el('th', i === 3 ? 'is-right' : '', l));
    });
    thead.appendChild(hr);
    tbl.appendChild(thead);

    var tbody = el('tbody');
    rows.forEach(function (t) {
      var tr = el('tr');
      var tdCode = el('td', 'pcs-num', t.code);
      tdCode.style.color = 'var(--pcs-muted)';
      tdCode.style.fontWeight = '600';
      tr.appendChild(tdCode);

      var tdName = el('td', '', t.name);
      tdName.style.fontWeight = '700';
      tr.appendChild(tdName);

      tr.appendChild(el('td', '', t.category));

      if (state.editingTariffId === t.id && isAdmin) {
        var tdEdit = el('td', 'is-right');
        var pInp = el('input', 'pcs-input pcs-num');
        pInp.type = 'number';
        pInp.min = '0';
        pInp.step = '1';
        pInp.value = String(t.price);
        pInp.style.width = '120px';
        pInp.style.textAlign = 'right';
        pInp.style.padding = '5px 8px';
        tdEdit.appendChild(pInp);
        tr.appendChild(tdEdit);

        var tdActE = el('td');
        var ar = el('div');
        ar.style.display = 'flex';
        ar.style.gap = '6px';
        var bOk = el('button', 'pcs-btn pcs-btn-success', 'Valider');
        bOk.type = 'button';
        bOk.style.height = '30px';
        bOk.style.fontSize = '12px';
        bOk.addEventListener('click', function () {
          dirtyVaultSync = true;
          apiFetch('/api/clinic/tariffs/' + encodeURIComponent(t.id), {
            method: 'PATCH',
            body: { name: t.name, code: t.code, category: t.category, price: Number(pInp.value) || 0 },
          }).then(function (res) {
            if (!res.ok) {
              showToast('Erreur mise à jour tarif.', true);
              return;
            }
            if (res.data && res.data.tariff) upsertVaultItem('tariffs', res.data.tariff);
            dirtyVaultSync = false;
            state.editingTariffId = null;
            showToast('Tarif mis à jour : ' + formatFcfa(res.data.tariff.price), false);
            loadAllData(true);
          });
        });
        var bNo = el('button', 'pcs-btn pcs-btn-outline', 'Annuler');
        bNo.type = 'button';
        bNo.style.height = '30px';
        bNo.style.fontSize = '12px';
        bNo.addEventListener('click', function () {
          state.editingTariffId = null;
          render();
        });
        ar.appendChild(bOk);
        ar.appendChild(bNo);
        tdActE.appendChild(ar);
        tr.appendChild(tdActE);
      } else {
        var tdPrice = el('td', 'is-right pcs-num', formatFcfa(t.price));
        tdPrice.style.fontWeight = '800';
        tdPrice.style.color = 'var(--pcs-accent)';
        tr.appendChild(tdPrice);

        var tdAct = el('td');
        if (isAdmin) {
          var bMod = el('button', 'pcs-btn pcs-btn-outline', 'Modifier le tarif');
          bMod.type = 'button';
          bMod.style.height = '30px';
          bMod.style.fontSize = '12px';
          bMod.addEventListener('click', function () {
            state.editingTariffId = t.id;
            render();
          });
          tdAct.appendChild(bMod);
        }
        tr.appendChild(tdAct);
      }

      tbody.appendChild(tr);
    });

    tbl.appendChild(tbody);
    tw.appendChild(tbl);
    card.appendChild(tw);
    wrap.appendChild(card);
    return wrap;
  }

  /* =========================================================================
   * MODAL 1: TICKET DE CAISSE THERMIQUE (Compatible Epson TM-T20II 80mm/58mm)
   * ========================================================================= */
  function renderReceiptModal(visit) {
    var backdrop = el('div', 'pcs-modal-backdrop');
    var modal = el('div', 'pcs-modal');
    var payLabels = (state.dashboardData && state.dashboardData.paymentMethodLabels) || {};
    var statusMeta = PAYMENT_STATUS_META[visit.paymentStatus] || { label: visit.paymentStatus || 'Payé' };
    var paperWidth = state.ticketPaperWidth === '58mm' ? '58mm' : '80mm';
    var payLabel = payLabels[visit.paymentMethod] || visit.paymentMethod || 'Espèces';

    var head = el('div', 'pcs-card-head');
    var hl = el('div');
    hl.appendChild(el('h3', 'pcs-card-title', 'Ticket de caisse patient'));
    hl.appendChild(el('p', 'pcs-card-sub', visit.invoiceNumber + ' · ' + visit.patientName + ' (' + visit.patientCode + ') · Epson TM-T20II'));
    head.appendChild(hl);

    var closeBtn = el('button', 'pcs-btn pcs-btn-ghost');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Fermer');
    closeBtn.appendChild(createSvgIcon(ICONS.close, 18));
    closeBtn.addEventListener('click', function () {
      state.activeReceiptVisit = null;
      render();
    });
    head.appendChild(closeBtn);
    modal.appendChild(head);

    // Paper roll width selector for Epson TM-T20II (80mm standard / 58mm narrow)
    var widthBar = el('div', 'pcs-ticket-width-bar');
    widthBar.appendChild(el('span', 'pcs-rank-meta', 'Largeur papier thermique (Epson TM-T20II) :'));
    var widthSeg = el('div', 'pcs-seg');
    [
      { id: '80mm', label: '80 mm (Standard)' },
      { id: '58mm', label: '58 mm (Étroit)' },
    ].forEach(function (opt) {
      var wb = el('button', 'pcs-seg-btn' + (paperWidth === opt.id ? ' is-active' : ''), opt.label);
      wb.type = 'button';
      wb.style.minHeight = '30px';
      wb.style.fontSize = '11.5px';
      wb.style.padding = '4px 10px';
      wb.addEventListener('click', function () {
        saveTicketWidthPref(opt.id);
        render();
      });
      widthSeg.appendChild(wb);
    });
    widthBar.appendChild(widthSeg);
    modal.appendChild(widthBar);

    // Structured Thermal Ticket Preview (Logo first, then clinic & payment info)
    var box = el('div', 'pcs-receipt-box');
    var paper = el('div', 'pcs-ticket-paper' + (paperWidth === '58mm' ? ' is-58mm' : ''));

    var logoWrap = el('div', 'pcs-ticket-logo-wrap');
    var logoImg = el('img', 'pcs-ticket-logo');
    logoImg.src = getTicketLogoSrc();
    logoImg.alt = 'Plateau Médical SOKHNA';
    logoWrap.appendChild(logoImg);
    paper.appendChild(logoWrap);

    var tkHead = el('div', 'pcs-ticket-head');
    tkHead.appendChild(el('div', 'pcs-ticket-clinic', 'PLATEAU MÉDICAL SOKHNA'));
    var tkSub = el('div', 'pcs-ticket-clinic-sub');
    tkSub.appendChild(document.createTextNode('Almadies 2, Sortie 9 péage, Rufisque'));
    tkSub.appendChild(el('br'));
    tkSub.appendChild(document.createTextNode('Tél : 33 817 73 17 / 77 900 53 62 · 24h/24'));
    tkHead.appendChild(tkSub);
    paper.appendChild(tkHead);

    paper.appendChild(el('hr', 'pcs-ticket-rule'));
    paper.appendChild(el('div', 'pcs-ticket-title-bar', 'TICKET DE CAISSE'));

    var addKv = function (k, v) {
      var row = el('div', 'pcs-ticket-kv');
      row.appendChild(el('span', 'pcs-ticket-kv-lbl', k));
      row.appendChild(el('span', 'pcs-ticket-kv-val', v));
      paper.appendChild(row);
    };
    var visitTime = formatTicketTime(visit.createdAt);
    addKv('Ticket N°', visit.invoiceNumber || '—');
    addKv('Date', formatDateFr(visit.visitDate) + (visitTime ? ' ' + visitTime : ''));
    addKv('Statut', String(statusMeta.label || 'Payé').toUpperCase());

    paper.appendChild(el('hr', 'pcs-ticket-rule'));
    addKv('Patient', (visit.patientName || '') + (visit.patientCode ? ' (' + visit.patientCode + ')' : ''));
    if (visit.patientPhone) addKv('Tél', visit.patientPhone);
    if (visit.practitioner && visit.practitioner !== 'Non précisé') addKv('Praticien', visit.practitioner);
    if (visit.notes) {
      var noteDiv = el('div', 'pcs-ticket-item-sub');
      noteDiv.style.paddingLeft = '0';
      noteDiv.style.marginTop = '4px';
      noteDiv.textContent = 'Obs. : ' + visit.notes;
      paper.appendChild(noteDiv);
    }

    paper.appendChild(el('hr', 'pcs-ticket-rule'));
    var itemsHdr = el('div', 'pcs-ticket-kv');
    itemsHdr.style.fontWeight = '800';
    itemsHdr.style.fontSize = '10px';
    itemsHdr.style.textTransform = 'uppercase';
    itemsHdr.appendChild(el('span', '', 'Prestation'));
    itemsHdr.appendChild(el('span', '', 'Montant'));
    paper.appendChild(itemsHdr);

    (visit.items || []).forEach(function (it) {
      var qty = Math.max(1, Number(it.quantity) || 1);
      var itemEl = el('div', 'pcs-ticket-item');
      var top = el('div', 'pcs-ticket-item-top');
      var nameText = (it.isSupplement ? '[SUPPL.] ' : '') + (qty > 1 ? qty + 'x ' : '') + (it.serviceName || '');
      top.appendChild(el('span', 'pcs-ticket-item-name', nameText));
      top.appendChild(el('span', 'pcs-ticket-item-amt', formatFcfa(it.lineTotal)));
      itemEl.appendChild(top);
      if (qty > 1) {
        itemEl.appendChild(el('div', 'pcs-ticket-item-sub', qty + ' x ' + formatFcfa(it.unitPrice)));
      }
      if (it.details) {
        itemEl.appendChild(el('div', 'pcs-ticket-item-sub', it.details));
      }
      paper.appendChild(itemEl);
    });

    paper.appendChild(el('hr', 'pcs-ticket-rule'));
    var addTot = function (lbl, val, cls) {
      var r = el('div', 'pcs-ticket-tot-row' + (cls ? ' ' + cls : ''));
      r.appendChild(el('span', '', lbl));
      r.appendChild(el('span', '', val));
      paper.appendChild(r);
    };
    if (visit.discount > 0 || visit.insuranceCoverage > 0) {
      addTot('Sous-total', formatFcfa(visit.grossAmount));
    }
    if (visit.discount > 0) addTot('Remise', '-' + formatFcfa(visit.discount));
    if (visit.insuranceCoverage > 0) addTot('Part IPM / Ass.', '-' + formatFcfa(visit.insuranceCoverage));

    paper.appendChild(el('hr', 'pcs-ticket-rule-solid'));
    addTot('TOTAL À PAYER', formatFcfa(visit.totalAmount), 'pcs-ticket-tot-net');
    addTot('Réglé (' + payLabel + ')', formatFcfa(visit.amountPaid));
    if (visit.balanceDue > 0) addTot('RESTE À PAYER', formatFcfa(visit.balanceDue), 'pcs-ticket-tot-due');

    paper.appendChild(el('hr', 'pcs-ticket-rule'));
    var foot = el('div', 'pcs-ticket-foot');
    var fBold = el('div', '', 'Merci pour votre confiance');
    fBold.style.fontWeight = '800';
    foot.appendChild(fBold);
    foot.appendChild(el('div', '', 'Votre santé mérite l\'excellence'));
    var editTime = formatTicketTime();
    foot.appendChild(el('div', '', 'Édité le ' + formatDateFr(todayYmd()) + (editTime ? ' à ' + editTime : '')));
    paper.appendChild(foot);

    box.appendChild(paper);
    modal.appendChild(box);

    // Action Buttons: Print Thermal Ticket, Download HTML, Copy Summary, Settle if partial/unpaid
    var actions = el('div');
    actions.style.display = 'flex';
    actions.style.flexWrap = 'wrap';
    actions.style.gap = '10px';
    actions.style.marginTop = '14px';

    var prBtn = el('button', 'pcs-btn pcs-btn-primary');
    prBtn.type = 'button';
    prBtn.appendChild(createSvgIcon(ICONS.print, 15));
    prBtn.appendChild(document.createTextNode('Imprimer le ticket'));
    prBtn.addEventListener('click', function () {
      printOfficialReceipt(visit);
    });
    actions.appendChild(prBtn);

    var dlBtn = el('button', 'pcs-btn pcs-btn-outline');
    dlBtn.type = 'button';
    dlBtn.appendChild(createSvgIcon(ICONS.download, 15));
    dlBtn.appendChild(document.createTextNode('Télécharger (.html)'));
    dlBtn.addEventListener('click', function () {
      downloadPrintableHtml(buildPrintableReceiptHtml(visit, paperWidth), 'ticket-' + (visit.invoiceNumber || 'pms-sokhna') + '.html');
    });
    actions.appendChild(dlBtn);

    var copyBtn = el('button', 'pcs-btn pcs-btn-outline', 'Copier le ticket');
    copyBtn.type = 'button';
    copyBtn.addEventListener('click', function () {
      copyToClipboard(buildReceiptSummaryText(visit), 'Texte du ticket de caisse copié.');
    });
    actions.appendChild(copyBtn);

    if (visit.balanceDue > 0 && !isCurrentUserReadOnly()) {
      var settleBtn = el('button', 'pcs-btn pcs-btn-success', 'Encaisser le solde (' + formatFcfa(visit.balanceDue) + ')');
      settleBtn.type = 'button';
      settleBtn.addEventListener('click', function () {
        settleVisitBalance(visit);
      });
      actions.appendChild(settleBtn);
    }

    modal.appendChild(actions);

    backdrop.appendChild(modal);
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) {
        state.activeReceiptVisit = null;
        render();
      }
    });
    return backdrop;
  }

  /* =========================================================================
   * MODAL 1B: SAISIE RAPIDE D'UNE DÉPENSE (Accessible depuis n'importe où)
   * ========================================================================= */
  function renderQuickExpenseModal() {
    var dash = state.dashboardData || {};
    var expCategories = dash.expenseCategories || [];
    var payLabels = dash.paymentMethodLabels || {};
    var d = state.expenseDraft;

    var backdrop = el('div', 'pcs-modal-backdrop');
    var modal = el('div', 'pcs-modal');

    var head = el('div', 'pcs-card-head');
    var hl = el('div');
    hl.appendChild(el('h3', 'pcs-card-title', 'Enregistrer une dépense clinique'));
    hl.appendChild(el('p', 'pcs-card-sub', 'Mise à jour immédiate de la caisse du jour, des courbes et du bilan mensuel'));
    head.appendChild(hl);

    var closeBtn = el('button', 'pcs-btn pcs-btn-ghost');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Fermer');
    closeBtn.appendChild(createSvgIcon(ICONS.close, 18));
    closeBtn.addEventListener('click', function () {
      state.quickExpenseOpen = false;
      render();
    });
    head.appendChild(closeBtn);
    modal.appendChild(head);

    var form = el('form');
    var fg = el('div', 'pcs-form-grid');

    var f1 = el('div', 'pcs-field pcs-field-full');
    f1.appendChild(el('label', 'pcs-label', 'Libellé de la dépense *'));
    var iLbl = el('input', 'pcs-input');
    iLbl.type = 'text';
    iLbl.required = true;
    iLbl.placeholder = 'Ex : Achat réactifs labo, Facture Senelec, Gel échographie...';
    iLbl.value = d.label || '';
    iLbl.addEventListener('input', function (e) {
      d.label = e.target.value;
    });
    f1.appendChild(iLbl);
    fg.appendChild(f1);

    var f2 = el('div', 'pcs-field');
    f2.appendChild(el('label', 'pcs-label', 'Montant (FCFA) *'));
    var iAmt = el('input', 'pcs-input pcs-num');
    iAmt.type = 'number';
    iAmt.min = '1';
    iAmt.step = '1';
    iAmt.required = true;
    iAmt.placeholder = 'Ex : 15000';
    iAmt.value = d.amount || '';
    iAmt.addEventListener('input', function (e) {
      d.amount = e.target.value;
    });
    f2.appendChild(iAmt);
    fg.appendChild(f2);

    var f3 = el('div', 'pcs-field');
    f3.appendChild(el('label', 'pcs-label', 'Date'));
    var iDate = el('input', 'pcs-input');
    iDate.type = 'date';
    iDate.value = d.date || todayYmd();
    iDate.addEventListener('change', function (e) {
      d.date = e.target.value;
    });
    f3.appendChild(iDate);
    fg.appendChild(f3);

    var f4 = el('div', 'pcs-field');
    f4.appendChild(el('label', 'pcs-label', 'Catégorie'));
    var iCat = el('select', 'pcs-select');
    expCategories.forEach(function (c) {
      var op = el('option', '', c);
      op.value = c;
      if (d.category === c) op.selected = true;
      iCat.appendChild(op);
    });
    iCat.addEventListener('change', function (e) {
      d.category = e.target.value;
    });
    f4.appendChild(iCat);
    fg.appendChild(f4);

    var f5 = el('div', 'pcs-field');
    f5.appendChild(el('label', 'pcs-label', 'Mode de paiement'));
    var iPm = el('select', 'pcs-select');
    Object.keys(payLabels).forEach(function (pk) {
      var op = el('option', '', payLabels[pk]);
      op.value = pk;
      if (d.paymentMethod === pk) op.selected = true;
      iPm.appendChild(op);
    });
    iPm.addEventListener('change', function (e) {
      d.paymentMethod = e.target.value;
    });
    f5.appendChild(iPm);
    fg.appendChild(f5);

    var f6 = el('div', 'pcs-field pcs-field-full');
    f6.appendChild(el('label', 'pcs-label', 'Note / fournisseur (optionnel)'));
    var iNote = el('input', 'pcs-input');
    iNote.type = 'text';
    iNote.placeholder = 'Ex : Bon de caisse, prestataire...';
    iNote.value = d.notes || '';
    iNote.addEventListener('input', function (e) {
      d.notes = e.target.value;
    });
    f6.appendChild(iNote);
    fg.appendChild(f6);

    form.appendChild(fg);

    var acts = el('div');
    acts.style.display = 'flex';
    acts.style.justifyContent = 'flex-end';
    acts.style.gap = '10px';
    acts.style.marginTop = '16px';

    var cancelBtn = el('button', 'pcs-btn pcs-btn-outline', 'Annuler');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', function () {
      state.quickExpenseOpen = false;
      render();
    });
    acts.appendChild(cancelBtn);

    var saveBtn = el('button', 'pcs-btn pcs-btn-accent', 'Enregistrer la dépense');
    saveBtn.type = 'submit';
    acts.appendChild(saveBtn);
    form.appendChild(acts);

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      submitQuickExpense(d, function () {
        state.quickExpenseOpen = false;
      });
    });

    modal.appendChild(form);
    backdrop.appendChild(modal);
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) {
        state.quickExpenseOpen = false;
        render();
      }
    });
    return backdrop;
  }

  /* =========================================================================
   * MODAL 2: FICHE PATIENT COMPLÈTE & HISTORIQUE DES PASSAGES
   * ========================================================================= */
  function renderPatientProfileModal(profile) {
    var p = profile.patient;
    var s = profile.summary;
    var backdrop = el('div', 'pcs-modal-backdrop');
    var modal = el('div', 'pcs-modal pcs-modal-wide');

    var head = el('div', 'pcs-card-head');
    var hl = el('div');
    hl.appendChild(el('h3', 'pcs-card-title', p.name + ' · ' + p.code));
    hl.appendChild(el('p', 'pcs-card-sub', p.phone + (p.address ? ' · ' + p.address : '') + ' · ' + (p.insuranceName || p.insuranceType || 'Particulier')));
    head.appendChild(hl);

    var rightActs = el('div');
    rightActs.style.display = 'flex';
    rightActs.style.gap = '8px';
    if (!isCurrentUserReadOnly()) {
      var newVisitBtn = el('button', 'pcs-btn pcs-btn-primary', '+ Nouveau passage');
      newVisitBtn.type = 'button';
      newVisitBtn.addEventListener('click', function () {
        state.selectedPatientProfile = null;
        resetBillingDraft({ patientId: p.id });
        state.activeTab = 'billing';
        render();
      });
      rightActs.appendChild(newVisitBtn);
    }
    var closeBtn = el('button', 'pcs-btn pcs-btn-ghost');
    closeBtn.type = 'button';
    closeBtn.appendChild(createSvgIcon(ICONS.close, 18));
    closeBtn.addEventListener('click', function () {
      state.selectedPatientProfile = null;
      render();
    });
    rightActs.appendChild(closeBtn);
    head.appendChild(rightActs);
    modal.appendChild(head);

    var sumRow = el('div', 'pcs-kpi-grid');
    sumRow.style.marginBottom = '16px';
    [
      ['Passages', String(s.visitCount)],
      ['Total facturé', formatFcfa(s.totalBilled)],
      ['Total réglé', formatFcfa(s.totalPaid)],
      ['Reste dû', formatFcfa(s.balanceDue)],
    ].forEach(function (item) {
      var box = el('div');
      box.style.padding = '14px';
      box.style.background = 'var(--pcs-surface-inner)';
      box.style.border = '1px solid var(--pcs-border-inner)';
      box.style.boxShadow = 'inset 0 1px 0 var(--pcs-specular)';
      box.style.borderRadius = '16px';
      box.appendChild(el('p', 'pcs-kpi-label', item[0]));
      var val = el('p', 'pcs-kpi-val-sm pcs-num', item[1]);
      val.style.margin = '4px 0 0';
      box.appendChild(val);
      sumRow.appendChild(box);
    });
    modal.appendChild(sumRow);

    modal.appendChild(el('h4', 'pcs-card-title', 'Historique des prestations & reçus'));
    if (profile.visits && profile.visits.length > 0) {
      var wrapT = el('div');
      wrapT.style.marginTop = '10px';
      wrapT.appendChild(renderVisitsTable(profile.visits));
      modal.appendChild(wrapT);
    } else {
      var emp = el('div', 'pcs-empty');
      emp.appendChild(el('p', 'pcs-empty-desc', 'Aucun passage enregistré pour ce patient.'));
      modal.appendChild(emp);
    }

    backdrop.appendChild(modal);
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) {
        state.selectedPatientProfile = null;
        render();
      }
    });
    return backdrop;
  }

  /* =========================================================================
   * SHELL RENDERER
   * ========================================================================= */
  var TAB_META = {
    dashboard: { title: 'Tableau de bord clinique', sub: 'Courbes financières, caisse du jour, impayés et classement en temps réel' },
    billing: { title: 'Accueil & Encaissement patient', sub: 'Identification patient, tarification exacte PMS / PMS Optique et ticket de caisse' },
    patients: { title: 'Dossiers patients', sub: 'Registre complet des patients enregistrés avec numéros de dossier uniques' },
    operations: { title: 'Rendez-vous & PMS Optique', sub: 'File active en ligne et conversion directe vers la facturation' },
    expenses: { title: 'Dépenses & Charges', sub: 'Enregistrement rapide des dépenses cliniques, répartition et journal comptable' },
    finance: { title: 'Bilan financier mensuel', sub: 'Courbes d\'évolution, recettes, charges, résultat net et export Excel CSV' },
    tariffs: { title: 'Grille tarifaire officielle', sub: 'Catalogue officiel des 19 prestations PMS & PMS Optique (tarifs en FCFA)' },
  };

  function handleExitSuite() {
    if (isExitingSuite) return;
    isExitingSuite = true;
    saveDraftState();

    var finishExit = function () {
      if (isAdminRoute()) {
        adminOverlayForcedOpen = false;
        unmountSuite();
        ensureAdminLauncher();
        isExitingSuite = false;
        return;
      }
      unmountSuite();
      if (typeof window.__pmsCloseSpace === 'function') {
        window.__pmsCloseSpace('gestion');
      } else {
        window.location.hash = '';
      }
      isExitingSuite = false;
    };

    Promise.race([
      flushClinicData({ reason: 'exit' }),
      new Promise(function (resolve) {
        window.setTimeout(resolve, 1500);
      }),
    ]).then(finishExit, finishExit);
  }

  function render() {
    var root = document.getElementById(ROOT_ID);
    if (!root) return;
    if (isRendering) {
      pendingRender = true;
      return;
    }
    isRendering = true;
    try {
      renderInternal(root);
      saveDraftState();
    } finally {
      isRendering = false;
      if (pendingRender) {
        pendingRender = false;
        window.setTimeout(render, 0);
      }
    }
  }

  function getInitials(name) {
    var parts = String(name || 'PMS')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length === 0) return 'PM';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  }

  function buildRailTooltip(text) {
    return el('span', 'pcs-rail-tip', text);
  }

  function applyDarkModeInPlace(nextDark) {
    state.darkMode = Boolean(nextDark);
    try {
      window.localStorage.setItem(DARK_MODE_STORAGE_KEY, state.darkMode ? '1' : '0');
    } catch (_e) {}
    var root = document.getElementById(ROOT_ID);
    if (!root) return;
    root.classList.toggle('is-dark', state.darkMode);
    var logoImg = root.querySelector('.pcs-brand img');
    if (logoImg) {
      logoImg.src = state.darkMode ? '/assets/pms/logo-light.webp' : '/assets/pms/logo.webp';
    }
    var sw = root.querySelector('.pcs-switch');
    if (sw) sw.classList.toggle('is-on', state.darkMode);
    var modeBtn = root.querySelector('.pcs-mode-row');
    if (modeBtn) {
      modeBtn.setAttribute('aria-pressed', state.darkMode ? 'true' : 'false');
      var tip = modeBtn.querySelector('.pcs-rail-tip');
      if (tip) tip.textContent = state.darkMode ? 'Mode jour' : 'Mode nuit';
      var iconWrap = modeBtn.querySelector('.pcs-mode-icon');
      if (iconWrap) {
        iconWrap.textContent = '';
        iconWrap.appendChild(createSvgIcon(state.darkMode ? ICONS.moon : ICONS.sun, 16));
      }
    }
  }

  function applySidebarCollapsedInPlace(nextCollapsed) {
    state.sidebarCollapsed = Boolean(nextCollapsed);
    if (state.sidebarCollapsed) {
      state.sidebarPanel = 'main';
    }
    var root = document.getElementById(ROOT_ID);
    if (!root) return;
    var sidebar = root.querySelector('.pcs-sidebar');
    if (sidebar) {
      sidebar.classList.toggle('is-collapsed', state.sidebarCollapsed);
      if (state.sidebarCollapsed) sidebar.classList.remove('is-activity');
    }
    var tog = root.querySelector('.pcs-collapse-toggle');
    if (tog) {
      tog.setAttribute('aria-expanded', state.sidebarCollapsed ? 'false' : 'true');
      tog.setAttribute('aria-label', state.sidebarCollapsed ? 'Déplier le menu' : 'Réduire le menu');
      var tip = tog.querySelector('.pcs-rail-tip');
      tog.textContent = '';
      tog.appendChild(createSvgIcon(state.sidebarCollapsed ? ICONS.chevronRight : ICONS.chevronLeft, 14));
      if (tip) {
        tip.textContent = state.sidebarCollapsed ? 'Déplier' : 'Réduire';
        tog.appendChild(tip);
      } else {
        tog.appendChild(buildRailTooltip(state.sidebarCollapsed ? 'Déplier' : 'Réduire'));
      }
    }
  }

  function applySidebarPanelInPlace(panel) {
    state.sidebarPanel = panel === 'activity' ? 'activity' : 'main';
    var root = document.getElementById(ROOT_ID);
    if (!root) return;
    var sidebar = root.querySelector('.pcs-sidebar');
    if (state.sidebarPanel === 'activity' && state.sidebarCollapsed) {
      applySidebarCollapsedInPlace(false);
    }
    if (sidebar) {
      sidebar.classList.toggle('is-activity', state.sidebarPanel === 'activity');
    }
  }

  function applyFinanceGroupInPlace(nextOpen) {
    state.sidebarFinanceOpen = Boolean(nextOpen);
    var root = document.getElementById(ROOT_ID);
    if (!root) return;
    var wrap = root.querySelector('.pcs-group-wrap');
    if (wrap) wrap.classList.toggle('is-open', state.sidebarFinanceOpen);
    var tog = root.querySelector('.pcs-group-toggle');
    if (tog) tog.setAttribute('aria-expanded', state.sidebarFinanceOpen ? 'true' : 'false');
  }

  function filterSidebarNavInPlace(queryText) {
    state.sidebarSearch = String(queryText || '');
    var root = document.getElementById(ROOT_ID);
    if (!root) return;
    var q = state.sidebarSearch.trim().toLowerCase();
    var btns = root.querySelectorAll('.pcs-side-panel-main .pcs-nav-btn[data-nav-label]');
    Array.prototype.forEach.call(btns, function (btn) {
      var lbl = (btn.getAttribute('data-nav-label') || '').toLowerCase();
      var match = !q || lbl.indexOf(q) !== -1;
      btn.style.display = match ? '' : 'none';
    });
    if (q && !state.sidebarFinanceOpen) {
      applyFinanceGroupInPlace(true);
    }
  }

  function renderInternal(root) {
    var activeFocusKey = '';
    var selStart = null;
    var selEnd = null;
    var activeEl = document.activeElement;
    if (activeEl && root.contains(activeEl) && activeEl.getAttribute('data-pcs-focus-key')) {
      activeFocusKey = activeEl.getAttribute('data-pcs-focus-key');
      try {
        selStart = activeEl.selectionStart;
        selEnd = activeEl.selectionEnd;
      } catch (_e) {}
    }
    root.classList.toggle('is-dark', Boolean(state.darkMode));
    root.textContent = '';

    var dash = state.dashboardData || {};
    var kpis = (dash.analytics && dash.analytics.kpis) || {};
    var rdvs = dash.appointments || [];
    var quotes = dash.quotes || [];
    var unpaidList = (dash.analytics && dash.analytics.unpaidVisits) || [];
    var pendingRdvsCount = rdvs.filter(function (r) {
      return r.status === 'nouveau' || r.status === 'attente';
    }).length;
    var pendingQuotesCount = quotes.filter(function (q) {
      return q.status !== 'termine' && q.status !== 'converti';
    }).length;
    var pendingOpsCount = pendingRdvsCount + pendingQuotesCount;
    var activityCount = pendingOpsCount + unpaidList.length;
    var user = dash.currentUser || {};

    if (state.mobileMenuOpen) {
      var mobBg = el('button', 'pcs-mobile-backdrop is-open');
      mobBg.type = 'button';
      mobBg.setAttribute('aria-label', 'Fermer le menu');
      mobBg.addEventListener('click', function () {
        state.mobileMenuOpen = false;
        render();
      });
      root.appendChild(mobBg);
    }

    // FROSTED GLASS COLLAPSIBLE CAPSULE SIDEBAR
    var sidebarClasses = ['pcs-sidebar'];
    if (state.mobileMenuOpen) sidebarClasses.push('is-open');
    if (state.sidebarCollapsed) sidebarClasses.push('is-collapsed');
    if (state.sidebarPanel === 'activity' && !state.sidebarCollapsed) sidebarClasses.push('is-activity');
    var sidebar = el('aside', sidebarClasses.join(' '));

    // Edge circular chevron toggle (> / <)
    var collapseBtn = el('button', 'pcs-collapse-toggle');
    collapseBtn.type = 'button';
    collapseBtn.setAttribute('aria-label', state.sidebarCollapsed ? 'Déplier le menu' : 'Réduire le menu');
    collapseBtn.setAttribute('aria-expanded', state.sidebarCollapsed ? 'false' : 'true');
    collapseBtn.appendChild(createSvgIcon(state.sidebarCollapsed ? ICONS.chevronRight : ICONS.chevronLeft, 14));
    collapseBtn.appendChild(buildRailTooltip(state.sidebarCollapsed ? 'Déplier' : 'Réduire'));
    collapseBtn.addEventListener('click', function () {
      applySidebarCollapsedInPlace(!state.sidebarCollapsed);
    });
    sidebar.appendChild(collapseBtn);

    // Brand Header (Adaptive Light/Dark Logo)
    var brand = el('div', 'pcs-brand');
    var logo = el('img');
    logo.src = state.darkMode ? '/assets/pms/logo-light.webp' : '/assets/pms/logo.webp';
    logo.alt = 'Plateau Médical SOKHNA';
    brand.appendChild(logo);
    var bt = el('div', 'pcs-brand-text');
    bt.appendChild(el('p', 'pcs-brand-title', 'Plateau Médical SOKHNA'));
    bt.appendChild(el('p', 'pcs-brand-sub', 'Espace Clinique & Finance'));
    brand.appendChild(bt);
    var mobCloseBtn = el('button', 'pcs-mobile-close');
    mobCloseBtn.type = 'button';
    mobCloseBtn.setAttribute('aria-label', 'Fermer le menu');
    mobCloseBtn.appendChild(createSvgIcon(ICONS.close, 16));
    mobCloseBtn.addEventListener('click', function () {
      state.mobileMenuOpen = false;
      render();
    });
    brand.appendChild(mobCloseBtn);
    sidebar.appendChild(brand);

    // 2-Panel Sliding Track Viewport
    var sideViewport = el('div', 'pcs-side-viewport');
    var sideTrack = el('div', 'pcs-side-track');

    // -------- PANEL 1: Navigation principale --------
    var mainPanel = el('div', 'pcs-side-panel pcs-side-panel-main');

    // Quick Search Pill (expands rail on click, Ctrl/Cmd+K shortcut)
    var searchWrap = el('div', 'pcs-side-search-wrap');
    var searchPill = el('div', 'pcs-side-search-pill');
    searchPill.appendChild(createSvgIcon(ICONS.search, 15));
    var sideSearchInp = el('input', 'pcs-side-search-inp');
    sideSearchInp.type = 'search';
    sideSearchInp.placeholder = 'Rechercher...';
    sideSearchInp.value = state.sidebarSearch || '';
    sideSearchInp.setAttribute('aria-label', 'Rechercher un module clinique');
    sideSearchInp.setAttribute('data-pcs-focus-key', 'sidebar-search');
    sideSearchInp.addEventListener('input', function (e) {
      filterSidebarNavInPlace(e.target.value);
    });
    searchPill.appendChild(sideSearchInp);
    searchPill.appendChild(el('span', 'pcs-kbd-hint', '⌘K'));
    searchPill.appendChild(buildRailTooltip('Rechercher'));
    searchPill.addEventListener('click', function () {
      if (state.sidebarCollapsed) {
        applySidebarCollapsedInPlace(false);
        window.setTimeout(function () {
          sideSearchInp.focus();
        }, 160);
      } else {
        sideSearchInp.focus();
      }
    });
    searchWrap.appendChild(searchPill);
    mainPanel.appendChild(searchWrap);

    var nav = el('nav', 'pcs-nav');
    nav.setAttribute('aria-label', 'Navigation Espace Clinique');

    var buildNavButton = function (opts) {
      var isActive = opts.isActive !== undefined ? opts.isActive : state.activeTab === opts.id;
      var btn = el('button', 'pcs-nav-btn' + (isActive ? ' is-active' : '') + (opts.countText ? ' has-badge' : ''));
      btn.type = 'button';
      btn.setAttribute('data-nav-label', opts.label);

      var l = el('span', 'pcs-nav-left');
      var iconBox = el('span', 'pcs-nav-icon');
      iconBox.appendChild(createSvgIcon(ICONS[opts.iconKey], 15));
      if (opts.countText) {
        iconBox.appendChild(el('span', 'pcs-nav-alert-dot'));
      }
      l.appendChild(iconBox);
      l.appendChild(el('span', 'pcs-nav-label', opts.label));
      btn.appendChild(l);

      if (opts.countText || opts.hasSlideArrow) {
        var r = el('span', 'pcs-nav-right');
        if (opts.countText) r.appendChild(el('span', 'pcs-nav-count', opts.countText));
        if (opts.hasSlideArrow) r.appendChild(createSvgIcon(ICONS.chevronRight, 13));
        btn.appendChild(r);
      }

      btn.appendChild(buildRailTooltip(opts.countText ? opts.label + ' (' + opts.countText + ')' : opts.label));

      btn.addEventListener('click', opts.onClick);
      return btn;
    };

    var addMainNavItem = function (target, id, label, iconKey, countText) {
      target.appendChild(
        buildNavButton({
          id: id,
          label: label,
          iconKey: iconKey,
          countText: countText,
          onClick: function () {
            state.activeTab = id;
            state.mobileMenuOpen = false;
            state.sidebarPanel = 'main';
            render();
          },
        }),
      );
    };

    nav.appendChild(el('div', 'pcs-nav-section', 'Principal'));
    addMainNavItem(nav, 'dashboard', 'Tableau de bord', 'dashboard');

    // Slide-in drawer trigger: File active & Alertes
    nav.appendChild(
      buildNavButton({
        id: '__activity__',
        label: 'File active & Alertes',
        iconKey: 'bell',
        countText: activityCount > 0 ? String(activityCount) : '',
        hasSlideArrow: true,
        isActive: false,
        onClick: function () {
          applySidebarPanelInPlace('activity');
        },
      }),
    );

    addMainNavItem(nav, 'billing', 'Accueil & Facturation', 'billing');
    addMainNavItem(nav, 'patients', 'Dossiers Patients', 'patients', state.patients.length > 0 ? String(state.patients.length) : '');
    addMainNavItem(nav, 'operations', 'RDV & PMS Optique', 'operations', pendingOpsCount > 0 ? String(pendingOpsCount) : '');

    // Collapsible Accordion Group: Finance & Tarifs
    var finWrap = el('div', 'pcs-group-wrap' + (state.sidebarFinanceOpen ? ' is-open' : ''));
    var finTog = el('button', 'pcs-group-toggle');
    finTog.type = 'button';
    finTog.setAttribute('aria-expanded', state.sidebarFinanceOpen ? 'true' : 'false');
    finTog.appendChild(el('span', '', 'Finance & Tarifs'));
    var finChev = el('span', 'pcs-group-chev');
    finChev.appendChild(createSvgIcon(ICONS.chevronUp, 13));
    finTog.appendChild(finChev);
    finTog.addEventListener('click', function () {
      applyFinanceGroupInPlace(!state.sidebarFinanceOpen);
    });
    finWrap.appendChild(finTog);

    var finCollapse = el('div', 'pcs-group-collapse');
    var finInner = el('div', 'pcs-group-inner');
    addMainNavItem(finInner, 'expenses', 'Dépenses & Charges', 'expenses', state.expenses.length > 0 ? String(state.expenses.length) : '');
    addMainNavItem(finInner, 'finance', 'Bilan Financier', 'finance');
    addMainNavItem(finInner, 'tariffs', 'Grille Tarifaire', 'tariffs');
    finCollapse.appendChild(finInner);
    finWrap.appendChild(finCollapse);
    nav.appendChild(finWrap);

    mainPanel.appendChild(nav);
    if (state.sidebarSearch && state.sidebarSearch.trim()) {
      window.setTimeout(function () {
        filterSidebarNavInPlace(state.sidebarSearch);
      }, 0);
    }
    sideTrack.appendChild(mainPanel);

    // -------- PANEL 2: Slide-in File active & Alertes --------
    var actPanel = el('div', 'pcs-side-panel pcs-side-panel-activity');
    var subHead = el('div', 'pcs-subpanel-head');
    var backBtn = el('button', 'pcs-subpanel-back');
    backBtn.type = 'button';
    backBtn.setAttribute('aria-label', 'Retour au menu principal');
    backBtn.appendChild(createSvgIcon(ICONS.chevronLeft, 15));
    backBtn.addEventListener('click', function () {
      applySidebarPanelInPlace('main');
    });
    subHead.appendChild(backBtn);
    var shTxt = el('div');
    var shT = el('div', '', 'File active');
    shT.style.fontWeight = '800';
    shT.style.fontSize = '13.5px';
    shT.style.color = 'var(--pcs-ink)';
    shTxt.appendChild(shT);
    shTxt.appendChild(el('div', 'pcs-rank-meta pcs-num', activityCount + (activityCount > 1 ? ' éléments en attente' : ' élément en attente')));
    subHead.appendChild(shTxt);
    actPanel.appendChild(subHead);

    var subList = el('div', 'pcs-subpanel-list');
    var activityItems = [];

    rdvs
      .filter(function (r) {
        return r.status === 'nouveau' || r.status === 'attente';
      })
      .slice(0, 3)
      .forEach(function (r) {
        activityItems.push({
          title: r.name,
          sub: 'RDV · ' + (r.specialty || 'Consultation'),
          color: '#38bdf8',
          onClick: function () {
            state.activeTab = 'operations';
            state.opsSubTab = 'rdvs';
            state.sidebarPanel = 'main';
            state.mobileMenuOpen = false;
            render();
          },
        });
      });

    quotes
      .filter(function (q) {
        return q.status !== 'termine' && q.status !== 'converti';
      })
      .slice(0, 2)
      .forEach(function (q) {
        activityItems.push({
          title: q.name,
          sub: 'Devis Optique · ' + (q.fileName || 'Ordonnance'),
          color: '#a3e635',
          onClick: function () {
            state.activeTab = 'operations';
            state.opsSubTab = 'quotes';
            state.sidebarPanel = 'main';
            state.mobileMenuOpen = false;
            render();
          },
        });
      });

    unpaidList.slice(0, 3).forEach(function (uv) {
      activityItems.push({
        title: uv.patientName,
        sub: 'Impayé · ' + formatFcfa(uv.balanceDue),
        color: '#fbbf24',
        onClick: function () {
          state.activeReceiptVisit = uv;
          state.sidebarPanel = 'main';
          state.mobileMenuOpen = false;
          render();
        },
      });
    });

    if (activityItems.length > 0) {
      activityItems.forEach(function (it) {
        var cardBtn = el('button', 'pcs-sub-item');
        cardBtn.type = 'button';
        var av = el('span', 'pcs-sub-avatar', getInitials(it.title));
        av.style.background = it.color;
        cardBtn.appendChild(av);
        var txt = el('div');
        txt.style.minWidth = '0';
        txt.style.flex = '1';
        var t1 = el('div', '', it.title);
        t1.style.fontWeight = '700';
        t1.style.fontSize = '12.5px';
        t1.style.whiteSpace = 'nowrap';
        t1.style.overflow = 'hidden';
        t1.style.textOverflow = 'ellipsis';
        var t2 = el('div', 'pcs-rank-meta', it.sub);
        t2.style.whiteSpace = 'nowrap';
        t2.style.overflow = 'hidden';
        t2.style.textOverflow = 'ellipsis';
        txt.appendChild(t1);
        txt.appendChild(t2);
        cardBtn.appendChild(txt);
        cardBtn.addEventListener('click', it.onClick);
        subList.appendChild(cardBtn);
      });
    } else {
      var empAct = el('div', 'pcs-empty');
      empAct.style.padding = '18px 8px';
      empAct.appendChild(el('p', 'pcs-empty-title', 'Tout est à jour'));
      empAct.appendChild(el('p', 'pcs-empty-desc', 'Aucun rendez-vous, devis optique ou impayé en attente.'));
      subList.appendChild(empAct);
    }
    actPanel.appendChild(subList);

    if (!isCurrentUserReadOnly()) {
      var subCta = el('button', 'pcs-sub-cta');
      subCta.type = 'button';
      subCta.appendChild(createSvgIcon(ICONS.plus, 14));
      subCta.appendChild(document.createTextNode('Nouveau passage patient'));
      subCta.addEventListener('click', function () {
        state.activeTab = 'billing';
        state.sidebarPanel = 'main';
        state.mobileMenuOpen = false;
        render();
      });
      actPanel.appendChild(subCta);
    }

    var syncNote = el('p', 'pcs-rank-meta', 'Synchronisé avec la clinique en direct');
    syncNote.style.textAlign = 'center';
    syncNote.style.margin = '10px 0 4px';
    actPanel.appendChild(syncNote);

    sideTrack.appendChild(actPanel);
    sideViewport.appendChild(sideTrack);
    sidebar.appendChild(sideViewport);

    // Sidebar Footer: Night Mode iOS Toggle + User Avatar Card + Quick Actions
    var foot = el('div', 'pcs-sidebar-foot');

    var modeBtn = el('button', 'pcs-mode-row');
    modeBtn.type = 'button';
    modeBtn.setAttribute('aria-pressed', state.darkMode ? 'true' : 'false');
    var modeLeft = el('span', 'pcs-mode-left');
    var modeIcon = el('span', 'pcs-mode-icon');
    modeIcon.style.display = 'inline-flex';
    modeIcon.appendChild(createSvgIcon(state.darkMode ? ICONS.moon : ICONS.sun, 16));
    modeLeft.appendChild(modeIcon);
    modeLeft.appendChild(el('span', 'pcs-mode-label', 'Mode nuit'));
    modeBtn.appendChild(modeLeft);

    var sw = el('span', 'pcs-switch' + (state.darkMode ? ' is-on' : ''));
    sw.appendChild(el('span', 'pcs-switch-thumb'));
    modeBtn.appendChild(sw);
    modeBtn.appendChild(buildRailTooltip(state.darkMode ? 'Mode jour' : 'Mode nuit'));
    modeBtn.addEventListener('click', function () {
      applyDarkModeInPlace(!state.darkMode);
    });
    foot.appendChild(modeBtn);

    if (user.name || user.email) {
      var roleLabels = {
        super_admin: 'Direction Générale',
        admin: 'Administrateur',
        gestionnaire: 'Gestionnaire clinique',
        lecteur: 'Lecture seule',
      };
      var displayRole = user.title || roleLabels[user.role] || 'Équipe clinique';
      var um = el('div', 'pcs-user-meta');
      var avWrap = el('div', 'pcs-user-avatar');
      avWrap.appendChild(document.createTextNode(getInitials(user.name || user.email)));
      avWrap.appendChild(el('span', 'pcs-user-online'));
      um.appendChild(avWrap);
      var ut = el('div', 'pcs-user-text');
      ut.appendChild(el('p', 'pcs-user-name', user.name || user.email));
      ut.appendChild(el('p', 'pcs-user-role', displayRole));
      um.appendChild(ut);
      foot.appendChild(um);
    }

    var actsRow = el('div', 'pcs-side-actions-row');
    if (isCurrentUserAdmin() && typeof window.__pmsOpenTeamManager === 'function') {
      var teamBtn = el('button', 'pcs-side-action');
      teamBtn.type = 'button';
      teamBtn.appendChild(createSvgIcon(ICONS.users, 15));
      teamBtn.appendChild(el('span', 'pcs-side-action-label', 'Accès équipe'));
      teamBtn.appendChild(buildRailTooltip('Accès équipe'));
      teamBtn.addEventListener('click', function () {
        state.mobileMenuOpen = false;
        render();
        window.__pmsOpenTeamManager();
      });
      actsRow.appendChild(teamBtn);
    }

    var exitLabel = isAdminRoute() ? 'Retour à Admin OS' : 'Quitter & Déconnecter';
    var exitBtn = el('button', 'pcs-side-action pcs-side-logout');
    exitBtn.type = 'button';
    exitBtn.appendChild(createSvgIcon(ICONS.logout, 15));
    exitBtn.appendChild(el('span', 'pcs-side-action-label', exitLabel));
    exitBtn.appendChild(buildRailTooltip(exitLabel));
    exitBtn.addEventListener('click', handleExitSuite);
    actsRow.appendChild(exitBtn);

    foot.appendChild(actsRow);
    sidebar.appendChild(foot);
    root.appendChild(sidebar);

    // MAIN SHELL
    var main = el('div', 'pcs-main');

    // Topbar
    var topbar = el('header', 'pcs-topbar');
    var tbl = el('div', 'pcs-topbar-left');

    var menuBtn = el('button', 'pcs-menu-toggle');
    menuBtn.type = 'button';
    menuBtn.setAttribute('aria-label', 'Menu');
    menuBtn.appendChild(createSvgIcon(state.mobileMenuOpen ? ICONS.close : ICONS.menu, 18));
    menuBtn.addEventListener('click', function () {
      state.mobileMenuOpen = !state.mobileMenuOpen;
      render();
    });
    tbl.appendChild(menuBtn);

    var meta = TAB_META[state.activeTab] || TAB_META.dashboard;
    var titleBox = el('div');
    titleBox.style.minWidth = '0';
    titleBox.appendChild(el('h1', 'pcs-page-title', meta.title));
    titleBox.appendChild(el('p', 'pcs-page-sub', meta.sub));
    tbl.appendChild(titleBox);
    topbar.appendChild(tbl);

    var tbr = el('div', 'pcs-topbar-right');

    // Period selector
    var mSel = el('select', 'pcs-select-sm');
    mSel.setAttribute('aria-label', 'Période du bilan');
    var availMonths = (dash.analytics && dash.analytics.availableMonths) || [currentMonthYm()];
    availMonths.forEach(function (ym) {
      var op = el('option', '', formatMonthLabel(ym));
      op.value = ym;
      if (state.selectedMonth === ym) op.selected = true;
      mSel.appendChild(op);
    });
    var opAllPeriod = el('option', '', 'Toutes périodes');
    opAllPeriod.value = 'all';
    if (state.selectedMonth === 'all') opAllPeriod.selected = true;
    mSel.appendChild(opAllPeriod);
    mSel.addEventListener('change', function (e) {
      state.selectedMonth = e.target.value;
      loadAllData(false);
    });
    tbr.appendChild(mSel);

    // Quick Expense CTA (1-click access from anywhere for admins)
    if (isCurrentUserAdmin()) {
      var expCta = el('button', 'pcs-btn pcs-btn-accent');
      expCta.type = 'button';
      expCta.appendChild(createSvgIcon(ICONS.expenses, 15));
      var expShort = el('span', '', 'Dépense');
      expCta.appendChild(expShort);
      expCta.addEventListener('click', openQuickExpenseModal);
      tbr.appendChild(expCta);
    }

    // Primary CTA
    if (!isCurrentUserReadOnly()) {
      var cta = el('button', 'pcs-btn pcs-btn-primary');
      cta.type = 'button';
      cta.appendChild(createSvgIcon(ICONS.plus, 15));
      var lblShort = el('span', '', 'Passage');
      var lblFull = el('span', 'pcs-btn-label-full', ' patient');
      cta.appendChild(lblShort);
      cta.appendChild(lblFull);
      cta.addEventListener('click', function () {
        state.activeTab = 'billing';
        state.mobileMenuOpen = false;
        render();
      });
      tbr.appendChild(cta);
    }

    topbar.appendChild(tbr);
    main.appendChild(topbar);

    // Content Viewport
    var content = el('main', 'pcs-content');
    if (state.loading && !state.dashboardData) {
      content.appendChild(el('div', 'pcs-card pcs-empty', 'Chargement des données cliniques et financières...'));
    } else if (state.activeTab === 'dashboard') {
      content.appendChild(renderDashboardView());
    } else if (state.activeTab === 'billing') {
      content.appendChild(renderBillingView());
    } else if (state.activeTab === 'patients') {
      content.appendChild(renderPatientsView());
    } else if (state.activeTab === 'operations') {
      content.appendChild(renderOperationsView());
    } else if (state.activeTab === 'expenses') {
      content.appendChild(renderExpensesView());
    } else if (state.activeTab === 'finance') {
      content.appendChild(renderFinanceView());
    } else if (state.activeTab === 'tariffs') {
      content.appendChild(renderTariffsView());
    }
    main.appendChild(content);
    root.appendChild(main);

    // Modals
    if (state.quickExpenseOpen) {
      root.appendChild(renderQuickExpenseModal());
    } else if (state.activeReceiptVisit) {
      root.appendChild(renderReceiptModal(state.activeReceiptVisit));
    } else if (state.selectedPatientProfile) {
      root.appendChild(renderPatientProfileModal(state.selectedPatientProfile));
    }

    // Toast
    if (state.toast) {
      var toastEl = el('div', 'pcs-toast' + (state.toast.isError ? ' is-error' : ''), state.toast.message);
      root.appendChild(toastEl);
    }

    if (activeFocusKey) {
      var restored = root.querySelector('[data-pcs-focus-key="' + activeFocusKey + '"]');
      if (restored && typeof restored.focus === 'function') {
        restored.focus();
        if (selStart !== null && typeof restored.setSelectionRange === 'function') {
          try {
            restored.setSelectionRange(selStart, selEnd !== null ? selEnd : selStart);
          } catch (_e) {}
        }
      }
    }
  }

  function mountSuite() {
    if (state.mounted && document.getElementById(ROOT_ID)) return;
    ensureStyles();
    preloadTicketLogoDataUrl();
    serverSyncAttemptedForMount = false;
    isExitingSuite = false;
    restoreDraftState();

    var existingLauncher = document.getElementById(LAUNCHER_ID);
    if (existingLauncher && existingLauncher.parentNode) {
      existingLauncher.parentNode.removeChild(existingLauncher);
    }
    var teamFab = document.getElementById('pms-team-manager-fab');
    if (teamFab && teamFab.parentNode) {
      teamFab.parentNode.removeChild(teamFab);
    }

    var root = document.createElement('div');
    root.id = ROOT_ID;
    if (state.darkMode) root.classList.add('is-dark');
    root.addEventListener('input', function () {
      saveDraftState();
    });
    root.addEventListener('change', function () {
      saveDraftState();
    });
    document.body.appendChild(root);
    document.body.classList.add('pcs-suite-active');
    state.mounted = true;
    loadAllData(false);
  }

  function unmountSuite() {
    if (state.mounted) {
      saveDraftState();
      if (state.patients.length > 0 || state.visits.length > 0 || state.expenses.length > 0) {
        saveVaultSnapshot();
      }
    }
    state.mounted = false;
    state.activeReceiptVisit = null;
    state.selectedPatientProfile = null;
    state.mobileMenuOpen = false;
    document.body.classList.remove('pcs-suite-active');
    var root = document.getElementById(ROOT_ID);
    if (root && root.parentNode) root.parentNode.removeChild(root);
  }

  function ensureAdminLauncher() {
    if (!isAdminAuthenticated() || state.mounted) {
      var ex = document.getElementById(LAUNCHER_ID);
      if (ex && ex.parentNode) ex.parentNode.removeChild(ex);
      return;
    }
    ensureStyles();
    if (document.getElementById(LAUNCHER_ID)) return;
    var btn = el('button', '');
    btn.id = LAUNCHER_ID;
    btn.type = 'button';
    btn.appendChild(createSvgIcon(ICONS.finance, 15));
    btn.appendChild(document.createTextNode('Gestion Financière & Patients'));
    btn.addEventListener('click', function () {
      adminOverlayForcedOpen = true;
      mountSuite();
    });
    document.body.appendChild(btn);
  }

  function evaluateMount() {
    if (isGestionAuthenticated()) {
      mountSuite();
      return;
    }
    if (isAdminRoute()) {
      if (isAdminAuthenticated()) {
        if (adminOverlayForcedOpen) {
          mountSuite();
        } else {
          ensureAdminLauncher();
        }
      } else {
        adminOverlayForcedOpen = false;
        unmountSuite();
        ensureAdminLauncher();
      }
      return;
    }
    unmountSuite();
    ensureAdminLauncher();
  }

  function scheduleEvaluate() {
    if (mountCheckTimer) window.clearTimeout(mountCheckTimer);
    mountCheckTimer = window.setTimeout(evaluateMount, 180);
  }

  function startWatchers() {
    window.addEventListener('hashchange', scheduleEvaluate);
    window.addEventListener('pagehide', function () {
      if (state.mounted) flushClinicData({ reason: 'pagehide' });
    });
    window.addEventListener('beforeunload', function () {
      if (state.mounted) flushClinicData({ reason: 'beforeunload' });
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden' && state.mounted) {
        flushClinicData({ reason: 'visibilitychange' });
      }
    });
    document.addEventListener('keydown', function (e) {
      if (!state.mounted) return;
      if ((e.metaKey || e.ctrlKey) && String(e.key || '').toLowerCase() === 'k') {
        e.preventDefault();
        if (state.sidebarCollapsed) applySidebarCollapsedInPlace(false);
        if (state.sidebarPanel !== 'main') applySidebarPanelInPlace('main');
        var inp = document.querySelector('#' + ROOT_ID + ' .pcs-side-search-inp');
        if (inp) {
          window.setTimeout(function () {
            inp.focus();
            if (typeof inp.select === 'function') inp.select();
          }, 120);
        }
      } else if (e.key === 'Escape') {
        if (state.quickExpenseOpen || state.activeReceiptVisit || state.selectedPatientProfile) {
          state.quickExpenseOpen = false;
          state.activeReceiptVisit = null;
          state.selectedPatientProfile = null;
          render();
        } else if (state.sidebarPanel === 'activity') {
          applySidebarPanelInPlace('main');
        }
      }
    });
    document.addEventListener('submit', function () {
      window.setTimeout(evaluateMount, 500);
      window.setTimeout(evaluateMount, 1200);
    });
    if (typeof MutationObserver !== 'undefined' && document.body) {
      var obs = new MutationObserver(function () {
        if (isGestionHash() || isAdminRoute()) {
          scheduleEvaluate();
        } else if (state.mounted) {
          unmountSuite();
        }
      });
      obs.observe(document.body, { childList: true, subtree: true });
    }
    evaluateMount();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startWatchers);
  } else {
    startWatchers();
  }
})();
