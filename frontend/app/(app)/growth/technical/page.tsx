"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { useAuthSession } from "@/lib/authContext";
import { apiJson } from "@/lib/apiClient";
import type { CollaborationTraceEvent, LoraExportRecord, LoraExportResult } from "@/lib/types";
import styles from "@/components/learner/LearnerWorkspace.module.css";

const base = process.env.NEXT_PUBLIC_API_BASE ?? "/api";
export default function TechnicalPage() {
  const { auth } = useAuthSession();
  const [traces, setTraces] = useState<CollaborationTraceEvent[]>([]);
  const [exports, setExports] = useState<LoraExportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (auth.user.role !== "admin") return;
    const controller = new AbortController();
    setLoading(true); setError("");
    Promise.all([
      apiJson<{ items: CollaborationTraceEvent[] }>(`${base}/collaboration/traces`, auth.access_token, { signal: controller.signal }),
      apiJson<{ items: LoraExportRecord[] }>(`${base}/growth/lora-samples`, auth.access_token, { signal: controller.signal }),
    ]).then(([events, files]) => { if (!controller.signal.aborted) { setTraces(events.items); setExports(files.items); } })
      .catch(() => { if (!controller.signal.aborted) setError("技术记录未能读取，请稍后重试。"); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [auth.access_token, auth.user.role]);
  if (auth.user.role !== "admin") return <section className={styles.page}><div className={styles.card}><h2>此工具仅供管理员使用</h2><Link className={styles.quiet} href="/growth">返回成长档案</Link></div></section>;
  return <section className={styles.page}>
    <header className={styles.header}><div><p className={styles.eyebrow}>管理与开发工具</p><h1>协作与数据工具</h1><p className={styles.subtitle}>查看技术轨迹与训练样本导出记录；这些记录不作为学习效果。</p></div><Link className={styles.quiet} href="/account">返回账号信息</Link></header>
    {error ? <p className={styles.message} data-error="true" role="alert">{error}</p> : null}
    <section className={styles.card}><div className={styles.cardHead}><h2>训练样本导出</h2><button type="button" className={styles.button} disabled={busy || loading} onClick={async () => {
      setBusy(true); setError("");
      try {
        const result = await apiJson<LoraExportResult>(`${base}/growth/lora-samples/export`, auth.access_token, { method: "POST", body: "{}" });
        setExports((items) => [{ file_path: result.file_path, sample_count: result.sample_count, sanitized: result.sanitized, created_at: Date.now() / 1000 }, ...items.filter((item) => item.file_path !== result.file_path)]);
      } catch { setError("样本未能导出，请稍后重试。"); }
      finally { setBusy(false); }
    }}><Download size={14} aria-hidden />{busy ? "正在导出…" : "导出训练样本"}</button></div>
      {loading ? <p className={styles.hint}>正在读取…</p> : exports.length ? exports.map((item) => <div key={item.file_path} className={styles.evidence}><p>{item.sample_count} 条样本 · {item.sanitized ? "已脱敏" : "未标记脱敏"}</p><small style={{ overflowWrap: "anywhere" }}>{item.file_path}</small></div>) : <p className={styles.hint}>暂无导出记录。</p>}
    </section>
    <section className={styles.card}><header className={styles.cardHead}><h2>当前账户的协作轨迹</h2></header>{loading ? <p className={styles.hint}>正在读取…</p> : traces.length ? traces.map((trace) => <div key={trace.trace_id} className={styles.evidence}><h3>{trace.node}</h3><small>{trace.event_type} · {new Date(trace.created_at * 1000).toLocaleString("zh-CN")}</small></div>) : <p className={styles.hint}>暂无可读取的协作轨迹。</p>}</section>
  </section>;
}
