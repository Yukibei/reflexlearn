"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Bookmark, Plus, Search } from "lucide-react";
import { getErrorMessage } from "@/lib/apiClient";
import { RESOURCE_SOURCES, matchesSource, type SourceFilter } from "@/lib/resources/discoveryFilters";
import { recommendationStatus } from "@/lib/resourceDiscoveryApi";
import { useAuthSession } from "@/lib/authContext";
import { getLibrary, saveLibraryResource, type LibraryEntry, type LibraryOverview } from "@/lib/resourceLibraryApi";
import { ResourceList } from "./ResourceList";
import { ResourceSelect } from "./ResourceSelect";
import { ResourceCatalogCard } from "./ResourceCatalogCard";
import { UnitList } from "../curriculum/UnitList";
import { ResourceAddForm } from "./ResourceAddForm";
import { ResourceTopics } from "../topics/ResourceTopics";
import { DiscoveryCard } from "../discovery/DiscoveryCard";
import { useResourceDiscovery } from "../discovery/useResourceDiscovery";
import { matchesResourceKind, type ResourceKindFilter } from "../resourceView";
import styles from "./ResourceLibrary.module.css";

type LibraryMode = "discover" | "mine";
type KindFilter = ResourceKindFilter;
const FILTERS: Array<{ value: KindFilter; label: string }> = [
  { value: "all", label: "全部形式" }, { value: "blog", label: "博客与帖子" },
  { value: "course", label: "公开课程" }, { value: "document", label: "文档与讲义" },
  { value: "video", label: "视频" }, { value: "practice", label: "练习与代码" },
];

