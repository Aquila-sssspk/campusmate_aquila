import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Run an async function on mount and whenever `deps` change.
 * Returns { data, loading, error, reload, setData }.
 */
export function useAsync(asyncFn, deps = []) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const mounted = useRef(true);
  const requestId = useRef(0);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const execute = useCallback(asyncFn, deps);

  const reload = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const result = await execute();
      // Ignore responses from stale requests (e.g. fast typing in a search box).
      if (mounted.current && id === requestId.current) setData(result);
      return result;
    } catch (err) {
      if (mounted.current && id === requestId.current) setError(err);
      return undefined;
    } finally {
      if (mounted.current && id === requestId.current) setLoading(false);
    }
  }, [execute]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, loading, error, reload, setData };
}
