"use client";

import { Select } from "radix-ui";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import type { TodayOverview } from "@/lib/types";

type TodayGoalSelectProps = {
  goals: TodayOverview["goals"];
  value: string;
  busy: boolean;
  onSelect: (spaceId: string) => void;
};

export function TodayGoalSelect({ goals, value, busy, onSelect }: TodayGoalSelectProps) {
  const title = goals.find((goal) => goal.space_id === value)?.title;
  return (
    <Select.Root value={value} onValueChange={onSelect} disabled={busy}>
      <Select.Trigger
        aria-label="切换学习主线"
        title={title}
        className="flex h-9 w-full min-w-0 items-center gap-2 rounded-full border border-[#d7d7d2] py-0 pl-3 pr-3 text-[10px] leading-5 text-[#303030] transition hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#303030]/30 disabled:opacity-50 sm:text-xs"
        style={{ backgroundImage: "repeating-linear-gradient(-45deg,#e5e5e5 0,#e5e5e5 2px,#f5f5f5 2px,#f5f5f5 10px)" }}
      >
        <span className="min-w-0 flex-1 truncate text-center leading-5"><Select.Value>{title}</Select.Value></span>
        <Select.Icon asChild><ChevronDown size={13} className="shrink-0 text-[#747474]" aria-hidden /></Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          position="popper" sideOffset={7} collisionPadding={12}
          className="z-[80] max-h-[min(320px,var(--radix-select-content-available-height))] w-[var(--radix-select-trigger-width)] min-w-44 overflow-hidden rounded-2xl border border-[#d7d7d2] bg-[#f5f5f3] p-1.5 text-[#303030] shadow-[0_8px_28px_rgb(0_0_0/0.12)]"
        >
          <Select.ScrollUpButton className="flex h-5 items-center justify-center"><ChevronUp size={13} /></Select.ScrollUpButton>
          <Select.Viewport className="space-y-1.5">
            {goals.map((goal) => (
              <Select.Item
                key={goal.space_id} value={goal.space_id} textValue={goal.title}
                title={goal.title}
                className="relative flex h-8 cursor-pointer items-center rounded-lg py-1 pl-3 pr-8 text-xs leading-5 outline-none data-[highlighted]:bg-[#e7e7e2] data-[state=checked]:bg-[#ffd85f]/55"
              >
                <Select.ItemText className="min-w-0 flex-1 truncate">{goal.title}</Select.ItemText>
                <Select.ItemIndicator className="absolute right-3"><Check size={13} /></Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
          <Select.ScrollDownButton className="flex h-5 items-center justify-center"><ChevronDown size={13} /></Select.ScrollDownButton>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
