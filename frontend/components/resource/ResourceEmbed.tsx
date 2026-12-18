"use client";

import { useState } from "react";
import { PlaySquare } from "lucide-react";
import { videoReference, videoPlayerUrl, type VideoChapter, type VideoCourse, type VideoReference } from "@/lib/resources/videoApi";
import { VideoChapters } from "./video/VideoChapters";

interface ResourceEmbedProps {
  type: string;
  embedUrl: string;
  title: string;
  defaultPlaying?: boolean;
  onChapterSelect?: (chapter: VideoChapter, course: VideoCourse) => void;
}

export function ResourceEmbed({ type, embedUrl, title, defaultPlaying = false, onChapterSelect }: ResourceEmbedProps) {
  const [playing, setPlaying] = useState(defaultPlaying);
  const [selection, setSelection] = useState<VideoReference | null>(null);
  const initial = videoReference(embedUrl);
  if (type !== "external_video" || !initial) return null;
  const current = selection ?? initial;
  const src = videoPlayerUrl(current);

  return (
    <div className="ws-card overflow-hidden">
      <div className="relative aspect-video bg-[var(--ws-ink)]">
        {playing ? (
          <iframe
            src={src}
            title={title}
            className="absolute inset-0 h-full w-full"
            allowFullScreen
            referrerPolicy="no-referrer"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            className="group absolute inset-0 flex flex-col items-center justify-center gap-3 text-white/90 transition-colors hover:text-white"
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/15 backdrop-blur transition-transform group-hover:scale-105">
              <PlaySquare size={30} aria-hidden />
            </span>
            <span className="text-sm font-medium">在站内播放（来自 B 站）</span>
          </button>
        )}
      </div>
      {playing ? <VideoChapters bvid={initial.bvid} current={current} onSelect={(chapter, course) => { setSelection(chapter); onChapterSelect?.(chapter, course); }} /> : null}
      <p className="px-4 py-2.5 text-xs leading-5 text-slate-500">
        外部视频仅以官方播放器嵌入，不下载或转存内容；点击才加载播放器。
      </p>
    </div>
  );
}
