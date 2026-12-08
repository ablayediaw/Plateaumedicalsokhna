const CLINIC_PROFILE = {
  name: 'Plateau Médical SOKHNA',
  shortName: 'PMS SOKHNA',
  alternateNames: [
    'Plateau Medical SOKHNA',
    'PMS SOKHNA',
    'Clinique SOKHNA Almadies 2',
    'Centre Médical SOKHNA Rufisque',
    'Clinique Almadies 2 Rufisque Dakar',
  ],
  phone1Display: '33 817 73 17',
  phone1E164: '+221338177317',
  phone2Display: '77 900 53 62',
  phone2E164: '+221779005362',
  whatsappUrl: 'https://wa.me/221779005362',
  email: 'pmssokhna@gmail.com',
  mapsShortUrl: 'https://maps.app.goo.gl/UWVWnjtpPRDTvaXq7',
  mapsCidUrl: 'https://www.google.com/maps?cid=9830732488728387857',
  mapsPlaceUrl:
    'https://www.google.com/maps/place/Plateau+Medical+SOKHNA/@14.7525497,-17.2837266,17z/data=!3m1!4b1!4m6!3m5!1s0xec19f2e7ef05053:0x886dc71cf08c2111!8m2!3d14.7525497!4d-17.2837266!16s%2Fg%2F11y3275vrs',
  mapsEmbedUrl:
    'https://www.google.com/maps?q=Plateau+Medical+SOKHNA,+Almadies+2+sortie+9+p%C3%A9age+pr%C3%A8s+de+la+station+SHELL+Pharmacie+Darou+Salam,+Rufisque&ll=14.7525497,-17.2837266&z=17&output=embed',
  latitude: 14.7525497,
  longitude: -17.2837266,
  streetAddress:
    'Almadies 2, Sortie 9 péage, près de la station SHELL et Pharmacie Darou Salam',
  locality: 'Rufisque',
  region: 'Dakar',
  country: 'SN',
  countryLabel: 'Sénégal',
  founderName: 'Dr Moussa Gaye',
  founderTitle: 'Médecin radiologue · Fondateur du Plateau Médical SOKHNA',
  socials: [
    'https://maps.app.goo.gl/UWVWnjtpPRDTvaXq7',
    'https://www.google.com/maps?cid=9830732488728387857',
    'https://www.facebook.com/share/1GgWPEWeTC/?mibextid=wwXIfr',
    'https://www.instagram.com/plateaumedicalsokhna',
    'https://www.tiktok.com/@plateau.mdical.sok',
  ],
};

const ALL_SPECIALTIES = [
  'Médecine générale (24h/24)',
  'Urgences & soins infirmiers',
  'Radiographie numérique',
  'Échographie médicale & obstétricale',
  'Laboratoire & biologie médicale',
  'Cardiologie',
  'Gynécologie & suivi prénatal',
  'Pédiatrie',
  'Ophtalmologie',
  'PMS Optique (lunetterie médicale)',
  'Diabétologie & Endocrinologie',
  'Gastro-entérologie',
  'ORL (Oto-rhino-laryngologie)',
  'Rhumatologie',
  'Urologie',
  'Kinésithérapie & rééducation',
];

const SERVICE_AREAS_SCHEMA = [
  { '@type': 'Place', name: 'Almadies 2, Rufisque' },
  { '@type': 'City', name: 'Rufisque' },
  { '@type': 'City', name: 'Keur Massar' },
  { '@type': 'Place', name: 'Sangalkam' },
  { '@type': 'City', name: 'Dakar' },
  { '@type': 'Place', name: 'Jaxaay-Parcelles' },
  { '@type': 'Place', name: 'Bambilor' },
  { '@type': 'Place', name: 'Niague' },
  { '@type': 'Place', name: 'Zac Mbao' },
  { '@type': 'Place', name: 'Diamniadio' },
  { '@type': 'Place', name: 'Yeumbeul' },
  { '@type': 'Place', name: 'Pikine' },
  { '@type': 'AdministrativeArea', name: 'Région de Dakar' },
  {
    '@type': 'GeoCircle',
    geoMidpoint: {
      '@type': 'GeoCoordinates',
      latitude: CLINIC_PROFILE.latitude,
      longitude: CLINIC_PROFILE.longitude,
    },
    geoRadius: 25000,
  },
];

