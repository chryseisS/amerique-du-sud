/* ════════════════════════════════════════════════════════════════════
   SAUVEGARDE — format de fichier `.vanicuna`
   ──────────────────────────────────────────────────────────────────
   Pourquoi pas du JSON comme avant ? En JSON, chaque photo doit être
   convertie en texte (base64, +33 % de poids) et tout le fichier
   assemblé en mémoire : sur iPhone, au-delà de quelques centaines de
   Mo, iOS coupe l'app avant la fin.

   Ici le fichier est fait de trois morceaux mis bout à bout :

     VANICUNA-SAUVEGARDE-1\n        ← signature
     123456\n                       ← taille de l'en-tête, en octets
     { ...en-tête JSON... }         ← tout le texte (étapes, jeux…)
     [photo][photo][photo]…         ← les photos, telles quelles

   Dans l'en-tête, une photo est remplacée par { "__blob": n } et la
   liste `blobs` indique où trouver la n-ième dans le fichier. Les dates
   deviennent { "__date": "…" } pour revenir en vraies Date à l'import.

   À l'écriture, le navigateur colle les morceaux sans recopier les
   photos ; à la lecture, on ne lit qu'une photo à la fois.
   ════════════════════════════════════════════════════════════════════ */

const SIGNATURE = 'VANICUNA-SAUVEGARDE-1';

function estObjetSimple(v) {
  return Object.prototype.toString.call(v) === '[object Object]';
}

function serialiser(valeur, blobs) {
  if (valeur instanceof Blob || valeur instanceof ArrayBuffer || ArrayBuffer.isView(valeur)) {
    blobs.push(valeur instanceof Blob ? valeur : new Blob([valeur]));
    return { __blob: blobs.length - 1 };
  }
  if (valeur instanceof Date) return { __date: valeur.toISOString() };
  if (Array.isArray(valeur)) return valeur.map((v) => serialiser(v, blobs));
  if (estObjetSimple(valeur)) {
    const res = {};
    for (const [k, v] of Object.entries(valeur)) res[k] = serialiser(v, blobs);
    return res;
  }
  return valeur;
}

/**
 * Fabrique le contenu d'un fichier de sauvegarde.
 * @param {object} meta    infos libres (type, mois, partie…)
 * @param {object} tables  { nomTable: [enregistrements] }
 * @returns {Blob}
 */
export function ecrireConteneur(meta, tables) {
  const blobs = [];
  const tablesSer = {};
  for (const [nom, enregs] of Object.entries(tables)) {
    tablesSer[nom] = enregs.map((e) => serialiser(e, blobs));
  }
  let offset = 0;
  const descr = blobs.map((b) => {
    const d = { offset, size: b.size, type: b.type || '' };
    offset += b.size;
    return d;
  });
  const entete = new TextEncoder().encode(
    JSON.stringify({ ...meta, format: SIGNATURE, tables: tablesSer, blobs: descr })
  );
  const debut = `${SIGNATURE}\n${entete.length}\n`;
  return new Blob([debut, entete, ...blobs], { type: 'application/octet-stream' });
}

/**
 * Lit l'en-tête d'un fichier. Renvoie null si ce n'est pas un fichier
 * `.vanicuna` (ex. un ancien export JSON).
 */
export async function lireConteneur(fichier) {
  const tete = await fichier.slice(0, 64).text();
  if (!tete.startsWith(`${SIGNATURE}\n`)) return null;
  const ligneTaille = tete.slice(SIGNATURE.length + 1).split('\n')[0];
  const taille = parseInt(ligneTaille, 10);
  if (!Number.isFinite(taille)) return null;

  const debutEntete = SIGNATURE.length + 1 + ligneTaille.length + 1; // ASCII
  const texte = await fichier.slice(debutEntete, debutEntete + taille).text();
  const entete = JSON.parse(texte, (_, v) =>
    v && typeof v === 'object' && typeof v.__date === 'string' && Object.keys(v).length === 1
      ? new Date(v.__date)
      : v
  );
  const base = debutEntete + taille;

  async function lireBlob(n) {
    const d = entete.blobs[n];
    const morceau = fichier.slice(base + d.offset, base + d.offset + d.size);
    // Copie en mémoire d'UNE photo : un Blob détaché du fichier se range
    // de façon fiable dans IndexedDB sur Safari.
    return new Blob([await morceau.arrayBuffer()], { type: d.type });
  }

  async function resoudre(valeur) {
    if (Array.isArray(valeur)) {
      const res = [];
      for (const v of valeur) res.push(await resoudre(v));
      return res;
    }
    if (estObjetSimple(valeur)) {
      if (typeof valeur.__blob === 'number' && Object.keys(valeur).length === 1) {
        return lireBlob(valeur.__blob);
      }
      const res = {};
      for (const [k, v] of Object.entries(valeur)) res[k] = await resoudre(v);
      return res;
    }
    return valeur;
  }

  return { entete, resoudre };
}
