import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { useUrlBlob } from '../hooks/useUrlBlob';

// ═══════════════════════════════════════════════════════════════════════════
// ImageBlob — affiche une photo stockée dans IndexedDB (Blob).
// Si le fichier est abîmé, affiche « Photo illisible » au lieu du « ? » de
// Safari, pour qu'on la repère et qu'on puisse la supprimer.
// ═══════════════════════════════════════════════════════════════════════════
export default function ImageBlob({ blob, className = '', alt = '', loading, compact = false }) {
  const url = useUrlBlob(blob);
  const [casse, setCasse] = useState(false);

  useEffect(() => { setCasse(false); }, [url]);

  if (!url) return null;
  if (casse) {
    return (
      <div className={`flex flex-col items-center justify-center gap-1 bg-terra-200 text-terra-muted ${className}`}>
        <ImageOff className={compact ? 'w-4 h-4' : 'w-6 h-6'} strokeWidth={1.7} />
        {!compact && <span className="text-[10px] leading-none">Photo illisible</span>}
      </div>
    );
  }
  return <img src={url} alt={alt} className={className} loading={loading} onError={() => setCasse(true)} />;
}
