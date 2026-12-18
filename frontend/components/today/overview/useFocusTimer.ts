"use client";

import { useEffect, useState } from "react";

export const FOCUS_SECONDS = 25 * 60;

type FocusState = {
  seconds: number;
  endsAt: number | null;
  started: boolean;
};

function initialState(): FocusState {
  return { seconds: FOCUS_SECONDS, endsAt: null, started: false };
}

function isFocusState(value: unknown): value is FocusState {
  return typeof value === "object" && value !== null
    && "seconds" in value && typeof value.seconds === "number"
    && Number.isInteger(value.seconds) && value.seconds >= 0 && value.seconds <= FOCUS_SECONDS
    && "endsAt" in value && (value.endsAt === null
      || (typeof value.endsAt === "number" && Number.isFinite(value.endsAt) && value.endsAt > 0))
    && "started" in value && typeof value.started === "boolean";
}

function remaining(endsAt: number): number {
  return Math.min(FOCUS_SECONDS, Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)));
}

export function useFocusTimer(contextKey: string) {
  const storageKey = `reflexlearn:focus:${contextKey}`;
  const [state, setState] = useState<FocusState>(initialState);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const value: unknown = JSON.parse(window.sessionStorage.getItem(storageKey) ?? "null");
      if (isFocusState(value)) {
        const seconds = value.endsAt === null ? value.seconds : remaining(value.endsAt);
        setState({ ...value, seconds, endsAt: seconds > 0 ? value.endsAt : null });
      }
    } catch {
      // 浏览器禁用存储时，计时仍在当前页面可用。
    }
    setReady(true);
  }, [storageKey]);

  useEffect(() => {
    if (!ready) return;
    try { window.sessionStorage.setItem(storageKey, JSON.stringify(state)); } catch { /* 本地存储不是计时前提。 */ }
  }, [ready, state, storageKey]);

  useEffect(() => {
    if (state.endsAt === null) return;
    const endsAt = state.endsAt;
    const tick = () => {
      const seconds = remaining(endsAt);
      setState((current) => ({ ...current, seconds, endsAt: seconds > 0 ? endsAt : null }));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    window.addEventListener("focus", tick);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", tick); };
  }, [state.endsAt]);

  return {
    seconds: state.seconds,
    running: state.endsAt !== null,
    ready,
    status: state.endsAt !== null ? "专注中" : state.seconds === 0 ? "本轮已完成"
      : state.started ? "已暂停" : "准备开始",
    start: () => setState((current) => current.seconds === 0 || current.endsAt !== null ? current
      : { ...current, endsAt: Date.now() + current.seconds * 1000, started: true }),
    pause: () => setState((current) => ({ ...current,
      seconds: current.endsAt === null ? current.seconds : remaining(current.endsAt), endsAt: null,
    })),
    reset: () => setState(initialState()),
  };
}
