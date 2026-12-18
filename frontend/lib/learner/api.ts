import { apiJson } from "@/lib/apiClient";
import type { AccountDetails, AccountInfo, AnnouncementList, Dossier, GrowthWorkspace, ProfileWorkspace } from "./types";

const base = process.env.NEXT_PUBLIC_API_BASE ?? "/api";
export const getProfileWorkspace = (token: string, signal?: AbortSignal) =>
  apiJson<ProfileWorkspace>(`${base}/profile/workspace`, token, { cache: "no-store", signal });
export const saveDossier = (token: string, dossier: Dossier) =>
  apiJson<Dossier>(`${base}/profile/goals/${encodeURIComponent(dossier.goal_id)}`, token, {
    method: "PUT", body: JSON.stringify({ expected_version: dossier.version, knowledge: dossier.knowledge, preferences: { ...dossier.preferences, language: dossier.preferences.language ?? "zh" } }),
  });
export const getGrowthWorkspace = (token: string, signal?: AbortSignal) =>
  apiJson<GrowthWorkspace>(`${base}/growth/workspace`, token, { cache: "no-store", signal });
export const getAccount = (token: string, signal?: AbortSignal) =>
  apiJson<AccountInfo>(`${base}/account`, token, { cache: "no-store", signal });
export const saveAccount = (token: string, details: AccountDetails) =>
  apiJson<AccountInfo>(`${base}/account`, token, { method: "PUT", body: JSON.stringify(details) });
export const getAnnouncements = (token: string, signal?: AbortSignal) =>
  apiJson<AnnouncementList>(`${base}/notifications`, token, { cache: "no-store", signal });
export const readAnnouncement = (token: string, id: number) =>
  apiJson<AnnouncementList>(`${base}/notifications/${id}/read`, token, { method: "POST" });
