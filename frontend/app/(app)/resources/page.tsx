import { ResourceLibrary } from "@/components/resource/library/ResourceLibrary";

export default async function ResourcesPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; q?: string }>;
}) {
  const query = await searchParams;
  return <ResourceLibrary key={`${query.view ?? "discover"}:${query.q ?? ""}`} initialMode={query.view === "mine" ? "mine" : "discover"} initialQuery={query.q ?? ""} />;
}
