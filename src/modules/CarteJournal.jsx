import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, X, ChevronRight, Image as ImageIcon, MapPinOff } from 'lucide-react';
import { db } from '../db';
import { versBlob } from '../utils/photos';
import ImageBlob from '../composants/ImageBlob';
import { formaterPeriode } from '../utils/dates';
import { creerCarte, marqueurPhoto, positionValide, arc, COULEUR_POINT, L } from '../utils/carte';

/* ════════════════════════════════════════════════════════════════════
   CARTE DU VOYAGE — route /journal/bord/carte
   ──────────────────────────────────────────────────────────────────
   Un point par étape qui a une position, reliés dans l'ordre des
   dates (ligne droite d'une étape à l'autre, pas le trajet routier).
   Toucher un point affiche sa miniature : date, titre, couverture.
   ════════════════════════════════════════════════════════════════════ */

function Miniature({ entree, onFermer }) {
  // Même couverture que dans la liste du journal : la première photo.
  const couverture = useLiveQuery(
    () => db.journalPhotos.where('entreeId').equals(entree.id).first(),
    [entree.id]
  );

  return (
    <div className="absolute left-3 right-3 bottom-3 z-[500]">
      <div className="relative">
        <Link
          to={`/journal/bord/${entree.id}`}
          className="flex items-center gap-3 bg-terra-100 rounded-2xl p-2 pr-9 border border-terra-border shadow-lg active:bg-terra-200/60"
        >
          <div className="w-20 h-20 rounded-xl overflow-hidden bg-terra-200 flex-shrink-0">
            {couverture?.miniature ? (
              <ImageBlob blob={couverture.miniature} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-terra-muted/50">
                <ImageIcon className="w-6 h-6" strokeWidth={1.7} />
              </div>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[10px] uppercase tracking-wider text-terra-500">
              {formaterPeriode(entree.dateDebut, entree.dateFin)}
            </div>
            <div className="font-serif text-base text-terra-900 leading-tight line-clamp-2">
              {entree.titre}
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-terra-muted/60 flex-shrink-0" strokeWidth={2} />
        </Link>
        <button
          onClick={onFermer}
          className="absolute top-1.5 right-1.5 p-1 text-terra-muted"
          aria-label="Fermer"
        >
          <X className="w-4 h-4" strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}

export default function CarteJournal() {
  const navigate = useNavigate();
  const conteneur = useRef(null);
  const carteRef = useRef(null);
  const calqueRef = useRef(null);
  const marqueursRef = useRef(new Map()); // id étape → marqueur
  const dejaCadre = useRef(false);

  const entrees = useLiveQuery(() => db.journalEntrees.toArray(), []);
  const [selection, setSelection] = useState(null);

  const { placees, sansPosition } = useMemo(() => {
    const liste = entrees || [];
    const placees = liste
      .filter((e) => positionValide(e.lat, e.lng))
      .sort((a, b) =>
        (a.dateDebut || '').localeCompare(b.dateDebut || '') ||
        (new Date(a.createdAt) - new Date(b.createdAt))
      );
    return { placees, sansPosition: liste.length - placees.length };
  }, [entrees]);

  // Photo de couverture de chaque étape placée (première photo, comme
  // dans la liste du journal) → URL affichable dans les marqueurs.
  const idsPlacees = placees.map((e) => e.id).join(',');
  const couvertures = useLiveQuery(async () => {
    const map = new Map();
    for (const e of placees) {
      const p = await db.journalPhotos.where('entreeId').equals(e.id).first();
      if (p?.miniature) map.set(e.id, p.miniature);
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsPlacees]);

  const [urls, setUrls] = useState(new Map());
  useEffect(() => {
    if (!couvertures) return undefined;
    const nouvelles = new Map([...couvertures].map(([id, donnees]) => [id, URL.createObjectURL(versBlob(donnees))]));
    setUrls(nouvelles);
    return () => nouvelles.forEach((u) => URL.revokeObjectURL(u));
  }, [couvertures]);

  // Création de la carte (une fois)
  useEffect(() => {
    const carte = creerCarte(conteneur.current);
    carteRef.current = carte;
    calqueRef.current = L.layerGroup().addTo(carte);
    carte.on('click', () => setSelection(null));

    // Ronds plus petits quand la carte est dézoomée (variable CSS lue
    // par .marqueur-etape-rond dans index.css).
    const ajusterTaille = () => {
      const z = carte.getZoom();
      const echelle = z <= 3 ? 0.6 : z <= 4 ? 0.8 : z <= 5 ? 1 : z <= 6 ? 1 : 1;
      carte.getContainer().style.setProperty('--echelle-marqueur', echelle);
    };
    carte.on('zoom', ajusterTaille);
    ajusterTaille();

    setTimeout(() => carte.invalidateSize(), 50);
    return () => {
      carte.remove();
      carteRef.current = null;
    };
  }, []);

  // Points + tracé, redessinés quand les étapes changent
  useEffect(() => {
    const carte = carteRef.current;
    const calque = calqueRef.current;
    if (!carte || !calque || !entrees) return;
    calque.clearLayers();
    marqueursRef.current.clear();

    const points = placees.map((e) => [e.lat, e.lng]);

    // Tracé : segments au sol regroupés en lignes continues ; un segment
    // dont l'étape d'arrivée est cochée « en avion » devient un arc fin
    // et pâle, pour ne pas passer pour une route.
    let auSol = [];
    const finirAuSol = () => {
      if (auSol.length > 1) {
        L.polyline(auSol, {
          color: COULEUR_POINT, weight: 2.5, opacity: 0.75, dashArray: '6 6', interactive: false,
        }).addTo(calque);
      }
      auSol = [];
    };
    points.forEach((pt, i) => {
      if (i > 0 && placees[i].enAvion) {
        finirAuSol();
        L.polyline(arc(points[i - 1], pt), {
          color: '#8a6a44', weight: 1.2, opacity: 0.35, dashArray: '2 5', interactive: false,
        }).addTo(calque);
      }
      auSol.push(pt);
    });
    finirAuSol();
    placees.forEach((e, i) => {
      const m = marqueurPhoto([e.lat, e.lng], urls.get(e.id) || null, {
        dernier: i === placees.length - 1,
      }).addTo(calque);
      m.on('click', () => setSelection(e.id));
      marqueursRef.current.set(e.id, m);
    });

    // Cadrage initial seulement (pas à chaque mise à jour)
    if (!dejaCadre.current && points.length) {
      if (points.length === 1) carte.setView(points[0], 8);
      // Marge haute plus grande : l'en-tête recouvre le haut de la carte.
      else carte.fitBounds(points, { paddingTopLeft: [40, 120], paddingBottomRight: [40, 40], maxZoom: 9 });
      dejaCadre.current = true;
    }
  }, [placees, entrees, urls]);

  // Mise en avant de l'étape sélectionnée (anneau + passe devant les autres)
  useEffect(() => {
    marqueursRef.current.forEach((m, id) => {
      const actif = id === selection;
      m.getElement()?.classList.toggle('actif', actif);
      m.setZIndexOffset(actif ? 1000 : 0);
    });
  }, [selection, placees, urls]);

  const entreeSelectionnee = placees.find((e) => e.id === selection);

  return (
    // Quand la miniature est ouverte, on remonte zoom et crédits au-dessus d'elle.
    <div className={`relative h-full ${entreeSelectionnee ? 'carte-miniature-ouverte' : ''}`}>
      <div ref={conteneur} className="absolute inset-0" />

      {/* En-tête par-dessus la carte */}
      <div className="absolute top-0 left-0 right-0 z-[500] px-4 pt-3 pb-6 bg-gradient-to-b from-terra-50 via-terra-50/90 to-transparent pointer-events-none">
        <button
          onClick={() => navigate('/journal/bord')}
          className="flex items-center gap-1.5 text-terra-500 pointer-events-auto"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={2.5} />
          <span className="text-sm">Journal</span>
        </button>
        <h1 className="text-2xl font-serif font-semibold text-terra-900 leading-tight mt-1">
          Carte du voyage
        </h1>
        {entrees && (
          <p className="text-[11px] text-terra-muted italic">
            {placees.length} étape{placees.length !== 1 ? 's' : ''} sur la carte
            {sansPosition > 0 && ` · ${sansPosition} sans position`}
          </p>
        )}
      </div>

      {entrees && placees.length === 0 && (
        <div className="absolute inset-x-6 top-1/2 -translate-y-1/2 z-[500] bg-terra-100/95 border border-terra-border rounded-2xl p-4 text-center shadow">
          <MapPinOff className="w-8 h-8 mx-auto text-terra-muted/60 mb-2" strokeWidth={1.5} />
          <p className="font-serif text-terra-900 mb-1">Aucune étape placée</p>
          <p className="text-[12px] text-terra-muted leading-snug">
            Ajoute une position en créant ou en modifiant une étape : ta position actuelle,
            un point sur la carte, une recherche ou des coordonnées.
          </p>
        </div>
      )}

      {entreeSelectionnee && (
        <Miniature entree={entreeSelectionnee} onFermer={() => setSelection(null)} />
      )}
    </div>
  );
}
