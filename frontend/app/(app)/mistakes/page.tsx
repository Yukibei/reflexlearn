import { MistakesWorkspace } from "@/components/mistakes/MistakesWorkspace";
import type { EntryContext } from "@/lib/mistakes/types";

type SearchInput = { [Key in keyof EntryContext]?: string | string[] };
const first = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;

export default async function MistakesPage({ searchParams }: { searchParams: Promise<SearchInput> }) {
  const query = await searchParams;
  const initial: EntryContext = {
    id: first(query.id), topic: first(query.topic)?.slice(0, 120), create: first(query.create),
    resource: first(query.resource), catalog: first(query.catalog), node: first(query.node), question: first(query.question),
  };
  return <MistakesWorkspace initial={initial} />;
}