export function ResourceLibrary({ initialMode = "discover", initialQuery = "" }: { initialMode?: LibraryMode; initialQuery?: string }) {
  const { auth } = useAuthSession();
  const [data, setData] = useState<LibraryOverview | null>(null);
  const [mode, setMode] = useState<LibraryMode>(initialMode);
  const [kind, setKind] = useState<KindFilter>("all");
  const [query, setQuery] = useState(initialQuery);
  const [submittedQuery, setSubmittedQuery] = useState(initialQuery.trim());
  const [source, setSource] = useState<SourceFilter>("all");
  const [topic, setTopic] = useState<string | null>(null);
  const [recommended, setRecommended] = useState(true);
  const resultsRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState("");
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState("");
  const requestId = useRef(0);
  const [playing, setPlaying] = useState("");
  const [shown, setShown] = useState(24);
  useEffect(() => { setShown(24); }, [mode, kind, query, source, topic, recommended, submittedQuery]);
  const personalized = mode === "discover" && recommended && !query.trim() && !topic;
  const rankedMode = mode === "discover" && !topic && Boolean(submittedQuery || personalized);
  const discovery = useResourceDiscovery(submittedQuery, auth.access_token, personalized, rankedMode, kind, source);
  const statusNote = discovery.result ? recommendationStatus(discovery.result) : "";

  const load = useCallback(async () => {
    const current = ++requestId.current;
    setError("");
    try {
      const result = await getLibrary(auth.access_token);
      if (current === requestId.current) setData(result);
    } catch (cause: unknown) {
      if (current === requestId.current) setError(getErrorMessage(cause));
      throw cause;
    } finally { if (current === requestId.current) setLoading(false); }
  }, [auth.access_token, auth.user.user_id]);
  useEffect(() => {
    setData(null); setLoading(true);
    void load().catch(() => undefined);
    return () => { requestId.current += 1; };
  }, [load]);

  const items = mode === "discover" ? data?.catalog ?? [] : data?.items ?? [];
  const visible = useMemo(() => items.filter((item) => {
    const text = [item.title, item.author, item.summary, item.concept, ...item.tags].join(" ").toLowerCase();
    return (!topic || item.topic_id === topic) && matchesResourceKind(item.type, kind)
      && matchesSource(item.source_key, source)
      && (rankedMode ? discovery.items.some((candidate) => candidate.catalog_id === item.catalog_id)
        : !query.trim() || text.includes(query.trim().toLowerCase()));
  }), [items, kind, query, source, topic, discovery.items, rankedMode]);
  const online = discovery.items.filter((item) => matchesSource(item.source_key, source) && item.discovery_source === "live" && matchesResourceKind(item.type, kind)
    && !visible.some((entry) => entry.href === item.href));
  const resultCount = visible.length + online.length;
  const ordered = rankedMode ? discovery.items.filter((item) => visible.some((entry) => entry.catalog_id === item.catalog_id && Boolean(item.catalog_id)) || online.includes(item)) : null;

  const selectTopic = (value: string) => {
    setTopic(value); setKind("all"); setSource("all"); setQuery(""); setSubmittedQuery("");
    requestAnimationFrame(() => resultsRef.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start",
    }));
  };

  const save = async (item: LibraryEntry) => {
    setSaving(item.resource_id); setError(""); setMessage("");
    try {
      const result = await saveLibraryResource(auth.access_token, { catalog_id: item.catalog_id });
      setData((current) => current ? {
        ...current, catalog: current.catalog.map((entry) => entry.resource_id === item.resource_id ? { ...entry, saved_resource_id: result.resource_id } : entry),
      } : current);
      setMessage(result.duplicate ? "这份资料已在你的资源库，可以进入学习页。" : "已保存，可以进入学习页记录笔记和关联节点。");
      try { await load(); }
      catch { setError("资料已保存，资源列表同步失败，请重新读取。"); }
    }
    catch (cause: unknown) { setError(getErrorMessage(cause)); }
    finally { setSaving(""); }
  };

  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <h1>学习资源库</h1>
        <div className={styles.headerActions}><Link href="/resources/courses" className={styles.textLink}>教程目录 <ArrowUpRight size={15} aria-hidden /></Link><Link href="/knowledge" className={styles.textLink}>个人知识库 <ArrowUpRight size={15} aria-hidden /></Link><button type="button" className={styles.primary} aria-expanded={adding} aria-controls="resource-add" onClick={() => setAdding(!adding)}><Plus size={15} aria-hidden /> 添加学习资料</button></div>
      </header>
      {adding ? <ResourceAddForm token={auth.access_token} onClose={() => setAdding(false)} onSaved={async () => { setMode("mine"); setTopic(null); setKind("all"); setSource("all"); setQuery(""); setSubmittedQuery(""); await load(); }} /> : null}
      {mode === "discover" && (loading || data) ? <ResourceTopics topics={data?.topics ?? []} resources={data?.catalog ?? []} loading={loading} selected={topic} onSelect={selectTopic} /> : null}
      {mode === "discover" && data ? <UnitList collapsible units={data.units} allUnits={data.units} topics={data.topics} /> : null}
      <div className={styles.toolbar}>
        <div className={styles.tabs} role="group" aria-label="资源范围">
          <button type="button" aria-pressed={mode === "discover"} onClick={() => { setMode("discover"); setTopic(null); setSource("all"); }}>发现资源 <span>{loading ? "—" : data?.catalog.length ?? 0}</span></button>
          <button type="button" aria-pressed={mode === "mine"} onClick={() => { setMode("mine"); setTopic(null); setSource("all"); }}>我的资源 <span>{loading ? "—" : data?.degraded.length ? "—" : data?.total ?? 0}</span></button>
        </div>
        <form className={styles.search} onSubmit={(event) => { event.preventDefault(); setTopic(null); setPlaying(""); setSubmittedQuery(query.trim()); discovery.refresh(); }}><Search size={16} aria-hidden /><input value={query} maxLength={120} onChange={(event) => { setQuery(event.target.value); setSubmittedQuery(""); }} placeholder="搜索标题、作者或知识点" aria-label="搜索资源" /><button type="submit">{mode === "mine" ? "搜索" : "查找资料"}</button></form>
      </div>
      {mode === "discover" ? <div className={styles.filters} role="group" aria-label="推荐方式">
        <button type="button" aria-pressed={recommended && !topic} onClick={() => { setRecommended(true); setTopic(null); setQuery(""); setSubmittedQuery(""); discovery.refresh(); }}>为我推荐</button>
        <button type="button" aria-pressed={!recommended || Boolean(topic)} onClick={() => { setRecommended(false); setTopic(null); setQuery(""); setSubmittedQuery(""); }}>浏览全部</button>
        {personalized ? <button type="button" disabled={discovery.loading} onClick={discovery.refresh}>更新推荐</button> : null}
      </div> : null}
      <div className={styles.filters} role="group" aria-label="资源形式筛选">{FILTERS.map((item) => <button key={item.value} type="button" aria-pressed={kind === item.value} onClick={() => setKind(item.value)}>{item.label}</button>)}</div>
      <div className={styles.filters} role="group" aria-label="资源来源筛选">{([{ value: "all", label: "全部来源" }, { value: "internal", label: "站内原创" }, { value: "external", label: "外部引用" }] as const).map((item) => <button key={item.value} type="button" aria-pressed={source === item.value} onClick={() => setSource(item.value)}>{item.label}</button>)}<ResourceSelect compact label="选择资源平台" value={source} options={[{ value: "all", label: "不限平台" }, { value: "internal", label: "站内内容" }, { value: "external", label: "全部外部来源" }, ...RESOURCE_SOURCES.filter((item) => item.value !== "internal")]} onChange={(value) => setSource(value as SourceFilter)} /></div>
      {topic ? <p className={styles.hint} role="status">当前专题：{data?.topics.find((item) => item.topic_id === topic)?.title}<button type="button" className={styles.clearTopic} onClick={() => setTopic(null)}>查看所有专题资料</button></p> : null}
      {error ? <p className={styles.message} role="alert">{error}<button type="button" onClick={() => void load().catch(() => undefined)}>重新读取</button></p> : null}
      {message ? <p className={styles.hint} role="status">{message}</p> : null}
      {data?.degraded.length ? <p className={styles.message}>资源目录与个人资料暂时无法同步，请稍后重新读取。</p> : null}
      <div id="resource-results" ref={resultsRef} className={styles.sectionHead}><h2>{mode === "mine" ? "我的资源" : rankedMode ? "推荐资源" : "资源列表"}</h2><span>{loading || discovery.loading ? "正在加载" : `${resultCount} 份资料`}</span></div>
      {discovery.loading ? <p className={styles.hint} role="status">正在整理推荐资料…</p> : null}
      {discovery.error ? <p className={styles.message} role="alert">{discovery.error}<button type="button" onClick={discovery.refresh}>重新搜索</button></p> : null}
      {statusNote ? <p className={styles.hint} role="status">{statusNote}</p> : null}
      {!loading && (!data || (mode === "mine" && data.degraded.length > 0)) ? <div className={styles.empty}><h3>资源暂时无法读取</h3><p>请重新读取，恢复连接后再查看个人学习记录。</p></div> : loading ? <div className={styles.grid}>{[0, 1, 2, 3].map((index) => <div key={index} className={`ws-skeleton ${styles.skeleton}`} />)}</div>
        : resultCount === 0 && !discovery.loading ? <div className={styles.empty}><Bookmark size={16} aria-hidden /><h3>{rankedMode ? "暂无符合条件的推荐资料" : query || topic || source !== "all" || kind !== "all" ? "没有找到符合条件的资料" : "这里等待你的第一份资料"}</h3><p>{rankedMode ? "可以调整知识点，或选择「浏览全部」查看公共目录。" : "试试其他关键词，或先从发现资源中保存一份内容。"}</p></div>
        : mode === "mine" ? <ResourceList resources={visible} />
        : <div className={styles.grid}>
          {!ordered && visible.slice(0, shown).map((item) => <ResourceCatalogCard key={item.resource_id} item={item} saving={saving === item.resource_id} disabled={Boolean(saving) || Boolean(data?.degraded.length)} onSave={() => void save(item)} />)}
          {ordered?.map((item) => {
            const entry = visible.find((resource) => Boolean(item.catalog_id) && resource.catalog_id === item.catalog_id);
            return entry ? <ResourceCatalogCard key={entry.resource_id} item={entry} saving={saving === entry.resource_id} disabled={Boolean(saving) || Boolean(data?.degraded.length)} onSave={() => void save(entry)} />
            : <DiscoveryCard key={item.resource_id} item={item} token={auth.access_token} keyword={submittedQuery}
            playing={playing === item.resource_id} onPlay={() => setPlaying((current) => current === item.resource_id ? "" : item.resource_id)}
            onSaved={() => { void load().catch(() => undefined); }} />;
          })}
        </div>}
      {mode === "discover" && !ordered && visible.length > shown ? <div className={styles.actions}><button type="button" className={styles.secondary} onClick={() => setShown((value) => value + 24)}>继续查看 · 已显示 {Math.min(shown, visible.length)} / {visible.length} 份</button></div> : null}
      <footer className={styles.footer}><Link href="/chat">请导师帮我选资料 <ArrowUpRight size={14} aria-hidden /></Link></footer>
    </section>
  );
}
