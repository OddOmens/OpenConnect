import { getDb } from './db';
import { addDays, daysBetween, pacificToday, previousRange } from './dates';
import { TERRITORIES } from './territories';

export interface Filter {
  appId?: string;   // undefined = all visible apps
  start?: string;   // YYYY-MM-DD, inclusive; undefined = beginning of data
  end?: string;     // YYYY-MM-DD, inclusive
}

function appClause(appId: string | undefined, col = 'apple_id'): [string, any[]] {
  return appId ? [`${col} = ?`, [appId]] : [`${col} IN (SELECT apple_id FROM apps WHERE hidden = 0)`, []];
}

type Granularity = 'D' | 'M' | 'Y';

/**
 * The last day a row covers: itself for daily rows, the month's last day for monthly rows
 * (dated the 1st), Dec 31 for yearly remainders (dated Jan 1).
 */
const periodEnd = (t: string) =>
  `(CASE ${t}.granularity WHEN 'M' THEN date(${t}.date, '+1 month', '-1 day') WHEN 'Y' THEN date(${t}.date, '+1 year', '-1 day') ELSE ${t}.date END)`;

/**
 * Rows inside the range. Monthly and yearly rows can't be cut up, so they only count when the
 * range covers their whole month or year: counting a whole month for a range that starts on its
 * 23rd would invent nine days of downloads. `coarsest` drops rows that can't be split finely
 * enough for the view (e.g. yearly rows in a monthly chart).
 */
function salesWhere(f: Filter, coarsest: Granularity = 'Y'): [string, any[]] {
  const [app, params] = appClause(f.appId, 's.apple_id');
  const parts = [app];
  const p = [...params];
  if (coarsest === 'D') parts.push(`s.granularity = 'D'`);
  if (coarsest === 'M') parts.push(`s.granularity IN ('D', 'M')`);
  if (f.start) {
    parts.push(`s.date >= ?`);
    p.push(f.start);
  }
  if (f.end) {
    parts.push(`${periodEnd('s')} <= ?`);
    p.push(f.end);
  }
  return [parts.join(' AND '), p];
}

// A currency without an exchange rate yet is left out (and counted in `unconverted`) rather than
// taken 1:1 as dollars, which would turn ¥1,000 into $1,000.
const PROCEEDS_USD = `s.units * s.proceeds_per_unit / (CASE WHEN s.proceeds_currency = 'USD' THEN 1 ELSE fx.per_usd END)`;
export const FX_JOIN = `LEFT JOIN fx_rates fx ON fx.currency = s.proceeds_currency`;
export const SUMS = `
  COALESCE(SUM(CASE WHEN s.category = 'download' THEN s.units END), 0) AS first_time,
  COALESCE(SUM(CASE WHEN s.category = 'redownload' THEN s.units END), 0) AS redownloads,
  COALESCE(SUM(CASE WHEN s.category = 'update' THEN s.units END), 0) AS updates,
  COALESCE(SUM(CASE WHEN s.category = 'iap' THEN s.units END), 0) AS iap,
  COALESCE(SUM(${PROCEEDS_USD}), 0) AS proceeds_usd,
  COUNT(CASE WHEN s.proceeds_per_unit <> 0 AND s.proceeds_currency <> 'USD' AND fx.per_usd IS NULL THEN 1 END) AS unconverted`;

// App Store analytics: impressions are list appearances; product page views exclude other page types.
const ENGAGEMENT_SUMS = `
  COALESCE(SUM(CASE WHEN lower(e.event) = 'impression' THEN e.counts END), 0) AS impressions,
  COALESCE(SUM(CASE WHEN lower(e.event) = 'page view' AND lower(e.page_type) = 'product page' THEN e.counts END), 0) AS page_views`;

/** Same rules as salesWhere, for the engagement table (which has no yearly rows). */
function engagementWhere(f: Filter, coarsest: 'D' | 'M' = 'M'): [string, any[]] {
  const [app, params] = appClause(f.appId, 'e.apple_id');
  const parts = [app];
  const p = [...params];
  if (coarsest === 'D') parts.push(`e.granularity = 'D'`);
  if (f.start) {
    parts.push(`e.date >= ?`);
    p.push(f.start);
  }
  if (f.end) {
    parts.push(`${periodEnd('e')} <= ?`);
    p.push(f.end);
  }
  return [parts.join(' AND '), p];
}

