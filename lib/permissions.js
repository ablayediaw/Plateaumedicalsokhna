'use strict';

/**
 * Modèle d'accès de l'Espace Clinique.
 *  - Chaque compte a un niveau par module : aucun (0), lecture (1), écriture (2).
 *  - Chaque compte peut être limité à certains services médicaux (« * » = tous).
 *  - Le rôle « superviseur » est le seul à accéder au module Supervision.
 */

const LEVELS = { aucun: 0, lecture: 1, ecriture: 2 };
const LEVEL_NAMES = ['aucun', 'lecture', 'ecriture'];

const MODULES = [
  { key: 'agenda', label: 'Agenda & salle d’attente', hint: 'Rendez-vous, arrivées, file du jour' },
  { key: 'patients', label: 'Patients', hint: 'Identité, coordonnées, assurance' },
  { key: 'dossier', label: 'Dossier médical', hint: 'Consultations, ordonnances, examens, antécédents' },
  { key: 'hospitalisation', label: 'Hospitalisation', hint: 'Admissions, lits, sorties, facturation par jour' },
  { key: 'caisse', label: 'Caisse & facturation', hint: 'Factures, encaissements, reçus' },
  { key: 'finances', label: 'Finances & rapports', hint: 'Recettes, dépenses, clôtures, exports' },
  { key: 'demandes', label: 'Demandes du site', hint: 'Rendez-vous en ligne, devis optique' },
  { key: 'parametres', label: 'Paramètres', hint: 'Tarifs, services, informations de la clinique' },
  { key: 'suppression', label: 'Suppression', hint: 'Lecture : voir la corbeille · Complet : supprimer et restaurer (avec le code du superviseur)' },
];

const MODULE_KEYS = MODULES.map((m) => m.key);

function perms(map) {
  const out = {};
  for (const key of MODULE_KEYS) out[key] = map[key] || 'aucun';
  return out;
}

const ROLE_PRESETS = {
  superviseur: {
    label: 'Superviseur',
    description: 'Contrôle total : comptes, accès, sessions, journal d’audit.',
    practitioner: false,
    permissions: perms(Object.fromEntries(MODULE_KEYS.map((k) => [k, 'ecriture']))),
  },
  direction: {
    label: 'Direction',
    description: 'Tous les modules de la clinique, sans la supervision des accès.',
    practitioner: true,
    permissions: perms(Object.fromEntries(MODULE_KEYS.map((k) => [k, 'ecriture']))),
  },
  medecin: {
    label: 'Médecin',
    description: 'Agenda, patients et dossier médical de ses services.',
    practitioner: true,
    permissions: perms({ agenda: 'ecriture', patients: 'ecriture', dossier: 'ecriture', hospitalisation: 'ecriture', demandes: 'lecture' }),
  },
  soignant: {
    label: 'Sage-femme / Infirmier',
    description: 'Accueil des patients, constantes, soins et dossier de ses services.',
    practitioner: true,
    permissions: perms({ agenda: 'ecriture', patients: 'ecriture', dossier: 'ecriture', hospitalisation: 'ecriture' }),
  },
  laboratoire: {
    label: 'Laboratoire / Imagerie',
    description: 'Saisie des résultats d’examens, lecture du dossier.',
    practitioner: true,
    permissions: perms({ agenda: 'lecture', patients: 'lecture', dossier: 'ecriture' }),
  },
  accueil: {
    label: 'Accueil / Secrétariat',
    description: 'Rendez-vous, arrivées, fiches patients, encaissements, demandes du site.',
    practitioner: false,
    permissions: perms({ agenda: 'ecriture', patients: 'ecriture', caisse: 'ecriture', hospitalisation: 'lecture', demandes: 'ecriture' }),
  },
  gestion: {
    label: 'Gestion administrative',
    description: 'Accueil, caisse, finances et paramètres, sans accès médical.',
    practitioner: false,
    permissions: perms({
      agenda: 'ecriture',
      patients: 'ecriture',
      caisse: 'ecriture',
      hospitalisation: 'lecture',
      finances: 'ecriture',
      demandes: 'ecriture',
      parametres: 'ecriture',
    }),
  },
  caisse: {
    label: 'Caissier',
    description: 'Encaissements et reçus uniquement.',
    practitioner: false,
    permissions: perms({ agenda: 'lecture', patients: 'lecture', caisse: 'ecriture', hospitalisation: 'lecture' }),
  },
  comptable: {
    label: 'Comptable',
    description: 'Lecture de la caisse, gestion des dépenses et rapports.',
    practitioner: false,
    permissions: perms({ caisse: 'lecture', finances: 'ecriture' }),
  },
  lecture: {
    label: 'Consultation seule',
    description: 'Lecture des modules administratifs, aucun accès médical.',
    practitioner: false,
    permissions: perms({ agenda: 'lecture', patients: 'lecture', caisse: 'lecture', finances: 'lecture', demandes: 'lecture' }),
  },
};

