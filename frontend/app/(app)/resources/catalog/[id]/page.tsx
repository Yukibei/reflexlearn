"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { useAuthSession } from "@/lib/authContext";
import { getErrorMessage } from "@/lib/apiClient";
import { TUTORIAL_SITES } from "@/lib/resources/tutorials";
import { getCatalogDetail, type CatalogDetail } from "@/lib/resourceLibraryApi";
import { isExternalHref, sourceAction, viewForResource } from "@/components/resource/resourceView";
import { LessonContent } from "@/components/resource/curriculum/LessonContent";
import { SaveStudyLink } from "@/components/resource/curriculum/SaveStudyLink";
import styles from "@/components/resource/library/ResourceLibrary.module.css";
import curriculum from "@/components/resource/curriculum/curriculum.module.css";

export default function CatalogDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { auth } = useAuthSession();
  const [detail, setDetail] = useState<CatalogDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setDetail(null); setError("");
    getCatalogDetail(auth.access_token, id, controller.signal).then((result) => {
      if (!controller.signal.aborted) setDetail(result);
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(getErrorMessage(cause));
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, auth.access_token]);

  const resource = detail?.resource;
  const external = resource ? isExternalHref(resource.href) : false;
  const view = resource && viewForResource(resource.type);
  const Icon = view?.icon;
  const course = resource && resource.course_id.startsWith(`${resource.source_key}:`)
    && TUTORIAL_SITES.some((site) => site.value === resource.source_key);
  return (
    <section className={curriculum.page}>
      <Link href="/resources" className={curriculum.breadcrumb}><ArrowLeft size={14} aria-hidden /> 返回资源库</Link>
      {loading ? <div className={`ws-skeleton ${styles.skeleton}`} /> : resource && detail ? <>
        <header className="ws-dashboard-card space-y-5 p-6 [overflow-wrap:anywhere] sm:p-9">
          <div className={styles.sourceRow}>
            {Icon && <span className={styles.icon}><Icon size={18} aria-hidden /></span>}
            <span>{[view?.label, resource.author || resource.provider, resource.level, resource.language,
              resource.estimated_minutes ? `约 ${resource.estimated_minutes} 分钟` : ""].filter(Boolean).join(" · ")}</span>
          </div>
          <h1 className="text-3xl font-medium leading-snug tracking-tight sm:text-4xl">{resource.title}</h1>
          {resource.summary && <p className="text-[17px] leading-8 text-[#505050]">{resource.summary}</p>}
          {resource.tags.length > 0 && (
            <ul aria-label="知识点" className="flex flex-wrap gap-2">
              {resource.tags.map((tag) => <li key={tag} className="rounded-lg bg-white/65 px-3 py-1.5 text-sm">{tag}</li>)}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-4 border-t border-[var(--ws-line)] pt-5">
            {external && <a className={styles.primary} href={resource.href} target="_blank" rel="noreferrer">
              {sourceAction(resource.type)} <ArrowUpRight size={16} aria-hidden />
            </a>}
            {resource.saved_resource_id
              ? <Link className={styles.secondary} href={`/resources/${encodeURIComponent(resource.saved_resource_id)}`}>进入学习页</Link>
              : <SaveStudyLink key={id} token={auth.access_token} catalogId={resource.catalog_id} />}
            <Link className={styles.textLink} href={`/mistakes?create=1&catalog=${encodeURIComponent(resource.catalog_id)}&topic=${encodeURIComponent(resource.concept || resource.title)}`}>记录错题</Link>
          </div>
          {(resource.access_note || resource.published_at || resource.chapter_title || (resource.course_title && resource.course_title !== resource.title)) && (
            <details className="text-sm leading-7 text-[#626262]">
              <summary className="w-fit cursor-pointer">资料信息</summary>
              {resource.course_title && resource.course_title !== resource.title && <p>{resource.course_title}</p>}
              {resource.chapter_title && <p>{resource.chapter_title}</p>}
              {resource.published_at && <p>发布于 {resource.published_at}</p>}
              {resource.access_note && <p>{resource.access_note}</p>}
            </details>
          )}
        </header>
        {detail.content.trim() && <article className={curriculum.reading}><LessonContent content={detail.content} /></article>}
        <section className="ws-dashboard-card p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-5">
            {detail.units.length > 0 && <h2 className="mr-auto text-xl font-medium">关联单元</h2>}
            {course && <Link href={`/resources/courses?course=${encodeURIComponent(resource.course_id)}`} className={styles.textLink}>教程目录 <ArrowUpRight size={15} aria-hidden /></Link>}
            <Link className={styles.textLink} href={`/resources/topics/${resource.topic_id}`}>所属专题 <ArrowUpRight size={15} aria-hidden /></Link>
          </div>
          {detail.units.map((unit) => (
            <Link key={unit.unit_id} className="mt-5 flex items-center justify-between gap-4 border-t border-[var(--ws-line)] pt-5" href={`/resources/units/${unit.unit_id}`}>
              <div><h3 className="text-lg font-medium">{unit.title}</h3>
                {unit.summary && <p className="mt-2 leading-7 text-[#626262]">{unit.summary}</p>}
              </div>
              <ArrowUpRight size={18} className="shrink-0" aria-hidden />
            </Link>
          ))}
        </section>
      </> : null}
      {error ? <p role="alert" className={styles.message}>{error}</p> : null}
    </section>
  );
}
