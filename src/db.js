import Dexie from 'dexie';
import { TABLES_SANS_SUIVI, cleNaturelle } from './sauvegarde/cles';


export const db = new Dexie('MonVoyage');

db.version(1).stores({
  /**
   * observationsFaune
   *   animalNom  : nom de l'animal (clé étrangère vers faune.json)
   *   date       : Date JS de l'observation
   *   lieu       : string libre (ex: "Vallée Sacrée, Cuzco")
   *   note       : string libre, facultatif
   */
  observationsFaune: '++id, animalNom, date',
  avisGastronomie: '++id, platNom, date',
});

// ─── Version 2 : Journal de bord ───────────────────────────────────────────
// Les tables de la v1 sont conservées automatiquement ; on déclare ici
// uniquement les nouvelles.
//
// On sépare volontairement les photos en deux tables :
//   journalPhotos        → miniature (~600px) + métadonnées. LÉGER.
//   journalPhotosPleines → version pleine (~1600px). LOURD, chargé à la demande.
//
// Ainsi la timeline n'a jamais à charger les gros blobs : elle ne lit que la
// miniature de couverture de chaque entrée.
db.version(2).stores({
  /**
   * journalEntrees
   *   titre      : string
   *   dateDebut  : string ISO 'YYYY-MM-DD' (tri lexicographique = tri réel)
   *   dateFin    : string ISO 'YYYY-MM-DD' ou null (séjour d'un seul jour)
   *   lieu       : string libre, facultatif
   *   texte      : string libre
   *   createdAt  : Date JS
   */
  journalEntrees: '++id, dateDebut',

  /**
   * journalPhotos (miniatures)
   *   entreeId   : id de l'entrée parente
   *   miniature  : JPEG ~600px, en ArrayBuffer (anciennement Blob, voir utils/photos.js)
   *   largeur    : largeur de la version pleine (pour le ratio d'affichage)
   *   hauteur    : hauteur de la version pleine
   *   ordre      : entier, ordre d'affichage
   */
  journalPhotos: '++id, entreeId',

  /**
   * journalPhotosPleines (versions pleines)
   *   photoId    : = id du record journalPhotos correspondant (clé primaire)
   *   plein      : Blob JPEG ~1600px
   */
  journalPhotosPleines: 'photoId',

  quizLu: 'id, date',

  taquinFait: 'id, date',
  filmsRegardes: 'id, date',
  escapesFaits: 'id, date',
  evenements: 'cle, date',
  surprisesDebloquees: 'id, date',
  casFaits: 'id, date'
});

// ─── Version 3 : Défis / Premières fois (commentaire + date) ──────────────
// Comme pour la v2, les tables précédentes sont conservées automatiquement.
db.version(3).stores({
  /**
   * premieresFoisFaites
   *   nom         : nom du défi (clé vers premieresFois.json)
   *   commentaire : string libre, facultatif
   *   date        : Date JS
   */
  premieresFoisFaites: '++id, nom, date',
});

db.version(4).stores({
  /**
   * tabouFait
   *   id    : id du mot (clé vers tabou.json)
   *   date  : date à laquelle le mot a été réussi
   */
  tabouFait: 'id, date',

});

db.version(5).stores({
  /**
   * duel de vocabulaire
   *   id    : id du mot (clé vers duel-vocabulaire.json)
   *   duelScores  : scores des joueurs
   */
  duelCartesFaites: 'id, date',
  duelScores: 'joueur'
});

db.version(6).stores({
  /**
   * livres lus
   */
  livresLus: 'id, date'
});

db.version(7).stores({
  /**
   * épisodes lus, dans culture
   */
  episodesLus: 'id, date'
});

db.version(8).stores({ 
wordleParties: 'index',
timelineRecords: 'mode'});

db.version(9).stores({ 
bombaFaites: 'id, date',
bombaScores: 'joueur',
escenariosFaits: 'id, date'});

db.version(10).stores({
  /**
   * killerSemaines
   *   semaine   : numéro de semaine depuis DATE_DEBUT (killerLogique.js)
   *   cartes    : [{ joueur: 'martin' | 'chryseis', id, remplacee? }]
   *   repioches : ids des joueurs qui ont déjà repioché cette semaine
   *   date      : date ISO du tirage
   */
  killerSemaines: 'semaine'
});

