// ═══════════════════════════════════════════════════════════════════════════
// compresserImage.js
//
// Compression d'images CÔTÉ NAVIGATEUR (à l'usage), pour les photos uploadées
// depuis le téléphone dans le journal de bord.
//
// ⚠️  À ne pas confondre avec /compresser-images.js (racine du projet) qui est
//     un script Node build-time (sharp) pour les images livrées avec l'app.
//
// Pour chaque fichier choisi, on produit :
//   - une miniature (~600px)  → affichée dans la timeline et les galeries
//   - une version pleine (~1600px) → affichée en plein écran
//
// Précautions iPhone (Safari a des limites que les autres navigateurs n'ont pas) :
//   • La mémoire réservée aux <canvas> est plafonnée et n'est rendue que si on
//     remet leur taille à 0. Sans ça, après quelques photos, les dessins
//     suivants sortent vides ou corrompus → photo « ? ». On libère donc chaque
//     canvas après usage.
//   • Une très grande photo décodée d'un bloc (createImageBitmap) peut échouer
//     en silence. On essaie deux méthodes de décodage, et on VÉRIFIE que le
//     JPEG produit se relit bien avant de l'accepter.
//   • Le résultat est recopié dans un Blob « en mémoire » (depuis un
//     ArrayBuffer), la forme que Safari range le plus sûrement dans IndexedDB.
// ═══════════════════════════════════════════════════════════════════════════

const TAILLE_MIN_JPEG = 500; // octets : en dessous, le JPEG est forcément raté

function libererCanvas(canvas) {
  canvas.width = 0;
  canvas.height = 0;
}

// Charge un fichier dans un <img> (décodage par le moteur d'affichage de
// Safari, qui applique l'orientation EXIF et gère bien les grandes photos).
function chargerImg(file) {
  const url = URL.createObjectURL(file);
  return new Promise((resoudre, rejeter) => {
    const i = new Image();
    i.onload = async () => {
      try {
        if (i.decode) await i.decode();
      } catch { /* déjà chargée, on continue */ }
      resoudre({ source: i, largeur: i.naturalWidth, hauteur: i.naturalHeight, fin: () => URL.revokeObjectURL(url) });
    };
    i.onerror = () => {
      URL.revokeObjectURL(url);
      rejeter(new Error('Image illisible'));
    };
    i.src = url;
  });
}

async function chargerBitmap(file) {
  const b = await createImageBitmap(file, { imageOrientation: 'from-image' });
  return { source: b, largeur: b.width, hauteur: b.height, fin: () => b.close?.() };
}

// Dessine la source dans un canvas redimensionné (sans jamais agrandir),
// produit un JPEG, libère le canvas.
async function versJpeg(image, largeurMax, qualite) {
  // Largeur bornée comme avant ; hauteur bornée aussi (2 × largeurMax) pour
  // qu'une photo très haute (capture d'écran longue) reste raisonnable.
  const ratio = Math.min(1, largeurMax / image.largeur, (2 * largeurMax) / image.hauteur);
  const largeur = Math.max(1, Math.round(image.largeur * ratio));
  const hauteur = Math.max(1, Math.round(image.hauteur * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = largeur;
  canvas.height = hauteur;
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas indisponible');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image.source, 0, 0, largeur, hauteur);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', qualite));
    if (!blob || blob.size < TAILLE_MIN_JPEG) throw new Error('Compression ratée');
    return { blob, largeur, hauteur };
  } finally {
    libererCanvas(canvas);
  }
}

// Vérifie qu'un JPEG se relit, et le recopie en Blob « en mémoire ».
async function verifierEtFiger(blob) {
  const bitmap = await createImageBitmap(blob); // lève une erreur si illisible
  const ok = bitmap.width > 0 && bitmap.height > 0;
  bitmap.close?.();
  if (!ok) throw new Error('JPEG vide');
  return new Blob([await blob.arrayBuffer()], { type: 'image/jpeg' });
}

async function essayer(chargeur, file, opts) {
  const image = await chargeur(file);
  try {
    const plein = await versJpeg(image, opts.largeurPlein, opts.qualitePlein);
    const mini = await versJpeg(image, opts.largeurMini, opts.qualiteMini);
    return {
      plein: await verifierEtFiger(plein.blob),
      miniature: await verifierEtFiger(mini.blob),
      largeur: plein.largeur,
      hauteur: plein.hauteur,
    };
  } finally {
    image.fin();
  }
}

/**
 * Prépare une photo à partir d'un File : miniature + version pleine.
 * Lève une erreur si la photo ne peut pas être lue correctement (plutôt que
 * d'enregistrer une image cassée).
 *
 * @param {File} file
 * @returns {Promise<{plein: Blob, miniature: Blob, largeur: number, hauteur: number}>}
 */
export async function preparerPhoto(
  file,
  {
    largeurPlein = 1600,
    qualitePlein = 0.8,
    largeurMini = 600,
    qualiteMini = 0.72,
  } = {}
) {
  const opts = { largeurPlein, qualitePlein, largeurMini, qualiteMini };
  let derniereErreur;
  // 1. <img> d'abord : le plus fiable sur iPhone, y compris pour les très
  //    grandes photos. 2. createImageBitmap en secours.
  for (const chargeur of [chargerImg, chargerBitmap]) {
    try {
      return await essayer(chargeur, file, opts);
    } catch (err) {
      derniereErreur = err;
      console.warn(`Photo ${file.name} : échec avec ${chargeur.name}`, err);
    }
  }
  throw derniereErreur || new Error('Image illisible');
}
