import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

/* ════════════════════════════════════════════════════════════════════
   POSITION DE DÉFILEMENT
   ──────────────────────────────────────────────────────────────────
   • Ouvrir une page  → elle s'affiche en haut.
   • Revenir en arrière (flèche de l'app, geste iOS, retour navigateur)
     → la page retrouve la position qu'elle avait au moment où on a
     touché l'élément, quel que soit le défilement de la fiche quittée.
   • Toucher un onglet du bas → on repart de zéro, en haut.

   Principe : `pile` retient le chemin parcouru. Aller vers une page
   déjà dans la pile = y revenir ; sinon = ouvrir une nouvelle page.
   Tout est en mémoire : oublié à la fermeture de l'app.
   ════════════════════════════════════════════════════════════════════ */

let pile = [];           // [{ chemin, y, etats }]
let conteneur = null;    // le <main> de App.jsx, seul élément qui défile
let arreterRetour = null; // interrompt un repositionnement en cours

const DUREE_RETOUR = 1000; // ms laissées au contenu différé pour s'afficher

export function memoriserDefilement(e) {
  if (e.target !== e.currentTarget) return; // défilement d'un bloc interne
  if (arreterRetour) return;                // c'est nous qui repositionnons
  const page = pile[pile.length - 1];
  if (page) page.y = e.currentTarget.scrollTop;
}

export function oublierDefilement() {
  pile = [];
}

// Certaines pages (journal, thèmes…) se remplissent juste après leur
// ouverture : on maintient la position voulue un court instant, sauf si
// l'utilisateur touche l'écran entre-temps.
function allerA(y) {
  arreterRetour?.();
  if (!conteneur) return;
  conteneur.scrollTop = y;
  if (y <= 0) return;

  const fin = performance.now() + DUREE_RETOUR;
  const evenements = ['touchstart', 'pointerdown', 'wheel', 'keydown'];
  let image = 0;
  const arreter = () => {
    cancelAnimationFrame(image);
    evenements.forEach((n) => window.removeEventListener(n, arreter));
    arreterRetour = null;
  };
  const suivre = () => {
    if (Math.abs(conteneur.scrollTop - y) > 1) conteneur.scrollTop = y;
    if (performance.now() < fin) image = requestAnimationFrame(suivre);
    else arreter();
  };
  arreterRetour = arreter;
  evenements.forEach((n) => window.addEventListener(n, arreter, { passive: true }));
  image = requestAnimationFrame(suivre);
}

// À appeler une seule fois, dans App.jsx.
export function useDefilementPages(refConteneur) {
  const { pathname } = useLocation();
  // Layout effect : position fixée avant l'affichage, sans saut visible.
  useLayoutEffect(() => {
    conteneur = refConteneur.current;
    const index = pile.findIndex((p) => p.chemin === pathname);
    if (index >= 0) {
      pile = pile.slice(0, index + 1);
      allerA(pile[index].y);
    } else {
      pile.push({ chemin: pathname, y: 0, etats: {} });
      allerA(0);
    }
  }, [pathname, refConteneur]);
}

// Comme useState, mais la valeur est retrouvée quand on REVIENT sur la
// page (filtre ou recherche d'une liste). Ouverte normalement, la page
// repart de la valeur initiale.
export function useEtatRetour(nom, valeurInitiale) {
  const { pathname } = useLocation();
  const [valeur, setValeur] = useState(() => {
    const etats = pile.find((p) => p.chemin === pathname)?.etats;
    return etats && nom in etats ? etats[nom] : valeurInitiale;
  });
  useEffect(() => {
    const page = pile.find((p) => p.chemin === pathname);
    if (page) page.etats[nom] = valeur;
  }, [pathname, nom, valeur]);
  return [valeur, setValeur];
}

// Pour une liste et sa fiche affichées dans la MÊME page (Quiz, Taquin) :
// `detail` vaut null quand la liste est affichée.
export function useDefilementDetail(detail) {
  const ouvert = detail != null;
  const etaitOuvert = useRef(ouvert);
  const yListe = useRef(0);
  useLayoutEffect(() => {
    if (ouvert === etaitOuvert.current) return;
    etaitOuvert.current = ouvert;
    if (ouvert) {
      yListe.current = pile[pile.length - 1]?.y ?? 0;
      allerA(0);
    } else {
      allerA(yListe.current);
    }
  }, [ouvert]);
}
