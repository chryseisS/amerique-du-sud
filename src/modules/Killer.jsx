import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Crosshair, Eye, EyeOff, Check, Shuffle, ChevronDown, Hourglass } from 'lucide-react';
import { db } from '../db';
import {
  JOUEURS, PAR_JOUEUR, COULEUR_FAMILLE, NB_MISSIONS,
  mission, semaineActuelle, debutSemaine, finSemaine, joursAvant,
  formaterDate, dansCombien, tirerAuHasard, missionsSorties,
} from '../killerLogique';

/* ════════════════════════════════════════════════════════════════════
   ÉCRAN « KILLER »  — route /jeux/mini-jeux/killer
   ──────────────────────────────────────────────────────────────────
   • Une semaine = 7 jours à partir de DATE_DEBUT (../killerLogique.js).
   • Chaque semaine : on appuie sur « Tirer », 4 cartes face cachée
     apparaissent (2 pour Martin, 2 pour Chryséis). On touche une carte
     pour la retourner, on la retouche pour la cacher. Une seule carte
     visible à la fois ; tout se recache quand l'app passe en arrière-plan.
   • Le tirage est enregistré dans Dexie (table `killerSemaines`, clé =
     numéro de semaine) : mêmes cartes toute la semaine.
   • « Repiocher » : une fois par joueur et par semaine, la carte remplacée
     retourne dans le sac.
     À ajouter au schéma db.js (nouvelle version) :
       killerSemaines: 'semaine'
   ════════════════════════════════════════════════════════════════════ */

const REGLES = [
  ['Le principe', 'Chacun est à la fois tueur et cible. Avec tes deux missions, tu dois amener l’autre à faire quelque chose sans qu’il ou elle s’en doute.'],
  ['Réussir', 'Interdit de demander directement : il faut ruser. Dès que c’est fait, annonce « Killer ! » et montre la carte. Tu marques ses points.'],
  ['Démasquer', 'Si tu flaires un piège, dis « Démasqué ! » et décris la mission. Si tu as vu juste, elle échoue et c’est toi qui marques ses points. Trois accusations par semaine.'],
  ['Repiocher', 'Mission impossible cette semaine ? Chacun peut remplacer une de ses cartes, une seule fois par semaine.'],
  ['Fin du mois', 'Le gagnant choisit un gage pour le perdant.'],
  ['Règle d’or', 'Jamais pendant la conduite ni sur un passage dangereux.'],
];

/* ── Petits composants ──────────────────────────────────────────── */

function Entete() {
  return (
    <div className="relative px-5 pt-5 pb-1">
      <Link to="/jeux/mini-jeux" aria-label="Retour"
            className="inline-flex w-[38px] h-[38px] rounded-full items-center justify-center bg-[rgba(255,250,235,0.45)] border border-parchemin-bordure">
        <ArrowLeft className="w-5 h-5 text-encre-douce" strokeWidth={1.9} />
      </Link>
      <h1 className="font-serif uppercase tracking-[2px] text-[25px] text-encre font-semibold text-center -mt-6">Killer</h1>
      <p className="text-center text-[12.5px] text-sepia mt-0.5">Deux missions secrètes chacun, chaque semaine</p>
    </div>
  );
}

function periode(semaine) {
  const d1 = debutSemaine(semaine);
  const d2 = finSemaine(semaine);
  const fin = formaterDate(d2, { day: 'numeric', month: 'long' });
  return d1.getMonth() === d2.getMonth()
    ? `Du ${d1.getDate()} au ${fin}`
    : `Du ${formaterDate(d1, { day: 'numeric', month: 'long' })} au ${fin}`;
}

function BandeauSemaine({ semaine }) {
  const prochain = semaine + 1;
  return (
    <div className="bg-parchemin-carte/80 border border-parchemin-bordure rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[10.5px] uppercase tracking-[0.15em] text-sepia font-semibold">Semaine {semaine + 1}</p>
        <p className="text-[13px] text-encre mt-0.5">{periode(semaine)}</p>
      </div>
      <div className="text-right shrink-0">
        <p className="text-[10.5px] uppercase tracking-[0.15em] text-sepia font-semibold">Prochain tirage</p>
        <p className="text-[13px] text-encre mt-0.5 first-letter:uppercase">{dansCombien(joursAvant(prochain))}</p>
      </div>
    </div>
  );
}