const LOCAL_SEO_PAGES = [
  {
    slug: 'clinique-almadies-2-rufisque',
    navLabel: 'Clinique Almadies 2',
    category: 'Zone locale',
    priority: '0.9',
    title: 'Clinique Almadies 2, Rufisque – Plateau Médical SOKHNA 24h/24',
    description:
      'Votre clinique pluridisciplinaire 24h/24 à Almadies 2, Sortie 9 péage, près de la station SHELL et Pharmacie Darou Salam (Rufisque). Prenez RDV en ligne.',
    keywords:
      'clinique Almadies 2,centre médical Almadies 2,médecin Almadies 2 Rufisque,urgences Almadies 2,clinique Sortie 9 péage,station SHELL Almadies 2,Pharmacie Darou Salam Rufisque,Plateau Médical SOKHNA',
    h1: 'Clinique pluridisciplinaire 24h/24 à Almadies 2, Rufisque',
    badge: 'Almadies 2 · Sortie 9 Péage · Rufisque',
    intro:
      'Implanté au cœur d’Almadies 2 à la Sortie 9 du péage, à proximité immédiate de la station SHELL et de la Pharmacie Darou Salam, le Plateau Médical SOKHNA accueille les familles, actifs et patients en urgence 24h/24 et 7j/7.',
    accessTitle: 'Accès immédiat à Almadies 2 (Sortie 9 Péage)',
    accessDetails: [
      'Repères directs : Sortie 9 de l’autoroute à péage, Rond-Point SEDIMA, juste à côté de la station SHELL et de la Pharmacie Darou Salam.',
      'Stationnement accessible devant le plateau médical pour les consultations, urgences, examens d’imagerie et retraits d’analyses.',
      'Accueil continu de jour comme de nuit (24h/24, week-ends et jours fériés inclus) avec prise de rendez-vous rapide par téléphone, WhatsApp ou en ligne.',
    ],
    highlights: [
      {
        title: 'Consultations & Urgences 24h/24',
        text: 'Médecins généralistes et équipe soignante disponibles sans interruption à Almadies 2 pour les urgences familiales, bilans de santé et suivis chroniques.',
      },
      {
        title: 'Imagerie & Laboratoire sur place',
        text: 'Radiographie numérique, échographie médicale et prélèvements de biologie médicale réunis dans le même établissement pour éviter tout déplacement vers le centre-ville de Dakar.',
      },
      {
        title: 'Spécialistes & PMS Optique',
        text: 'Cardiologie, gynécologie, pédiatrie, ophtalmologie, diabétologie, ORL, kinésithérapie et boutique d’optique médicale avec devis sur ordonnance.',
      },
    ],
    nearbyZones: ['Almadies 2', 'Rond-Point SEDIMA', 'Rufisque Nord', 'Zac Mbao', 'Keur Massar', 'Sangalkam'],
    faqs: [
      {
        q: 'Où se trouve exactement le Plateau Médical SOKHNA à Almadies 2 ?',
        a: 'La clinique est située à Almadies 2, Sortie 9 de l’autoroute à péage, près de la station SHELL et de la Pharmacie Darou Salam, dans le département de Rufisque (Dakar).',
      },
      {
        q: 'La clinique d’Almadies 2 est-elle ouverte la nuit et le dimanche ?',
        a: 'Oui, le Plateau Médical SOKHNA est ouvert 24h/24 et 7j/7, y compris les nuits, week-ends et jours fériés.',
      },
      {
        q: 'Quels examens peut-on faire sur place à Almadies 2 ?',
        a: 'Vous pouvez réaliser sur place vos consultations générales et spécialisées, radiographies numériques, échographies, analyses de laboratoire et équipements de lunettes médicales chez PMS Optique.',
      },
    ],
  },
  {
    slug: 'clinique-keur-massar',
    navLabel: 'Clinique Keur Massar',
    category: 'Zone locale',
    priority: '0.9',
    title: 'Clinique près de Keur Massar 24h/24 – Plateau Médical SOKHNA',
    description:
      'Centre médical 24h/24 à 10 min de Keur Massar (Almadies 2, Sortie 9 péage). Médecine générale, pédiatrie, gynécologie, radio, écho, labo et optique.',
    keywords:
      'clinique Keur Massar,centre médical Keur Massar,médecin Keur Massar,urgences Keur Massar,pédiatre Keur Massar,gynécologue Keur Massar,échographie Keur Massar,laboratoire analyses Keur Massar,radiographie Keur Massar',
    h1: 'Clinique et centre médical 24h/24 proche de Keur Massar',
    badge: 'Proximité Keur Massar · Accès direct Sortie 9 Péage',
    intro:
      'Vous cherchez une clinique fiable et moderne près de Keur Massar, Jaxaay ou Yeumbeul ? Le Plateau Médical SOKHNA à Almadies 2 (Sortie 9 péage) est accessible en quelques minutes et regroupe 18+ spécialités médicales, l’imagerie, le laboratoire et l’optique 24h/24.',
    accessTitle: 'Venir depuis Keur Massar en 5 à 10 minutes',
    accessDetails: [
      'Itinéraire rapide depuis Keur Massar Nord / Sud et Jaxaay : rejoignez l’axe Rond-Point SEDIMA / Almadies 2 (Sortie 9 du péage).',
      'Repère facile dès l’arrivée : juste à côté de la station SHELL et de la Pharmacie Darou Salam.',
      'Alternative rapide et fluide aux embouteillages du centre de Dakar pour vos urgences de nuit, examens d’échographie, radiographies et bilans biologiques.',
    ],
    highlights: [
      {
        title: 'Pédiatrie, Gynécologie & Suivi Prénatal',
        text: 'Un accompagnement complet pour les mamans et les familles de Keur Massar : consultations pédiatriques, suivi de grossesse et échographies obstétricales sur place.',
      },
      {
        title: 'Urgences & Médecine Générale 24h/24',
        text: 'Prise en charge rapide de jour comme de nuit sans attente interminable, avec plateau technique complet (radio, écho, biologie).',
      },
      {
        title: 'Examens & Optique en un seul trajet',
        text: 'Réalisez votre consultation ophtalmologique ou vos analyses médicales et commandez vos verres correcteurs directement chez PMS Optique.',
      },
    ],
    nearbyZones: ['Keur Massar Nord', 'Keur Massar Sud', 'Jaxaay-Parcelles', 'Malika', 'Yeumbeul', 'Almadies 2'],
    faqs: [
      {
        q: 'À quelle distance se trouve le Plateau Médical SOKHNA de Keur Massar ?',
        a: 'Le Plateau Médical SOKHNA se situe à Almadies 2 (Sortie 9 du péage, près de la station SHELL et Pharmacie Darou Salam), à environ 5 à 10 minutes de Keur Massar et Jaxaay.',
      },
      {
        q: 'Peut-on venir en urgence de nuit depuis Keur Massar ?',
        a: 'Oui, nos équipes assurent une permanence 24h/24 et 7j/7. Vous pouvez nous appeler avant votre départ au 33 817 73 17 ou 77 900 53 62.',
      },
      {
        q: 'Proposez-vous des consultations de pédiatrie et gynécologie pour les patients de Keur Massar ?',
        a: 'Oui, nous disposons de spécialistes en pédiatrie, gynécologie, suivi prénatal, cardiologie, diabétologie, ophtalmologie, ORL, urologie et kinésithérapie.',
      },
    ],
  },
  {
    slug: 'clinique-sangalkam',
    navLabel: 'Clinique Sangalkam',
    category: 'Zone locale',
    priority: '0.9',
    title: 'Clinique près de Sangalkam 24h/24 – Plateau Médical SOKHNA',
    description:
      'Plateau médical pluridisciplinaire 24h/24 près de Sangalkam, Bambilor et Niague (Almadies 2, Sortie 9). Consultations, radio, écho, labo et optique.',
    keywords:
      'clinique Sangalkam,centre médical Sangalkam,médecin Sangalkam,urgences Sangalkam,clinique Bambilor,clinique Niague,échographie Sangalkam,laboratoire Sangalkam,radiographie Sangalkam',
    h1: 'Clinique et plateau médical 24h/24 proche de Sangalkam',
    badge: 'Proximité Sangalkam · Bambilor · Niague · SEDIMA',
    intro:
      'Situé à quelques minutes de Sangalkam, Bambilor et Niague via le Rond-Point SEDIMA (Almadies 2, Sortie 9 péage), le Plateau Médical SOKHNA offre aux habitants du pôle Sangalkam un accès immédiat aux médecins spécialistes, à la radiologie, à l’échographie et au laboratoire 24h/24.',
    accessTitle: 'Accès direct depuis Sangalkam, Bambilor et Niague',
    accessDetails: [
      'Depuis Sangalkam centre, Bambilor ou la route du Lac Rose / Niague : descendez directement vers le Rond-Point SEDIMA et la Sortie 9 du péage à Almadies 2.',
      'Le centre est immédiatement repérable près de la station SHELL et de la Pharmacie Darou Salam.',
      'Un plateau technique complet à proximité directe pour éviter de devoir rejoindre Rufisque centre ou le Plateau à Dakar pour un scanner préparatoire, une radio, une écho ou un bilan sanguin.',
    ],
    highlights: [
      {
        title: 'Plateau Technique de Proximité',
        text: 'Radiographie numérique, échographie dirigée par des radiologues expérimentés et laboratoire d’analyses médicales accessibles tous les jours.',
      },
      {
        title: '18+ Spécialités Médicales',
        text: 'Cardiologie, gynécologie, pédiatrie, médecine générale, diabétologie, endocrinologie, gastro-entérologie, rhumatologie, ORL, urologie et kinésithérapie.',
      },
      {
        title: 'Disponibilité 24h/24 & Rendez-vous WhatsApp',
        text: 'Réservez votre créneau en ligne ou via WhatsApp au 77 900 53 62 avant de quitter Sangalkam ou Bambilor.',
      },
    ],
    nearbyZones: ['Sangalkam', 'Bambilor', 'Niague', 'Lac Rose', 'Rond-Point SEDIMA', 'Almadies 2'],
    faqs: [
      {
        q: 'Comment rejoindre le Plateau Médical SOKHNA depuis Sangalkam ?',
        a: 'Prenez la direction du Rond-Point SEDIMA et de la Sortie 9 du péage (Almadies 2). La clinique se trouve juste près de la station SHELL et de la Pharmacie Darou Salam.',
      },
      {
        q: 'Les habitants de Bambilor et Niague peuvent-ils faire leurs analyses et échographies sur place ?',
        a: 'Oui, le laboratoire de biologie médicale, la radiographie numérique et l’échographie sont ouverts tous les jours sans nécessiter de déplacement jusqu’au centre-ville de Dakar.',
      },
      {
        q: 'Comment prendre rendez-vous rapidement depuis Sangalkam ?',
        a: 'Vous pouvez réserver directement en ligne sur le site ou nous contacter par téléphone/WhatsApp au 77 900 53 62 ou au 33 817 73 17.',
      },
    ],
  },
  {
    slug: 'clinique-rufisque',
    navLabel: 'Clinique Rufisque',
    category: 'Zone locale',
    priority: '0.9',
    title: 'Clinique à Rufisque 24h/24 – Plateau Médical SOKHNA',
    description:
      'Clinique pluridisciplinaire 24h/24 à Rufisque (Almadies 2, Sortie 9 péage). Médecine générale, spécialistes, radiographie, échographie, labo et optique.',
    keywords:
      'clinique Rufisque,centre médical Rufisque,clinique 24h/24 Rufisque,urgences Rufisque,médecin Rufisque,cardiologue Rufisque,gynécologue Rufisque,pédiatre Rufisque,laboratoire Rufisque,radiographie Rufisque,Zac Mbao,Diamniadio',
    h1: 'Clinique pluridisciplinaire 24h/24 à Rufisque (Almadies 2)',
    badge: 'Département de Rufisque · Sortie 9 Péage · 24h/24',
    intro:
      'Référence médicale dans le département de Rufisque, le Plateau Médical SOKHNA accueille les patients de Rufisque Nord, Rufisque Est, Rufisque Ouest, Almadies 2, Zac Mbao, Bargny et Diamniadio dans un centre moderne ouvert 24h/24 et 7j/7.',
    accessTitle: 'Une localisation stratégique au cœur du pôle de Rufisque',
    accessDetails: [
      'Situé à Almadies 2, Sortie 9 de l’autoroute à péage, près de la station SHELL et de la Pharmacie Darou Salam, au carrefour de Rufisque, Keur Massar et Sangalkam.',
      'Accès fluide depuis Rufisque centre, Zac Mbao, Mbao, Bargny et le pôle urbain de Diamniadio.',
      'Prise en charge complète : consultations, soins d’urgence, bilans biologiques, imagerie médicale et lunetterie médicale sur un seul site.',
    ],
    highlights: [
      {
        title: 'Médecins Spécialistes à Rufisque',
        text: 'Plus de 18 services médicaux réunis : cardiologie, gynécologie, pédiatrie, ophtalmologie, diabétologie, gastro-entérologie, ORL, rhumatologie, urologie et kinésithérapie.',
      },
      {
        title: 'Diagnostic Rapide (Radio, Écho, Labo)',
        text: 'Un plateau d’imagerie (radiographie numérique et échographie) et un laboratoire d’analyses médicales pour des diagnostics rapides et fiables à Rufisque.',
      },
      {
        title: 'Boutique d’Optique Intégrée',
        text: 'PMS Optique accompagne votre prescription ophtalmologique avec un large choix de montures, verres correcteurs et devis gratuits.',
      },
    ],
    nearbyZones: ['Rufisque Nord', 'Rufisque Est', 'Rufisque Ouest', 'Almadies 2', 'Zac Mbao', 'Diamniadio'],
    faqs: [
      {
        q: 'Le Plateau Médical SOKHNA est-il situé dans le département de Rufisque ?',
        a: 'Oui, la clinique est implantée à Almadies 2, Sortie 9 du péage, près de la station SHELL et de la Pharmacie Darou Salam, à Rufisque (région de Dakar).',
      },
      {
        q: 'Quelles spécialités médicales sont disponibles à Rufisque au Plateau Médical SOKHNA ?',
        a: 'Nous proposons la médecine générale 24h/24, cardiologie, gynécologie, suivi prénatal, pédiatrie, ophtalmologie, diabétologie, endocrinologie, gastro-entérologie, ORL, rhumatologie, urologie, kinésithérapie, radiographie, échographie et biologie médicale.',
      },
      {
        q: 'Peut-on prendre rendez-vous en ligne pour une consultation à Rufisque ?',
        a: 'Oui, la prise de rendez-vous en ligne est disponible 24h/24 directement sur notre site ainsi que par appel au 33 817 73 17 ou WhatsApp au 77 900 53 62.',
      },
    ],
  },
  {
    slug: 'clinique-dakar',
    navLabel: 'Clinique Dakar (Sortie 9)',
    category: 'Zone locale',
    priority: '0.9',
    title: 'Clinique Pluridisciplinaire Dakar 24h/24 – PMS SOKHNA',
    description:
      'Plateau Médical SOKHNA à Dakar (Almadies 2, Rufisque, Sortie 9 péage) : 18+ spécialités, urgences 24h/24, radio, écho, laboratoire et optique médicale.',
    keywords:
      'clinique Dakar,centre médical Dakar,clinique pluridisciplinaire Dakar,clinique 24h/24 Dakar,rendez-vous médecin Dakar,cardiologue Dakar,radiologue Dakar,échographie Dakar,laboratoire analyses médicales Dakar,Sortie 9 péage Dakar',
    h1: 'Clinique pluridisciplinaire 24h/24 à Dakar (Sortie 9 Péage)',
    badge: 'Région de Dakar · Autoroute à Péage Sortie 9 · 24h/24',
    intro:
      'Directement relié à tout Dakar par la Sortie 9 de l’autoroute à péage (Almadies 2, Rufisque), le Plateau Médical SOKHNA réunit une équipe médicale d’excellence, un plateau d’imagerie et de biologie complet ainsi qu’une boutique d’optique médicale.',
    accessTitle: 'Accès rapide depuis Dakar via l’Autoroute à Péage (Sortie 9)',
    accessDetails: [
      'Depuis Dakar centre, Pikine, Guédiawaye, Parcelles Assainies, Thiaroye ou Diamniadio : empruntez l’autoroute à péage jusqu’à la Sortie 9 (Almadies 2 / SEDIMA).',
      'Repère direct à la sortie : près de la station SHELL et de la Pharmacie Darou Salam, Rufisque.',
      'Accueil 24h/24 et 7j/7 pour les consultations médicales, urgences, examens d’imagerie et bilans biologiques.',
    ],
    highlights: [
      {
        title: 'Fondé par Dr Moussa Gaye, Médecin Radiologue',
        text: 'Une vision exigeante de la médecine de proximité dans la région de Dakar, centrée sur l’écoute, la précision diagnostique et l’humanité.',
      },
      {
        title: 'Prise en Charge Globale 24h/24',
        text: 'Du dépistage préventif aux soins spécialisés (cardiologie, gynécologie, pédiatrie, diabétologie, ORL, ophtalmologie), tout votre parcours de soins est coordonné.',
      },
      {
        title: 'Imagerie, Biologie & Optique au Même Endroit',
        text: 'Évitez les multiples déplacements dans Dakar : réalisez consultations, radios, échographies, analyses sanguines et lunettes sur place.',
      },
    ],
    nearbyZones: ['Dakar', 'Almadies 2', 'Rufisque', 'Keur Massar', 'Sangalkam', 'Pikine', 'Diamniadio'],
    faqs: [
      {
        q: 'Comment accéder au Plateau Médical SOKHNA depuis Dakar ?',
        a: 'Par l’autoroute à péage, prenez directement la Sortie 9 vers Almadies 2 / Rond-Point SEDIMA (Rufisque). La clinique est située près de la station SHELL et de la Pharmacie Darou Salam.',
      },
      {
        q: 'Quels sont les horaires d’ouverture du Plateau Médical SOKHNA à Dakar ?',
        a: 'Le centre médical est ouvert 24 heures sur 24 et 7 jours sur 7, y compris la nuit et les jours fériés.',
      },
      {
        q: 'Quels sont les numéros pour joindre la clinique ?',
        a: 'Vous pouvez nous appeler au +221 33 817 73 17 ou au +221 77 900 53 62 (également disponible sur WhatsApp).',
      },
    ],
  },
  {
    slug: 'imagerie-radiographie-echographie-rufisque-dakar',
    navLabel: 'Radiographie & Échographie',
    category: 'Pôle médical',
    priority: '0.85',
    title: 'Radiographie & Échographie Rufisque, Keur Massar, Dakar',
    description:
      'Imagerie médicale au Plateau Médical SOKHNA (Almadies 2, Rufisque, près de Keur Massar & Sangalkam) : radiographie numérique et échographie rapide.',
    keywords:
      'radiographie Rufisque,échographie Rufisque,échographie Almadies 2,radiographie Keur Massar,échographie Keur Massar,radiographie Sangalkam,échographie Sangalkam,imagerie médicale Dakar,Dr Moussa Gaye radiologue',
    h1: 'Radiographie numérique et échographie à Almadies 2, Rufisque & Dakar',
    badge: 'Pôle Imagerie Médicale · Dr Moussa Gaye, Radiologue',
    intro:
      'Dirigé par le Dr Moussa Gaye, médecin radiologue et fondateur du Plateau Médical SOKHNA, notre pôle d’imagerie médicale à Almadies 2 (Sortie 9 péage, Rufisque) réalise vos radiographies numériques et échographies pour toute la zone de Rufisque, Keur Massar, Sangalkam et Dakar.',
    accessTitle: 'Examens d’imagerie rapides sans traverser tout Dakar',
    accessDetails: [
      'Radiographie numérique haute précision (thorax, rachis, membres, articulations, abdomen) avec résultats rapides.',
      'Échographie médicale complète : abdominale, pelvienne, obstétricale (suivi de grossesse), thyroïdienne, rénale et parties molles.',
      'Accès immédiat depuis Almadies 2, Rufisque, Keur Massar, Sangalkam, Bambilor et Diamniadio via la Sortie 9 du péage.',
    ],
    highlights: [
      {
        title: 'Radiographie Numérique Moderne',
        text: 'Images haute définition à faible dose pour un diagnostic orthopédique, pulmonaire ou traumatologique précis et immédiat.',
      },
      {
        title: 'Échographie Médicale & Grossesse',
        text: 'Échographies obstétricales, abdomino-pelviennes et spécialisées réalisées dans des conditions d’hygiène et de confort optimales.',
      },
      {
        title: 'Coordination avec nos Spécialistes',
        text: 'Vos résultats d’imagerie peuvent être interprétés immédiatement en lien avec nos médecins généralistes, gynécologues, cardiologues et rhumatologues.',
      },
    ],
    nearbyZones: ['Almadies 2', 'Rufisque', 'Keur Massar', 'Sangalkam', 'Zac Mbao', 'Dakar'],
    faqs: [
      {
        q: 'Faut-il prendre rendez-vous pour une radiographie ou une échographie à Almadies 2 ?',
        a: 'Vous pouvez venir directement pour les urgences ou réserver un créneau rapide en ligne / par téléphone au 33 817 73 17 ou 77 900 53 62 afin de réduire votre temps d’attente.',
      },
      {
        q: 'Faites-vous les échographies de grossesse près de Keur Massar et Sangalkam ?',
        a: 'Oui, nous réalisons le suivi échographique complet de grossesse ainsi que les consultations de gynécologie et suivi prénatal à Almadies 2 (Sortie 9 péage).',
      },
    ],
  },
  {
    slug: 'laboratoire-analyses-medicales-rufisque-keur-massar',
    navLabel: 'Laboratoire d’analyses',
    category: 'Pôle médical',
    priority: '0.85',
    title: 'Laboratoire Analyses Médicales Rufisque, Keur Massar, Dakar',
    description:
      'Laboratoire de biologie médicale à Almadies 2, Rufisque (près de Keur Massar & Sangalkam) : bilans sanguins, prélèvements et résultats rapides.',
    keywords:
      'laboratoire analyses médicales Rufisque,laboratoire Keur Massar,laboratoire Sangalkam,laboratoire Almadies 2,biologie médicale Dakar,prise de sang Rufisque,bilan sanguin Keur Massar',
    h1: 'Laboratoire d’analyses et biologie médicale — Rufisque, Keur Massar & Sangalkam',
    badge: 'Biologie Médicale · Prélèvements & Bilans Rapides',
    intro:
      'Le laboratoire de biologie médicale du Plateau Médical SOKHNA à Almadies 2 (Sortie 9 péage, Rufisque) assure vos prélèvements sanguins, bilans de santé, analyses prénatales et examens biologiques d’urgence pour les patients de Rufisque, Keur Massar, Sangalkam et Dakar.',
    accessTitle: 'Des analyses médicales fiables au plus près de chez vous',
    accessDetails: [
      'Prélèvements effectués dans des conditions d’asepsie rigoureuses par une équipe expérimentée, pour adultes et enfants.',
      'Bilans complets : hématologie, biochimie, glycémie et suivi diabétique, bilan lipidique, bilan rénal et hépatique, sérologies et bilan prénatal.',
      'Situé à Almadies 2 (près de la station SHELL et Pharmacie Darou Salam), facilement accessible à jeun tôt le matin depuis Rufisque, Keur Massar et Sangalkam.',
    ],
    highlights: [
      {
        title: 'Bilans de Santé & Prévention',
        text: 'Dépistage du diabète, cholestérol, hypertension, anémie et bilans complets annuels avec suivi immédiat par un médecin.',
      },
      {
        title: 'Suivi Prénatal & Pédiatrique',
        text: 'Tous les examens biologiques nécessaires au suivi de grossesse et à la santé des nourrissons et enfants.',
      },
      {
        title: 'Lien Direct avec le Plateau Médical',
        text: 'Vos résultats sont transmis rapidement pour adapter votre traitement sans délai avec nos spécialistes sur place.',
      },
    ],
    nearbyZones: ['Almadies 2', 'Rufisque', 'Keur Massar', 'Sangalkam', 'Jaxaay', 'Dakar'],
    faqs: [
      {
        q: 'Où faire une prise de sang tôt le matin près de Keur Massar, Sangalkam ou Rufisque ?',
        a: 'Au Plateau Médical SOKHNA à Almadies 2, Sortie 9 du péage, près de la station SHELL et de la Pharmacie Darou Salam. L’accueil est ouvert 24h/24 et 7j/7.',
      },
      {
        q: 'Puis-je venir avec une ordonnance d’un autre médecin pour mes analyses ?',
        a: 'Oui, notre laboratoire accepte les ordonnances externes ainsi que les prescriptions réalisées par les médecins de la clinique.',
      },
    ],
  },
  {
    slug: 'optique-lunetterie-almadies-2-rufisque-keur-massar',
    navLabel: 'PMS Optique & Lunetterie',
    category: 'Pôle optique',
    priority: '0.85',
    title: 'PMS Optique – Opticien Almadies 2, Rufisque, Keur Massar',
    description:
      'Opticien et lunetterie médicale PMS Optique à Almadies 2, Rufisque (près de Keur Massar & Sangalkam). Montures de marque, verres correcteurs et devis.',
    keywords:
      'opticien Rufisque,opticien Almadies 2,opticien Keur Massar,opticien Sangalkam,lunetterie médicale Dakar,lunettes de vue Rufisque,PMS Optique,verres correcteurs Almadies 2,ophtalmologue Rufisque',
    h1: 'PMS Optique — Opticien et lunetterie médicale à Almadies 2, Rufisque',
    badge: 'PMS Optique · Montures, Verres Correcteurs & Devis',
    intro:
      'Intégrée directement au Plateau Médical SOKHNA (Almadies 2, Sortie 9 péage, Rufisque), la boutique PMS Optique accompagne les patients de Rufisque, Keur Massar, Sangalkam et Dakar pour le choix de montures de marque, de verres correcteurs sur mesure et le suivi ophtalmologique.',
    accessTitle: 'Ophtalmologie et opticien réunis au même endroit',
    accessDetails: [
      'Consultez un spécialiste en ophtalmologie et faites réaliser immédiatement vos lunettes de vue sur place.',
      'Large sélection de montures optiques et solaires adaptées aux enfants, femmes et hommes, avec verres antireflets, anti-lumière bleue, photochromiques et progressifs.',
      'Envoyez votre ordonnance en ligne sur notre site pour recevoir un devis gratuit et rapide.',
    ],
    highlights: [
      {
        title: 'Verres Correcteurs Haute Précision',
        text: 'Unifocaux, progressifs, antireflets et filtres lumière bleue ajustés selon votre ordonnance ophtalmologique.',
      },
      {
        title: 'Montures Élégantes & Durables',
        text: 'Collection soigneusement sélectionnée de montures classiques, modernes et haute couture pour tous les budgets.',
      },
      {
        title: 'Devis Gratuit sur Ordonnance',
        text: 'Déposez votre ordonnance depuis votre téléphone via notre espace PMS Optique ou directement en boutique à Almadies 2.',
      },
    ],
    nearbyZones: ['Almadies 2', 'Rufisque', 'Keur Massar', 'Sangalkam', 'Bambilor', 'Dakar'],
    faqs: [
      {
        q: 'Puis-je obtenir un devis gratuit pour mes lunettes de vue chez PMS Optique ?',
        a: 'Oui, rendez-vous sur notre espace PMS Optique en ligne pour envoyer votre ordonnance ou passez directement à la clinique à Almadies 2, Sortie 9 péage, Rufisque.',
      },
      {
        q: 'Faites-vous aussi les examens de la vue avant d’acheter des lunettes ?',
        a: 'Oui, le Plateau Médical SOKHNA propose des consultations d’ophtalmologie sur place pour établir ou renouveler votre ordonnance.',
      },
    ],
  },
];

