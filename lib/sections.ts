// The drop-down tree. `phase` is the build phase that will fill the section, or 0 once it is live.
export interface SubSection { id: string; label: string; covers: string; phase: number }
export interface Section { id: string; label: string; subs: SubSection[] }

export const SECTIONS: Section[] = [
  { id: "economics", label: "Economics", subs: [
    { id: "overview", label: "Overview", covers: "GDP, GDP per capita, GDP growth", phase: 0 },
    { id: "prices", label: "Prices", covers: "Inflation, interest rate", phase: 0 },
    { id: "labor", label: "Labor", covers: "Unemployment, labor force", phase: 0 },
    { id: "trade", label: "Trade", covers: "Exports, imports, trade balance", phase: 0 },
    { id: "government", label: "Government", covers: "Debt-to-GDP, budget balance", phase: 0 },
  ] },
  { id: "markets", label: "Markets", subs: [] },
  { id: "news", label: "News", subs: [] },
  { id: "realestate", label: "Real Estate", subs: [] },
  { id: "crime", label: "Crime and Law", subs: [] },
  { id: "demographics", label: "Demographics", subs: [
    { id: "population", label: "Population", covers: "Total, growth, density, world rank", phase: 0 },
    { id: "age", label: "Age", covers: "Median age, age breakdown", phase: 0 },
    { id: "health", label: "Health", covers: "Life expectancy, births, deaths, fertility", phase: 0 },
    { id: "society", label: "Society", covers: "Urban vs rural, languages, religions, ethnic groups", phase: 0 },
    { id: "cities", label: "Cities", covers: "Five largest", phase: 0 },
  ] },
  { id: "history", label: "History", subs: [
    { id: "summary", label: "Summary", covers: "Short history", phase: 0 },
    { id: "timeline", label: "Timeline", covers: "Key events", phase: 0 },
    { id: "government", label: "Government and independence", covers: "How the state was formed", phase: 0 },
    { id: "conflicts", label: "Major conflicts", covers: "Wars and disputes", phase: 0 },
    { id: "article", label: "Full article", covers: "Link to the source", phase: 0 },
  ] },
];
