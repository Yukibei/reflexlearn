"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Workspace } from "@/app/_components/Workspace";
import { TutorActionBar, type TutorAction } from "@/components/chat/TutorActionBar";
import { TutorEmptyState } from "@/components/chat/TutorEmptyState";
import { TutorSearchPanel, type TutorSearchState } from "@/components/agent-ui/TutorSearchPanel";
import { discoverResources } from "@/lib/resourceDiscoveryApi";
import { mapTodaySummary } from "@/lib/todayApi";
import type { CurrentUser } from "@/lib/types";
import type { TutorActionSkill } from "@/lib/chat/tutorApi";
import { TutorMentorPanel } from "./TutorMentorPanel";
import { useTutorContext } from "./memory/useTutorContext";
import { EMPTY_TUTOR_RUNTIME, type WorkspaceRuntimeState } from "./tutorRuntime";

export interface InitialTutorRequest {
  message: string;
  displayMessage: string;
  skill?: TutorActionSkill;
  goalId?: string;
}

interface TutorStudioProps {
  token: string;
  user: CurrentUser;
  onLogout: () => void;
  initialRequest: InitialTutorRequest | null;
}

export function TutorStudio({ token, user, onLogout, initialRequest }: TutorStudioProps) {
  const { context, error, refresh } = useTutorContext(token);
  const [runtime, setRuntime] = useState<WorkspaceRuntimeState>(EMPTY_TUTOR_RUNTIME);
  const [searchState, setSearchState] = useState<TutorSearchState>({ status: "idle" });
  const searchRequestRef = useRef(0);
  const updateRuntime = useCallback((state: WorkspaceRuntimeState) => setRuntime(state), []);
  const goalId = context?.today.overview.selected_space_id ?? "";
  const goal = context?.today.current_goal ?? "";
  const difficulty = context?.memories.find((item) =>
    item.status === "confirmed" && item.kind === "difficulty" && item.scope === "goal",
  )?.content ?? "";

  useEffect(() => {
    if (runtime.status === "success" || runtime.status === "failed") void refresh();
  }, [runtime.status, runtime.turnCount, refresh]);

  useEffect(() => {
    const onFocus = () => { if (!runtime.streaming) void refresh(); };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [runtime.streaming, refresh]);

  useEffect(() => {
    searchRequestRef.current += 1;
    setSearchState({ status: "idle" });
  }, [goalId]);

  const handleTutorAction = useCallback((action: TutorAction) => {
    const requestId = ++searchRequestRef.current;
    setSearchState({ status: "idle" });
    if (action.id !== "resources") return;
    const query = `${goal} ${difficulty}`.trim();
    if (!goal) {
      setSearchState({ status: "error", query, message: "先明确学习目标，再为你检索资料。" });
      return;
    }
    setSearchState({ status: "loading", query });
    void discoverResources(token, {
      goal: goal.slice(0, 120), goal_id: Number(goalId), weak_points: [],
      limit: 6,
    }).then((result) => {
      if (searchRequestRef.current === requestId) setSearchState({ status: "success", query, result });
    }).catch((cause: unknown) => {
      if (searchRequestRef.current === requestId) setSearchState({
        status: "error", query, message: cause instanceof Error ? cause.message : "资源检索失败",
      });
    });
  }, [goal, goalId, difficulty, token]);

  const resetTutorTools = useCallback(() => {
    searchRequestRef.current += 1;
    setSearchState({ status: "idle" });
  }, []);

  if (!context) return (
    <div className="ws-dashboard-card flex min-h-64 flex-1 flex-col items-center justify-center gap-3 p-6 lg:min-h-0">
      <p role={error ? "alert" : "status"} className="text-sm text-[#747474]">
        {error || "正在读取当前主线与可核对的学习记忆…"}
      </p>
      {error && <button type="button" onClick={() => void refresh()}
        className="rounded-full border border-[#898989]/18 px-4 py-2 text-xs text-[#303030]">重新读取</button>}
    </div>
  );

  if (initialRequest?.goalId && initialRequest.goalId !== goalId) return (
    <div className="ws-dashboard-card flex min-h-64 flex-1 flex-col items-center justify-center gap-4 p-6 lg:min-h-0">
      <p role="alert" className="text-sm text-[#303030]">当前主线已经变化。请返回学习画像核对目标，再安排培养计划。</p>
      <a href="/profile" className="rounded-full bg-[#303030] px-4 py-2 text-sm text-white">返回学习画像</a>
    </div>
  );
  const today = mapTodaySummary(context.today);
  return (
    <>
      {error && <p role="alert" className="mb-3 text-xs text-rose-700">{error}
        <button type="button" onClick={() => void refresh()} className="ml-2 underline">重试</button>
      </p>}
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1fr)_310px] lg:grid-rows-1">
        <Workspace embedded token={token} user={user} onLogout={onLogout} showTools={false}
          tutorGoalId={goalId} tutorGoalTitle={goal} disabled={Boolean(error)}
          initialMessage={initialRequest?.message}
          initialDisplayMessage={initialRequest?.displayMessage}
          initialSkill={initialRequest?.skill}
          onStateChange={updateRuntime} onReset={resetTutorTools}
          conversationAddon={<TutorSearchPanel state={searchState} />}
          className="h-[max(420px,78dvh)] lg:h-auto"
          emptyState={({ disabled, onSelect }) => (
            <TutorEmptyState disabled={disabled || Boolean(error)} goal={goal}
              topic={today.mainTask.pathNode || goal} opening={context.opening} onSelect={onSelect} />
          )}
          actionBar={({ disabled, onSelect }) => (
            <TutorActionBar disabled={disabled || Boolean(error)} hasGoal={Boolean(goalId)}
              onSelect={onSelect} onAction={handleTutorAction} />
          )}
        />
        <TutorMentorPanel today={today} runtime={runtime} memories={context.memories}
          token={token} onMemoryChange={() => void refresh()} />
      </div>
    </>
  );
}
