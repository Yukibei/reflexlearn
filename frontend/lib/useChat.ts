"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { parseSSEStream } from "./sse";
import type { AgentStep, DebateRound, JudgeVerdict, LearningPath, ResourceCard, ResourceDelta } from "./types";
import { chatReducer } from "./chat/turns";
import { clearAllChatSessions, clearSession, getStoredSession, storeSession } from "./chat/session";
import { getTutorHistory, type TutorActionSkill } from "./chat/tutorApi";

export type { Turn, ChatStatus } from "./chat/turns";
export const clearStoredChatSession = clearAllChatSessions;

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}
function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}
function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export function useChat(token: string, tutorGoalId?: string, tutorGoalTitle?: string) {
  const [turns, dispatch] = useReducer(chatReducer, []);
  const [restoring, setRestoring] = useState(tutorGoalId !== undefined);
  const [restoreError, setRestoreError] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const sessionRef = useRef("");
  const tutor = tutorGoalId !== undefined;

  useEffect(() => {
    const ctrl = new AbortController();
    abortRef.current?.abort();
    abortRef.current = ctrl;
    sessionRef.current = getStoredSession(tutor);
    dispatch({ type: "reset" });
    setRestoreError("");
    if (!tutor || !sessionRef.current) {
      setRestoring(false);
      return () => ctrl.abort();
    }
    setRestoring(true);
    void getTutorHistory(token, sessionRef.current, tutorGoalId, ctrl.signal)
      .then((history) => {
        if (!ctrl.signal.aborted) dispatch({ type: "restore", payload: history });
      })
      .catch((error: unknown) => {
        if (!ctrl.signal.aborted && !isAbortError(error)) setRestoreError("会话未能恢复。可以刷新重试，或开启新会话。");
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setRestoring(false);
      });
    return () => ctrl.abort();
  }, [token, tutor, tutorGoalId]);

  const send = useCallback(async (
    message: string, displayMessage?: string, skill: TutorActionSkill = "auto",
  ) => {
    if (!message.trim() || restoring || restoreError) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    dispatch({ type: "start", message, displayMessage });
    const base = process.env.NEXT_PUBLIC_API_BASE || "/api";
    const coached = tutor && skill !== "generate";
    const planning = tutor && skill === "generate" && Boolean(tutorGoalId);
    const body = coached
      ? { message, session_id: sessionRef.current, goal_id: tutorGoalId, skill }
      : { message: tutorGoalTitle ? `当前学习目标：${tutorGoalTitle}\n${message}` : message,
          session_id: sessionRef.current, space_id: tutorGoalId ?? "" };
    let receivedDone = false;
    const timeout = window.setTimeout(() => {
      if (abortRef.current !== ctrl || ctrl.signal.aborted) return;
      dispatch({ type: "error", payload: "本轮等待已超时。已保存的画像会保留，请查看当前路径后重试。" });
      ctrl.abort();
    }, planning ? 95000 : 240000);
    try {
      for await (const msg of parseSSEStream(
        `${base}/${planning ? "plan/generate" : coached ? "tutor/chat" : "chat"}`, body, ctrl.signal, token,
      )) {
        if (ctrl.signal.aborted || abortRef.current !== ctrl) return;
        switch (msg.event) {
          case "session": {
            const data = asRecord(msg.data);
            sessionRef.current = asString(data.session_id) || sessionRef.current;
            storeSession(sessionRef.current, tutor);
            break;
          }
          case "agent_step":
            dispatch({ type: "agent_step", payload: msg.data as AgentStep });
            break;
          case "resource_card":
            dispatch({ type: "resource_card", payload: msg.data as ResourceCard });
            break;
          case "resource_delta":
            dispatch({ type: "resource_delta", payload: msg.data as ResourceDelta });
            break;
          case "debate_round":
            dispatch({ type: "debate_round", payload: msg.data as DebateRound });
            break;
          case "judge_verdict":
            dispatch({ type: "judge_verdict", payload: msg.data as JudgeVerdict });
            break;
          case "learning_path":
            dispatch({ type: "learning_path", payload: msg.data as LearningPath });
            break;
          case "assistant_message":
            dispatch({ type: "assistant_message", payload: asString(asRecord(msg.data).content) });
            break;
          case "space_saved": {
            const data = asRecord(msg.data);
            dispatch({ type: "agent_step", payload: { step: "space_saved", detail:
              Array.isArray(data.degraded) && data.degraded.length
                ? "本轮产出尚未持久保存，请稍后重试。"
                : "本轮产出已保存到学习目标。" } });
            break;
          }
          case "error":
            dispatch({ type: "error", payload: asString(asRecord(msg.data).error) || "服务端出错" });
            break;
          case "done":
            receivedDone = true;
            dispatch({ type: "done" });
            break;
        }
        if (receivedDone) break;
      }
      if (!receivedDone && !ctrl.signal.aborted) {
        dispatch({ type: "error", payload: "连接中断，保存情况未确认，请刷新后查看。" });
      }
    } catch (error: unknown) {
      if (!isAbortError(error) && abortRef.current === ctrl) {
        const detail = error instanceof Error ? error.message : "连接出错";
        dispatch({ type: "error", payload: detail.includes("409")
          ? "学习主线已变化，请刷新后再继续。" : detail });
      }
    } finally {
      window.clearTimeout(timeout);
    }
  }, [token, tutor, tutorGoalId, tutorGoalTitle, restoring, restoreError]);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    dispatch({ type: "error", payload: "本轮已停止，保存情况可刷新后查看。" });
  }, []);
  const resetSession = useCallback(() => {
    abortRef.current?.abort();
    sessionRef.current = "";
    clearSession(tutor);
    setRestoring(false);
    setRestoreError("");
    dispatch({ type: "reset" });
  }, [tutor]);
  const streaming = turns.length > 0 && turns[turns.length - 1].status === "streaming";
  return { turns, send, stop, resetSession, streaming, restoring, restoreError };
}