const ROLE_KEYS = Object.keys(ROLE_PRESETS);

function normalizePermissions(input, role) {
  if (role === 'superviseur') return { ...ROLE_PRESETS.superviseur.permissions };
  const out = {};
  for (const key of MODULE_KEYS) {
    const raw = input && typeof input === 'object' ? input[key] : undefined;
    out[key] = LEVEL_NAMES.includes(raw) ? raw : 'aucun';
  }
  return out;
}

function normalizeServices(input, knownServices) {
  if (!Array.isArray(input) || input.length === 0 || input.includes('*')) return ['*'];
  const known = new Set(knownServices || []);
  const picked = [...new Set(input.map((s) => String(s).trim()).filter((s) => s && (!knownServices || known.has(s))))];
  return picked.length ? picked : ['*'];
}

function levelOf(user, moduleKey) {
  if (!user) return 0;
  if (user.role === 'superviseur') return LEVELS.ecriture;
  const name = user.permissions && user.permissions[moduleKey];
  return LEVELS[name] || 0;
}

function can(user, moduleKey, level = 'lecture') {
  return levelOf(user, moduleKey) >= (LEVELS[level] ?? 1);
}

function isSupervisor(user) {
  return Boolean(user && user.role === 'superviseur');
}

function allowsService(user, service) {
  if (!user) return false;
  if (user.role === 'superviseur') return true;
  const scope = Array.isArray(user.services) ? user.services : ['*'];
  if (scope.includes('*')) return true;
  if (!service) return true;
  return scope.includes(service);
}

/** Services médicaux du Plateau Médical SOKHNA (alignés sur le site public). */
const DEFAULT_SERVICES = [
  'Médecine Générale',
  'Cardiologie',
  'Gynécologie',
  'Consultation prénatale',
  'Pédiatrie',
  'Ophtalmologie',
  'ORL',
  'Diabétologie',
  'Endocrinologie',
  'Gastro-entérologie',
  'Rhumatologie',
  'Urologie',
  'Échographie',
  'Radiographie',
  'Biologie médicale',
  'Kinésithérapie',
  'Chaise de massage',
  'Lunetterie médicale',
  'PMS Optique',
];

const DEFAULT_TARIFFS = [
  { code: 'PMS-MED', name: 'Médecine Générale', category: 'Consultations', price: 10000 },
  { code: 'PMS-BIO', name: 'Biologie médicale', category: 'Biologie médicale', price: 15000 },
  { code: 'PMS-DIA', name: 'Diabétologie', category: 'Consultations', price: 20000 },
  { code: 'PMS-PED', name: 'Pédiatrie', category: 'Consultations', price: 15000 },
  { code: 'PMS-MAS', name: 'Chaise de massage', category: 'Bien-être & Rééducation', price: 5000 },
  { code: 'PMS-OPH', name: 'Ophtalmologie', category: 'Consultations', price: 20000 },
  { code: 'PMS-GAS', name: 'Gastro-entérologie', category: 'Consultations', price: 20000 },
  { code: 'PMS-ORL', name: 'ORL', category: 'Consultations', price: 20000 },
  { code: 'PMS-PRN', name: 'Consultation prénatale', category: 'Consultations', price: 15000 },
  { code: 'PMS-CAR', name: 'Cardiologie', category: 'Consultations', price: 25000 },
  { code: 'PMS-GYN', name: 'Gynécologie', category: 'Consultations', price: 20000 },
  { code: 'PMS-RHU', name: 'Rhumatologie', category: 'Consultations', price: 20000 },
  { code: 'PMS-URO', name: 'Urologie', category: 'Consultations', price: 20000 },
  { code: 'PMS-END', name: 'Endocrinologie', category: 'Consultations', price: 20000 },
  { code: 'PMS-ECH', name: 'Échographie', category: 'Imagerie', price: 25000 },
  { code: 'PMS-LUN', name: 'Lunetterie médicale', category: 'PMS Optique', price: 45000 },
  { code: 'PMS-KIN', name: 'Kinésithérapie', category: 'Bien-être & Rééducation', price: 15000 },
  { code: 'PMS-RAD', name: 'Radiographie', category: 'Imagerie', price: 20000 },
  { code: 'PMS-OPT', name: 'PMS Optique', category: 'PMS Optique', price: 45000 },
];

