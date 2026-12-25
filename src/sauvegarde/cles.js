/* ════════════════════════════════════════════════════════════════════
   SAUVEGARDE — identité et date des enregistrements
   ──────────────────────────────────────────────────────────────────
   Pour fusionner une sauvegarde avec ce qui est déjà dans l'app, il
   faut savoir :
     1. si deux enregistrements parlent de la MÊME chose  → cleNaturelle
     2. lequel est le plus récent                          → horodatage

   Les tables en `++id` ne peuvent pas se comparer par leur id : il
   dépend de l'ordre de création sur chaque téléphone. On utilise donc
   une clé « naturelle » (le nom de l'animal, du plat, du défi, ou
   l'instant de création pour une étape du journal). Les autres tables
   ont déjà une clé stable (id du film, du quiz, clé d'événement…).
   ════════════════════════════════════════════════════════════════════ */

export const TABLES_PHOTOS = ['journalPhotos', 'journalPhotosPleines'];

// Tables dont les suppressions ne sont pas tracées : les photos suivent
// leur étape (via `modifieLe`), et la table des suppressions elle-même.
export const TABLES_SANS_SUIVI = new Set([...TABLES_PHOTOS, 'suppressions']);

// Tables sauvegardées mois par mois (les autres vont dans le fichier
// « jeux et suivis ») : le journal, et les photos jointes aux observations
// et aux avis (rangées selon leur date), pour que le fichier « jeux et
// suivis » reste léger.
export const TABLES_JOURNAL = new Set(['journalEntrees', ...TABLES_PHOTOS, 'photosNotes']);

/** Convertit Date / ISO / nombre en millisecondes (NaN si invalide). */
export function ms(v) {
  if (v == null) return NaN;
  if (v instanceof Date) return v.getTime();
  if (typeof v === 'number') return v;
  if (typeof v === 'string') return Date.parse(v);
  return NaN;
}

const CLES = {
  journalEntrees: (e) => (e.createdAt ? `c${ms(e.createdAt)}` : `t${e.titre}|${e.dateDebut}`),
  observationsFaune: (o) => o.animalNom,
  avisGastronomie: (a) => a.platNom,
  premieresFoisFaites: (p) => p.nom,
};

/**
 * Clé qui identifie un enregistrement de la même façon sur tous les
 * téléphones. `cle` = valeur de la clé primaire (utilisée par défaut).
 */
export function cleNaturelle(table, obj, cle) {
  const f = CLES[table];
  return String(f ? f(obj) : cle);
}

/**
 * Date de dernière modification connue d'un enregistrement, en ms,
 * ou null s'il n'en a aucune (ex. anciens scores).
 */
export function horodatage(obj) {
  let max = null;
  for (const champ of ['modifieLe', 'date', 'createdAt']) {
    const t = ms(obj?.[champ]);
    if (!Number.isNaN(t) && (max === null || t > max)) max = t;
  }
  return max;
}

/**
 * La version importée doit-elle remplacer la version locale ?
 * Règle : la plus récente gagne. À égalité, on garde la locale.
 * Sans date des deux côtés (anciens scores), le plus grand score gagne.
 */
export function importeGagne(importe, local) {
  const ti = horodatage(importe);
  const tl = horodatage(local);
  if (ti !== null && tl !== null) return ti > tl;
  if (ti !== null) return true;
  if (tl !== null) return false;
  if (typeof importe.score === 'number' && typeof local.score === 'number') {
    return importe.score > local.score;
  }
  return false;
}

/** Empreinte courte d'une chaîne (FNV-1a 32 bits). */
export function empreinte(texte) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i++) {
    h ^= texte.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}
