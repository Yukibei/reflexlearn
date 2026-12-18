"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, BookmarkPlus, Check, FileText } from "lucide-react";
import { resourceFacts } from "@/lib/resources/discoveryFilters";
import type { ResourceCandidate } from "@/lib/resourceDiscoveryApi";
import { isExternalHref, viewForResource } from "@/components/resource/resourceView";
import { VideoPreview } from "@/components/resource/video/VideoPreview";
import styles from "./NodeDiscovery.module.css";

export function NodeCandidates({ items, busy, saved, message, onSave }: {
  items: ResourceCandidate[];
  busy: string;
  saved: string[];
  message: string;
  onSave: (item: ResourceCandidate) => void;
}) {
  const [playing, setPlaying] = useState("");
  return <div className={styles.candidates}>{items.map((item) => {
    const linked = saved.includes(item.resource_id);
    const Icon = viewForResource(item.type).icon;
    return <article key={item.resource_id} className={styles.candidate}>
      <div className={styles.byline}><Icon size={15} aria-hidden /><span>{viewForResource(item.type).label}</span><span>{item.author || item.provider}</span>{item.estimated_minutes ? <span>约 {item.estimated_minutes} 分钟</span> : null}</div>
      <p className={styles.course}>{resourceFacts(item)}</p>
      <h4>{item.chapter_title || item.title}</h4>
      {item.course_title ? <p className={styles.course}>{item.course_title}{item.chapter_count > 1 ? ` · 共 ${item.chapter_count} 节` : ""}{item.chapter_title ? " · 相关章节候选" : ""}</p> : null}
      <p className={styles.preview}>{item.content_preview}</p>
      {item.access_note ? <p className={styles.course}>访问说明 · {item.access_note}</p> : null}
      <p className={styles.reason}>{item.reason}</p>
      <div className={styles.actions}>
        {item.embed_url ? <VideoPreview item={item} notice={message} open={playing === item.resource_id} onOpenChange={(open) => setPlaying(open ? item.resource_id : "")} renderAction={(candidate) => <button type="button" disabled={Boolean(busy) || saved.includes(candidate.resource_id)} onClick={() => onSave(candidate)}>{saved.includes(candidate.resource_id) ? "已关联本节" : busy === candidate.resource_id ? "正在关联…" : candidate.chapter_title ? "关联当前章节到本节" : "关联视频到本节"}</button>} /> : null}
        {item.catalog_id ? <Link href={`/resources/catalog/${encodeURIComponent(item.catalog_id)}`}><FileText size={14} aria-hidden />查看资料</Link>
          : isExternalHref(item.href) ? <a href={item.href} target="_blank" rel="noreferrer">{item.type === "external_video" ? "原平台观看" : "阅读原文"}<ArrowUpRight size={14} aria-hidden /></a> : null}
        <button type="button" className={styles.save} disabled={Boolean(busy) || linked} onClick={() => onSave(item)}>{linked ? <Check size={14} aria-hidden /> : <BookmarkPlus size={14} aria-hidden />}{linked ? "已关联本节" : busy === item.resource_id ? "正在关联…" : "保存并关联本节"}</button>
      </div>
    </article>;
  })}</div>;
}
