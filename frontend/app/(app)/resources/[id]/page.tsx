"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink, FileQuestion, FolderOpen, NotebookPen } from "lucide-react";

import { ResourceStudyActions } from "@/components/resource/ResourceStudyActions";
import { ResourceNote } from "@/components/resource/library/ResourceNote";
import { PinToPathPanel } from "@/components/resource/library/PinToPathPanel";
import { ResourceEmbed } from "@/components/resource/ResourceEmbed";
import { LessonContent } from "@/components/resource/curriculum/LessonContent";
import { isExternalHref, viewForResource } from "@/components/resource/resourceView";
import { EmptyState, Tag } from "@/components/workspace";
import { getErrorMessage } from "@/lib/apiClient";
import { useAuthSession } from "@/lib/authContext";
import {
  getResourceDetail,
  type ResourceDetail,
  type StudyStatus,
} from "@/lib/resourceDetailApi";

const STATUS_STAMP: Record<StudyStatus, { label: string; className: string }> = {
  unread: { label: "未开始", className: "text-slate-400" },
  in_progress: { label: "学习中", className: "text-[var(--ws-ink)]" },
  done: { label: "已完成", className: "text-[var(--ws-accent)]" },
  reviewed: { label: "已复盘", className: "text-[var(--ws-accent)]" },
};

