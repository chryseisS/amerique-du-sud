/* ════════════════════════════════════════════════════════════════════
   SAUVEGARDE — import et fusion
   ──────────────────────────────────────────────────────────────────
   L'import n'efface plus rien en bloc : chaque fichier est FUSIONNÉ
   avec ce qui est déjà dans l'app, et on peut en importer plusieurs
   d'un coup (plusieurs mois, le fichier « jeux et suivis »…), dans
   n'importe quel ordre.

   Règle unique : pour chaque élément, la version la plus récente gagne.
     • absent ici                     → ajouté
     • présent des deux côtés         → on garde le plus récent
     • effacé/décoché ici APRÈS la date de la sauvegarde → reste effacé
     • effacé/décoché dans la sauvegarde après la version d'ici → effacé ici
   Pour une étape du journal, « la plus récente » vaut pour l'étape
   entière, photos comprises.

   Les anciens exports JSON (avant décembre 2026) sont acceptés aussi :
   ils sont d'abord chargés dans une base temporaire, puis fusionnés de
   la même façon.
   ════════════════════════════════════════════════════════════════════ */

import Dexie from 'dexie';
import { importDB } from 'dexie-export-import';
import { db, ecrituresSilencieuses } from '../db';
import { lireConteneur } from './format';
import { TABLES_SANS_SUIVI, cleNaturelle, horodatage, importeGagne, ms } from './cles';
import { versDonnees } from '../utils/photos';

const BASE_TEMPORAIRE = 'MonVoyage-import-temporaire';

export function nouveauRapport() {
  return {
    fichiers: 0,
    ignores: [],
    etapesAjoutees: 0,
    etapesMisesAJour: 0,
    etapesSupprimees: 0,
    photos: 0,
    elementsAjoutes: 0,
    elementsMisAJour: 0,
    elementsSupprimes: 0,
  };
}

/* ─── Sources : même interface pour les deux formats ──────────────── */

function sourceConteneur({ entete, resoudre }) {
  const t = entete.tables || {};
  return {
    tables: Object.keys(t),
    suppressions: t.suppressions || [],
    lire: async (nom) => resoudre(t[nom] || []),
    photosDe: async (ancienId) => {
      const photos = (t.journalPhotos || [])
        .filter((p) => p.entreeId === ancienId)
        .sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0));
      const res = [];
      for (const p of photos) {
        const pleine = (t.journalPhotosPleines || []).find((x) => x.photoId === p.id);
        res.push({
          photo: await resoudre(p),
          plein: pleine ? await resoudre(pleine.plein) : null,
        });
      }
      return res;
    },
  };
}

function sourceBase(base) {
  const noms = base.tables.map((t) => t.name);
  return {
    tables: noms,
    suppressions: noms.includes('suppressions') ? null : [], // chargées plus bas
    lire: (nom) => base.table(nom).toArray(),
    photosDe: async (ancienId) => {
      if (!noms.includes('journalPhotos')) return [];
      const photos = await base.table('journalPhotos').where('entreeId').equals(ancienId).sortBy('ordre');
      const res = [];
      for (const p of photos) {
        const pleine = noms.includes('journalPhotosPleines')
          ? await base.table('journalPhotosPleines').get(p.id)
          : null;
        res.push({ photo: p, plein: pleine?.plein ?? null });
      }
      return res;
    },
  };
}

/* ─── Fusion d'une table « simple » (tout sauf le journal) ────────── */

