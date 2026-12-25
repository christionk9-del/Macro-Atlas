import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RankingPage, rankingTitle } from "@/components/pages/RankingPage";
import { metricsFor } from "@/lib/metrics";
import { MEANING, seo } from "@/lib/pages";
import { rankingOf } from "@/lib/site";

type Props = { params: Promise<{ metric: string }> };
const KIND = "country";
const find = (id: string) => metricsFor(KIND).find((m) => m.id === id);
export const revalidate = 86400;
export const dynamicParams = false;
export const generateStaticParams = () => metricsFor(KIND).map((m) => ({ metric: m.id }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const m = find((await params).metric);
  if (!m) return {};
  const title = rankingTitle(m, KIND);
  return seo(rankingOf(m.id, KIND), `${title}: full ranking and map`, `${title}, ranked, with the year of each figure and its source. ${MEANING[m.id]}`);
}
export default async function Page({ params }: Props) {
  const m = find((await params).metric);
  if (!m) notFound();
  return <RankingPage metric={m} kind={KIND} />;
}
