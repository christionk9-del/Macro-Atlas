import type { ReactNode } from "react";
import { absolute } from "@/lib/pages";

export const link = "underline decoration-white/35 underline-offset-2 hover:decoration-ink";
const NAV = [["/countries", "Countries"], ["/us", "US states"], ["/rankings", "Rankings"], ["/compare", "Compare"]];

/** The frame around every written page. Links to the globe load it fresh, as it needs its own scripts. */
export function Shell({ trail, title, lead, globe, children }: { trail: [string, string][]; title: string; lead?: ReactNode; /** This view on the globe. */ globe?: string; children: ReactNode }) {
  const path = [["/", "Macro Atlas"], ...trail];
  return (
    <div className="min-h-dvh">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-10 focus:bg-card focus:px-3 focus:py-2">Skip to the content</a>
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 px-4 py-1.5">
          <a href="/" className="flex min-h-11 items-center text-lg font-bold tracking-tight">Macro<span className="text-gold">Atlas</span></a>
          <nav aria-label="Main" className="-mx-2 flex flex-wrap text-sm">
            {NAV.map(([href, label]) => <a key={href} href={href} className="flex min-h-11 items-center rounded px-2 text-ink/85 hover:text-ink">{label}</a>)}
          </nav>
        </div>
      </header>
      <main id="content" className="mx-auto max-w-5xl px-4 pt-5 pb-14">
        <nav aria-label="Breadcrumb" className="text-[13px] text-mute">
          <ol className="flex flex-wrap gap-x-2">
            {path.map(([href, label], i) => <li key={href}>{i > 0 && <span aria-hidden="true" className="mr-2">/</span>}{i < path.length - 1 ? <a href={href} className="hover:text-ink">{label}</a> : <span aria-current="page">{label}</span>}</li>)}
          </ol>
        </nav>
        <h1 className="mt-4 text-3xl leading-tight font-bold tracking-tight text-balance md:text-4xl">{title}</h1>
        {lead && <div className="mt-3 max-w-[68ch] text-[15.5px] leading-relaxed text-ink/90">{lead}</div>}
        {globe && <a href={globe} className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-gold px-4 text-sm font-semibold text-abyss hover:brightness-110">See it on the globe</a>}
        {children}
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto max-w-5xl px-4 py-6 text-[13px] leading-relaxed text-mute">
          <p>Every figure shows its source and year. A gap reads &ldquo;No data&rdquo;. For learning, not investment advice.</p>
          <p className="flex gap-x-5">{[["/privacy", "Privacy"], ["/support", "Support"]].map(([href, label]) => <a key={href} href={href} className="flex min-h-11 items-center hover:text-ink">{label}</a>)}</p>
        </div>
      </footer>
      <JsonLd data={{
        "@context": "https://schema.org", "@type": "BreadcrumbList",
        itemListElement: path.map(([href, name], i) => ({ "@type": "ListItem", position: i + 1, name, item: absolute(href) })),
      }} />
    </div>
  );
}

export const JsonLd = ({ data }: { data: object }) =>
  <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;

export function Part({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return <section id={id} className="mt-11"><h2 className="mb-3 text-xl font-bold tracking-tight">{title}</h2>{children}</section>;
}
export function Source({ name, url, saved }: { name: string; url: string; saved?: string | null }) {
  return <><a href={url} target="_blank" rel="noreferrer" className={link}>{name}</a>{saved && `, saved ${saved}`}</>;
}
export function Links({ items }: { items: { href: string; label: string }[] }) {
  return <ul className="grid grid-cols-2 gap-x-6 text-[14.5px] sm:grid-cols-3 md:grid-cols-4">{items.map((i) => <li key={i.href}><a href={i.href} className="flex min-h-10 items-center py-1 leading-snug text-ink/90 hover:text-ink hover:underline">{i.label}</a></li>)}</ul>;
}