const LOCAL_SEO_PAGE_MAP = new Map(LOCAL_SEO_PAGES.map((p) => [p.slug, p]));

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildPageJsonLd(page, origin) {
  const cleanOrigin = origin || '';
  const pageUrl = `${cleanOrigin}/${page.slug}`;
  const homeUrl = `${cleanOrigin}/`;
  const logoUrl = `${cleanOrigin}/assets/pms/logo-square-512.png`;
  const imageUrl = `${cleanOrigin}/assets/pms/og-share.jpg`;

  const graph = [
    {
      '@type': ['MedicalClinic', 'LocalBusiness', 'Organization'],
      '@id': `${cleanOrigin}/#clinic`,
      name: CLINIC_PROFILE.name,
      alternateName: CLINIC_PROFILE.alternateNames,
      description: page.description,
      url: homeUrl,
      image: [
        {
          '@type': 'ImageObject',
          url: imageUrl,
          contentUrl: imageUrl,
          width: 1200,
          height: 630,
          caption: `${CLINIC_PROFILE.name} — ${page.h1}`,
        },
        {
          '@type': 'ImageObject',
          url: logoUrl,
          contentUrl: logoUrl,
          width: 512,
          height: 512,
          caption: 'Logo officiel du Plateau Médical SOKHNA',
        },
      ],
      logo: {
        '@type': 'ImageObject',
        '@id': `${cleanOrigin}/#logo`,
        url: logoUrl,
        contentUrl: logoUrl,
        width: 512,
        height: 512,
        caption: 'Logo officiel du Plateau Médical SOKHNA',
      },
      founder: {
        '@type': 'Person',
        name: CLINIC_PROFILE.founderName,
        jobTitle: 'Médecin radiologue',
      },
      telephone: [CLINIC_PROFILE.phone1E164, CLINIC_PROFILE.phone2E164],
      email: CLINIC_PROFILE.email,
      priceRange: '$',
      currenciesAccepted: 'XOF',
      isAcceptingNewPatients: true,
      hasMap: CLINIC_PROFILE.mapsCidUrl,
      address: {
        '@type': 'PostalAddress',
        streetAddress: CLINIC_PROFILE.streetAddress,
        addressLocality: CLINIC_PROFILE.locality,
        addressRegion: CLINIC_PROFILE.region,
        addressCountry: CLINIC_PROFILE.country,
      },
      geo: {
        '@type': 'GeoCoordinates',
        latitude: CLINIC_PROFILE.latitude,
        longitude: CLINIC_PROFILE.longitude,
      },
      openingHoursSpecification: [
        {
          '@type': 'OpeningHoursSpecification',
          dayOfWeek: [
            'Monday',
            'Tuesday',
            'Wednesday',
            'Thursday',
            'Friday',
            'Saturday',
            'Sunday',
          ],
          opens: '00:00',
          closes: '23:59',
        },
      ],
      areaServed: SERVICE_AREAS_SCHEMA,
      sameAs: CLINIC_PROFILE.socials,
    },
    {
      '@type': 'WebPage',
      '@id': `${pageUrl}#webpage`,
      url: pageUrl,
      name: page.title,
      description: page.description,
      inLanguage: 'fr-SN',
      isPartOf: { '@id': `${cleanOrigin}/#website` },
      about: { '@id': `${cleanOrigin}/#clinic` },
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${pageUrl}#breadcrumb`,
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Accueil — Plateau Médical SOKHNA',
          item: homeUrl,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: page.navLabel,
          item: pageUrl,
        },
      ],
    },
    {
      '@type': 'FAQPage',
      '@id': `${pageUrl}#faq`,
      mainEntity: page.faqs.map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.a,
        },
      })),
    },
  ];

  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(
    /</g,
    '\\u003c',
  );
}

