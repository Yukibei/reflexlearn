import Link from "next/link";
import { ArrowUpRight, Check, CircleDot, MoveRight } from "lucide-react";

import type { LearningPathNode } from "./types";

type LearningPathPreviewProps = {
  phase: string;
  progress: number;
  nodes: LearningPathNode[];
  recommendation: string;
};

const STATUS_META: Record<LearningPathNode["status"], { label: string; height: string }> = {
  done: { label: "已完成", height: "92%" },
  current: { label: "进行中", height: "68%" },
  next: { label: "下一步", height: "40%" },
};

export function LearningPathPreview({
  phase,
  progress,
  nodes,
  recommendation,
}: LearningPathPreviewProps) {
  const currentIndex = nodes.findIndex((node) => node.status === "current");
  const startIndex = Math.max(0, Math.min(currentIndex - 1, nodes.length - 3));
  const preview = nodes.slice(startIndex, startIndex + 3);
  return (
    <section className="ws-dashboard-card grid h-[390px] min-h-0 grid-rows-[auto_auto_minmax(0,1fr)_auto] gap-3 overflow-hidden p-5 lg:h-full">
      <header className="relative flex items-start justify-center gap-3 text-center">
        <div>
          <p className="text-xs text-[#747474]">学习路径</p>
          <h2 className="mt-1 line-clamp-2 break-words px-7 text-lg font-medium text-[#303030]" title={phase}>{phase}</h2>
        </div>
        <Link
          href="/plan"
          aria-label="打开完整学习路径"
          title="打开完整学习路径"
          className="ws-icon-button absolute right-0 top-0 h-8 w-8"
        >
          <ArrowUpRight size={15} aria-hidden />
        </Link>
      </header>

      <div className="flex items-end justify-center gap-2 text-center">
        <strong className="text-4xl font-medium leading-none tabular-nums text-[#303030]">
          {nodes.length > 0 ? `${progress}%` : "—"}
        </strong>
        <span className="pb-0.5 text-xs leading-4 text-[#747474]">{nodes.length > 0 ? "路线完成比例" : "尚无路线"}<br />按节点计算</span>
      </div>

      {nodes.length > 0 ? (
        <div className="grid min-h-0 grid-cols-3 grid-rows-[minmax(0,1fr)] gap-2" aria-label="节点状态示意，柱高不表示掌握程度">
          {preview.map((node) => {
            const meta = STATUS_META[node.status];
            const Icon = node.status === "done" ? Check : node.status === "current" ? CircleDot : MoveRight;
            return (
              <Link
                key={node.id}
                href={`/plan#path-item-${node.item_id}`}
                aria-label={`查看路径节点：${node.title}`}
                className="group grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_auto_auto] rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#303030]/30"
              >
                <div className="relative min-h-0 overflow-hidden rounded-2xl bg-[#898989]/10">
                  <div
                    className={`absolute inset-x-0 bottom-0 rounded-2xl transition-transform duration-200 group-hover:-translate-y-1 ${
                      node.status === "current" ? "bg-[#ffd85f]" : "bg-[#303030]"
                    }`}
                    style={{ height: meta.height }}
                  />
                  <span className="absolute left-2.5 top-2.5 inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.82] text-[#303030]">
                    <Icon size={14} aria-hidden />
                  </span>
                </div>
                <p className="mt-2 truncate text-center text-xs text-[#747474]">{node.study_status === "not_started" ? "待开始" : meta.label}</p>
                <h3 className="mt-0.5 truncate text-center text-sm font-medium text-[#303030]" title={node.title}>
                  {node.title}
                </h3>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="ws-scroll ws-dashboard-scroll flex min-h-0 items-center justify-center rounded-2xl border border-dashed border-[#898989]/30 px-3 py-2 text-center text-xs leading-5 text-[#747474]">
          <p className="break-words">当前目标尚未生成路线，规划后这里会显示节点条形图。</p>
        </div>
      )}

      <p className="line-clamp-2 break-words text-xs leading-5 text-[#747474]" title={recommendation}>
        {recommendation}
      </p>
    </section>
  );
}
