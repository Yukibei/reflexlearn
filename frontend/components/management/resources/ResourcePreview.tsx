"use client";

import { ExternalLink } from "lucide-react";
import SpaceMarkdown from "@/components/spaces/detail/SpaceMarkdown";
import { isInternal, RESOURCE_KINDS, type CatalogInput } from "@/lib/management/resources";
import styles from "./Resources.module.css";

export function ResourcePreview({ value }: { value: CatalogInput }) {
  const internal = isInternal(value.type);
  const href = /^https?:\/\//i.test(value.href) ? value.href : "";
  return <article className={styles.preview}>
    <div className={styles.previewMeta}><span>{RESOURCE_KINDS[value.type]}</span><span>{value.level}</span>{value.estimated_minutes ? <span>约 {value.estimated_minutes} 分钟</span> : null}</div>
    <h2>{value.title || "资料标题"}</h2>
    <p className={styles.byline}>{value.author || "作者 / 来源待填写"}{value.language ? ` · ${value.language}` : ""}</p>
    {value.source_published_at ? <p className={styles.byline}>原始发表：{value.source_published_at}</p> : null}
    {value.course_title ? <p className={styles.byline}>{value.course_title}{value.chapter_title ? ` · ${value.chapter_title}` : " · 课程入口"}</p> : null}
    {value.access_note ? <p className={styles.summary}>访问说明 · {value.access_note}</p> : null}
    {value.version_note ? <p className={styles.summary}>{value.version_note}</p> : null}
    <p className={styles.summary}>{value.summary || "填写简介，让学习者知道这份资料能帮助他解决什么问题。"}</p>
    {value.tags.length ? <div className={styles.tags}>{value.tags.map((tag, index) => <span key={`${tag}-${index}`}>{tag}</span>)}</div> : null}
    {internal ? value.content ? <SpaceMarkdown content={value.content} /> : <div className={styles.noContent}>正文将在这里呈现。</div> : <div className={styles.source}><span>原始来源</span><p>{value.href || "填写具体文章、课程或视频链接"}</p>{href ? <a href={href} target="_blank" rel="noopener noreferrer">打开来源<ExternalLink size={13} aria-hidden /></a> : null}</div>}
  </article>;
}
