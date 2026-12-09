import DONNEES from './donnees/alchimie.json';

/* ════════════════════════════════════════════════════════════════════
   ALCHIMIE ANDINE — logique (recettes, indices, badges)
   ──────────────────────────────────────────────────────────────────
   • Données : ./donnees/alchimie.json
       categories : [{ id, nom, badge, couleur }]
       elements   : [{ id, nom, quechua, emoji, categorie,
                       recette: [idA, idB] | null (élément de départ),
                       niveau, fiche }]
   • Clé de recette = les deux ids triés par ordre alphabétique, joints
     par « | » (ex. "eau|vent") : l'ordre de combinaison ne compte pas.
   • Un élément est « final » (★) s'il n'entre dans aucune recette :
     c'est calculé ici, pas besoin de le marquer dans le JSON.
   ════════════════════════════════════════════════════════════════════ */

export const CATEGORIES = DONNEES.categories;
export const ELEMENTS = DONNEES.elements;

export const PAR_ID = new Map(ELEMENTS.map((e) => [e.id, e]));
export const CATEGORIE_PAR_ID = new Map(CATEGORIES.map((c) => [c.id, c]));

export const DEPART = ELEMENTS.filter((e) => !e.recette).map((e) => e.id);
export const A_DECOUVRIR = ELEMENTS.filter((e) => e.recette);
export const INDICE_TOUS_LES = 5;

export function cleRecette(a, b) {
  return [a, b].sort().join('|');
}

const RECETTES = new Map(
  ELEMENTS.filter((e) => e.recette).map((e) => [cleRecette(e.recette[0], e.recette[1]), e.id])
);

const INGREDIENTS = new Set(ELEMENTS.flatMap((e) => e.recette ?? []));

/** Id de l'élément obtenu en combinant a et b, ou null. */
export function combiner(a, b) {
  return RECETTES.get(cleRecette(a, b)) ?? null;
}

export function estFinal(id) {
  return !INGREDIENTS.has(id);
}

export function couleurDe(element) {
  return CATEGORIE_PAR_ID.get(element.categorie)?.couleur ?? '#8a6a44';
}

/**
 * URL de l'illustration d'un élément (public/images/alchimie/<id>.webp).
 * On ajoute la base Vite (BASE_URL) pour que le chemin marche aussi sur
 * GitHub Pages, où l'app n'est pas à la racine du site.
 */
export function imageDe(element) {
  const chemin = element.image ?? `/images/alchimie/${element.id}.webp`;
  if (/^https?:/.test(chemin)) return chemin;
  return `${import.meta.env.BASE_URL}${chemin.replace(/^\//, '')}`;
}

/** Miniature (160 px) utilisée dans la grille, le carnet et le chaudron : …/mini/<id>.webp */
export function miniatureDe(element) {
  return imageDe(element).replace(/\/([^/]+)$/, '/mini/$1');
}

/** Éléments pas encore trouvés mais déjà fabricables avec les découvertes. */
export function fabricables(decouverts) {
  return A_DECOUVRIR.filter((e) =>
    !decouverts.has(e.id) && decouverts.has(e.recette[0]) && decouverts.has(e.recette[1]));
}

/** Choisit un indice : un élément fabricable (pas déjà indiqué) et un de ses ingrédients. */
export function choisirIndice(decouverts, dejaIndiques) {
  const candidats = fabricables(decouverts).filter((e) => !dejaIndiques.has(e.id));
  if (!candidats.length) return null;
  // On privilégie les éléments les moins profonds : ce sont les plus utiles pour avancer.
  const nivMin = Math.min(...candidats.map((e) => e.niveau));
  const proches = candidats.filter((e) => e.niveau === nivMin);
  const cible = proches[Math.floor(Math.random() * proches.length)];
  const ingredient = cible.recette[Math.floor(Math.random() * 2)];
  return { id: cible.id, ingredient };
}

/** Progression d'une catégorie. */
export function progressionCategorie(catId, decouverts) {
  const membres = ELEMENTS.filter((e) => e.categorie === catId);
  const trouves = membres.filter((e) => decouverts.has(e.id)).length;
  return { trouves, total: membres.length, complete: trouves === membres.length };
}

/** Recherche sans accents ni majuscules. */
export function normaliser(texte) {
  return String(texte).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Nombre de caractères affichés d'un emoji (pour réduire la taille des emojis doubles). */
export function nbGraphemes(texte) {
  try {
    return [...new Intl.Segmenter('fr', { granularity: 'grapheme' }).segment(texte)].length;
  } catch {
    return 1;
  }
}

// ─── Surprises ────────────────────────────────────────────────────────
// declencherEvenement() vient de declencheurs.js (module Surprises). On le
// cherche sans chemin figé : s'il est introuvable, le jeu marche quand même.
const MODULES_DECLENCHEURS = import.meta.glob(['./declencheurs.js', './*/declencheurs.js'], { eager: true });
const declencherEvenement = Object.values(MODULES_DECLENCHEURS)
  .map((m) => m.declencherEvenement ?? m.default?.declencherEvenement)
  .find((f) => typeof f === 'function');

export function signalerDecouverte(nom) {
  try {
    const r = declencherEvenement?.('alchimie', nom);
    r?.catch?.((err) => console.error('Alchimie : erreur declencherEvenement', err));
  } catch (err) {
    console.error('Alchimie : erreur declencherEvenement', err);
  }
}