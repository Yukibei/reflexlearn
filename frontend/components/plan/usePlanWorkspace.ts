"use client";

import { useCallback, useEffect, useState } from "react";
import { getErrorMessage } from "@/lib/apiClient";
import { getSpaces, getSpaceDetail } from "@/lib/spacesApi";
import { selectTodayGoal } from "@/lib/todayApi";
import type { LearningSpace, SpaceDetail } from "@/lib/types";
import { nextStep } from "@/components/spaces/spaceView";
import { stepKey } from "./planView";

export function usePlanWorkspace(token: string) {
  const [goals, setGoals] = useState<LearningSpace[]>([]);
  const [goalId, setGoalId] = useState("");
  const [detail, setDetail] = useState<SpaceDetail | null>(null);
  const [selectedKey, setSelectedKey] = useState("");
  const [direction, setDirection] = useState(1);
  const [listLoading, setListLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [listError, setListError] = useState("");
  const [detailError, setDetailError] = useState("");
  const [switchError, setSwitchError] = useState("");
  const [switching, setSwitching] = useState(false);
  const [listVersion, setListVersion] = useState(0);
  const [detailVersion, setDetailVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setListLoading(true);
    setListError("");
    void getSpaces(token, controller.signal).then((items) => {
      if (controller.signal.aborted) return;
      setGoals(items);
      setGoalId(items.find((item) => item.is_current)?.space_id ?? items[0]?.space_id ?? "");
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setListError(getErrorMessage(cause));
    }).finally(() => { if (!controller.signal.aborted) setListLoading(false); });
    return () => controller.abort();
  }, [token, listVersion]);

  useEffect(() => {
    if (!goalId) { setDetail(null); setDetailLoading(false); setDetailError(""); return; }
    const controller = new AbortController();
    setDetailLoading(true);
    setDetailError("");
    void getSpaceDetail(token, goalId, controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      setDetail(data);
      setSelectedKey((key) => {
        if (data.steps.some((step) => stepKey(step) === key)) return key;
        const initial = nextStep(data.steps) ?? data.steps[data.steps.length - 1];
        return initial ? stepKey(initial) : "";
      });
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) { setDetail(null); setDetailError(getErrorMessage(cause)); }
    }).finally(() => { if (!controller.signal.aborted) setDetailLoading(false); });
    return () => controller.abort();
  }, [token, goalId, detailVersion]);

  useEffect(() => {
    const readHash = () => setSelectedKey(window.location.hash.slice(1));
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, []);

  const selectGoal = async (id: string) => {
    if (switching || id === goalId) return;
    setSwitching(true);
    setSwitchError("");
    try {
      await selectTodayGoal(token, id);
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      setSelectedKey("");
      setDetail(null);
      setGoalId(id);
    } catch (cause: unknown) { setSwitchError(getErrorMessage(cause)); }
    finally { setSwitching(false); }
  };

  const visibleDetail = detail?.space_id === goalId ? detail : null;
  const steps = visibleDetail?.steps ?? [];
  const current = nextStep(steps);
  const currentIndex = current ? steps.indexOf(current) : -1;
  const requestedIndex = steps.findIndex((step) => stepKey(step) === selectedKey);
  const selectedIndex = requestedIndex >= 0 ? requestedIndex : currentIndex >= 0 ? currentIndex : Math.max(0, steps.length - 1);

  const selectStep = (index: number) => {
    if (!steps[index]) return;
    setDirection(index >= selectedIndex ? 1 : -1);
    const key = stepKey(steps[index]);
    setSelectedKey(key);
    window.history.replaceState(null, "", `#${key}`);
    document.getElementById("plan-reading")?.scrollIntoView({ block: "start" });
  };

  const refreshDetail = useCallback(() => setDetailVersion((version) => version + 1), []);
  const reload = () => {
    setSwitchError("");
    setListVersion((version) => version + 1);
    setDetailVersion((version) => version + 1);
  };

  return {
    goals, goalId, detail: visibleDetail, selectedIndex, currentIndex, direction,
    loading: listLoading || (detailLoading && !visibleDetail) || Boolean(goalId && !visibleDetail && !detailError && !listError),
    error: listError || detailError, switchError, switching,
    selectGoal, selectStep, reload, refreshDetail,
  };
}