function Points({ n, couleur }) {
  return (
    <span className="inline-flex items-center gap-[3px]" aria-label={`${n} point${n > 1 ? 's' : ''}`}>
      {[1, 2, 3].map((i) => (
        <span key={i} className="w-[7px] h-[7px] rounded-full border"
              style={{ borderColor: couleur, backgroundColor: i <= n ? couleur : 'transparent' }} />
      ))}
    </span>
  );
}

/* Carte qui se retourne : face cachée par défaut, on touche pour lire, on retouche pour cacher. */
function CarteMission({ m, joueur, numero, retournee, vue, onToggle, peutRepiocher, onRepiocher, delai }) {
  const [confirmer, setConfirmer] = useState(false);
  useEffect(() => { if (!retournee) setConfirmer(false); }, [retournee]);

  const couleur = COULEUR_FAMILLE[m.famille] ?? '#8a6a44';
  const enConfirmation = peutRepiocher && confirmer;
  const focusFace = retournee ? 0 : -1; // boutons de la face cachée : hors du parcours clavier
  const face = { gridArea: '1 / 1', backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' };
  const stop = (fn) => (e) => { e.stopPropagation(); fn(); };

  return (
    <div role="button" tabIndex={0} onClick={onToggle}
         onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle(); } }}
         aria-pressed={retournee}
         aria-label={retournee ? `Cacher la mission ${numero} de ${joueur.nom}` : `Voir la mission ${numero} de ${joueur.nom}`}
         className={`block w-full text-left cursor-pointer select-none ${delai != null ? 'anim-carte-pop' : ''}`}
         style={{ perspective: '1200px', animationDelay: delai != null ? `${delai}ms` : undefined }}>
      <div className="grid transition-transform duration-500 ease-out"
           style={{ transformStyle: 'preserve-3d', WebkitTransformStyle: 'preserve-3d', transform: retournee ? 'rotateY(180deg)' : 'rotateY(0deg)' }}>

        {/* Dos (face cachée) — pas de .texture-cuir : ses enfants positionnés traversent backface-visibility sur Safari. */}
        <div aria-hidden={retournee} style={{ ...face, pointerEvents: retournee ? 'none' : 'auto' }}
             className={`rounded-2xl ${joueur.couleur} border border-creme/15 shadow-[0_8px_22px_rgba(40,20,8,0.28)] p-1.5 min-h-[214px] flex`}>
          <div className="flex-1 rounded-[13px] border border-dashed border-creme/30 px-3 py-4 flex flex-col items-center justify-center text-center">
            <Crosshair className="w-7 h-7 text-creme/90" strokeWidth={1.6} />
            <p className="font-serif text-[19px] leading-tight text-creme font-semibold mt-2.5">{joueur.nom}</p>
            <p className="text-[10.5px] uppercase tracking-[0.16em] text-creme/75 mt-1">Mission {numero}</p>
            <p className="inline-flex items-center gap-1 text-[10.5px] text-creme/75 mt-3.5 leading-tight">
              {vue
                ? <><Check className="w-3 h-3" strokeWidth={2.5} />Déjà vue</>
                : <><Eye className="w-3 h-3" strokeWidth={2} />Touche pour voir</>}
            </p>
          </div>
        </div>

        {/* Face (mission révélée) */}
        <div aria-hidden={!retournee} style={{ ...face, transform: 'rotateY(180deg)', pointerEvents: retournee ? 'auto' : 'none', borderColor: couleur }}
             className="rounded-2xl bg-parchemin-carte border-2 shadow-[0_4px_12px_rgba(60,40,20,0.12)] px-3 pt-3 pb-2.5 min-h-[214px] flex flex-col">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[9.5px] font-semibold uppercase tracking-wide text-creme rounded-full px-2 py-0.5"
                  style={{ backgroundColor: couleur }}>
              {m.famille}
            </span>
            <Points n={m.points} couleur={couleur} />
          </div>

          <p className="flex-1 flex items-center justify-center text-center font-serif text-[15px] leading-snug text-encre my-2.5">
            {m.texte}
          </p>

          <div className="flex items-center justify-between gap-1 min-h-[22px]">
            {peutRepiocher && !enConfirmation && (
              <button onClick={stop(() => setConfirmer(true))} tabIndex={focusFace}
                      className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-sepia">
                <Shuffle className="w-3 h-3" strokeWidth={2.2} />Repiocher
              </button>
            )}
            {enConfirmation && (
              <span className="flex items-center gap-1 w-full justify-center whitespace-nowrap">
                <span className="text-[10.5px] text-encre-douce">Repiocher ?</span>
                <button onClick={stop(onRepiocher)} tabIndex={focusFace}
                        className="text-[10.5px] font-semibold text-creme bg-vert-cta rounded-full px-2 py-0.5">Oui</button>
                <button onClick={stop(() => setConfirmer(false))} tabIndex={focusFace}
                        className="text-[10.5px] font-semibold text-encre-douce bg-[#5a4a36]/10 rounded-full px-2 py-0.5">Non</button>
              </span>
            )}
            {!peutRepiocher && <span />}
            {!enConfirmation && (
              <span className="inline-flex items-center gap-1 text-[10.5px] text-sepia">
                <EyeOff className="w-3 h-3" strokeWidth={2} />Cacher
              </span>
            )}
          </div>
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

