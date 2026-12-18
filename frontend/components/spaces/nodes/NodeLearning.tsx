"use client";

import { useState } from "react";
import { resourceMeta } from "@/components/workspace";
import type { SpacePathStep, SpaceResource } from "@/lib/types";
import { SpaceResourceRow } from "../detail/SpaceResourceRow";
import { NodeMaterialForm } from "./NodeMaterialForm";
import { NodeDiscovery } from "./NodeDiscovery";
import { NodeFeedback } from "./NodeFeedback";
import { NodeOutline } from "./NodeOutline";

interface Props {
  step: SpacePathStep;
  resources: SpaceResource[];
  goal: string;
  token: string;
  onChanged: () => void;
}

export function NodeLearning({ step, resources, goal, token, onChanged }: Props) {
  const [expanded, setExpanded] = useState(false);
  return (
    <details data-learning className="mt-4 min-w-0 border-t border-[var(--ws-line)] pt-3">
      <summary className="cursor-pointer text-sm font-medium text-[var(--ws-accent)]">
        学习资料与反馈{step.resources.length ? ` · ${step.resources.length} 份` : ""}
      </summary>
      <div className="mt-3 min-w-0">
        <div className="min-w-0 divide-y divide-[var(--ws-line)] rounded-2xl bg-white/30">
          {step.resources.length ? step.resources.map((resource) => (
            <SpaceResourceRow key={resource.resource_id} resource={resource} context="step" onChanged={onChanged} />
          )) : (
            <p className="px-3 py-4 text-xs leading-5 text-[#747474]">暂无关联资料{step.resource_type && `，建议添加${resourceMeta(step.resource_type).label}`}</p>
          )}
        </div>
        {step.item_id ? <>
          <NodeOutline step={step} token={token} onChanged={onChanged} />
          <details onToggle={(event) => setExpanded(event.currentTarget.open)} className="mt-3 text-sm">
            <summary className="cursor-pointer py-2 text-[var(--ws-accent)]">推荐资料</summary>
            <NodeDiscovery key={step.item_id} itemId={step.item_id} goal={goal} concept={step.concept} token={token} autoDiscover={expanded} onChanged={onChanged} />
          </details>
          <NodeMaterialForm itemId={step.item_id} token={token} resources={resources.filter((resource) => !step.resources.some((linked) => linked.resource_id === resource.resource_id))} onChanged={onChanged} />
          <NodeFeedback key={`${step.item_id}-${step.mastery_status}`} step={step} token={token} onChanged={onChanged} />
        </> : null}
      </div>
    </details>
  );
}
