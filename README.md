# Macro Atlas

An interactive 3D globe for countries and US states. Start from a question or pick a place to see its economy, markets, real estate, crime, demographics and history. Color the map by a measure, play the years, rank places, and compare places or eras.

**Status:** Economics, Markets, News, Real Estate, Crime, Demographics and History work, for 242 countries and territories and for the 50 states and DC. Google 3D Earth turns on when you add its key. Markets shows TradingView charts for stocks, currencies, bonds and commodities on a hosted site.

## Run it

You need Node.js 20.9 or newer.

    npm install
    npm run dev

Open http://localhost:3000. No keys are needed to start.

## Keys

Copy `.env.example` to `.env.local`, paste in what you have, then restart `npm run dev`.

| Key | Needed for | How to get it |
| --- | --- | --- |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Google 3D cities in the 3D and day views | At console.cloud.google.com, create a project, turn on billing, enable **Map Tiles API**, then create an API key under Credentials |
| `APP_USER_AGENT` | Going live | Wikimedia asks every app to identify itself, for example `MacroAtlas/1.0 (you@example.com)` |
| `PRO_PREVIEW_CODE` | Previewing Pro yourself | Make up any long random text, 16 characters or more |
| `STATISTA_API_KEY`, `WORLD_POPULATION_REVIEW_API_KEY`, `BRITANNICA_API_KEY` | Not used yet | Paid or licensed access from each company |

**Protect the Google key.** Visitors can see it. In Google Cloud, restrict it to your website addresses and to Map Tiles API only, and set a daily quota.

## Host it on Vercel

Import the repository at vercel.com/new and deploy. Vercel recognizes Next.js, so keep the default build settings. The app works with no keys.

- Add keys under Project Settings, Environment Variables, then redeploy. The Google key is built into the page, so it does nothing until you do.
- Set `APP_USER_AGENT` before you share the site. It is only sent to Wikipedia by the server.
- World Bank figures are kept for a day and Wikipedia text for a week. If a source is down, the saved figures are shown and the source is tried again after five minutes.
- Live Webull prices and headlines work only when the app is opened inside Claude, so a hosted site hides them.
- To count visits, turn on Analytics in the Vercel project. The code for it is already in `app/layout.tsx`, and it sets no cookies.
- Vercel's free Hobby plan is for personal, non-commercial use.

## App Store
The plan, the store text and what could get the app rejected are in `docs/app-store.md`. If the site starts keeping or sending something new, update `app/privacy/page.tsx` too.

## Where things are

- `lib/metrics.ts`: every map, chart and ranking. Add an entry to add one.
- `lib/adapters/`: live sources (World Bank, Wikipedia), each with a saved fallback in `lib/data/`.
- `components/Globe.tsx` and `lib/globe/paintLayer.ts`: the globe and what is painted on it.
- `assets/states/`: official files behind the state figures, and `history.txt`, the state histories.

- `app/country`, `app/us`, `app/rankings`, `app/compare`, `app/questions`: written pages for reading, sharing and search engines. `lib/pages.ts` holds what they share, including the list of compared pairs.
- `lib/site.ts`: the site's address, used in the sitemap and in every page's canonical link. Change it if the domain changes.
- `lib/view.ts`: what the globe keeps in the address bar, such as `/?country=france&map=gdp`.

## Rebuilding the saved data

Run these in order. `build-states` must follow the two before it, and `build-economy` comes last.

    git clone --depth 1 https://github.com/factbook/factbook.json
    pip download geonamescache --no-deps     # unzip it for cities500.json
    node scripts/build-history.mjs factbook.json
    node scripts/build-demographics.mjs factbook.json cities500.json
    node scripts/build-states.mjs cities500.json
    node scripts/build-economy.mjs factbook.json
    node scripts/build-places.mjs            # names and regions, after any change to the borders files

`npm run build:static` writes the hosted demo, which has no server, to `dist/`.

## Data notes

