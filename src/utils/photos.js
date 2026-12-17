// ═══════════════════════════════════════════════════════════════════════════
// photos.js — format de stockage des photos du journal
//
// Les photos sont rangées dans IndexedDB sous forme d'ArrayBuffer (données
// brutes) et NON de Blob. Raison : sur iPhone, Safari range un Blob sous
// forme de fichier annexe ; ce fichier peut devenir illisible dès que la page
// qui affichait la photo la libère (URL.revokeObjectURL). Symptôme : photo
// correcte au premier affichage, « illisible » au retour sur la page.
// Avec un ArrayBuffer, on recrée un Blob neuf en mémoire à chaque affichage.
//
// Les anciennes photos (Blob) restent lisibles par ces fonctions, et sont
// converties au démarrage par migrerPhotosEnDonnees().
// ═══════════════════════════════════════════════════════════════════════════

import { db } from '../db';

/** Valeur stockée (ArrayBuffer, Uint8Array ou ancien Blob) → Blob affichable. */
export function versBlob(valeur, type = 'image/jpeg') {
  if (!valeur) return null;
  if (valeur instanceof Blob) return valeur;
  if (valeur instanceof ArrayBuffer || ArrayBuffer.isView(valeur)) {
    return new Blob([valeur], { type });
  }
  return null;
}

/** N'importe quelle forme → ArrayBuffer (format de stockage). */
export async function versDonnees(valeur) {
  if (!valeur) return null;
  if (valeur instanceof ArrayBuffer) return valeur;
  if (ArrayBuffer.isView(valeur)) {
    return valeur.buffer.slice(valeur.byteOffset, valeur.byteOffset + valeur.byteLength);
  }
  if (valeur instanceof Blob) return valeur.arrayBuffer();
  return null;
}

/** Taille en octets, quelle que soit la forme. */
export function tailleOctets(valeur) {
  if (!valeur) return 0;
  if (valeur instanceof Blob) return valeur.size;
  if (valeur instanceof ArrayBuffer || ArrayBuffer.isView(valeur)) return valeur.byteLength;
  return 0;
}

/**
 * Convertit les photos encore rangées en Blob (anciennes versions de l'app)
 * en ArrayBuffer. Une photo à la fois, pour ne pas charger la mémoire.
 * Une photo déjà illisible est laissée telle quelle (« Photo illisible »).
 * Ne fait rien si tout est déjà converti.
 */
export async function migrerPhotosEnDonnees() {
  const CLE = 'photosEnDonnees:v1';
  try {
    if (localStorage.getItem(CLE) === 'fait') return;
  } catch { /* on continue */ }

  let restantes = 0;
  const convertir = async (table, champ) => {
    const cles = await db.table(table).toCollection().primaryKeys();
    for (const cle of cles) {
      const enreg = await db.table(table).get(cle);
      if (!(enreg?.[champ] instanceof Blob)) continue;
      try {
        const donnees = await enreg[champ].arrayBuffer();
        if (!donnees.byteLength) throw new Error('vide');
        await db.table(table).update(cle, { [champ]: donnees });
      } catch (err) {
        restantes++;
        console.warn(`Photo ${table}#${cle} illisible, non convertie`, err);
      }
    }
  };

  // Miniatures d'abord (ce qu'on voit en premier), puis les pleines.
  await convertir('journalPhotos', 'miniature');
  await convertir('journalPhotosPleines', 'plein');

  // Les photos illisibles ne seront jamais converties : inutile de
  // réessayer à chaque démarrage.
  try {
    localStorage.setItem(CLE, 'fait');
  } catch { /* stockage indisponible */ }
  if (restantes) console.warn(`${restantes} photo(s) illisible(s) non converties`);
}
