export const FR = {
  appTitle: 'Cellule Conductimétrique 3D',
  navOverview: 'Vue Globale',
  navCycle: 'Période T (0 → T)',
  navFactors: 'Facteurs (S, L, c)',
  navSpecies: 'NaCl vs NaOH',
  headerResetAction: 'Réinitialiser',

  hideControls: 'Masquer le panneau',
  showControls: 'Afficher les contrôles',
  play: 'Lecture',
  pause: 'Pause',
  slowMotion: 'Ralenti',
  freezeFirstHalf: 'Figer [0 → T/2]',
  freezeSecondHalf: 'Figer [T/2 → T]',

  tabElectrolysis: 'Fréquence & Répulsion (0 → T)',
  tabGeometry: 'Expérience 1 (S, L, c)',
  tabSpecies: 'Expérience 2 (Ions)',
  tabTheory: 'Principe Physique',

  statusElectrolysisActive:
    'Électrolyse active (DC) : polarité fixe, les ions percutent les plaques (bulles)',
  statusElectrolysisPartial:
    'Électrolyse partielle : fréquence trop basse, répulsion trop tardive',
  statusElectrolysisAvoided:
    'Électrolyse évitée (GBF) : inversion rapide → répulsion des ions avant réaction',

  halfPeriodFirstLabel: '[0 → T/2] Plaque G (+) · Plaque D (−)',
  halfPeriodSecondLabel: '[T/2 → T] Inversion : Plaque G (−) · Plaque D (+)',
  dcContinuousLabel: 'DC : Plaque G (+) fixe · Plaque D (−) fixe',

  ionDirectionFirst:
    'Anions (−) → G (+), repoussés par D (−)  |  Na⁺ (+) → D (−), repoussés par G (+)',
  ionDirectionSecond:
    'Inversion GBF : G (−) repousse les anions (−) → D (+)  |  D (+) repousse Na⁺ (+) → G (−)',
  ionDirectionDc:
    'Aucune inversion : les ions atteignent les plaques → Électrolyse',

  repulsionMomentTag: 'INVERSION GBF : RÉPULSION !',

  metricVoltage: 'Tension U',
  metricCurrent: 'Intensité I',
  metricConductance: 'Conductance G = I/U',
  metricResistance: 'Résistance R = U/I',
  metricPeriod: 'Période T = 1/f',
  metricHalfPeriod: 'Demi-période T/2',

  oscilloscopeTitle: 'Signal u(t) sur [0 → T/2 → T] avec inversion et répulsion',

  modeLabel: 'Alimentation de la cellule',
  modeAcGbf: 'GBF Sinusoïdal (AC)',
  modeDc: 'Courant Continu (DC)',
  frequencyLabel: 'Fréquence f (contrôle T = 1/f)',
  frequencyHintLow: 'Basse fréquence : les ions s’approchent puis sont repoussés à T/2',
  frequencyHintGbf:
    'Haute fréquence GBF : inversion ultra-rapide → répulsion immédiate au centre',
  amplitudeLabel: 'Amplitude Umax',

  cameraLabel: 'Vue 3D',
  camOverview: 'Montage complet',
  camPlates: 'Zoom Ions & Plaques',
  camTop: 'Vue de dessus',
  fieldLinesLabel: 'Vecteurs E',
  ionTrailsLabel: 'Trajectoires',
  labels3dLabel: 'Légendes 3D',

  distanceLabel: 'Distance entre plaques (L)',
  surfaceLabel: 'Surface immergée (S)',
  concentrationLabel: 'Concentration molaire (c)',
  geometryRuleNote:
    'La conductance G augmente avec la surface immergée S et la concentration c, et diminue lorsque la distance L augmente : G = σ · S / L.',

  solutionLabel: 'Solution électrolytique',
  solNaCl: 'Chlorure de sodium (Na⁺ + Cl⁻)',
  solNaOH: 'Hydroxyde de sodium (Na⁺ + HO⁻)',
  equalConcPreset: 'Appliquer Expérience 2 : c = 5 mmol/L',
  speciesComparisonNote:
    'À concentration égale, NaOH conduit mieux que NaCl car la conductivité molaire ionique de HO⁻ (19,8 mS·m²/mol) est bien supérieure à celle de Cl⁻ (7,63 mS·m²/mol).',
  cationLabel: 'Cation Na⁺',
  anionLabel: 'Anion',

  theoryTitle1: '1. Attraction et répulsion électrostatique',
  theoryBody1:
    'Sur [0 → T/2], les anions (−) migrent vers la plaque positive (+) et les cations Na⁺ (+) vers la plaque négative (−). Les charges de même signe se repoussent.',
  theoryTitle2: '2. Pourquoi l’inversion du GBF repousse-t-elle les ions ?',
  theoryBody2:
    'À t = T/2, le GBF inverse la polarité : la plaque (+) devient (−) et la plaque (−) devient (+). Les anions arrivés près de l’ex-plaque (+) se retrouvent face à une plaque (−) qui les repousse aussitôt en sens inverse !',
  theoryTitle3: '3. Rôle de la fréquence f du GBF',
  theoryBody3:
    'En augmentant la fréquence f, la demi-période T/2 = 1/(2f) devient très courte : la polarité s’inverse et repousse les ions bien avant qu’ils ne touchent les plaques, empêchant ainsi toute électrolyse.',
  theoryTitle4: '4. Mesure de la conductance G',
  theoryBody4:
    'Sans électrolyse, la solution entre les plaques se comporte comme un conducteur ohmique pur : R = U / I et G = 1 / R = I / U (en siemens S).',

  legendCation: 'Na⁺ (+)',
  legendAnionCl: 'Cl⁻ (−)',
  legendAnionHO: 'HO⁻ (− rapide)',
  legendGas: 'Bulles de gaz (Électrolyse)',
} as const;