function BoutonPrincipal({ onClick, children, desactive = false }) {
  return (
    <button onClick={onClick} disabled={desactive}
            className={desactive
              ? 'inline-flex items-center gap-2 bg-vert-cta/40 text-creme font-semibold text-[13.5px] rounded-full px-6 py-3.5 cursor-not-allowed'
              : 'inline-flex items-center gap-2 bg-vert-cta text-creme font-semibold text-[13.5px] rounded-full px-6 py-3.5 shadow-[0_8px_18px_rgba(35,64,52,0.35)]'}>
      {children}
    </button>
  );
}

/* ── Écran principal ────────────────────────────────────────────── */

export default function Killer() {
  const semaine = semaineActuelle();
  const semaines = useLiveQuery(() => db.killerSemaines.toArray(), []);
  const [revelee, setRevelee] = useState(null); // index de la carte retournée, ou null
  const [vues, setVues] = useState(() => new Set());
  const [vientDeTirer, setVientDeTirer] = useState(false);
  const [enCours, setEnCours] = useState(false);

  // Secret : tout se recache quand l'app passe en arrière-plan.
  useEffect(() => {
    function surVisibilite() {
      if (document.visibilityState === 'hidden') setRevelee(null);
    }
    document.addEventListener('visibilitychange', surVisibilite);
    return () => document.removeEventListener('visibilitychange', surVisibilite);
  }, []);

  // Attendre Dexie avant d'afficher (sinon le bouton « Tirer » clignoterait)
  if (semaines === undefined) return null;

  const tirage = semaines.find((s) => s.semaine === semaine);
  const dansLeSac = NB_MISSIONS - missionsSorties(semaines).size;

  function basculer(index) {
    // Ouvrir une carte referme l'autre : une seule mission visible à la fois.
    setRevelee((r) => (r === index ? null : index));
    setVues((v) => new Set(v).add(index));
  }

  async function tirer() {
    if (enCours) return;
    setEnCours(true);
    try {
      await db.transaction('rw', db.killerSemaines, async () => {
        if (await db.killerSemaines.get(semaine)) return; // déjà tiré (double appui)
        const toutes = await db.killerSemaines.toArray();
        const ids = tirerAuHasard(missionsSorties(toutes), JOUEURS.length * PAR_JOUEUR);
        const cartes = JOUEURS.flatMap((j, k) =>
          ids.slice(k * PAR_JOUEUR, (k + 1) * PAR_JOUEUR).map((id) => ({ joueur: j.id, id })));
        await db.killerSemaines.put({ semaine, cartes, repioches: [], date: new Date().toISOString() });
      });
      setRevelee(null);
      setVues(new Set());
      setVientDeTirer(true);
    } catch (err) {
      console.error('Erreur pendant le tirage Killer :', err);
    } finally {
      setEnCours(false);
    }
  }

  async function repiocher(index) {
    try {
      await db.transaction('rw', db.killerSemaines, async () => {
        const toutes = await db.killerSemaines.toArray();
        const courante = toutes.find((s) => s.semaine === semaine);
        const carte = courante?.cartes[index];
        if (!carte || courante.repioches.includes(carte.joueur)) return;
        const [nouvelle] = tirerAuHasard(missionsSorties(toutes), 1, new Set(courante.cartes.map((c) => c.id)));
        if (nouvelle == null) return;
        const cartes = courante.cartes.map((c, i) => (i === index ? { ...c, id: nouvelle, remplacee: c.id } : c));
        await db.killerSemaines.put({ ...courante, cartes, repioches: [...courante.repioches, carte.joueur] });
      });
    } catch (err) {
      console.error('Erreur en repiochant une carte Killer :', err);
    }
  }

  return (
    <div className="fond-carte relative min-h-full overflow-hidden">
      <div className="vignette-carte" aria-hidden="true" />
      <Entete />

      <div className="relative px-5 pt-4 pb-6 flex flex-col gap-4">

        {/* ── Avant le premier tirage ── */}
        {semaine < 0 && (
          <div className="bg-parchemin-carte border border-parchemin-bordure rounded-2xl shadow-[0_4px_12px_rgba(60,40,20,0.12)] p-6 text-center">
            <Hourglass className="w-7 h-7 text-sepia mx-auto" strokeWidth={1.6} />
            <p className="font-serif text-[18px] text-encre font-semibold mt-2">Patience…</p>
            <p className="text-[13px] text-encre-douce mt-1 leading-snug">
              Le premier tirage aura lieu {formaterDate(debutSemaine(0))} ({dansCombien(joursAvant(0))}).
            </p>
          </div>
        )}

        {semaine >= 0 && <BandeauSemaine semaine={semaine} />}

        {/* ── Semaine pas encore tirée ── */}
        {semaine >= 0 && !tirage && (
          <div className="flex flex-col items-center gap-3 pt-2">
            <div className="grid grid-cols-4 gap-2 w-full max-w-[300px]" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className={`aspect-[3/4] rounded-xl border border-dashed border-encre/25 ${i < 2 ? 'bg-jeu-minijeux/15' : 'bg-terra-500/15'}`} />
              ))}
            </div>
            <BoutonPrincipal onClick={tirer} desactive={enCours}>
              <Crosshair className="w-4 h-4" strokeWidth={2} />Tirer les missions de la semaine
            </BoutonPrincipal>
            <p className="text-[11.5px] text-sepia">{dansLeSac} missions dans le sac</p>
          </div>
        )}

        {/* ── Les 4 cartes de la semaine ── */}
        {semaine >= 0 && tirage && (
          <>
            {JOUEURS.map((j) => {
              const siennes = tirage.cartes
                .map((c, i) => ({ c, i }))
                .filter(({ c }) => c.joueur === j.id);
              return (
                <div key={j.id}>
                  <p className="text-[11px] uppercase tracking-[0.15em] text-sepia font-semibold mb-1.5 px-1">
                    Missions de {j.nom}
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    {siennes.map(({ c, i }, k) => {
                      const m = mission(c.id);
                      if (!m) {
                        return (
                          <div key={i} className="rounded-2xl border border-dashed border-parchemin-bordure min-h-[214px] flex items-center justify-center p-3 text-center text-[12px] text-sepia">
                            Mission introuvable (n° {c.id})
                          </div>
                        );
                      }
                      return (
                        <CarteMission key={i} m={m} joueur={j} numero={k + 1}
                                      retournee={revelee === i} vue={vues.has(i)}
                                      onToggle={() => basculer(i)}
                                      peutRepiocher={!tirage.repioches.includes(j.id)}
                                      onRepiocher={() => repiocher(i)}
                                      delai={vientDeTirer ? i * 120 : null} />
                      );
                    })}
                  </div>
                </div>
              );
            })}
            <p className="text-center text-[11.5px] text-sepia leading-snug -mt-1">
              Chacun ne touche que ses cartes !<br />{dansLeSac} missions encore dans le sac
            </p>
          </>
        )}

        <Regles />
      </div>
    </div>
  );
}
