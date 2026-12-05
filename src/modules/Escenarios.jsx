import { useState, useMemo, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft, RefreshCw, Play, SkipForward, Eye, EyeOff, Check, MapPin, MessageCircle, Flag, ChevronDown,
} from 'lucide-react';
import { db } from '../db';
import SCENES from '../donnees/escenarios.json';

/* ════════════════════════════════════════════════════════════════════
   ÉCRAN « ESCENARIOS »
   ──────────────────────────────────────────────────────────────────
   • Scènes dans ../donnees/escenarios.json. Schéma :
       id ("r001"… / "c001"…), type ('roles' | 'convaincre'), titre,
       titreFr (traduction affichée sous le titre),
       ton ('Réaliste' | 'Insolite' | 'Absurde'), pays, lieu,
       situation (lue à voix haute — pour 'convaincre', c'est la mission),
       roleA / roleB : { nom, consigne },
       mots : [{ es, fr }], dialogue : [{ qui, texte }]
         (dans le texte : (…) = didascalie, affichée en italique).
   • Déroulé : accueil (filtre par type) → rôles (2 cartes face cachée : on
     touche pour révéler, on retouche pour cacher ; en ouvrir une
     referme l'autre) → jeu (mots utiles) → dialogue d'exemple.
   • Une scène n'est marquée "faite" (table Dexie `escenariosFaits`,
     clé = id) qu'au moment où l'on appuie sur "On a fini". "Passer"
     tire une autre scène sans rien marquer.
     À ajouter au schéma db.js (nouvelle version) :
       escenariosFaits: 'id, date'
   ════════════════════════════════════════════════════════════════════ */

const TYPES = [
  { id: 'tous', label: 'Tout' },
  { id: 'roles', label: 'Deux rôles' },
  { id: 'convaincre', label: 'Convaincre' },
];
const COULEUR_TON = {
  'Réaliste': 'bg-[#5E7A3A]',
  'Insolite': 'bg-[#B67A1E]',
  'Absurde': 'bg-[#8C3B5E]',
};

const PHRASES = [
  { titre: 'Pour convaincre', items: [['Mira…', 'écoute…'], ['Escúchame', 'écoute-moi'], ['¿Sabías que…?', 'tu savais que… ?'], ['Piénsalo', 'réfléchis-y'], ['Te lo prometo', 'je te le promets']] },
  { titre: 'Pour résister', items: [['No me convence', 'ça ne me convainc pas'], ['Ni loco / ni loca', 'même pas en rêve'], ['Lo dudo', 'j’en doute'], ['¿Y eso qué?', 'et alors ?'], ['Dame una prueba', 'donne-moi une preuve'], ['¿Y si sale mal?', 'et si ça tourne mal ?']] },
  { titre: 'Pour céder', items: [['Bueno, puede ser', 'bon, peut-être'], ['Me convenciste', 'tu m’as convaincu'], ['Está bien, tú ganas', 'd’accord, tu as gagné'], ['Trato hecho', 'marché conclu']] },
];

function auHasard(liste) {
  return liste.length ? liste[Math.floor(Math.random() * liste.length)] : null;
}

/* ── Mise en forme du texte ─────────────────────────────────────── */

// « Secret : » en gras dans les consignes.
function Consigne({ texte }) {
  const morceaux = texte.split(/(Secret\s?:)/);
  return (
    <>
      {morceaux.map((m, i) => (/^Secret\s?:$/.test(m)
        ? <strong key={i} className="font-semibold text-terra-700">{m}</strong>
        : <span key={i}>{m}</span>))}
    </>
  );
}

// (didascalie) en italique.
function TexteDialogue({ texte }) {
  const morceaux = texte.split(/(\([^)]*\))/);
  return (
    <>
      {morceaux.map((m, i) => (m.startsWith('(')
        ? <em key={i} className="text-sepia">{m}</em>
        : <span key={i}>{m}</span>))}
    </>
  );
}

