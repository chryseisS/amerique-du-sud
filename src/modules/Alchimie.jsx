import { useState, useMemo, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft, Lightbulb, Search, X, ChevronDown, Award, Plus, Equal, RotateCcw, Sparkles,
} from 'lucide-react';
import { db } from '../db';
import {
  CATEGORIES, ELEMENTS, PAR_ID, CATEGORIE_PAR_ID, DEPART, A_DECOUVRIR, INDICE_TOUS_LES,
  combiner, estFinal, couleurDe, imageDe, miniatureDe, choisirIndice, progressionCategorie, normaliser, nbGraphemes,
  signalerDecouverte,
} from '../alchimieLogique';

/* ════════════════════════════════════════════════════════════════════
   ÉCRAN « ALCHIMIE ANDINE »  — route /jeux/mini-jeux/alchimie
   ──────────────────────────────────────────────────────────────────
   • Données et logique : ../donnees/alchimie.json, ../alchimieLogique.js
   • Atelier : on combine deux éléments
       – en touchant l'un puis l'autre (ils passent dans le chaudron),
       – ou en faisant glisser l'un sur l'autre (appui long sur téléphone,
         glisser direct à la souris). On peut aussi lâcher sur le chaudron.
     Un appui long sans bouger ouvre la fiche de l'élément.
   • Carnet : tous les éléments par catégorie, jauges et badges.
   • Indices : 1 toutes les 5 découvertes ; un indice révèle un ingrédient
     d'un élément pas encore trouvé mais déjà fabricable.
   • Dexie (nouvelle version de db.js) :
       alchimieDecouvertes: 'id, date'   (les 4 éléments de départ n'y sont pas)
       alchimieIndices:     'id, date'   ({ id: élément visé, ingredient })
   • Chaque découverte appelle declencherEvenement('alchimie', nom).
   • Illustrations (script generer_images_alchimie.py) :
       public/images/alchimie/<id>.webp       → grande image de la fiche
       public/images/alchimie/mini/<id>.webp  → pastilles (grille, carnet, chaudron)
     Tant qu'une image manque, l'emoji du JSON s'affiche à la place.
   ════════════════════════════════════════════════════════════════════ */

const REGLES = [
  ['Combiner', 'Touche deux éléments, ou fais glisser l’un sur l’autre. L’ordre ne compte pas, et on peut combiner un élément avec lui-même.'],
  ['Réutiliser', 'Un élément découvert ne s’épuise jamais.'],
  ['Éléments finaux ★', 'Ils ne se combinent plus avec rien. Le filtre « Masquer ★ » les cache de l’atelier.'],
  ['Indices', `Toutes les ${INDICE_TOUS_LES} découvertes, tu gagnes un indice : il révèle un ingrédient d’un élément que tu peux déjà fabriquer.`],
  ['Badges', 'Complète une catégorie pour gagner son badge. Trois éléments secrets mènent au dernier élément du jeu.'],
];

const DELAI_APPUI_LONG = 230; // ms avant que l'élément « colle » au doigt

/* ── Petits composants ──────────────────────────────────────────── */

function Entete() {
  return (
    <div className="relative px-5 pt-5 pb-1">
      <Link to="/jeux/mini-jeux" aria-label="Retour"
            className="inline-flex w-[38px] h-[38px] rounded-full items-center justify-center bg-[rgba(255,250,235,0.45)] border border-parchemin-bordure">
        <ArrowLeft className="w-5 h-5 text-encre-douce" strokeWidth={1.9} />
      </Link>
      <h1 className="font-serif uppercase tracking-[2px] text-[23px] text-encre font-semibold text-center -mt-6">Alchimie andine</h1>
      <p className="text-center text-[12.5px] text-sepia mt-0.5">De l’eau et du feu jusqu’au Machu Picchu</p>
    </div>
  );
}

// Mémorise, pour la session, les miniatures déjà chargées ou introuvables :
// pas de clignotement quand la grille se réaffiche, pas de requêtes inutiles.
const MINIATURES_OK = new Set();
const MINIATURES_ABSENTES = new Set();

function Pastille({ el, taille = 52 }) {
  // key : repartir d'un état propre quand la pastille change d'élément (chaudron, glisser)
  return <PastilleImage key={el.id} el={el} taille={taille} />;
}

