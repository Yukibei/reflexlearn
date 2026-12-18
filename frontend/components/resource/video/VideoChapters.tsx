"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, ListVideo, Play } from "lucide-react";
import { useAuthSession } from "@/lib/authContext";
import { getVideoCourse, type VideoChapter, type VideoCourse, type VideoReference } from "@/lib/resources/videoApi";
import styles from "./VideoChapters.module.css";

export function VideoChapters({ bvid, current, onSelect }: {
  bvid: string;
  current: VideoReference;
  onSelect: (chapter: VideoChapter, course: VideoCourse) => void;
}) {
  const { auth } = useAuthSession();
  const [course, setCourse] = useState<VideoCourse | null>(null);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => { setError(true); controller.abort(); }, 12000);
    setCourse(null); setError(false); setQuery("");
    getVideoCourse(auth.access_token, bvid, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setCourse(result); })
      .catch(() => { if (!controller.signal.aborted) setError(true); })
      .finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); controller.abort(); };
  }, [auth.access_token, bvid, attempt]);
  const href = `https://www.bilibili.com/video/${current.bvid}?p=${current.page}`;
  if (error) return <div className={styles.notice} role="status">暂时无法读取课程目录，仍可尝试播放。<button type="button" onClick={() => setAttempt((value) => value + 1)}>重试目录</button><a href={href} target="_blank" rel="noreferrer">在原平台查看 <ArrowUpRight size={13} aria-hidden /></a></div>;
  if (!course) return <p className={styles.notice} role="status">正在读取课程目录…</p>;
  const selected = course.chapters.find((chapter) => chapter.bvid === current.bvid && chapter.page === current.page);
  if (course.chapters.length <= 1) return <p className={styles.notice}>当前视频{selected?.title ? ` · ${selected.title}` : ""}<a href={href} target="_blank" rel="noreferrer">前往原平台 <ArrowUpRight size={13} aria-hidden /></a></p>;
  const chapters = course.chapters.filter((chapter) => chapter.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <section className={styles.directory} aria-label="课程章节目录">
    <header><div><ListVideo size={16} aria-hidden /><span>{course.kind === "collection" ? "课程合集" : "整套课程"}</span><b>{course.chapters.length} 节</b></div><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="查找本节知识点" aria-label="搜索课程章节" /></header>
    <p className={styles.courseTitle}>{course.title}</p>
    {selected ? <p className={styles.current}>当前章节 · {selected.title}</p> : null}
    <ol className={styles.chapters}>
      {chapters.map((chapter) => {
        const active = chapter.bvid === current.bvid && chapter.page === current.page;
        const index = course.chapters.indexOf(chapter) + 1;
        return <li key={`${chapter.bvid}:${chapter.page}:${chapter.cid}`}><button type="button" aria-current={active ? "true" : undefined} onClick={() => onSelect(chapter, course)}>
          <span className={styles.number}>{active ? <Play size={13} aria-hidden /> : String(index).padStart(2, "0")}</span><span>{chapter.title}</span>
          {chapter.duration_seconds ? <small>{Math.ceil(chapter.duration_seconds / 60)} 分钟</small> : null}
        </button></li>;
      })}
    </ol>
    {!chapters.length ? <p className={styles.notice}>目录中没有匹配的章节，换个关键词试试。</p> : null}
    <p className={styles.notice}>切换章节只改变播放内容，不会自动保存或标记完成。<a href={href} target="_blank" rel="noreferrer">打开当前章节 <ArrowUpRight size={13} aria-hidden /></a></p>
  </section>;
}