/** Units of `currency` per dollar, or null when there's no rate for it yet. */
export function currencyRateOrNull(currency: string): number | null {
  if (!currency || currency === 'USD') return 1;
  const row = getDb().prepare(`SELECT per_usd FROM fx_rates WHERE currency = ?`).get(currency) as { per_usd: number } | undefined;
  return row?.per_usd ?? null;
}

/** As currencyRateOrNull, for callers that already fall back to dollars themselves. */
export function currencyRate(currency: string): number {
  return currencyRateOrNull(currency) ?? 1;
}

export interface Totals {
  first_time: number;
  redownloads: number;
  updates: number;
  iap: number;
  proceeds: number;
  impressions: number;
  page_views: number;
  /**
   * Set when Apple's analytics (impressions, page views) end before its sales reports do inside
   * the range: the last day they cover. Rates then divide only the downloads up to that day.
   */
  engagement_through?: string | null;
  /** First-time downloads over the days the analytics cover (= first_time unless they lag). */
  first_time_engaged?: number;
  /** Sales rows whose currency had no exchange rate, left out of proceeds. */
  unconverted?: number;
}

function lastDaily(table: 'sales' | 'engagement'): string | null {
  return (getDb().prepare(`SELECT MAX(date) AS d FROM ${table} WHERE granularity = 'D'`).get() as { d: string | null }).d;
}

function totals(f: Filter, rate: number): Totals {
  const db = getDb();
  const [where, params] = salesWhere(f);
  const r = db.prepare(`SELECT ${SUMS} FROM sales s ${FX_JOIN} WHERE ${where}`).get(...params) as any;
  const [eWhere, eParams] = engagementWhere(f);
  const e = db.prepare(`SELECT ${ENGAGEMENT_SUMS} FROM engagement e WHERE ${eWhere}`).get(...eParams) as any;

  // Analytics reports often arrive a day or two after sales reports. Over those days there are
  // downloads but no impressions yet, which would inflate every rate: cut the rates' downloads
  // at the last analytics day instead.
  const salesLast = lastDaily('sales');
  const engagementLast = lastDaily('engagement');
  const end = f.end && salesLast && f.end > salesLast ? salesLast : f.end ?? salesLast;
  let engagementThrough: string | null = null;
  let firstTimeEngaged = r.first_time as number;
  if (end && engagementLast && engagementLast < end && (!f.start || engagementLast >= f.start)) {
    engagementThrough = engagementLast;
    const [w, p] = salesWhere({ ...f, end: engagementLast });
    firstTimeEngaged = (db.prepare(`SELECT ${SUMS} FROM sales s ${FX_JOIN} WHERE ${w}`).get(...p) as any).first_time;
  }
  return {
    first_time: r.first_time,
    redownloads: r.redownloads,
    updates: r.updates,
    iap: r.iap,
    proceeds: r.proceeds_usd * rate,
    impressions: e.impressions,
    page_views: e.page_views,
    engagement_through: engagementThrough,
    first_time_engaged: firstTimeEngaged,
    unconverted: r.unconverted,
  };
}

export function dataBounds(appId?: string): { first: string | null; last: string | null } {
  const [app, params] = appClause(appId, 's.apple_id');
  return getDb().prepare(`SELECT MIN(s.date) AS first, MAX(s.date) AS last FROM sales s WHERE ${app}`).get(...params) as any;
}

export type HistoryGranularity = 'day' | 'week' | 'month' | 'year';

function bucketExpr(granularity: HistoryGranularity, col = 's.date') {
  if (granularity === 'year') return `substr(${col}, 1, 4) || '-01-01'`;
  if (granularity === 'month') return `substr(${col}, 1, 7) || '-01'`;
  if (granularity === 'week') return `date(${col}, '-6 days', 'weekday 1')`;
  return col;
}

function bucketOf(granularity: HistoryGranularity, d: string) {
  if (granularity === 'year') return d.slice(0, 4) + '-01-01';
  if (granularity === 'month') return d.slice(0, 7) + '-01';
  return addDays(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7));
}

