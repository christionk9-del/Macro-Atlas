import type { MetadataRoute } from "next";
import { metricsFor } from "@/lib/metrics";
import { COMPARISONS, COUNTRIES, hasEnough, STATES } from "@/lib/pages";
import { QUESTIONS, slugOfQuestion } from "@/lib/questions";
import { pageOf, rankingOf, SITE } from "@/lib/site";

export const revalidate = 86400;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const enough = await Promise.all(COUNTRIES.map(hasEnough));
  return [
    "/", "/countries", "/us", "/rankings", "/compare", "/privacy", "/support",
    ...(["country", "state"] as const).flatMap((kind) => metricsFor(kind).map((m) => rankingOf(m.id, kind))),
    ...QUESTIONS.filter((q) => "eras" in q).map((q) => `/questions/${slugOfQuestion(q)}`),
    ...COMPARISONS.map((c) => `/compare/${c.slug}`),
    ...COUNTRIES.filter((_, i) => enough[i]).map(pageOf), ...STATES.map(pageOf),
  ].map((path) => ({ url: SITE + path }));
}
