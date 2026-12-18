"use client";

import { useEffect, useMemo, useState } from "react";
import { getErrorMessage } from "@/lib/apiClient";
import { discoverResources, type ResourceDiscoveryResult } from "@/lib/resourceDiscoveryApi";
import { DISCOVERY_KINDS, discoverySources, type SourceFilter } from "@/lib/resources/discoveryFilters";
import type { ResourceKindFilter } from "../resourceView";

interface DiscoveryState {
  key: string;
  result: ResourceDiscoveryResult | null;
  error: string;
}

export function useResourceDiscovery(
  keyword: string, token: string, personalized = false, enabled = true,
  kind: ResourceKindFilter = "all", source: SourceFilter = "all",
) {
  const [state, setState] = useState<DiscoveryState | null>(null);
  const [attempt, setAttempt] = useState(0);
  const sources = useMemo(() => discoverySources(source), [source]);
  const kinds = DISCOVERY_KINDS[kind];
  const active = enabled && Boolean(keyword || personalized);
  const key = JSON.stringify([keyword, token, personalized, kind, source, attempt]);

  useEffect(() => {
    if (!active) { setState(null); return; }
    const controller = new AbortController();
    setState({ key, result: null, error: "" });
    discoverResources(token, {
      goal: keyword.slice(0, 120), use_current_goal: personalized && !keyword,
      weak_points: [], kinds, sources, limit: 24,
    }, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setState({ key, result, error: "" });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState({ key, result: null, error: getErrorMessage(error) });
      });
    return () => controller.abort();
  }, [active, key, keyword, token, personalized, kinds, sources]);

  const current = active && state?.key === key ? state : null;
  return {
    result: current?.result ?? null,
    items: current?.result?.items ?? [],
    loading: active && !current?.result && !current?.error,
    error: current?.error ?? "",
    refresh: () => setAttempt((value) => value + 1),
  };
}
