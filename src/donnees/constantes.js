import lieux from './lieux.json';

// module Planification

export const PAYS = ['Chili', 'Bolivie', 'Pérou', 'Equateur', 'Argentine'];

export const TYPES_ACTIVITES = ['Trek', 'Randonnée', 'Culture', 'Nature', 'Faune', 'Excursion', 'Gastronomie', 'Divers'];

export const COULEURS_TYPES_ACTIVITES = {
  Trek:        '#c9623f', // terracotta
  Randonnée:   '#8a5a2b', // terre brûlée
  Culture:     '#9a5b8c', // mauve patrimoine
  Nature:      '#5e8c4a', // vert feuillage
  Faune:       '#2f8f7f', // sarcelle
  Excursion:   '#3a7ca5', // bleu eau
  Gastronomie: '#d4872a', // ambre
  Divers:      '#8a7560', // taupe
};

export const ICONES_TYPES_ACTIVITES = {
  Trek:        '/images/zones/trek.png',
  Randonnée:   '/images/zones/randonnee.png',
  Culture:     '/images/zones/culture.png',
  Nature:      '/images/zones/nature.png',
  Faune:       '/images/zones/faune.png',
  Excursion:   '/images/zones/excursion.png',
  Gastronomie: '/images/zones/gastronomie.png',
  Divers:      '/images/zones/divers.png',
};

// module Faune

export const RARETE_LIBELLES = {
  1: 'commun',
  2: 'peu commun',
  3: 'rare',
};

// module Défis / Premières fois

export const TYPES_DEFI = ['Sport', 'Gastronomie', 'Culture', 'Nature', 'Insolite', 'Aventure'];

export const COULEURS_DEFI = {
  'Sport':       { barre: '#3a7ca5', badgeBg: '#E6F1FB', badgeText: '#134564' }, // bleu eau, cohérent avec Excursion
  'Gastronomie': { barre: '#d4872a', badgeBg: '#FBEEDC', badgeText: '#7a4f13' }, // ambre, cohérent avec le module Gastronomie
  'Culture':     { barre: '#9a5b8c', badgeBg: '#F5E9F2', badgeText: '#5c2f52' }, // mauve patrimoine, cohérent avec Activités
  'Nature':      { barre: '#5e8c4a', badgeBg: '#EAF3E1', badgeText: '#33531f' }, // vert feuillage, cohérent avec Activités
  'Insolite':     { barre: '#c2478a', badgeBg: '#FBE7F0', badgeText: '#7a1f52' }, // rose vif
  'Aventure':    { barre: '#4a5a8c', badgeBg: '#E8EAF3', badgeText: '#2b3560' }, // bleu ardoise
  'À définir':   { barre: '#9a7055', badgeBg: '#F1E9E1', badgeText: '#5c4632' }, // taupe / terra-muted
};

// module Gastronomie

export const TYPES_GASTRONOMIE = ['Boisson', 'Plat', 'Dessert'];

export const COULEURS_PAYS = {
  'Pérou':     { barre: '#B8452F', iconBg: '#FBEAE6', iconText: '#7A2C1C', accent: '#B8452F' }, // rouge terracotta
  'Bolivie':   { barre: '#5B8C3A', iconBg: '#EAF3E1', iconText: '#3B5F26', accent: '#5B8C3A' }, // vert
  'Chili':     { barre: '#1F6FB2', iconBg: '#E6F1FB', iconText: '#0B3A5E', accent: '#1F6FB2' }, // bleu
  'Equateur':  { barre: '#C4941F', iconBg: '#FBF1DC', iconText: '#7A5A0F', accent: '#C4941F' }, // or / moutarde
  'Argentine': { barre: '#6E4A96', iconBg: '#F0E9F7', iconText: '#452D63', accent: '#6E4A96' }, // violet
};

export const COULEURS_TYPE = {
  Plat:    '#c9623f', // terracotta (terra-500)
  Boisson: '#7a4f2e', // brun (terra-700)
  Dessert: '#d4872a', // ambre
};

// Couleurs par TYPE de plat (utilisées par CartePlat : barre, pastille d'icône, badge, guillemet)
export const COULEURS_TYPES_GASTRONOMIE = {
  Plat:    { barre: '#c9623f', iconBg: '#FBEAE6', iconText: '#7A2C1C', accent: '#c9623f' }, // terracotta
  Boisson: { barre: '#7a4f2e', iconBg: '#F1E6DA', iconText: '#4D3019', accent: '#7a4f2e' }, // brun
  Dessert: { barre: '#d4872a', iconBg: '#FBEEDC', iconText: '#7a4f13', accent: '#d4872a' }, // ambre
};

export const couleursDuType = (type) =>
  COULEURS_TYPES_GASTRONOMIE[type] || COULEURS_TYPES_GASTRONOMIE.Plat;

// SVG monochromes, colorés via un masque CSS (voir CartePlat.jsx)
export const ICONES_TYPES_GASTRONOMIE = {
  Plat:    '/images/journal/plat.svg',
  Boisson: '/images/journal/boisson.svg',
  Dessert: '/images/journal/dessert.svg',
};

export const couleursDuPlat = (plat) => {
  const pays = Array.isArray(plat.pays) ? plat.pays[0] : plat.pays;
  return COULEURS_PAYS[pays] || COULEURS_PAYS['Pérou'];
};