export default function ResourceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { auth } = useAuthSession();
  const [detail, setDetail] = useState<ResourceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setDetail(null);
    setError("");
    getResourceDetail(auth.access_token, id)
      .then((data) => {
        if (!cancelled) setDetail(data);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(getErrorMessage(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, auth.access_token, auth.user.user_id]);

  if (loading) {
    return (
      <section className="ws-page mx-auto w-full max-w-4xl">
        <div className="ws-skeleton h-8 w-40" />
        <div className="ws-skeleton h-64" />
        <div className="ws-skeleton h-40" />
      </section>
    );
  }

  if (error || !detail) {
    return (
      <section className="ws-page mx-auto w-full max-w-4xl">
        <BackLink />
        <EmptyState
          icon={FileQuestion}
          title="无法打开这份资源"
          description={error || "这份资源暂时不可访问。"}
        />
      </section>
    );
  }

  const { resource } = detail;
  const view = viewForResource(resource.type);
  const Icon = view.icon;
  const stamp = STATUS_STAMP[detail.study_status] ?? STATUS_STAMP.unread;

  return (
    <section className="ws-page mx-auto max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3"><BackLink /><Link className="inline-flex items-center gap-2 text-xs text-[var(--ws-ink)]" href={`/mistakes?create=1&resource=${encodeURIComponent(id)}&topic=${encodeURIComponent(detail.concept || resource.title)}`}><NotebookPen size={14} aria-hidden />记录学习中的错题</Link></div>

      <header className="ws-card ws-rise p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <span className={`ws-stamp ${stamp.className}`}>{stamp.label}</span>
          <div className="text-right">
            <p className="ws-eyebrow">学习资料</p>
            <p className="mt-0.5 text-base font-medium text-[var(--ws-ink)]">
              {view.label}
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-start gap-4">
          <span className={`flex h-11 w-11 shrink-0 items-center justify-center ${view.tone}`}>
            <Icon size={19} aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <span>{resource.source_label || view.label}</span>
              {resource.provider ? <span>{resource.provider}</span> : null}
              <span>{resource.estimated_minutes ? `${resource.estimated_minutes} 分钟` : "时长待估"}</span>
              {resource.author ? <span>{resource.author}</span> : null}
              {resource.language ? <span>{resource.language}</span> : null}
            </div>
            <h1 className="ws-serif mt-2 text-3xl leading-tight text-[var(--ws-ink)]">
              {resource.title || view.label}
            </h1>
          </div>
        </div>

        {resource.reason || resource.summary ? (
          <p className="mt-5 border-t border-dashed border-[var(--ws-line-strong)] pt-4 text-sm leading-6 text-slate-600">
            <span className="mr-2 text-xs text-[#898989]">{resource.reason ? "推荐说明" : "资料简介"}</span>
            {resource.reason || resource.summary}
          </p>
        ) : null}

        {isExternalHref(resource.href) ? (
          <div className="mt-5">
            <a href={resource.href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full bg-[#303030] px-5 py-3 text-sm font-medium text-white transition duration-200 hover:bg-[#454545]">
              {resource.type === "external_video" ? "前往原平台观看" : "前往原平台阅读"} <ExternalLink size={14} aria-hidden />
            </a>
            <p className="mt-2 text-xs leading-6 text-[#747474]">保留原作者出处。学习后可在本站记录笔记和反馈。</p>
          </div>
        ) : null}

        {detail.can_edit ? <><div className="mt-5">
          <ResourceStudyActions
            token={auth.access_token}
            resourceId={resource.resource_id}
            status={detail.study_status}
            onChanged={(status) => setDetail({ ...detail, study_status: status })}
          />
        </div>
        <div className="mt-4">
          <PinToPathPanel key={resource.resource_id} token={auth.access_token} resourceId={resource.resource_id} />
        </div></> : <p className="mt-4 text-sm text-[#747474]">这是共享资料，当前可阅读原始内容。</p>}
        {detail.degraded.length > 0 ? (
          <div className="mt-4">
            <Tag tone="warning">部分记录同步中</Tag>
          </div>
        ) : null}
      </header>

      {detail.knowledge_doc_id ? <Link href={`/knowledge?document=${encodeURIComponent(detail.knowledge_doc_id)}`} className="inline-flex items-center gap-2 text-sm text-[#747474] hover:text-[#303030]"><ArrowLeft size={14} aria-hidden />返回知识库源资料与笔记</Link> : null}

      <ResourceEmbed type={resource.type} embedUrl={resource.embed_url} title={resource.title} />

      <div className="grid gap-4 sm:grid-cols-2">
        <RelatedCard
          icon={FolderOpen}
          label="资料创建目标"
          value={detail.goal_title || "资源库独立资料，可关联多个节点"}
          href={detail.goal_id ? `/spaces/${detail.goal_id}` : undefined}
        />
        <RelatedCard
          icon={NotebookPen}
          label="同概念待复盘错题"
          value={
            detail.related_open_mistakes > 0
              ? `${detail.related_open_mistakes} 条同知识点错题待复盘`
              : "暂无相关错题"
          }
          href={detail.related_open_mistakes > 0 ? `/mistakes?topic=${encodeURIComponent(detail.concept || "")}` : undefined}
        />
      </div>

      {detail.content ? (
        <article className="ws-card ws-rise p-6" style={{ animationDelay: "120ms" }}>
          <h2 className="text-xl font-medium text-[#303030]">学习正文</h2>
          <div className="mt-3"><LessonContent content={detail.content} /></div>
        </article>
      ) : null}

      {detail.can_edit ? <ResourceNote key={`${resource.resource_id}:${auth.user.user_id}`} token={auth.access_token} resourceId={resource.resource_id} initialNote={resource.learning_note || ""} /> : null}

    </section>
  );
}

function BackLink() {
  return (
    <Link
      href="/resources?view=mine"
      className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-[var(--ws-ink)]"
    >
      <ArrowLeft size={14} aria-hidden /> 返回资源库
    </Link>
  );
}

function RelatedCard({
  icon: Icon,
  label,
  value,
  href,
}: {
  icon: typeof FolderOpen;
  label: string;
  value: string;
  href?: string;
}) {
  const body = (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e3e5e6] text-[var(--ws-ink)]">
        <Icon size={16} aria-hidden />
      </span>
      <div>
        <p className="text-xs text-slate-500">{label}</p>
        <p className="mt-1 text-sm font-medium leading-6 text-[var(--ws-ink)]">{value}</p>
      </div>
    </div>
  );
  if (href) {
    return (
      <Link
        href={href}
        className="ws-dashboard-card rounded-2xl p-4 transition-colors hover:bg-white/80"
      >
        {body}
      </Link>
    );
  }
  return <div className="ws-dashboard-card rounded-2xl p-4">{body}</div>;
}
