"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, RefreshCw, Save } from "lucide-react";
import { ProfileOverview } from "@/components/profile/ProfileOverview";
import { ProfileEvidence } from "@/components/profile/ProfileEvidence";
import { ProfileArrangement } from "@/components/profile/ProfileArrangement";
import { ResourcePreferences } from "@/components/profile/ResourcePreferences";
import { getSpaces } from "@/lib/spacesApi";
import type { LearningSpace } from "@/lib/goals/types";
import { AgentFlow } from "@/components/profile/AgentFlow";
import { useAuthSession } from "@/lib/authContext";
import { getErrorMessage } from "@/lib/apiClient";
import { getProfileWorkspace, saveDossier } from "@/lib/learner/api";
import { FORMATS, type Dossier, type ProfileWorkspace } from "@/lib/learner/types";
import { useDraftGuard } from "@/lib/learner/useDraftGuard";
import styles from "@/components/learner/LearnerWorkspace.module.css";

export default function ProfilePage() {
  const { auth } = useAuthSession();
  return <ProfileContent key={`${auth.user.tenant_id}:${auth.user.user_id}`} token={auth.access_token} />;
}

function ProfileContent({ token }: { token: string }) {
  const router = useRouter();
  const [data, setData] = useState<ProfileWorkspace | null>(null);
  const [draft, setDraft] = useState<Dossier | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [spaces, setSpaces] = useState<LearningSpace[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [revision, setRevision] = useState(0);
  const saving = useRef(false);
  const dirty = Boolean(draft && data?.dossier && JSON.stringify(draft) !== JSON.stringify(data.dossier));
  useDraftGuard(dirty);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(""); setMessage("");
    getSpaces(token, controller.signal).then((next) => { if (!controller.signal.aborted) setSpaces(next); }).catch(() => { if (!controller.signal.aborted) setSpaces([]); });
    getProfileWorkspace(token, controller.signal).then((next) => {
      if (!controller.signal.aborted) { setData(next); setDraft(next.dossier); setEditing(false); }
    }).catch((cause: unknown) => { if (!controller.signal.aborted) setError(getErrorMessage(cause)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [token, revision]);

  const refreshMemories = () => {
    void getProfileWorkspace(token).then((next) => {
      if (next.dossier?.goal_id !== data?.dossier?.goal_id) { setError("当前主线已经变化，请保存草稿或重新读取画像。"); return; }
      setData((current) => current ? { ...current, memories: next.memories, receipts: next.receipts } : current);
    }).catch(() => setError("学习线索未能刷新，请稍后重新读取。"));
  };

  const save = async (continueToPlan = false) => {
    if (!draft || saving.current) return;
    if (draft.knowledge.some((axis) => axis.level !== null && !axis.evidence.trim())) {
      setError("请为每个已自评的知识维度补充判断依据，再保存画像。"); return;
    }
    saving.current = true; setBusy(true); setError(""); setMessage("");
    try {
      const saved = await saveDossier(token, draft);
      setDraft(saved); setData((current) => current ? { ...current, dossier: saved } : current);
      setEditing(false); setMessage(`已确认画像 v${saved.version}，后续学习计划将读取这份安排。`);
      if (continueToPlan) router.push(`/chat?action=path&goal=${encodeURIComponent(saved.goal_id)}`);
    } catch (cause: unknown) {
      setError(getErrorMessage(cause).includes("409") ? "已有更新的画像版本。请保留修改内容，重新读取后再保存。" : "画像未能保存，请稍后重试；当前修改仍保留。");
    } finally { saving.current = false; setBusy(false); }
  };

  return <section className={styles.page}>
    <header className={styles.header}><h1>学习画像</h1>
      <div className={styles.actions}><button type="button" className={styles.quiet} disabled={loading || busy} onClick={() => {
        if (dirty && !window.confirm("重新读取会放弃当前修改，是否继续？")) return;
        setRevision((value) => value + 1);
      }}><RefreshCw size={14} aria-hidden />重新读取</button>
      {draft && !loading ? editing ? <><button type="button" className={styles.quiet} disabled={busy} onClick={() => { if (dirty && !window.confirm("取消编辑将放弃未保存的画像修改，确定继续吗？")) return; setDraft(data?.dossier ?? null); setEditing(false); setError(""); }}>取消编辑</button><button type="submit" form="learner-profile" className={styles.button} disabled={busy || (!dirty && draft.version > 0)}><Save size={14} aria-hidden />{busy ? "正在保存…" : "保存并确认"}</button></> : <button type="button" className={styles.button} onClick={() => { setEditing(true); setMessage(""); }}>{draft.version ? "编辑画像" : "完善画像"}</button> : null}</div>
    </header>
    {error ? <p className={styles.message} data-error="true" role="alert">{error}</p> : null}
    {message ? <p className={styles.message} role="status">{message}</p> : null}
    {loading ? <div className={`${styles.card} ${styles.empty}`} aria-busy="true"><h2>正在加载</h2><p>读取当前目标、已确认画像与学习线索…</p></div>
      : draft && data ? <>
        <form id="learner-profile" className={styles.profileGrid} onSubmit={(event) => {
          event.preventDefault();
          const submitter = (event.nativeEvent as SubmitEvent).submitter;
          void save(submitter instanceof HTMLButtonElement && submitter.value === "plan");
        }}>
          <ProfileOverview key={draft.goal_id} dossier={draft} onChange={setDraft} disabled={busy} editing={editing} />
          <section className={styles.card}>
            <div className={styles.cardHead}><h2>学习安排</h2><span className={styles.pill}>{dirty ? "有未保存修改" : draft.version ? "已确认" : "尚未确认"}</span></div>
            {!editing ? <ProfileArrangement dossier={draft} space={spaces.find((space) => space.space_id === draft.goal_id) ?? null} /> : <><p className={styles.eyebrow}>当前学习目标</p><p className={styles.goal}>{draft.goal}</p>
            <Link className={styles.quiet} href={`/spaces/${encodeURIComponent(draft.goal_id)}`}>查看目标与路线<ArrowUpRight size={13} aria-hidden /></Link>
            <fieldset disabled={busy} className={styles.form} style={{ border: 0, padding: 0, margin: "28px 0 0" }}>
              <label className={styles.label}>每周学习时间（分钟）<input className={styles.input} type="number" min={15} max={4200} step={15} value={draft.preferences.weekly_minutes ?? ""} onChange={(event) => setDraft({ ...draft, preferences: { ...draft.preferences, weekly_minutes: event.target.value ? Number(event.target.value) : null } })} /></label>
              <div><p className={styles.hint}>资料形式（多选）</p><div className={styles.scale}>{FORMATS.map((format) => <button key={format.value} type="button" aria-pressed={draft.preferences.formats.includes(format.value)} onClick={() => setDraft({ ...draft, preferences: { ...draft.preferences, formats: draft.preferences.formats.includes(format.value) ? draft.preferences.formats.filter((value) => value !== format.value) : [...draft.preferences.formats, format.value] } })}>{format.label}</button>)}</div></div>
              <ResourcePreferences value={draft.preferences} onChange={(preferences) => setDraft({ ...draft, preferences })} />
              <label className={styles.label}>学习安排备注<textarea className={styles.textarea} rows={5} maxLength={1000} value={draft.preferences.note} onChange={(event) => setDraft({ ...draft, preferences: { ...draft.preferences, note: event.target.value } })} placeholder="例如：工作日晚间学习，周末做项目；先用实例解释，再补数学推导。" /></label>
              <Link className={styles.quiet} href={`/chat?action=profile&goal=${encodeURIComponent(draft.goal_id)}`}>与导师一起澄清基础<ArrowUpRight size={13} aria-hidden /></Link>
              <div className={styles.actions}>
                <button type="submit" className={styles.quiet} disabled={busy}><Save size={14} aria-hidden />{busy ? "正在保存…" : "保存画像"}</button>
                <button type="submit" value="plan" className={styles.button} disabled={busy}>保存并生成路径<ArrowUpRight size={14} aria-hidden /></button>
              </div>
            </fieldset></>}
          </section>
        </form>
        <AgentFlow dossier={draft} receipts={data.receipts} dirty={dirty}><ProfileEvidence token={token} memories={data.memories} onChange={refreshMemories} /></AgentFlow>
      </> : !error ? <div className={`${styles.card} ${styles.empty}`}><h2>先确定一个想学的目标</h2><p>画像围绕当前主线建立，不会把不同目标的基础与困难混在一起。</p><Link className={styles.button} href="/spaces">选择或创建学习目标<ArrowUpRight size={14} aria-hidden /></Link></div> : null}
  </section>;
}