function history(f: Filter, granularity: HistoryGranularity, rate: number) {
  // Monthly and yearly reports can't be split further, so they only show in views at least that coarse.
  const coarsest: Granularity = granularity === 'year' ? 'Y' : granularity === 'month' ? 'M' : 'D';
  const [where, params] = salesWhere(f, coarsest);
  const rows = getDb()
    .prepare(`SELECT ${bucketExpr(granularity)} AS date, ${SUMS} FROM sales s ${FX_JOIN} WHERE ${where} GROUP BY 1 ORDER BY 1`)
    .all(...params) as any[];
  const [eWhere, eParams] = engagementWhere(f, coarsest === 'D' ? 'D' : 'M');
  const eRows = getDb()
    .prepare(`SELECT ${bucketExpr(granularity, 'e.date')} AS date, ${ENGAGEMENT_SUMS} FROM engagement e WHERE ${eWhere} GROUP BY 1 ORDER BY 1`)
    .all(...eParams) as any[];

  const byDate = new Map(rows.map((r) => [r.date, r]));
  const engagementByDate = new Map(eRows.map((r) => [r.date, r]));
  const dates = [...byDate.keys(), ...engagementByDate.keys()].sort();
  const first = f.start || dates[0];
  const last = f.end || dates[dates.length - 1];
  if (!first || !last) return [];

  // Zero-fill so gaps show as gaps, not as interpolated lines.
  const buckets: string[] = [];
  if (granularity === 'day') buckets.push(...daysBetween(first, last));
  else {
    const seen = new Set<string>();
    for (const d of daysBetween(first, last)) {
      const key = bucketOf(granularity, d);
      if (!seen.has(key)) {
        seen.add(key);
        buckets.push(key);
      }
    }
  }
  return buckets.map((date) => {
    const r = byDate.get(date);
    const e = engagementByDate.get(date);
    return {
      date,
      first_time: r?.first_time ?? 0,
      redownloads: r?.redownloads ?? 0,
      updates: r?.updates ?? 0,
      iap: r?.iap ?? 0,
      impressions: e?.impressions ?? 0,
      page_views: e?.page_views ?? 0,
      proceeds: (r?.proceeds_usd ?? 0) * rate,
    };
  });
}

function territories(f: Filter, rate: number) {
  const [where, params] = salesWhere(f);
  return (getDb()
    .prepare(`SELECT s.country_code, ${SUMS} FROM sales s ${FX_JOIN} WHERE ${where} GROUP BY s.country_code`)
    .all(...params) as any[]).map((r) => ({
    country_code: r.country_code,
    first_time: r.first_time,
    redownloads: r.redownloads,
    updates: r.updates,
    iap: r.iap,
    proceeds: r.proceeds_usd * rate,
  }));
}

function breakdowns(f: Filter, rate: number) {
  const [where, params] = salesWhere(f);
  const db = getDb();
  const products = (db
    .prepare(`
      SELECT s.product_apple_id AS id, MAX(s.title) AS title, MAX(s.category) AS category, MAX(s.product_type) AS product_type,
             SUM(s.units) AS units, SUM(${PROCEEDS_USD}) AS proceeds_usd
      FROM sales s ${FX_JOIN} WHERE ${where} AND s.category IN ('download', 'iap', 'other')
      GROUP BY s.product_apple_id ORDER BY proceeds_usd DESC, units DESC`)
    .all(...params) as any[]).map((r) => ({ ...r, proceeds: r.proceeds_usd * rate }));

  const devices = db
    .prepare(`
      SELECT COALESCE(NULLIF(s.device, ''), 'Unknown') AS label, SUM(s.units) AS units
      FROM sales s WHERE ${where} AND s.category IN ('download', 'redownload')
      GROUP BY 1 ORDER BY units DESC`)
    .all(...params);

  const versions = db
    .prepare(`
      SELECT COALESCE(NULLIF(s.app_version, ''), 'Unknown') AS label,
             SUM(CASE WHEN s.category = 'update' THEN s.units ELSE 0 END) AS updates,
             SUM(CASE WHEN s.category IN ('download', 'redownload') THEN s.units ELSE 0 END) AS installs
      FROM sales s WHERE ${where} AND s.category IN ('download', 'redownload', 'update')
      GROUP BY 1 ORDER BY MAX(s.date) DESC LIMIT 25`)
    .all(...params);

  const prices = db
    .prepare(`
      SELECT s.customer_currency AS currency, s.customer_price AS price, SUM(s.units) AS units
      FROM sales s WHERE ${where} AND s.customer_price > 0
      GROUP BY 1, 2 ORDER BY units DESC LIMIT 25`)
    .all(...params);

  return { products, devices, versions, prices };
}

