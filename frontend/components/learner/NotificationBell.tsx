"use client";

import { useEffect, useRef, useState } from "react";
import { Popover } from "radix-ui";
import { Bell, CheckCheck, X } from "lucide-react";
import { getAnnouncements, readAnnouncement } from "@/lib/learner/api";
import type { AnnouncementList } from "@/lib/learner/types";
import styles from "./NotificationBell.module.css";

export function NotificationBell({ token, initial }: { token: string; initial: AnnouncementList | null }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<AnnouncementList | null>(null);
  const [loading, setLoading] = useState(false);
  const [unread, setUnread] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState("");
  const saving = useRef(false);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true); setError(""); setData(null);
    getAnnouncements(token, controller.signal).then((next) => { if (!controller.signal.aborted) setData(next); })
      .catch(() => { if (!controller.signal.aborted) setError("暂时无法读取通知，请关闭后重试。"); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [open, token]);
  const visible = data?.items.filter((item) => !unread || !item.read_at) ?? [];
  return <Popover.Root open={open} onOpenChange={setOpen}>
    <Popover.Trigger asChild><button type="button" className={styles.trigger} aria-label="系统通知" title="系统通知">
      <Bell size={16} aria-hidden />{Boolean(initial?.unread) ? <span className={styles.dot} /> : null}
    </button></Popover.Trigger>
    <Popover.Portal><Popover.Content className={styles.panel} align="end" sideOffset={12} collisionPadding={12} aria-label="系统通知与公告">
      <div className={styles.head}><h2>通知与公告</h2><Popover.Close asChild><button type="button" className={styles.close} aria-label="关闭通知"><X size={14} aria-hidden /></button></Popover.Close></div>
      <div className={styles.tabs}><button type="button" aria-pressed={!unread} onClick={() => setUnread(false)}>全部</button><button type="button" aria-pressed={unread} onClick={() => setUnread(true)}>未读{data?.unread ? ` · ${data.unread}` : ""}</button></div>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      {loading ? <div className={styles.empty} aria-busy="true">正在读取通知…</div> : data && !visible.length ? <div className={styles.empty}><CheckCheck size={28} strokeWidth={1.3} aria-hidden /><span>{unread ? "未读消息已清空" : "暂时没有新的公告"}</span></div> : visible.map((item) => <details key={item.announcement_id} className={styles.item}>
        <summary><h3>{!item.read_at ? <i aria-hidden /> : null}{item.title}</h3><time dateTime={item.published_at}>{new Date(item.published_at).toLocaleDateString("zh-CN")}</time></summary>
        <p>{item.content}</p>{!item.read_at ? <button type="button" className={styles.mark} disabled={busy !== null} onClick={async () => {
          if (saving.current) return;
          saving.current = true; setBusy(item.announcement_id); setError("");
          try { setData(await readAnnouncement(token, item.announcement_id)); window.dispatchEvent(new Event("learner:notifications")); }
          catch { setError("未能保存已读状态，请重试。"); }
          finally { saving.current = false; setBusy(null); }
        }}>{busy === item.announcement_id ? "正在保存…" : "标为已读"}</button> : null}
      </details>)}
    </Popover.Content></Popover.Portal>
  </Popover.Root>;
}
