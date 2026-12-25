import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { clePhotoFaune } from '../utils/photosNotes';

/**
 * Tout ce dont on a besoin pour les observations de faune.
 *
 * Retourne :
 *   observations     — tableau de toutes les observations (live)
 *   vuSet            — Set des noms d'animaux observés (pour lookup O(1))
 *   observationDe    — fonction(nomAnimal) → observation | undefined
 *   marquerVu        — fonction({ animalNom, lieu, note }) → Promise
 *   supprimerObservation — fonction(id) → Promise
 */
export function useObservationsFaune() {
  // useLiveQuery re-rend automatiquement le composant quand la DB change
  const observations = useLiveQuery(
    () => db.observationsFaune.orderBy('date').reverse().toArray(),
    [],
    [] // valeur par défaut pendant le chargement initial
  );

  const vuSet = new Set(observations.map((o) => o.animalNom));

  const observationDe = (animalNom) =>
    observations.find((o) => o.animalNom === animalNom);

  const marquerVu = ({ animalNom, lieu = '', note = '' }) =>
    db.observationsFaune.add({
      animalNom,
      date: new Date(),
      lieu,
      note,
    });

  // Supprimer l'observation supprime aussi sa photo (s'il n'en reste
  // pas d'autre pour le même animal).
  const supprimerObservation = async (id) => {
    const o = await db.observationsFaune.get(id);
    await db.observationsFaune.delete(id);
    if (o && !(await db.observationsFaune.filter((x) => x.animalNom === o.animalNom).count())) {
      await db.photosNotes.delete(clePhotoFaune(o.animalNom));
    }
  };

  return { observations, vuSet, observationDe, marquerVu, supprimerObservation };
}