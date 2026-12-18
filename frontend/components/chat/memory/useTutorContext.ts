"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getTutorContext, type TutorContext } from "@/lib/chat/tutorApi";

export function useTutorContext(token: string) {
  const [context, setContext] = useState<TutorContext | null>(null);
  const [error, setError] = useState("");
  const requestRef = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    requestRef.current?.abort();
    const ctrl = new AbortController();
    requestRef.current = ctrl;
    try {
      const next = await getTutorContext(token, ctrl.signal);
      if (!ctrl.signal.aborted) {
        setContext(next);
        setError("");
      }
    } catch {
      if (!ctrl.signal.aborted) setError("学习上下文读取失败，请重试。当前信息未确认，不会自动开始带学。");
    }
  }, [token]);
  useEffect(() => {
    setContext(null);
    setError("");
    void refresh();
    return () => requestRef.current?.abort();
  }, [refresh]);
  return { context, error, refresh };
}
