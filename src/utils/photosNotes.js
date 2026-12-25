// ═══════════════════════════════════════════════════════════════════════════
// photosNotes.js — photo jointe à une observation (Pokédex) ou à un avis
// (Gastronomie).
//
// Une photo au plus par animal / par plat, rangée dans la table Dexie
// `photosNotes` :
//   cle      : "faune|<nom de l'animal>" ou "gastro|<nom du plat>"
//   date     : date ISO où la photo a été ajoutée
//   miniature, plein : JPEG en ArrayBuffer (voir utils/photos.js)
//   largeur, hauteur : taille de la version pleine
//
// À la création d'une étape du journal, les photos des animaux vus et des
// plats goûtés pendant la période de l'étape y sont copiées (useJournal).
// Sauvegarde : ces photos partent dans le fichier du mois de leur date.
// ═══════════════════════════════════════════════════════════════════════════

import { db } from '../db';
import { preparerPhoto } from './compresserImage';

export const clePhotoFaune = (nomAnimal) => `faune|${nomAnimal}`;
export const clePhotoPlat = (nomPlat) => `gastro|${nomPlat}`;

/** Compresse et enregistre (ou remplace) la photo d'une note. */
export async function enregistrerPhotoNote(cle, fichier) {
  const { plein, miniature, largeur, hauteur } = await preparerPhoto(fichier);
  await db.photosNotes.put({
    cle,
    date: new Date().toISOString(),
    miniature,
    plein,
    largeur,
    hauteur,
  });
}

export function supprimerPhotoNote(cle) {
  return db.photosNotes.delete(cle);
}

export async function aUnePhoto(cle) {
  return (await db.photosNotes.where('cle').equals(cle).count()) > 0;
}

// Même convention que le journal : date locale 'YYYY-MM-DD'.
function versDateIso(date) {
  const d = new Date(date);
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

/**
 * Clés des notes (animaux vus, plats goûtés) dont la date tombe dans la
 * période [dateDebut, dateFin] — dates 'YYYY-MM-DD'.
 */
export async function clesNotesDeLaPeriode(dateDebut, dateFin) {
  if (!dateDebut) return [];
  const fin = dateFin || dateDebut;
  const dans = (date) => {
    const iso = versDateIso(date);
    return iso >= dateDebut && iso <= fin;
  };
  const [observations, avis] = await Promise.all([
    db.observationsFaune.toArray(),
    db.avisGastronomie.toArray(),
  ]);
  const cles = [
    ...observations.filter((o) => dans(o.date)).map((o) => clePhotoFaune(o.animalNom)),
    ...avis.filter((a) => dans(a.date)).map((a) => clePhotoPlat(a.platNom)),
  ];
  return [...new Set(cles)];
}

/** Nombre de photos de notes qui seraient ajoutées à une étape de cette période. */
export async function compterPhotosNotesDeLaPeriode(dateDebut, dateFin) {
  const cles = await clesNotesDeLaPeriode(dateDebut, dateFin);
  if (!cles.length) return 0;
  return db.photosNotes.where('cle').anyOf(cles).count();
}