function subscriptions(f: Filter, rate: number) {
  const db = getDb();
  const [app, appParams] = appClause(f.appId);
  const range: string[] = [];
  const rangeParams: string[] = [];
  if (f.start) {
    range.push('date >= ?');
    rangeParams.push(f.start);
  }
  if (f.end) {
    range.push('date <= ?');
    rangeParams.push(f.end);
  }
  const rangeSql = range.length ? ' AND ' + range.join(' AND ') : '';

  const events = db
    .prepare(`SELECT event, SUM(quantity) AS count FROM sub_events WHERE ${app}${rangeSql} GROUP BY event ORDER BY count DESC`)
    .all(...appParams, ...rangeParams);

  const latest = db
    .prepare(`SELECT MAX(date) AS d FROM sub_snapshot WHERE ${app}${rangeSql}`)
    .get(...appParams, ...rangeParams) as { d: string | null };

  let active = null;
  let bySubscription: any[] = [];
  if (latest.d) {
    const [sApp, sParams] = appClause(f.appId, 's.apple_id');
    const a = db
      .prepare(`
        SELECT SUM(active_standard) AS standard, SUM(active_trial) AS trial, SUM(active_intro) AS intro,
               SUM(active_promo) AS promo, SUM(billing_retry) AS billing_retry, SUM(grace_period) AS grace_period,
               SUM(active_standard * proceeds_per_unit / COALESCE(fx.per_usd, 1)) AS mrr_usd
        FROM sub_snapshot s ${FX_JOIN}
        WHERE ${sApp} AND s.date = ?`)
      .get(...sParams, latest.d) as any;
    active = { date: latest.d, ...a, total: (a.standard || 0) + (a.trial || 0) + (a.intro || 0) + (a.promo || 0), proceeds: (a.mrr_usd || 0) * rate };
    bySubscription = db
      .prepare(`
        SELECT subscription_name AS name, SUM(active_standard + active_trial + active_intro + active_promo) AS active,
               SUM(active_trial) AS trial
        FROM sub_snapshot WHERE ${app} AND date = ? GROUP BY subscription_name ORDER BY active DESC`)
      .all(...appParams, latest.d);
  }

  const trend = db
    .prepare(`
      SELECT date, SUM(active_standard + active_trial + active_intro + active_promo) AS active, SUM(active_trial) AS trial
      FROM sub_snapshot WHERE ${app}${rangeSql} GROUP BY date ORDER BY date`)
    .all(...appParams, ...rangeParams);

  return { events, active, bySubscription, trend };
}

/** First and last day Apple has sent a daily sales report for (any app). */
export function dailyCoverage(): { first: string | null; last: string | null } {
  return getDb().prepare(`SELECT MIN(date) AS first, MAX(date) AS last FROM sales WHERE granularity = 'D'`).get() as any;
}

/**
 * The period a range is compared against, or null when there's nothing fair to compare. Only
 * the days Apple has reported count: Dec 1-21 (with the 22nd not out yet) is compared with
 * Nov 1-21, and a week with six reported days with the six days before them.
 */
export function comparisonRange(f: { start?: string; end?: string }, range: string | null): { start: string; end: string } | null {
  if (!f.start) return null;
  // Apple hasn't reported any of the range yet (e.g. Today): 0 against the day before isn't a drop.
  const reported = dailyCoverage().last;
  if (!reported || f.start > reported) return null;
  const end = f.end && f.end < reported ? f.end : reported;
  const prev = previousRange(range, f.start, end);
  // Before the first daily/monthly row, history only exists as yearly totals, which can't be
  // cut to an arbitrary window: comparing against them would be wrong, so don't compare.
  const fineFrom = (getDb().prepare(`SELECT MIN(date) AS d FROM sales WHERE granularity IN ('D', 'M')`).get() as { d: string | null }).d;
  return fineFrom && prev.start >= fineFrom ? prev : null;
}

/**
 * `historyStart` lets the chart reach back further than the range, so a single day is
 * drawn with the days before it for context.
 */