- **Countries.** GDP, inflation and population are World Bank figures. Growth, unemployment, trade, budgets and history come from the CIA World Factbook, which is written from a US government point of view and closed in February 2026. With a server running, the World Bank also supplies growth, unemployment and trade balance.
- **Government debt.** Each country uses one source for its whole line: the World Bank's quarterly public debt figures (all levels of government, year end), or its central government figure, or the CIA's. Entries that can't be right, such as zeros or a fall from 51% to 0.05%, are dropped, never corrected (`lib/debtSums.ts`). `node scripts/build-debt.mjs factbook.json` renews the saved copy.
- **Central bank rates.** Read from 15 central banks' own published data (`lib/bankRates.ts`), four times a day. The saved copy holds the years before last, and stands in for a bank that doesn't answer. Renew it each January with `node scripts/build-rates.mjs`. Japan shows the overnight call rate, because the bank's data has no series for its target. Left out of CSV files: the Swiss National Bank allows non-commercial use only.
- **States.** GDP is from the Bureau of Economic Analysis (1997 to 2025). Population, births and deaths are Census Bureau estimates to July 2026. Income, work, language, race and age are from the 2024 American Community Survey. Median age is calculated from age groups. Unemployment for November 2026 is preliminary. Religion is a 2014 table from Wikipedia. Life expectancy is CDC, 2021.
- **State histories** were written for this app, not copied from a source. Check them before relying on them.
- **Cities.** The CIA lists only the biggest urban areas, so shorter lists are filled from GeoNames (CC BY 4.0), which usually counts the city alone.
- **Borders** are Natural Earth 1:50m, which shows who controls an area in practice.
- A map uses the chosen year or up to three years before it. Anything older is left gray.
- Keep the Cesium, Google and imagery credits on the screen. Their terms require them.

## Close-up and 3D views

`lib/globe/detail.ts` holds the sources. None needs a key, and visitors' browsers load the tiles directly.

| What | Source | Terms |
|---|---|---|
| Satellite, world, about 10 m a pixel | Sentinel-2 cloudless 2016 by EOX | CC BY 4.0. Later years are non-commercial, so do not switch without checking. Ask EOX before heavy commercial use of their server |
| Aerial photographs, US, about 1 m a pixel | USGS The National Map | Public domain |
| Night lights, 500 m a pixel | NASA GIBS, 2016 | Open, with credit |
| Mountains | Terrain Tiles on AWS | Open, with credit |

The **3D** button uses these with real terrain. With `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` set, 3D and the day view use Google's 3D cities instead.

## Real Estate

`components/RealEstateSection.tsx` shows a Realtor.com link for each country and state, house prices, US listings, and home ownership.
Rebuild its data with `node scripts/build-housing.mjs`, which reads the files in `assets/housing/`:

| File | Source |
|---|---|
| `bis-*.csv` | Bank for International Settlements, 57 countries, by way of github.com/datasets/house-prices-global |
| `fhfa-states.csv` | FHFA House Price Index, by way of github.com/datasets/house-prices-us |
| `realtor-2026-11.csv` | Realtor.com Economic Research, read from FRED's public release tables for November 2026 |
| `acs-2024-5yr-housing.csv` | Census Bureau, tables B25003 and B25077 |
| `census-homeownership.csv` | Census Bureau, Housing Vacancy Survey |
| `eurostat-*.csv`, `ecb-mortgage-rates.csv` | Eurostat and the European Central Bank |

- Realtor.com asks for credit to "Realtor.com Economic Research" with a link to its data library. FRED marks the series as copyrighted, so check the terms before charging for the app.
- To refresh the listings each month, use the FRED API with a free key (series such as ACTLISCOUTX, MEDLISPRITX and MEDDAYONMARTX).
- Realtor.com has no public listings feed. Showing single homes inside the app needs a licensed one.

## The opening screen

- `lib/questions.ts`: the questions at the top. Each one opens an era comparison (`components/Eras.tsx`) or a side-by-side.
- `assets/news.json`: the fallback headlines, for the demo and for when the live feeds are down, written in our own words with a link to each source. They are labelled "Breaking news" for two days after `saved`, then "Headlines".
- `node scripts/build-start.mjs`: picks the Trends from the saved market and housing files and writes `public/data/start.json`.
- `public/extras.js`: Markets, News, Alerts, and live headlines through the viewer's own Webull connection when opened inside Claude.

`npm run build:static` recreates the hosted demo in full.

## Prices, scores and market maps
- `node scripts/build-homes.mjs`: average home prices, rents by home type, the World Bank's rule of law and corruption scores, and the bull and bear maps. It reads `assets/housing/` and `assets/markets/`, and asks the World Bank for the scores.
- `node scripts/build-pe.mjs`: the P/E map, from Aswath Damodaran's yearly country files at NYU Stern. New ones come out each January. Add the rows to `assets/markets/nyu-pe-by-country.csv`, using the median trailing P/E.
- Average home prices cover the US and its states, 14 European countries and the UK. Rents by home type cover the US, the UK and, for other countries in Europe, the capital city only.
- The bull and bear maps compare a price with its own recent average (`lib/trend.ts`). They are our own sums, because TradingView does not let other sites reuse its ratings. A country's Markets drop-down opens TradingView's own rating.

## Market figures that update themselves
`lib/adapters/markets.ts` fetches these on the server, and the pages read them from `/api/markets`, `/api/trend`, `/api/start` and `/api/series/pe`. No keys and no scheduled job are needed.

