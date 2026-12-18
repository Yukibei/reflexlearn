"use client";

import { useState, type ReactNode } from "react";
import { Dialog } from "radix-ui";
import { ArrowUpRight, Play, X } from "lucide-react";
import { ResourceEmbed } from "../ResourceEmbed";
import type { ResourceCandidate } from "@/lib/resourceDiscoveryApi";
import { videoPlayerUrl } from "@/lib/resources/videoApi";
import libraryStyles from "../library/ResourceLibrary.module.css";
import styles from "./VideoPreview.module.css";

export function VideoPreview({ item, open, onOpenChange, renderAction, notice }: {
  item: ResourceCandidate;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  renderAction?: (candidate: ResourceCandidate) => ReactNode;
  notice?: string;
}) {
  const [selection, setSelection] = useState<ResourceCandidate | null>(null);
  const current = selection ?? item;
  return <Dialog.Root open={open} onOpenChange={(next) => { if (next) setSelection(null); onOpenChange(next); }}>
    <Dialog.Trigger asChild>
      <button type="button" className={libraryStyles.secondary}><Play size={15} aria-hidden />播放视频</button>
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className={styles.overlay} />
      <Dialog.Content className={styles.window}>
        <header className={styles.header}>
          <div><p>{item.author || item.provider}</p><Dialog.Title className={styles.title}>{item.title}</Dialog.Title></div>
          <Dialog.Close className={styles.close} aria-label="关闭视频，返回资源列表"><X size={18} aria-hidden /></Dialog.Close>
        </header>
        <Dialog.Description className={styles.description}>观看讲解，结合课程目录选择章节。关闭后可继续保存资料和关联学习节点。</Dialog.Description>
        <div className={styles.body}><ResourceEmbed key={item.resource_id} type={item.type} embedUrl={item.embed_url} title={item.title} defaultPlaying onChapterSelect={(chapter, course) => setSelection({
          ...item, catalog_id: "", discovery_source: "live",
          resource_id: `candidate-bilibili-${chapter.bvid}-p${chapter.page}`,
          title: `${course.title} · ${chapter.title}`.slice(0, 200), course_id: `bilibili:${course.bvid}`, course_title: course.title,
          chapter_title: chapter.title, chapter_count: course.chapters.length,
          published_at: item.href.match(/\/video\/(BV[0-9A-Za-z]{10})(?:[/?#]|$)/)?.[1] === chapter.bvid ? item.published_at : "",
          href: `https://www.bilibili.com/video/${chapter.bvid}?p=${chapter.page}`,
          embed_url: videoPlayerUrl(chapter),
          estimated_minutes: chapter.duration_seconds ? Math.ceil(chapter.duration_seconds / 60) : null,
        })} /></div>
        {notice ? <p className={styles.description} role="status">{notice}</p> : null}
        <footer className={styles.footer}>
          <span>播放不会自动标记为完成</span>
          <div className={styles.actions}>{renderAction?.(current)}<a href={current.href} target="_blank" rel="noreferrer">在原平台学习 <ArrowUpRight size={14} aria-hidden /></a></div>
        </footer>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