export function dashboard(f: Filter, granularity: HistoryGranularity, currency: string, compare: boolean, range: string | null = null, historyStart = f.start) {
  const rate = currencyRate(currency);
  const prev = compare ? comparisonRange(f, range) : null;
  const previous: Totals | null = prev ? totals({ appId: f.appId, ...prev }, rate) : null;
  const [where, params] = salesWhere(f);
  // Earliest daily/monthly row in range: everything before it only exists as coarser totals.
  const coarse = getDb()
    .prepare(`
      SELECT MAX(s.granularity = 'M') AS monthly, MAX(s.granularity = 'Y') AS yearly,
             MIN(CASE WHEN s.granularity = 'D' THEN s.date END) AS daily_from,
             MIN(CASE WHEN s.granularity IN ('D', 'M') THEN s.date END) AS monthly_from
      FROM sales s WHERE ${where}`)
    .get(...params) as { monthly: number | null; yearly: number | null; daily_from: string | null; monthly_from: string | null };

  // A range starting inside a month (or year) Apple only has one total for: that total can't be
  // cut, so it's left out, and the page says which days that leaves uncounted.
  let uncounted: { start: string; end: string } | null = null;
  if (f.start) {
    const [app, appParams] = appClause(f.appId, 's.apple_id');
    const partial = getDb()
      .prepare(`SELECT MAX(${periodEnd('s')}) AS e FROM sales s WHERE ${app} AND s.granularity IN ('M', 'Y') AND s.date < ? AND ${periodEnd('s')} >= ?`)
      .get(...appParams, f.start, f.start) as { e: string | null };
    if (partial.e) uncounted = { start: f.start, end: f.end && f.end < partial.e ? f.end : partial.e };
  }

  // Impressions only exist once Apple has generated the analytics reports (1-2 days after they're requested).
  const imported = (getDb().prepare(`SELECT COUNT(*) AS n FROM analytics_instances`).get() as { n: number }).n;

  return {
    totals: totals(f, rate),
    previous,
    engagementPending: imported === 0,
    history: history({ ...f, start: historyStart }, granularity, rate),
    coarseHistory: {
      monthly: !!coarse.monthly,
      yearly: !!coarse.yearly,
      dailyFrom: coarse.daily_from,
      monthlyFrom: coarse.monthly_from,
      uncounted,
    },
    territories: territories(f, rate),
    breakdowns: breakdowns(f, rate),
    subscriptions: subscriptions(f, rate),
  };
}

export interface ReachEntry {
  /** Storefront code → first day it had a download (Jan 1 of the year for yearly-only history). */
  countries: Record<string, string>;
  count: number;
  /** Reached for the first time inside the selected range. */
  newInRange: number;
}

/**
 * Global reach: in how many of the App Store's storefronts each visible app (and all of them
 * together) has ever been downloaded. Lifetime, not limited to the range; the range only
 * decides which countries count as newly reached.
 */
export function reach(f: { start?: string; end?: string }): { total: number; all: ReachEntry; apps: Record<string, ReachEntry> } {
  const known = new Set(TERRITORIES.map((t) => t.code));
  const rows = getDb()
    .prepare(`
      SELECT apple_id, country_code AS code, MIN(date) AS first
      FROM sales
      WHERE category IN ('download', 'redownload') AND units > 0
        AND apple_id IN (SELECT apple_id FROM apps WHERE hidden = 0)
      GROUP BY apple_id, country_code`)
    .all() as { apple_id: string; code: string; first: string }[];

  const isNew = (first: string) => !!f.start && first >= f.start && (!f.end || first <= f.end);
  const entry = (countries: Record<string, string>): ReachEntry => {
    const firsts = Object.values(countries);
    return { countries, count: firsts.length, newInRange: firsts.filter(isNew).length };
  };
  const perApp: Record<string, Record<string, string>> = {};
  const union: Record<string, string> = {};
  for (const r of rows) {
    if (!known.has(r.code)) continue;
    (perApp[r.apple_id] ??= {})[r.code] = r.first;
    if (!union[r.code] || r.first < union[r.code]) union[r.code] = r.first;
  }
  return {
    total: TERRITORIES.length,
    all: entry(union),
    apps: Object.fromEntries(Object.entries(perApp).map(([id, c]) => [id, entry(c)])),
  };
}

function totalsByApp(f: Filter, rate: number): Record<string, Totals> {
  const db = getDb();
  const [where, params] = salesWhere(f);
  const sales = db.prepare(`SELECT s.apple_id, ${SUMS} FROM sales s ${FX_JOIN} WHERE ${where} GROUP BY s.apple_id`).all(...params) as any[];
  const [eWhere, eParams] = engagementWhere(f);
  const engagement = db.prepare(`SELECT e.apple_id, ${ENGAGEMENT_SUMS} FROM engagement e WHERE ${eWhere} GROUP BY e.apple_id`).all(...eParams) as any[];
  const out: Record<string, Totals> = {};
  const row = (id: string) =>
    (out[id] ??= { first_time: 0, redownloads: 0, updates: 0, iap: 0, proceeds: 0, impressions: 0, page_views: 0 });
  for (const r of sales) {
    Object.assign(row(r.apple_id), { first_time: r.first_time, redownloads: r.redownloads, updates: r.updates, iap: r.iap, proceeds: r.proceeds_usd * rate });
  }
  for (const e of engagement) Object.assign(row(e.apple_id), { impressions: e.impressions, page_views: e.page_views });
  return out;
}

