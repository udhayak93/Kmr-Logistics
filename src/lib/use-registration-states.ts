"use client";

import { useCallback, useEffect, useState } from "react";

export interface RegistrationStateItem {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  sortOrder: number;
}

export function useRegistrationStates(includeInactive = false) {
  const [states, setStates] = useState<RegistrationStateItem[]>([]);
  const [defaultStatePrefix, setDefaultStatePrefix] = useState("TN");
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const url = includeInactive ? "/api/states?includeInactive=true" : "/api/states";
      const res = await fetch(url, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setStates(data.states || []);
        if (data.defaultStatePrefix) {
          setDefaultStatePrefix(data.defaultStatePrefix);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [includeInactive]);

  useEffect(() => {
    const t = setTimeout(() => {
      void refresh();
    }, 0);
    return () => clearTimeout(t);
  }, [refresh]);

  return { states, defaultStatePrefix, loading, refresh };
}
