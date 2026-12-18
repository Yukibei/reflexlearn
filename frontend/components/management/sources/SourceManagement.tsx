"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, RefreshCw, Search } from "lucide-react";
import { useAuthSession } from "@/lib/authContext";
import { ResourceSelect } from "@/components/resource/library/ResourceSelect";
import { applySourceItem, getSourceItems, getSources, ITEM_STATES, syncSource, type SourceItem, type SourcePage, type SourceStatus } from "@/lib/management/sources";
import { TUTORIAL_SITES, type TutorialSite } from "@/lib/resources/tutorials";
import { SourceCards } from "./SourceCards";
import { SourceItems } from "./SourceItems";
import shared from "../Management.module.css";
import styles from "./Sources.module.css";

export function SourceManagement() {
  const { auth } = useAuthSession();
  const [sources, setSources] = useState<SourceStatus[]>([]);
  const [source, setSource] = useState<TutorialSite>("xiaolincoding");
  const [data, setData] = useState<SourcePage | null>(null);
  const [filter, setFilter] = useState("");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [publishNew, setPublishNew] = useState(false);
  const [publishChange, setPublishChange] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const working = useRef(false);
  const selected = sources.find((item) => item.key === source);
  const run = selected?.last_run;
  const running = run?.state === "running";

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    setLoading(true); setData(null);
    const load = async () => {
      try {
        const [nextSources, nextPage] = await Promise.all([
          getSources(auth.access_token, controller.signal),
          getSourceItems(auth.access_token, source, filter, search, page, controller.signal),
        ]);
        if (controller.signal.aborted) return;
        setSources(nextSources); setData(nextPage); setError("");
        if (nextSources.some((item) => item.last_run?.state === "running")) timer = setTimeout(() => void load(), 5000);
      } catch (cause: unknown) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "来源目录读取失败");
      } finally { if (!controller.signal.aborted) setLoading(false); }
    };
    void load();
    return () => { controller.abort(); if (timer) clearTimeout(timer); };
  }, [auth.access_token, source, filter, search, page, revision]);

  const selectSource = (value: TutorialSite) => { setSource(value); setPage(1); setFilter(""); setSearch(""); setQuery(""); setMessage(""); };
  const synchronize = async (retryErrors = false) => {
    if (working.current || running) return;
    working.current = true; setBusy(true); setError(""); setMessage("");
    try {
      await syncSource(auth.access_token, source, publishNew, retryErrors);
      setMessage(`${retryErrors ? "错误项复核" : "同步"}任务已启动，可以离开页面。再次进入时会读取已保存的进度。`);
      setRevision((value) => value + 1);
    } catch (cause: unknown) { setError(cause instanceof Error ? cause.message : "同步任务未启动"); }
    finally { working.current = false; setBusy(false); }
  };
  const adopt = async (item: SourceItem) => {
    if (working.current || running || !window.confirm(`确认采用《${item.title}》的来源信息？${publishChange ? "采用后重新发布。" : "当前资料将保存为待发布草稿。"}`)) return;
    working.current = true; setBusy(true); setError(""); setMessage("");
    try {
      const result = await applySourceItem(auth.access_token, item, publishChange);
      setMessage((publishChange ? "来源信息已采用并发布。" : "来源信息已采用为草稿，请到公共资源预览后发布。") + (result.index_report ? ` ${result.index_report.message}。${result.index_report.status === "pending" ? "可到公共资源点击同步索引重试。" : ""}` : ""));
      setRevision((value) => value + 1);
    } catch (cause: unknown) { setError(`${cause instanceof Error ? cause.message : "采用失败"}。请刷新核对当前资料状态，已保存的步骤会保留。`); }
    finally { working.current = false; setBusy(false); }
  };

  return <section className={shared.page}>
    <header className={shared.pageHeader}><div><p className={shared.eyebrow}>公共资源 / 来源管理</p><h1>把好教程，持续收录</h1><p>沿作者公开目录核对章节，新增内容进入资料库；原站变更经过审核后采用。</p></div><Link href="/admin/resources" className={shared.quiet}><ArrowLeft size={14} />公共资源</Link></header>
    {sources.length ? <SourceCards sources={sources} selected={source} onSelect={selectSource} /> : <p className={shared.message}>{loading ? "正在读取来源状态…" : "来源状态尚未读取，请刷新。"}</p>}
    <section className={shared.card}>
      <div className={shared.cardHead}><div><h2>{selected?.name || TUTORIAL_SITES.find((item) => item.value === source)?.label} · 目录同步</h2><p>读取公开站点地图和教程导航，核对标题与章节。只保存出处和结构化简介，正文在原站阅读。</p></div><div className={shared.actions}><button type="button" className={shared.iconButton} disabled={busy || loading} aria-label="刷新来源状态" onClick={() => setRevision((value) => value + 1)}><RefreshCw size={15} /></button><button type="button" className={shared.quiet} disabled={busy || running || !selected?.errors} onClick={() => void synchronize(true)}>只重试失败项</button><button type="button" className={shared.button} disabled={busy || running || !selected} onClick={() => void synchronize()}>{running ? "正在同步" : "同步公开目录"}</button></div></div>
      <label className={styles.option}><input type="checkbox" checked={publishNew} disabled={busy || running} onChange={(event) => setPublishNew(event.target.checked)} />核对通过后发布新增资料<span>不勾选时保存为草稿；已有资料不会自动覆盖或恢复上架。</span></label>
      {run ? <div className={styles.report} role="status"><div><strong>{run.phase}</strong><span>{run.processed} / {run.total || "—"} 项</span></div><p>本轮新增 {run.created} · 发布 {run.published} · 已索引 {run.indexed} · 索引待处理 {run.pending} · 未变更 {run.unchanged} · 待审核 {run.changed} · 核对失败 {run.failed} · 失效 / 移出 {run.missing} · 排除非文章 {run.excluded}</p>{!running && run.mode === "full" && !run.discovery_complete ? <p>目录读取不完整，未据此批量判定旧章节失效。修复原因后可再次同步续接。</p> : null}{run.notes.map((note, index) => <p key={index}>{note}</p>)}</div> : null}
    </section>
    {error ? <p className={shared.message} role="alert">{error}</p> : null}{message ? <p className={shared.message} role="status">{message}</p> : null}
    <section className={shared.card}>
      <div className={shared.cardHead}><div><h2>章节记录与变更审核</h2><p>失效或移出当前目录的链接会暂停学习端新发现，已有个人副本与笔记保留。核对失败可再次同步；草稿、内容编辑与下架在公共资源处理。</p></div></div>
      <div className={styles.toolbar}><ResourceSelect compact label="章节核对状态" value={filter || "all"} options={[{ value: "all", label: "全部状态" }, ...Object.entries(ITEM_STATES).map(([value, label]) => ({ value, label }))]} onChange={(value) => { setFilter(value === "all" ? "" : value); setPage(1); }} /><form className={shared.search} onSubmit={(event) => { event.preventDefault(); setSearch(query.trim()); setPage(1); }}><Search size={15} /><input aria-label="搜索章节" value={query} maxLength={120} onChange={(event) => setQuery(event.target.value)} placeholder="搜索章节标题" /><button type="submit">搜索</button></form></div>
      <label className={styles.option}><input type="checkbox" checked={publishChange} disabled={busy} onChange={(event) => setPublishChange(event.target.checked)} />采用变更后重新发布<span>默认只保存为草稿，避免未经预览直接上架。</span></label>
      <SourceItems data={data} loading={loading} busy={busy} running={running} publish={publishChange} onApply={(item) => void adopt(item)} onPage={setPage} />
    </section>
  </section>;
}
