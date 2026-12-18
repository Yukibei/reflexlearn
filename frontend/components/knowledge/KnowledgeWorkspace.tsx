"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, BookOpenText, FileUp, RefreshCw } from "lucide-react";
import { useAuthSession } from "@/lib/authContext";
import { useKnowledge } from "./useKnowledge";
import { DocumentLibrary } from "./DocumentLibrary";
import { DocumentUpload } from "./DocumentUpload";
import { DocumentReader } from "./DocumentReader";
import styles from "./KnowledgeWorkspace.module.css";

export function KnowledgeWorkspace({ initialDocument = "" }: { initialDocument?: string }) {
  const { auth } = useAuthSession();
  const knowledge = useKnowledge(auth.access_token, initialDocument);
  const [uploading, setUploading] = useState(false);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (dirty) { event.preventDefault(); event.returnValue = ""; } };
    const navigate = (event: MouseEvent) => {
      if (!dirty || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || link.target === "_blank" || link.hasAttribute("download")) return;
      const target = new URL(link.href);
      if (target.pathname === window.location.pathname && target.search === window.location.search) return;
      if (!window.confirm("笔记尚未保存，确定离开这份资料吗？")) { event.preventDefault(); event.stopPropagation(); }
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", navigate, true);
    return () => { window.removeEventListener("beforeunload", warn); document.removeEventListener("click", navigate, true); };
  }, [dirty]);
  const select = (id: string) => {
    if (id === knowledge.selected) return;
    if (dirty && !window.confirm("笔记尚未保存，确定离开这份资料吗？")) return;
    setDirty(false);
    knowledge.setSelected(id);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("document", id); else url.searchParams.delete("document");
    window.history.replaceState(null, "", url);
  };
  return <section className={styles.page}>
    <header className={styles.header}><div><p className={styles.kicker}>个人知识库</p><h1>把读过的，留成自己的知识</h1><p className={styles.subtitle}>整理资料，读懂内容，让每一份积累回到学习中。</p></div>
      <div className={styles.headerActions}><Link href="/resources">发现学习资料 <ArrowUpRight size={15} aria-hidden /></Link><button type="button" className={styles.primary} onClick={() => setUploading((current) => !current)} aria-expanded={uploading}><FileUp size={16} aria-hidden />上传资料</button></div></header>
    {uploading ? <DocumentUpload token={auth.access_token} onClose={() => setUploading(false)} onUploaded={async (id) => { await knowledge.reload(); select(id); knowledge.retryDetail(); }} /> : null}
    <div className={styles.overview}><p><strong>{knowledge.loading ? "—" : knowledge.items.length}</strong> 份个人资料 <span>·</span> <strong>{knowledge.items.filter((item) => item.section_count > 0).length}</strong> 份可阅读</p><button type="button" onClick={() => { void knowledge.reload(); knowledge.retryDetail(); }} disabled={knowledge.loading}><RefreshCw size={14} aria-hidden />刷新资料</button></div>
    {knowledge.error ? <p className={styles.message} role="alert">{knowledge.error}<button type="button" onClick={() => void knowledge.reload()}>重新读取</button></p> : null}
    <div className={styles.workspace} data-reading={Boolean(knowledge.selected)}>
      <DocumentLibrary items={knowledge.items} selected={knowledge.selected} onSelect={select} loading={knowledge.loading} />
      <main className={styles.reading}>
        {knowledge.detailError && knowledge.detail ? <p className={styles.message} role="alert">{knowledge.detailError}<button type="button" onClick={knowledge.retryDetail}>重新读取</button></p> : null}
        {knowledge.reading && !knowledge.detail ? <div className={styles.readerEmpty} role="status">正在读取资料…</div>
          : knowledge.detailError && !knowledge.detail ? <div className={styles.readerEmpty}><p role="alert">{knowledge.detailError}</p><button type="button" className={styles.secondary} onClick={knowledge.retryDetail}>重新读取</button><button type="button" className={styles.link} onClick={() => select("")}>返回资料目录</button></div>
          : knowledge.detail ? <DocumentReader key={knowledge.detail.doc_id} document={knowledge.detail} token={auth.access_token} onUpdated={knowledge.update} onDirty={setDirty} onBack={() => select("")} onUpload={() => setUploading(true)} />
          : <div className={styles.readerEmpty}><BookOpenText size={36} strokeWidth={1.2} aria-hidden /><h2>给自己的知识，留一处安静的空间</h2><p>选择左侧资料开始阅读，也可以上传一份讲义或笔记。<br />阅读时摘录、提问，再把资料用在需要它的学习节点。</p><button type="button" className={styles.primary} onClick={() => setUploading(true)}>上传第一份资料</button></div>}
      </main>
    </div>
  </section>;
}