db.version(11).stores({
  /**
   * Alchimie andine
   *   alchimieDecouvertes : { id (élément, clé vers alchimie.json), date }
   *                         (les 4 éléments de départ n'y sont pas)
   *   alchimieIndices     : { id (élément visé), ingredient (id révélé), date }
   */
  alchimieDecouvertes: 'id, date',
  alchimieIndices: 'id, date'
});

db.version(12).stores({
  /**
   * suppressions — trace de ce qui a été effacé ou décoché, et quand.
   *   cle   : `${table}|${clé naturelle}` (voir sauvegarde/cles.js)
   *   table : nom de la table
   *   date  : date ISO de la suppression
   * Sert à l'import des sauvegardes : un film décoché après la date d'une
   * sauvegarde ne doit pas redevenir « vu » quand on importe cette
   * sauvegarde (règle « le plus récent gagne »).
   */
  suppressions: 'cle, table'
});

db.version(13).stores({
  /**
   * checklistCoches — cases cochées des checklists (donnees/checklists.json)
   *   id   : "<id checklist>:<id élément>"  (ex. "trek:filtre")
   *   date : date ISO où la case a été cochée
   */
  checklistCoches: 'id'
});

db.version(14).stores({
  /**
   * photosNotes — photo jointe à une observation (Pokédex) ou à un avis
   * (Gastronomie). Une par animal / par plat. Voir utils/photosNotes.js.
   *   cle  : "faune|<animal>" ou "gastro|<plat>"
   *   date : date ISO d'ajout (sert aussi à ranger la photo dans la
   *          sauvegarde du bon mois)
   *   miniature, plein : JPEG en ArrayBuffer ; largeur, hauteur
   */
  photosNotes: 'cle, date'
});

// ─── Trace automatique des suppressions ───────────────────────────────────
// Chaque suppression (delete, bulkDelete, clear…) dans une table suivie
// laisse une trace datée dans `suppressions`, sans que les modules aient
// à s'en occuper. Désactivé pendant un import (ecrituresSilencieuses),
// qui gère lui-même ses traces.
//
// Fait avec un « middleware » Dexie et non avec table.hook('deleting') :
// le hook empêchait useLiveQuery de voir les suppressions (une case
// décochée ne se rafraîchissait qu'à l'action suivante).
let silencieux = false;
export function ecrituresSilencieuses(actif) {
  silencieux = actif;
}

db.use({
  stack: 'dbcore',
  name: 'traceSuppressions',
  create(bas) {
    return {
      ...bas,
      table(nomTable) {
        const table = bas.table(nomTable);
        if (TABLES_SANS_SUIVI.has(nomTable)) return table;
        const clePrimaire = table.schema.primaryKey;
        return {
          ...table,
          async mutate(req) {
            if (silencieux || (req.type !== 'delete' && req.type !== 'deleteRange')) {
              return table.mutate(req);
            }
            // Valeurs des enregistrements supprimés (pour la clé naturelle)
            let paires = [];
            try {
              if (req.type === 'delete') {
                const valeurs = await table.getMany({ trans: req.trans, keys: req.keys });
                paires = req.keys.map((k, i) => [k, valeurs[i]]);
              } else {
                const r = await table.query({
                  trans: req.trans,
                  values: true,
                  query: { index: clePrimaire, range: req.range },
                });
                paires = r.result.map((v) => [clePrimaire.extractKey ? clePrimaire.extractKey(v) : undefined, v]);
              }
            } catch (err) {
              console.error('Trace de suppression (lecture) :', err);
            }

            const resultat = await table.mutate(req);

            const date = new Date().toISOString();
            const traces = paires
              .filter(([, v]) => v)
              .map(([k, v]) => ({
                cle: `${nomTable}|${cleNaturelle(nomTable, v, k)}`,
                table: nomTable,
                date,
              }));
            if (traces.length) {
              // Écrit après la fin de la transaction (qui ne contient pas
              // forcément la table `suppressions`).
              req.trans.addEventListener('complete', () => {
                db.suppressions.bulkPut(traces).catch((err) => console.error('Trace de suppression :', err));
              });
            }
            return resultat;
          },
        };
      },
    };
  },
});