function renderLocalSeoPageHtml(page, siteUrl = '', options = {}) {
  const origin = String(siteUrl || '').replace(/\/+$/, '');
  const canonicalUrl = origin ? `${origin}/${page.slug}` : '';
  const ogImageUrl = origin ? `${origin}/assets/pms/og-share.jpg` : '/assets/pms/og-share.jpg';
  const logoImageUrl = origin
    ? `${origin}/assets/pms/logo-square-512.png`
    : '/assets/pms/logo-square-512.png';
  const verificationCode = String(options.googleSiteVerification || '').trim();
  const verificationMeta =
    /^[a-zA-Z0-9_-]{10,128}$/.test(verificationCode)
      ? `<meta name="google-site-verification" content="${escapeHtml(verificationCode)}"/>`
      : '';

  const canonicalBlock = canonicalUrl
    ? `<link rel="canonical" href="${escapeHtml(canonicalUrl)}"/>` +
      `<link rel="alternate" hreflang="fr-SN" href="${escapeHtml(canonicalUrl)}"/>` +
      `<link rel="alternate" hreflang="x-default" href="${escapeHtml(canonicalUrl)}"/>` +
      `<meta property="og:url" content="${escapeHtml(canonicalUrl)}"/>`
    : '';

  const otherPages = LOCAL_SEO_PAGES.filter((p) => p.slug !== page.slug);
  const jsonLd = buildPageJsonLd(page, origin || '__PMS_SITE_ORIGIN__');

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <link rel="icon" href="${escapeHtml(origin)}/favicon.ico" sizes="48x48"/>
  <link rel="shortcut icon" href="${escapeHtml(origin)}/favicon.ico"/>
  <link rel="icon" type="image/png" sizes="48x48" href="${escapeHtml(origin)}/assets/pms/favicon-48x48.png"/>
  <link rel="icon" type="image/png" sizes="96x96" href="${escapeHtml(origin)}/assets/pms/favicon-96x96.png"/>
  <link rel="icon" type="image/png" sizes="144x144" href="${escapeHtml(origin)}/assets/pms/favicon-144x144.png"/>
  <link rel="icon" type="image/png" sizes="192x192" href="${escapeHtml(origin)}/assets/pms/favicon-192x192.png"/>
  <link rel="icon" type="image/png" sizes="512x512" href="${escapeHtml(origin)}/assets/pms/logo-square-512.png"/>
  <link rel="apple-touch-icon" sizes="180x180" href="${escapeHtml(origin)}/assets/pms/apple-touch-icon.png"/>
  <meta name="theme-color" content="#0e2a4a"/>
  <title>${escapeHtml(page.title)}</title>
  <meta name="description" content="${escapeHtml(page.description)}"/>
  <meta name="keywords" content="${escapeHtml(page.keywords)}"/>
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"/>
  <meta name="author" content="${escapeHtml(CLINIC_PROFILE.name)}"/>
  <meta name="language" content="fr-SN"/>
  <meta name="geo.region" content="SN-DK"/>
  <meta name="geo.placename" content="Almadies 2, Rufisque, Keur Massar, Sangalkam, Dakar, Sénégal"/>
  <meta name="geo.position" content="${CLINIC_PROFILE.latitude};${CLINIC_PROFILE.longitude}"/>
  <meta name="ICBM" content="${CLINIC_PROFILE.latitude}, ${CLINIC_PROFILE.longitude}"/>
  ${canonicalBlock}
  ${verificationMeta}
  <meta property="og:type" content="website"/>
  <meta property="og:locale" content="fr_SN"/>
  <meta property="og:site_name" content="${escapeHtml(CLINIC_PROFILE.name)}"/>
  <meta property="og:title" content="${escapeHtml(page.title)}"/>
  <meta property="og:description" content="${escapeHtml(page.description)}"/>
  <meta property="og:image" content="${escapeHtml(ogImageUrl)}"/>
  <meta property="og:image:type" content="image/jpeg"/>
  <meta property="og:image:width" content="1200"/>
  <meta property="og:image:height" content="630"/>
  <meta property="og:image:alt" content="${escapeHtml(page.h1)}"/>
  <meta property="og:image" content="${escapeHtml(logoImageUrl)}"/>
  <meta property="og:image:type" content="image/png"/>
  <meta property="og:image:width" content="512"/>
  <meta property="og:image:height" content="512"/>
  <meta name="twitter:card" content="summary_large_image"/>
  <meta name="twitter:title" content="${escapeHtml(page.title)}"/>
  <meta name="twitter:description" content="${escapeHtml(page.description)}"/>
  <meta name="twitter:image" content="${escapeHtml(ogImageUrl)}"/>
  <link rel="manifest" href="/assets/manifest.webmanifest"/>
  <script type="application/ld+json" id="pms-local-structured-data">${jsonLd}</script>
  <script>(function(){try{var o=window.location.origin;if(!o||o==="null")return;var p=window.location.pathname||"/";var u=o+p;if(!document.querySelector("link[rel=canonical]")){var c=document.createElement("link");c.rel="canonical";c.href=u;document.head.appendChild(c);}if(!document.querySelector("meta[property='og:url']")){var m=document.createElement("meta");m.setAttribute("property","og:url");m.content=u;document.head.appendChild(m);}var ld=document.getElementById("pms-local-structured-data");if(ld&&ld.textContent&&ld.textContent.indexOf("__PMS_SITE_ORIGIN__")!==-1){ld.textContent=ld.textContent.replace(/__PMS_SITE_ORIGIN__/g,o);}}catch(e){}})();</script>
  <style>
    :root {
      --navy: #0e2a4a;
      --navy-dark: #091a30;
      --red: #b91c1c;
      --red-dark: #991b1b;
      --gold: #d4a843;
      --surface: #f7f9fc;
      --border: #e2e8f0;
      --ink: #0f172a;
      --muted: #475569;
    }
    *, *::before, *::after { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      font-family: 'Poppins', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      color: var(--ink);
      background: #ffffff;
      line-height: 1.6;
      -webkit-font-smoothing: antialiased;
    }
    a { color: inherit; }
    .container { width: 100%; max-width: 1160px; margin: 0 auto; padding: 0 20px; }
    .site-header {
      position: sticky; top: 0; z-index: 40;
      background: rgba(255, 255, 255, 0.96);
      backdrop-filter: blur(10px);
      border-bottom: 1px solid var(--border);
    }
    .header-inner {
      display: flex; align-items: center; justify-content: space-between;
      gap: 16px; min-height: 82px;
    }
    .brand {
      display: inline-flex; align-items: center; gap: 12px;
      text-decoration: none; min-width: 0;
    }
    .brand img {
      width: auto; height: 64px;
      object-fit: contain; flex-shrink: 0;
    }
    .brand-title { display: block; font-weight: 800; font-size: 15px; color: var(--navy); line-height: 1.2; }
    .brand-title span { color: var(--red); }
    .brand-sub { display: block; font-size: 11px; color: var(--muted); }
    .header-nav { display: flex; align-items: center; gap: 18px; }
    .header-nav a.nav-link {
      font-size: 14px; font-weight: 600; color: var(--navy); text-decoration: none;
    }
    .header-nav a.nav-link:hover { color: var(--red); }
    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      font-weight: 700; font-size: 14px; text-decoration: none; white-space: nowrap; flex-shrink: 0;
      border-radius: 999px; padding: 12px 22px; transition: transform 0.2s, background 0.2s, border-color 0.2s;
      cursor: pointer; border: 2px solid transparent;
    }
    .btn:hover { transform: translateY(-1px); }
    .btn-red { background: var(--red); color: #fff; box-shadow: 0 10px 24px rgba(185, 28, 28, 0.26); }
    .btn-red:hover { background: var(--red-dark); }
    .btn-white { background: #fff; color: var(--red); }
    .btn-white:hover { background: #f8fafc; }
    .btn-outline-light { border-color: rgba(255,255,255,0.45); color: #fff; background: rgba(255,255,255,0.06); }
    .btn-outline-light:hover { border-color: var(--gold); color: var(--gold); }
    .btn-navy { background: var(--navy); color: #fff; }
    .btn-navy:hover { background: var(--navy-dark); }
    .hero {
      background: linear-gradient(135deg, var(--navy-dark) 0%, var(--navy) 55%, #163b66 100%);
      color: #fff; padding: 48px 0 64px; position: relative; overflow: hidden;
    }
    .breadcrumb {
      display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
      font-size: 13px; color: rgba(255,255,255,0.72); margin-bottom: 20px;
    }
    .breadcrumb a { color: rgba(255,255,255,0.86); text-decoration: none; }
    .breadcrumb a:hover { color: var(--gold); text-decoration: underline; }
    .hero-eyebrow {
      display: inline-block; font-size: 12px; font-weight: 700; letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--gold); margin-bottom: 12px;
    }
    .hero h1 {
      margin: 0; font-size: clamp(28px, 4vw, 46px); font-weight: 800; line-height: 1.14;
      max-width: 860px; letter-spacing: -0.02em;
    }
    .hero-intro {
      margin: 18px 0 0; max-width: 740px; font-size: 16px; color: rgba(255,255,255,0.86);
    }
    .hero-actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 28px; }
    .hero-meta {
      display: flex; flex-wrap: wrap; gap: 18px 28px;
      margin-top: 28px; padding-top: 22px; border-top: 1px solid rgba(255,255,255,0.14);
      font-size: 14px; color: rgba(255,255,255,0.9);
    }
    .hero-meta strong { color: var(--gold); }
    .section { padding: 56px 0; }
    .section-alt { background: var(--surface); border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
    .section-eyebrow {
      font-size: 12px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase;
      color: var(--red); margin: 0 0 8px;
    }
    .section h2 {
      margin: 0 0 14px; font-size: clamp(22px, 3vw, 32px); font-weight: 800;
      color: var(--navy); line-height: 1.2;
    }
    .cards-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; margin-top: 24px; }
    .card {
      background: #fff; border: 1px solid var(--border); border-radius: 16px;
      padding: 24px; box-shadow: 0 4px 18px rgba(14, 42, 74, 0.04);
    }
    .card h3 { margin: 0 0 10px; font-size: 18px; color: var(--navy); }
    .card p { margin: 0; font-size: 14.5px; color: var(--muted); }
    .split { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr); gap: 32px; align-items: start; }
    .checklist { list-style: none; padding: 0; margin: 18px 0 0; display: grid; gap: 12px; }
    .checklist li {
      position: relative; padding-left: 26px; font-size: 15px; color: var(--ink);
    }
    .checklist li::before {
      content: "✓"; position: absolute; left: 0; top: 0;
      color: var(--red); font-weight: 800;
    }
    .map-frame {
      width: 100%; height: 360px; border: 1px solid var(--border);
      border-radius: 16px; overflow: hidden; background: #e2e8f0;
      box-shadow: 0 8px 28px rgba(14, 42, 74, 0.08);
    }
    .map-frame iframe { width: 100%; height: 100%; border: 0; display: block; }
    .address-box {
      margin-top: 16px; padding: 18px 20px; background: #fff;
      border: 1px solid var(--border); border-left: 4px solid var(--red); border-radius: 12px;
      font-size: 14.5px;
    }
    .address-box strong { color: var(--navy); display: block; margin-bottom: 4px; }
    .specialties-grid {
      display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
      gap: 12px; margin-top: 22px;
    }
    .specialty-item {
      background: #fff; border: 1px solid var(--border); border-radius: 12px;
      padding: 13px 16px; font-size: 14px; font-weight: 600; color: var(--navy);
      display: flex; align-items: center; gap: 10px;
    }
    .specialty-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--red); flex-shrink: 0; }
    .faq-list { display: grid; gap: 12px; margin-top: 22px; }
    details.faq-item {
      background: #fff; border: 1px solid var(--border); border-radius: 14px;
      padding: 18px 20px;
    }
    details.faq-item summary {
      cursor: pointer; font-weight: 700; font-size: 16px; color: var(--navy);
      list-style: none; display: flex; justify-content: space-between; gap: 12px; align-items: center;
    }
    details.faq-item summary::-webkit-details-marker { display: none; }
    details.faq-item summary::after { content: "+"; font-size: 20px; color: var(--red); font-weight: 700; }
    details.faq-item[open] summary::after { content: "−"; }
    details.faq-item p { margin: 12px 0 0; font-size: 14.5px; color: var(--muted); }
    .zones-grid {
      display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
      gap: 12px; margin-top: 20px;
    }
    .zone-link {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      padding: 14px 16px; background: #fff; border: 1px solid var(--border);
      border-radius: 12px; text-decoration: none; font-size: 14px; font-weight: 600; color: var(--navy);
      transition: border-color 0.2s, color 0.2s;
    }
    .zone-link:hover { border-color: var(--red); color: var(--red); }
    .site-footer {
      background: var(--navy-dark); color: rgba(255,255,255,0.78);
      border-top: 4px solid var(--red); padding: 40px 0 28px; font-size: 14px;
    }
    .footer-top {
      display: flex; flex-wrap: wrap; justify-content: space-between; gap: 24px;
      padding-bottom: 24px; border-bottom: 1px solid rgba(255,255,255,0.12);
    }
    .footer-bottom {
      margin-top: 20px; font-size: 12.5px; color: rgba(255,255,255,0.58);
      display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px;
    }
    @media (max-width: 900px) {
      .cards-3, .split { grid-template-columns: 1fr; }
      .header-nav a.nav-link { display: none; }
    }
    @media (max-width: 640px) {
      .container { padding: 0 16px; }
      .header-inner { min-height: 70px; gap: 10px; }
      .brand img { width: auto; height: 52px; }
      .brand-title { font-size: 14px; }
      .brand-sub { font-size: 10.5px; }
      .header-nav .btn { padding: 9px 14px; font-size: 12.5px; }
    }
  </style>
</head>
<body>
  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="/">
        <img src="/assets/pms/logo.webp" alt="Logo du Plateau Médical SOKHNA" width="52" height="64"/>
        <span>
          <span class="brand-title">Plateau Médical <span>SOKHNA</span></span>
          <span class="brand-sub">Almadies 2 · Rufisque · Dakar — 24h/24</span>
        </span>
      </a>
      <nav class="header-nav" aria-label="Navigation principale">
        <a class="nav-link" href="/">Accueil</a>
        <a class="nav-link" href="/#services">Spécialités</a>
        <a class="nav-link" href="/#optique">PMS Optique</a>
        <a class="nav-link" href="/#contact">Contact</a>
        <a class="btn btn-red" href="/#rdv">Prendre RDV</a>
      </nav>
    </div>
  </header>

  <main>
    <section class="hero">
      <div class="container">
        <nav class="breadcrumb" aria-label="Fil d’Ariane">
          <a href="/">Accueil</a>
          <span aria-hidden="true">/</span>
          <span>${escapeHtml(page.navLabel)}</span>
        </nav>
        <div class="hero-eyebrow">${escapeHtml(page.badge)}</div>
        <h1>${escapeHtml(page.h1)}</h1>
        <p class="hero-intro">${escapeHtml(page.intro)}</p>
        <div class="hero-actions">
          <a class="btn btn-white" href="/#rdv">Prendre rendez-vous en ligne</a>
          <a class="btn btn-outline-light" href="${escapeHtml(CLINIC_PROFILE.mapsShortUrl)}" target="_blank" rel="noopener noreferrer">Itinéraire Google Maps</a>
          <a class="btn btn-outline-light" href="${escapeHtml(CLINIC_PROFILE.whatsappUrl)}" target="_blank" rel="noopener noreferrer">WhatsApp : ${escapeHtml(CLINIC_PROFILE.phone2Display)}</a>
        </div>
        <div class="hero-meta">
          <span><strong>Horaires :</strong> Ouvert 24h/24 — 7j/7</span>
          <span><strong>Téléphone :</strong> <a href="tel:${escapeHtml(CLINIC_PROFILE.phone1E164)}">${escapeHtml(CLINIC_PROFILE.phone1Display)}</a> / <a href="tel:${escapeHtml(CLINIC_PROFILE.phone2E164)}">${escapeHtml(CLINIC_PROFILE.phone2Display)}</a></span>
          <span><strong>Adresse :</strong> Almadies 2, Sortie 9 péage, Rufisque, Dakar</span>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <p class="section-eyebrow">Pourquoi choisir Plateau Médical SOKHNA</p>
        <h2>Des soins complets et rapides à proximité de chez vous</h2>
        <div class="cards-3">
          ${page.highlights
            .map(
              (h) => `
          <article class="card">
            <h3>${escapeHtml(h.title)}</h3>
            <p>${escapeHtml(h.text)}</p>
          </article>`,
            )
            .join('')}
        </div>
      </div>
    </section>

    <section class="section section-alt">
      <div class="container split">
        <div>
          <p class="section-eyebrow">Accès & Localisation Google Maps</p>
          <h2>${escapeHtml(page.accessTitle)}</h2>
          <ul class="checklist">
            ${page.accessDetails.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}
          </ul>
          <div class="address-box">
            <strong>${escapeHtml(CLINIC_PROFILE.name)}</strong>
            ${escapeHtml(CLINIC_PROFILE.streetAddress)}, ${escapeHtml(CLINIC_PROFILE.locality)}, ${escapeHtml(CLINIC_PROFILE.region)}, ${escapeHtml(CLINIC_PROFILE.countryLabel)}<br/>
            Zones desservies : ${escapeHtml(page.nearbyZones.join(' · '))}
          </div>
          <div class="hero-actions" style="margin-top:20px;">
            <a class="btn btn-navy" href="${escapeHtml(CLINIC_PROFILE.mapsShortUrl)}" target="_blank" rel="noopener noreferrer">Ouvrir dans Google Maps</a>
            <a class="btn btn-red" href="tel:${escapeHtml(CLINIC_PROFILE.phone1E164)}">Appeler le ${escapeHtml(CLINIC_PROFILE.phone1Display)}</a>
          </div>
        </div>
        <div>
          <div class="map-frame">
            <iframe
              title="Carte Google Maps du Plateau Médical SOKHNA à Almadies 2, Rufisque, Dakar"
              src="${escapeHtml(CLINIC_PROFILE.mapsEmbedUrl)}"
              loading="lazy"
              referrerpolicy="no-referrer-when-downgrade"
              allowfullscreen
            ></iframe>
          </div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <p class="section-eyebrow">Plateau technique & spécialités</p>
        <h2>18+ services médicaux, imagerie, laboratoire et optique</h2>
        <p style="color:var(--muted);max-width:760px;margin:0;">
          Sous l’impulsion du ${escapeHtml(CLINIC_PROFILE.founderName)} (${escapeHtml(CLINIC_PROFILE.founderTitle)}), le Plateau Médical SOKHNA réunit l’ensemble des consultations et examens essentiels pour les familles de Dakar, Rufisque, Almadies 2, Keur Massar et Sangalkam.
        </p>
        <div class="specialties-grid">
          ${ALL_SPECIALTIES.map(
            (s) =>
              `<div class="specialty-item"><span class="specialty-dot" aria-hidden="true"></span><span>${escapeHtml(s)}</span></div>`,
          ).join('')}
        </div>
        <div class="hero-actions" style="margin-top:26px;">
          <a class="btn btn-red" href="/#rdv">Réserver une consultation</a>
          <a class="btn btn-navy" href="/#optique">Demander un devis PMS Optique</a>
        </div>
      </div>
    </section>

    <section class="section section-alt">
      <div class="container">
        <p class="section-eyebrow">Questions fréquentes</p>
        <h2>Informations pratiques pour les patients</h2>
        <div class="faq-list">
          ${page.faqs
            .map(
              (f, idx) => `
          <details class="faq-item"${idx === 0 ? ' open' : ''}>
            <summary>${escapeHtml(f.q)}</summary>
            <p>${escapeHtml(f.a)}</p>
          </details>`,
            )
            .join('')}
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <p class="section-eyebrow">Couverture médicale Grand Dakar & Rufisque</p>
        <h2>Autres zones desservies et pôles spécialisés</h2>
        <div class="zones-grid">
          <a class="zone-link" href="/"><span>Accueil — Plateau Médical SOKHNA</span><span aria-hidden="true">→</span></a>
          ${otherPages
            .map(
              (p) =>
                `<a class="zone-link" href="/${escapeHtml(p.slug)}"><span>${escapeHtml(p.navLabel)}</span><span aria-hidden="true">→</span></a>`,
            )
            .join('')}
        </div>
      </div>
    </section>
  </main>

  <footer class="site-footer">
    <div class="container">
      <div class="footer-top">
        <div>
          <strong style="color:#fff;font-size:16px;">${escapeHtml(CLINIC_PROFILE.name)}</strong><br/>
          <span>${escapeHtml(CLINIC_PROFILE.streetAddress)}, Rufisque, Dakar, Sénégal</span>
        </div>
        <div>
          <strong style="color:#fff;">Contact & Urgences 24h/24</strong><br/>
          <a href="tel:${escapeHtml(CLINIC_PROFILE.phone1E164)}">${escapeHtml(CLINIC_PROFILE.phone1Display)}</a> ·
          <a href="tel:${escapeHtml(CLINIC_PROFILE.phone2E164)}">${escapeHtml(CLINIC_PROFILE.phone2Display)}</a> ·
          <a href="mailto:${escapeHtml(CLINIC_PROFILE.email)}">${escapeHtml(CLINIC_PROFILE.email)}</a>
        </div>
      </div>
      <div class="footer-bottom">
        <span>© 2026 Plateau Médical SOKHNA — Clinique pluridisciplinaire 24h/24</span>
        <span>Almadies 2 · Rufisque · Keur Massar · Sangalkam · Dakar</span>
      </div>
    </div>
  </footer>
</body>
</html>`;
}

module.exports = {
  CLINIC_PROFILE,
  ALL_SPECIALTIES,
  SERVICE_AREAS_SCHEMA,
  LOCAL_SEO_PAGES,
  LOCAL_SEO_PAGE_MAP,
  renderLocalSeoPageHtml,
};
