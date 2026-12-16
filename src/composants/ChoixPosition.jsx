import { useEffect, useRef, useState } from 'react';
import { LocateFixed, Map as IconeCarte, Search, Hash, X, Check, Loader2, MapPin, WifiOff } from 'lucide-react';
import { creerCarte, pointEtape, positionValide, formaterPosition, L } from '../utils/carte';

/* ════════════════════════════════════════════════════════════════════
   ChoixPosition — position GPS facultative d'une étape du journal
   ──────────────────────────────────────────────────────────────────
   Quatre façons de la donner :
     • Ma position     → GPS du téléphone (marche sans réseau)
     • Sur la carte    → on touche l'endroit
     • Rechercher      → suggestions de lieux (réseau nécessaire),
                         via Photon (photon.komoot.io, données OSM)
     • Coordonnées     → latitude / longitude saisies à la main
   Props :
     lat, lng          nombres ou null
     onChange(pos)     pos = { lat, lng } ou null
     lieu              texte du champ Lieu (pré-remplit la recherche)
     onLieu(texte)     appelé quand une suggestion est choisie et que
                       le champ Lieu est vide
     proposerPositionActuelle
                       si vrai et pas encore de position : bandeau
                       « Ajouter ta position actuelle ? » (nouvelle étape
                       datée d'aujourd'hui). Si la localisation est déjà
                       autorisée, la position est cherchée en avance pour
                       que « Oui » soit instantané.
   ════════════════════════════════════════════════════════════════════ */

const URL_PHOTON = 'https://photon.komoot.io/api/';

function libelleSuggestion(p) {
  const principal = p.name || p.street || p.city || '';
  const reste = [p.city !== principal ? p.city : null, p.state, p.country]
    .filter(Boolean)
    .filter((v, i, t) => t.indexOf(v) === i);
  return { principal, secondaire: reste.join(', ') };
}

// Accepte "-24,78" comme "-24.78"
function lireNombre(texte) {
  const t = String(texte).trim().replace(',', '.');
  return t === '' ? NaN : Number(t);
}

const classeBouton =
  'flex-1 flex flex-col items-center gap-1 px-1 py-2 rounded-xl text-[10.5px] border transition-colors';
const classeChamp =
  'w-full bg-white border border-terra-border rounded-lg px-3 py-2 text-sm text-terra-900 placeholder:text-terra-muted outline-none focus:border-terra-500 transition-colors';

/* ─── Recherche de lieux ──────────────────────────────────────────── */

