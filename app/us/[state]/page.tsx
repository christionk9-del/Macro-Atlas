import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PlacePage } from "@/components/pages/PlacePage";
import { findPlace, inText, seo, STATES } from "@/lib/pages";
import { pageOf, slugOf } from "@/lib/site";

type Props = { params: Promise<{ state: string }> };
export const revalidate = 86400;
export const dynamicParams = false;
export const generateStaticParams = () => STATES.map((s) => ({ state: slugOf(s.name) }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = findPlace("state", (await params).state);
  if (!s) return {};
  return seo(pageOf(s), `${s.name} economy: GDP, income and population`,
    `The economy of ${inText(s)} in figures: GDP, GDP per capita, growth, unemployment, household income, crime, house prices and population, ranked against other US states.`);
}
export default async function Page({ params }: Props) {
  const s = findPlace("state", (await params).state);
  if (!s) notFound();
  return <PlacePage place={s} />;
}
