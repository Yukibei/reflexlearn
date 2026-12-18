"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Building2, Check, Copy, Save } from "lucide-react";
import { useAuthSession } from "@/lib/authContext";
import { getAccount, saveAccount } from "@/lib/learner/api";
import { useDraftGuard } from "@/lib/learner/useDraftGuard";
import type { AccountDetails, AccountInfo } from "@/lib/learner/types";
import { AvatarEditor } from "@/components/account/AvatarEditor";
import styles from "@/components/account/AccountEditor.module.css";

const ROLES: Record<string, string> = { admin: "管理员", student: "学习者", teacher: "教师", evaluator: "评测员" };
const details = (account: AccountInfo): AccountDetails => ({
  display_name: account.display_name, avatar: account.avatar, avatar_image: account.avatar_image,
  headline: account.headline, organization: account.organization, bio: account.bio,
});

export default function AccountPage() {
  const { auth } = useAuthSession();
  return <AccountContent key={`${auth.user.tenant_id}:${auth.user.user_id}`} token={auth.access_token} />;
}
function AccountContent({ token }: { token: string }) {
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [draft, setDraft] = useState<AccountDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const [revision, setRevision] = useState(0);
  const saving = useRef(false);
  const dirty = Boolean(account && draft && JSON.stringify(details(account)) !== JSON.stringify(draft));
  useDraftGuard(dirty);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError("");
    getAccount(token, controller.signal).then((value) => {
      if (!controller.signal.aborted) { setAccount(value); setDraft(details(value)); }
    }).catch(() => { if (!controller.signal.aborted) setError("个人资料暂时无法读取。"); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [token, revision]);
  const update = (change: Partial<AccountDetails>) => {
    setDraft((current) => current ? { ...current, ...change } : current); setMessage("");
  };
  return <section className={styles.page}>
    <header className={styles.header}><div><h1>个人资料</h1><p>你的照片、名字，以及关于你的几句话。</p></div><Link href="/profile" className={`${styles.button} ${styles.quiet}`}>学习画像<ArrowUpRight size={14} aria-hidden /></Link></header>
    {error ? <p role="alert" className={styles.message} data-error="true">{error} <button type="button" className={`${styles.button} ${styles.quiet}`} disabled={busy || loading} onClick={() => {
      if (dirty && !window.confirm("重新读取会放弃当前修改，是否继续？")) return;
      setRevision((value) => value + 1);
    }}>重新读取</button></p> : null}
    {message ? <p role="status" className={styles.message}><Check size={13} aria-hidden /> {message}</p> : null}
    {loading ? <p className={styles.message} aria-busy="true">正在加载个人资料…</p> : draft && account ? <div className={styles.grid}>
      <aside className={styles.identity} aria-label="个人名片即时预览">
        <div className={styles.identityTop}><span>MY SPACE</span><span>{dirty ? "名片预览" : "个人名片"}</span></div>
        <AvatarEditor name={draft.display_name || account.user_id} kind={draft.avatar} value={draft.avatar_image} disabled={busy} onChange={(avatar_image) => update({ avatar_image })} />
        <h2>{draft.display_name.trim() || account.user_id}</h2>
        <p className={styles.headline}>{draft.headline.trim() || "写下一句话，介绍现在的你"}</p>
        {draft.organization.trim() ? <p className={styles.organization}><Building2 size={13} aria-hidden />{draft.organization}</p> : null}
        <p className={styles.bio}>{draft.bio.trim() || "每个人都有自己的学习节奏。"}</p>
        <div className={styles.identityFooter}><Link href="/growth">成长档案<ArrowUpRight size={12} aria-hidden /></Link><Link href="/spaces">我的目标<ArrowUpRight size={12} aria-hidden /></Link></div>
      </aside>
      <form className={styles.editor} onSubmit={async (event) => {
        event.preventDefault(); if (saving.current) return;
        saving.current = true; setBusy(true); setError(""); setMessage("");
        try {
          const saved = await saveAccount(token, draft);
          setAccount(saved); setDraft(details(saved)); setMessage("个人资料已保存，导航头像已更新。");
          window.dispatchEvent(new Event("learner:account"));
        } catch { setError("保存失败，当前修改仍保留。"); }
        finally { saving.current = false; setBusy(false); }
      }}>
        <div className={styles.sectionHead}><h2>编辑资料</h2><span>修改会即时显示在左侧名片</span></div>
        <fieldset disabled={busy} className={styles.fields}>
          <label className={`${styles.field} ${styles.wide}`}><span>昵称 <small>{draft.display_name.length} / 40</small></span><input autoComplete="nickname" maxLength={40} value={draft.display_name} onChange={(event) => update({ display_name: event.target.value })} placeholder="你希望被怎样称呼" /></label>
          <label className={styles.field}>一句话介绍<input maxLength={80} value={draft.headline} onChange={(event) => update({ headline: event.target.value })} placeholder="例如：正在探索机器学习的前端开发者" /></label>
          <label className={styles.field}>学校 / 组织<input autoComplete="organization" maxLength={80} value={draft.organization} onChange={(event) => update({ organization: event.target.value })} placeholder="选填" /></label>
          <label className={`${styles.field} ${styles.wide}`}><span>关于我 <small>{draft.bio.length} / 240</small></span><textarea rows={4} maxLength={240} value={draft.bio} onChange={(event) => update({ bio: event.target.value })} placeholder="分享你的兴趣、正在做的事，或想成为怎样的人。" /></label>
        </fieldset>
        <div className={styles.footer}><span>{dirty ? "有修改尚未保存" : "资料已同步"}</span><div style={{ display: "flex", gap: 8 }}><button type="button" className={`${styles.button} ${styles.quiet}`} disabled={busy || !dirty} onClick={() => { setDraft(details(account)); setMessage(""); setError(""); }}>撤销修改</button><button className={styles.button} type="submit" disabled={busy || !dirty}><Save size={14} aria-hidden />{busy ? "正在保存…" : "保存修改"}</button></div></div>
        <div className={styles.account}><span>账号信息</span><button type="button" title="复制账号标识" onClick={async () => {
          try { await navigator.clipboard.writeText(account.user_id); setCopied(true); }
          catch { setError("无法复制，请手动复制账号标识。"); }
        }}>{account.user_id}{copied ? <Check size={11} aria-hidden /> : <Copy size={11} aria-hidden />}</button><span>{ROLES[account.role] || account.role}</span>{account.role === "admin" ? <Link href="/growth/technical">协作与数据工具 ↗</Link> : null}</div>
      </form>
    </div> : null}
  </section>;
}
