"use client";

import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { useLayoutEffect, useRef, useState } from "react";
import type { FolderProps } from "@/components/vendor/react-bits/folder/Folder";
import { PaperAction, type PaperSelection } from "./PaperAction";
import styles from "./ResourceTopics.module.css";

const Folder = dynamic<FolderProps>(() => import("@/components/vendor/react-bits/folder/Folder"), {
  ssr: false,
  loading: () => <span className={styles.placeholder} aria-hidden />,
});

type FolderStageProps = Pick<FolderProps, "label" | "items" | "color" | "onItemClick"> & {
  selection: PaperSelection | null;
  size: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function FolderStage({ size, open, onOpenChange, selection, ...props }: FolderStageProps) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [outsideItems, setOutsideItems] = useState<ReadonlySet<number>>(() => new Set());
  const floating = open || outsideItems.size > 0;

  useLayoutEffect(() => {
    const element = document.createElement("div");
    element.className = styles.folderHost;
    setHost(element);
    return () => element.remove();
  }, []);

  // 移动同一个Portal容器以避开滚动裁切，保留原组件的纸张位置与拖拽状态。
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    if (!anchor || !host) return;
    host.style.width = `${224 * size}px`;
    host.style.height = `${196 * size}px`;
    host.style.setProperty("--topic-folder-size", String(size));

    if (!floating) {
      anchor.appendChild(host);
      delete host.dataset.floating;
      host.style.left = "";
      host.style.top = "";
      return;
    }

    const position = () => {
      const rect = anchor.getBoundingClientRect();
      host.style.left = `${rect.left}px`;
      host.style.top = `${rect.top}px`;
    };
    document.body.appendChild(host);
    host.dataset.floating = "";
    position();
    window.addEventListener("scroll", position, true);
    window.addEventListener("resize", position);
    return () => {
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("resize", position);
    };
  }, [host, floating, size]);

  return (
    <div ref={anchorRef} className={styles.anchor} style={{ width: 224 * size, height: 196 * size }}>
      {host ? createPortal(
        <Folder {...props} size={size} open={open} onOpenChange={onOpenChange}
          mode="flap" variant="glass" theme="light"
          onItemDrop={(_, index, inside) => setOutsideItems((current) => {
            const next = new Set(current);
            if (inside) next.delete(index);
            else next.add(index);
            return next;
          })} />,
        host,
      ) : <span className={styles.placeholder} aria-hidden />}
      {host && selection && (open || outsideItems.has(selection.index)) ? <PaperAction host={host} selection={selection} /> : null}
    </div>
  );
}
