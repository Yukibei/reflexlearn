import Link from "next/link";
import { ArrowUpRight, BookOpenText, FolderOpen, Route } from "lucide-react";

import { Tag } from "@/components/workspace";
import type { LearningSpace } from "@/lib/types";
import { progressPercent, statusLabel } from "../spaceView";

export function GoalCard({ goal }: { goal: LearningSpace }) {
  const planned = goal.node_count > 0;
  const complete = planned && goal.done_count === goal.node_count;
  const pct = planned ? progressPercent(goal.done_count / goal.node_count) : 0;
  const next = !planned ? "路径待规划" : complete ? "" : goal.current_node;

  return (
    <Link href={`/spaces/${encodeURIComponent(goal.space_id)}`}
      className="ws-dashboard-card group flex min-w-0 flex-col gap-5 p-5 transition duration-200 hover:-translate-y-0.5 hover:bg-white/85 focus-visible:outline-2 focus-visible:outline-[#77621d] sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <span className={`flex size-10 items-center justify-center rounded-xl ${goal.is_current ? "bg-[#ffd85f]" : "bg-[#303030]/7"}`}>
          <FolderOpen size={20} strokeWidth={1.7} aria-hidden />
        </span>
        <Tag tone={goal.is_current ? "accent" : "neutral"}>{goal.is_current ? "当前主线" : statusLabel(goal.status)}</Tag>
      </div>

      <div className="flex-1 space-y-2">
        <h2 className="text-xl font-medium leading-7 [overflow-wrap:anywhere]">{goal.title}</h2>
        {next && (
          <p className="flex items-start gap-2 text-sm leading-6 text-[#626262]">
            <Route className="mt-1 shrink-0" size={15} aria-hidden />
            <span className="line-clamp-2 [overflow-wrap:anywhere]" title={next}>{planned && <span className="sr-only">当前节点</span>}{next}</span>
          </p>
        )}
      </div>

      {planned && (
        <div>
          <div className="mb-2 flex items-baseline justify-between gap-3 tabular-nums">
            <span className="text-sm text-[#626262]">已完成 {goal.done_count} / {goal.node_count} 节点</span>
            <span className="text-lg font-medium">{pct}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-[#303030]/10" aria-hidden>
            <div className="h-full rounded-full bg-[#ffd85f]" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 border-t border-[var(--ws-line)] pt-4 text-sm">
        <span className="inline-flex items-center gap-2 text-[#626262]">
          <BookOpenText size={16} aria-hidden />{goal.resource_count} 份资源
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium">
          查看目标 <ArrowUpRight size={16} aria-hidden className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </span>
      </div>
    </Link>
  );
}
