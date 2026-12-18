"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getTodaySummary, selectTodayGoal } from "@/lib/todayApi";
import type { TodaySummaryView } from "@/lib/types";

export function useTodayOverview(token: string) {
  const [today, setToday] = useState<TodaySummaryView | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const savingRef = useRef(false);

  const reload = useCallback(async () => {
    if (savingRef.current) return;
    const id = ++requestId.current;
    controller.current?.abort();
    controller.current = new AbortController();
    setLoading(true);
    setError("");
    setToday(null);
    try {
      const result = await getTodaySummary(token, controller.current.signal);
      if (id === requestId.current) setToday(result);
    } catch {
      if (id === requestId.current) setError("学习概览暂时无法读取，请重试。");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void reload();
    const onFocus = () => { if (document.visibilityState === "visible") void reload(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      requestId.current++;
      controller.current?.abort();
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [reload]);

  const selectGoal = async (spaceId: string) => {
    if (savingRef.current || loading || spaceId === today?.overview.selected_space_id) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    const id = ++requestId.current;
    controller.current?.abort();
    let persisted = false;
    try {
      await selectTodayGoal(token, spaceId);
      if (id !== requestId.current) return;
      persisted = true;
      const result = await getTodaySummary(token);
      if (id === requestId.current) setToday(result);
    } catch (failure: unknown) {
      if (id === requestId.current) {
        if (persisted) setToday(null);
        setError(persisted
          ? "选择已保存，但概览未能刷新，请重试。"
          : failure instanceof Error ? failure.message : "学习主线未能保存，请重试。");
      }
    } finally {
      savingRef.current = false;
      if (id === requestId.current) setSaving(false);
    }
  };

  return { today, loading, saving, error, reload, selectGoal };
}
