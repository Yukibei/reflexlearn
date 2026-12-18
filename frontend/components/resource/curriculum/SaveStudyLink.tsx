"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BookmarkPlus } from "lucide-react";
import { getErrorMessage } from "@/lib/apiClient";
import { saveLibraryResource } from "@/lib/resourceLibraryApi";
import styles from "../library/ResourceLibrary.module.css";

export function SaveStudyLink({ token, catalogId }: { token: string; catalogId: string }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const save = async () => {
    setSaving(true); setError("");
    try {
      const result = await saveLibraryResource(token, { catalog_id: catalogId });
      router.push(`/resources/${result.resource_id}`);
    } catch (cause: unknown) { setError(getErrorMessage(cause)); setSaving(false); }
  };
  return (
    <div>
      <button type="button" className={styles.secondary} disabled={saving} onClick={() => void save()}><BookmarkPlus size={15} aria-hidden />{saving ? "正在保存…" : "保存并写学习记录"}</button>
      {error ? <p className={styles.message} role="alert">{error}</p> : null}
    </div>
  );
}
