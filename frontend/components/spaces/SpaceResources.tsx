"use client";

import { ChevronDown } from "lucide-react";
import { resourceMeta } from "@/components/workspace";
import type { SpaceResource } from "@/lib/types";
import { SpaceResourceRow } from "./detail/SpaceResourceRow";

export function SpaceResources({ resources, total, onChanged }: { resources: SpaceResource[]; total: number; onChanged?: () => void }) {
  const map = new Map<string, SpaceResource[]>();
  for (const resource of resources) {
    const items = map.get(resource.type) ?? [];
    items.push(resource);
    map.set(resource.type, items);
  }
  const groups = [...map.entries()].sort((a, b) => b[1].length - a[1].length);

  return (
    <section id="space-resources" className="ws-dashboard-card min-w-0 scroll-mt-20 space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-medium">学习资源</h2>
        {total > 0 ? <p className="text-xs text-[#747474]">共 {total} 份</p> : null}
      </div>
      {resources.length === 0 ? (
        <div className="py-6 text-center text-sm text-[#626262]">暂无关联资源</div>
      ) : (
        <div className="divide-y divide-[var(--ws-line)] border-t border-[var(--ws-line)]">
          {groups.map(([type, items]) => {
            const meta = resourceMeta(type);
            const Icon = meta.icon;
            return (
              <details key={type} className="group/type min-w-0">
                <summary className="flex cursor-pointer select-none items-center gap-3 py-3.5 [&::-webkit-details-marker]:hidden">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e3e5e6] text-[var(--ws-ink)]"><Icon size={16} aria-hidden /></span>
                  <span className="flex-1 font-medium text-[var(--ws-ink)]">{meta.label}</span>
                  <span className="text-sm tabular-nums text-[#747474]">{items.length}</span>
                  <ChevronDown size={16} aria-hidden className="text-[#747474] transition-transform group-open/type:rotate-180" />
                </summary>
                <div className="divide-y divide-[var(--ws-line)] rounded-2xl bg-white/40">
                  {items.map((resource) => <SpaceResourceRow key={resource.resource_id} resource={resource} context="group" onChanged={onChanged} />)}
                </div>
              </details>
            );
          })}
          {total > resources.length ? <p className="text-xs text-[#747474]">已展示 {resources.length} / {total} 份，更多请查看资源库</p> : null}
        </div>
      )}
    </section>
  );
}