/** Every visible app's totals in a range (the Apps section), and in the period it's compared with. */
export function appTotals(f: { start?: string; end?: string }, currency: string, prev: { start: string; end: string } | null) {
  const rate = currencyRate(currency);
  return { current: totalsByApp(f, rate), previous: prev ? totalsByApp(prev, rate) : null };
}

/** Per-app sales totals in range, best first (for the All Apps share card). */
export function appLeaderboard(f: Filter, currency: string) {
  const rate = currencyRate(currency);
  const [where, params] = salesWhere(f);
  return (getDb()
    .prepare(`SELECT s.apple_id, ${SUMS} FROM sales s ${FX_JOIN} WHERE ${where} GROUP BY s.apple_id ORDER BY first_time DESC`)
    .all(...params) as any[]).map((r) => ({ apple_id: r.apple_id as string, first_time: r.first_time as number, proceeds: r.proceeds_usd * rate }));
}

/**
 * Daily sales and engagement sums for the last `days` days Apple has reported (daily rows only),
 * plus the last day reported for each across all apps: a day without rows up to then is a zero.
 */
export function dailyMetrics(appId: string | undefined, days: number) {
  const db = getDb();
  const last = (table: string) => (db.prepare(`SELECT MAX(date) AS d FROM ${table} WHERE granularity = 'D'`).get() as { d: string | null }).d;
  const salesLast = last('sales');
  const engagementLast = last('engagement');
  const latest = [salesLast, engagementLast].filter((d): d is string => !!d).sort().pop();
  const from = latest ? addDays(latest, -days) : pacificToday();
  const [where, params] = salesWhere({ appId, start: from }, 'D');
  const sales = db.prepare(`SELECT s.date, ${SUMS} FROM sales s ${FX_JOIN} WHERE ${where} GROUP BY s.date`).all(...params) as
    ({ date: string } & Record<'first_time' | 'redownloads' | 'updates' | 'iap' | 'proceeds_usd', number>)[];
  const [eWhere, eParams] = engagementWhere({ appId, start: from }, 'D');
  const engagement = db.prepare(`SELECT e.date, ${ENGAGEMENT_SUMS} FROM engagement e WHERE ${eWhere} GROUP BY e.date`).all(...eParams) as
    { date: string; impressions: number; page_views: number }[];
  return { sales, engagement, salesLast, engagementLast };
}

/** First-time downloads of all time (daily, monthly and yearly history). */
export function lifetimeDownloads(appId?: string): number {
  const [app, params] = appClause(appId);
  return (getDb().prepare(`SELECT COALESCE(SUM(units), 0) AS n FROM sales WHERE ${app} AND category = 'download'`).get(...params) as { n: number }).n;
}

// ---------------------------------------------------------------------------
// Store: ratings + rankings (latest snapshot per app/country)
// ---------------------------------------------------------------------------

