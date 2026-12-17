import { useEffect, useState } from 'react';
import { versBlob } from '../utils/photos';

// ═══════════════════════════════════════════════════════════════════════════
// useUrlBlob — transforme un Blob (IndexedDB) en URL affichable, et la révoque
// proprement au démontage / changement de blob (évite les fuites mémoire).
// ═══════════════════════════════════════════════════════════════════════════

/** Un seul blob → une seule URL. */
export function useUrlBlob(blob) {
  const [url, setUrl] = useState(null);

  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return undefined;
    }
    // `blob` peut être un ArrayBuffer (format de stockage des photos) :
    // on recrée un Blob neuf en mémoire à chaque affichage.
    const b = versBlob(blob);
    if (!b) {
      setUrl(null);
      return undefined;
    }
    const u = URL.createObjectURL(b);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);

  return url;
}
