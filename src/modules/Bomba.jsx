import { useState, useMemo, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, RefreshCw, Play, SkipForward, ArrowRight, Trophy } from 'lucide-react';
import { db } from '../db';
import SYLLABES from '../donnees/bomba.json';

/* ════════════════════════════════════════════════════════════════════
   ÉCRAN « BOMBA »
   ──────────────────────────────────────────────────────────────────
   • Syllabes dans ../donnees/bomba.json (schéma : id, syllabe,
     categorie, mots : [{ es, fr }] — 11 à 14 mots courants par
     syllabe, les plus fréquents en premier).
   • Principe : on tire une syllabe ; à tour de rôle, chacun dit un mot
     espagnol qui la contient (n'importe où), sans répéter un mot déjà
     dit. Le premier qui sèche perd la manche.
   • Comme pour Tabou : tirer une carte ("Lancer" ou "Passer") ne
     marque rien. La carte n'est marquée "faite" (table Dexie
     `bombaFaites`, clé = id) que lorsqu'un gagnant est déclaré.
   • Comme pour le Duel : score Martin/Chryséis dans `bombaScores`
     (clé = nom du joueur), indépendant du paquet de cartes.
   • Après chaque manche : liste des mots courants de la syllabe avec
     leur traduction, puis bouton "Carte suivante".
     À ajouter au schéma db.js (nouvelle version) :
       bombaFaites: 'id, date',
       bombaScores: 'joueur'
   ════════════════════════════════════════════════════════════════════ */

const JOUEURS = [
  { id: 'martin', nom: 'Martin', couleur: 'bg-joueur-martin' },
  { id: 'chryseis', nom: 'Chryséis', couleur: 'bg-joueur-chryseis' },
];

function auHasard(liste) {
  return liste.length ? liste[Math.floor(Math.random() * liste.length)] : null;
}

function Entete() {
  return (
    <div className="relative px-5 pt-5 pb-1">
      <Link to="/jeux/mini-jeux" aria-label="Retour"
            className="inline-flex w-[38px] h-[38px] rounded-full items-center justify-center bg-[rgba(255,250,235,0.45)] border border-parchemin-bordure">
        <ArrowLeft className="w-5 h-5 text-encre-douce" strokeWidth={1.9} />
      </Link>
      <h1 className="font-serif uppercase tracking-[2px] text-[25px] text-encre font-semibold text-center -mt-6">Bomba</h1>
      <p className="text-center text-[12.5px] text-sepia mt-0.5">Un mot qui contient la syllabe, chacun son tour</p>
    </div>
  );
}

function JaugeScore({ martin, chryseis, onReinitialiser }) {
  const total = martin + chryseis;
  const pctMartin = total > 0 ? (martin / total) * 100 : 50;
  return (
    <div className="relative px-5 pt-4">
      <div className="flex items-center justify-between text-[12px] text-encre-douce mb-1.5">
        <span className="font-semibold flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-joueur-martin" aria-hidden="true" />Martin — {martin}
        </span>
        <button onClick={onReinitialiser} className="text-[10.5px] font-semibold text-sepia">
          Réinitialiser les scores
        </button>
        <span className="font-semibold flex items-center gap-1.5">
          Chryséis — {chryseis}<span className="w-2.5 h-2.5 rounded-full bg-joueur-chryseis" aria-hidden="true" />
        </span>
      </div>
      <div className="h-2 rounded-full overflow-hidden flex bg-parchemin-bordure">
        <div className="h-full bg-joueur-martin transition-all duration-300" style={{ width: `${pctMartin}%` }} />
        <div className="h-full bg-joueur-chryseis transition-all duration-300" style={{ width: `${100 - pctMartin}%` }} />
      </div>
    </div>
  );
}

function CarteSyllabe({ carte }) {
  return (
    <div className="bg-parchemin-carte border border-parchemin-bordure rounded-2xl shadow-[0_4px_12px_rgba(60,40,20,0.12)] px-6 pt-5 pb-7 text-center">
      <p className="text-[10.5px] uppercase tracking-[0.15em] text-sepia font-semibold">{carte.categorie}</p>
      <p className="font-serif text-[64px] leading-none text-encre font-semibold mt-5 tracking-wide">{carte.syllabe}</p>
      <p className="text-[12.5px] text-encre-douce mt-5 leading-snug">
        Un mot espagnol qui contient <span className="font-semibold text-encre">{carte.syllabe}</span>, n’importe où.
        <br />Pas de répétition : le premier qui sèche perd.
      </p>
    </div>
  );
}