function PastilleImage({ el, taille }) {
  const couleur = couleurDe(el);
  const double = nbGraphemes(el.emoji) > 1;
  const [etat, setEtat] = useState(() =>
    (MINIATURES_OK.has(el.id) ? 'ok' : MINIATURES_ABSENTES.has(el.id) ? 'absente' : 'chargement'));
  return (
    <span className="relative shrink-0 rounded-full flex items-center justify-center border-2 overflow-hidden"
          style={{ width: taille, height: taille, borderColor: couleur, backgroundColor: `${couleur}1f`, fontSize: Math.round(taille * (double ? 0.3 : 0.5)) }}>
      {etat !== 'ok' && <span className="leading-none">{el.emoji}</span>}
      {etat !== 'absente' && (
        <img src={miniatureDe(el)} alt="" loading="lazy" decoding="async" draggable={false}
             onLoad={() => { MINIATURES_OK.add(el.id); setEtat('ok'); }}
             onError={() => { MINIATURES_ABSENTES.add(el.id); setEtat('absente'); }}
             className={`absolute inset-0 w-full h-full object-cover pointer-events-none transition-opacity duration-200 ${etat === 'ok' ? 'opacity-100' : 'opacity-0'}`} />
      )}
    </span>
  );
}

function PastilleVide({ taille = 52 }) {
  return (
    <span className="shrink-0 rounded-full flex items-center justify-center border-2 border-dashed border-encre/20 bg-[#5a4a36]/5 text-encre/30 font-serif font-semibold"
          style={{ width: taille, height: taille, fontSize: Math.round(taille * 0.4) }}>
      ?
    </span>
  );
}

function Progression({ trouves, total }) {
  return (
    <div>
      <div className="flex items-center justify-between text-[12px] text-encre-douce mb-1.5">
        <span><span className="font-semibold text-encre">{trouves}</span> / {total} éléments découverts</span>
        <span>{Math.round((trouves / total) * 100)} %</span>
      </div>
      <div className="h-1.5 rounded-full bg-parchemin-bordure overflow-hidden">
        <div className="h-full bg-vert-cta rounded-full transition-all duration-500" style={{ width: `${(trouves / total) * 100}%` }} />
      </div>
    </div>
  );
}

function Onglets({ valeur, onChange }) {
  return (
    <div className="flex gap-1.5 p-1 rounded-full bg-[#5a4a36]/10 border border-parchemin-bordure">
      {[['atelier', 'Atelier'], ['carnet', 'Carnet']].map(([id, label]) => (
        <button key={id} onClick={() => onChange(id)}
                className={valeur === id
                  ? 'flex-1 text-[13px] font-semibold rounded-full py-1.5 bg-encre text-creme'
                  : 'flex-1 text-[13px] font-semibold rounded-full py-1.5 text-encre-douce'}>
          {label}
        </button>
      ))}
    </div>
  );
}

function Puce({ actif, onClick, children, couleur }) {
  return (
    <button onClick={onClick}
            className={actif
              ? 'shrink-0 text-[12px] font-semibold rounded-full px-3 py-1.5 text-creme border'
              : 'shrink-0 text-[12px] font-semibold rounded-full px-3 py-1.5 bg-parchemin-carte text-encre-douce border border-parchemin-bordure'}
            style={actif ? { backgroundColor: couleur ?? '#33210f', borderColor: couleur ?? '#33210f' } : undefined}>
      {children}
    </button>
  );
}

function Case({ el, etat, onClick, dataChaudron }) {
  // etat : 'vide' | 'plein' | 'echec' | 'succes'
  const anneau = etat === 'echec' ? 'ring-2 ring-terra-500' : etat === 'succes' ? 'ring-2 ring-vert-cta' : '';
  return (
    <button onClick={onClick} data-chaudron={dataChaudron} disabled={!onClick}
            className={`w-[54px] h-[54px] rounded-full flex items-center justify-center ${anneau}`}>
      {el ? <Pastille el={el} taille={50} /> : (
        <span className="w-[50px] h-[50px] rounded-full border-2 border-dashed border-encre/25 flex items-center justify-center text-encre/30 font-serif text-[20px]">
          {etat === 'echec' ? '✗' : '?'}
        </span>
      )}
    </button>
  );
}