/* ── Petits composants ──────────────────────────────────────────── */

function Entete({ onMenu }) {
  return (
    <div className="relative px-5 pt-5 pb-1">
      {onMenu ? (
        <button onClick={onMenu} aria-label="Retour au menu Escenarios"
                className="inline-flex w-[38px] h-[38px] rounded-full items-center justify-center bg-[rgba(255,250,235,0.45)] border border-parchemin-bordure">
          <ArrowLeft className="w-5 h-5 text-encre-douce" strokeWidth={1.9} />
        </button>
      ) : (
        <Link to="/jeux/mini-jeux" aria-label="Retour"
              className="inline-flex w-[38px] h-[38px] rounded-full items-center justify-center bg-[rgba(255,250,235,0.45)] border border-parchemin-bordure">
          <ArrowLeft className="w-5 h-5 text-encre-douce" strokeWidth={1.9} />
        </Link>
      )}
      <h1 className="font-serif uppercase tracking-[2px] text-[25px] text-encre font-semibold text-center -mt-6">Escenarios</h1>
      <p className="text-center text-[12.5px] text-sepia mt-0.5">Des scènes à jouer en espagnol</p>
    </div>
  );
}

function Puces({ options, valeur, onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map(({ id, label }) => {
        const actif = valeur === id;
        return (
          <button key={id} onClick={() => onChange(id)}
                  className={actif
                    ? 'text-[12px] font-semibold rounded-full px-3 py-1.5 bg-encre text-creme border border-encre'
                    : 'text-[12px] font-semibold rounded-full px-3 py-1.5 bg-parchemin-carte text-encre-douce border border-parchemin-bordure'}>
            {label}
          </button>
        );
      })}
    </div>
  );
}

function BadgeTon({ ton }) {
  return (
    <span className={`shrink-0 text-[10px] font-semibold uppercase tracking-wide text-creme rounded-full px-2.5 py-1 ${COULEUR_TON[ton] ?? 'bg-sepia'}`}>
      {ton}
    </span>
  );
}

function EnteteScene({ scene }) {
  return (
    <div className="bg-parchemin-carte border border-parchemin-bordure rounded-2xl shadow-[0_4px_12px_rgba(60,40,20,0.12)] px-4 pt-3.5 pb-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10.5px] uppercase tracking-[0.15em] text-sepia font-semibold">
            {scene.type === 'roles' ? 'Deux rôles' : 'Convaincre'}
          </p>
          <h2 lang="es" className="font-serif text-[22px] leading-tight text-encre font-semibold mt-0.5">{scene.titre}</h2>
          {scene.titreFr && <p className="font-serif italic text-[14px] leading-snug text-sepia">{scene.titreFr}</p>}
          <p className="flex items-center gap-1 text-[11.5px] text-encre-douce mt-1.5">
            <MapPin className="w-3 h-3 shrink-0" strokeWidth={2} />{scene.pays} · {scene.lieu}
          </p>
        </div>
        <BadgeTon ton={scene.ton} />
      </div>
      <p lang="fr" className="text-[13.5px] text-encre leading-relaxed mt-3 italic text-justify hyphens-auto">{scene.situation}</p>
    </div>
  );
}

function libelleRole(scene, lettre) {
  return `Rôle ${lettre} — ${scene[lettre === 'A' ? 'roleA' : 'roleB'].nom}`;
}

function ContenuRole({ scene, lettre }) {
  const role = lettre === 'A' ? scene.roleA : scene.roleB;
  return (
    <>
      <p className="text-[11px] uppercase tracking-[0.12em] text-terra-500 font-semibold">{libelleRole(scene, lettre)}</p>
      <p lang="fr" className="text-[14px] text-encre leading-relaxed mt-1.5 text-justify hyphens-auto"><Consigne texte={role.consigne} /></p>
    </>
  );
}

