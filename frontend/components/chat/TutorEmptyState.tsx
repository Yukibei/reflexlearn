"use client";

import { ArrowUpRight, CalendarRange, Focus, Gauge } from "lucide-react";
import type { TutorActionSkill } from "@/lib/chat/tutorApi";

interface TutorEmptyStateProps {
  disabled: boolean;
  goal: string;
  topic: string;
  opening: string;
  onSelect: (message: string, displayMessage?: string, skill?: TutorActionSkill) => void;
}

export function TutorEmptyState({
  disabled,
  goal,
  topic,
  opening,
  onSelect,
}: TutorEmptyStateProps) {
  const actions = [
    {
      icon: Gauge,
      label: goal ? "继续当前学习" : "澄清学习目标",
      detail: goal ? "围绕当前节点推进一个具体任务" : "从用途、基础与可用时间开始",
      skill: (goal ? "coach" : "clarify") as TutorActionSkill,
      prompt: goal ? "请根据当前学习目标和节点，带我继续推进一个具体任务。" : "请帮我澄清学习目标，先问我想学什么、准备用在哪里。",
    },
    {
      icon: Focus,
      label: "抽查一道题",
      detail: topic || "先和导师确定抽查主题",
      skill: "practice" as TutorActionSkill,
      prompt: `请围绕“${topic || "我接下来指定的主题"}”抽查一道题。等我作答后再分析理由，不提前公布答案。`,
    },
    {
      icon: CalendarRange,
      label: "开始模拟面试",
      detail: "逐题作答、追问与反馈",
      skill: "interview" as TutorActionSkill,
      prompt: "请担任面试官，先和我确定主题或岗位以及难度。每轮只问一道题，等我回答后再追问。",
    },
  ];

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col justify-center py-2 sm:py-4">
      <h2 className="max-w-2xl text-lg font-medium leading-7 text-[#303030] sm:text-xl">
        {opening}
      </h2>

      <div className="mt-5 grid divide-y divide-[#898989]/15 border-y border-[#898989]/15 md:grid-cols-3 md:divide-x md:divide-y-0">
        {actions.map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.label}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(action.prompt, action.label, action.skill)}
              className="group flex min-h-28 flex-col items-start py-4 text-left transition-colors hover:bg-white/45 disabled:cursor-not-allowed disabled:opacity-50 md:px-4 md:first:pl-0 md:last:pr-0"
            >
              <span className="flex w-full items-center justify-between text-[#77621d]">
                <Icon size={18} aria-hidden />
                <ArrowUpRight
                  size={15}
                  className="text-[#898989] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#303030]"
                  aria-hidden
                />
              </span>
              <span className="mt-3 text-sm font-medium text-[#303030]">
                {action.label}
              </span>
              <span className="mt-1 line-clamp-2 text-xs leading-5 text-[#747474]">
                {action.detail}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
