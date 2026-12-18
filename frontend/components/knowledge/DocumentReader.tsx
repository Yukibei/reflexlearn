"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, BookOpenText, Highlighter, Pencil, Route } from "lucide-react";
import { STATUS_LABEL, saveDocumentResource, type DocumentDetail, type DocumentUpdate } from "@/lib/knowledge/api";
import { getErrorMessage } from "@/lib/apiClient";
import { PinToPathPanel } from "@/components/resource/library/PinToPathPanel";
import SpaceMarkdown from "@/components/spaces/detail/SpaceMarkdown";
import { DocumentEditor } from "./DocumentEditor";
import { DocumentTools } from "./DocumentTools";
import styles from "./KnowledgeWorkspace.module.css";

export function DocumentReader({ document: doc, token, onUpdated, onDirty, onBack, onUpload }: {
  document: DocumentDetail; token: string; onUpdated: (value: DocumentUpdate) => void;
  onDirty: (dirty: boolean) => void; onBack: () => void; onUpload: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [section, setSection] = useState(0);
  const [excerpt, setExcerpt] = useState("");
  const [selection, setSelection] = useState("");
  const [resourceId, setResourceId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const content = useRef<HTMLDivElement>(null);
  const clearExcerpt = useCallback(() => setExcerpt(""), []);
  const activeSection = Math.min(section, Math.max(0, doc.sections.length - 1));
  const current = doc.sections[activeSection];
  const attach = async () => {
    setSaving(true); setError("");
    try { const result = await saveDocumentResource(token, doc.doc_id); setResourceId(result.resource_id); }
    catch (cause: unknown) { setError(getErrorMessage(cause)); }
    finally { setSaving(false); }
  };
  const locate = (index: number) => {
    setSection(index); setSelection("");
    content.current?.scrollTo({ top: 0 });
    content.current?.scrollIntoView({ block: "nearest" });
  };
  return <article className={styles.reader}>
    <header className={styles.readerHeader}>
      <button type="button" className={styles.mobileBack} onClick={onBack}><ArrowLeft size={15} aria-hidden />资料目录</button>
      <div className={styles.readerMeta}><span>{doc.format.toUpperCase() || "文档"}</span><span>{doc.visibility === "private" ? "仅自己可见" : "原有共享资料"}</span><span className={styles.status} data-status={doc.status}>{STATUS_LABEL[doc.status]}</span></div>
      <div className={styles.readerTitle}><h2>{doc.title}</h2><button type="button" className={styles.iconButton} aria-label="整理资料名称、专题与标签" aria-expanded={editing} onClick={() => setEditing(!editing)}><Pencil size={16} /></button></div>
      <p className={styles.hint}>{doc.collection || "未分专题"} · {doc.sections.length} 个章节{doc.created_at ? ` · ${new Date(doc.created_at).toLocaleDateString("zh-CN")} 加入` : ""}</p>
      {doc.tags.length ? <div className={styles.tags}>{doc.tags.map((tag) => <span key={tag}>{tag}</span>)}</div> : null}
      {editing ? <DocumentEditor document={doc} token={token} onSaved={onUpdated} onClose={() => setEditing(false)} /> : null}
      {doc.message ? <p className={styles.hint} role="status">{doc.message}</p> : null}
    </header>
    {current ? <>
      <div className={styles.readingControls}><label>章节<select value={activeSection} onChange={(event) => locate(Number(event.target.value))}>{doc.sections.map((item, index) => <option key={index} value={index}>{index + 1}. {item.heading}</option>)}</select></label>
        <button type="button" className={styles.link} disabled={!selection} onClick={() => { setExcerpt(selection); setSelection(""); }}><Highlighter size={15} aria-hidden />摘录到笔记</button></div>
      <div ref={content} className={`ws-scroll ${styles.content}`} onPointerUp={() => {
        const selected = window.getSelection();
        if (selected?.anchorNode && selected.focusNode && content.current?.contains(selected.anchorNode) && content.current.contains(selected.focusNode)) setSelection(selected.toString().trim().slice(0, 1500));
        else setSelection("");
      }}><div className={styles.chapterHeading}><span>第 {activeSection + 1} / {doc.sections.length} 节</span><h3>{current.heading}</h3></div><SpaceMarkdown content={current.text} /></div>
      <div className={styles.chapterNav}><button type="button" disabled={activeSection === 0} onClick={() => locate(activeSection - 1)}>← 上一节</button><p>选择正文中的文字，可以摘录到笔记。</p><button type="button" disabled={activeSection >= doc.sections.length - 1} onClick={() => locate(activeSection + 1)}>下一节 →</button></div>
    </> : <div className={styles.noContent}><BookOpenText size={26} aria-hidden /><h3>{doc.status === "queued" || doc.status === "processing" ? "资料正在准备中" : "这份资料暂时没有可读正文"}</h3><p>{doc.status === "unavailable" ? "这份资料此前只登记了索引信息，重新上传文件后即可在这里阅读。" : "扫描图片或空文件可能无法提取文字；可以换成含文本的文件重新上传。"}</p><button type="button" className={styles.secondary} onClick={onUpload}>上传资料</button></div>}
    {current ? <div className={styles.pathAction}><div><h3><Route size={16} aria-hidden />让资料回到学习中</h3><p>保存一份阅读副本到资源库，再选择需要它的学习节点。</p></div>{resourceId ? <div className={styles.pathPanel}><Link className={styles.link} href={`/resources/${encodeURIComponent(resourceId)}`}>查看学习副本 <ArrowUpRight size={14} aria-hidden /></Link><PinToPathPanel token={token} resourceId={resourceId} /></div> : <button type="button" className={styles.secondary} disabled={saving} onClick={() => void attach()}>{saving ? "正在保存…" : "保存并关联节点"}</button>}</div> : null}
    {error ? <p className={styles.message} role="alert">{error}</p> : null}
    <DocumentTools document={doc} token={token} section={activeSection} excerpt={excerpt} onExcerptUsed={clearExcerpt} onDirty={onDirty} onUpdated={onUpdated} onLocate={locate} />
  </article>;
}
