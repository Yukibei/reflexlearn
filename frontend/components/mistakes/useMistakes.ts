"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getErrorMessage } from "@/lib/apiClient";
import { getMistakes } from "@/lib/mistakes/api";
import type { EntryContext, MistakeAction, MistakeItem } from "@/lib/mistakes/types";

export function useMistakes(token: string, initial: EntryContext, userId: string) {
  const [items, setItems] = useState<MistakeItem[]>([]);
  const [selectedId, setSelectedId] = useState(initial.id ?? "");
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<MistakeAction | null>(null);
  const [message, setMessage] = useState("");
  const request = useRef(0);
  const mounted = useRef(false);
  const mutation = useRef(false);
  const activeId = useRef(selectedId);
  activeId.current = selectedId;
  const topic = initial.topic ?? "";

  const reload = useCallback(async () => {
    if (mutation.current) return;
    const turn = ++request.current;
    setLoading(true); setError("");
    try {
      const result = await getMistakes(token);
      if (!mounted.current || turn !== request.current) return;
      setItems(result);
      setLoaded(true);
      setSelectedId((id) => id || (topic ? result.find((item) => item.concept === topic)?.mistake_id ?? "" : result.find((item) => item.status !== "reviewed")?.mistake_id ?? result[0]?.mistake_id ?? ""));
    } catch (cause: unknown) { if (mounted.current && turn === request.current) setError(getErrorMessage(cause)); }
    finally { if (mounted.current && turn === request.current) setLoading(false); }
  }, [token, userId, topic]);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; request.current += 1; };
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  const update = (item: MistakeItem) => {
    setItems((current) => current.some((entry) => entry.mistake_id === item.mistake_id)
      ? current.map((entry) => entry.mistake_id === item.mistake_id ? item : entry) : [item, ...current]);
  };
  const run = async (action: MistakeAction, job: () => Promise<MistakeItem>, success = "已保存") => {
    if (mutation.current) return false;
    mutation.current = true; setBusy(action); setLoading(false); setError(""); setMessage(""); request.current += 1;
    const id = activeId.current;
    try {
      const item = await job();
      if (!mounted.current) return false;
      update(item); if (activeId.current === id) setMessage(success);
      return true;
    } catch (cause: unknown) {
      if (mounted.current && activeId.current === id) setError(getErrorMessage(cause));
      return false;
    } finally { mutation.current = false; if (mounted.current) setBusy(null); }
  };
  const select = (id: string) => {
    activeId.current = id; setSelectedId(id); setError(""); setMessage("");
    const url = new URL(window.location.href);
    url.searchParams.delete("create");
    if (id) url.searchParams.set("id", id); else url.searchParams.delete("id");
    window.history.replaceState(null, "", url);
  };
  return { items, loaded, selectedId, selected: items.find((item) => item.mistake_id === selectedId) ?? null,
    loading, error, busy, message, reload, run, select, update, setError };
}
