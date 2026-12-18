import { TutorialLibrary } from "@/components/resource/courses/TutorialLibrary";

export default async function Page({ searchParams }: { searchParams: Promise<{ course?: string }> }) {
  const params = await searchParams;
  return <TutorialLibrary key={params.course ?? ""} initialCourse={params.course ?? ""} />;
}
