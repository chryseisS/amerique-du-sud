/* ════════════════════════════════════════════════════════════════════
   SAUVEGARDE — fabrication des fichiers
   ──────────────────────────────────────────────────────────────────
   • Un fichier par mois pour le journal (étapes + photos), selon la
     date de début de l'étape. Un mois trop lourd est coupé en parties.
   • Un fichier « jeux et suivis » pour tout le reste (faune, plats,
     défis, films, quiz, jeux, surprises…), qui ne pèse presque rien.
   • Chaque fichier contient aussi la liste des suppressions, pour que
     l'import sache ce qui a été effacé ou décoché, et quand.

   L'état « sauvegardé / modifié » de chaque mois repose sur une
   empreinte du contenu, mémorisée au moment de la sauvegarde.
   ════════════════════════════════════════════════════════════════════ */

import { db } from '../db';
import { ecrireConteneur } from './format';
import { TABLES_JOURNAL, horodatage, empreinte } from './cles';
import { versBlob, tailleOctets } from '../utils/photos';

// Au-delà, le mois est coupé en plusieurs fichiers. Les photos étant
// stockées en données brutes, elles passent par la mémoire à l'export :
// limite modeste pour rester sous les plafonds de Safari.
export const LIMITE_PARTIE = 60 * 1024 * 1024;

export const CLE_RESTE = 'reste';
const CLE_STOCKAGE = 'sauvegardesParMois';

/* ─── Mémoire des sauvegardes faites (localStorage) ─────────────────── */

export function lireSauvegardesFaites() {
  try {
    return JSON.parse(localStorage.getItem(CLE_STOCKAGE)) || {};
  } catch {
    return {};
  }
}

/** marques : [{ cle, empreinte, nbPhotos }] */
export function marquerSauvegardes(marques) {
  const faites = lireSauvegardesFaites();
  const date = new Date().toISOString();
  for (const m of marques) {
    faites[m.cle] = { empreinte: m.empreinte, nbPhotos: m.nbPhotos ?? 0, date };
  }
  localStorage.setItem(CLE_STOCKAGE, JSON.stringify(faites));
  localStorage.setItem('dernierExport', date); // compatibilité ancien écran
}

/* ─── État actuel (sans charger aucune photo) ───────────────────────── */

// entreeId → [ids des photos], en ne lisant que l'index.
async function photosParEntree() {
  const map = new Map();
  await db.journalPhotos.orderBy('entreeId').eachKey((entreeId, curseur) => {
    if (!map.has(entreeId)) map.set(entreeId, []);
    map.get(entreeId).push(curseur.primaryKey);
  });
  return map;
}

function tablesReste() {
  return db.tables.filter((t) => !TABLES_JOURNAL.has(t.name));
}

/**
 * Renvoie :
 *   mois  : [{ cle: 'YYYY-MM', nbEtapes, nbPhotos, empreinte }] du plus récent au plus ancien
 *   reste : { cle: 'reste', nbElements, empreinte }
 */
export async function etatActuel() {
  const [entrees, photos] = await Promise.all([db.journalEntrees.toArray(), photosParEntree()]);

  const parMois = new Map();
  for (const e of entrees) {
    const m = (e.dateDebut || '').slice(0, 7) || 'sans-date';
    if (!parMois.has(m)) parMois.set(m, []);
    parMois.get(m).push(e);
  }

  const mois = [...parMois.entries()]
    .map(([cle, liste]) => {
      liste.sort((a, b) => a.id - b.id);
      let nbPhotos = 0;
      const signature = liste
        .map((e) => {
          const ids = photos.get(e.id) || [];
          nbPhotos += ids.length;
          return `${e.id}:${horodatage(e)}:${ids.join(',')}`;
        })
        .join('|');
      return { cle, nbEtapes: liste.length, nbPhotos, empreinte: empreinte(signature) };
    })
    .sort((a, b) => (a.cle < b.cle ? 1 : -1));

  let nbElements = 0;
  let texte = '';
  for (const t of tablesReste()) {
    const enregs = await t.toArray();
    if (t.name !== 'suppressions') nbElements += enregs.length;
    texte += `${t.name}:${JSON.stringify(enregs)}`;
  }

  return { mois, reste: { cle: CLE_RESTE, nbElements, empreinte: empreinte(texte) } };
}

/* ─── Fabrication des fichiers ──────────────────────────────────────── */

function nouveauFichier(blob, nom) {
  return new File([blob], nom, { type: 'application/octet-stream' });
}

/** Fichier(s) d'un mois du journal. Renvoie File[]. */
export async function fichiersDuMois(mois) {
  const entrees = await db.journalEntrees.where('dateDebut').startsWith(mois).sortBy('dateDebut');
  const suppressions = await db.suppressions.where('table').equals('journalEntrees').toArray();

  const parties = [];
  let courante = { entrees: [], photos: [], pleines: [], taille: 0 };
  for (const e of entrees) {
    // Données brutes → Blob tout de suite (le Blob garde les octets, les
    // ArrayBuffer intermédiaires peuvent être libérés).
    const photos = (await db.journalPhotos.where('entreeId').equals(e.id).toArray())
      .map((p) => ({ ...p, miniature: versBlob(p.miniature) }));
    const pleines = (await db.journalPhotosPleines.bulkGet(photos.map((p) => p.id)))
      .filter(Boolean)
      .map((p) => ({ ...p, plein: versBlob(p.plein) }));
    const taille =
      photos.reduce((s, p) => s + tailleOctets(p.miniature), 0) +
      pleines.reduce((s, p) => s + tailleOctets(p.plein), 0);

    if (courante.entrees.length && courante.taille + taille > LIMITE_PARTIE) {
      parties.push(courante);
      courante = { entrees: [], photos: [], pleines: [], taille: 0 };
    }
    courante.entrees.push(e);
    courante.photos.push(...photos);
    courante.pleines.push(...pleines);
    courante.taille += taille;
  }
  parties.push(courante);

  const creeLe = new Date().toISOString();
  const n = parties.length;
  return parties.map((p, i) => {
    const blob = ecrireConteneur(
      { type: 'journal', mois, partie: i + 1, nbParties: n, creeLe, version: db.verno },
      {
        journalEntrees: p.entrees,
        journalPhotos: p.photos,
        journalPhotosPleines: p.pleines,
        suppressions,
      }
    );
    const suffixe = n > 1 ? `-partie${i + 1}sur${n}` : '';
    return nouveauFichier(blob, `vanicuna-journal-${mois}${suffixe}.vanicuna`);
  });
}

/** Fichier « jeux et suivis » (tout sauf le journal). Renvoie File[]. */
export async function fichiersReste() {
  const tables = {};
  for (const t of tablesReste()) tables[t.name] = await t.toArray();
  const creeLe = new Date().toISOString();
  const blob = ecrireConteneur({ type: 'reste', creeLe, version: db.verno }, tables);
  return [nouveauFichier(blob, `vanicuna-jeux-et-suivis-${creeLe.slice(0, 10)}.vanicuna`)];
}
