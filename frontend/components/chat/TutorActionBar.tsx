"use client";

import {
  BookOpenCheck, ClipboardList, Library, ListChecks, MessageCircle, RotateCcw,
  type LucideIcon,
} from "lucide-react";
import type { TutorActionSkill } from "@/lib/chat/tutorApi";

export type TutorAction = {
  id: "coach" | "profile" | "path" | "practice" | "mistake" | "resources" | "interview";
  label: string;
  prompt: string;
  skill: TutorActionSkill;
  icon: LucideIcon;
};

export const TUTOR_ACTIONS: TutorAction[] = [
  {
    id: "coach", label: "继续学习", skill: "coach", icon: MessageCircle,
    prompt: "请根据当前学习主线和上次对话，带我推进一个具体学习任务。先说明建议和理由，让我选择继续或先抽查一道题。",
  },
  {
    id: "profile", label: "澄清目标与基础", skill: "clarify", icon: ClipboardList,
    prompt: "请和我一起澄清学习目标、已有基础、可用时间与偏好。每轮最多问两个问题，等我回答后再继续；先形成可修改的摘要。",
  },
  {
    id: "path", label: "生成学习路径", skill: "generate", icon: ListChecks,
    prompt: "请根据当前学习目标和已确认画像安排阶段学习路径，包含学习任务、先修要求、练习方式和检查点。资料在开始具体节点时再选择。",
  },
  {
    id: "practice", label: "抽查一道题", skill: "practice", icon: BookOpenCheck,
    prompt: "请围绕当前学习节点抽查一道题，等我回答后再分析理由和反馈，不提前给出答案。",
  },
  {
    id: "mistake", label: "复盘一道错题", skill: "review", icon: RotateCcw,
    prompt: "请带我复盘一道错题。先核对题目、我的作答与参考答案，逐步追问关键推理，再给一道迁移练习。",
  },
  {
    id: "resources", label: "推荐学习资源", skill: "coach", icon: Library,
    prompt: "请围绕当前学习主线和节点，解释已关联资料如何使用。新检索结果会显示在资源面板中，不要编造链接或声称已经收藏。",
  },
  {
    id: "interview", label: "模拟面试", skill: "interview", icon: MessageCircle,
    prompt: "请担任面试官，先和我确定岗位或知识主题及难度。每轮只问一道题，等我回答后再追问与反馈。",
  },
];

export function getTutorAction(id: string | null): TutorAction | null {
  return TUTOR_ACTIONS.find((action) => action.id === id) ?? null;
}

export function TutorActionBar({
  disabled, onSelect, onAction, hasGoal = true,
}: {
  disabled: boolean;
  onSelect: (prompt: string, displayMessage?: string, skill?: TutorActionSkill) => void;
  onAction?: (action: TutorAction) => void;
  hasGoal?: boolean;
}) {
  return (
    <div className="ws-scroll flex gap-2 pb-1">
      {TUTOR_ACTIONS.map((action) => {
        const Icon = action.icon;
        return (
          <button key={action.id} type="button"
            disabled={disabled || (action.id === "path" && !hasGoal)}
            title={action.id === "path" && !hasGoal ? "请先创建学习目标" : undefined}
            onClick={() => {
              onAction?.(action);
              onSelect(action.prompt, action.label, action.skill);
            }}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[#898989]/18 bg-white/56 px-3 text-xs text-[#303030] transition hover:-translate-y-px hover:bg-white active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50">
            <Icon size={14} strokeWidth={1.7} aria-hidden />
            {action.label}
          </button>
        );
      })}
    </div>
  );
}
