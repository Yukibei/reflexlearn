"use client";

import { FileText, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { STATUS_LABEL, type DocumentRecord } from "@/lib/knowledge/api";
import { ResourceSelect } from "@/components/resource/library/ResourceSelect";
import styles from "./KnowledgeWorkspace.module.css";

export function DocumentLibrary({ items, selected, onSelect, loading }: {
  items: DocumentRecord[]; selected: string; onSelect: (id: string) => void; loading: boolean;
}) {
  const [query, setQuery] = useState("");
  const [collection, setCollection] = useState("all");
  const [format, setFormat] = useState("all");
  const collections = [...new Set(items.map((item) => item.collection).filter(Boolean))];
  const formats = [...new Set(items.map((item) => item.format).filter(Boolean))];
  const visible = useMemo(() => items.filter((item) => (!query.trim()
    || [item.title, item.collection, ...item.tags].join(" ").toLowerCase().includes(query.trim().toLowerCase()))
    && (collection === "all" || item.collection === collection)
    && (format === "all" || item.format === format)), [items, query, collection, format]);
  return <aside className={styles.library} aria-label="资料目录">
    <div className={styles.libraryHead}><h2>我的资料 <span>{items.length}</span></h2><p>从一份讲义，继续一次学习。</p></div>
    <label className={styles.search}><Search size={16} aria-hidden /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索标题、标签或专题" aria-label="搜索个人资料" /></label>
    <div className={styles.filters}>
      <ResourceSelect label="资料专题" value={collection} onChange={setCollection} options={[{ value: "all", label: "全部专题" }, ...collections.map((value) => ({ value, label: value }))]} />
      <ResourceSelect label="文件格式" value={format} onChange={setFormat} options={[{ value: "all", label: "全部格式" }, ...formats.map((value) => ({ value, label: value.toUpperCase() }))]} />
    </div>
    <div className={`ws-scroll ${styles.documentList}`}>
      {loading ? [0, 1, 2].map((i) => <div key={i} className={`ws-skeleton ${styles.skeleton}`} />)
        : visible.length ? visible.map((item) => <button key={item.doc_id} type="button" className={styles.document}
          aria-pressed={item.doc_id === selected} onClick={() => onSelect(item.doc_id)}>
          <span className={styles.fileIcon}><FileText size={18} aria-hidden /></span>
          <span className={styles.documentText}><strong>{item.title}</strong><small>{item.collection || "未分专题"} · {(item.format || "文件").toUpperCase()}</small>
            <span className={styles.status} data-status={item.status}>{STATUS_LABEL[item.status]}</span></span>
        </button>) : <div className={styles.listEmpty}>{items.length ? "没有符合筛选条件的资料" : "上传课程讲义、论文或笔记，开始整理自己的知识。"}</div>}
    </div>
  </aside>;
}
