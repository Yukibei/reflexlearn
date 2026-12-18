"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { BookOpen, Bell, LayoutDashboard, LogOut, ShieldCheck, Users } from "lucide-react";
import { AuthGate } from "@/app/_components/AuthGate";
import { AuthSessionProvider, useAuthSession } from "@/lib/authContext";
import styles from "./Management.module.css";

const ITEMS = [
  { href: "/admin", label: "管理概览", detail: "内容与学习动态", icon: LayoutDashboard },
  { href: "/admin/resources", label: "公共资源", detail: "录入、编辑与发布", icon: BookOpen },
  { href: "/admin/users", label: "用户管理", detail: "账号与访问权限", icon: Users },
  { href: "/admin/announcements", label: "系统公告", detail: "发布通知与查看阅读", icon: Bell },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  return <AuthGate>{(session) => (
    <AuthSessionProvider session={session}><AdminWorkspace>{children}</AdminWorkspace></AuthSessionProvider>
  )}</AuthGate>;
}

function AdminWorkspace({ children }: { children: React.ReactNode }) {
  const { auth, onLogout } = useAuthSession();
  const pathname = usePathname();
  const router = useRouter();
  const allowed = auth.user.role === "admin";
  useEffect(() => { if (!allowed) router.replace("/today"); }, [allowed, router]);
  if (!allowed) return <main className={styles.redirect}>正在返回学习工作台…</main>;

  return <div className={styles.root}>
    <a className={styles.skipLink} href="#management-main">跳到主要内容</a>
    <svg className={styles.background} aria-hidden viewBox="0 0 1280 832" preserveAspectRatio="xMidYMid slice">
      <defs>
        <filter id="management-glow" x="-727" y="-383" width="2603" height="1976.5" filterUnits="userSpaceOnUse">
          <feFlood floodOpacity="0" result="background" />
          <feBlend in="SourceGraphic" in2="background" result="shape" />
          <feGaussianBlur stdDeviation="250" result="blur" />
        </filter>
      </defs>
      <rect width="1280" height="832" fill="#e3e5e6" />
      <path d="M904 404C942.8 189.6 1234.83 123.333 1376 117V1093.5H-227V792.5C-161.5 706.167 0.5 556.6 124.5 649C248.5 741.4 473.833 727.5 571 709C665.833 696.667 865.2 618.4 904 404Z" fill="#ffd85f" filter="url(#management-glow)" />
    </svg>
    <div className={styles.workspace}>
      <header className={styles.topbar}>
        <Link href="/admin" className={styles.brand}>ReflexLearn<span>管理工作台</span></Link>
        <div className={styles.topActions}>
          <div className={styles.identity}><ShieldCheck size={15} aria-hidden /><span><small>管理员</small><strong>{auth.user.user_id}</strong></span></div>
          <button type="button" className={styles.logout} onClick={onLogout} aria-label="退出登录"><LogOut size={15} aria-hidden /><span>退出登录</span></button>
        </div>
      </header>
      <div className={styles.layout}>
        <aside className={styles.sidebar}>
          <span className={styles.navCaption}>工作空间</span>
          <nav aria-label="管理端导航">{ITEMS.map((item) => {
            const active = pathname === item.href || (item.href !== "/admin" && pathname.startsWith(item.href + "/"));
            const Icon = item.icon;
            return <Link href={item.href} key={item.href} aria-current={active ? "page" : undefined}>
              <Icon size={16} aria-hidden /><span>{item.label}<small>{item.detail}</small></span>
            </Link>;
          })}</nav>
        </aside>
        <main id="management-main" className={styles.main} tabIndex={-1}>{children}</main>
      </div>
    </div>
  </div>;
}
