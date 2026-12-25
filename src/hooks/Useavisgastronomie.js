import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { clePhotoPlat } from '../utils/photosNotes';

/**
 * Tout ce dont on a besoin pour les avis gastronomiques.
 *
 * Retourne :
 *   testeSet     — Set des noms de plats goûtés (lookup O(1))
 *   avisDe       — fonction(nomPlat) → avis | undefined
 *   ajouterAvis  — fonction({ platNom, avis }) → enregistre avis
 *   supprimerAvis — fonction(id) → supprime avis
 */
export function useAvisGastronomie() {
  const avis = useLiveQuery(
    () => db.avisGastronomie.orderBy('date').reverse().toArray(),
    [],
    []
  );

  const testeSet = new Set(avis.map((a) => a.platNom));

  const avisDe = (platNom) => avis.find((a) => a.platNom === platNom);

  const ajouterAvis = ({ platNom, avis: texte }) =>
    db.avisGastronomie.add({
      platNom,
      date: new Date(),
      avis: texte,
    });

  // Supprimer l'avis supprime aussi sa photo (s'il n'en reste pas
  // d'autre pour le même plat).
  const supprimerAvis = async (id) => {
    const a = await db.avisGastronomie.get(id);
    await db.avisGastronomie.delete(id);
    if (a && !(await db.avisGastronomie.filter((x) => x.platNom === a.platNom).count())) {
      await db.photosNotes.delete(clePhotoPlat(a.platNom));
    }
  };

  return { testeSet, avisDe, ajouterAvis, supprimerAvis };
}