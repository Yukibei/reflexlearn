import type { LibraryEntry, LibraryTopic } from "@/lib/resourceLibraryApi";

export function groupTopicResources(topics: LibraryTopic[], resources: LibraryEntry[]) {
  return topics.map((topic) => ({
    topic,
    items: resources.filter((item) => item.topic_id === topic.topic_id),
  }));
}
