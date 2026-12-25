import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { preparerPhoto } from '../utils/compresserImage';
import { clesNotesDeLaPeriode } from '../utils/photosNotes';

// ─── Helpers récapitulatif automatique ─────────────────────────────────────
// Convertit un objet Date en 'YYYY-MM-DD' local, même convention que
// aujourdHuiIso() dans EditeurEntree.jsx.
function versDateIso(date) {
  const d = new Date(date);
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

function ligneAnimal(o) {
  const lieuTxt = o.lieu ? ` (${o.lieu})` : '';
  const noteTxt = o.note ? ` : « ${o.note} »` : '';
  return `– ${o.animalNom}${lieuTxt}${noteTxt}`;
}

function lignePlat(a) {
  const avisTxt = a.avis ? ` : « ${a.avis} »` : '';
  return `– ${a.platNom}${avisTxt}`;
}

function ligneDefi(d) {
  const commTxt = d.commentaire ? ` : « ${d.commentaire} »` : '';
  return `– ${d.nom}${commTxt}`;
}

/**
 * Génère le récapitulatif automatique (animaux vus / plats goûtés /
 * expériences vécues) pour la période [dateDebut, dateFin]. Appelé à la
 * création ET à chaque modification de l'entrée (voir modifierEntree),
 * jamais recalculé "en direct" ailleurs (pas de useLiveQuery dessus).
 * Renvoie null si rien à afficher (pas de section vide).
 */
async function genererRecapAuto(dateDebut, dateFin) {
  const fin = dateFin || dateDebut;
  const dansPeriode = (date) => {
    const iso = versDateIso(date);
    return iso >= dateDebut && iso <= fin;
  };

  const [observations, avis, defis] = await Promise.all([
    db.observationsFaune.toArray(),
    db.avisGastronomie.toArray(),
    db.premieresFoisFaites.toArray(),
  ]);

  const animauxVus = observations.filter((o) => dansPeriode(o.date));
  const platsGoutes = avis.filter((a) => dansPeriode(a.date));
  const experiencesVecues = defis.filter((d) => dansPeriode(d.date));

  const sections = [];

  if (animauxVus.length) {
    sections.push(
      [
        `🐾 Animal${animauxVus.length > 1 ? 's vus' : ' vu'}`,
        ...animauxVus.map(ligneAnimal),
      ].join('\n')
    );
  }
  if (platsGoutes.length) {
    sections.push(
      [
        `🍽️ Plat${platsGoutes.length > 1 ? 's goûtés' : ' goûté'}`,
        ...platsGoutes.map(lignePlat),
      ].join('\n')
    );
  }
  if (experiencesVecues.length) {
    sections.push(
      [
        `✅ Expérience${experiencesVecues.length > 1 ? 's vécues' : ' vécue'}`,
        ...experiencesVecues.map(ligneDefi),
      ].join('\n')
    );
  }

  return sections.length ? sections.join('\n\n') : null;
}

// ═══════════════════════════════════════════════════════════════════════════
// useJournal — tout ce qu'il faut pour le journal de bord.
//
// Retourne :
//   entrees          — tableau de toutes les entrées (live, plus récentes d'abord)
//   creerEntree      — fonction(champs, fichiers[]) → id de la nouvelle entrée
//   modifierEntree   — fonction(id, champs) → met à jour le texte/dates/titre…
//   supprimerEntree  — fonction(id) → supprime l'entrée ET ses photos
//   ajouterPhotos    — fonction(entreeId, fichiers[], onProgres?) → compresse + stocke
//   supprimerPhoto   — fonction(photoId) → supprime mini + version pleine
//
// Les composants qui ont besoin des photos d'une entrée les interrogent
// directement (voir CarteEntreeJournal / DetailEntree) pour ne pas charger
// tous les blobs d'un coup.
// ═══════════════════════════════════════════════════════════════════════════
export function useJournal() {
  const entrees = useLiveQuery(
    () => db.journalEntrees.orderBy('dateDebut').reverse().toArray(),
    [],
    []
  );

  const creerEntree = async (champs, fichiers = [], onProgres, onEchec) => {
    const recapAuto = await genererRecapAuto(champs.dateDebut, champs.dateFin);
    const id = await db.journalEntrees.add({
      titre: champs.titre?.trim() || 'Sans titre',
      dateDebut: champs.dateDebut,
      dateFin: champs.dateFin || null,
      lieu: champs.lieu?.trim() || '',
      lat: Number.isFinite(champs.lat) ? champs.lat : null,
      lng: Number.isFinite(champs.lng) ? champs.lng : null,
      texte: champs.texte || '',
      enAvion: Boolean(champs.enAvion),
      recapAuto,
      createdAt: new Date(),
      modifieLe: new Date(),
    });
    if (fichiers.length) await ajouterPhotos(id, fichiers, onProgres, onEchec);
    await ajouterPhotosDesNotes(id, champs.dateDebut, champs.dateFin);
    return id;
  };

  // Recalcule le récapitulatif à chaque modification (dates changées, ou
  // animal/plat/défi ajouté depuis pour la même période).
  const modifierEntree = async (id, champs) => {
    const recapAuto = await genererRecapAuto(champs.dateDebut, champs.dateFin);
    return db.journalEntrees.update(id, {
      titre: champs.titre?.trim() || 'Sans titre',
      dateDebut: champs.dateDebut,
      dateFin: champs.dateFin || null,
      lieu: champs.lieu?.trim() || '',
      lat: Number.isFinite(champs.lat) ? champs.lat : null,
      lng: Number.isFinite(champs.lng) ? champs.lng : null,
      texte: champs.texte || '',
      enAvion: Boolean(champs.enAvion),
      recapAuto,
      modifieLe: new Date(),
    });
  };

  const supprimerEntree = async (id) => {
    const photos = await db.journalPhotos.where('entreeId').equals(id).primaryKeys();
    await db.journalPhotosPleines.bulkDelete(photos);
    await db.journalPhotos.bulkDelete(photos);
    await db.journalEntrees.delete(id);
  };

  /**
   * Compresse puis stocke une liste de fichiers pour une entrée.
   * @param {number} entreeId
   * @param {File[]} fichiers
   * @param {(fait:number, total:number)=>void} [onProgres]
   * @param {(fichier:File, erreur:Error)=>void} [onEchec] photo illisible :
   *        elle n'est PAS enregistrée (plutôt qu'une image cassée), les
   *        suivantes continuent.
   */
  const ajouterPhotos = async (entreeId, fichiers, onProgres, onEchec) => {
    // Point de départ de l'ordre : après la dernière photo existante.
    const existantes = await db.journalPhotos
      .where('entreeId')
      .equals(entreeId)
      .primaryKeys();
    let ordre = existantes.length;

    let fait = 0;
    for (const fichier of fichiers) {
      try {
        const { plein, miniature, largeur, hauteur } = await preparerPhoto(fichier);
        await db.transaction('rw', db.journalPhotos, db.journalPhotosPleines, async () => {
          const photoId = await db.journalPhotos.add({
            entreeId,
            miniature,
            largeur,
            hauteur,
            ordre: ordre++,
          });
          await db.journalPhotosPleines.add({ photoId, plein });
        });
      } catch (err) {
        console.error(`Photo ${fichier.name} non ajoutée :`, err);
        onEchec?.(fichier, err);
      }
      fait += 1;
      onProgres?.(fait, fichiers.length);
    }
    // Date de modification de l'étape : sert à la fusion des sauvegardes
    // (« le plus récent gagne », photos comprises).
    if (fichiers.length) await db.journalEntrees.update(entreeId, { modifieLe: new Date() });
  };

  /**
   * Copie dans l'étape les photos jointes aux animaux vus et aux plats
   * goûtés pendant sa période (après les photos choisies à la main).
   * Appelé seulement à la CRÉATION de l'étape : une photo retirée ensuite
   * de l'étape ne revient pas à la modification.
   */
  const ajouterPhotosDesNotes = async (entreeId, dateDebut, dateFin) => {
    const cles = await clesNotesDeLaPeriode(dateDebut, dateFin);
    if (!cles.length) return;
    let ordre = (await db.journalPhotos.where('entreeId').equals(entreeId).primaryKeys()).length;
    for (const cle of cles) {
      const p = await db.photosNotes.get(cle);
      if (!p?.miniature) continue;
      await db.transaction('rw', db.journalPhotos, db.journalPhotosPleines, async () => {
        const photoId = await db.journalPhotos.add({
          entreeId,
          miniature: p.miniature,
          largeur: p.largeur,
          hauteur: p.hauteur,
          ordre: ordre++,
          origine: cle, // d'où vient la photo (animal ou plat)
        });
        if (p.plein) await db.journalPhotosPleines.add({ photoId, plein: p.plein });
      });
    }
  };

  const supprimerPhoto = async (photoId) => {
    const photo = await db.journalPhotos.get(photoId);
    await db.journalPhotosPleines.delete(photoId);
    await db.journalPhotos.delete(photoId);
    if (photo) await db.journalEntrees.update(photo.entreeId, { modifieLe: new Date() });
  };

  return {
    entrees,
    creerEntree,
    modifierEntree,
    supprimerEntree,
    ajouterPhotos,
    supprimerPhoto,
  };
}