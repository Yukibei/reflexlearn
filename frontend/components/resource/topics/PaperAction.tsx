"use client";

import Link from "next/link";
import { createPortal } from "react-dom";
import { useLayoutEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import styles from "./ResourceTopics.module.css";

export interface PaperSelection { index: number; href: string; title: string }

export function PaperAction({ host, selection }: { host: HTMLDivElement; selection: PaperSelection }) {
  const actionRef = useRef<HTMLAnchorElement>(null);
  const [root, setRoot] = useState<Element | null>(null);

  useLayoutEffect(() => {
    let frame = 0;
    let paper: HTMLElement | null = null;
    const position = () => {
      frame = 0;
      const action = actionRef.current;
      if (!paper || !action) return;
      const rect = paper.getBoundingClientRect();
      const halfWidth = action.offsetWidth / 2;
      const center = Math.max(halfWidth + 8, Math.min(window.innerWidth - halfWidth - 8, rect.left + rect.width / 2));
      action.style.left = `${center}px`;
      action.style.top = `${Math.max(8, Math.min(window.innerHeight - action.offsetHeight - 8, rect.bottom + 10))}px`;
      action.style.visibility = rect.width && rect.height && rect.bottom > 0 && rect.top < window.innerHeight
        && rect.right > 0 && rect.left < window.innerWidth ? "visible" : "hidden";
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(position); };
    const movement = new MutationObserver(schedule);
    const resize = new ResizeObserver(schedule);
    const locate = () => {
      const next = host.querySelector<HTMLElement>(`[data-folder-item="${selection.index}"]`);
      if (next === paper) return;
      movement.disconnect(); resize.disconnect();
      paper = next;
      setRoot(host.querySelector(".folder-root"));
      if (paper) {
        movement.observe(paper, { attributes: true, attributeFilter: ["style"] });
        resize.observe(paper);
      }
      schedule();
    };
    const mounting = new MutationObserver(locate);
    mounting.observe(host, { childList: true, subtree: true });
    locate();
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      movement.disconnect(); resize.disconnect(); mounting.disconnect();
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
    };
  }, [host, selection.index]);

  return root ? createPortal(
    <Link ref={actionRef} className={styles.paperAction} href={selection.href}
      aria-label={`打开资料介绍：${selection.title}`} title={selection.title}
      onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
      打开资料介绍 <ArrowUpRight size={14} aria-hidden />
    </Link>, root,
  ) : null;
}
