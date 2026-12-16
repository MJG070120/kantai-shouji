import { useEffect, useState } from 'react';
import { getPhotoBlob } from '../lib/db';

export function usePhotoUrl(photoId: string | undefined): {
  url: string | null;
  loading: boolean;
  missing: boolean;
} {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(photoId));
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setMissing(false);
    setUrl(null);
    if (!photoId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    getPhotoBlob(photoId)
      .then((blob) => {
        if (!active) return;
        if (!blob) {
          setMissing(true);
          setLoading(false);
          return;
        }
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setMissing(true);
        setLoading(false);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [photoId]);

  return { url, loading, missing };
}
