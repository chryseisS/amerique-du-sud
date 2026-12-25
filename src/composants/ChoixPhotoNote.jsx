import { useEffect, useRef, useState } from 'react';
import { Camera, X } from 'lucide-react';

/* ════════════════════════════════════════════════════════════════════
   ChoixPhotoNote — choix facultatif d'une photo dans le formulaire
   « Je l'ai vu ! » / « Je l'ai goûté ! ». La photo n'est compressée et
   enregistrée qu'à la confirmation du formulaire.
   Props : fichier (File | null), onChange(File | null)
   ════════════════════════════════════════════════════════════════════ */

export default function ChoixPhotoNote({ fichier, onChange }) {
  const input = useRef(null);
  const [apercu, setApercu] = useState(null);

  useEffect(() => {
    if (!fichier) {
      setApercu(null);
      return undefined;
    }
    const url = URL.createObjectURL(fichier);
    setApercu(url);
    return () => URL.revokeObjectURL(url);
  }, [fichier]);

  return (
    <div>
      <label className="text-[11px] text-terra-muted block mb-1">
        Photo <span className="text-terra-muted/60">(facultatif)</span>
      </label>
      {apercu ? (
        <div className="relative w-28 h-28 rounded-lg overflow-hidden bg-terra-200">
          <img src={apercu} alt="" className="w-full h-full object-cover" />
          <button
            type="button"
            onClick={() => onChange(null)}
            className="absolute top-1 right-1 bg-black/55 text-white rounded-full p-1"
            aria-label="Retirer la photo"
          >
            <X className="w-3.5 h-3.5" strokeWidth={2.5} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="flex items-center justify-center gap-2 w-full border border-dashed border-terra-border rounded-lg py-2.5 text-sm text-terra-500 bg-white/60"
        >
          <Camera className="w-4 h-4" strokeWidth={2} />
          Ajouter une photo
        </button>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onChange(f);
        }}
        className="hidden"
      />
    </div>
  );
}