/* Carte qui se retourne : face cachée par défaut, on touche pour lire, on retouche pour cacher. */
function CarteSecrete({ scene, lettre, retournee, vue, onToggle }) {
  const face = { gridArea: '1 / 1', backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' };
  return (
    <button onClick={onToggle} aria-pressed={retournee}
            aria-label={retournee ? `Cacher le rôle ${lettre}` : `Révéler le rôle ${lettre}`}
            className="block w-full text-left" style={{ perspective: '1200px' }}>
      <div className="grid transition-transform duration-500 ease-out"
           style={{ transformStyle: 'preserve-3d', WebkitTransformStyle: 'preserve-3d', transform: retournee ? 'rotateY(180deg)' : 'rotateY(0deg)' }}>
        {/* Dos (face cachée) */}
        {/* Pas de .texture-cuir ici : ses enfants positionnés traversent backface-visibility sur Safari. */}
        <div style={face}
             className="rounded-2xl bg-terra-700 border border-creme/15 shadow-[0_8px_22px_rgba(40,20,8,0.28)] p-1.5 min-h-[132px] flex">
          <div className="flex-1 rounded-[13px] border border-dashed border-creme/25 px-4 py-4 flex flex-col items-center justify-center text-center">
            <p className="font-serif text-[34px] leading-none text-creme font-semibold">{lettre}</p>
            <p className="text-[12px] text-creme/80 mt-2">{lettre === 'A' ? scene.roleA.nom : scene.roleB.nom}</p>
            <p className="inline-flex items-center gap-1.5 text-[11.5px] text-creme/70 mt-3">
              {vue
                ? <><Check className="w-3.5 h-3.5" strokeWidth={2.5} />Déjà lu · touche pour relire</>
                : <><Eye className="w-3.5 h-3.5" strokeWidth={2} />Touche pour voir ton rôle, en secret</>}
            </p>
          </div>
        </div>
        {/* Face (rôle révélé) */}
        <div style={{ ...face, transform: 'rotateY(180deg)' }}
             className="rounded-2xl bg-parchemin-carte border border-parchemin-bordure shadow-[0_4px_12px_rgba(60,40,20,0.12)] px-4 py-4 flex flex-col">
          <div className="flex-1"><ContenuRole scene={scene} lettre={lettre} /></div>
          <p className="inline-flex items-center gap-1.5 text-[11px] text-sepia mt-3 self-end">
            <EyeOff className="w-3.5 h-3.5" strokeWidth={2} />Touche pour cacher
          </p>
        </div>
      </div>
    </button>
  );
}

function MotsUtiles({ mots }) {
  return (
    <div className="bg-parchemin-carte border border-parchemin-bordure rounded-2xl shadow-[0_4px_12px_rgba(60,40,20,0.12)] px-4 py-3.5">
      <p className="text-[11px] uppercase tracking-[0.12em] text-terra-500 font-semibold">Mots utiles</p>
      <ul className="mt-2 flex flex-col divide-y divide-parchemin-bordure">
        {mots.map((m) => (
          <li key={m.es} className="py-1.5 flex items-baseline justify-between gap-3">
            <span className="text-[14.5px] text-encre font-semibold">{m.es}</span>
            <span className="text-[12.5px] text-encre-douce text-right">{m.fr}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PhrasesUtiles() {
  const [ouvert, setOuvert] = useState(false);
  return (
    <div className="bg-parchemin-carte border border-parchemin-bordure rounded-2xl shadow-[0_4px_12px_rgba(60,40,20,0.12)]">
      <button onClick={() => setOuvert((o) => !o)} className="w-full flex items-center justify-between px-4 py-3">
        <span className="text-[11px] uppercase tracking-[0.12em] text-terra-500 font-semibold">Phrases pour convaincre… ou résister</span>
        <ChevronDown className={`w-4 h-4 text-sepia transition-transform ${ouvert ? 'rotate-180' : ''}`} strokeWidth={2} />
      </button>
      {ouvert && (
        <div className="px-4 pb-3.5 flex flex-col gap-3">
          {PHRASES.map((g) => (
            <div key={g.titre}>
              <p className="text-[12px] font-semibold text-encre">{g.titre}</p>
              <ul className="mt-1 flex flex-col gap-0.5">
                {g.items.map(([es, fr]) => (
                  <li key={es} className="text-[13px] text-encre-douce">
                    <span className="font-semibold text-encre">{es}</span> — {fr}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Dialogue({ lignes }) {
  const premier = lignes[0]?.qui;
  return (
    <div className="bg-[#efe2c8] border border-parchemin-bordure rounded-2xl shadow-[0_4px_12px_rgba(60,40,20,0.12)] px-4 py-4">
      <p className="font-serif italic text-[18px] text-terra-500">Ejemplo de diálogo</p>
      <p className="text-[11.5px] text-sepia mb-3">Une façon parmi d’autres de jouer la scène</p>
      <div className="flex flex-col gap-2">
        {lignes.map((l, i) => (
          <p key={i} lang="es" className="text-[14px] text-encre leading-relaxed text-justify hyphens-auto">
            <span className={`font-semibold ${l.qui === premier ? 'text-terra-700' : 'text-[#3d5a73]'}`}>{l.qui} :</span>{' '}
            <TexteDialogue texte={l.texte} />
          </p>
        ))}
      </div>
    </div>
  );
}

function BoutonPrincipal({ onClick, children, desactive = false }) {
  return (
    <button onClick={onClick} disabled={desactive}
            className={desactive
              ? 'inline-flex items-center gap-2 bg-vert-cta/40 text-creme font-semibold text-[13.5px] rounded-full px-6 py-3 cursor-not-allowed'
              : 'inline-flex items-center gap-2 bg-vert-cta text-creme font-semibold text-[13.5px] rounded-full px-6 py-3 shadow-[0_8px_18px_rgba(35,64,52,0.35)]'}>
      {children}
    </button>
  );
}

function BoutonSecondaire({ onClick, children }) {
  return (
    <button onClick={onClick}
            className="inline-flex items-center gap-2 bg-parchemin-carte border border-parchemin-bordure text-encre-douce font-semibold text-[13px] rounded-full px-5 py-2.5">
      {children}
    </button>
  );
}

/* ── Écran principal ────────────────────────────────────────────── */

export default function Escenarios() {
  const [phase, setPhase] = useState('accueil'); // accueil | roles | jeu | dialogue
  const [scene, setScene] = useState(null);
  const [filtreType, setFiltreType] = useState('tous');
  const [revelee, setRevelee] = useState(null); // null | 'A' | 'B'
  const [vues, setVues] = useState({ A: false, B: false });
  const racine = useRef(null);

  const faitesDB = useLiveQuery(() => db.escenariosFaits.toArray(), []) ?? [];
  const faitesIds = useMemo(() => new Set(faitesDB.map((f) => f.id)), [faitesDB]);

  const filtrees = useMemo(
    () => SCENES.filter((s) => filtreType === 'tous' || s.type === filtreType),
    [filtreType]
  );
  const poolTirage = useMemo(() => filtrees.filter((s) => !faitesIds.has(s.id)), [filtrees, faitesIds]);
  const faitesFiltrees = filtrees.length - poolTirage.length;

  // Le conteneur qui défile est <main> (App.jsx) : on remonte en haut à chaque étape.
  useEffect(() => {
    racine.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [phase, scene]);

  function demarrer(nouvelle) {
    setScene(nouvelle);
    setRevelee(null);
    setVues({ A: false, B: false });
    setPhase(nouvelle ? 'roles' : 'accueil');
  }

  function lancer() {
    demarrer(auHasard(poolTirage));
  }

  function passer() {
    const candidats = poolTirage.filter((s) => s.id !== scene?.id);
    demarrer(auHasard(candidats.length ? candidats : poolTirage));
  }

  function basculer(lettre) {
    // Ouvrir une carte referme l'autre : un seul rôle visible à la fois.
    setRevelee((r) => (r === lettre ? null : lettre));
    setVues((v) => ({ ...v, [lettre]: true }));
  }

  function commencer() {
    setRevelee(null);
    setPhase('jeu');
  }

  function terminer() {
    if (!scene) return;
    setRevelee(null);
    setPhase('dialogue');
    try {
      db.escenariosFaits.put({ id: scene.id, date: new Date().toISOString() })
        .catch((err) => console.error('Erreur en enregistrant la scène :', err));
    } catch (err) {
      console.error('Erreur en enregistrant la scène :', err);
    }
  }

  function sceneSuivante() {
    demarrer(auHasard(poolTirage.filter((s) => s.id !== scene?.id)));
  }

  function menu() {
    setScene(null);
    setRevelee(null);
    setPhase('accueil');
  }

  function reinitialiser() {
    menu();
    try {
      db.escenariosFaits.bulkDelete(SCENES.map((s) => s.id))
        .catch((err) => console.error('Erreur en réinitialisant Escenarios :', err));
    } catch (err) {
      console.error('Erreur en réinitialisant Escenarios :', err);
    }
  }

  const deuxVues = vues.A && vues.B;
  const resteApres = poolTirage.some((s) => s.id !== scene?.id);

  return (
    <div ref={racine} className="fond-carte relative min-h-full overflow-hidden">
      <div className="vignette-carte" aria-hidden="true" />
      <Entete onMenu={phase === 'accueil' ? null : menu} />

      {/* ── Accueil : filtres + lancement ── */}
      {phase === 'accueil' && (
        <div className="relative px-5 pt-4 pb-6 flex flex-col gap-4">
          <div>
            <div className="flex items-center justify-between text-[12px] text-encre-douce mb-1.5">
              <span>{faitesFiltrees} jouée(s) · {poolTirage.length} restante(s)</span>
              <button onClick={reinitialiser} className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-sepia">
                <RefreshCw className="w-3.5 h-3.5" strokeWidth={2} />Réinitialiser
              </button>
            </div>
            <div className="h-1.5 rounded-full bg-parchemin-bordure overflow-hidden">
              <div className="h-full bg-vert-cta rounded-full transition-all duration-300"
                   style={{ width: filtrees.length ? `${(faitesFiltrees / filtrees.length) * 100}%` : '0%' }} />
            </div>
          </div>

          <div className="bg-parchemin-carte border border-parchemin-bordure rounded-2xl shadow-[0_4px_12px_rgba(60,40,20,0.12)] px-4 py-3.5">
            <p className="text-[11px] uppercase tracking-[0.12em] text-sepia font-semibold mb-1.5">Type de scène</p>
            <Puces options={TYPES} valeur={filtreType} onChange={setFiltreType} />
          </div>

          <div lang="fr" className="bg-parchemin-carte/80 border border-parchemin-bordure rounded-2xl px-4 py-3.5 text-[12.5px] text-encre-douce leading-relaxed text-justify hyphens-auto flex flex-col gap-1.5">
            <p><span className="font-semibold text-encre">Deux rôles</span> — chacun a son rôle et souvent un secret. Jouez jusqu’à ce que la situation se résolve, puis révélez vos secrets.</p>
            <p><span className="font-semibold text-encre">Convaincre</span> — A doit convaincre B. Le sceptique répond, objecte, réclame des preuves, et cède quand sa condition secrète est remplie.</p>
          </div>

          <div className="flex justify-center pt-1">
            {poolTirage.length === 0 ? (
              <p className="text-[13px] text-encre-douce text-center">
                {filtrees.length === 0
                  ? 'Aucune scène pour ces filtres.'
                  : 'Toutes les scènes de cette sélection ont été jouées ! Change de filtre ou réinitialise.'}
              </p>
            ) : (
              <BoutonPrincipal onClick={lancer}>
                <Play className="w-4 h-4" strokeWidth={2} fill="currentColor" />Lancer une scène
              </BoutonPrincipal>
            )}
          </div>
        </div>
      )}

      {/* ── Rôles : deux cartes face cachée ── */}
      {phase === 'roles' && scene && (
        <div className="relative px-5 pt-4 pb-6 flex flex-col gap-3.5">
          <EnteteScene scene={scene} />
          <p lang="fr" className="text-[12px] text-sepia leading-snug px-1 text-justify hyphens-auto">
            Chacun à son tour touche sa carte pour lire son rôle en secret, puis la retouche pour la cacher.
          </p>
          <CarteSecrete scene={scene} lettre="A" retournee={revelee === 'A'} vue={vues.A} onToggle={() => basculer('A')} />
          <CarteSecrete scene={scene} lettre="B" retournee={revelee === 'B'} vue={vues.B} onToggle={() => basculer('B')} />
          <div className="flex flex-col items-center gap-3 pt-2">
            <BoutonPrincipal onClick={commencer} desactive={!deuxVues}>
              <Play className="w-4 h-4" strokeWidth={2} fill="currentColor" />C’est parti !
            </BoutonPrincipal>
            {!deuxVues && <p className="text-[11.5px] text-sepia -mt-1">Les deux rôles doivent avoir été lus.</p>}
            <BoutonSecondaire onClick={passer}>
              <SkipForward className="w-3.5 h-3.5" strokeWidth={2} />Une autre scène
            </BoutonSecondaire>
          </div>
        </div>
      )}

      {/* ── Jeu : mots utiles ── */}
      {phase === 'jeu' && scene && (
        <div className="relative px-5 pt-4 pb-6 flex flex-col gap-3.5">
          <EnteteScene scene={scene} />
          <MotsUtiles mots={scene.mots} />
          {scene.type === 'convaincre' && <PhrasesUtiles />}
          <div className="flex justify-center pt-1">
            <BoutonPrincipal onClick={terminer}>
              <Flag className="w-4 h-4" strokeWidth={2} />On a fini
            </BoutonPrincipal>
          </div>
          <p className="text-center text-[11.5px] text-sepia pt-2">Besoin de relire ton rôle ?</p>
          <CarteSecrete scene={scene} lettre="A" retournee={revelee === 'A'} vue={vues.A} onToggle={() => basculer('A')} />
          <CarteSecrete scene={scene} lettre="B" retournee={revelee === 'B'} vue={vues.B} onToggle={() => basculer('B')} />
        </div>
      )}

      {/* ── Dialogue d'exemple ── */}
      {phase === 'dialogue' && scene && (
        <div className="relative px-5 pt-4 pb-6 flex flex-col gap-3.5">
          <EnteteScene scene={scene} />
          <div className="bg-parchemin-carte border border-parchemin-bordure rounded-2xl shadow-[0_4px_12px_rgba(60,40,20,0.12)] px-4 py-3.5 flex flex-col gap-3">
            <p className="text-[11px] uppercase tracking-[0.12em] text-sepia font-semibold">Les secrets</p>
            <div><ContenuRole scene={scene} lettre="A" /></div>
            <div className="border-t border-parchemin-bordure pt-3"><ContenuRole scene={scene} lettre="B" /></div>
          </div>
          <Dialogue lignes={scene.dialogue} />
          <div className="flex flex-col items-center gap-3 pt-1">
            {resteApres ? (
              <BoutonPrincipal onClick={sceneSuivante}>
                <MessageCircle className="w-4 h-4" strokeWidth={2} />Scène suivante
              </BoutonPrincipal>
            ) : (
              <p className="text-[13px] text-encre-douce text-center">C’était la dernière scène de cette sélection !</p>
            )}
            <BoutonSecondaire onClick={menu}>Changer de filtres</BoutonSecondaire>
          </div>
        </div>
      )}
    </div>
  );
}