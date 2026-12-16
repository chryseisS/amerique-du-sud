import { useState, useRef, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, Upload, HardDrive, Loader2, Bell, Save, Share, CheckCircle2,
  AlertTriangle, Circle, BookOpen, Gamepad2,
} from 'lucide-react';
import { useEspaceStockage } from '../hooks/useEspaceStockage';
import {
  etatActuel, fichiersDuMois, fichiersReste, lireSauvegardesFaites,
  marquerSauvegardes, CLE_RESTE,
} from '../sauvegarde/exporter';
import { importerFichiers } from '../sauvegarde/importer';

/* ════════════════════════════════════════════════════════════════════
   ÉCRAN « RÉGLAGES »  — route /journal/reglages
   ──────────────────────────────────────────────────────────────────
   • Sauvegarde MOIS PAR MOIS du journal (étapes + photos), plus un
     fichier « jeux et suivis » pour tout le reste. Chaque mois n'est
     jamais en mémoire qu'à lui seul, ce qui évite qu'iOS coupe l'app
     quand le journal grossit. Logique dans src/sauvegarde/.
   • Les fichiers partent par la feuille de partage de l'iPhone
     (Enregistrer dans Fichiers, AirDrop…).
   • Import de PLUSIEURS fichiers d'un coup, fusionnés avec ce qui est
     déjà là : pour chaque élément, le plus récent gagne.
   ════════════════════════════════════════════════════════════════════ */

function formaterOctets(o) {
  if (o == null) return '—';
  if (o < 1024) return `${o} o`;
  if (o < 1024 * 1024) return `${(o / 1024).toFixed(0)} Ko`;
  if (o < 1024 * 1024 * 1024) return `${(o / (1024 * 1024)).toFixed(1)} Mo`;
  return `${(o / (1024 * 1024 * 1024)).toFixed(2)} Go`;
}

