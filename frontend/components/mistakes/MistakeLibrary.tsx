"use client";

import { useMemo, useState } from "react";
import { Search, ArrowUpRight, NotebookPen } from "lucide-react";
import { ResourceSelect } from "@/components/resource/library/ResourceSelect";
import { STATUS_LABEL, dateLabel, type MistakeItem, type MistakeStatus } from "@/lib/mistakes/types";
import styles from "./MistakesWorkspace.module.css";

interface Props { items: MistakeItem[]; selectedId: string; loading: boolean; onSelect: (id: string) => void }
export function MistakeLibrary({ items, selectedId, loading, onSelect }: Props) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<MistakeStatus | "all">("all");
  const [concept, setConcept] = useState("all");
  const concepts = useMemo(() => [...new Set(items.map((item) => item.concept).filter(Boolean))], [items]);
  const visible = items.filter((item) => (status === "all" || item.status === status)
    && (concept === "all" || item.concept === concept)
    && `${item.question} ${item.answer} ${item.concept} ${item.analysis.origin.resource_title} ${item.analysis.origin.node_title}`.toLowerCase().includes(query.trim().toLowerCase()));
  return <aside className={styles.library} aria-label="错题目录">
    <div className={styles.libraryHead}><h2>我的错题 <span>{loading ? "—" : items.length}</span></h2></div>
    <label className={styles.search}><Search size={15} aria-hidden /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索题目、知识点、来源" aria-label="搜索错题" /></label>
    <div className={styles.filters} aria-label="复盘状态">
      {(["all", "open", "reviewing", "reviewed"] as const).map((value) => <button key={value} type="button" aria-pressed={status === value} onClick={() => setStatus(value)}>{value === "all" ? "全部" : STATUS_LABEL[value]}</button>)}
    </div>
    <div className={styles.conceptFilter}><ResourceSelect label="按知识点筛选" value={concept} onChange={setConcept} options={[{ value: "all", label: "全部知识点" }, ...concepts.map((value) => ({ value, label: value }))]} /></div>
    <div className={`${styles.list} ws-scroll`} aria-busy={loading}>
      {loading ? <p className={styles.emptyText}>正在读取错题…</p> : visible.length ? visible.map((item) => <button key={item.mistake_id} className={styles.listItem} aria-pressed={item.mistake_id === selectedId} onClick={() => onSelect(item.mistake_id)}>
        <span className={styles.listMeta}><span className={styles.status} data-status={item.status}>{STATUS_LABEL[item.status]}</span><time>{dateLabel(item.created_at)}</time></span>
        <strong>{item.question}</strong><span className={styles.listConcept}><NotebookPen size={12} aria-hidden />{item.concept || "未标注知识点"}<ArrowUpRight size={13} aria-hidden /></span>
        {item.analysis.origin.resource_title || item.analysis.origin.node_title ? <small className={styles.sourceText}>{item.analysis.origin.resource_title || item.analysis.origin.node_title}</small> : null}
      </button>) : <div className={styles.emptyText}><p>{items.length ? "没有符合条件的错题。" : "还没有错题记录。先留下一次真实作答，从这里开始复盘。"}</p>{items.length ? <button className={styles.link} onClick={() => { setQuery(""); setStatus("all"); setConcept("all"); }}>清除筛选</button> : null}</div>}
    </div>
  </aside>;
}