| Figures | Source | Checked |
| --- | --- | --- |
| Currencies, gold, silver | Open exchange rates (fawazahmed0) | every 6 hours |
| Oil and gas | US Energy Information Administration, through the Datasets project on GitHub | every 6 hours |
| Share price indexes (bull and bear map) | OECD data service, new each month | every 12 hours |
| US 10-year yield | Federal Reserve, through the Datasets project | daily |
| P/E ratios | NYU Stern, new each January | daily |

If a source is down or sends something odd, the site keeps the saved copy in `public/data/` or `lib/data/` and shows its real date. The server logs a line starting `[markets]`. The sums are in `lib/marketSums.ts`, shared with the build scripts that write the saved copies.

Headlines come from `lib/adapters/news.ts`: the public feeds of the US Federal Reserve, the US Bureau of Economic Analysis, the European Central Bank, the Bank of England, the UK Office for National Statistics and the WTO. They are read every 30 minutes and shown in the publisher's own words. `assets/news.json` is the fallback when fewer than two feeds answer.

## Phone alerts
Alerts always work while the site is open. With phone alerts on, they also arrive when it is closed. On an iPhone the site must first be added to the Home Screen (iOS 16.4 or later).

- `lib/push.ts` and `app/api/push/`: turning a device on and off, and the daily check. `public/sw.js` shows the notification. The bell in the top bar switches all alerts on or off (`toggle` in `public/extras.js`). Each alert is set from the Alert button on a country.
- `vercel.json` runs the check once a day at about 14:17 UTC, the most often Vercel's free plan allows. It uses the same daily prices as the site.
- To switch it on: connect Upstash Redis in Vercel's Storage tab, set `CRON_SECRET` to 16 or more random characters, and redeploy. The site makes its own notification keys and keeps them in the database. Losing the database means everyone has to turn alerts on again.
- Stored for each device: its alerts and the notification address its browser gave. Turning alerts off deletes both, and so do 180 days without opening the site. A scrambled IP address is kept for an hour to limit abuse.

## Exports and saved views
The download button opens Save and share. The rules live on the server or in one file each, so they are easy to check.

- **Images** (`lib/exportImage.ts`): the globe and each of our own charts, as PNG or SVG. The title, legend, sources, years and map credits are always drawn. Free images carry a small Macro Atlas mark, and Pro can leave it out. The globe in an SVG is a picture inside it; charts are fully vector. Google's 3D cities and TradingView charts can't be saved, because their owners don't allow it.
- **CSV** (`/api/export`, Pro only): every row has the place, measure, value, unit, observation date, source, link, license and the date we fetched it. Gaps say "No data".
- **Left out of CSV files** (`lib/exportable.ts`): BIS house prices, NYU Stern price-earnings ratios, UN homicide rates, and Realtor.com listings, because their terms limit paid use or are unclear, and gold and silver, which have no free official source. Images of those maps always keep the Macro Atlas mark. World Bank indicators are included, because each one is published under CC BY 4.0. Check the terms for oil and gas prices before selling them.
- **Views** (`lib/view.ts`): the address holds the place, map, year, comparison, colors and look. Shared and saved links also hold the camera. Named views stay in the visitor's browser until there are accounts.
- **Pro** (`lib/pro.ts`): one check on the server. There is no billing yet, so everyone is on Free. The owner can preview Pro at `/pro-preview` with `PRO_PREVIEW_CODE`.

## My portfolio
The visitor's own list of what they hold, opened from the agent hub. It uses no AI and shows while the agents are off.

- Holdings stay in the browser, under `macro-atlas:portfolio`. Nothing about them goes to our server.
- `lib/portfolio/types.ts` holds the one check that the form, the CSV import and the saved copy all pass through. `csv.ts` reads and writes files, and `store.ts` reads and writes the browser's storage.
- Amounts and weights are the visitor's own entries, shown with the date they gave. A gap reads "No data", and nothing is filled in or added up.

## Practice trades
`components/Trade.tsx` and `lib/trade.ts`. Nothing is bought or sold. The trade is kept in the address (`?trade=JPN.l.s.1000`: country, long or short, stocks or currency, dollars), so a link shares it.

## Agents
The robot button in the top bar opens the hub (`components/Agents.tsx`), where visitors switch agents on and open them. Their choice is kept in their browser. To add one that answers questions, give it an entry in `ROLES` in `lib/agents.ts` and its instructions in `ROLE_RULES` in the route below.

`app/api/agents/route.ts` answers questions with Claude, using only this site's figures. Those agents show "Not available yet" until `ANTHROPIC_API_KEY` and `AGENT_MODEL` are both set. It accepts questions from the site's own pages only, with 12 per visitor every ten minutes on each server. The real ceiling on cost is the spend limit in the Claude Console.
