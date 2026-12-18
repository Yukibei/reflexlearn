import { ExternalLink } from "lucide-react";
import type { SourceStatus } from "@/lib/management/sources";
import { RUN_STATES } from "@/lib/management/sources";
import type { TutorialSite } from "@/lib/resources/tutorials";
import styles from "./Sources.module.css";

export function SourceCards({ sources, selected, onSelect }: { sources: SourceStatus[]; selected: TutorialSite; onSelect: (source: TutorialSite) => void }) {
  return <div className={styles.sites}>{sources.map((site) => {
    const run = site.last_run;
    return <article key={site.key} className={styles.site} data-active={selected === site.key}>
      <div className={styles.siteHead}><button type="button" aria-pressed={selected === site.key} onClick={() => onSelect(site.key)}>{site.name}</button><a href={site.href} target="_blank" rel="noreferrer" aria-label={`访问${site.name}`}><ExternalLink size={14} /></a></div>
      <div className={styles.quantity}><strong>{site.published}</strong><span>份已发布 / {site.total} 项记录</span></div>
      <div className={styles.metrics}><span>待审核 <b>{site.changed}</b></span><span>不可用 <b>{site.missing}</b></span><span>失败 <b>{site.errors}</b></span></div>
      <div className={styles.run}><span>{run ? RUN_STATES[run.state] : "尚未同步"}</span><span>{run?.state === "running" ? `${run.processed} / ${run.total || "—"}` : run?.finished_at ? new Date(run.finished_at).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : ""}</span></div>
      {run?.state === "running" ? <progress aria-label={`${site.name}同步进度`} max={Math.max(run.total, 1)} value={run.processed} /> : null}
    </article>;
  })}</div>;
}
