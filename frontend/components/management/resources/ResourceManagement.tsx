"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Eye, Pencil, Plus, RefreshCw, Save, Search, Send } from "lucide-react";
import { useAuthSession } from "@/lib/authContext";
import { useDraftGuard } from "@/lib/learner/useDraftGuard";
import { blankResource, CATALOG_STATES, changeResourceState, getCatalogOptions, getManagedCatalog, getManagedResource, resourceInput, RESOURCE_KINDS, saveManagedResource, syncResourceIndex } from "@/lib/management/resources";
import type { CatalogInput, CatalogOptions, CatalogPage, CatalogState, ManagedCatalogDetail } from "@/lib/management/resources";
import { ResourceEditor } from "./ResourceEditor";
import { ResourcePreview } from "./ResourcePreview";
import shared from "../Management.module.css";
import styles from "./Resources.module.css";

const date = (value: string) => new Date(value).toLocaleDateString("zh-CN", { month: "2-digit", day: "2-digit" });

export function ResourceManagement() {
  const { auth } = useAuthSession();
  const [data, setData] = useState<CatalogPage | null>(null);
  const [options, setOptions] = useState<CatalogOptions | null>(null);
  const [selected, setSelected] = useState<ManagedCatalogDetail | null>(null);
  const [input, setInput] = useState<CatalogInput>(blankResource);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<CatalogState | "">("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const firstLoad = useRef(true);
  const working = useRef(false);
  const editor = useRef<HTMLElement>(null);
  const dirty = JSON.stringify(input) !== JSON.stringify(selected ? resourceInput(selected) : blankResource());
  const editable = selected?.state !== "published";
  useDraftGuard(dirty);
  useEffect(() => {
    const controller = new AbortController();
    getCatalogOptions(auth.access_token, controller.signal).then(setOptions).catch(() => { if (!controller.signal.aborted) setError("资源分类暂时无法读取，请刷新页面重试。"); });
    return () => controller.abort();
  }, [auth.access_token]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    getManagedCatalog(auth.access_token, search, filter, page, controller.signal).then(async (next) => {
      if (controller.signal.aborted) return;
      setData(next);
      if (firstLoad.current) {
        firstLoad.current = false;
        const params = new URLSearchParams(window.location.search);
        if (params.get("new") === "1") return;
        const requested = params.get("resource");
        if (!requested && !next.items.length) return;
        const item = await getManagedResource(auth.access_token, requested || next.items[0].resource.resource_id, controller.signal);
        if (!controller.signal.aborted) { setSelected(item); setInput(resourceInput(item)); setPreview(true); }
      }
    }).catch((cause: unknown) => { if (!controller.signal.aborted) { setData(null); setError(cause instanceof Error ? cause.message : "目录读取失败"); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [auth.access_token, search, filter, page, revision]);

  const select = async (id?: string) => {
    if (working.current || (dirty && !window.confirm("切换资料将放弃未保存的内容，是否继续？"))) return;
    firstLoad.current = false;
    working.current = true; setBusy(true); setError(""); setMessage("");
    try {
      const item = id ? await getManagedResource(auth.access_token, id) : null;
      setSelected(item); setInput(item ? resourceInput(item) : blankResource()); setPreview(item?.state === "published");
      if (window.matchMedia("(max-width: 760px)").matches) editor.current?.scrollIntoView({ behavior: "instant", block: "start" });
    } catch (cause: unknown) { setError(cause instanceof Error ? cause.message : "资料读取失败"); }
    finally { working.current = false; setBusy(false); }
  };
  const save = async () => {
    if (working.current || !editable) return;
    working.current = true; setBusy(true); setError(""); setMessage("");
    try {
      const normalized = { ...input, tags: input.tags.filter(Boolean), expected_version: selected?.version };
      const item = await saveManagedResource(auth.access_token, normalized, selected?.resource.resource_id);
      setSelected(item); setInput(resourceInput(item)); setRevision((value) => value + 1);
      setMessage("草稿已保存。预览确认后，即可发布到学习端。");
    } catch (cause: unknown) { setError(cause instanceof Error ? cause.message : "保存失败，编辑内容仍保留。"); }
    finally { working.current = false; setBusy(false); }
  };
  const changeState = async (action: "publish" | "withdraw") => {
    if (!selected || dirty || working.current) return;
    if (action === "withdraw" && !window.confirm("下架后学习端不再发现或新增保存这份资料，已有个人副本与笔记将保留。确认下架？")) return;
    working.current = true; setBusy(true); setError(""); setMessage("");
    try {
      const item = await changeResourceState(auth.access_token, selected, action);
      setSelected(item); setInput(resourceInput(item)); setRevision((value) => value + 1);
      setPreview(action === "publish");
      setMessage((action === "publish" ? "已发布，学习端目录和所属单元现在可以读取。" : "已下架，可以编辑后重新发布。") + (item.index_report ? ` ${item.index_report.message}。` : ""));
    } catch (cause: unknown) { setError(cause instanceof Error ? cause.message : "状态操作失败，请重新读取核对。"); }
    finally { working.current = false; setBusy(false); }
  };
  const syncIndex = async () => {
    if (!selected || working.current) return;
    working.current = true; setBusy(true); setError(""); setMessage("");
    try {
      const report = await syncResourceIndex(auth.access_token, selected.resource.resource_id);
      setSelected((current) => current ? { ...current, index_report: report } : current);
      setMessage(report.message);
    } catch (cause: unknown) { setError(cause instanceof Error ? cause.message : "索引同步失败，可稍后重试。"); }
    finally { working.current = false; setBusy(false); }
  };
  return <section className={shared.page}>
    <header className={shared.pageHeader}><div><p className={shared.eyebrow}>内容工作空间</p><h1>公共资源</h1><p>把知识卡、练习和可信来源，整理成可供学习的内容。</p></div><div className={shared.actions}><Link href="/admin/resources/sources" className={shared.quiet}>来源管理</Link><button className={shared.iconButton} type="button" disabled={loading || busy} aria-label="刷新资源列表" onClick={() => { setError(""); setRevision((value) => value + 1); }}><RefreshCw size={15} aria-hidden /></button><button className={shared.button} type="button" disabled={busy || loading} onClick={() => void select()}><Plus size={14} aria-hidden />录入资源</button></div></header>
    <div className={styles.pipeline} aria-label="内容发布流程"><span>01 <strong>录入与整理</strong></span><i /><span>02 <strong>预览与发布</strong></span><i /><span>03 <strong>学习端使用</strong></span></div>
    {error ? <p role="alert" className={shared.message}>{error}</p> : null}{message ? <p role="status" className={shared.message}>{message}</p> : null}
    <div className={styles.workspace}>
      <section className={`${shared.card} ${styles.directory}`} aria-busy={loading}>
        <div className={styles.filters}>{(["", "draft", "published", "withdrawn"] as const).map((state) => <button key={state} type="button" aria-pressed={filter === state} disabled={busy} onClick={() => { setFilter(state); setPage(1); }}><span>{state ? CATALOG_STATES[state] : "全部"}</span><small>{loading || !data ? "—" : state ? data.counts[state] : Object.values(data.counts).reduce((a, b) => a + b, 0)}</small></button>)}</div>
        <form className={shared.search} onSubmit={(e) => { e.preventDefault(); setSearch(query.trim()); setPage(1); }}><Search size={14} aria-hidden /><input value={query} maxLength={120} onChange={(e) => setQuery(e.target.value)} placeholder="搜索标题、作者或标签" aria-label="搜索公共资源" /><button disabled={busy || loading}>查找</button></form>
        <div className={styles.list}>{loading ? <div className={shared.empty}>正在加载目录…</div> : data?.items.length ? data.items.map((item) => <button type="button" key={item.resource.resource_id} className={styles.row} aria-pressed={selected?.resource.resource_id === item.resource.resource_id} disabled={busy} onClick={() => void select(item.resource.resource_id)}><div className={styles.rowMeta}><span>{RESOURCE_KINDS[item.resource.type as keyof typeof RESOURCE_KINDS] ?? item.resource.type}</span><span className={shared.pill} data-state={item.state}>{CATALOG_STATES[item.state]}</span></div><h2>{item.resource.title}</h2><p>{item.resource.summary}</p><div className={styles.rowFoot}><span>{item.resource.author}</span><span>{item.saved_count} 份保存 · {date(item.updated_at)}</span></div></button>) : <div className={shared.empty}>{data ? "没有符合条件的资源" : "目录暂不可用"}</div>}</div>
        <footer className={shared.pagination}><span>{data ? `${data.total} 份 · ` : ""}{page} / {Math.max(1, Math.ceil((data?.total ?? 0) / 12))}</span><div><button type="button" className={shared.quiet} disabled={busy || loading || page === 1} onClick={() => setPage((v) => v - 1)}>上一页</button><button type="button" className={shared.quiet} disabled={busy || loading || !data || page * 12 >= data.total} onClick={() => setPage((v) => v + 1)}>下一页</button></div></footer>
      </section>
      <section ref={editor} className={`${shared.card} ${styles.editor}`} aria-busy={busy}>
        <header className={styles.editorHead}><div><span className={shared.eyebrow}>{selected ? `${CATALOG_STATES[selected.state]} · 版本 ${selected.version}` : "新建资源"}</span><h2>{preview ? "阅读预览" : selected ? "编辑内容" : "录入内容"}</h2></div><div className={shared.actions}>{selected ? <button type="button" className={shared.iconButton} disabled={busy} aria-label="重新读取当前资料" onClick={() => void select(selected.resource.resource_id)}><RefreshCw size={13} aria-hidden /></button> : null}<div className={styles.mode}><button type="button" aria-pressed={!preview} disabled={busy} onClick={() => setPreview(false)}><Pencil size={13} aria-hidden />内容</button><button type="button" aria-pressed={preview} disabled={busy} onClick={() => setPreview(true)}><Eye size={13} aria-hidden />预览</button></div></div></header>
        {!editable ? <p className={styles.notice}>这份内容正在学习端展示。需要修改时，请先下架。
          <button type="button" className={shared.quiet} disabled={busy || dirty} onClick={() => void syncIndex()}><RefreshCw size={13} aria-hidden />{busy ? "正在处理…" : "同步检索索引"}</button>
        </p> : null}
        <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
          <div className={styles.editorBody}>{preview ? <ResourcePreview value={input} /> : <ResourceEditor value={input} options={options} disabled={busy || loading || !editable || !options} onChange={setInput} onError={setError} />}</div>
          <footer className={styles.editorFooter}><div><span>{dirty ? "有未保存的修改" : selected ? `${selected.saved_count} 份个人保存` : "保存后可发布"}</span><small>{selected ? `最近维护：${selected.updated_by === "system" ? "初始收录" : selected.updated_by} · ${date(selected.updated_at)}` : "先保存草稿，再发布"}</small></div><div className={shared.actions}>{editable ? <button type="submit" className={shared.quiet} disabled={busy || !dirty || !options}><Save size={14} aria-hidden />{busy ? "正在处理…" : "保存草稿"}</button> : null}{selected ? <button type="button" className={selected.state === "published" ? shared.quiet : shared.button} disabled={busy || dirty} onClick={() => void changeState(selected.state === "published" ? "withdraw" : "publish")}><Send size={14} aria-hidden />{busy ? "正在处理…" : selected.state === "published" ? "下架资源" : "发布资源"}</button> : null}</div></footer>
        </form>
      </section>
    </div>
  </section>;
}
