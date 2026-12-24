// Writes public/data/start.json: the saved headlines and the Trends list on the opening screen.
// Trends are picked from the saved market and housing files, so they move when those are refreshed.
import { readFileSync, writeFileSync } from "node:fs";
const read = (f) => JSON.parse(readFileSync(f, "utf8"));
const m = read("public/data/markets.json"), housing = read("lib/data/housing.json"), news = read("assets/news.json");
const names = Object.fromEntries(read("public/data/countries.geojson").features.map(({ properties: p }) => [p.iso3, p.name]));
const pct = (a, b) => Number(((b / a - 1) * 100).toFixed(1));
const day = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

// The most traded currencies that have an economy of their own on the map.
const FX = { JPY: ["JPN", "Japanese yen"], GBP: ["GBR", "British pound"], EUR: ["DEU", "Euro"], CNY: ["CHN", "Chinese yuan"], CAD: ["CAN", "Canadian dollar"], AUD: ["AUS", "Australian dollar"], NZD: ["NZL", "New Zealand dollar"], CHF: ["CHE", "Swiss franc"], SEK: ["SWE", "Swedish krona"], NOK: ["NOR", "Norwegian krone"], MXN: ["MEX", "Mexican peso"], BRL: ["BRA", "Brazilian real"], INR: ["IND", "Indian rupee"], KRW: ["KOR", "South Korean won"], ZAR: ["ZAF", "South African rand"], TRY: ["TUR", "Turkish lira"], PLN: ["POL", "Polish zloty"], IDR: ["IDN", "Indonesian rupiah"], THB: ["THA", "Thai baht"], CLP: ["CHL", "Chilean peso"], COP: ["COL", "Colombian peso"] };
const moves = Object.entries(FX).filter(([c]) => m.fx[c]?.[0] && m.fx[c].at(-1))
  .map(([c, [iso3, name]]) => ({ iso3, name, change: pct(1 / m.fx[c][0], 1 / m.fx[c].at(-1)), line: m.fx[c].filter(Boolean).map((v) => 1 / v) }))
  .sort((a, b) => b.change - a.change);
const homes = Object.entries(housing.countries).filter(([, c]) => c.realYear != null)
  .map(([iso3, c]) => ({ iso3, change: c.realYear, at: c.at, line: c.real.slice(-10).map((p) => p[1]) })).sort((a, b) => b.change - a.change);
const thin = (l) => { const step = Math.max(1, Math.floor(l.length / 24)); const out = l.filter((_, i) => i % step === 0); if (out.at(-1) !== l.at(-1)) out.push(l.at(-1)); const [a, b] = [Math.min(...out), Math.max(...out)]; return out.map((v) => Math.round(((v - a) / (b - a || 1)) * 100)); };
const com = (id) => { const s = m.com[id]; return { change: pct(s[0][1], s.at(-1)[1]), at: day(s.at(-1)[0]), line: s.map((p) => p[1]) }; };

const fxAt = day(m.dates.at(-1)), best = moves[0], worst = moves.at(-1);
const trends = [
  { label: "Oil (WTI)", note: "Price", ...com("wti"), iso3: "USA", section: "markets", topic: "commodities", item: "wti" },
  { label: "Gold", note: "Price", ...com("gold"), iso3: "USA", section: "markets", topic: "commodities", item: "gold" },
  { label: best.name, note: "Strongest major currency against the dollar", change: best.change, at: fxAt, line: best.line, iso3: best.iso3, section: "markets", topic: "currency" },
  { label: worst.name, note: "Weakest major currency against the dollar", change: worst.change, at: fxAt, line: worst.line, iso3: worst.iso3, section: "markets", topic: "currency" },
  { label: `${names[homes[0].iso3]} homes`, note: "Fastest-rising house prices, after inflation", change: homes[0].change, at: homes[0].at, line: homes[0].line, iso3: homes[0].iso3, section: "realestate" },
  { label: `${names[homes.at(-1).iso3]} homes`, note: "Fastest-falling house prices, after inflation", change: homes.at(-1).change, at: homes.at(-1).at, line: homes.at(-1).line, iso3: homes.at(-1).iso3, section: "realestate" },
].map((t) => ({ ...t, line: thin(t.line) }));
writeFileSync("public/data/start.json", JSON.stringify({ news, trends }));
for (const t of trends) console.log(t.label, `${t.change}%`, t.at);
