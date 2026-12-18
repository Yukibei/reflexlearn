"use client";

import { useState } from "react";
import Link from "next/link";
import { BookmarkCheck, BookmarkPlus, ExternalLink } from "lucide-react";

import { saveCandidate, type ResourceCandidate } from "@/lib/resourceDiscoveryApi";
import { resourceFacts } from "@/lib/resources/discoveryFilters";
import { isExternalHref, viewForResource } from "../resourceView";

interface ResourceCandidatesProps {
  candidates: ResourceCandidate[];
  token: string;
  onSaved?: () => void;
}

type SaveState = "idle" | "saving" | "saved" | "error";

export function ResourceCandidates({ candidates, token, onSaved }: ResourceCandidatesProps) {
  const [states, setStates] = useState<Record<string, SaveState>>({});

  if (candidates.length === 0) return null;

  const save = async (candidate: ResourceCandidate) => {
    setStates((prev) => ({ ...prev, [candidate.resource_id]: "saving" }));
    try {
      await saveCandidate(token, candidate);
      setStates((prev) => ({ ...prev, [candidate.resource_id]: "saved" }));
      onSaved?.();
    } catch {
      setStates((prev) => ({ ...prev, [candidate.resource_id]: "error" }));
    }
  };

  return (
    <section className="space-y-4">
      <div>
        <p className="ws-eyebrow">
          候选资源
        </p>
        <h2 className="mt-2 text-xl font-medium text-[var(--ws-ink)]">发现到的候选资源</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          核对具体课程、文档或视频后保存，随后可以关联到学习节点。
        </p>
      </div>
        <div className="grid gap-3 lg:grid-cols-3">
        {candidates.map((item) => {
          const view = viewForResource(item.type);
          const Icon = view.icon;
          const state = states[item.resource_id] ?? "idle";
          return (
            <article key={item.resource_id} className="ws-dashboard-card flex flex-col rounded-3xl p-4">
              <div className="flex items-start justify-between gap-3">
                <span className={`flex h-9 w-9 items-center justify-center ${view.tone}`}>
                  <Icon size={16} aria-hidden />
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                  {item.discovery_source === "catalog" ? "精选目录" : "在线搜索"}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                <span>{item.source_label}</span>
                <span>{item.provider}</span>
                <span>{item.estimated_minutes ? `${item.estimated_minutes} 分钟` : "时长未标注"}</span>
              </div>
              <h3 className="mt-2 text-sm font-medium leading-6 text-[var(--ws-ink)]">
                {item.title}
              </h3>
              <p className="mt-1 text-xs leading-5 text-slate-500">{resourceFacts(item)}</p>
              {item.course_title ? <p className="mt-1 text-xs leading-5 text-slate-600">课程 · {item.course_title}{item.chapter_title ? ` / ${item.chapter_title}` : ""}</p> : null}
              {item.access_note ? <p className="mt-1 text-xs leading-5 text-slate-500">{item.access_note}</p> : null}
              <p className="mt-2 line-clamp-3 text-xs leading-5 text-slate-600">{item.reason}</p>
              <div className="mt-auto flex flex-wrap items-center gap-3 pt-4">
                <SaveButton state={state} onClick={() => save(item)} />
                {item.catalog_id ? <Link href={`/resources/catalog/${encodeURIComponent(item.catalog_id)}`} className="text-sm text-[var(--ws-ink)]">查看资料</Link> : null}
                {isExternalHref(item.href) ? (
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ws-accent)] hover:text-[var(--ws-ink)]"
                  >
                    打开来源
                    <ExternalLink size={14} aria-hidden />
                  </a>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function SaveButton({ state, onClick }: { state: SaveState; onClick: () => void }) {
  if (state === "saved") {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ws-accent)]">
        <BookmarkCheck size={15} aria-hidden />
        已入资源库
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={state === "saving"}
      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#303030] px-3.5 text-sm font-medium text-white transition hover:bg-[#4a4a4a] disabled:opacity-50"
    >
      <BookmarkPlus size={15} aria-hidden />
      {state === "saving" ? "保存中…" : state === "error" ? "重试保存" : "保存到资源库"}
    </button>
  );
}