async function fusionnerTable(nom, enregsSource, supprSource, supprLocales, rapport) {
  const table = db.table(nom);
  const { keyPath, auto } = table.schema.primKey;
  const sansCle = (r) => {
    if (!auto) return r;
    const { [keyPath]: _, ...reste } = r;
    return reste;
  };
  // Photos jointes aux observations / avis : rangées en données brutes
  const preparer = async (r) => (nom === 'photosNotes'
    ? { ...r, miniature: await versDonnees(r.miniature), plein: await versDonnees(r.plein) }
    : r);

  // État local, regroupé par clé naturelle
  // Pour les photos, on ne lit que clé + date (pas les images elles-mêmes)
  let locaux;
  if (nom === 'photosNotes') {
    locaux = [];
    await table.orderBy('date').eachKey((date, curseur) => locaux.push({ cle: curseur.primaryKey, date }));
  } else {
    locaux = await table.toArray();
  }
  const parCle = new Map();
  for (const r of locaux) {
    const c = cleNaturelle(nom, r, r[keyPath]);
    if (!parCle.has(c)) parCle.set(c, []);
    parCle.get(c).push(r);
  }
  const plusRecentLocal = (c) =>
    (parCle.get(c) || []).reduce((m, r) => (!m || importeGagne(r, m) ? r : m), null);

  // 1. Suppressions venues de la sauvegarde
  for (const s of supprSource) {
    const c = s.cle.slice(nom.length + 1);
    const loc = plusRecentLocal(c);
    if (!loc) continue;
    const tl = horodatage(loc);
    if (tl === null || ms(s.date) > tl) {
      await table.bulkDelete(parCle.get(c).map((r) => r[keyPath]));
      parCle.delete(c);
      rapport.elementsSupprimes++;
    }
  }

  // 2. Enregistrements de la sauvegarde (le plus récent par clé)
  const source = new Map();
  for (const r of enregsSource) {
    const c = cleNaturelle(nom, r, r[keyPath]);
    if (!source.has(c) || importeGagne(r, source.get(c))) source.set(c, r);
  }

  for (const [c, r] of source) {
    const tomb = supprLocales.get(`${nom}|${c}`);
    const tr = horodatage(r);
    if (tomb && !(tr !== null && tr > ms(tomb.date))) continue; // effacé ici depuis

    const loc = plusRecentLocal(c);
    if (!loc) {
      await table.add(sansCle(await preparer(r)));
      rapport.elementsAjoutes++;
      if (tomb) {
        await db.suppressions.delete(tomb.cle);
        supprLocales.delete(tomb.cle);
      }
    } else if (importeGagne(r, loc)) {
      if (auto) {
        await table.bulkDelete(parCle.get(c).map((x) => x[keyPath]));
        await table.add(sansCle(await preparer(r)));
      } else {
        await table.put(await preparer(r));
      }
      rapport.elementsMisAJour++;
    }
  }
}

/* ─── Fusion du journal (étapes + photos) ─────────────────────────── */

async function supprimerEtapeLocale(id) {
  await db.transaction('rw', db.journalEntrees, db.journalPhotos, db.journalPhotosPleines, async () => {
    const photos = await db.journalPhotos.where('entreeId').equals(id).primaryKeys();
    await db.journalPhotosPleines.bulkDelete(photos);
    await db.journalPhotos.bulkDelete(photos);
    await db.journalEntrees.delete(id);
  });
}

async function fusionnerJournal(source, supprSource, supprLocales, rapport, progres) {
  const parCle = new Map();
  for (const e of await db.journalEntrees.toArray()) {
    const c = cleNaturelle('journalEntrees', e);
    const deja = parCle.get(c);
    if (!deja || importeGagne(e, deja)) parCle.set(c, e);
  }

  // 1. Étapes supprimées dans la sauvegarde
  for (const s of supprSource) {
    const c = s.cle.slice('journalEntrees|'.length);
    const loc = parCle.get(c);
    if (loc && ms(s.date) > (horodatage(loc) ?? -Infinity)) {
      await supprimerEtapeLocale(loc.id);
      parCle.delete(c);
      rapport.etapesSupprimees++;
    }
  }

  // 2. Étapes de la sauvegarde
  const entrees = source.tables.includes('journalEntrees') ? await source.lire('journalEntrees') : [];
  let i = 0;
  for (const e of entrees) {
    i++;
    progres(`étape ${i}/${entrees.length}`);
    const c = cleNaturelle('journalEntrees', e);
    const tomb = supprLocales.get(`journalEntrees|${c}`);
    const te = horodatage(e);
    if (tomb && !(te !== null && te > ms(tomb.date))) continue;

    const loc = parCle.get(c);
    if (loc && !importeGagne(e, loc)) continue;

    // Photos lues AVANT la transaction (une transaction IndexedDB se
    // referme si on attend autre chose qu'elle-même).
    // Photos rangées en données brutes (ArrayBuffer), voir utils/photos.js
    const photos = [];
    for (const { photo, plein } of await source.photosDe(e.id)) {
      photos.push({
        photo: { ...photo, miniature: await versDonnees(photo.miniature) },
        plein: await versDonnees(plein),
      });
    }
    const { id: _ancienId, ...champs } = e;

    await db.transaction('rw', db.journalEntrees, db.journalPhotos, db.journalPhotosPleines, async () => {
      let id;
      if (loc) {
        const anciennes = await db.journalPhotos.where('entreeId').equals(loc.id).primaryKeys();
        await db.journalPhotosPleines.bulkDelete(anciennes);
        await db.journalPhotos.bulkDelete(anciennes);
        await db.journalEntrees.put({ ...champs, id: loc.id });
        id = loc.id;
      } else {
        id = await db.journalEntrees.add(champs);
      }
      for (const { photo, plein } of photos) {
        const { id: _p, entreeId: _e, ...meta } = photo;
        const photoId = await db.journalPhotos.add({ ...meta, entreeId: id });
        if (plein) await db.journalPhotosPleines.add({ photoId, plein });
      }
    });

    if (loc) rapport.etapesMisesAJour++;
    else rapport.etapesAjoutees++;
    rapport.photos += photos.length;
    if (tomb) {
      await db.suppressions.delete(tomb.cle);
      supprLocales.delete(tomb.cle);
    }
  }
}

