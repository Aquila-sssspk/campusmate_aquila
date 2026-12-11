import { useEffect, useState } from "react";

import { loadMeta } from "../api/notifications";

export function useMeta() {
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    let active = true;
    loadMeta()
      .then((m) => active && setMeta(m))
      .catch((e) => active && setError(e));
    return () => {
      active = false;
    };
  }, []);
  return { meta, error };
}