function BilanManche({ carte, gagnant, onSuivante, resteDesCartes }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="text-center">
        <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-vert-cta bg-vert-cta/10 rounded-full px-3 py-1">
          <Trophy className="w-3.5 h-3.5" strokeWidth={2} />Point pour {gagnant}
        </div>
      </div>

      <div className="bg-parchemin-carte border border-parchemin-bordure rounded-2xl shadow-[0_4px_12px_rgba(60,40,20,0.12)] overflow-hidden">
        <div className="px-5 pt-4 pb-3 border-b border-parchemin-bordure flex items-baseline justify-between gap-3">
          <p className="font-serif text-[30px] leading-none text-encre font-semibold">{carte.syllabe}</p>
          <p className="text-[11.5px] text-sepia text-right">Les mots courants à connaître</p>
        </div>
        <ul className="px-5 py-3 flex flex-col divide-y divide-parchemin-bordure">
          {carte.mots.map((m) => (
            <li key={m.es} className="py-1.5 flex items-baseline justify-between gap-3">
              <span className="text-[14.5px] text-encre font-semibold">{m.es}</span>
              <span className="text-[12.5px] text-encre-douce text-right leading-snug">{m.fr}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex justify-center">
        <button onClick={onSuivante}
                className="inline-flex items-center gap-2 bg-vert-cta text-creme font-semibold text-[13.5px] rounded-full px-6 py-3 shadow-[0_8px_18px_rgba(35,64,52,0.35)]">
          {resteDesCartes ? <>Carte suivante<ArrowRight className="w-4 h-4" strokeWidth={2.2} /></> : 'Terminer'}
        </button>
      </div>
    </div>
  );
}

export default function Bomba() {
  const [courante, setCourante] = useState(null);
  const [bilan, setBilan] = useState(null); // { carte, gagnant } après une manche
  const racine = useRef(null);

  const faitesDB = useLiveQuery(() => db.bombaFaites.toArray(), []) ?? [];
  const faitesIds = useMemo(() => new Set(faitesDB.map((f) => f.id)), [faitesDB]);

  const scoresDB = useLiveQuery(() => db.bombaScores.toArray(), []) ?? [];
  const scoreDe = (id) => scoresDB.find((s) => s.joueur === id)?.score ?? 0;
  const martin = scoreDe('martin');
  const chryseis = scoreDe('chryseis');

  const total = SYLLABES.length;
  const faites = SYLLABES.filter((s) => faitesIds.has(s.id)).length;
  const restantes = total - faites;

  const poolTirage = useMemo(
    () => SYLLABES.filter((s) => !faitesIds.has(s.id)),
    [faitesIds]
  );

  // Le conteneur qui défile est <main> (App.jsx) : on remonte en haut à chaque nouvelle étape.
  useEffect(() => {
    racine.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [bilan]);

  function lancer() {
    setBilan(null);
    setCourante(auHasard(poolTirage));
  }

  function passer() {
    const candidats = poolTirage.filter((s) => s.id !== courante?.id);
    setCourante(auHasard(candidats.length ? candidats : poolTirage));
  }

  function declarerGagnant(joueur) {
    if (!courante) return;
    const carteTerminee = courante;
    setBilan({ carte: carteTerminee, gagnant: joueur.nom });
    setCourante(null);

    try {
      db.bombaFaites.put({ id: carteTerminee.id, date: new Date().toISOString() })
        .catch((err) => console.error('Erreur en enregistrant la carte Bomba :', err));
      db.bombaScores.put({ joueur: joueur.id, score: scoreDe(joueur.id) + 1, date: new Date().toISOString() })
        .catch((err) => console.error('Erreur en enregistrant le score Bomba :', err));
    } catch (err) {
      console.error('Erreur en enregistrant la manche Bomba :', err);
    }
  }

  function carteSuivante() {
    const exclue = bilan?.carte.id;
    setBilan(null);
    setCourante(auHasard(poolTirage.filter((s) => s.id !== exclue)));
  }

  function reinitialiserCartes() {
    setCourante(null);
    setBilan(null);
    try {
      db.bombaFaites.bulkDelete(SYLLABES.map((s) => s.id))
        .catch((err) => console.error('Erreur en réinitialisant Bomba :', err));
    } catch (err) {
      console.error('Erreur en réinitialisant Bomba :', err);
    }
  }

  function reinitialiserScores() {
    try {
      db.bombaScores.bulkDelete(JOUEURS.map((j) => j.id))
        .catch((err) => console.error('Erreur en réinitialisant les scores Bomba :', err));
    } catch (err) {
      console.error('Erreur en réinitialisant les scores Bomba :', err);
    }
  }

  const resteApresBilan = bilan ? poolTirage.some((s) => s.id !== bilan.carte.id) : false;

  return (
    <div ref={racine} className="fond-carte relative min-h-full overflow-hidden">
      <div className="vignette-carte" aria-hidden="true" />
      <Entete />

      <JaugeScore martin={martin} chryseis={chryseis} onReinitialiser={reinitialiserScores} />

      {/* Compteur + réinitialiser (cartes uniquement, pas les scores) */}
      <div className="relative px-5 pt-4">
        <div className="flex items-center justify-between text-[12px] text-encre-douce">
          <span>{restantes} / {total} syllabes restantes</span>
          <button onClick={reinitialiserCartes}
                  className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-sepia">
            <RefreshCw className="w-3.5 h-3.5" strokeWidth={2} />Réinitialiser les cartes
          </button>
        </div>
      </div>

      {/* Corps */}
      <div className="relative px-5 pt-5 pb-6">
        {bilan ? (
          <BilanManche carte={bilan.carte} gagnant={bilan.gagnant}
                       onSuivante={carteSuivante} resteDesCartes={resteApresBilan} />
        ) : !courante ? (
          poolTirage.length === 0 ? (
            <div className="bg-parchemin-carte border border-parchemin-bordure rounded-2xl p-6 text-center shadow-[0_4px_12px_rgba(60,40,20,0.12)]">
              <p className="text-[13px] text-encre-douce leading-snug">
                {total === 0
                  ? 'Aucune syllabe pour l’instant — ajoute des cartes dans bomba.json.'
                  : 'Toutes les syllabes ont été jouées ! Réinitialise les cartes pour rejouer.'}
              </p>
            </div>
          ) : (
            <div className="flex justify-center pt-4">
              <button onClick={lancer}
                      className="inline-flex items-center gap-2 bg-vert-cta text-creme font-semibold text-[13.5px] rounded-full px-6 py-3.5 shadow-[0_8px_18px_rgba(35,64,52,0.35)]">
                <Play className="w-4 h-4" strokeWidth={2} fill="currentColor" />Lancer une carte
              </button>
            </div>
          )
        ) : (
          <div className="flex flex-col gap-5">
            <CarteSyllabe carte={courante} />

            <div className="flex justify-center">
              <button onClick={passer}
                      className="inline-flex items-center gap-2 bg-parchemin-carte border border-parchemin-bordure text-encre-douce font-semibold text-[13px] rounded-full px-5 py-2.5">
                <SkipForward className="w-3.5 h-3.5" strokeWidth={2} />Passer
              </button>
            </div>

            {/* Qui a gagné cette manche ? */}
            <div className="flex flex-col gap-2">
              <p className="text-center text-[11px] uppercase tracking-wide text-sepia font-semibold">Qui a gagné ?</p>
              <div className="flex gap-3">
                {JOUEURS.map((j) => (
                  <button key={j.id} onClick={() => declarerGagnant(j)}
                          className="flex-1 flex items-center justify-center gap-2 bg-parchemin-carte border border-parchemin-bordure text-encre font-semibold text-[13.5px] rounded-full py-2.5">
                    <span className={`w-2.5 h-2.5 rounded-full ${j.couleur}`} aria-hidden="true" />{j.nom}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
