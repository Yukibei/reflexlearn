"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, BookmarkPlus } from "lucide-react";
import { resourceFacts } from "@/lib/resources/discoveryFilters";
import { getErrorMessage } from "@/lib/apiClient";
import { saveCandidate, type ResourceCandidate } from "@/lib/resourceDiscoveryApi";
import { PinToPathPanel } from "../library/PinToPathPanel";
import { VideoPreview } from "../video/VideoPreview";
import { isExternalHref, viewForResource } from "../resourceView";
import styles from "../library/ResourceLibrary.module.css";

export function DiscoveryCard({ item, token, keyword, playing, onPlay, onSaved }: {
  item: ResourceCandidate; token: string; keyword: string; playing: boolean; onPlay: () => void; onSaved: () => void;
}) {
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState("");
  const resourceId = saved[item.resource_id] ?? "";
  const [error, setError] = useState("");
  const view = viewForResource(item.type);
  const Icon = view.icon;
  const save = async (candidate = item) => {
    setSaving(candidate.resource_id); setError("");
    try {
      const result = await saveCandidate(token, candidate, keyword);
      setSaved((current) => ({ ...current, [candidate.resource_id]: result.resource_id }));
      onSaved();
    } catch (cause: unknown) { setError(getErrorMessage(cause)); }
    finally { setSaving(""); }
  };
  return <article className={styles.card}>
    <div className={styles.cardTop}><span className={styles.icon}><Icon size={17} aria-hidden /></span><span className={styles.pill}>{item.discovery_source === "catalog" ? "精选目录" : "在线搜索"} · {view.label}</span></div>
    <p className={styles.byline}>{item.author || item.provider || item.source_label}{item.estimated_minutes ? ` · 约 ${item.estimated_minutes} 分钟` : ""}</p>
    <p className={styles.hint}>{resourceFacts(item)}</p>
    <h3>{item.catalog_id ? <Link href={`/resources/catalog/${encodeURIComponent(item.catalog_id)}`}>{item.title}</Link> : <a href={item.href} target="_blank" rel="noreferrer">{item.title}</a>}</h3>
    {item.course_title ? <p className={styles.hint}>{item.course_title}{item.chapter_title ? ` · 建议从「${item.chapter_title}」开始` : ""}{item.chapter_count > 1 ? ` · 共 ${item.chapter_count} 节` : item.type === "oer" ? " · 系统课程入口" : ""}</p> : null}
    <p className={styles.description}>{item.content_preview}</p>
    {item.access_note ? <p className={styles.hint}>访问说明 · {item.access_note}</p> : null}
    {item.reason ? <p className={styles.hint}>推荐理由 · {item.reason}</p> : null}
    <div className={styles.actions}>
      {item.embed_url ? <VideoPreview item={item} notice={error} open={playing} onOpenChange={(open) => { if (open !== playing) onPlay(); }} renderAction={(candidate) => saved[candidate.resource_id] ? <Link href={`/resources/${encodeURIComponent(saved[candidate.resource_id])}`}>已保存 · 关联学习节点</Link> : <button type="button" disabled={Boolean(saving)} onClick={() => void save(candidate)}>{saving === candidate.resource_id ? "保存中…" : candidate.chapter_title ? "保存当前章节" : "保存视频资料"}</button>} /> : null}
      {isExternalHref(item.href) ? <a className={styles.textLink} href={item.href} target="_blank" rel="noreferrer">打开原始出处 <ArrowUpRight size={14} aria-hidden /></a> : <Link className={styles.textLink} href={item.href}>阅读内容</Link>}
      {item.catalog_id ? <Link className={styles.textLink} href={`/resources/catalog/${encodeURIComponent(item.catalog_id)}`}>资料介绍</Link> : null}
      {resourceId ? <Link className={styles.textLink} href={`/resources/${encodeURIComponent(resourceId)}`}>已保存 · 写学习记录</Link> : <button type="button" className={styles.textLink} disabled={Boolean(saving)} onClick={() => void save()}><BookmarkPlus size={14} aria-hidden />{saving ? "保存中…" : "保存到我的资源"}</button>}
    </div>
    {resourceId ? <div className="mt-4"><PinToPathPanel token={token} resourceId={resourceId} /></div> : null}
    {error ? <p className={styles.message} role="alert">{error}</p> : null}
  </article>;
}
