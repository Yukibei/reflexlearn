"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, BookOpen, ChevronRight, Search } from "lucide-react";
import { useAuthSession } from "@/lib/authContext";
import { getTutorials, TUTORIAL_SITES, type TutorialPage } from "@/lib/resources/tutorials";
import { ResourceSelect } from "../library/ResourceSelect";
import styles from "./TutorialLibrary.module.css";

export function TutorialLibrary({ initialCourse = "" }: { initialCourse?: string }) {
  const { auth } = useAuthSession();
  const [source, setSource] = useState("all");
  const [course, setCourse] = useState(initialCourse);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<TutorialPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(""); setData(null);
    getTutorials(auth.access_token, source, course, search, page, controller.signal)
      .then((next) => { if (!controller.signal.aborted) setData(next); })
      .catch((cause: unknown) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "教程目录读取失败"); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [auth.access_token, source, course, search, page, revision]);
  const selectCourse = (value: string) => { setCourse(value === "all" ? "" : value); setPage(1); setSearch(""); setQuery(""); };
  const changePage = (value: number) => {
    setPage(value);
    list.current?.scrollIntoView({ behavior: "instant", block: "start" });
  };
  const selected = data?.courses.find((item) => item.course_id === course);
  const totalChapters = data?.courses.reduce((sum, item) => sum + item.chapters, 0) ?? 0;
  return <section className={styles.page}>
    <header className={styles.header}><div><p className={styles.kicker}><BookOpen size={14} /> 按教程，循序学习</p><h1>教程目录</h1><p>看清一套教程的章节关系，再把需要的内容加入学习路线。</p></div><Link className={styles.quiet} href="/resources"><ArrowLeft size={14} />返回资源库</Link></header>
    <div className={styles.toolbar}><ResourceSelect compact label="选择教程来源" value={source} options={[{ value: "all", label: "全部作者网站" }, ...TUTORIAL_SITES]} onChange={(value) => { setSource(value); selectCourse("all"); }} /><span>{loading ? "正在加载" : `${data?.courses.length ?? 0} 套教程 · ${totalChapters} 个已发布章节`}</span><form className={styles.search} onSubmit={(event) => { event.preventDefault(); setSearch(query.trim()); setPage(1); }}><Search size={15} /><input value={query} maxLength={120} aria-label="搜索教程章节" onChange={(event) => setQuery(event.target.value)} placeholder="在当前教程中搜索章节" /><button type="submit">搜索</button></form></div>
    {error ? <p className={styles.message} role="alert">{error}<button type="button" className={styles.quiet} onClick={() => setRevision((value) => value + 1)}>重新读取</button></p> : null}
    <div className={styles.layout}>
      <aside className={styles.sidebar} aria-label="选择教程"><div className={styles.sidebarHead}><h2>教程索引</h2><span>{loading ? "—" : data?.courses.length ?? 0}</span></div><nav className={styles.courseList} aria-label="教程列表"><button type="button" aria-pressed={!course} onClick={() => selectCourse("all")}><span>浏览全部教程<small>按来源与教程分类阅读</small></span><ChevronRight size={14} /></button>{data?.courses.map((item) => <button type="button" key={item.course_id} aria-pressed={item.course_id === course} onClick={() => selectCourse(item.course_id)}><span>{item.title}<small>{TUTORIAL_SITES.find((site) => site.value === item.source)?.label} · {item.chapters} 章</small></span><ChevronRight size={14} /></button>)}</nav></aside>
      <div className={styles.mobileSelect}><ResourceSelect label="选择教程" value={course || "all"} options={[{ value: "all", label: "浏览全部教程" }, ...(data?.courses.map((item) => ({ value: item.course_id, label: `${item.title} · ${item.chapters} 章` })) ?? [])]} onChange={selectCourse} /></div>
      <section className={styles.chapters} ref={list} aria-busy={loading}><div className={styles.sectionHead}><div><p>{selected ? TUTORIAL_SITES.find((site) => site.value === selected.source)?.label : "公开教程合集"}</p><h2>{selected?.title || (course ? "所选教程" : "从目录找到下一章")}</h2><span>{search ? `搜索「${search}」 · ` : ""}{loading ? "正在加载章节…" : `${data?.total ?? 0} 个章节`}</span></div><BookOpen size={24} strokeWidth={1.3} /></div>
        {loading ? <div className={styles.empty}>正在读取章节目录…</div> : !data || data.chapters.length === 0 ? <div className={styles.empty}><h3>{error ? "目录暂时无法读取" : "暂未找到已发布章节"}</h3><p>{course ? "试试其他教程或关键词，尚未发布的章节不会出现在这里。" : "完成公开目录核对并发布后，就能在这里按教程浏览。"}</p></div> : <ol className={styles.chapterList} start={(page - 1) * data.page_size + 1}>{data.chapters.map((item, index) => <li key={`${item.source}:${item.href}`}><span className={styles.number}>{String((page - 1) * data.page_size + index + 1).padStart(2, "0")}</span><div><p className={styles.breadcrumb}>{item.path.slice(0, -1).join(" / ") || TUTORIAL_SITES.find((site) => site.value === item.source)?.label}</p><h3><Link href={`/resources/catalog/${encodeURIComponent(item.resource_id)}`}>{item.title}</Link></h3><div className={styles.chapterActions}><Link href={`/resources/catalog/${encodeURIComponent(item.resource_id)}`}>介绍与保存 <ChevronRight size={13} /></Link><a href={item.href} target="_blank" rel="noreferrer">原站阅读 <ArrowUpRight size={13} /></a></div></div></li>)}</ol>}
        {data && data.total > 0 ? <div className={styles.pagination}><span>第 {page} / {Math.max(1, Math.ceil(data.total / data.page_size))} 页 · 每页最多 {data.page_size} 章</span><div><button type="button" className={styles.quiet} disabled={loading || page <= 1} onClick={() => changePage(page - 1)}>上一页</button><button type="button" className={styles.quiet} disabled={loading || page * data.page_size >= data.total} onClick={() => changePage(page + 1)}>下一页</button></div></div> : null}
      </section>
    </div>
    <p className={styles.footer}>目录与来源关系保留在本站，文章与代码示例在作者网站阅读。保存章节后，可以在个人资源中关联学习节点。</p>
  </section>;
}
