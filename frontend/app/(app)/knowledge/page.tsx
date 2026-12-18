import { KnowledgeWorkspace } from "@/components/knowledge/KnowledgeWorkspace";

export default async function KnowledgePage({ searchParams }: {
  searchParams: Promise<{ document?: string }>;
}) {
  const query = await searchParams;
  return <KnowledgeWorkspace initialDocument={query.document ?? ""} />;
}
