(function () {
  'use strict';

  var ROOT_ID = 'pms-clinic-suite-root';
  var STYLE_ID = 'pms-clinic-suite-styles';
  var LAUNCHER_ID = 'pms-clinic-admin-launcher';
  var PRINT_AREA_ID = 'pms-clinic-print-sheet';

  var MONTH_NAMES_FR = [
    'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
    'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
  ];

  var DARK_MODE_STORAGE_KEY = 'pms-clinic-dark-mode';

  function loadDarkModePref() {
    try {
      var saved = window.localStorage.getItem(DARK_MODE_STORAGE_KEY);
      if (saved === '0' || saved === 'false') return false;
      if (saved === '1' || saved === 'true') return true;
    } catch (_e) {}
    return true; // Default: Frosted Night Glass matching reference aesthetic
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
    var lines = [
      'PLATEAU MÉDICAL SOKHNA — REÇU OFFICIEL ' + (visit.invoiceNumber || ''),
      'Date : ' + formatDateFr(visit.visitDate),
      'Patient : ' + (visit.patientName || '') + ' (' + (visit.patientCode || '') + ')',
      'Prestations :',
    ];
    (visit.items || []).forEach(function (it) {
      var prefix = it.isSupplement ? '[Supplément] ' : '';
      var qty = it.quantity > 1 ? it.quantity + '× ' : '';
      var det = it.details ? ' (' + it.details + ')' : '';
      lines.push('- ' + prefix + qty + it.serviceName + det + ' : ' + formatFcfa(it.lineTotal));
    });
    lines.push('Total facturé : ' + formatFcfa(visit.totalAmount));
    lines.push('Montant réglé : ' + formatFcfa(visit.amountPaid));
    if (visit.balanceDue > 0) lines.push('Reste à régler : ' + formatFcfa(visit.balanceDue));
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

  function apiFetch(url, options) {
    var opts = options || {};
    var includeJson = opts.body !== undefined;
    var fetchOpts = {
      method: opts.method || 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: getRequestHeaders(includeJson),
    };
    if (includeJson) {
      fetchOpts.body = JSON.stringify(opts.body);
    }
    return fetch(url, fetchOpts).then(function (res) {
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
        'border: 1px solid var(--pcs-border-inner); border-radius: 16px; padding: 18px; background: var(--pcs-surface-inner); margin: 14px 0;' +
      '}' +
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
      '@media print {' +
        'body > *:not(#pms-clinic-print-sheet) { display: none !important; }' +
        '#pms-clinic-print-sheet { display: block !important; padding: 20px; font-family: Arial, sans-serif; color: #000000; }' +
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
        state.dashboardData = dashRes.data;
        state.patients = (results[1].ok && results[1].data && results[1].data.patients) || [];
        state.visits = (results[2].ok && results[2].data && results[2].data.visits) || [];
        state.expenses = (results[3].ok && results[3].data && results[3].data.expenses) || [];

        if (state.patients.length === 0 && !state.billing.selectedPatientId) {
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
    showToast('Supplément ajouté à la facture : ' + name, false);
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

    apiFetch('/api/clinic/visits', { method: 'POST', body: payload }).then(function (res) {
      if (!res.ok) {
        showToast((res.data && res.data.error) || 'Erreur lors de l\'enregistrement.', true);
        return;
      }
      var recordedVisit = res.data.visit;
      resetBillingDraft();
      state.activeReceiptVisit = recordedVisit;
      showToast('Passage enregistré (' + recordedVisit.invoiceNumber + '). Reçu officiel prêt.', false);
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
      showToast('Dépense enregistrée (' + formatFcfa(res.data.expense.amount) + '). Courbes et bilan mis à jour.', false);
      if (typeof onSuccess === 'function') onSuccess(res.data.expense);
      loadAllData(true);
    });
  }

  function settleVisitBalance(visit) {
    apiFetch('/api/clinic/visits/' + encodeURIComponent(visit.id), {
      method: 'PATCH',
      body: { settleBalance: true },
    }).then(function (res) {
      if (!res.ok) {
        showToast((res.data && res.data.error) || 'Impossible d\'encaisser le solde.', true);
        return;
      }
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

  function printOfficialReceipt(visit) {
    var sheet = document.getElementById(PRINT_AREA_ID);
    if (!sheet) {
      sheet = el('div');
      sheet.id = PRINT_AREA_ID;
      document.body.appendChild(sheet);
    }
    while (sheet.firstChild) sheet.removeChild(sheet.firstChild);

    var header = el('div');
    header.style.display = 'flex';
    header.style.justifyContent = 'space-between';
    header.style.alignItems = 'center';
    header.style.borderBottom = '2px solid #0e2a4a';
    header.style.paddingBottom = '12px';
    header.style.marginBottom = '16px';

    var brand = el('div');
    var h1 = el('h2', '', 'PLATEAU MÉDICAL SOKHNA');
    h1.style.margin = '0';
    h1.style.color = '#0e2a4a';
    brand.appendChild(h1);
    var sub = el('p', '', 'Almadies 2, Sortie 9 péage, Rufisque (Dakar) · Tél : 33 817 73 17 / 77 900 53 62 · 24h/24');
    sub.style.margin = '4px 0 0';
    sub.style.fontSize = '12px';
    brand.appendChild(sub);
    header.appendChild(brand);

    var metaRight = el('div');
    metaRight.style.textAlign = 'right';
    metaRight.appendChild(el('div', '', 'REÇU OFFICIEL'));
    var inv = el('div', '', visit.invoiceNumber);
    inv.style.fontWeight = 'bold';
    inv.style.fontSize = '15px';
    metaRight.appendChild(inv);
    metaRight.appendChild(el('div', '', 'Date : ' + formatDateFr(visit.visitDate)));
    header.appendChild(metaRight);
    sheet.appendChild(header);

    var info = el('div');
    info.style.marginBottom = '14px';
    info.style.fontSize = '13px';
    info.appendChild(el('div', '', 'Patient : ' + visit.patientName + ' (' + visit.patientCode + ')'));
    info.appendChild(el('div', '', 'Téléphone : ' + visit.patientPhone));
    info.appendChild(el('div', '', 'Praticien / Service : ' + visit.practitioner));
    sheet.appendChild(info);

    var table = el('table');
    table.style.width = '100%';
    table.style.borderCollapse = 'collapse';
    table.style.fontSize = '13px';
    var thead = el('thead');
    var hr = el('tr');
    ['Prestation / Acte médical', 'Catégorie', 'Qté', 'Prix unitaire', 'Montant'].forEach(function (lbl, idx) {
      var th = el('th', '', lbl);
      th.style.borderBottom = '1px solid #334155';
      th.style.padding = '8px 6px';
      th.style.textAlign = idx >= 2 ? 'right' : 'left';
      hr.appendChild(th);
    });
    thead.appendChild(hr);
    table.appendChild(thead);

    var tbody = el('tbody');
    (visit.items || []).forEach(function (it) {
      var tr = el('tr');
      var label = (it.isSupplement ? '[Supplément] ' : '') + it.serviceName + (it.details ? ' — ' + it.details : '');
      var cells = [label, it.category, String(it.quantity), formatFcfa(it.unitPrice), formatFcfa(it.lineTotal)];
      cells.forEach(function (val, idx) {
        var td = el('td', '', val);
        td.style.borderBottom = '1px solid #e2e8f0';
        td.style.padding = '8px 6px';
        td.style.textAlign = idx >= 2 ? 'right' : 'left';
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    sheet.appendChild(table);

    var totalsBox = el('div');
    totalsBox.style.marginTop = '16px';
    totalsBox.style.marginLeft = 'auto';
    totalsBox.style.width = '300px';
    totalsBox.style.fontSize = '13px';
    var addTotRow = function (lbl, val, bold) {
      var r = el('div');
      r.style.display = 'flex';
      r.style.justifyContent = 'space-between';
      r.style.padding = '4px 0';
      if (bold) r.style.fontWeight = 'bold';
      r.appendChild(el('span', '', lbl));
      r.appendChild(el('span', '', val));
      totalsBox.appendChild(r);
    };
    addTotRow('Total brut', formatFcfa(visit.grossAmount), false);
    if (visit.discount > 0) addTotRow('Remise', '-' + formatFcfa(visit.discount), false);
    if (visit.insuranceCoverage > 0) addTotRow('Part IPM / Assurance', '-' + formatFcfa(visit.insuranceCoverage), false);
    addTotRow('Total net facturé', formatFcfa(visit.totalAmount), true);
    addTotRow('Montant réglé', formatFcfa(visit.amountPaid), true);
    if (visit.balanceDue > 0) addTotRow('Reste à payer', formatFcfa(visit.balanceDue), true);
    sheet.appendChild(totalsBox);

    var foot = el('p', '', 'Merci pour votre confiance — Plateau Médical SOKHNA, votre santé mérite l\'excellence.');
    foot.style.marginTop = '28px';
    foot.style.fontSize = '12px';
    foot.style.color = '#475569';
    sheet.appendChild(foot);

    window.print();
  }

  function printMonthlyFinancialReport() {
    var dash = state.dashboardData;
    if (!dash || !dash.analytics) return;
    var a = dash.analytics;
    var k = a.kpis;

    var sheet = document.getElementById(PRINT_AREA_ID);
    if (!sheet) {
      sheet = el('div');
      sheet.id = PRINT_AREA_ID;
      document.body.appendChild(sheet);
    }
    while (sheet.firstChild) sheet.removeChild(sheet.firstChild);

    var h1 = el('h2', '', 'BILAN FINANCIER MENSUEL — PLATEAU MÉDICAL SOKHNA');
    h1.style.margin = '0 0 4px';
    h1.style.color = '#0e2a4a';
    sheet.appendChild(h1);
    sheet.appendChild(el('p', '', 'Période : ' + formatMonthLabel(a.month) + ' · Almadies 2, Rufisque, Dakar'));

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

    window.print();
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

      var btnReceipt = el('button', 'pcs-btn pcs-btn-outline', 'Voir le reçu');
      btnReceipt.type = 'button';
      btnReceipt.style.minHeight = '32px';
      btnReceipt.style.fontSize = '11.5px';
      btnReceipt.style.padding = '0 10px';
      btnReceipt.addEventListener('click', function () {
        state.activeReceiptVisit = v;
        render();
      });
      actRow.appendChild(btnReceipt);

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
      sDetF.appendChild(el('label', 'pcs-label', 'Détails / précision (affiché sur le reçu patient)'));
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
      var addSuppConfirm = el('button', 'pcs-btn pcs-btn-primary', 'Ajouter le supplément à la facture');
      addSuppConfirm.type = 'button';
      addSuppConfirm.style.minHeight = '38px';
      addSuppConfirm.addEventListener('click', addSupplementToCart);
      sBtnRow.appendChild(addSuppConfirm);
      suppBox.appendChild(sBtnRow);

      srvCard.appendChild(suppBox);
    }

    leftCol.appendChild(srvCard);

    grid.appendChild(leftCol);

    // RIGHT COLUMN: Facture en cours & Validation du reçu officiel
    var rightCard = el('div', 'pcs-card');
    var rh = el('div', 'pcs-card-head');
    var rhl = el('div');
    rhl.appendChild(el('h3', 'pcs-card-title', '3. Facturation & encaissement'));
    rhl.appendChild(el('p', 'pcs-card-sub', 'Précisez les détails par acte avant de générer et imprimer le reçu officiel'));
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

    var submitBtn = el('button', 'pcs-btn pcs-btn-primary', 'Enregistrer le passage & Éditer le reçu');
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
          apiFetch('/api/clinic/tariffs/' + encodeURIComponent(t.id), {
            method: 'PATCH',
            body: { name: t.name, code: t.code, category: t.category, price: Number(pInp.value) || 0 },
          }).then(function (res) {
            if (!res.ok) {
              showToast('Erreur mise à jour tarif.', true);
              return;
            }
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
   * MODAL 1: REÇU OFFICIEL DE FACTURATION (Sans envoi WhatsApp / notification)
   * ========================================================================= */
  function renderReceiptModal(visit) {
    var backdrop = el('div', 'pcs-modal-backdrop');
    var modal = el('div', 'pcs-modal');

    var head = el('div', 'pcs-card-head');
    var hl = el('div');
    hl.appendChild(el('h3', 'pcs-card-title', 'Reçu officiel de facturation'));
    hl.appendChild(el('p', 'pcs-card-sub', visit.invoiceNumber + ' · ' + visit.patientName + ' (' + visit.patientCode + ')'));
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

    // Structured Receipt Box
    var box = el('div', 'pcs-receipt-box');
    var rTop = el('div');
    rTop.style.display = 'flex';
    rTop.style.justifyContent = 'space-between';
    rTop.style.gap = '10px';
    rTop.style.paddingBottom = '10px';
    rTop.style.borderBottom = '1px solid var(--pcs-border-inner)';
    var rBrand = el('div');
    var rT = el('div', '', 'Plateau Médical SOKHNA');
    rT.style.fontWeight = '800';
    rT.style.color = 'var(--pcs-ink)';
    rBrand.appendChild(rT);
    rBrand.appendChild(el('div', 'pcs-rank-meta', 'Almadies 2, Rufisque, Dakar · 24h/24'));
    rTop.appendChild(rBrand);
    var rDate = el('div');
    rDate.style.textAlign = 'right';
    rDate.appendChild(el('div', 'pcs-num', formatDateFr(visit.visitDate)));
    rDate.appendChild(renderStatusSpan(PAYMENT_STATUS_META[visit.paymentStatus]));
    rTop.appendChild(rDate);
    box.appendChild(rTop);

    // Items list (with supplement & inline details)
    var itemsBox = el('div');
    itemsBox.style.margin = '12px 0';
    (visit.items || []).forEach(function (it) {
      var l = el('div', 'pcs-summary-line');
      var leftLabel = el('div');
      var mainText = (it.isSupplement ? '[Supplément] ' : '') + (it.quantity > 1 ? it.quantity + '× ' : '') + it.serviceName;
      leftLabel.appendChild(el('div', '', mainText));
      if (it.details) {
        var detEl = el('div', 'pcs-rank-meta', it.details);
        leftLabel.appendChild(detEl);
      }
      l.appendChild(leftLabel);
      var p = el('span', 'pcs-num', formatFcfa(it.lineTotal));
      p.style.fontWeight = '700';
      l.appendChild(p);
      itemsBox.appendChild(l);
    });
    box.appendChild(itemsBox);

    var tot = el('div', 'pcs-summary-line pcs-summary-total');
    tot.appendChild(el('span', '', 'Total facturé'));
    tot.appendChild(el('span', 'pcs-num', formatFcfa(visit.totalAmount)));
    box.appendChild(tot);

    var paidLine = el('div', 'pcs-summary-line');
    paidLine.appendChild(el('span', '', 'Montant réglé'));
    paidLine.appendChild(el('span', 'pcs-num', formatFcfa(visit.amountPaid)));
    box.appendChild(paidLine);

    if (visit.balanceDue > 0) {
      var dueLine = el('div', 'pcs-summary-line');
      dueLine.style.color = 'var(--pcs-neg)';
      dueLine.style.fontWeight = '700';
      dueLine.appendChild(el('span', '', 'Reste à payer'));
      dueLine.appendChild(el('span', 'pcs-num', formatFcfa(visit.balanceDue)));
      box.appendChild(dueLine);
    }
    modal.appendChild(box);

    // Action Buttons: Print Official Receipt, Copy Summary, Settle if partial/unpaid
    var actions = el('div');
    actions.style.display = 'flex';
    actions.style.flexWrap = 'wrap';
    actions.style.gap = '10px';
    actions.style.marginTop = '16px';

    var prBtn = el('button', 'pcs-btn pcs-btn-primary');
    prBtn.type = 'button';
    prBtn.appendChild(createSvgIcon(ICONS.print, 15));
    prBtn.appendChild(document.createTextNode('Imprimer le reçu officiel'));
    prBtn.addEventListener('click', function () {
      printOfficialReceipt(visit);
    });
    actions.appendChild(prBtn);

    var copyBtn = el('button', 'pcs-btn pcs-btn-outline', 'Copier le récapitulatif');
    copyBtn.type = 'button';
    copyBtn.addEventListener('click', function () {
      copyToClipboard(buildReceiptSummaryText(visit), 'Récapitulatif du reçu copié.');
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
    billing: { title: 'Accueil & Facturation patient', sub: 'Identification patient, tarification exacte PMS / PMS Optique et reçu officiel' },
    patients: { title: 'Dossiers patients', sub: 'Registre complet des patients enregistrés avec numéros de dossier uniques' },
    operations: { title: 'Rendez-vous & PMS Optique', sub: 'File active en ligne et conversion directe vers la facturation' },
    expenses: { title: 'Dépenses & Charges', sub: 'Enregistrement rapide des dépenses cliniques, répartition et journal comptable' },
    finance: { title: 'Bilan financier mensuel', sub: 'Courbes d\'évolution, recettes, charges, résultat net et export Excel CSV' },
    tariffs: { title: 'Grille tarifaire officielle', sub: 'Catalogue officiel des 19 prestations PMS & PMS Optique (tarifs en FCFA)' },
  };

  function handleExitSuite() {
    if (isAdminRoute()) {
      adminOverlayForcedOpen = false;
      unmountSuite();
      ensureAdminLauncher();
      return;
    }
    unmountSuite();
    if (typeof window.__pmsCloseSpace === 'function') {
      window.__pmsCloseSpace('gestion');
    } else {
      window.location.hash = '';
    }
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
    document.body.appendChild(root);
    document.body.classList.add('pcs-suite-active');
    state.mounted = true;
    loadAllData(false);
  }

  function unmountSuite() {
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
