"use client";

import dynamic from "next/dynamic";
import { Check, ChevronDown } from "lucide-react";
import { Tag } from "@/components/workspace";
import type { SpacePathStep, SpaceResource } from "@/lib/types";
import { nextStep, stepRequirements } from "./spaceView";
import { NodeLearning } from "./nodes/NodeLearning";

const SpaceMarkdown = dynamic(() => import("./detail/SpaceMarkdown"));

interface Props {
  steps: SpacePathStep[];
  summary: string;
  resources: SpaceResource[];
  goal: string;
  token: string;
  onChanged: () => void;
}

function StepRequirements({ objective }: { objective: string }) {
  return (
    <dl className="space-y-2.5 text-sm leading-6">
      {stepRequirements(objective).map(({ label, content }, index) => (
        <div key={index} className="grid gap-x-4 sm:grid-cols-[5rem_minmax(0,1fr)]">
          <dt className="text-[#747474]">{label}</dt>
          <dd className="whitespace-pre-wrap [overflow-wrap:anywhere]">{content}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SpacePath({ steps, summary, resources, goal, token, onChanged }: Props) {
  const current = nextStep(steps);

  return (
    <section className="ws-dashboard-card min-w-0 px-4 py-5 sm:px-6 sm:py-6" aria-label="学习路径">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-medium">学习路径</h2>
        {summary && (
          <details className="group/summary min-w-0 open:w-full">
            <summary className="ml-auto flex w-fit cursor-pointer list-none items-center gap-1.5 text-sm text-[#626262] hover:text-[#303030]">
              规划说明 <ChevronDown size={15} aria-hidden className="transition-transform group-open/summary:rotate-180" />
            </summary>
            <div className="mt-3 min-w-0 rounded-2xl bg-white/50 p-4 [overflow-wrap:anywhere]"><SpaceMarkdown content={summary} /></div>
          </details>
        )}
      </div>
      {!steps.length ? (
        <p className="py-12 text-center text-sm text-[#626262]">暂无学习路径</p>
      ) : (
        <ol className="mt-4 divide-y divide-[var(--ws-line)] border-t border-[var(--ws-line)]" aria-label="学习路径节点">
          {steps.map((step) => {
            const done = step.mastery_status === "done";
            const selected = step === current;
            const status = done ? "已完成" : step.mastery_status === "in_progress" ? "学习中" : selected ? "下一步" : "未开始";
            const title = step.concept || step.objective.split("\n")[0] || "学习节点";
            return (
              <li key={step.item_id ?? `${step.sequence}-${step.task_ref}`}>
                <details open={selected} id={step.item_id ? `path-item-${step.item_id}` : undefined} className="group/step scroll-mt-20">
                  <summary className="flex cursor-pointer list-none items-center gap-3 py-5 sm:gap-4 [&::-webkit-details-marker]:hidden">
                    <span aria-hidden className={`flex size-9 shrink-0 items-center justify-center rounded-xl text-sm font-medium tabular-nums ${selected ? "bg-[#ffd85f]" : done ? "bg-[#303030] text-white" : "bg-[#303030]/6"}`}>
                      {done ? <Check size={17} /> : String(step.sequence).padStart(2, "0")}
                    </span>
                    <span className="min-w-0 flex-1 font-medium leading-6 [overflow-wrap:anywhere]">{title}</span>
                    {selected ? <Tag tone="warning">{status}</Tag> : <span className="text-xs text-[#626262]">{status}</span>}
                    <ChevronDown size={17} aria-hidden className="shrink-0 text-[#626262] transition-transform group-open/step:rotate-180" />
                  </summary>
                  <div className="min-w-0 pb-5 sm:pl-[52px]">
                    {step.knowledge_points.length > 0 && (
                      <ul className="mb-4 flex flex-wrap gap-2" aria-label="知识点">
                        {step.knowledge_points.map((point) => <li key={point} className="rounded-lg bg-white/70 px-2.5 py-1 text-sm [overflow-wrap:anywhere]">{point}</li>)}
                      </ul>
                    )}
                    {step.objective && step.objective !== title && <StepRequirements objective={step.objective} />}
                    {step.rationale && (
                      <details className="mt-3 text-sm text-[#626262]">
                        <summary className="cursor-pointer">安排依据</summary>
                        <p className="mt-2 whitespace-pre-wrap leading-6 [overflow-wrap:anywhere]">{step.rationale}</p>
                      </details>
                    )}
                    <NodeLearning step={step} resources={resources} goal={goal} token={token} onChanged={onChanged} />
                  </div>
                </details>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