function nomDuMois(cle) {
  const d = new Date(`${cle}-01T12:00:00`);
  if (Number.isNaN(d.getTime())) return cle;
  const t = d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function dateCourte(iso) {
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

function pluriel(n, mot) {
  return `${n} ${mot}${n > 1 ? 's' : ''}`;
}

// 'ok' | 'modifie' | 'jamais'
function statutDe(element, faites) {
  const f = faites[element.cle];
  if (!f) return { code: 'jamais' };
  if (f.empreinte === element.empreinte) return { code: 'ok', date: f.date };
  return { code: 'modifie', date: f.date, nouvellesPhotos: Math.max(0, (element.nbPhotos ?? 0) - (f.nbPhotos ?? 0)) };
}

function texteRapport(r) {
  const lignes = [];
  const journal = [];
  if (r.etapesAjoutees) journal.push(`${pluriel(r.etapesAjoutees, 'étape')} ajoutée${r.etapesAjoutees > 1 ? 's' : ''}`);
  if (r.etapesMisesAJour) journal.push(`${pluriel(r.etapesMisesAJour, 'étape')} mise${r.etapesMisesAJour > 1 ? 's' : ''} à jour`);
  if (r.etapesSupprimees) journal.push(`${pluriel(r.etapesSupprimees, 'étape')} supprimée${r.etapesSupprimees > 1 ? 's' : ''}`);
  if (r.photos) journal.push(pluriel(r.photos, 'photo'));
  if (journal.length) lignes.push(`Journal : ${journal.join(', ')}.`);

  const autres = [];
  if (r.elementsAjoutes) autres.push(`${r.elementsAjoutes} ajouté${r.elementsAjoutes > 1 ? 's' : ''}`);
  if (r.elementsMisAJour) autres.push(`${r.elementsMisAJour} mis à jour`);
  if (r.elementsSupprimes) autres.push(`${r.elementsSupprimes} retiré${r.elementsSupprimes > 1 ? 's' : ''}`);
  if (autres.length) lignes.push(`Jeux et suivis : ${autres.join(', ')}.`);

  if (!lignes.length && r.fichiers) lignes.push("Rien de nouveau : l'app avait déjà tout, en aussi récent.");
  if (r.ignores.length) lignes.push(`Non reconnu${r.ignores.length > 1 ? 's' : ''} : ${r.ignores.join(', ')}.`);
  return `${pluriel(r.fichiers, 'fichier')} importé${r.fichiers > 1 ? 's' : ''}.\n${lignes.join('\n')}`;
}

function Bloc({ children }) {
  return (
    <div className="bg-terra-100 border border-terra-border rounded-2xl p-4 flex flex-col gap-3">
      {children}
    </div>
  );
}

function PastilleStatut({ statut }) {
  if (statut.code === 'ok') {
    return (
      <span className="flex items-center gap-1 text-[11px] text-emerald-700">
        <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2} />
        Sauvegardé le {dateCourte(statut.date)}
      </span>
    );
  }
  if (statut.code === 'modifie') {
    return (
      <span className="flex items-center gap-1 text-[11px] text-terra-500">
        <AlertTriangle className="w-3.5 h-3.5" strokeWidth={2} />
        {statut.nouvellesPhotos
          ? `${pluriel(statut.nouvellesPhotos, 'nouvelle photo')} depuis le ${dateCourte(statut.date)}`
          : `Modifié depuis le ${dateCourte(statut.date)}`}
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1 text-[11px] text-terra-500">
      <Circle className="w-3.5 h-3.5" strokeWidth={2} />
      Jamais sauvegardé
    </span>
  );
}

function telecharger(fichier) {
  const url = URL.createObjectURL(fichier);
  const a = document.createElement('a');
  a.href = url;
  a.download = fichier.name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// Feuille de partage seulement sur téléphone/tablette. Sur ordinateur,
// Windows propose un panneau de partage (mail, Nearby Share…) sans
// « Enregistrer », et Chrome/Edge refusent les fichiers .vanicuna :
// on télécharge directement dans le dossier Téléchargements.
const SUR_MOBILE =
  /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // iPad « bureau »

export default function Reglages() {
  const { usage, quota, rafraichir } = useEspaceStockage();

  const [etat, setEtat] = useState(null);                 // { mois, reste }
  const [faites, setFaites] = useState(() => lireSauvegardesFaites());
  const [enCours, setEnCours] = useState(null);           // texte de progression ou null
  const [message, setMessage] = useState(null);           // { type: 'ok'|'erreur'|'info', texte }
  const [prets, setPrets] = useState(null);               // { fichiers, marques } en attente de partage
  const [statutNotif, setStatutNotif] = useState(() => (
    'Notification' in window ? Notification.permission : 'non-supporte'
  ));
  const inputFichier = useRef(null);

  const rafraichirEtat = useCallback(async () => {
    try {
      setEtat(await etatActuel());
    } catch (err) {
      console.error('État des sauvegardes :', err);
    }
  }, []);

  useEffect(() => { rafraichirEtat(); }, [rafraichirEtat]);

  const elements = etat ? [...etat.mois, etat.reste] : [];
  const aSauvegarder = elements.filter((e) => statutDe(e, faites).code !== 'ok');

  /* ─── Partage ───────────────────────────────────────────────────── */

  function marquer(marques) {
    marquerSauvegardes(marques);
    setFaites(lireSauvegardesFaites());
  }

  function telechargerTout(fichiers, marques) {
    fichiers.forEach((f, i) => setTimeout(() => telecharger(f), i * 400));
    marquer(marques);
    setPrets(null);
    setMessage({
      type: 'ok',
      texte: `${pluriel(fichiers.length, 'fichier')} téléchargé${fichiers.length > 1 ? 's' : ''} dans ton dossier Téléchargements.`
        + (fichiers.length > 1 ? ' Si le navigateur demande d\'autoriser plusieurs téléchargements, accepte.' : ''),
    });
  }

  // nouvelEssai : vrai quand l'appel vient du bouton « Enregistrer »
  // (le partage a déjà été refusé une fois faute de toucher récent).
  async function partager(fichiers, marques, nouvelEssai = false) {
    const peutPartager = SUR_MOBILE && navigator.canShare?.({ files: fichiers });
    if (!peutPartager) {
      telechargerTout(fichiers, marques);
      return;
    }
    try {
      await navigator.share({ files: fichiers });
      marquer(marques);
      setPrets(null);
      setMessage({
        type: 'ok',
        texte: 'Sauvegarde faite. Pense à vérifier que le fichier est bien parti hors du téléphone (iCloud, ordi, téléphone de Martin).',
      });
    } catch (err) {
      if (err?.name === 'AbortError') {
        setPrets({ fichiers, marques });
        setMessage({ type: 'info', texte: "Partage annulé : rien n'est marqué comme sauvegardé." });
      } else if (err?.name === 'NotAllowedError' && !nouvelEssai) {
        // Préparation trop longue : Safari exige un nouveau toucher.
        setPrets({ fichiers, marques });
        setMessage(null);
      } else {
        // Refus même après un toucher, ou autre erreur : le navigateur
        // n'accepte pas ce partage. On télécharge à la place.
        console.warn('Partage impossible, téléchargement à la place :', err);
        telechargerTout(fichiers, marques);
      }
    }
  }

  /* ─── Sauvegarde ────────────────────────────────────────────────── */

  async function sauvegarder(cibles) {
    if (!cibles.length) return;
    setMessage(null);
    setPrets(null);
    try {
      const fichiers = [];
      const marques = [];
      for (const c of cibles) {
        if (c.cle === CLE_RESTE) {
          setEnCours('Préparation des jeux et suivis…');
          fichiers.push(...(await fichiersReste()));
        } else {
          setEnCours(`Préparation de ${nomDuMois(c.cle).toLowerCase()}…`);
          fichiers.push(...(await fichiersDuMois(c.cle)));
        }
        marques.push({ cle: c.cle, empreinte: c.empreinte, nbPhotos: c.nbPhotos });
      }
      setEnCours(null);
      await partager(fichiers, marques);
    } catch (err) {
      console.error('Erreur sauvegarde :', err);
      setMessage({ type: 'erreur', texte: 'La sauvegarde a échoué. Détails dans la console.' });
    } finally {
      setEnCours(null);
    }
  }

  /* ─── Import ────────────────────────────────────────────────────── */

  async function importer(e) {
    const fichiers = [...(e.target.files || [])];
    e.target.value = ''; // permet de re-sélectionner les mêmes fichiers
    if (!fichiers.length) return;

    setMessage(null);
    setPrets(null);
    setEnCours('Import…');
    window.dispatchEvent(new Event('import-debut'));   // met le watcher des surprises en pause
    try {
      const rapport = await importerFichiers(fichiers, (txt) => setEnCours(txt));
      await Promise.all([rafraichir(), rafraichirEtat()]);
      setMessage({ type: rapport.fichiers ? 'ok' : 'erreur', texte: texteRapport(rapport) });
    } catch (err) {
      console.error('Erreur import :', err);
      setMessage({
        type: 'erreur',
        texte: "L'import s'est arrêté en cours de route. Ce qui était déjà fusionné est conservé ; tu peux relancer l'import sans risque de doublon.",
      });
      rafraichirEtat();
    } finally {
      window.dispatchEvent(new Event('import-fin'));   // relance le watcher sur la base fusionnée
      setEnCours(null);
    }
  }

  async function demanderNotifications() {
    if (!('Notification' in window)) {
      setStatutNotif('non-supporte');
      return;
    }
    try {
      const resultat = await Notification.requestPermission();
      setStatutNotif(resultat);
      if (resultat === 'granted' && navigator.storage?.persist) {
        await navigator.storage.persist().catch(() => {});
      }
    } catch (err) {
      console.error('Erreur demande notifications :', err);
    }
  }

  const occupe = enCours !== null;

  return (
    <div className="p-4 pb-10">
      <Link to="/journal" className="flex items-center gap-2 text-terra-500 mb-4">
        <ArrowLeft className="w-4 h-4" strokeWidth={2} />
        <span className="text-sm">Retour</span>
      </Link>

      <h1 className="font-serif text-3xl text-terra-900 leading-tight mb-1">Réglages</h1>
      <div className="text-[10px] uppercase tracking-wider text-terra-muted mb-5">
        sauvegarde et stockage
      </div>

      <div className="flex flex-col gap-3">
        {/* ─── Sauvegarde ─── */}
        <Bloc>
          <div>
            <div className="font-serif text-lg text-terra-900 leading-tight">Sauvegarde</div>
            <p className="text-[11.5px] text-terra-muted mt-1 leading-snug">
              Un fichier par mois pour le journal et ses photos, et un pour tout le reste.
            </p>
          </div>

          {etat === null ? (
            <div className="flex items-center gap-2 text-[11.5px] text-terra-muted">
              <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={2} />
              Calcul de l'état des sauvegardes…
            </div>
          ) : (
            <>
              <button
                onClick={() => sauvegarder(aSauvegarder)}
                disabled={occupe || aSauvegarder.length === 0}
                className="w-full bg-terra-500 text-white rounded-xl py-3 font-medium text-sm flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {aSauvegarder.length === 0 ? (
                  <><CheckCircle2 className="w-4 h-4" strokeWidth={2} />Tout est sauvegardé</>
                ) : (
                  <><Save className="w-4 h-4" strokeWidth={2} />
                    Sauvegarder ce qui a changé ({aSauvegarder.length})</>
                )}
              </button>

              {/* Liste : mois puis jeux et suivis */}
              <div className="flex flex-col divide-y divide-terra-border/70 bg-white/60 rounded-xl border border-terra-border">
                {elements.map((el) => {
                  const estReste = el.cle === CLE_RESTE;
                  const statut = statutDe(el, faites);
                  const Icone = estReste ? Gamepad2 : BookOpen;
                  return (
                    <div key={el.cle} className="flex items-center gap-3 px-3 py-2.5">
                      <Icone className="w-4 h-4 text-terra-muted shrink-0" strokeWidth={1.8} />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm text-terra-900 leading-tight">
                          {estReste ? 'Jeux et suivis' : nomDuMois(el.cle)}
                        </div>
                        <div className="text-[10.5px] text-terra-muted leading-tight mt-0.5">
                          {estReste
                            ? 'faune, plats, défis, films, quiz, jeux, surprises'
                            : `${pluriel(el.nbEtapes, 'étape')} · ${pluriel(el.nbPhotos, 'photo')}`}
                        </div>
                        <div className="mt-1"><PastilleStatut statut={statut} /></div>
                      </div>
                      <button
                        onClick={() => sauvegarder([el])}
                        disabled={occupe}
                        className={`text-[11px] px-2.5 py-1.5 rounded-lg border shrink-0 disabled:opacity-50 ${
                          statut.code === 'ok'
                            ? 'border-terra-border text-terra-muted'
                            : 'border-terra-500 text-terra-500 font-medium'
                        }`}
                      >
                        {statut.code === 'ok' ? 'Refaire' : 'Sauvegarder'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* Fichiers prêts : un toucher de plus est nécessaire */}
          {prets && (
            <div className="bg-terra-500/10 rounded-xl p-3 flex flex-col gap-2">
              <p className="text-[11.5px] text-terra-900 leading-snug">
                {pluriel(prets.fichiers.length, 'fichier')} prêt{prets.fichiers.length > 1 ? 's' : ''}.
                Touche le bouton pour choisir où {prets.fichiers.length > 1 ? 'les ' : "l'"}enregistrer.
              </p>
              <button
                onClick={() => partager(prets.fichiers, prets.marques, true).catch((err) => {
                  console.error(err);
                  setMessage({ type: 'erreur', texte: 'Le partage a échoué.' });
                })}
                className="w-full bg-terra-500 text-white rounded-xl py-2.5 font-medium text-sm flex items-center justify-center gap-2"
              >
                <Share className="w-4 h-4" strokeWidth={2} />Enregistrer
              </button>
            </div>
          )}

          {/* Import */}
          <button
            onClick={() => inputFichier.current?.click()}
            disabled={occupe}
            className="w-full bg-white border border-terra-border text-terra-900 rounded-xl py-3 font-medium text-sm flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Upload className="w-4 h-4" strokeWidth={2} />Importer des sauvegardes
          </button>
          <p className="text-[10.5px] text-terra-muted/80 leading-snug -mt-1">
            Tu peux choisir plusieurs fichiers à la fois. Rien n'est effacé en bloc : pour chaque
            élément, la version la plus récente est gardée.
          </p>
          {/* Pas d'attribut accept : sur iOS, une extension inconnue (.vanicuna)
              rendrait les fichiers grisés dans le sélecteur. */}
          <input ref={inputFichier} type="file" multiple onChange={importer} className="hidden" />

          {enCours && (
            <div className="flex items-center gap-2 text-[11.5px] text-terra-muted">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" strokeWidth={2} />
              {enCours}
            </div>
          )}

          {message && (
            <p className={`text-[11.5px] leading-snug whitespace-pre-line ${
              message.type === 'ok' ? 'text-emerald-700' : message.type === 'erreur' ? 'text-red-500' : 'text-terra-muted'
            }`}>
              {message.texte}
            </p>
          )}
        </Bloc>

        {/* ─── Notifications (pour tenter de débloquer la persistance) ─── */}
        {statutNotif !== 'granted' && (
          <Bloc>
            <div>
              <div className="font-serif text-lg text-terra-900 leading-tight">Notifications</div>
              <p className="text-[11.5px] text-terra-muted mt-1 leading-snug">
                L'app n'envoie aucune notification. Les autoriser ne sert qu'à tenter de
                débloquer le stockage persistant sur Safari — sans garantie, mais sans risque
                non plus. À faire depuis l'app ouverte via l'écran d'accueil.
              </p>
            </div>

            {statutNotif === 'denied' ? (
              <p className="text-[11.5px] text-terra-muted leading-snug">
                Refusées précédemment — Safari ne redemandera pas. Pour changer d'avis :
                réglages du téléphone → Safari (ou l'app installée) → Notifications.
              </p>
            ) : statutNotif === 'non-supporte' ? (
              <p className="text-[11.5px] text-terra-muted leading-snug">
                Non disponible ici — ouvre l'app depuis son icône sur l'écran d'accueil.
              </p>
            ) : (
              <button onClick={demanderNotifications}
                      className="w-full bg-white border border-terra-border text-terra-900 rounded-xl py-2.5 font-medium text-xs flex items-center justify-center gap-2">
                <Bell className="w-3.5 h-3.5" strokeWidth={2} />Autoriser les notifications
              </button>
            )}
          </Bloc>
        )}

        {/* ─── Stockage ─── */}
        {usage != null && (
          <div className="flex items-center gap-2 text-[11.5px] text-terra-muted px-1">
            <HardDrive className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
            {formaterOctets(usage)} utilisés{quota ? ` sur ${formaterOctets(quota)} disponibles` : ''}
          </div>
        )}
      </div>
    </div>
  );
}
