import MISSIONS from './donnees/killer.json';

/* ════════════════════════════════════════════════════════════════════
   KILLER — logique (semaines, tirage)
   ──────────────────────────────────────────────────────────────────
   • DATE_DEBUT = premier jour de la semaine n°0 (jour du 1er tirage).
     Un nouveau tirage devient possible tous les DUREE jours à partir
     de cette date. À fixer UNE FOIS avant de commencer à jouer.
   • Le tirage d'une semaine est enregistré dans Dexie (table
     `killerSemaines`, clé = numéro de semaine) : il reste le même
     tant que la semaine dure, même si on ferme l'app.
   • Une mission tirée ne ressort plus les semaines suivantes. Une carte
     remplacée avec « Repiocher » retourne dans le sac.
   • Missions dans ./donnees/killer.json (schéma : id, famille, texte,
     points de 1 à 3).
   ════════════════════════════════════════════════════════════════════ */

export const DATE_DEBUT = '2027-05-01';
export const DUREE = 7;
export const PAR_JOUEUR = 2;

export const JOUEURS = [
  { id: 'martin', nom: 'Martin', couleur: 'bg-joueur-martin' },
  { id: 'chryseis', nom: 'Chryséis', couleur: 'bg-joueur-chryseis' },
];

// Mêmes couleurs que les cartes imprimées
export const COULEUR_FAMILLE = {
  'Paroles': '#B5552B',
  'Gestes': '#C08321',
  'À table': '#8C2F39',
  'Photo': '#2E6F8E',
  'Objets': '#6B7A3A',
  'Van': '#6E4B33',
  'Nature': '#3F7D5C',
};

const PAR_ID = new Map(MISSIONS.map((m) => [m.id, m]));

export function mission(id) {
  return PAR_ID.get(id) ?? null;
}

export const NB_MISSIONS = MISSIONS.length;

// ─── Semaines ─────────────────────────────────────────────────────────
// Calcul sur la date LOCALE (comme pour le Wordle) : la semaine change
// à minuit chez toi.
function numeroJour(date) {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
}

const [A, M, J] = DATE_DEBUT.split('-').map(Number);
const JOUR_ZERO = numeroJour(new Date(A, M - 1, J));

/** Numéro de la semaine en cours (négatif avant DATE_DEBUT). */
export function semaineActuelle() {
  return Math.floor((numeroJour(new Date()) - JOUR_ZERO) / DUREE);
}

export function debutSemaine(n) {
  return new Date(A, M - 1, J + n * DUREE);
}

export function finSemaine(n) {
  return new Date(A, M - 1, J + n * DUREE + DUREE - 1);
}

/** Nombre de jours entre aujourd'hui et le début de la semaine n. */
export function joursAvant(n) {
  return numeroJour(debutSemaine(n)) - numeroJour(new Date());
}

export function formaterDate(date, options = { weekday: 'long', day: 'numeric', month: 'long' }) {
  return date.toLocaleDateString('fr-FR', options);
}

export function dansCombien(jours) {
  if (jours <= 0) return 'aujourd’hui';
  if (jours === 1) return 'demain';
  return `dans ${jours} jours`;
}

// ─── Tirage ───────────────────────────────────────────────────────────
/**
 * Tire `nombre` missions au hasard parmi celles qui ne sont pas déjà
 * sorties. Si le sac est presque vide, on repart de toutes les
 * missions (sauf `interdites`, typiquement les cartes de la semaine).
 */
export function tirerAuHasard(dejaSorties, nombre, interdites = new Set()) {
  let sac = MISSIONS.map((m) => m.id).filter((id) => !dejaSorties.has(id) && !interdites.has(id));
  if (sac.length < nombre) {
    sac = MISSIONS.map((m) => m.id).filter((id) => !interdites.has(id));
  }
  // Mélange de Fisher-Yates partiel
  for (let i = 0; i < nombre && i < sac.length; i++) {
    const j = i + Math.floor(Math.random() * (sac.length - i));
    [sac[i], sac[j]] = [sac[j], sac[i]];
  }
  return sac.slice(0, nombre);
}

/** Ids de toutes les missions présentes dans les tirages enregistrés. */
export function missionsSorties(semaines) {
  return new Set(semaines.flatMap((s) => s.cartes.map((c) => c.id)));
}
