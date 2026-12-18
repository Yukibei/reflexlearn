"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, FolderOpen } from "lucide-react";

import LoadingGoal from "./loading";
import { SpaceHero } from "@/components/spaces/SpaceHero";
import { SpaceNextAction } from "@/components/spaces/SpaceNextAction";
import { SpacePath } from "@/components/spaces/SpacePath";
import { SpaceResources } from "@/components/spaces/SpaceResources";
import { EmptyState } from "@/components/workspace";
import { getErrorMessage } from "@/lib/apiClient";
import { useAuthSession } from "@/lib/authContext";
import { deleteSpace, getSpaceDetail, updateSpace } from "@/lib/spacesApi";
import type { SpaceDetail } from "@/lib/types";

export default function SpaceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { auth } = useAuthSession();
  const router = useRouter();
  const [detail, setDetail] = useState<SpaceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setDetail(null);
    setLoading(true);
    setError("");
    getSpaceDetail(auth.access_token, id, controller.signal)
      .then((data) => {
        if (!cancelled) setDetail(data);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(getErrorMessage(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [id, auth.access_token, retry]);

  const ready = !loading && !error && detail !== null;
  useEffect(() => {
    if (!ready) return;
    function showLinkedSection() {
      const anchor = window.location.hash.slice(1);
      if (anchor !== "space-resources" && !anchor.startsWith("path-item-")) return;
      const section = document.getElementById(anchor);
      if (!section) return;
      if (section instanceof HTMLDetailsElement) {
        section.open = true;
        const materials = section.querySelector<HTMLDetailsElement>("details[data-learning]");
        if (materials) materials.open = true;
      }
      section.scrollIntoView({ block: "start" });
    }
    showLinkedSection();
    window.addEventListener("hashchange", showLinkedSection);
    return () => window.removeEventListener("hashchange", showLinkedSection);
  }, [id, ready]);

  if (loading) return <LoadingGoal />;

  if (error || !detail) {
    return (
      <section className="ws-page">
        <Link
          href="/spaces"
          className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-[var(--ws-ink)]"
        >
          <ArrowLeft size={14} aria-hidden /> 返回学习目标
        </Link>
        <EmptyState
          icon={FolderOpen}
          title="无法打开这个学习目标"
          description={error || "这个学习目标暂时不可访问。"}
          action={<button type="button" onClick={() => setRetry((value) => value + 1)} className="rounded-full bg-[#ffd85f] px-4 py-2 text-sm text-[#303030]">重新读取</button>}
        />
      </section>
    );
  }

  const refreshDetail = () => {
    void getSpaceDetail(auth.access_token, id).then(setDetail)
      .catch((cause: unknown) => setError(getErrorMessage(cause)));
  };

  const renameGoal = async (title: string) => {
    const updated = await updateSpace(auth.access_token, id, { title, course: detail.course });
    setDetail(updated);
  };

  const removeGoal = async () => {
    await deleteSpace(auth.access_token, id);
    router.push("/spaces");
    router.refresh();
  };

  return (
    <section className="ws-page">
      <SpaceHero detail={detail} />

      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <SpacePath steps={detail.steps} summary={detail.path_summary} resources={detail.resources} goal={detail.title} token={auth.access_token} onChanged={refreshDetail} />
        <SpaceNextAction detail={detail} token={auth.access_token} onRename={renameGoal} onDelete={removeGoal} />
      </div>

      <SpaceResources resources={detail.resources} total={detail.resource_count} onChanged={refreshDetail} />
    </section>
  );
}