export function storePresence(appId?: string) {
  const db = getDb();
  const [app, params] = appClause(appId, 'r.apple_id');

  // The newest lookup per app and storefront, as long as it's from the app's latest store check
  // or the week before it: a storefront that dropped the app (or keeps failing) doesn't keep
  // showing its old ratings forever.
  const ratings = db
    .prepare(`
      SELECT r.apple_id, r.country_code, r.avg_rating, r.rating_count, r.current_avg_rating, r.current_rating_count, r.date
      FROM ratings r
      JOIN (SELECT apple_id, country_code, MAX(date) AS d FROM ratings GROUP BY apple_id, country_code) latest
        ON latest.apple_id = r.apple_id AND latest.country_code = r.country_code AND latest.d = r.date
      JOIN (SELECT apple_id, MAX(date) AS d FROM ratings GROUP BY apple_id) newest ON newest.apple_id = r.apple_id
      WHERE ${app} AND r.date >= date(newest.d, '-7 days')`)
    .all(...params) as any[];

  const latestRankDate = (db.prepare(`SELECT MAX(date) AS d FROM rankings`).get() as { d: string | null }).d;
  const [rApp, rParams] = appClause(appId, 'k.apple_id');
  const rankings = latestRankDate
    ? (db
        .prepare(`SELECT k.apple_id, k.country_code, k.chart, k.genre_id, k.rank FROM rankings k WHERE ${rApp} AND k.date = ?`)
        .all(...rParams, latestRankDate) as any[])
    : [];

  // Per-country rollup across the selected app(s).
  const byCountry = new Map<string, any>();
  const row = (cc: string) => {
    if (!byCountry.has(cc)) {
      byCountry.set(cc, { country_code: cc, rating_sum: 0, rating_count: 0, current_sum: 0, current_count: 0, apps: 0, ranks: {} });
    }
    return byCountry.get(cc);
  };
  for (const r of ratings) {
    const c = row(r.country_code);
    c.apps++;
    if (r.avg_rating != null && r.rating_count) {
      c.rating_sum += r.avg_rating * r.rating_count;
      c.rating_count += r.rating_count;
    }
    if (r.current_avg_rating != null && r.current_rating_count) {
      c.current_sum += r.current_avg_rating * r.current_rating_count;
      c.current_count += r.current_rating_count;
    }
  }
  for (const k of rankings) {
    const c = row(k.country_code);
    // Keep the best position per chart; category charts and the overall chart are kept apart.
    const key = `${k.chart}:${k.genre_id === '0' ? 'overall' : 'category'}`;
    if (!c.ranks[key] || k.rank < c.ranks[key].rank) c.ranks[key] = { rank: k.rank, apple_id: k.apple_id, genre_id: k.genre_id };
  }

  const countries = [...byCountry.values()].map((c) => ({
    country_code: c.country_code,
    available: c.apps > 0,
    rating: c.rating_count ? c.rating_sum / c.rating_count : null,
    rating_count: c.rating_count,
    current_rating: c.current_count ? c.current_sum / c.current_count : null,
    current_rating_count: c.current_count,
    ranks: c.ranks,
  }));

  const totalCount = countries.reduce((n, c) => n + c.rating_count, 0);
  const weighted = countries.reduce((n, c) => n + (c.rating ?? 0) * c.rating_count, 0);
  const allRanks = rankings.map((k) => k.rank);

  // Global ratings count over time (one point per store sync). A check that some storefronts
  // missed (throttling) would show as a drop that never happened, so those days are left out.
  const [hApp, hParams] = appClause(appId);
  const ratingTrend = (db
    .prepare(`
      SELECT date, SUM(rating_count) AS count, COUNT(*) AS looked_up,
             SUM(avg_rating * rating_count) / NULLIF(SUM(CASE WHEN avg_rating IS NOT NULL THEN rating_count END), 0) AS avg
      FROM ratings WHERE ${hApp} GROUP BY date ORDER BY date`)
    .all(...hParams) as { date: string; count: number; looked_up: number; avg: number | null }[]);
  const fullCheck = Math.max(0, ...ratingTrend.map((d) => d.looked_up));
  const ratingTrendComplete = ratingTrend
    .filter((d) => d.looked_up >= fullCheck * 0.95)
    .map(({ date, count, avg }) => ({ date, count, avg }));

  const lastChecked = (db.prepare(`SELECT MAX(date) AS d FROM ratings`).get() as { d: string | null }).d;

  return {
    summary: {
      rating: totalCount ? weighted / totalCount : null,
      rating_count: totalCount,
      storefronts: countries.filter((c) => c.available).length,
      rated_storefronts: countries.filter((c) => c.rating_count > 0).length,
      ranked_storefronts: new Set(rankings.map((k) => k.country_code)).size,
      best_rank: allRanks.length ? Math.min(...allRanks) : null,
      last_checked: lastChecked,
      rankings_date: latestRankDate,
    },
    countries,
    rankings,
    ratingTrend: ratingTrendComplete,
  };
}

// ---------------------------------------------------------------------------
// Reviews
// ---------------------------------------------------------------------------

export function reviews(opts: { appId?: string; country?: string; rating?: number; limit: number; offset: number }) {
  const db = getDb();
  const [app, params] = appClause(opts.appId);
  const where = [app];
  const p: any[] = [...params];
  if (opts.country) {
    where.push('country_code = ?');
    p.push(opts.country);
  }
  if (opts.rating) {
    where.push('rating = ?');
    p.push(opts.rating);
  }
  const sql = where.join(' AND ');
  const items = db
    .prepare(`SELECT * FROM reviews WHERE ${sql} ORDER BY created_date DESC LIMIT ? OFFSET ?`)
    .all(...p, opts.limit, opts.offset);
  const total = (db.prepare(`SELECT COUNT(*) AS n FROM reviews WHERE ${sql}`).get(...p) as { n: number }).n;
  const distribution = db.prepare(`SELECT rating, COUNT(*) AS n FROM reviews WHERE ${app} GROUP BY rating`).all(...params);
  const countries = db
    .prepare(`SELECT country_code, COUNT(*) AS n FROM reviews WHERE ${app} GROUP BY country_code ORDER BY n DESC`)
    .all(...params);
  return { items, total, distribution, countries };
}