/* ─── Fusion d'une source complète ────────────────────────────────── */

async function fusionner(source, rapport, progres) {
  ecrituresSilencieuses(true);
  try {
    const supprLocales = new Map((await db.suppressions.toArray()).map((s) => [s.cle, s]));
    const supprSource = source.suppressions ?? (await source.lire('suppressions'));
    const supprDe = (nom) => supprSource.filter((s) => s.table === nom);
    const tablesLocales = new Set(db.tables.map((t) => t.name));

    // Tables présentes dans la sauvegarde OU qui y ont des suppressions
    const aTraiter = new Set([...source.tables, ...supprSource.map((s) => s.table)]);

    for (const nom of aTraiter) {
      if (!tablesLocales.has(nom) || TABLES_SANS_SUIVI.has(nom) || nom === 'journalEntrees') continue;
      progres(nom);
      const enregs = source.tables.includes(nom) ? await source.lire(nom) : [];
      await fusionnerTable(nom, enregs, supprDe(nom), supprLocales, rapport);
    }

    if (aTraiter.has('journalEntrees')) {
      await fusionnerJournal(source, supprDe('journalEntrees'), supprLocales, rapport, progres);
    }

    // On garde la trace des suppressions reçues (la plus récente par clé)
    const aEcrire = [];
    for (const s of supprSource) {
      const deja = supprLocales.get(s.cle);
      if (!deja || ms(s.date) > ms(deja.date)) {
        aEcrire.push(s);
        supprLocales.set(s.cle, s);
      }
    }
    if (aEcrire.length) await db.suppressions.bulkPut(aEcrire);
  } finally {
    ecrituresSilencieuses(false);
  }
}

/* ─── Point d'entrée ──────────────────────────────────────────────── */

/**
 * Importe et fusionne une liste de fichiers, l'un après l'autre.
 * @param {File[]} fichiers
 * @param {(texte:string)=>void} onProgres
 * @returns rapport (voir nouveauRapport)
 */
export async function importerFichiers(fichiers, onProgres = () => {}) {
  const rapport = nouveauRapport();

  for (let n = 0; n < fichiers.length; n++) {
    const fichier = fichiers[n];
    const prefixe = fichiers.length > 1 ? `Fichier ${n + 1}/${fichiers.length} · ` : '';
    const progres = (txt) => onProgres(`${prefixe}${txt}`);
    progres('lecture…');

    const conteneur = await lireConteneur(fichier);
    if (conteneur) {
      await fusionner(sourceConteneur(conteneur), rapport, progres);
      rapport.fichiers++;
      continue;
    }

    // Ancien export JSON (dexie-export-import)
    const debut = (await fichier.slice(0, 200).text()).trimStart();
    if (debut.startsWith('{') && debut.includes('dexie')) {
      progres('ancien format, chargement…');
      await Dexie.delete(BASE_TEMPORAIRE);
      const temp = await importDB(fichier, { name: BASE_TEMPORAIRE });
      try {
        await fusionner(sourceBase(temp), rapport, progres);
        rapport.fichiers++;
      } finally {
        temp.close();
        await Dexie.delete(BASE_TEMPORAIRE);
      }
      continue;
    }

    rapport.ignores.push(fichier.name);
  }

  return rapport;
}
