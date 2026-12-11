import { useEffect, useState } from "react";

import { announcementsApi } from "../../api/announcements";

/**
 * Posters are served by the API behind authentication, so they are fetched with the
 * user's token and shown from a local object URL.
 */
export default function PosterImage({ path, alt, className = "poster" }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    if (!path) return undefined;
    let url = null;
    let active = true;
    announcementsApi
      .posterBlob(path)
      .then((blob) => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setSrc(url);
      })
      .catch(() => {});
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path]);
  if (!path) return null;
  if (!src) return <div className={`${className} poster-placeholder`} aria-hidden="true" />;
  return <img src={src} alt={alt} className={className} loading="lazy" />;
}
