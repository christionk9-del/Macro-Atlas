// Markets, News and Alerts for Macro Atlas. Plain script, loaded before app.js.
// app.js calls MacroExtras.mount(element, place, "markets" | "news") and MacroExtras.alerts(place).
{
  // Country stock funds traded in the US, in dollars.
  const ETF = {
    USA: "SPY", CAN: "EWC", MEX: "EWW", BRA: "EWZ", ARG: "ARGT", CHL: "ECH", COL: "COLO", PER: "EPU",
    GBR: "EWU", DEU: "EWG", FRA: "EWQ", ITA: "EWI", ESP: "EWP", NLD: "EWN", CHE: "EWL", SWE: "EWD",
    BEL: "EWK", AUT: "EWO", IRL: "EIRL", DNK: "EDEN", NOR: "NORW", FIN: "EFNL", POL: "EPOL", GRC: "GREK",
    TUR: "TUR", ISR: "EIS", SAU: "KSA", ARE: "UAE", QAT: "QAT", KWT: "KWT", ZAF: "EZA", JPN: "EWJ",
    CHN: "MCHI", HKG: "EWH", TWN: "EWT", KOR: "EWY", IND: "INDA", IDN: "EIDO", MYS: "EWM", PHL: "EPHE",
    SGP: "EWS", THA: "THD", VNM: "VNM", AUS: "EWA", NZL: "ENZL",
  };
  // TradingView needs the exchange too. Funds not listed here trade on NYSE Arca, which it calls AMEX.
  const LISTED = {
    TUR: "NASDAQ", UAE: "NASDAQ", QAT: "NASDAQ", MCHI: "NASDAQ", ENZL: "NASDAQ",
    ECH: "CBOE", EDEN: "CBOE", EFNL: "CBOE", KWT: "CBOE", INDA: "CBOE", VNM: "CBOE",
  };
  // Countries whose 10-year yield has a TradingView page, by two-letter code.
  const YIELD = {
    USA: "US", CAN: "CA", MEX: "MX", BRA: "BR", GBR: "GB", DEU: "DE", FRA: "FR", ITA: "IT", ESP: "ES", NLD: "NL",
    CHE: "CH", SWE: "SE", BEL: "BE", AUT: "AT", IRL: "IE", DNK: "DK", NOR: "NO", FIN: "FI", POL: "PL", GRC: "GR",
    PRT: "PT", TUR: "TR", ZAF: "ZA", JPN: "JP", CHN: "CN", TWN: "TW", KOR: "KR", IND: "IN", IDN: "ID", MYS: "MY",
    SGP: "SG", THA: "TH", AUS: "AU", NZL: "NZ",
  };
  // Yields TradingView lets other sites show: official series from the Federal Reserve's FRED. Its live ones are blocked.
  const FRED = {
    USA: "DGS10", AUS: "AU", CAN: "CA", CHE: "CH", DEU: "DE", ESP: "ES", FRA: "FR", GBR: "GB", GRC: "GR", ITA: "IT", JPN: "JP", NOR: "NO",
  };
  const NO_FX = ["BTN", "IMP", "JEP", "KGS", "SSP", "ZWG"]; // not on TradingView
  const COM = {
    wti: { tv: "TVC:USOIL", name: "Crude oil (WTI)", unit: "a barrel", src: "eia", match: /petroleum|crude oil/i },
    brent: { tv: "TVC:UKOIL", name: "Crude oil (Brent)", unit: "a barrel", src: "eia", match: /petroleum|crude oil/i },
    gas: { tv: "OANDA:NATGASUSD", name: "Natural gas (Henry Hub)", unit: "per million BTU", src: "eia", match: /natural gas/i },
    gold: { tv: "OANDA:XAUUSD", name: "Gold", unit: "an ounce", src: "fx", match: /\bgold\b/i },
    silver: { tv: "OANDA:XAGUSD", name: "Silver", unit: "an ounce", src: "fx", match: /\bsilver\b/i },
  };
  const SRC = {
    fx: ["Open exchange rates (fawazahmed0)", "https://github.com/fawazahmed0/exchange-api"],
    eia: ["US Energy Information Administration", "https://www.eia.gov"],
    us10: ["US 10-year yield, monthly, Federal Reserve", "https://github.com/datasets/bond-yields-us-10y"],
  };
  const SERVER = "Webull";

  // ---------- small helpers ----------
  const h = (tag, props = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (k === "class") e.className = v;
      else e.setAttribute(k, v === true ? "" : v);
    }
    e.append(...kids.flat().filter((k) => k != null && k !== false));
    return e;
  };
  const svg = (tag, props) => {
    const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(props)) e.setAttribute(k, v);
    return e;
  };
  const link = (text, url) => h("a", { href: url, target: "_blank", rel: "noreferrer" }, text);
  const num = (x) => {
    const a = Math.abs(x), d = a >= 1000 ? 0 : a >= 20 ? 2 : a >= 0.01 ? 4 : 6;
    return x.toLocaleString("en-US", { minimumFractionDigits: a >= 20 && a < 1000 ? 2 : 0, maximumFractionDigits: d });
  };
  const usd = (x) => "$" + x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const day = (s) => new Date(s.length === 10 ? s + "T12:00:00" : s)
    .toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const signed = (x) => (x < 0 ? "\u2212" : "+") + Math.abs(x).toFixed(2) + "%";
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem("macro-atlas:" + k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem("macro-atlas:" + k, JSON.stringify(v)); return true; } catch { return false; } },
  };

  // ---------- data ----------
  const files = {};
  const read = (name, how) => fetch(window.MACRO_FILES?.[name] ?? `./data/${name}.json`, how)
    .then((r) => { if (!r.ok) throw Error(r.status); return r.json(); });
  const load = (name) => files[name] ??= read(name).catch((e) => { delete files[name]; throw e; });
  const zip = (m, code) => m.dates.map((d, i) => [d, m.fx[code]?.[i]]).filter((p) => p[1] != null);

  // Live data goes through the viewer's own Webull connection, and only after they ask for it.
  let mcp;
  // Only pages opened inside Claude can reach Webull. The Next.js app sets MACRO_FILES, so there the bridge must be present.
  const canLive = !window.MACRO_FILES || !!window.claude?.use;
  let live = canLive && store.get("live", false);
  const connect = () => mcp ??= Promise.race([
    Promise.resolve(window.claude?.use?.("mcp") ?? null),
    new Promise((r) => setTimeout(r, 20000, null)),
  ]).then((m) => { if (!m) mcp = null; return m; });
  async function call(tool, input) {
    const m = await connect();
    if (!m) throw { code: "unavailable" };
    const r = await m.callTool(SERVER, tool, input);
    const p = r?.payload ?? r?.content?.find((c) => c.type === "text")?.text;
    return typeof p === "string" ? JSON.parse(p) : p;
  }
  const why = (e) => e?.code === "unavailable" || e?.code === "server_not_connected"
    ? "Live data needs Webull connected to your Claude account, and you signed in."
    : /consent|denied|permission|authz/i.test(e?.code ?? "") ? "Webull access was not allowed, so there is no live data."
    : "Live data did not load.";
  const snapshot = async (symbols) => {
    const rows = await call("get_stock_snapshot", {
      symbols: symbols.join(","), category: "US_ETF", extend_hour_required: false, overnight_required: false,
    });
    return Object.fromEntries((Array.isArray(rows) ? rows : rows?.result ?? []).map((q) => [q.symbol, q]));
  };
  const goLive = (after) => !canLive ? "" : h("button", {
    type: "button", class: "mx-btn", onclick: () => { live = true; store.set("live", true); after(); },
  }, "Load live data from Webull");

  // ---------- chart ----------
  function chart(points, format, name, onPoint) {
    const W = 300, H = 120, ys = points.map((p) => p[1]);
    const lo = Math.min(...ys), hi = Math.max(...ys), pad = (hi - lo || Math.abs(hi) || 1) * 0.08;
    const t = points.map((p) => +new Date(p[0]));
    const X = (i) => (t.at(-1) === t[0] ? W / 2 : (t[i] - t[0]) / (t.at(-1) - t[0]) * W);
    const Y = (v) => H - (v - lo + pad) / (hi - lo + 2 * pad) * H;
    const d = points.map((p, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join("");
    const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", role: "img",
      "aria-label": `${name}: ${format(ys[0])} on ${day(points[0][0])}, ${format(ys.at(-1))} on ${day(points.at(-1)[0])}` });
    s.append(
      svg("path", { d: `${d}L${W} ${H}L0 ${H}Z`, fill: "#6aaeff", "fill-opacity": "0.13" }),
      svg("path", { d, fill: "none", stroke: "#6aaeff", "stroke-width": "2", "vector-effect": "non-scaling-stroke", "stroke-linejoin": "round" }),
    );
    const mark = h("i", { class: "mx-mark" }), read = h("span", { class: "mx-read" });
    const box = h("div", { class: "mx-plot" }, s, mark);
    const rest = () => { mark.style.display = "none"; onPoint(points.at(-1)); read.textContent = `Low ${format(lo)}, high ${format(hi)}`; };
    const move = (e) => {
      const r = box.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W;
      let i = 0;
      points.forEach((_, j) => { if (Math.abs(X(j) - x) < Math.abs(X(i) - x)) i = j; });
      mark.style.cssText = `display:block;left:${X(i) / W * 100}%;top:${Y(ys[i]) / H * 100}%`;
      onPoint(points[i]);
      read.textContent = `${day(points[i][0])}: ${format(ys[i])}`;
    };
    box.addEventListener("pointermove", move);
    box.addEventListener("pointerdown", move);
    box.addEventListener("pointerleave", rest);
    box.addEventListener("pointercancel", rest);
    rest();
    return h("figure", {}, box, h("figcaption", {},
      h("span", {}, day(points[0][0])), h("span", {}, day(points.at(-1)[0]))), read);
  }

  const RANGES = [["1M", 31], ["6M", 184], ["1Y", 400]];
  let range = 400;
  function priced({ title, points, format, note, source, lowIs, ranges = true }) {
    const box = h("div");
    const draw = () => {
      const from = +new Date(points.at(-1)[0]) - range * 864e5;
      const shown = ranges ? points.filter((p) => +new Date(p[0]) >= from) : points;
      const [a, b] = [shown[0], shown.at(-1)], move = (b[1] / a[1] - 1) * 100;
      const when = h("span", {}), big = h("b", { class: "mx-big" });
      const point = (p) => { when.textContent = day(p[0]); big.textContent = format(p[1]); };
      point(b);
      box.replaceChildren(
        h("div", { class: "mx-head" }, h("span", {}, title), when),
        h("div", { class: "mx-head" }, big,
          ranges && h("div", { class: "mx-ranges", role: "group", "aria-label": "Time shown" }, RANGES.map(([l, n]) =>
            h("button", { type: "button", "aria-pressed": String(n === range), onclick: () => { range = n; draw(); } }, l)))),
        shown.length > 1 && lowIs !== undefined ? h("p", { class: "mx-note" }, lowIs(move)) : "",
        shown.length > 1 ? chart(shown, format, title, point) : "",
        note ? h("p", { class: "mx-note" }, note) : "",
        source ? h("p", { class: "mx-src" }, source) : "",
      );
    };
    draw();
    return box;
  }

  // ---------- Markets ----------
  const home = (place) => (place.kind === "state" ? "USA" : place.iso3);
  const tv = (sym) => `https://www.tradingview.com/symbols/${sym}/`;
  // TradingView's own embed, loaded only when someone opens a market. The demo inside Claude blocks outside scripts.
  const embeds = !!window.MACRO_FILES;
  function tradingView(symbol, name, { range = "12M", instead, compare = [], widget = "advanced-chart", options } = {}) {
    const box = h("div", { class: "tradingview-widget-container", role: "group", "aria-label": `TradingView chart of ${name}` },
      h("div", { class: "tradingview-widget-container__widget" }));
    const js = h("script", { src: "https://s3.tradingview.com/external-embedding/embed-widget-" + widget + ".js", async: true });
    js.textContent = JSON.stringify(options ?? {
      autosize: true, symbol, interval: "D", range, timezone: "exchange", theme: "dark", style: "3", locale: "en",
      ...(compare.length ? { compareSymbols: compare.map((symbol) => ({ symbol, position: "SameScale" })) } : {}),
      hide_side_toolbar: true, hide_top_toolbar: true, hide_volume: true, withdateranges: true, allow_symbol_change: false, save_image: false, calendar: false, support_host: "https://www.tradingview.com",
    });
    js.onerror = () => frame.replaceWith(h("p", { class: "mx-note" }, "The TradingView chart did not load. An ad blocker may be stopping it."), instead?.() ?? "");
    box.append(js);
    const frame = h("div", { class: widget === "advanced-chart" ? "mx-tv mx-chart" : "mx-tv" }, box); // the embed resizes its own container, so the height is set outside it
    return frame;
  }
  // Currency codes by country, from the market file. It loads once the page is up.
  let codes = {};
  load("markets").then((m) => { codes = m.cur; }, () => {});
  const symbolOf = (ticker) => `${LISTED[ticker] ?? "AMEX"}:${ticker}`;
  function market(iso) {
    const ticker = ETF[iso], code = codes[iso] && codes[iso] !== "USD" ? codes[iso] : null;
    return { fund: ticker ? { ticker, symbol: symbolOf(ticker) } : null, code, pair: code && !NO_FX.includes(code) ? `FX_IDC:${code}USD` : null };
  }
  const TOPICS = [["stocks", "Stocks"], ["currency", "Currency"], ["bonds", "Bonds"], ["commodities", "Commodities"]];
  let topic = "stocks", wanted = null; // wanted: a commodity to open first, once

  function markets(root, place, life) {
    const iso = home(place), body = h("div", { "aria-live": "polite" });
    const pick = h("div", { class: "mx-tabs", role: "group", "aria-label": "Market" }, TOPICS.map(([id, label]) =>
      h("button", { type: "button", "data-id": id, onclick: () => { topic = id; show(); } }, label)));
    root.append(pick, place.kind === "state" ? h("p", { class: "mx-note" }, "Markets are national, so these are for the United States.") : "", body);
    let turn = 0;
    const show = () => {
      for (const b of pick.children) b.setAttribute("aria-pressed", String(b.dataset.id === topic));
      const mine = ++turn;
      const put = (...k) => { if (mine === turn && !life.done) body.replaceChildren(...k); };
      body.replaceChildren(h("p", { class: "mx-note" }, "Loading"));
      if (topic === "stocks") return stocks(iso, put, () => mine === turn && !life.done, show);
      load("markets").then(async (m) => {
        if (topic === "currency") put(...currency(m, iso));
        else if (topic === "bonds") put(...bonds(m, iso));
        else put(...commodities(m, await load("economy").catch(() => ({})), iso));
      }).catch(() => put(h("p", {}, "Market data did not load. "), h("button", { type: "button", class: "mx-btn", onclick: show }, "Try again")));
    };
    show();
  }

  async function stocks(iso, put, alive, again) {
    const sym = ETF[iso];
    if (!sym) return put(h("p", { class: "mx-note" }, "No US-listed fund tracks this country's stock market on its own."));
    const what = h("p", { class: "mx-note" }, iso === "USA" ? "SPY tracks the S&P 500." : `${sym} is a US-listed fund that holds this country's stocks. Its price is in US dollars.`);
    const page = h("p", { class: "mx-src" }, link(`Open ${sym} on TradingView`, tv(sym)));
    if (!live) return put(embeds ? tradingView(symbolOf(sym), sym) : "", what, goLive(again), page);
    try {
      const [bars, first] = await Promise.all([
        call("get_stock_bars", { symbols: [sym], category: "US_ETF", timespan: "D", count: 260 }), snapshot([sym]),
      ]);
      const past = (bars?.result?.[0]?.result ?? []).map((b) => [b.time.slice(0, 10), +b.close]).filter((p) => p[1] > 0).reverse();
      const paint = (q) => {
        const now = +q.price, at = new Date(+q.last_trade_time), ratio = +q.change_ratio * 100;
        const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(at);
        const pts = [...past.filter((p) => p[0] < today), [today, now]];
        put(
          h("p", { class: "mx-day " + (ratio < 0 ? "down" : "up") }, `${signed(ratio)} on the day`),
          priced({ title: sym, points: pts, format: usd, lowIs: (x) => `${signed(x)} over the time shown` }),
          h("p", { class: "mx-src" }, `Webull, last trade ${at.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`),
          what, page,
        );
      };
      if (!first[sym]) throw 0;
      paint(first[sym]);
      let last = first[sym].last_trade_time;
      const timer = setInterval(async () => {
        if (!alive()) return clearInterval(timer);
        if (document.hidden) return;
        const q = (await snapshot([sym]).catch(() => ({})))[sym];
        if (q && q.last_trade_time !== last && alive()) { last = q.last_trade_time; paint(q); }
      }, 60000);
    } catch (e) {
      put(h("p", { class: "mx-note" }, why(e)), h("button", { type: "button", class: "mx-btn", onclick: again }, "Try again"), what, page);
    }
  }

  function currency(m, iso) {
    const code = m.cur[iso];
    if (code === "USD") {
      const list = ["EUR", "JPY", "GBP", "CNY", "CAD", "MXN"].filter((c) => m.fx[c]);
      return [embeds ? tradingView("FX_IDC:USDEUR", "one US dollar in euros") : "",
        h("p", { class: "mx-note" }, iso === "USA" ? "What one US dollar buys:" : "This place uses the US dollar. What one dollar buys:"),
        h("dl", {}, list.map((c) => h("div", { class: "mx-row" }, h("dt", {}, c), h("dd", {}, num(m.fx[c].at(-1)))))),
        src("fx", m.asOf)];
    }
    if (!code || !m.fx[code]) return [h("p", { class: "mx-note" }, "No reliable exchange rate for this currency.")];
    const saved = () => priced({
      title: `1 US dollar in ${code}`, points: zip(m, code), format: num,
      lowIs: (x) => Math.abs(x) < 0.5 ? "Little changed against the dollar" : `The dollar buys ${Math.abs(x).toFixed(1)}% ${x > 0 ? "more" : "less"}, so ${code} is ${x > 0 ? "weaker" : "stronger"}`,
      source: src("fx", m.asOf),
    });
    if (!embeds || NO_FX.includes(code)) return [saved()];
    return [tradingView(`FX_IDC:USD${code}`, `one US dollar in ${code}`, { instead: saved }),
      h("p", { class: "mx-note" }, `What one US dollar costs in ${code}. When the line rises, ${code} is getting weaker.`),
      h("p", { class: "mx-src" }, "TradingView")];
  }
  const src = (id, date) => h("span", { class: "mx-src" }, link(...SRC[id]), date ? `, ${day(date)}` : "");

  function bonds(m, iso) {
    const out = [], cc = YIELD[iso], own = embeds && FRED[iso];
    const us = () => priced({ title: "US 10-year yield", points: m.us10y, format: (x) => x.toFixed(2) + "%", ranges: false, source: src("us10") });
    const yields = (id, instead) => {
      const code = id === "USA" ? FRED.USA : `IRLTLT01${FRED[id]}M156N`;
      return [tradingView(`FRED:${code}`, "the 10-year government bond yield", { range: "60M", instead }),
        h("p", { class: "mx-note" }, `10-year government bond yield, in percent. ${id === "USA" ? "Daily." : "A monthly average, published some weeks later."}`),
        h("p", { class: "mx-src" }, link(id === "USA" ? "Federal Reserve, through FRED" : "OECD, through FRED", `https://fred.stlouisfed.org/series/${code}`), ", on TradingView")];
    };
    const live = cc && iso !== "USA" ? h("p", { class: "mx-src" }, link("See the live yield on TradingView", tv(`TVC-${cc}10Y`))) : "";
    if (own) return [...yields(iso, iso === "USA" ? us : undefined), live];
    if (iso !== "USA") out.push(h("p", {}, cc ? "This country's 10-year yield isn't available from a free source here." : "No 10-year yield found for this country."),
      live,
      h("p", { class: "mx-note" }, "For comparison, the United States:"));
    out.push(...(embeds ? yields("USA", us) : [us()]));
    return out;
  }

  function commodities(m, eco, iso) {
    const exports = eco[iso]?.trade?.find((x) => x.l === "Top exports")?.t ?? "";
    const own = (id) => COM[id].match.test(exports);
    const ids = Object.keys(COM).sort((a, b) => own(b) - own(a));
    const box = h("div"), list = h("div");
    const open = (id) => {
      const c = COM[id];
      const saved = () => priced({ title: c.name, points: m.com[id], format: usd, note: `US dollars ${c.unit}`,
        lowIs: (x) => `${signed(x)} over the time shown`, source: src(c.src, m.com[id].at(-1)[0]) });
      const last = m.com[id].at(-1);
      box.replaceChildren(...(embeds ? [tradingView(c.tv, c.name, { instead: saved }),
        h("p", { class: "mx-note" }, `${c.name}, US dollars ${c.unit}. TradingView shows a trading price, so it can differ from the daily figure of ${usd(last[1])}.`),
        h("p", { class: "mx-src" }, "TradingView. Daily figure: ", src(c.src, last[0]))] : [saved()]));
      list.replaceChildren(...ids.filter((x) => x !== id).map((x) => h("button", { type: "button", class: "mx-row", onclick: () => open(x) },
        h("span", {}, COM[x].name, h("small", {}, `${own(x) ? "A top export here. " : ""}${day(m.com[x].at(-1)[0])}`)), h("b", {}, usd(m.com[x].at(-1)[1])))));
    };
    open(COM[wanted] ? wanted : ids[0]);
    wanted = null;
    return [own(ids[0]) ? h("p", { class: "mx-note" }, `Top exports: ${exports}`) : h("p", { class: "mx-note" }, "None of these five is among this place's top exports."), box, list];
  }

  // ---------- News ----------
  async function searchNews(keyword, days) {
    const from = new Date(Date.now() - days * 864e5).toLocaleDateString("en-CA");
    return (await call("search_news", { keyword, start_date: from }))?.data ?? [];
  }
  /** For the opening screen. Turning it on here also turns on live data in the panels. */
  async function headlines() {
    try {
      const items = await searchNews("economy", 2);
      live = true; store.set("live", true);
      return items.map((n) => ({ title: n.title, url: /^https:\/\//.test(n.url) ? n.url : null, source: n.source, at: n.publish_time.slice(0, 19) + "Z" }))
        .sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);
    } catch (e) { throw Error(why(e)); }
  }
  async function news(root, place, life) {
    const box = h("div", { "aria-live": "polite" }), more = h("p", { class: "mx-src" },
      link(`Search Google News for ${place.name}`, `https://news.google.com/search?q=${encodeURIComponent(place.name + " economy")}`));
    root.append(box, more);
    const put = (...k) => { if (!life.done) box.replaceChildren(...k); };
    const show = async () => {
      if (!canLive) return put(h("p", { class: "mx-note" }, "Live headlines are not available on this site."));
      if (!live) return put(h("p", { class: "mx-note" }, `Market headlines that mention ${place.name}, from the past month.`), goLive(show));
      put(h("p", { class: "mx-note" }, "Loading"));
      try {
        const word = { "United States of America": "US economy", "United States": "US economy" }[place.name] ?? place.name;
        const items = await searchNews(word, 30);
        put(...(items.length ? items.slice(0, 10).map((n) => h("article", { class: "mx-news" },
          /^https:\/\//.test(n.url) ? link(n.title, n.url) : h("span", {}, n.title),
          h("small", {}, `${n.source}, ${day(n.publish_time.slice(0, 19) + "Z")}`))) : [h("p", { class: "mx-note" }, `No market headlines about ${place.name} in the past month.`)]),
          h("p", { class: "mx-note" }, "Matched on the name, so a few may be about something else."));
      } catch (e) {
        put(h("p", { class: "mx-note" }, why(e)), h("button", { type: "button", class: "mx-btn", onclick: show }, "Try again"));
      }
    };
    show();
  }

  // ---------- Alerts ----------
  // Saved as {id, kind: "fx"|"etf"|"com", key, dir: "above"|"below", target, hit: null | {value, at, on}}. "at" is when it was noticed, "on" the day of the figure.
  let alerts = store.get("alerts", []);
  // Anything that is not a whole alert is dropped, so a bad one can't stop the list from opening.
  const good = (v) => Number.isFinite(v) && v > 0;
  alerts = (Array.isArray(alerts) ? alerts : []).filter((a) => a && good(a.id) && good(a.target) && typeof a.key === "string" && ["fx", "etf", "com"].includes(a.kind) && ["above", "below"].includes(a.dir))
    .map((a) => ({ ...a, hit: good(a.hit?.value) && good(a.hit.at) ? a.hit : null }));
  let saved = true;
  const save = () => { saved = store.set("alerts", alerts); changed(); void sync(); };
  const label = (a) => a.kind === "fx" ? `1 USD in ${a.key}` : a.kind === "com" ? COM[a.key]?.name ?? a.key : `${a.key} fund`;
  const show = (a, v) => (a.kind === "fx" ? num(v) : usd(v));

  // With phone alerts on, the server keeps a copy of the list and checks it once a day (lib/push.ts).
  const MAX = 20;
  const CLOSED = "Alerts can't reach your phone when this site is closed.";
  const canPush = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  let push = store.get("push", false);
  // The one switch, on the bell at the top. Off means nothing is checked, here or by the server.
  let active = store.get("on", push || alerts.length > 0), busy = false;
  const changed = () => dispatchEvent(new Event("macro-alerts"));
  const setActive = (v) => { active = v; store.set("on", v); changed(); };
  let known = null;
  /** Whether the server can send phone alerts, and its key. */
  const service = () => known ??= fetch("/api/push").then((r) => r.json()).catch(() => { known = null; return { on: false }; });
  const HOME = "To get them on your phone too, add this site to your Home Screen (Share, then Add to Home Screen) and open it from there. Alerts set in Safari do not carry over.";
  async function toggle() {
    if (busy) return;
    busy = true;
    try {
      if (active) {
        if (push) await turnOff();
        setActive(false);
        toast("Alerts are off.");
      } else {
        setActive(true);
        let where = "";
        if (embeds && canPush) await turnOn().catch((e) => { where = ` They work while this site is open. ${e.message}`; });
        else where = ` They work while this site is open.${embeds && onApple ? ` ${HOME}` : ""}`;
        toast(`Alerts are on.${where}`, !alerts.length && !where);
        void check();
      }
    } catch (e) { toast(e.message); }
    busy = false;
    dialog?.refresh();
  }
  /** A short message under the top bar, with a way to the list. */
  function toast(text, first) {
    document.querySelector(".mx-banner")?.remove();
    const b = h("div", { class: "mx-banner", role: "status" }, h("span", {}, text, first ? " To set one, tap a country, then Alert." : ""),
      alerts.length ? h("button", { type: "button", onclick: () => { b.remove(); openAlerts(); } }, `See ${alerts.length}`) : "",
      h("button", { type: "button", "aria-label": "Dismiss", onclick: () => b.remove() }, "\u00d7"));
    document.body.append(b);
    setTimeout(() => { if (!b.contains(document.activeElement)) b.remove(); }, Math.max(8000, text.length * 90));
  }
  const onApple = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let late = false, line = Promise.resolve();
  async function tell(method, body) {
    const r = await fetch("/api/push", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const said = await r?.json().catch(() => null);
    if (!r?.ok) throw Error(said?.error ?? "Phone alerts are not answering right now. Try again later.");
    return said;
  }
  const address = async () => (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription() ?? null;
  async function sendList(sub) {
    const list = alerts.filter((a) => a.kind !== "etf").slice(-MAX).map(({ id, kind, key, dir, target, hit }) => ({ id, kind, key, dir, target, hit }));
    const got = await tell("POST", { subscription: sub.toJSON(), alerts: list });
    let marked = false;
    for (const b of got.alerts) {
      const a = alerts.find((x) => x.id === b.id);
      if (b.hit && a && !a.hit) { a.hit = b.hit; marked = true; } // the phone has already been told
    }
    if (marked) { store.set("alerts", alerts); changed(); }
  }
  /** One at a time, so an older list can never land on top of a newer one. */
  const sync = () => !push || !canPush ? line : line = line.then(async () => {
    if (!push) return;
    try {
      if (Notification.permission !== "granted") { push = false; store.set("push", false); return dialog?.refresh(); }
      // Browsers sometimes drop the address. While notifications are still allowed, a new one is asked for.
      await sendList(await address() ?? await subscribe((await service()).key));
      late = false;
    } catch { late = true; }
    dialog?.refresh();
  });
  const bytes = (key) => Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  /** The part of the Alerts box that says where alerts reach you. */
  async function reach(where) {
    const note = (t) => h("p", { class: "mx-note" }, t);
    const button = (text, job) => { const b = h("button", { type: "button", class: "mx-btn", onclick: async () => { b.disabled = true; await job(); b.disabled = false; } }, text); return b; };
    if (!active) return where.replaceChildren(note(alerts.length ? "Alerts are switched off, so none of these are being checked." : "Alerts are switched off. Adding one switches them on."), button("Turn on alerts", toggle));
    if (push) return where.replaceChildren(note("On, and sent to this device. Once a day the site checks your alerts and notifies you of any that are reached. It uses daily prices, so a quick spike can be missed. It keeps your alerts and this device's notification address until you switch alerts off with the bell at the top."));
    if (!(await service()).on) return where.replaceChildren(note(CLOSED));
    if (!canPush) return where.replaceChildren(note(onApple ? HOME : "This browser can't show alerts when the site is closed."));
    const say = h("p", { class: "mx-note", role: "status" });
    where.replaceChildren(note("Get these when the site is closed too. The site checks once a day, and keeps your alerts and this device's notification address until you switch alerts off."),
      button("Send them to this device", async () => { try { await turnOn(); dialog?.refresh(); } catch (e) { say.textContent = e.message; } }), say);
  }
  async function subscribe(key) {
    await navigator.serviceWorker.register("/sw.js");
    const at = (await navigator.serviceWorker.ready).pushManager;
    return await at.getSubscription() ?? at.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
  }
  async function turnOn() {
    // Asked first: an iPhone allows the question only straight after a tap.
    if (await Notification.requestPermission() !== "granted") throw Error("Notifications are blocked for this site. Allow them in your phone or browser settings, then try again.");
    const { on, key } = await service();
    if (!on) throw Error("Phone alerts are not answering right now.");
    const sub = await subscribe(key).catch(() => { throw Error("This browser could not turn on notifications."); });
    try { await sendList(sub); } catch (e) { await sub.unsubscribe().catch(() => {}); throw e; }
    push = true; late = false; store.set("push", true);
  }
  async function turnOff() {
    const sub = await address();
    if (sub) { await tell("DELETE", { endpoint: sub.endpoint }); await sub.unsubscribe(); }
    push = false; late = false; store.set("push", false);
  }

  let market0 = null; // the newest figures seen, for telling when one is missing
  /** The newest figure for each alert, as {value, on}. */
  async function values(list) {
    const out = new Map(), m = await load("markets").catch(() => null);
    market0 = m ?? market0;
    for (const a of list) {
      const [on, value] = a.kind === "fx" ? [m?.asOf, m?.fx[a.key]?.at(-1)] : a.kind === "com" ? m?.com[a.key]?.at(-1) ?? [] : [];
      if (value != null) out.set(a.kind + a.key, { value, on });
    }
    const syms = [...new Set(list.filter((a) => a.kind === "etf").map((a) => a.key))];
    if (syms.length && live) {
      const q = await snapshot(syms).catch(() => ({}));
      for (const s of syms) if (q[s]) out.set("etf" + s, { value: +q[s].price, on: new Date().toLocaleDateString("en-CA") });
    }
    return out;
  }
  const from = (a) => (a.kind === "etf" ? "Webull" : a.kind === "fx" || COM[a.key]?.src === "fx" ? "open exchange rates" : "US EIA");
  const dated = (a, p) => `${show(a, p.value)} (${from(a)}, ${day(p.on)})`;
  // A page left open asks for new figures every half hour. If that fails, it keeps the ones it has.
  let asked = Date.now();
  async function renew() {
    if (Date.now() - asked < 30 * 60000) return;
    asked = Date.now();
    const next = await read("markets", { cache: "no-cache" }).catch(() => null);
    if (next) files.markets = Promise.resolve(next);
  }
  let checking = false, again = false;
  /** One at a time. A call that comes meanwhile runs once more at the end, so a new alert is not missed. */
  async function check() {
    if (checking) { again = true; return; }
    checking = true;
    try { do { again = false; await checkOnce(); } while (again); } finally { checking = false; }
  }
  async function checkOnce() {
    if (!active || !alerts.some((a) => !a.hit)) return;
    await renew();
    const now = await values(alerts.filter((a) => !a.hit)), fresh = [];
    if (!active) return; // switched off while waiting
    for (const a of alerts) { // read again after waiting: one may have been deleted, or marked by the phone's list
      const p = a.hit ? null : now.get(a.kind + a.key);
      if (p && (a.dir === "above" ? p.value >= a.target : p.value <= a.target)) { a.hit = { ...p, at: Date.now() }; fresh.push(a); }
    }
    if (!fresh.length) return;
    save();
    if (!dialog) banner(fresh); // an open list already shows it
    dialog?.refresh();
  }
  function banner(list) {
    document.querySelector(".mx-banner")?.remove();
    const a = list[0];
    const b = h("div", { class: "mx-banner", role: "status" },
      h("span", {}, `${label(a)} is ${a.dir} ${show(a, a.target)}, now ${dated(a, a.hit)}.`, list.length > 1 ? ` ${list.length - 1} more alert${list.length > 2 ? "s" : ""} reached.` : ""),
      h("button", { type: "button", onclick: () => { b.remove(); openAlerts(); } }, "View"),
      h("button", { type: "button", "aria-label": "Dismiss", onclick: () => b.remove() }, "\u00d7"));
    document.body.append(b);
  }

  /**
   * A typed price, or NaN. Phones in much of the world type 1,08 for 1.08. A single comma or point before
   * exactly three digits can mean either, so the reading nearer to today's price is taken.
   */
  function price(text, now) {
    const t = text.replace(/[$\s']/g, "");
    let v = NaN;
    const either = t.match(/^([1-9]\d{0,2})[.,](\d{3})$/);
    if (either && now) {
      const [small, big] = [Number(`${either[1]}.${either[2]}`), Number(either[1] + either[2])], far = (x) => Math.abs(Math.log(x / now));
      v = far(small) < far(big) ? small : big;
    } else if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(t) && !/^0/.test(t)) v = Number(t.replace(/,/g, ""));
    else if (/^\d{1,3}(\.\d{3})+,\d*$|^\d{1,3}(\.\d{3}){2,}$/.test(t)) v = Number(t.replace(/\./g, "").replace(",", "."));
    else if (/^(\d+[.,]?\d*|[.,]\d+)$/.test(t)) v = Number(t.replace(",", "."));
    return good(v) ? v : NaN;
  }

  let dialog = null, opener = null;
  async function openAlerts(place) {
    // The bell that opened the box also closes it.
    if (dialog && opener === document.activeElement) return dialog.close();
    const back = dialog?.contains(document.activeElement) ? opener : document.activeElement;
    dialog?.remove();
    opener = back;
    const list = h("div"), form = h("form", { class: "mx-form" }), away = h("div", { class: "mx-away" });
    const box = h("section", { class: "mx-dialog glass", role: "dialog", "aria-modal": "true", "aria-label": "Alerts" },
      h("header", {}, h("h2", {}, "Alerts"), h("button", { type: "button", "aria-label": "Close alerts", onclick: () => box.close() }, "\u00d7")),
      form, list, embeds ? away : h("p", { class: "mx-note" }, CLOSED),
      h("p", { class: "mx-note" }, "Alerts are checked while this site is open. Currencies and commodities use daily figures, not the live charts." + (canLive ? " Funds use live prices and need Webull." : "")));
    box.close = () => { box.remove(); dialog = null; back?.focus?.(); };
    box.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); box.close(); }
      if (e.key !== "Tab") return;
      // Tab stays inside while the box is open.
      const stops = [...box.querySelectorAll("button, select, input, a[href]")].filter((x) => !x.disabled && x.getClientRects().length);
      const [first, last] = [stops[0], stops.at(-1)];
      if (e.shiftKey ? document.activeElement === first : document.activeElement === last) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    });
    document.body.append(box);
    dialog = box;
    const shut = box.querySelector("header button");
    shut.focus({ preventScroll: true });
    const paint = box.refresh = () => {
      const held = [...list.querySelectorAll("button")].indexOf(document.activeElement);
      list.replaceChildren(
        ...(alerts.length ? alerts.map((a) => h("div", { class: "mx-alert" + (a.hit ? " hit" : "") },
          h("span", {}, `${label(a)} ${a.dir} ${show(a, a.target)}`,
            h("small", {}, a.hit ? `Reached ${a.hit.on ? dated(a, a.hit) : `${show(a, a.hit.value)}, noticed ${day(new Date(a.hit.at).toISOString())}`}`
              : market0 && !(a.kind === "fx" ? market0.fx[a.key]?.length : a.kind === "com" ? market0.com[a.key]?.length : true) ? "No data for this right now, so it can't be checked" : !active ? "Off"
              : a.kind === "etf" && !live ? "Waiting for live data to be turned on" : "Watching")),
          h("button", { type: "button", "aria-label": `Delete alert: ${label(a)}`, onclick: () => { alerts = alerts.filter((x) => x !== a); save(); paint(); } }, "Delete")))
          : [h("p", { class: "mx-note" }, "No alerts yet.")]),
        late ? h("p", { class: "mx-note" }, "Your latest changes have not reached phone alerts yet. The site tries again when you next open it.") : "",
        saved ? "" : h("p", { class: "mx-note" }, "This browser is blocking storage, so alerts last only until you close the page."),
        !live && alerts.some((a) => a.kind === "etf") ? goLive(() => { paint(); check(); }) : "");
      // Redrawing removes the button in use, so the keyboard moves to the one in its place, or to Close.
      if (embeds) void reach(away);
      if (held >= 0) { const left = list.querySelectorAll("button"); (left[Math.min(held, left.length - 1)] ?? shut).focus(); }
    };
    paint();

    const [m, places] = await Promise.all([load("markets").catch(() => null), canLive ? load("countries").catch(() => null) : null]); // only the stock funds need country names
    if (dialog !== box) return;
    if (m) { market0 = m; paint(); }
    if (!m) return form.append(h("p", {}, "Market data did not load, so new alerts can't be set."));
    const title = Object.fromEntries((places?.features ?? places ?? []).map((f) => f.properties ?? f).map((p) => [p.iso3, p.name]));
    const names = new Intl.DisplayNames("en", { type: "currency", fallback: "code" });
    const opt = (v, t) => h("option", { value: v }, t);
    const what = h("select", { id: "alert-what" },
      h("optgroup", { label: "Currencies" }, Object.keys(m.fx).map((c) => [c, names.of(c)]).sort((a, b) => a[1].localeCompare(b[1])).map(([c, n]) => opt("fx:" + c, `${n} (${c})`))),
      h("optgroup", { label: "Commodities" }, Object.entries(COM).map(([k, c]) => opt("com:" + k, c.name))),
      !canLive ? "" : h("optgroup", { label: "Country stock funds" }, Object.entries(ETF).map(([k, s]) => [title[k] ?? k, s]).sort((a, b) => a[0].localeCompare(b[0])).map(([n, s]) => opt("etf:" + s, `${n} (${s})`))));
    const iso = place && home(place), cur = m.cur[iso];
    what.value = m.fx[cur] ? "fx:" + cur : iso === "USA" && canLive ? "etf:SPY" : place ? "com:gold" : "fx:EUR";
    const dir = h("select", { id: "alert-dir" }, opt("above", "goes above"), opt("below", "goes below"));
    const target = h("input", { id: "alert-target", type: "text", inputmode: "decimal", autocomplete: "off", required: true });
    const now = h("p", { class: "mx-note", "aria-live": "polite" }), wrong = h("p", { class: "mx-note", role: "alert" });
    const parts = () => { const [kind, key] = what.value.split(":"); return { kind, key }; };
    const hint = async () => {
      const a = parts(), pickd = what.value;
      now.textContent = a.kind === "etf" && !live ? "Turn on live data in Markets to see this price." : "";
      const p = (await values([a])).get(a.kind + a.key);
      if (p && what.value === pickd) now.textContent = `Now ${dated(a, p)}`;
    };
    what.addEventListener("change", hint);
    form.append(h("label", {}, "Alert me when", what), h("div", { class: "mx-two" }, h("label", {}, "Direction", dir), h("label", {}, "Target", target)),
      now, wrong, h("button", { type: "submit", class: "mx-btn" }, "Add alert"));
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const a = parts(), text = target.value, way = dir.value;
      const v = price(text, (await values([a])).get(a.kind + a.key)?.value);
      if (target.value !== text) return; // sent twice, or changed meanwhile
      wrong.textContent = Number.isNaN(v) ? "Enter a target above zero, such as 1.08 or 4,000." : alerts.length >= MAX ? `You can have up to ${MAX} alerts. Delete one first.` : "";
      if (wrong.textContent) return target.focus();
      alerts.push({ id: Date.now(), ...a, dir: way, target: v, hit: null });
      target.value = "";
      if (!active) setActive(true); // setting one means wanting it watched
      save(); paint(); check();
    });
    hint();
    if (document.activeElement === shut) what.focus({ preventScroll: true });
  }

  const list = new URLSearchParams(location.search).has("alerts"); // from tapping a notification
  setTimeout(() => {
    if (embeds && canPush) void service();
    void sync().then(check).then(() => { if (list) openAlerts(); });
  }, 2500);
  navigator.serviceWorker?.addEventListener("message", (e) => { if (e.data === "alerts") void sync().then(() => { if (!dialog) openAlerts(); }); });
  setInterval(() => { if (!document.hidden) check(); }, 60000);

  window.MacroExtras = {
    mount(el, place, part) {
      if (!el) return;
      const life = { done: false }, root = h("div", { class: "mx" });
      el.replaceChildren(root);
      (part === "news" ? news : markets)(root, place, life);
      return () => { life.done = true; root.remove(); };
    },
    alerts: openAlerts,
    toggleAlerts: toggle,
    alerting: () => active,
    watching: () => alerts.filter((a) => !a.hit).length,
    topic: (id, item) => { topic = id; wanted = item ?? null; },
    canLive,
    live: () => live,
    headlines,
    market,
    embeds,
    chart: (el, [first, ...compare]) => el.replaceChildren(tradingView(first, "the trade", { compare })),
    rating: (el, symbol) => el.replaceChildren(tradingView(symbol, `rating of ${symbol}`, { widget: "technical-analysis", options: {
      interval: "1D", width: "100%", height: "100%", isTransparent: true, symbol, showIntervalTabs: true, displayMode: "single", locale: "en", colorTheme: "dark" } })),
  };
  changed(); // the page may have been drawn first
}
