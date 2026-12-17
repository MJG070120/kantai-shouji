import { useEffect, useState } from 'react';
import { getCrestBlob } from '../lib/db';

export function useCrestUrl(crestId: string | undefined): {
  url: string | null;
  loading: boolean;
  missing: boolean;
} {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(crestId));
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setMissing(false);
    setUrl(null);
    if (!crestId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    getCrestBlob(crestId)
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
  }, [crestId]);

  return { url, loading, missing };
}
