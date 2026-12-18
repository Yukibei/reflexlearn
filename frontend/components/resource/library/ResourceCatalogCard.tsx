"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useAuthSession } from "@/lib/authContext";
import { PinToPathPanel } from "./PinToPathPanel";
import type { LibraryEntry } from "@/lib/resourceLibraryApi";
import { isExternalHref, sourceAction, viewForResource } from "../resourceView";
import styles from "./ResourceLibrary.module.css";

interface ResourceCatalogCardProps {
  item: LibraryEntry;
  personal?: boolean;
  saving?: boolean;
  disabled?: boolean;
  onSave?: () => void;
}

export function ResourceCatalogCard({ item, personal = false, saving = false, disabled = false, onSave }: ResourceCatalogCardProps) {
  const { auth } = useAuthSession();
  const view = viewForResource(item.type);
  const Icon = view.icon;
  const external = isExternalHref(item.href);
  const personalHref = `/resources/${encodeURIComponent(item.saved_resource_id || item.resource_id)}`;
  const href = personal ? personalHref : `/resources/catalog/${encodeURIComponent(item.resource_id)}`;
  return (
    <article className={styles.card}>
      <div className={styles.sourceRow}>
        <span className={styles.icon}><Icon size={17} aria-hidden /></span>
        <span>{[view.label, item.author || item.provider].filter(Boolean).join(" · ")}</span>
        {personal && <span className={styles.status} data-active={item.study_status === "in_progress"}>
          {{ unread: "未开始", in_progress: "学习中", done: "已完成", reviewed: "已复盘" }[item.study_status]}
        </span>}
      </div>
      <h3><Link href={href}>{item.title || view.label}</Link></h3>
      {item.summary && <p className={styles.description}>{item.summary}</p>}
      <div className={styles.cardActions}>
        <Link className={styles.secondary} href={href}>
          {personal ? "进入学习" : external ? "查看详情" : "阅读内容"}
        </Link>
        {external && <a href={item.href} target="_blank" rel="noreferrer" className={styles.textLink}>
          {sourceAction(item.type)} <ArrowUpRight size={14} aria-hidden />
        </a>}
        {!personal && (item.saved_resource_id
          ? <Link className={styles.saveLink} href={personalHref}>已保存 · 去学习</Link>
          : onSave && <button type="button" className={styles.saveLink} disabled={disabled} onClick={onSave}>
              {saving ? "保存中…" : "保存到我的资源"}
            </button>)}
      </div>
      {!personal && item.saved_resource_id ? <div className="mt-4"><PinToPathPanel token={auth.access_token} resourceId={item.saved_resource_id} /></div> : null}
    </article>
  );
}
