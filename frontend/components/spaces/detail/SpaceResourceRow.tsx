"use client";

import { useEffect, useId, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { useAuthSession } from "@/lib/authContext";
import { getResourceDetail } from "@/lib/resourceDetailApi";
import { getErrorMessage } from "@/lib/apiClient";
import type { SpaceResource } from "@/lib/types";
import { ResourceEmbed } from "@/components/resource/ResourceEmbed";
import { ResourceStudyActions } from "@/components/resource/ResourceStudyActions";
import { isExternalHref, viewForResource } from "@/components/resource/resourceView";
import type { StudyStatus } from "@/lib/resourceDetailApi";

const SpaceMarkdown = dynamic(() => import("./SpaceMarkdown"), {
  loading: () => <p className="py-3 text-xs text-[#747474]" role="status">正在排版内容…</p>,
});

export function SpaceResourceRow({ resource, context, onChanged }: { resource: SpaceResource; context?: "step" | "group"; onChanged?: () => void }) {
  const { auth } = useAuthSession();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const contentId = useId();
  useEffect(() => {
    if (!open || body !== null) return;
    const ctrl = new AbortController();
    let expired = false;
    let cancelled = false;
    const timer = setTimeout(() => { expired = true; ctrl.abort(); }, 15000);
    setError("");
    void getResourceDetail(auth.access_token, resource.resource_id, ctrl.signal)
      .then((detail) => {
        if (ctrl.signal.aborted) return;
        if (detail.degraded.length) throw new Error("资源正文暂时无法同步，请重试。");
        setBody(detail.content);
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        if (expired) setError("读取正文超时，请重试。");
        else if (!ctrl.signal.aborted) setError(getErrorMessage(cause));
      })
      .finally(() => clearTimeout(timer));
    return () => { cancelled = true; clearTimeout(timer); ctrl.abort(); };
  }, [open, body, retry, auth.access_token, resource.resource_id]);

  const content = resource.type === "code" && body && !body.includes("```")
    ? ["```", body, "```"].join("\n") : body;
  const metadata = [
    context !== "group" && viewForResource(resource.type).label,
    context ? resource.provider || resource.source_label : resource.source_label,
    !context && resource.provider,
    resource.estimated_minutes ? `预计 ${resource.estimated_minutes} 分钟` : !context && "时长待估",
  ].filter(Boolean).join(" · ");

  return (
    <article className="min-w-0 px-4 py-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {context !== "step" && resource.concept ? <p className="text-xs text-[#747474] [overflow-wrap:anywhere]">{resource.concept}</p> : null}
          <h3 className="mt-1 break-words text-sm font-medium leading-6 text-[var(--ws-ink)]">
            <Link href={`/resources/${encodeURIComponent(resource.resource_id)}`} className="underline-offset-4 hover:underline">{resource.title || "学习资源"}</Link>
          </h3>
          {metadata && <p className="mt-1 text-xs text-[#747474] [overflow-wrap:anywhere]">{metadata}</p>}
        </div>
        <Link href={`/resources/${encodeURIComponent(resource.resource_id)}`} className="inline-flex shrink-0 items-center gap-1 py-1 text-xs text-[#747474] hover:text-[#303030]">打开 <ArrowUpRight size={13} aria-hidden /></Link>
      </div>
      {isExternalHref(resource.href) ? <a href={resource.href} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-[var(--ws-accent)] underline underline-offset-4">打开原平台学习 <ArrowUpRight size={12} aria-hidden /></a> : null}
      {resource.type === "external_video" && resource.embed_url ? <div className="mt-3"><ResourceEmbed type={resource.type} embedUrl={resource.embed_url} title={resource.title} /></div> : null}
      <div className={context ? "flex flex-wrap items-start gap-x-5" : undefined}>
        {onChanged && (
          <div className="mt-3 min-w-0">
            <ResourceStudyActions compact={Boolean(context)} token={auth.access_token} resourceId={resource.resource_id}
              status={resource.study_status as StudyStatus} onChanged={onChanged} />
          </div>
        )}
        {resource.has_content ? (
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={open ? contentId : undefined} className="mt-3 inline-flex items-center gap-1.5 rounded-lg py-1.5 text-xs text-[var(--ws-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#77621d]/40">
            {open ? "收起内容" : "预览内容"}<ChevronDown size={13} className={open ? "rotate-180" : ""} aria-hidden />
          </button>
        ) : context ? null : <p className="mt-2 text-xs text-[#747474]">暂无正文预览，可打开资源查看来源和学习操作。</p>}
      </div>
      {resource.has_content && open && (
        <div id={contentId} tabIndex={0} aria-label={`${resource.title}内容预览`} className="ws-scroll ws-dashboard-scroll mt-2 max-h-80 min-w-0 rounded-xl bg-white/40 p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#77621d]/40">
          {error ? <div role="alert" className="text-xs text-rose-700">{error}<button type="button" onClick={() => setRetry((value) => value + 1)} className="ml-3 underline">重试</button></div>
            : content === null ? <p role="status" className="text-xs text-[#747474]">正在读取正文…</p>
            : content ? <SpaceMarkdown content={content} /> : <p className="text-xs text-[#747474]">当前资源没有可预览正文，可打开查看来源。</p>}
        </div>
      )}
    </article>
  );
}
