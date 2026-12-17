/* ════════════════════════════════════════════════════════════════════
   carte.js — création d'une carte Leaflet aux couleurs de l'app
   ──────────────────────────────────────────────────────────────────
   Deux couches de fond superposées :
     1. Contours des pays d'Amérique du Sud, inclus dans l'app
        (donnees/paysAmeriqueSud.json, Natural Earth 1:50m). Toujours
        disponibles, même sans réseau.
     2. Tuiles OpenStreetMap par-dessus quand il y a du réseau. Les
        tuiles déjà vues sont gardées en cache par le service worker
        (voir vite.config.js) et restent visibles hors ligne.
   Les contours sont dans un « pane » placé SOUS les tuiles : quand les
   tuiles manquent (hors ligne), on voit les contours à travers.
   ════════════════════════════════════════════════════════════════════ */

import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import pays from '../donnees/paysAmeriqueSud.json';

export const BORNES_AMERIQUE_SUD = [[-56, -82], [13, -34]];
export const COULEUR_POINT = '#c9623f'; // terra-500

export function creerCarte(element) {
  const carte = L.map(element, {
    zoomControl: false,
    attributionControl: true,
    minZoom: 2,
    maxZoom: 18,
    worldCopyJump: true,
  });
  carte.attributionControl.setPrefix(false);
  L.control.zoom({ position: 'bottomright' }).addTo(carte);

  carte.createPane('fondPays');
  carte.getPane('fondPays').style.zIndex = 150; // sous les tuiles (200)

  L.geoJSON(pays, {
    pane: 'fondPays',
    interactive: false,
    style: {
      color: '#8a6a44',      // sepia
      weight: 1,
      fillColor: '#f4ecd6',  // parchemin-carte
      fillOpacity: 1,
    },
  }).addTo(carte);

  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    crossOrigin: true,
  }).addTo(carte);

  carte.fitBounds(BORNES_AMERIQUE_SUD);
  return carte;
}

/** Point rond (pas d'image : évite les icônes cassées hors ligne). */
export function pointEtape(latlng, { actif = false, dernier = false } = {}) {
  // bubblingMouseEvents: false → toucher un point ne déclenche pas aussi
  // le clic sur la carte (qui ferme la miniature).
  return L.circleMarker(latlng, { ...styleEtape({ actif, dernier }), bubblingMouseEvents: false });
}

export function styleEtape({ actif = false, dernier = false } = {}) {
  return {
    radius: actif ? 10 : dernier ? 8 : 6.5,
    color: '#ffffff',
    weight: actif ? 3 : 2,
    fillColor: actif ? '#2a1a0e' : COULEUR_POINT,
    fillOpacity: 1,
  };
}

/**
 * Marqueur « à la Polarsteps » : rond avec la photo de couverture.
 * urlPhoto peut être null (étape sans photo → rond uni).
 * Le style est dans index.css (.marqueur-etape).
 */
export const TAILLE_MARQUEUR = 42;

export function marqueurPhoto(latlng, urlPhoto, { dernier = false } = {}) {
  // Photo en image de fond et non en <img> : leaflet.css impose
  // `width: auto !important` aux <img> des marqueurs, ce qui laissait une
  // photo verticale au milieu du rond (moitié orange).
  const contenu = urlPhoto
    ? `<span class="marqueur-etape-photo" style="background-image:url('${urlPhoto}')"></span>`
    : '<span class="marqueur-etape-vide"></span>';
  const icone = L.divIcon({
    className: `marqueur-etape${dernier ? ' dernier' : ''}`,
    html: `<div class="marqueur-etape-rond">${contenu}</div>`,
    iconSize: [TAILLE_MARQUEUR, TAILLE_MARQUEUR],
    iconAnchor: [TAILLE_MARQUEUR / 2, TAILLE_MARQUEUR / 2],
  });
  return L.marker(latlng, { icon: icone, keyboard: false });
}

/**
 * Points d'un arc léger entre a et b ([lat, lng]) : sert aux trajets en
 * avion, pour qu'ils ne ressemblent pas à une route.
 */
export function arc(a, b, n = 24) {
  const [la1, lo1] = a;
  const [la2, lo2] = b;
  const dLa = la2 - la1;
  const dLo = lo2 - lo1;
  // Point de contrôle décalé perpendiculairement (15 % de la longueur)
  const cLa = (la1 + la2) / 2 + dLo * 0.15;
  const cLo = (lo1 + lo2) / 2 - dLa * 0.15;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    pts.push([u * u * la1 + 2 * u * t * cLa + t * t * la2, u * u * lo1 + 2 * u * t * cLo + t * t * lo2]);
  }
  return pts;
}

export function positionValide(lat, lng) {
  return (
    Number.isFinite(lat) && Number.isFinite(lng) &&
    lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180
  );
}

export function formaterPosition(lat, lng) {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

export { L };