/* Illustration de la fiche : l'emoji reste visible tant que l'image charge, ou si elle n'existe pas encore. */
function Illustration({ el }) {
  const [etat, setEtat] = useState('chargement'); // chargement | ok | absente
  const couleur = couleurDe(el);
  return (
    <div className="relative mx-auto mt-2 w-full max-w-[250px] aspect-square rounded-2xl overflow-hidden border-2"
         style={{ borderColor: couleur, backgroundColor: `${couleur}14` }}>
      {etat !== 'ok' && (
        <div className="absolute inset-0 flex items-center justify-center">
          <Pastille el={el} taille={84} />
        </div>
      )}
      {etat !== 'absente' && (
        <img src={imageDe(el)} alt={el.nom} decoding="async" draggable={false}
             onLoad={() => setEtat('ok')} onError={() => setEtat('absente')}
             className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${etat === 'ok' ? 'opacity-100' : 'opacity-0'}`} />
      )}
    </div>
  );
}

function FicheModal({ fiche, onFermer }) {
  const el = PAR_ID.get(fiche.id);
  const cat = CATEGORIE_PAR_ID.get(el.categorie);
  const [a, b] = (el.recette ?? []).map((id) => PAR_ID.get(id));
  const final = estFinal(el.id);
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 px-6 anim-fondu" onClick={onFermer}>
      <div className="relative w-full max-w-[350px] max-h-[88dvh] overflow-y-auto bg-parchemin-carte border border-parchemin-bordure rounded-2xl p-5 text-center shadow-[0_12px_32px_rgba(0,0,0,0.35)] anim-carte-pop"
           onClick={(e) => e.stopPropagation()}>
        <button onClick={onFermer} aria-label="Fermer" className="absolute top-3 right-3 text-encre-douce">
          <X className="w-5 h-5" strokeWidth={2} />
        </button>
        {fiche.nouveau && (
          <p className="inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.15em] font-semibold" style={{ color: cat.couleur }}>
            <Sparkles className="w-3.5 h-3.5" strokeWidth={2} />Nouvel élément
          </p>
        )}
        <Illustration key={el.id} el={el} />
        <h2 className="font-serif text-[24px] leading-tight text-encre font-semibold mt-3">{el.nom}{final ? ' ★' : ''}</h2>
        {el.quechua && <p className="font-serif italic text-[15px] text-sepia">{el.quechua}</p>}
        <span className="inline-block mt-2 text-[10px] font-semibold uppercase tracking-wide text-creme rounded-full px-2.5 py-0.5"
              style={{ backgroundColor: cat.couleur }}>
          {cat.nom}
        </span>
        {a && b && (
          <p className="text-[12.5px] text-encre-douce mt-3">
            {a.emoji} {a.nom} <span className="text-sepia">+</span> {b.emoji} {b.nom}
          </p>
        )}
        <p lang="fr" className="text-[14px] text-encre leading-relaxed mt-3 text-justify hyphens-auto">{el.fiche}</p>
        {final && <p className="text-[11.5px] text-sepia mt-3">★ Élément final : il ne se combine plus avec rien.</p>}
        {fiche.badge && (
          <div className="mt-4 rounded-xl px-3 py-2.5 bg-vert-cta/10 border border-vert-cta/30 text-vert-cta text-[13px] font-semibold inline-flex items-center gap-1.5">
            <Award className="w-4 h-4" strokeWidth={2} />Badge débloqué : {fiche.badge}
          </div>
        )}
        {fiche.tout && (
          <p className="font-serif text-[17px] text-vert-cta font-semibold mt-4">¡Felicidades ! Tout est découvert.</p>
        )}
        <div className="mt-5">
          <button onClick={onFermer}
                  className="inline-flex items-center gap-2 bg-vert-cta text-creme font-semibold text-[13.5px] rounded-full px-6 py-2.5 shadow-[0_8px_18px_rgba(35,64,52,0.35)]">
            Continuer
          </button>
        </div>
      </div>
    </div>
  );
}

function Regles() {
  const [ouvert, setOuvert] = useState(false);
  return (
    <div className="bg-parchemin-carte border border-parchemin-bordure rounded-2xl shadow-[0_4px_12px_rgba(60,40,20,0.12)]">
      <button onClick={() => setOuvert((o) => !o)} className="w-full flex items-center justify-between px-4 py-3">
        <span className="text-[11px] uppercase tracking-[0.12em] text-terra-500 font-semibold">Les règles</span>
        <ChevronDown className={`w-4 h-4 text-sepia transition-transform ${ouvert ? 'rotate-180' : ''}`} strokeWidth={2} />
      </button>
      {ouvert && (
        <div lang="fr" className="px-4 pb-3.5 flex flex-col gap-2">
          {REGLES.map(([titre, texte]) => (
            <p key={titre} className="text-[12.5px] text-encre-douce leading-relaxed text-justify hyphens-auto">
              <span className="font-semibold text-encre">{titre}</span> — {texte}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

function Carnet({ decouverts, onOuvrir, onRecommencer }) {
  const [confirmer, setConfirmer] = useState(false);
  const badgesGagnes = CATEGORIES.filter((c) => c.badge && progressionCategorie(c.id, decouverts).complete);
  const nbBadges = CATEGORIES.filter((c) => c.badge).length;

  return (
    <div className="relative px-5 pt-4 pb-6 flex flex-col gap-3.5">
      <div className="bg-parchemin-carte border border-parchemin-bordure rounded-2xl shadow-[0_4px_12px_rgba(60,40,20,0.12)] px-4 py-3">
        <p className="text-[11px] uppercase tracking-[0.12em] text-sepia font-semibold">Badges · {badgesGagnes.length} / {nbBadges}</p>
        <div className="flex flex-wrap gap-1.5 mt-2">
          {CATEGORIES.filter((c) => c.badge).map((c) => {
            const ok = badgesGagnes.includes(c);
            const cache = c.id === 'secrets' && !ok;
            return (
              <span key={c.id}
                    className={ok
                      ? 'inline-flex items-center gap-1 text-[11.5px] font-semibold text-creme rounded-full px-2.5 py-1'
                      : 'inline-flex items-center gap-1 text-[11.5px] font-semibold text-encre/40 bg-[#5a4a36]/8 border border-dashed border-encre/20 rounded-full px-2.5 py-1'}
                    style={ok ? { backgroundColor: c.couleur } : undefined}>
                <Award className="w-3.5 h-3.5" strokeWidth={2} />{cache ? '???' : c.badge}
              </span>
            );
          })}
        </div>
      </div>

      {CATEGORIES.map((cat) => {
        const membres = ELEMENTS.filter((e) => e.categorie === cat.id);
        const { trouves, total, complete } = progressionCategorie(cat.id, decouverts);
        const secret = cat.id === 'secrets' && trouves === 0;
        return (
          <section key={cat.id} className="bg-parchemin-carte/85 border border-parchemin-bordure rounded-2xl px-3.5 py-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-serif text-[16px] text-encre font-semibold">{secret ? 'Éléments secrets' : cat.nom}</h3>
              <span className="text-[11.5px] text-encre-douce shrink-0">{complete && cat.badge ? '🏅 ' : ''}{trouves} / {total}</span>
            </div>
            <div className="h-1.5 rounded-full bg-parchemin-bordure mt-1.5 overflow-hidden">
              <div className="h-full rounded-full transition-all duration-500" style={{ width: `${(trouves / total) * 100}%`, backgroundColor: cat.couleur }} />
            </div>
            <div className="grid grid-cols-5 gap-x-1 gap-y-2.5 mt-3">
              {membres.map((e) => (decouverts.has(e.id) ? (
                <button key={e.id} onClick={() => onOuvrir(e.id)} className="flex flex-col items-center gap-1 min-w-0">
                  <Pastille el={e} taille={44} />
                  <span className="text-[10.5px] leading-tight text-encre text-center line-clamp-2 break-words w-full">
                    {e.nom}{estFinal(e.id) ? ' ★' : ''}
                  </span>
                </button>
              ) : (
                <div key={e.id} className="flex flex-col items-center gap-1 min-w-0" aria-label="Élément pas encore découvert">
                  <PastilleVide taille={44} />
                  <span className="text-[10.5px] leading-tight text-encre/30 text-center">???</span>
                </div>
              )))}
            </div>
          </section>
        );
      })}

      <Regles />

      <div className="flex justify-center pt-1">
        {!confirmer ? (
          <button onClick={() => setConfirmer(true)} className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-sepia">
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={2} />Recommencer la partie
          </button>
        ) : (
          <span className="inline-flex items-center gap-2 text-[12px] text-encre-douce">
            Tout effacer ?
            <button onClick={() => { setConfirmer(false); onRecommencer(); }}
                    className="font-semibold text-creme bg-terra-500 rounded-full px-3 py-1">Oui</button>
            <button onClick={() => setConfirmer(false)}
                    className="font-semibold text-encre-douce bg-[#5a4a36]/10 rounded-full px-3 py-1">Non</button>
          </span>
        )}
      </div>
    </div>
  );
}

/* ── Écran principal ────────────────────────────────────────────── */

export default function Alchimie() {
  const decouvertesDB = useLiveQuery(() => db.alchimieDecouvertes.toArray(), []);
  const indicesDB = useLiveQuery(() => db.alchimieIndices.toArray(), []);

  const [onglet, setOnglet] = useState('atelier');
  const [filtre, setFiltre] = useState('tout');
  const [recherche, setRecherche] = useState('');
  const [sansFinaux, setSansFinaux] = useState(false);
  const [slots, setSlots] = useState([null, null]);
  const [resultat, setResultat] = useState(null); // { id } | { echec: true } | null
  const [message, setMessage] = useState(null);
  const [fiche, setFiche] = useState(null);       // { id, nouveau, badge, tout }
  const [recent, setRecent] = useState(null);     // id mis en valeur dans la grille
  const [fantome, setFantome] = useState(null);   // { id, x, y } pendant un glisser
  const [cible, setCible] = useState(null);       // id survolé, ou 'chaudron'

  const decouverts = useMemo(() => new Set([
    ...DEPART,
    ...(decouvertesDB ?? []).map((d) => d.id).filter((id) => PAR_ID.has(id)),
  ]), [decouvertesDB]);

  // Refs lues par les minuteurs et les écouteurs (pas de valeurs périmées)
  const decouvertsRef = useRef(decouverts);
  decouvertsRef.current = decouverts;
  const slotsRef = useRef(slots);
  slotsRef.current = slots;
  const enCoursRef = useRef(false);
  const glisse = useRef(null);
  const finGlisse = useRef(0);
  const minuteurs = useRef([]);

  function plusTard(ms, fn) {
    const t = setTimeout(fn, ms);
    minuteurs.current.push(t);
  }

  useEffect(() => () => minuteurs.current.forEach(clearTimeout), []);

  // iOS : pour bloquer le défilement pendant un glisser, il faut un écouteur
  // touchmove NON passif déjà en place au début du toucher.
  useEffect(() => {
    function bloquer(e) {
      if (glisse.current?.actif) e.preventDefault();
    }
    document.addEventListener('touchmove', bloquer, { passive: false });
    return () => document.removeEventListener('touchmove', bloquer);
  }, []);

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), 1800);
    return () => clearTimeout(t);
  }, [message]);

  useEffect(() => {
    if (!recent) return;
    const t = setTimeout(() => setRecent(null), 2600);
    return () => clearTimeout(t);
  }, [recent]);

  const trouves = A_DECOUVRIR.filter((e) => decouverts.has(e.id)).length;
  const total = A_DECOUVRIR.length;
  const toutTrouve = trouves === total;

  const visibles = useMemo(() => {
    const q = normaliser(recherche.trim());
    return ELEMENTS
      .filter((e) => decouverts.has(e.id))
      .filter((e) => filtre === 'tout' || e.categorie === filtre)
      .filter((e) => !sansFinaux || !estFinal(e.id))
      .filter((e) => !q || normaliser(e.nom).includes(q) || (e.quechua && normaliser(e.quechua).includes(q)))
      .sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { sensitivity: 'base' }));
  }, [decouverts, filtre, sansFinaux, recherche]);

  const categoriesVisibles = CATEGORIES.filter((c) => ELEMENTS.some((e) => e.categorie === c.id && decouverts.has(e.id)));

  if (decouvertesDB === undefined || indicesDB === undefined) return null;

  // ── Indices ─────────────────────────────────────────────────────
  const indicesGagnes = Math.floor(trouves / INDICE_TOUS_LES);
  const indicesDispo = Math.max(0, indicesGagnes - indicesDB.length);
  const indicesActifs = indicesDB.filter((i) => PAR_ID.has(i.id) && !decouverts.has(i.id));

  async function utiliserIndice() {
    if (indicesDispo <= 0) {
      const reste = INDICE_TOUS_LES - (trouves % INDICE_TOUS_LES);
      setMessage(`Prochain indice dans ${reste} découverte${reste > 1 ? 's' : ''}`);
      return;
    }
    const indice = choisirIndice(decouverts, new Set(indicesDB.map((i) => i.id)));
    if (!indice) {
      setMessage('Aucun indice possible pour l’instant');
      return;
    }
    try {
      await db.alchimieIndices.put({ ...indice, date: new Date().toISOString() });
      setMessage('Nouvel indice !');
    } catch (err) {
      console.error('Erreur en enregistrant l’indice :', err);
    }
  }

  // ── Combinaison ─────────────────────────────────────────────────
  function terminer() {
    setSlots([null, null]);
    setResultat(null);
    enCoursRef.current = false;
  }

  function lancer(a, b) {
    if (enCoursRef.current) return;
    enCoursRef.current = true;
    setSlots([a, b]);
    setResultat(null);

    plusTard(420, async () => {
      const r = combiner(a, b);
      if (!r) {
        setResultat({ echec: true });
        setMessage('Rien ne se passe…');
        plusTard(850, terminer);
        return;
      }
      const el = PAR_ID.get(r);
      setResultat({ id: r });

      if (decouvertsRef.current.has(r)) {
        setMessage(`Déjà découvert : ${el.nom}`);
        setRecent(r);
        plusTard(1000, terminer);
        return;
      }

      const apres = new Set(decouvertsRef.current).add(r);
      const cat = CATEGORIE_PAR_ID.get(el.categorie);
      const badge = cat?.badge && progressionCategorie(cat.id, apres).complete ? cat.badge : null;
      const tout = A_DECOUVRIR.every((e) => apres.has(e.id));
      try {
        await db.alchimieDecouvertes.put({ id: r, date: new Date().toISOString() });
      } catch (err) {
        console.error('Erreur en enregistrant la découverte :', err);
      }
      signalerDecouverte(el.nom);
      setRecent(r);
      plusTard(450, () => {
        setFiche({ id: r, nouveau: true, badge, tout });
        terminer();
      });
    });
  }

  // Toucher un élément : il va dans le chaudron ; le 2e lance la combinaison.
  function choisir(id) {
    if (Date.now() - finGlisse.current < 350) return; // clic fantôme après un glisser
    if (enCoursRef.current) return;
    const [a] = slotsRef.current;
    if (a == null) setSlots([id, null]);
    else lancer(a, id);
  }

  function viderChaudron() {
    if (!enCoursRef.current) setSlots([null, null]);
  }

  // ── Glisser-déposer (pointer events) ────────────────────────────
  function cibleSous(x, y, source) {
    const sous = document.elementFromPoint(x, y);
    if (sous?.closest('[data-chaudron]')) return 'chaudron';
    const tuile = sous?.closest('[data-alchimie]');
    const id = tuile?.getAttribute('data-alchimie');
    return id && id !== source ? id : null;
  }

  function debutPointeur(e, id) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (enCoursRef.current || glisse.current) return;
    const g = { id, pid: e.pointerId, x0: e.clientX, y0: e.clientY, type: e.pointerType, actif: false, abandon: false, bouge: false };
    glisse.current = g;

    function activer(x, y) {
      g.actif = true;
      setFantome({ id: g.id, x, y });
      navigator.vibrate?.(8);
    }
    function nettoyer() {
      clearTimeout(g.timer);
      window.removeEventListener('pointermove', bouger);
      window.removeEventListener('pointerup', finir);
      window.removeEventListener('pointercancel', annuler);
      if (glisse.current === g) glisse.current = null;
      setFantome(null);
      setCible(null);
    }
    function bouger(ev) {
      if (ev.pointerId !== g.pid) return;
      const dist = Math.hypot(ev.clientX - g.x0, ev.clientY - g.y0);
      if (!g.actif) {
        if (g.type === 'mouse') {
          if (dist > 5) activer(ev.clientX, ev.clientY);
        } else if (dist > 10) {
          g.abandon = true; // le doigt bouge avant l'appui long : c'est un défilement
          clearTimeout(g.timer);
        }
        return;
      }
      if (dist > 10) g.bouge = true;
      setFantome({ id: g.id, x: ev.clientX, y: ev.clientY });
      setCible(cibleSous(ev.clientX, ev.clientY, g.id));
    }
    function finir(ev) {
      if (ev.pointerId !== g.pid) return;
      const etaitActif = g.actif;
      nettoyer();
      if (!etaitActif) return; // simple toucher : géré par onClick
      finGlisse.current = Date.now();
      if (!g.bouge && g.type !== 'mouse') {
        setFiche({ id: g.id, nouveau: false }); // appui long sans bouger : la fiche
        return;
      }
      const c = cibleSous(ev.clientX, ev.clientY, g.id);
      if (c === 'chaudron') {
        const [a] = slotsRef.current;
        if (a == null) setSlots([g.id, null]);
        else lancer(a, g.id);
      } else if (c) {
        lancer(g.id, c);
      }
    }
    function annuler(ev) {
      if (ev.pointerId !== g.pid) return;
      nettoyer();
    }

    if (g.type !== 'mouse') {
      g.timer = setTimeout(() => { if (glisse.current === g && !g.abandon) activer(g.x0, g.y0); }, DELAI_APPUI_LONG);
    }
    window.addEventListener('pointermove', bouger);
    window.addEventListener('pointerup', finir);
    window.addEventListener('pointercancel', annuler);
  }

  async function recommencer() {
    terminer();
    try {
      await db.alchimieDecouvertes.clear();
      await db.alchimieIndices.clear();
    } catch (err) {
      console.error('Erreur en réinitialisant Alchimie :', err);
    }
  }

  const [slotA, slotB] = slots.map((id) => (id ? PAR_ID.get(id) : null));
  const elResultat = resultat?.id ? PAR_ID.get(resultat.id) : null;

  return (
    <div className="fond-carte-neutre relative min-h-full overflow-clip">
      <div className="vignette-carte" aria-hidden="true" />
      <Entete />

      <div className="relative px-5 pt-3 flex flex-col gap-3">
        <Progression trouves={trouves} total={total} />
        <Onglets valeur={onglet} onChange={setOnglet} />
      </div>

      {onglet === 'carnet' ? (
        <Carnet decouverts={decouverts} onOuvrir={(id) => setFiche({ id, nouveau: false })} onRecommencer={recommencer} />
      ) : (
        <>
          {/* ── Chaudron (reste visible en haut quand on fait défiler) ── */}
          <div className="sticky top-0 z-20 px-5 pt-3 pb-3">
            <div data-chaudron="1"
                 className={`relative bg-parchemin-carte border rounded-2xl shadow-[0_6px_16px_rgba(60,40,20,0.22)] px-3 py-2 flex items-center gap-1.5 transition-colors ${cible === 'chaudron' ? 'border-vert-cta bg-vert-cta/10' : 'border-parchemin-bordure'}`}>
              <Case el={slotA} etat={slotA ? 'plein' : 'vide'} onClick={slotA ? viderChaudron : undefined} />
              <Plus className="w-4 h-4 text-sepia shrink-0" strokeWidth={2.2} />
              <Case el={slotB} etat={slotB ? 'plein' : 'vide'} />
              <Equal className="w-4 h-4 text-sepia shrink-0" strokeWidth={2.2} />
              <Case el={elResultat} etat={resultat?.echec ? 'echec' : elResultat ? 'succes' : 'vide'} />
              <div className="flex-1" />
              <button onClick={utiliserIndice} aria-label={`Utiliser un indice (${indicesDispo} disponible${indicesDispo > 1 ? 's' : ''})`}
                      className={indicesDispo > 0
                        ? 'shrink-0 inline-flex items-center gap-1 rounded-full pl-2.5 pr-3 py-2 bg-jeu-minijeux text-creme text-[13px] font-semibold shadow-[0_4px_10px_rgba(138,106,46,0.35)]'
                        : 'shrink-0 inline-flex items-center gap-1 rounded-full pl-2.5 pr-3 py-2 bg-[#5a4a36]/10 text-encre-douce text-[13px] font-semibold'}>
                <Lightbulb className="w-4 h-4" strokeWidth={2} />{indicesDispo}
              </button>
            </div>
            {message && (
              <div className="absolute left-0 right-0 -bottom-3 flex justify-center pointer-events-none z-30">
                <span className="bg-encre text-creme text-[12.5px] font-semibold rounded-full px-4 py-1.5 shadow-md anim-fondu">{message}</span>
              </div>
            )}
          </div>

          <div className="relative px-5 pb-6 flex flex-col gap-3">
            {toutTrouve && (
              <div className="bg-vert-cta/10 border border-vert-cta/30 rounded-2xl px-4 py-3 text-center">
                <p className="font-serif text-[17px] text-vert-cta font-semibold">Tout est découvert !</p>
                <p className="text-[12.5px] text-encre-douce mt-0.5">Les fiches restent consultables dans le carnet.</p>
              </div>
            )}

            <p className="text-[11.5px] text-sepia text-center leading-snug -mt-1">
              Touche deux éléments pour les combiner · appui long pour glisser ou lire la fiche
            </p>

            {indicesActifs.length > 0 && (
              <div className="flex flex-col gap-1.5">
                {indicesActifs.map((i) => {
                  const el = PAR_ID.get(i.id);
                  const ing = PAR_ID.get(i.ingredient);
                  return (
                    <div key={i.id} className="flex items-center gap-2 bg-[#fbf3df] border border-dashed border-jeu-minijeux/50 rounded-xl px-3 py-2">
                      <Lightbulb className="w-4 h-4 text-jeu-minijeux shrink-0" strokeWidth={2} />
                      <p className="text-[12.5px] text-encre leading-snug">
                        <span className="font-semibold">{el.nom}</span> = {ing.emoji} {ing.nom} + <span className="font-semibold">?</span>
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Recherche + filtres */}
            <div className="flex flex-col gap-2">
              <label className="flex items-center gap-2 bg-parchemin-carte border border-parchemin-bordure rounded-full px-3.5 py-1.5">
                <Search className="w-4 h-4 text-sepia shrink-0" strokeWidth={2} />
                <input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Chercher un élément"
                       className="flex-1 min-w-0 bg-transparent outline-none text-encre placeholder:text-sepia/70" />
                {recherche && (
                  <button onClick={() => setRecherche('')} aria-label="Effacer la recherche">
                    <X className="w-4 h-4 text-sepia" strokeWidth={2} />
                  </button>
                )}
              </label>
              <div className="flex gap-1.5 overflow-x-auto scrollbar-hide -mx-5 px-5">
                <Puce actif={sansFinaux} onClick={() => setSansFinaux((v) => !v)} couleur="#5a4a36">Masquer ★</Puce>
                <Puce actif={filtre === 'tout'} onClick={() => setFiltre('tout')}>Tout</Puce>
                {categoriesVisibles.map((c) => (
                  <Puce key={c.id} actif={filtre === c.id} couleur={c.couleur} onClick={() => setFiltre(filtre === c.id ? 'tout' : c.id)}>
                    {c.nom}
                  </Puce>
                ))}
              </div>
            </div>

            {/* Plan de travail */}
            {visibles.length === 0 ? (
              <p className="text-[13px] text-encre-douce text-center py-6">Aucun élément pour ce filtre.</p>
            ) : (
              <div className="grid grid-cols-4 gap-x-1 gap-y-2.5">
                {visibles.map((e) => {
                  const choisi = slots.includes(e.id);
                  const survole = cible === e.id;
                  const nouveau = recent === e.id;
                  return (
                    <button key={e.id} type="button" data-alchimie={e.id}
                            onClick={() => choisir(e.id)}
                            onPointerDown={(ev) => debutPointeur(ev, e.id)}
                            onContextMenu={(ev) => ev.preventDefault()}
                            draggable={false}
                            style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none', userSelect: 'none' }}
                            className={`flex flex-col items-center gap-1 rounded-2xl px-0.5 py-1.5 min-w-0 transition-transform duration-150 ${
                              survole ? 'scale-110 bg-vert-cta/15' : choisi ? 'bg-encre/10' : nouveau ? 'bg-jeu-minijeux/20' : ''}`}>
                      <span className={nouveau ? 'animate-pulse-scale' : ''}><Pastille el={e} taille={52} /></span>
                      <span className="text-[11px] leading-tight text-encre text-center line-clamp-2 break-words w-full">
                        {e.nom}{estFinal(e.id) ? ' ★' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <Regles />
          </div>
        </>
      )}

      {/* Élément qui suit le doigt pendant un glisser */}
      {fantome && (
        <div className="fixed z-50 pointer-events-none" style={{ left: fantome.x, top: fantome.y, transform: 'translate(-50%, -65%) scale(1.12)' }}>
          <Pastille el={PAR_ID.get(fantome.id)} taille={56} />
        </div>
      )}

      {fiche && <FicheModal fiche={fiche} onFermer={() => setFiche(null)} />}
    </div>
  );
}