/** Équipe officielle, reprise de l'ancien annuaire, avec un profil d'accès adapté à chaque fonction. */
const TEAM_DIRECTORY = [
  {
    email: 'moussa.gaye@pms.com',
    name: 'Dr Moussa Gaye',
    title: 'Médecin radiologue · Fondateur',
    role: 'direction',
    services: ['*'],
    color: '#0e7490',
  },
  {
    email: 'mame.diarra.fall@pms.com',
    name: 'Dr Mame Diarra FALL',
    title: 'Médecin chef · Directrice générale',
    role: 'direction',
    services: ['*'],
    color: '#7c3aed',
  },
  {
    email: 'serigne.saliou.fall@pms.com',
    name: 'M. Serigne Saliou FALL',
    title: 'Gestionnaire administratif',
    role: 'gestion',
    services: ['*'],
    color: '#475569',
  },
  {
    email: 'idy.kebe@pms.com',
    name: 'Dr Idy Kébé',
    title: 'Médecin généraliste',
    role: 'medecin',
    services: ['*'],
    color: '#0f766e',
  },
  {
    email: 'pape.ndiaye@pms.com',
    name: 'M. Pape Ndiaye',
    title: 'Infirmier',
    role: 'soignant',
    services: ['*'],
    color: '#2563eb',
  },
  {
    email: 'djabou.gaye@pms.com',
    name: 'Mme Djabou GAYE',
    title: 'Biologiste',
    role: 'laboratoire',
    services: ['Biologie médicale'],
    color: '#b45309',
  },
  {
    email: 'adama.diop@pms.com',
    name: 'Mme Adama Diop',
    title: 'Sage-femme',
    role: 'soignant',
    services: ['Gynécologie', 'Consultation prénatale', 'Échographie'],
    color: '#be185d',
  },
  {
    email: 'awa.gaye@pms.com',
    name: 'Mme Awa Gaye',
    title: 'Sage-femme',
    role: 'soignant',
    services: ['Gynécologie', 'Consultation prénatale', 'Échographie'],
    color: '#db2777',
  },
  {
    email: 'adja.diop@pms.com',
    name: 'Mme Adja Diop',
    title: 'Sage-femme',
    role: 'soignant',
    services: ['Gynécologie', 'Consultation prénatale', 'Échographie'],
    color: '#c026d3',
  },
];

const PAYMENT_METHODS = {
  especes: 'Espèces',
  wave: 'Wave',
  orange_money: 'Orange Money',
  free_money: 'Free Money',
  carte: 'Carte bancaire',
  ipm_assurance: 'IPM / Assurance',
  virement: 'Virement',
  cheque: 'Chèque',
};

// Organismes de prise en charge courants au Sénégal. Les taux sont INDICATIFS : le taux réel dépend
// du contrat ou de la lettre de garantie du patient et se corrige à chaque passage.
const INSURERS_SN = [
  { name: 'IPM (Institution de Prévoyance Maladie)', rate: 80, note: 'Entre 40 et 80 % selon l’IPM de l’entreprise' },
  { name: 'Imputation budgétaire (agents de l’État)', rate: 80, note: 'Prise en charge de l’État : 80 %, hors médicaments' },
  { name: 'Mutuelle de santé (CMU)', rate: 80, note: 'Entre 50 et 100 % selon la mutuelle et le type de soin' },
  { name: 'CSS — Accident du travail', rate: 100, note: 'Accident du travail ou maladie professionnelle' },
  { name: 'AXA Assurances Sénégal', rate: 80, note: 'Selon le contrat santé du patient' },
  { name: 'Allianz Sénégal', rate: 80, note: 'Selon le contrat santé du patient' },
  { name: 'Sanlam Assurances Sénégal', rate: 80, note: 'Selon le contrat santé du patient' },
  { name: 'Sunu Assurances', rate: 80, note: 'Selon le contrat santé du patient' },
  { name: 'NSIA Assurances', rate: 80, note: 'Selon le contrat santé du patient' },
  { name: 'Askia Assurances', rate: 80, note: 'Selon le contrat santé du patient' },
  { name: 'AMSA Assurances', rate: 80, note: 'Selon le contrat santé du patient' },
  { name: 'Sonam Assurances', rate: 80, note: 'Selon le contrat santé du patient' },
  { name: 'Ascoma (courtier)', rate: 80, note: 'Taux de la police gérée par le courtier' },
  { name: 'Gras Savoye (courtier)', rate: 80, note: 'Taux de la police gérée par le courtier' },
];

const EXPENSE_CATEGORIES = [
  'Consommables médicaux',
  'Réactifs laboratoire',
  'Médicaments',
  'Salaires & honoraires',
  'Maintenance imagerie',
  'Loyer, eau & électricité',
  'Approvisionnement optique',
  'Frais administratifs',
  'Transport',
  'Autres charges',
];

module.exports = {
  LEVELS,
  LEVEL_NAMES,
  MODULES,
  MODULE_KEYS,
  ROLE_PRESETS,
  ROLE_KEYS,
  normalizePermissions,
  normalizeServices,
  levelOf,
  can,
  isSupervisor,
  allowsService,
  DEFAULT_SERVICES,
  DEFAULT_TARIFFS,
  TEAM_DIRECTORY,
  PAYMENT_METHODS,
  EXPENSE_CATEGORIES,
  INSURERS_SN,
};
