"use client";

import { useEffect, useState } from "react";
import { getErrorMessage } from "@/lib/apiClient";
import { discoverResources, type DiscoveryKind, type ResourceCandidate, type ResourceDiscoveryResult } from "@/lib/resourceDiscoveryApi";

import { discoverySources, type SourceFilter } from "@/lib/resources/discoveryFilters";

export type NodeDiscoveryFilter = "all" | "video" | "course" | "reading" | "practice";
const KINDS: Record<NodeDiscoveryFilter, DiscoveryKind[]> = {
  all: [], video: ["external_video"], course: ["oer"], reading: ["doc", "official_doc", "reading", "blog"], practice: ["quiz", "code"],
};
interface DiscoveryCache {
  scope: string;
  results: Partial<Record<NodeDiscoveryFilter, ResourceDiscoveryResult>>;
}

export function useNodeDiscovery(
  itemId: number, goal: string, token: string, autoDiscover: boolean, filter: NodeDiscoveryFilter = "all",
  source: SourceFilter = "all",
) {
  const [requested, setRequested] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [cache, setCache] = useState<DiscoveryCache | null>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const scope = JSON.stringify([itemId, goal, token, attempt, source]);
  const key = JSON.stringify([scope, filter]);
  const results = cache?.scope === scope ? cache.results : null;
  const cached = results?.[filter];
  useEffect(() => { if (autoDiscover) setRequested(true); }, [autoDiscover]);
  useEffect(() => {
    if (!requested || cached) return;
    const controller = new AbortController();
    let expired = false;
    const timer = setTimeout(() => { expired = true; controller.abort(); }, 25000);
    setFailure(null);
    discoverResources(token, {
      goal: goal.slice(0, 120), item_id: itemId, weak_points: [],
      kinds: KINDS[filter], sources: discoverySources(source), limit: filter === "all" ? 12 : 24,
    }, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setCache((current) => ({
          scope, results: { ...(current?.scope === scope ? current.results : {}), [filter]: value },
        }));
      })
      .catch((cause: unknown) => {
        if (expired) setFailure({ key, message: "查找资料用时较长，请重试；也可以先查看已关联的资料。" });
        else if (!controller.signal.aborted) setFailure({ key, message: getErrorMessage(cause) });
      })
      .finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); controller.abort(); };
  }, [requested, scope, key, cached, filter, source, itemId, goal, token]);
  const byId = new Map<string, ResourceCandidate>();
  for (const value of Object.values(results ?? {})) {
    for (const item of value?.items ?? []) byId.set(item.resource_id, item);
  }
  const items = [...byId.values()].sort((left, right) => right.rank_score - left.rank_score);
  const error = failure?.key === key ? failure.message : "";
  return {
    result: cached ?? results?.all ?? null, items, requested, error,
    loading: requested && !cached && !error,
    refresh: () => { setRequested(true); setAttempt((value) => value + 1); },
  };
}
