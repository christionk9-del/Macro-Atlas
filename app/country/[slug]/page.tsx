import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PlacePage } from "@/components/pages/PlacePage";
import { COUNTRIES, findPlace, hasEnough, inText, seo } from "@/lib/pages";
import { pageOf, slugOf } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };
export const revalidate = 86400;
export const dynamicParams = false;
export const generateStaticParams = () => COUNTRIES.map((c) => ({ slug: slugOf(c.name) }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = findPlace("country", (await params).slug);
  if (!c) return {};
  return seo(pageOf(c), `${c.name} economy: GDP, inflation and population`,
    `The economy of ${inText(c)} in figures: GDP, GDP per capita, growth, inflation, unemployment, trade and population, with world ranks, charts since 1990 and a short history.`, await hasEnough(c));
}
export default async function Page({ params }: Props) {
  const c = findPlace("country", (await params).slug);
  if (!c) notFound();
  return <PlacePage place={c} />;
}
