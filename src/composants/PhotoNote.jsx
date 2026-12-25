import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import Lightbox from 'yet-another-react-lightbox';
import Zoom from 'yet-another-react-lightbox/plugins/zoom';
import 'yet-another-react-lightbox/styles.css';
import { Camera, Loader2, X } from 'lucide-react';
import { db } from '../db';
import { useUrlBlob } from '../hooks/useUrlBlob';
import { enregistrerPhotoNote, supprimerPhotoNote } from '../utils/photosNotes';
import ImageBlob from './ImageBlob';

/* ════════════════════════════════════════════════════════════════════
   PhotoNote — photo jointe à une observation ou à un avis, affichée
   dans le bloc « Mon observation » / « Mon avis ».
     • photo présente → vignette ; un toucher l'ouvre en plein écran,
       zoomable (pincer, ou double-toucher)
     • pas de photo   → bouton « Ajouter une photo » (pour en ajouter
       une après coup)
   Props : cle (voir utils/photosNotes.js), modifiable (défaut true)
   ════════════════════════════════════════════════════════════════════ */

export default function PhotoNote({ cle, modifiable = true }) {
  // null = pas de photo ; undefined = chargement
  const photo = useLiveQuery(() => db.photosNotes.get(cle).then((p) => p ?? null), [cle]);
  const [ouvert, setOuvert] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState('');
  const input = useRef(null);
  const urlPlein = useUrlBlob(ouvert ? photo?.plein || photo?.miniature : null);

  if (photo === undefined) return null;

  const ajouter = async (e) => {
    const fichier = e.target.files?.[0];
    e.target.value = '';
    if (!fichier) return;
    setErreur('');
    setEnCours(true);
    try {
      await enregistrerPhotoNote(cle, fichier);
    } catch (err) {
      console.error(err);
      setErreur("La photo n'a pas pu être lue. Réessaie, ou choisis-en une autre.");
    } finally {
      setEnCours(false);
    }
  };

  const retirer = async () => {
    if (window.confirm('Retirer cette photo ?')) await supprimerPhotoNote(cle);
  };

  if (!photo) {
    if (!modifiable) return null;
    return (
      <div className="mt-2.5">
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={enCours}
          className="flex items-center gap-1.5 text-[12px] text-terra-500 border border-terra-500/40 bg-white/70 rounded-lg px-2.5 py-1.5 disabled:opacity-60"
        >
          {enCours
            ? <><Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={2} />Ajout…</>
            : <><Camera className="w-3.5 h-3.5" strokeWidth={2} />Ajouter une photo</>}
        </button>
        <input ref={input} type="file" accept="image/*" onChange={ajouter} className="hidden" />
        {erreur && <p className="text-[11px] text-red-500 mt-1.5">{erreur}</p>}
      </div>
    );
  }

  return (
    <div className="mt-2.5 relative">
      <button
        type="button"
        onClick={() => setOuvert(true)}
        className="block w-full h-44 rounded-lg overflow-hidden bg-terra-200"
        aria-label="Voir la photo en grand"
      >
        <ImageBlob blob={photo.miniature} className="w-full h-full object-cover" />
      </button>
      {modifiable && (
        <button
          type="button"
          onClick={retirer}
          className="absolute top-1.5 right-1.5 bg-black/55 text-white rounded-full p-1"
          aria-label="Retirer la photo"
        >
          <X className="w-3.5 h-3.5" strokeWidth={2.5} />
        </button>
      )}

      {ouvert && urlPlein && (
        <Lightbox
          open
          close={() => setOuvert(false)}
          slides={[{ src: urlPlein, width: photo.largeur, height: photo.hauteur }]}
          plugins={[Zoom]}
          zoom={{ maxZoomPixelRatio: 3, doubleTapDelay: 300, scrollToZoom: false }}
          carousel={{ finite: true }}
          render={{ buttonPrev: () => null, buttonNext: () => null }}
          controller={{ closeOnBackdropClick: true }}
        />
      )}
    </div>
  );
}
