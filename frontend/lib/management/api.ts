import { apiJson } from "@/lib/apiClient";
import type { AnnouncementInput, AnnouncementPage, ManagedAnnouncement, ManagementOverview, UserPage, UserRoleFilter, UserStatusFilter, AnnouncementFilter } from "./types";

const base = `${process.env.NEXT_PUBLIC_API_BASE ?? "/api"}/admin`;
export const getManagementOverview = (token: string, signal?: AbortSignal) => apiJson<ManagementOverview>(`${base}/overview`, token, { cache: "no-store", signal });
export const getManagedUsers = (token: string, query: string, page: number, role: UserRoleFilter, status: UserStatusFilter, signal?: AbortSignal) => apiJson<UserPage>(`${base}/users?q=${encodeURIComponent(query)}&page=${page}&role=${role}&status=${status}`, token, { cache: "no-store", signal });
export const setUserDisabled = (token: string, userId: string, disabled: boolean) => apiJson<{ disabled: boolean }>(`${base}/users/${encodeURIComponent(userId)}/status`, token, { method: "PATCH", body: JSON.stringify({ disabled }) });
export const getManagedAnnouncements = (token: string, page: number, state: AnnouncementFilter, signal?: AbortSignal) => apiJson<AnnouncementPage>(`${base}/announcements?page=${page}&state=${state}`, token, { cache: "no-store", signal });
export const saveAnnouncement = (token: string, body: AnnouncementInput, id?: number) => apiJson<ManagedAnnouncement>(`${base}/announcements${id ? `/${id}` : ""}`, token, { method: id ? "PUT" : "POST", body: JSON.stringify(body) });
export const changeAnnouncementState = (token: string, item: ManagedAnnouncement, action: "publish" | "withdraw") => apiJson<ManagedAnnouncement>(`${base}/announcements/${item.announcement_id}/state`, token, { method: "POST", body: JSON.stringify({ action, expected_version: item.version }) });