/** Months that can be picked as a range: those with daily or monthly sales data, newest first. */
export function availableMonths(): string[] {
  return (getDb()
    .prepare(`SELECT DISTINCT substr(date, 1, 7) AS m FROM sales WHERE granularity IN ('D', 'M') ORDER BY m DESC`)
    .all() as { m: string }[]).map((r) => r.m);
}

// ---------------------------------------------------------------------------
// Apps
// ---------------------------------------------------------------------------

export function listApps() {
  const db = getDb();
  return db
    .prepare(`
      SELECT a.*,
        COALESCE((SELECT SUM(units) FROM sales s WHERE s.apple_id = a.apple_id AND s.category = 'download'), 0) AS first_time_downloads,
        COALESCE((SELECT SUM(units) FROM sales s WHERE s.apple_id = a.apple_id AND s.category IN ('download', 'redownload')), 0) AS total_downloads
      FROM apps a ORDER BY a.hidden ASC, first_time_downloads DESC, a.name ASC`)
    .all()
    .map((a: any) => ({ ...a, hidden: !!a.hidden }));
}

// ---------------------------------------------------------------------------
// Removed apps
// ---------------------------------------------------------------------------

export interface RemovedApp { apple_id: string; name: string | null; icon_url: string | null; removed_at: string }

export function listRemovedApps(): RemovedApp[] {
  return getDb().prepare(`SELECT apple_id, name, icon_url, removed_at FROM removed_apps ORDER BY removed_at DESC`).all() as RemovedApp[];
}

/** Ids of removed apps, for syncs to skip. */
export function removedAppIds(): Set<string> {
  return new Set((getDb().prepare(`SELECT apple_id FROM removed_apps`).all() as { apple_id: string }[]).map((r) => r.apple_id));
}

/** SKU → id of removed apps, so their in-app purchases (matched by parent SKU) are skipped too. */
export function removedAppSkus(): Map<string, string> {
  const rows = getDb().prepare(`SELECT apple_id, sku FROM removed_apps WHERE sku IS NOT NULL`).all() as { apple_id: string; sku: string }[];
  return new Map(rows.map((r) => [r.sku, r.apple_id]));
}

/**
 * Removes an app and everything stored about it: sales, subscriptions, impressions, ratings,
 * chart positions, reviews and ASO data. Syncs leave it out from then on, even while App Store
 * Connect still lists it. Returns false when there was no such app.
 */
export function removeApp(appleId: string): boolean {
  const db = getDb();
  const app = db.prepare(`SELECT apple_id, name, sku, icon_url FROM apps WHERE apple_id = ?`).get(appleId) as
    { apple_id: string; name: string | null; sku: string | null; icon_url: string | null } | undefined;
  if (!app) return false;
  // Every table with an apple_id column, found from the schema so new tables are covered.
  const tables = (db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all() as { name: string }[])
    .map((t) => t.name)
    .filter((t) => !['apps', 'removed_apps'].includes(t))
    .filter((t) => (db.prepare(`SELECT name FROM pragma_table_info(?)`).all(t) as { name: string }[]).some((c) => c.name === 'apple_id'));
  db.transaction(() => {
    db.prepare(`INSERT OR REPLACE INTO removed_apps (apple_id, name, sku, icon_url) VALUES (?, ?, ?, ?)`)
      .run(app.apple_id, app.name, app.sku, app.icon_url);
    db.prepare(`DELETE FROM aso_version_locales WHERE version_id IN (SELECT id FROM aso_versions WHERE apple_id = ?)`).run(appleId);
    for (const t of tables) db.prepare(`DELETE FROM "${t}" WHERE apple_id = ?`).run(appleId);
    db.prepare(`DELETE FROM apps WHERE apple_id = ?`).run(appleId);
  })();
  return true;
}

/**
 * Lets a removed app back in. The next sync adds it again with new data; its older sales and
 * impressions come back with a full re-sync (Settings → Data Sync).
 */
export function restoreApp(appleId: string): boolean {
  return getDb().prepare(`DELETE FROM removed_apps WHERE apple_id = ?`).run(appleId).changes > 0;
}

export function setAppHidden(appleId: string, hidden?: boolean) {
  const db = getDb();
  if (hidden === undefined) {
    db.prepare(`UPDATE apps SET hidden = CASE WHEN hidden = 1 THEN 0 ELSE 1 END WHERE apple_id = ?`).run(appleId);
  } else {
    db.prepare(`UPDATE apps SET hidden = ? WHERE apple_id = ?`).run(hidden ? 1 : 0, appleId);
  }
}