function PanneauRecherche({ lieu, onChoisir }) {
  const [texte, setTexte] = useState(lieu || '');
  const [resultats, setResultats] = useState([]);
  const [etat, setEtat] = useState('repos'); // repos | chargement | vide | erreur | horsLigne
  const inputRef = useRef(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  useEffect(() => {
    const q = texte.trim();
    if (q.length < 3) {
      setResultats([]);
      setEtat('repos');
      return undefined;
    }
    if (!navigator.onLine) {
      setEtat('horsLigne');
      return undefined;
    }
    const controleur = new AbortController();
    const minuteur = setTimeout(async () => {
      setEtat('chargement');
      try {
        const params = new URLSearchParams({ q, limit: '6', lang: 'fr' });
        const rep = await fetch(`${URL_PHOTON}?${params}`, { signal: controleur.signal });
        if (!rep.ok) throw new Error(`HTTP ${rep.status}`);
        const json = await rep.json();
        const liste = (json.features || []).map((f) => ({
          lat: f.geometry.coordinates[1],
          lng: f.geometry.coordinates[0],
          ...libelleSuggestion(f.properties || {}),
        }));
        setResultats(liste);
        setEtat(liste.length ? 'repos' : 'vide');
      } catch (err) {
        if (err.name === 'AbortError') return;
        console.error('Recherche de lieu :', err);
        setEtat(navigator.onLine ? 'erreur' : 'horsLigne');
      }
    }, 450);
    return () => {
      clearTimeout(minuteur);
      controleur.abort();
    };
  }, [texte]);

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          value={texte}
          onChange={(e) => setTexte(e.target.value)}
          placeholder="Ex : Purmamarca, Argentine"
          className={classeChamp}
        />
        {etat === 'chargement' && (
          <Loader2 className="w-4 h-4 animate-spin text-terra-muted absolute right-3 top-2.5" strokeWidth={2} />
        )}
      </div>

      {etat === 'horsLigne' && (
        <p className="flex items-start gap-1.5 text-[11px] text-terra-muted leading-snug">
          <WifiOff className="w-3.5 h-3.5 shrink-0 mt-px" strokeWidth={2} />
          Pas de réseau : la recherche a besoin d'Internet. Utilise « Ma position »,
          la carte ou des coordonnées.
        </p>
      )}
      {etat === 'vide' && <p className="text-[11px] text-terra-muted">Aucun lieu trouvé.</p>}
      {etat === 'erreur' && <p className="text-[11px] text-red-500">La recherche n'a pas répondu, réessaie.</p>}

      {resultats.length > 0 && (
        <div className="flex flex-col divide-y divide-terra-border/70 bg-white rounded-lg border border-terra-border">
          {resultats.map((r, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onChoisir(r)}
              className="flex items-start gap-2 px-3 py-2 text-left active:bg-terra-100"
            >
              <MapPin className="w-3.5 h-3.5 text-terra-500 shrink-0 mt-0.5" strokeWidth={2} />
              <span className="min-w-0">
                <span className="block text-sm text-terra-900 leading-tight truncate">{r.principal}</span>
                {r.secondaire && (
                  <span className="block text-[10.5px] text-terra-muted leading-tight truncate">{r.secondaire}</span>
                )}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ─── Coordonnées à la main ───────────────────────────────────────── */

function PanneauCoordonnees({ lat, lng, onValider }) {
  const [txtLat, setTxtLat] = useState(lat != null ? String(lat) : '');
  const [txtLng, setTxtLng] = useState(lng != null ? String(lng) : '');
  const [erreur, setErreur] = useState('');

  // Coller "-24.78, -65.41" dans le premier champ remplit les deux.
  const onCollerLat = (e) => {
    const t = e.clipboardData.getData('text');
    const m = t.match(/(-?\d+(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d+(?:[.,]\d+)?)/);
    if (m && t.trim().split(/[,;\s]+/).length >= 2) {
      e.preventDefault();
      setTxtLat(m[1]);
      setTxtLng(m[2]);
    }
  };

  const valider = () => {
    const la = lireNombre(txtLat);
    const lo = lireNombre(txtLng);
    if (!positionValide(la, lo)) {
      setErreur('Latitude entre -90 et 90, longitude entre -180 et 180.');
      return;
    }
    onValider({ lat: la, lng: lo });
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <div className="flex-1">
          <label className="text-[10.5px] text-terra-muted block mb-0.5">Latitude</label>
          <input type="text" inputMode="decimal" value={txtLat} onPaste={onCollerLat}
                 onChange={(e) => setTxtLat(e.target.value)} placeholder="-24.7859" className={classeChamp} />
        </div>
        <div className="flex-1">
          <label className="text-[10.5px] text-terra-muted block mb-0.5">Longitude</label>
          <input type="text" inputMode="decimal" value={txtLng}
                 onChange={(e) => setTxtLng(e.target.value)} placeholder="-65.4116" className={classeChamp} />
        </div>
      </div>
      <p className="text-[10.5px] text-terra-muted leading-snug">
        En Amérique du Sud, les deux sont presque toujours négatives (sud et ouest).
      </p>
      {erreur && <p className="text-[11px] text-red-500">{erreur}</p>}
      <button type="button" onClick={valider}
              className="w-full bg-terra-500 text-white rounded-lg py-2 text-sm font-medium flex items-center justify-center gap-1.5">
        <Check className="w-4 h-4" strokeWidth={2.5} />Valider
      </button>
    </div>
  );
}

/* ─── Choix sur la carte (plein écran) ────────────────────────────── */

function CarteChoix({ lat, lng, onValider, onFermer }) {
  const conteneur = useRef(null);
  const [choix, setChoix] = useState(lat != null && lng != null ? { lat, lng } : null);

  useEffect(() => {
    const carte = creerCarte(conteneur.current);
    let marqueur = null;
    const placer = (pos) => {
      if (marqueur) marqueur.setLatLng(pos);
      else marqueur = pointEtape(pos, { actif: true }).addTo(carte);
    };
    if (choix) {
      placer(choix);
      carte.setView(choix, 7);
    }
    carte.on('click', (e) => {
      const pos = { lat: e.latlng.lat, lng: L.Util.wrapNum(e.latlng.lng, [-180, 180], true) };
      placer(e.latlng);
      setChoix(pos);
    });
    // La carte est créée pendant l'apparition du calque : recalcul de taille.
    setTimeout(() => carte.invalidateSize(), 50);
    return () => carte.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-[1000] flex justify-center bg-black/40">
      <div className="relative w-full max-w-[450px] h-dvh flex flex-col bg-terra-50">
        <div className="flex items-center justify-between px-4 py-3 border-b border-terra-border">
          <button type="button" onClick={onFermer} className="text-sm text-terra-500">Annuler</button>
          <div className="font-serif text-base text-terra-900">Touche l'endroit</div>
          <button type="button" disabled={!choix} onClick={() => onValider(choix)}
                  className="text-sm font-medium text-terra-500 disabled:opacity-40">Valider</button>
        </div>
        <div ref={conteneur} className="flex-1" />
        {choix && (
          <div className="absolute bottom-4 left-4 z-[500] bg-white/95 rounded-lg px-2.5 py-1 text-[11px] text-terra-900 shadow">
            {formaterPosition(choix.lat, choix.lng)}
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Composant principal ─────────────────────────────────────────── */

export default function ChoixPosition({ lat, lng, onChange, lieu, onLieu, proposerPositionActuelle = false }) {
  const [mode, setMode] = useState(null); // null | 'recherche' | 'coords' | 'carte'
  const [gps, setGps] = useState(null);   // null | 'chargement' | message d'erreur
  const aPosition = lat != null && lng != null;

  const [propositionFermee, setPropositionFermee] = useState(false);
  const [positionPrete, setPositionPrete] = useState(null);
  const afficherProposition =
    proposerPositionActuelle && !aPosition && !propositionFermee && mode === null && gps === null;

  // Recherche anticipée, seulement si la localisation est déjà autorisée
  // (sinon on ne déclenche pas la demande d'autorisation sans toucher).
  useEffect(() => {
    if (!afficherProposition || positionPrete || !navigator.permissions?.query) return undefined;
    let annule = false;
    navigator.permissions.query({ name: 'geolocation' }).then((st) => {
      if (annule || st.state !== 'granted') return;
      navigator.geolocation.getCurrentPosition(
        (p) => { if (!annule) setPositionPrete({ lat: p.coords.latitude, lng: p.coords.longitude }); },
        () => {},
        { enableHighAccuracy: true, timeout: 20000, maximumAge: 120000 }
      );
    }).catch(() => {});
    return () => { annule = true; };
  }, [afficherProposition, positionPrete]);

  const choisir = (pos) => {
    onChange(pos);
    setMode(null);
    setGps(null);
  };

  const maPosition = () => {
    setMode(null);
    if (!('geolocation' in navigator)) {
      setGps("Ce navigateur ne donne pas accès au GPS.");
      return;
    }
    setGps('chargement');
    navigator.geolocation.getCurrentPosition(
      (p) => choisir({ lat: p.coords.latitude, lng: p.coords.longitude }),
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGps("Localisation refusée. Pour l'autoriser : Réglages de l'iPhone → Confidentialité → Service de localisation → Safari (ou l'app).");
        } else if (err.code === err.TIMEOUT) {
          setGps("Le GPS n'a pas trouvé de position à temps. Réessaie à découvert.");
        } else {
          setGps('Position indisponible pour le moment.');
        }
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 }
    );
  };

  const basculer = (m) => {
    setGps(null);
    setMode((actuel) => (actuel === m ? null : m));
  };

  const bouton = (m, Icone, texte, action) => {
    const actif = mode === m || (m === 'gps' && gps === 'chargement');
    return (
      <button
        type="button"
        onClick={action}
        className={`${classeBouton} ${actif
          ? 'bg-terra-500 text-white border-terra-500'
          : 'bg-terra-100 text-terra-muted border-terra-border'}`}
      >
        {m === 'gps' && gps === 'chargement'
          ? <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
          : <Icone className="w-4 h-4" strokeWidth={2} />}
        {texte}
      </button>
    );
  };

  return (
    <div>
      <label className="text-[11px] text-terra-muted block mb-1">
        Position sur la carte <span className="text-terra-muted/60">(facultatif)</span>
      </label>

      {afficherProposition && (
        <div className="flex items-center gap-2 bg-terra-500/10 border border-terra-500/30 rounded-lg px-3 py-2 mb-2">
          <LocateFixed className="w-4 h-4 text-terra-500 shrink-0" strokeWidth={2} />
          <span className="flex-1 text-[12.5px] text-terra-900 leading-snug">
            Ajouter ta position actuelle à cette étape ?
          </span>
          <button type="button" onClick={() => setPropositionFermee(true)}
                  className="text-[12px] text-terra-muted px-2 py-1">Non</button>
          <button type="button"
                  onClick={() => (positionPrete ? choisir(positionPrete) : maPosition())}
                  className="text-[12px] font-medium text-white bg-terra-500 rounded-md px-3 py-1">Oui</button>
        </div>
      )}

      {aPosition && (
        <div className="flex items-center gap-2 bg-white border border-terra-border rounded-lg px-3 py-2 mb-2">
          <MapPin className="w-4 h-4 text-terra-500 shrink-0" strokeWidth={2} />
          <span className="flex-1 text-sm text-terra-900 tabular-nums">{formaterPosition(lat, lng)}</span>
          <button type="button" onClick={() => choisir(null)} className="text-terra-muted p-0.5" aria-label="Retirer la position">
            <X className="w-4 h-4" strokeWidth={2} />
          </button>
        </div>
      )}

      <div className="flex gap-1.5">
        {bouton('gps', LocateFixed, 'Ma position', maPosition)}
        {bouton('carte', IconeCarte, 'Sur la carte', () => basculer('carte'))}
        {bouton('recherche', Search, 'Rechercher', () => basculer('recherche'))}
        {bouton('coords', Hash, 'Coordonnées', () => basculer('coords'))}
      </div>

      {gps && gps !== 'chargement' && (
        <p className="text-[11px] text-red-500 mt-2 leading-snug">{gps}</p>
      )}

      {mode === 'recherche' && (
        <div className="mt-2">
          <PanneauRecherche
            lieu={lieu}
            onChoisir={(r) => {
              if (!lieu?.trim() && onLieu) onLieu([r.principal, r.secondaire].filter(Boolean).join(', '));
              choisir({ lat: r.lat, lng: r.lng });
            }}
          />
        </div>
      )}
      {mode === 'coords' && (
        <div className="mt-2">
          <PanneauCoordonnees lat={lat} lng={lng} onValider={choisir} />
        </div>
      )}
      {mode === 'carte' && (
        <CarteChoix lat={lat} lng={lng} onValider={choisir} onFermer={() => setMode(null)} />
      )}
    </div>
  );
}
