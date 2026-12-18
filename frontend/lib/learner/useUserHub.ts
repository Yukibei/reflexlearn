"use client";

import { useEffect, useState } from "react";
import { getAccount, getAnnouncements } from "./api";
import type { AccountInfo, AnnouncementList } from "./types";

export function useUserHub(token: string) {
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [notifications, setNotifications] = useState<AnnouncementList | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const refresh = () => setRevision((value) => value + 1);
    window.addEventListener("learner:account", refresh);
    window.addEventListener("learner:notifications", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("learner:account", refresh);
      window.removeEventListener("learner:notifications", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setAccount(null); setNotifications(null);
    Promise.allSettled([getAccount(token, controller.signal), getAnnouncements(token, controller.signal)]).then(([details, messages]) => {
      if (controller.signal.aborted) return;
      setAccount(details.status === "fulfilled" ? details.value : null);
      setNotifications(messages.status === "fulfilled" ? messages.value : null);
    });
    return () => controller.abort();
  }, [token, revision]);
  return { account, notifications };
}
