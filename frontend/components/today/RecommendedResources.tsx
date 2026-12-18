import Link from "next/link";
import {
  ArrowUpRight,
  BookOpenText,
  ClipboardCheck,
  FileText,
  PlaySquare,
  type LucideIcon,
} from "lucide-react";

import type { TodayResource } from "./types";

const RESOURCE_TYPES: Record<TodayResource["type"], { icon: LucideIcon; label: string }> = {
  external_video: { icon: PlaySquare, label: "视频" },
  ai_document: { icon: FileText, label: "文档" },
  quiz: { icon: ClipboardCheck, label: "练习" },
  official_doc: { icon: BookOpenText, label: "官方文档" },
  oer: { icon: BookOpenText, label: "延伸阅读" },
  user_upload: { icon: FileText, label: "个人资料" },
};

type RecommendedResourcesProps = {
  resources: TodayResource[];
  allHref: string;
  total: number;
};

function isExternalHref(href: string): boolean {
  return href.startsWith("http://") || href.startsWith("https://");
}

function resolveResourceHref(resource: TodayResource): string {
  if (resource.href === "/resources" && !resource.id.startsWith("fallback-")) {
    return `/resources/${encodeURIComponent(resource.id)}`;
  }
  return resource.href;
}

function ResourceRow({ resource }: { resource: TodayResource }) {
  const { icon: Icon, label: type } = RESOURCE_TYPES[resource.type];
  const href = resolveResourceHref(resource);
  const label = `${type} · ${resource.title}`;
  const className =
    "group flex min-h-14 items-center gap-2 rounded-xl px-1 text-sm transition-colors hover:bg-white/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#303030]/30";
  const content = (
    <>
      <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-transform group-hover:-translate-y-0.5 ${
        resource.type === "quiz" ? "bg-[#303030] text-white" : "bg-[#ffd85f] text-[#303030]"
      }`} aria-hidden>
        <Icon size={16} />
      </span>
      <span className="min-w-0 flex-1 line-clamp-2 leading-5 [overflow-wrap:anywhere]">{resource.title}</span>
      {resource.estimatedMinutes !== null && (
        <span className="shrink-0 text-xs tabular-nums text-[#626262]">{resource.estimatedMinutes} 分钟</span>
      )}
    </>
  );
  const duration = resource.estimatedMinutes ? `，${resource.estimatedMinutes} 分钟` : "";
  const props = { href, className, title: label, "aria-label": label + duration };
  return isExternalHref(href)
    ? <a {...props} target="_blank" rel="noreferrer">{content}</a>
    : <Link {...props}>{content}</Link>;
}

export function RecommendedResources({ resources, allHref, total }: RecommendedResourcesProps) {
  return (
    <section className="ws-dashboard-card flex h-[320px] min-h-0 flex-col overflow-hidden p-5 lg:h-full">
      <header className="flex h-8 shrink-0 items-center justify-between gap-3">
        <h2 className="text-lg font-medium text-[#303030]">学习资源</h2>
        {total > 0 && (
          <Link
            href={allHref}
            aria-label={`查看全部 ${total} 份资源`}
            className="inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 text-xs text-[#525252] transition-colors hover:bg-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#303030]/25"
          >
            查看全部 <ArrowUpRight size={14} aria-hidden />
          </Link>
        )}
      </header>
      {resources.length ? (
        <ol className="ws-scroll ws-dashboard-scroll mt-3 grid min-h-0 flex-1 auto-rows-max gap-x-5 sm:grid-cols-2">
          {resources.map((resource) => (
            <li key={resource.id} className="min-w-0 border-t border-[#898989]/15">
              <ResourceRow resource={resource} />
            </li>
          ))}
        </ol>
      ) : (
        <Link href={allHref} className="m-auto rounded-full bg-[#ffd85f] px-4 py-2 text-sm">查看目标与资料</Link>
      )}
    </section>
  );
}
