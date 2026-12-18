import { AdminShell } from "@/components/management/AdminShell";

export default function ManagementLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