export function versSlug(texte) {
  return texte
    .toLowerCase()
    .normalize('NFD')                  // sépare les accents des lettres
    .replace(/[\u0300-\u036f]/g, '')   // supprime les accents
    .replace(/\s+/g, '-')              // espaces → tirets
    .replace(/[^a-z0-9-]/g, '');       // supprime tout sauf lettres/chiffres/tirets
}

export function paysDuSlug(slug) {
  return PAYS.find((p) => versSlug(p) === slug) || null;
}

// Drapeaux et images pour la page d'accueil Planification
export const DRAPEAUX = {
  'Pérou': '/images/planification/perou_flag.png',
  'Equateur': '/images/planification/equateur_flag.svg',
  'Bolivie': '/images/planification/bolivie_flag.svg',
  'Chili': '/images/planification/chili_flag.png',
  'Argentine': '/images/planification/argentine_flag.png',
};

export const IMAGES_PAYS = {
  'Pérou': '/images/planification/perou.jpg',
  'Equateur': '/images/planification/equateur.jpg',
  'Bolivie': '/images/planification/bolivie.jpg',
  'Chili': '/images/planification/chili.jpg',
  'Argentine': '/images/planification/argentine.jpg',
};

export const IMAGES_PAYS_HEADER = {
  'Pérou':    '/images/planification/header_perou.png',
  'Equateur': '/images/planification/header_equateur.png',
  'Bolivie':  '/images/planification/header_bolivie.png',
  'Chili':    '/images/planification/header_chili.png',
  'Argentine':'/images/planification/header_argentine.png',
};

export const ICONES_ZONES = {
  // Pérou
  'cuzco':           '/images/zones/cuzco.png',
  'arequipa':        '/images/zones/arequipa.png',
  'ayacucho':        '/images/zones/ayacucho.png',
  'huaraz':          '/images/zones/huaraz.png',
  'paracas':         '/images/zones/paracas.png',
  'lima':         '/images/zones/lima.png',
  'chachapoyas':         '/images/zones/chachapoyas.png',
  'puno-cuzco':         '/images/zones/puno-cuzco.png',
  'cuzco-nazca':         '/images/zones/cuzco-nazca.png',
  'cote-pacifique-nord':   '/images/zones/nord-perou.png',
 
  // Bolivie
  'la-paz':          '/images/zones/la-paz.png',
  'uyuni':           '/images/zones/uyuni.png',
  'rurrenabaque':      '/images/zones/rurrenabaque.png',
  'sucre':           '/images/zones/sucre.png',
  'tupiza':           '/images/zones/tupiza.png',
  'cochabamba':           '/images/zones/cochabamba.png',
 
  // Equateur
  'quito':           '/images/zones/quito.png',
  'cuenca':          '/images/zones/cuenca.png',
  'ambato':          '/images/zones/ambato.png',
  'galapagos':       '/images/zones/galapagos.png',
  'loja':       '/images/zones/loja.png',
 
  // Chili
  'nord-du-chili':       '/images/zones/atacama.png',
  'carretera-austral':  '/images/zones/carretera-austral.png',
  'santiago':              '/images/zones/valparaiso.png',
  'santiago-atacama':              '/images/zones/santiago-atacama.png',
  'ile-de-paques':      '/images/zones/paques.png',
  'santiago-puerto-montt':      '/images/zones/santiago-puerto-montt.png',
 
  // Argentine
  'patagonie':       '/images/zones/patagonie.png',
  'terre-de-feu':    '/images/zones/terre-de-feu.png',
  'salta':           '/images/zones/salta.png',
  'mendoza':         '/images/zones/mendoza.png',
  'san-carlos-de-bariloche':         '/images/zones/bariloche.png',
  'bariloche-chalten':         '/images/zones/bariloche-chalten.png',
};

export const ZONES_SI_TEMPS = ['Chachapoyas', 'Ayacucho', 'Cochabamba'];

export const estIncontournable = (a) => (a.importance ?? 0) >= 5;

const lieuParSlug = new Map(lieux.map((l) => [versSlug(l.nom), l]));

export function zonesDuPays(activites, pays) {
  const parZone = new Map();
  for (const a of activites) {
    if (a.pays !== pays) continue;
    const slug = versSlug(a.lieu);
    if (!parZone.has(slug)) {
      const ref = lieuParSlug.get(slug);
      parZone.set(slug, {
        nom: a.lieu,
        slug,
        pays,
        type: ref?.type ?? 'ville',
        lieuId: ref?.id ?? null,
        nbActivites: 0,
        nbIncontournables: 0,
        optionnel: ZONES_SI_TEMPS.includes(a.lieu),
      });
    }
    const z = parZone.get(slug);
    z.nbActivites += 1;
    if (estIncontournable(a)) z.nbIncontournables += 1;
  }
  // tri : zones sûres d'abord, optionnelles (sablier) en bas
  // au sein de chaque groupe, on respecte le champ "ordre" du lieu (ex: nord -> sud)
  // quand il est défini ; sinon on retombe sur l'ancien tri (incontournables puis alpha)
  return [...parZone.values()].sort((x, y) => {
    if (x.optionnel !== y.optionnel) return x.optionnel ? 1 : -1;

    const ordreX = lieuParSlug.get(x.slug)?.ordre;
    const ordreY = lieuParSlug.get(y.slug)?.ordre;
    if (ordreX != null && ordreY != null) return ordreX - ordreY;
    if (ordreX != null) return -1;
    if (ordreY != null) return 1;

    return y.nbIncontournables - x.nbIncontournables || x.nom.localeCompare(y.nom, 'fr');
  });
}