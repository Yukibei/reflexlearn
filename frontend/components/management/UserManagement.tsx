"use client";

import { useEffect, useRef, useState } from "react";
import { RefreshCw, Search, ShieldCheck, Users } from "lucide-react";
import { useAuthSession } from "@/lib/authContext";
import { getManagedUsers, setUserDisabled } from "@/lib/management/api";
import type { ManagedUser, UserPage, UserRoleFilter, UserStatusFilter } from "@/lib/management/types";
import shared from "./Management.module.css";
import styles from "./Users.module.css";

const ROLES = { student: "学习者", admin: "管理员", teacher: "教师", evaluator: "评估员" };
const date = (value: string | null) => value ? new Date(value).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }) : "尚未登录";

export function UserManagement() {
  const { auth } = useAuthSession();
  const [data, setData] = useState<UserPage | null>(null);
  const [query, setQuery] = useState("");
  const [input, setInput] = useState("");
  const [role, setRole] = useState<UserRoleFilter>("");
  const [status, setStatus] = useState<UserStatusFilter>("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const changing = useRef(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("status");
    if (requested === "disabled" || requested === "enabled") setStatus(requested);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError("");
    getManagedUsers(auth.access_token, query, page, role, status, controller.signal)
      .then((next) => { if (!controller.signal.aborted) setData(next); })
      .catch(() => { if (!controller.signal.aborted) { setData(null); setError("用户列表暂时无法读取，请刷新重试。"); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [auth.access_token, query, page, role, status, revision]);
  const change = async (item: ManagedUser) => {
    if (changing.current || item.role === "admin" || !window.confirm(`确认${item.disabled ? "恢复" : "停用"}账号 ${item.user_id}？${item.disabled ? "" : "停用后已有会话也将无法继续访问，学习记录保留。"}`)) return;
    changing.current = true; setBusy(item.user_id); setError(""); setMessage("");
    try {
      await setUserDisabled(auth.access_token, item.user_id, !item.disabled);
      setMessage(`账号 ${item.user_id} 已${item.disabled ? "恢复" : "停用"}。`);
      if (page > 1 && data?.items.length === 1 && status) setPage((value) => value - 1);
      else setRevision((value) => value + 1);
    } catch { setError("账号状态未能修改，请刷新核对后重试。"); }
    finally { changing.current = false; setBusy(""); }
  };
  return <section className={shared.page}>
    <header className={shared.pageHeader}>
      <div><p className={shared.eyebrow}>账号与访问</p><h1>用户管理</h1><p>查找账号、了解学习活动，并管理访问状态。</p></div>
      <button type="button" className={shared.iconButton} disabled={loading || Boolean(busy)} onClick={() => setRevision((value) => value + 1)} aria-label="刷新用户列表"><RefreshCw size={15} aria-hidden /></button>
    </header>
    {error ? <p className={shared.message} role="alert">{error}</p> : null}
    {message ? <p className={shared.message} role="status">{message}</p> : null}
    <section className={shared.card} aria-busy={loading}>
      <header className={shared.cardHead}><div><h2>账号目录</h2><p>账号身份与使用状态分别管理，学习记录随账号保留。</p></div><span className={shared.pill}>{loading ? "—" : data ? data.total : "—"} 个账号</span></header>
      <div className={styles.toolbar}>
        <form className={shared.search} onSubmit={(event) => { event.preventDefault(); setQuery(input.trim()); setPage(1); }}>
          <Search size={15} aria-hidden /><input aria-label="搜索账号或昵称" value={input} onChange={(event) => setInput(event.target.value)} maxLength={120} placeholder="搜索账号或昵称" /><button type="submit" disabled={Boolean(busy)}>查找</button>
        </form>
        <label>角色<select value={role} disabled={Boolean(busy)} onChange={(event) => { setRole(event.target.value as UserRoleFilter); setPage(1); }}><option value="">全部角色</option>{Object.entries(ROLES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label>状态<select value={status} disabled={Boolean(busy)} onChange={(event) => { setStatus(event.target.value as UserStatusFilter); setPage(1); }}><option value="">全部状态</option><option value="enabled">正常使用</option><option value="disabled">已停用</option></select></label>
      </div>
      <div className={styles.directory}>
        <table className={styles.table}>
          <thead><tr><th>账号</th><th>身份与状态</th><th>学习记录</th><th>账号时间</th><th>操作</th></tr></thead>
          <tbody>{!loading ? data?.items.map((item) => <tr key={item.user_id}>
            <td data-label="账号"><div className={styles.person}><span className={styles.avatar} aria-hidden>{(item.display_name || item.user_id).slice(0, 1).toUpperCase()}</span><div><strong>{item.display_name || item.user_id}</strong><small>{item.user_id}</small></div></div></td>
            <td data-label="身份与状态"><div className={styles.status}><span>{ROLES[item.role as keyof typeof ROLES] ?? item.role}</span><span className={styles.state} data-disabled={item.disabled}><i />{item.disabled ? "已停用" : "正常使用"}</span></div></td>
            <td data-label="学习记录"><div className={styles.records}><span><strong>{item.goal_count}</strong>目标</span><span><strong>{item.resource_count}</strong>资料</span></div></td>
            <td data-label="账号时间"><div className={styles.dates}><span>登录 <time>{date(item.last_login_at)}</time></span><small>注册 {date(item.created_at)}</small></div></td>
            <td data-label="操作">{item.role === "admin" ? <span className={styles.protected}><ShieldCheck size={13} aria-hidden />{item.user_id === auth.user.user_id ? "当前管理账号" : "管理账号"}</span> : <button type="button" className={shared.quiet} disabled={Boolean(busy)} onClick={() => void change(item)}>{busy === item.user_id ? "正在保存…" : item.disabled ? "恢复使用" : "停用账号"}</button>}</td>
          </tr>) : null}</tbody>
        </table>
        {loading || !data?.items.length ? <div className={shared.empty} aria-live="polite"><Users size={22} aria-hidden /><strong>{loading ? "正在加载账号" : data ? "没有匹配的账号" : "账号目录暂不可用"}</strong><p>{loading ? "正在读取账号状态与学习活动。" : data ? "试试其他关键词，或调整角色和状态筛选。" : "请使用右上角刷新按钮重试。"}</p></div> : null}
      </div>
      <footer className={shared.pagination}><span>第 {page} / {Math.max(1, Math.ceil((data?.total ?? 0) / (data?.page_size ?? 20)))} 页</span><div><button type="button" className={shared.quiet} disabled={loading || Boolean(busy) || page <= 1} onClick={() => setPage((value) => value - 1)}>上一页</button><button type="button" className={shared.quiet} disabled={loading || Boolean(busy) || !data || page * data.page_size >= data.total} onClick={() => setPage((value) => value + 1)}>下一页</button></div></footer>
    </section>
    <p className={styles.policy}><ShieldCheck size={15} aria-hidden />停用只限制访问，保留学习记录。管理账号在此受保护。</p>
  </section>;
}
