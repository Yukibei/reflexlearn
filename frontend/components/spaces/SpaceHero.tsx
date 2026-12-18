import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Tag } from "@/components/workspace";
import type { SpaceDetail } from "@/lib/types";
import { statusLabel } from "./spaceView";

export function SpaceHero({ detail }: { detail: SpaceDetail }) {
  const course = detail.course?.trim();
  const showCourse = course && course !== detail.title && !/^[a-z0-9_-]+$/i.test(course);

  return (
    <header className="space-y-3">
      <Link href="/spaces" className="inline-flex items-center gap-1.5 text-sm text-[#626262] hover:text-[var(--ws-ink)]">
        <ArrowLeft size={15} aria-hidden /> 学习目标
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 text-3xl font-medium leading-tight [overflow-wrap:anywhere] sm:text-4xl">{detail.title}</h1>
        <Tag>{statusLabel(detail.status)}</Tag>
      </div>
      {showCourse && <p className="text-sm text-[#626262] [overflow-wrap:anywhere]">{course}</p>}
    </header>
  );
}
