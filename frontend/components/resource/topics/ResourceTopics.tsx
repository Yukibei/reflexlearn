"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import type { LibraryEntry, LibraryTopic } from "@/lib/resourceLibraryApi";
import { viewForResource } from "../resourceView";
import { FolderStage } from "./FolderStage";
import type { PaperSelection } from "./PaperAction";
import { groupTopicResources } from "./topicCatalog";
import styles from "./ResourceTopics.module.css";

const FOLDER_PALETTE = ["#d2b36f", "#90afc2", "#a6b79b", "#b4a2bd", "#c79f90", "#98b5b2"];

interface ResourceTopicsProps {
  topics: LibraryTopic[];
  resources: LibraryEntry[];
  loading: boolean;
  selected: string | null;
  onSelect: (topic: string) => void;
}

export function ResourceTopics({ topics, resources, loading, selected, onSelect }: ResourceTopicsProps) {
  const [openTopic, setOpenTopic] = useState<string | null>(null);
  const [selectedPaper, setSelectedPaper] = useState<{ topicId: string; paper: PaperSelection } | null>(null);
  const [colors, setColors] = useState(FOLDER_PALETTE);
  const railRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ previous: false, next: false });
  const groups = useMemo(() => groupTopicResources(topics, resources), [topics, resources]);

  useEffect(() => {
    const palette = [...FOLDER_PALETTE];
    for (let index = palette.length - 1; index > 0; index -= 1) {
      const other = Math.floor(Math.random() * (index + 1));
      [palette[index], palette[other]] = [palette[other], palette[index]];
    }
    setColors(palette);
  }, []);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const update = () => {
      const previous = rail.scrollLeft > 2;
      const next = rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 2;
      setEdges((current) => current.previous === previous && current.next === next
        ? current : { previous, next });
    };
    const observer = new ResizeObserver(update);
    observer.observe(rail);
    rail.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      observer.disconnect();
      rail.removeEventListener("scroll", update);
    };
  }, [groups.length]);

  const scroll = (direction: number) => {
    const rail = railRef.current;
    if (!rail) return;
    rail.scrollBy({
      left: direction * rail.clientWidth * 0.8,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  };

  return (
    <section className={styles.shelf} aria-labelledby="resource-topics-heading" aria-busy={loading}>
      <header className={styles.heading}>
        <div><h2 id="resource-topics-heading">从一个专题开始</h2><p>点击纸张可放大，再点会缩小；从纸张下方打开资料介绍。</p></div>
        <div className={styles.railActions}>
          <span>左右浏览专题</span>
          <button type="button" aria-label="向左浏览专题" aria-controls="resource-topic-rail"
            disabled={!edges.previous} onClick={() => scroll(-1)}><ChevronLeft size={16} aria-hidden /></button>
          <button type="button" aria-label="向右浏览专题" aria-controls="resource-topic-rail"
            disabled={!edges.next} onClick={() => scroll(1)}><ChevronRight size={16} aria-hidden /></button>
        </div>
      </header>
      <div id="resource-topic-rail" ref={railRef} className={styles.folders}
        role="region" aria-label="专题资料夹，支持横向滚动" tabIndex={0}>
        {groups.map(({ topic, items }, index) => (
          <TopicFolder key={topic.topic_id} topic={topic} resources={items} loading={loading}
            color={colors[index % colors.length]}
            selected={selected === topic.topic_id} open={openTopic === topic.topic_id}
            onOpenChange={(next) => setOpenTopic(next ? topic.topic_id : null)}
            onSelect={() => onSelect(topic.topic_id)} selection={selectedPaper?.topicId === topic.topic_id ? selectedPaper.paper : null}
            onPreview={(paper) => setSelectedPaper(paper ? { topicId: topic.topic_id, paper } : null)} />
        ))}
      </div>
    </section>
  );
}

interface TopicFolderProps {
  topic: LibraryTopic;
  resources: LibraryEntry[];
  color: string;
  loading: boolean;
  selected: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: () => void;
  selection: PaperSelection | null;
  onPreview: (paper: PaperSelection | null) => void;
}

function TopicFolder({ topic, resources, color, loading, selected, open, onOpenChange, onSelect, selection, onPreview }: TopicFolderProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(0.82);
  const preview = useMemo(() => resources.slice(0, 3), [resources]);
  const pages = useMemo(() => preview.map((item) => ({
    title: item.title,
    description: viewForResource(item.type).label,
  })), [preview]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSize(Math.min(0.95, Math.max(0.3, (entry.contentRect.width - 32) / 420)));
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  return (
    <article className={styles.topic} aria-label={topic.title}>
      <div ref={stageRef} className={styles.stage} style={{ "--topic-folder-size": size } as CSSProperties}>
        {loading ? <span className={styles.placeholder} aria-hidden /> : resources.length ? (
          <FolderStage label={topic.title} items={pages} color={color} size={size}
            open={open} onOpenChange={onOpenChange} selection={selection}
            onItemClick={(_, index) => {
              const item = preview[index];
              onPreview(item ? { index, title: item.title, href: `/resources/catalog/${encodeURIComponent(item.resource_id)}` } : null);
            }} />
        ) : <p className={styles.empty}>该专题尚未收录资料</p>}
      </div>
      <div className={styles.caption}>
        <h3>{topic.title}</h3>
        <p>{topic.description}</p>
        <button type="button" className={styles.browse} onClick={onSelect} aria-pressed={selected}
          disabled={loading || resources.length === 0} aria-controls="resource-results">
          {loading ? "正在加载" : `查看全部 · ${resources.length} 份资料`}
          <ArrowUpRight size={14} aria-hidden />
        </button>
        <Link className={styles.browse} href={`/resources/topics/${topic.topic_id}`}>专题导学 <ArrowUpRight size={14} aria-hidden /></Link>

      </div>
    </article>
  );
}
