// The token radar's model, radar-4: one snapshot of the protocol universe in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and may add
// pre-token protocols below the watchlist floor: the early rows the radar exists to find. A protocol is
// pre-token when its index entry records no token (no market cap, no CoinGecko id, no symbol); the
// snapshot's live-token protocols are kept apart and shown as the market's own values, never mixed into
// the ranked board.
//
// Implied value follows only from the snapshot's own figures, and the curve is fitted to them, not
// asserted: the traded tokens that are clean comparables give a log-log line of market cap against
// TVL, and a protocol's implied value is read off that line, adjusted for its own growth, age and
// chain count, then priced below the median comp on purpose (see lib/validate.ts for the fit):
//
//   comps curve  log(mcap / multipliers) = curve_intercept + curve_slope x log(tvl_usd)
//   growth       = clamp(change_7d, -60, 120) per cent
//   growthMult   = 1 + (growth / 100) x GROWTH_WEIGHT
//   maturity     = 0.6 + min(age_days, 1095) / 1095 x 0.4   (age_days unknown: 365)
//   chainsMult   = 1 + min(chains - 1, 5) x CHAINS_WEIGHT  (reach: how many chains carry the TVL)
//   implied      = max(1, round(exp(curve_intercept + curve_slope x log(tvl_usd))
//                      x growthMult x maturity x chainsMult x calibration))
//
// The curve is concave (slope under 1): a market cap grows slower than the TVL behind it, so the
// largest protocols are compressed and the tail is lifted, which is what the traded tokens show.
// The calibration prices at the 40th percentile of the comps, so 60% of comparable traded tokens
// exceed the level the radar claims: a pre-token protocol has not yet proven a token market.
// radar-4 keeps this curve exactly: every alternative tried against it (a jointly fitted
// multivariate curve, a robust Theil-Sen slope, recency weighting, a listing-era trend,
// category offsets, outlier trimming) did worse on leave-one-out, or better on one
// walk-forward fold and worse on the other, so none of them earned its way in.
//
// Every row also carries a verdict and the numbers behind it, as an explicit decomposition:
// the expected pool is the implied value times the drop share, times the launch odds —
// size x odds x share — and the farm value is that pool split among the farmers the TVL
// implies (TVL divided by the average deposit). The farm cost is the gas for a month of
// farming, about $16 ($8 to set up, $2 a week); the plan's active time is about 70 minutes
// a month (15 to set up, 10 a week, 10 to claim, 5 to log), 15 more on a second chain, so
// every row states its net per hour and the deposit that breaks even on gas, and the deposit
// that clears $25 an hour. Farm when the net clears $50, marginal when it clears $0, skip
// when it does not. The launch odds come from a logistic model fitted to the snapshot
// (see lib/validate.ts). No protocol name is ever special-cased: the same functions score
// every row. Every row's rank also carries its band over 200 bootstrap refits of the comps
// curve, so a rank the data cannot pin down shows as a wide band, not a false precision.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them and the sandbox may change them. The curve
 *  constants are the fitted values from lib/validate.ts; main.ts refits them from the snapshot on
 *  every run, so the numbers here are the fit's own output, not a second source. */
export interface ModelConstants {
  curve_intercept: number;
  curve_slope: number;
  calibration: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  chains_weight: number;
  chains_cap: number;
  drop_share: number;
  avg_deposit_usd: number;
  farm_cost_usd: number;
  farm_threshold_usd: number;
}

export const MODEL: ModelConstants = {
  curve_intercept: 8.9717,
  curve_slope: 0.4115,
  calibration: 0.68,
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  chains_weight: 0.03,
  chains_cap: 5,
  drop_share: 0.07,
  avg_deposit_usd: 5000,
  farm_cost_usd: 16,
  farm_threshold_usd: 50,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-5';

/** How many pre-token protocols below the watchlist floor the early radar carries, by TVL. */
export const EARLY_ROWS = 160;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** The validation numbers the dashboard prints, all leave-one-out from the snapshot
 *  (lib/validate.ts), plus the two walk-forward folds beside them. */
export interface Validation {
  comps: number;
  loo_miss: number;
  newer_half_miss: number;
  newer_half_n: number;
  p25_factor: number;
  p75_factor: number;
  p10_factor: number;
  p90_factor: number;
  coverage_2575: number;
  coverage_2575_n: number;
  coverage_1090: number;
  coverage_1090_n: number;
  launch_accuracy: number;
  launch_correct: number;
  launch_total: number;
  launch_traded: number;
  launch_pretoken: number;
  wf_a_miss: number;
  wf_a_bias: number;
  wf_a_n_train: number;
  wf_a_n_test: number;
  wf_b_miss: number;
  wf_b_bias: number;
  wf_b_n_train: number;
  wf_b_n_test: number;
  ablation: AblationRow[];
  brier: BrierScore;
}

/** One ablation row: a variant's miss on LOO and on both walk-forward folds. */
export interface AblationRow {
  key: string;
  label: string;
  loo: number;
  wfA: number;
  wfB: number;
  verdict: string;
}

/** The Brier score of the launch odds: out-of-fold probability error against its base rate. */
export interface BrierScore {
  odds: number;
  base: number;
  n: number;
  folds: number;
}

/** One set-aside bucket in the coverage strip: its short label and its count. */
export interface CoverageBucket {
  label: string;
  count: number;
}

/** The snapshot's coverage funnel: total in, ranked, watchlist hit, and the set-aside split. */
export interface Coverage {
  total: number;
  ranked: number;
  rankedPct: number;
  watchlist: { hit: number; max: number };
  setAside: number;
  breakdown: CoverageBucket[];
}

/** The checksums the dashboard prints: the first 12 hex of each file's sha256, and the rows. */
export interface Checksums {
  snapshot: string;
  board: string;
  rows: number;
}

/** The launch model the dashboard scores with: a logistic regression's weights and the
 *  standardisation it was fitted on (lib/validate.ts). */
export interface LaunchModel {
  weights: number[];
  mean: number[];
  sd: number[];
}

/** One reason a protocol is set aside from the ranked board, and how many it accounts for. */
export interface SetAsideReason {
  reason: string;
  count: number;
  examples: string[];
}

/** The whole snapshot, accounted for: the ranked rows plus every protocol set aside, by reason. */
export interface SetAside {
  total: number;
  ranked: number;
  reasons: SetAsideReason[];
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** Whether the farm economics say to farm a row, farm it thinly, or skip it. */
export type Verdict = 'farm' | 'marginal' | 'skip';

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    curve_intercept: number;
    curve_slope: number;
    calibration: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    chains_multiplier: number;
    age_days: number | null;
  };
  launch_odds: number;
  verdict: Verdict;
  farm_value_usd: number;
  farm_net_usd: number;
  range_lo_usd: number;
  range_hi_usd: number;
  rank_lo: number;
  rank_hi: number;
  expected_pool_usd: number;
  farmers: number;
  farm_per_hour_usd: number;
  break_even_deposit_usd: number | null;
  clear25_deposit_usd: number | null;
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with the farm plan carried from board.json. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  chains_multiplier: number;
  watchlist: boolean;
  launch_odds: number;
  verdict: Verdict;
  farm_value_usd: number;
  farm_net_usd: number;
  range_lo_usd: number;
  range_hi_usd: number;
  rank_lo: number;
  rank_hi: number;
  expected_pool_usd: number;
  farmers: number;
  farm_per_hour_usd: number;
  break_even_deposit_usd: number | null;
  clear25_deposit_usd: number | null;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs: the board, the live set, the validation, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  validation: Validation;
  set_aside: SetAside;
  checksums: Checksums;
  coverage: Coverage;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The three multipliers and the implied value one protocol gets under `model`. */
export function impliedValue(protocol: SnapshotProtocol, asOf: string, model: ModelConstants): { implied: number; growthPct: number; growthMult: number; maturityMult: number; chainsMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const chainsMult = 1 + Math.min(Math.max(protocol.chains.length - 1, 0), model.chains_cap) * model.chains_weight;
  const curve = Math.exp(model.curve_intercept + model.curve_slope * Math.log(Math.max(1, protocol.tvl_usd)));
  const implied = Math.max(1, Math.round(curve * growthMult * maturityMult * chainsMult * model.calibration));
  return { implied, growthPct, growthMult, maturityMult, chainsMult, age };
}

/** The launch model's four features, in the order its weights expect them. */
export function launchFeatures(p: SnapshotProtocol, asOf: string): number[] {
  const age = ageDays(asOf, p.listed_at) ?? 365;
  return [Math.log10(Math.max(1, p.tvl_usd)), Math.min(120, Math.max(-60, finite(p.change_7d, 0))), Math.log10(age + 1), p.chains.length];
}

/** One protocol's launch odds under a fitted launch model, 0 to 1. */
export function launchOdds(p: SnapshotProtocol, asOf: string, launch: LaunchModel): number {
  const raw = launchFeatures(p, asOf);
  let s = launch.weights[0]!;
  for (let j = 0; j < raw.length; j++) s += launch.weights[j + 1]! * ((raw[j]! - launch.mean[j]!) / launch.sd[j]!);
  return 1 / (1 + Math.exp(-s));
}

/** The plan's active time in hours: 15 minutes to set up, 10 minutes a week, 10 to claim,
 *  5 to log, 15 more to set up a second chain. The same minutes the farm steps state. */
export function farmHours(multiChain: boolean): number {
  return (15 + 40 + 10 + 5 + (multiChain ? 15 : 0)) / 60;
}

/** The farm economics of one row: the reader's expected share of the airdrop pool, the cost of a
 *  month of farming, and the verdict that follows. The pool is the implied value times the drop
 *  share, times the launch odds — size x odds x share — split among the farmers the TVL implies
 *  at the average deposit. The cost is gas only. The net per hour prices the plan's active time,
 *  and the break-even deposit is the deposit at which the expected share exactly covers the gas;
 *  the clear-$25 deposit is the deposit at which the net clears $25 an hour. Both are null when
 *  the launch odds are zero, because no deposit then breaks even. Farm when the net clears $50,
 *  marginal when it clears $0, skip when it does not. */
export function verdictFor(
  implied: number,
  odds: number,
  tvl: number,
  model: ModelConstants,
  multiChain = false,
): { verdict: Verdict; farmValue: number; farmNet: number; farmers: number; expectedPool: number; perHour: number; breakEven: number | null; clear25: number | null } {
  const farmers = Math.max(1, Math.round(tvl / model.avg_deposit_usd));
  const expectedPool = implied * model.drop_share * odds;
  const farmValue = (expectedPool * model.avg_deposit_usd) / Math.max(1, tvl);
  const farmNet = farmValue - model.farm_cost_usd;
  const verdict: Verdict = farmNet >= model.farm_threshold_usd ? 'farm' : farmNet >= 0 ? 'marginal' : 'skip';
  const hours = farmHours(multiChain);
  const perHour = farmNet / hours;
  const breakEven = odds > 0 ? Math.round((model.farm_cost_usd * Math.max(1, tvl)) / (implied * model.drop_share * odds)) : null;
  const clear25 = odds > 0 ? Math.round(((model.farm_cost_usd + 25 * hours) * Math.max(1, tvl)) / (implied * model.drop_share * odds)) : null;
  return { verdict, farmValue, farmNet, farmers, expectedPool, perHour, breakEven, clear25 };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The headline sentence's figures: how many watchlist slugs, how many rows, how many live protocols. */
export interface BoardSummary {
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
}

/** Why a protocol is set aside from the ranked board, in the order the reasons are checked. */
export function setAsideReason(p: SnapshotProtocol): string {
  if (p.mcap_usd !== null && p.mcap_usd > 0) return 'already has a token that trades';
  if (p.category === 'CEX') return 'an exchange, not a protocol to farm';
  if (VERSIONED.test(p.name)) return 'a versioned pool of another protocol';
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('bridge') || c.includes('liquid staking') || c.includes('liquid restaking') || c.includes('restaked btc')) {
    return 'a bridge, wrapped or staked product';
  }
  if (p.name.toLowerCase().includes('wrapped') || p.name.toLowerCase().includes('staked') || p.name.toLowerCase().includes('staking')) {
    return 'a bridge, wrapped or staked product';
  }
  if (p.gecko_id !== null || p.symbol !== null) return 'records a token but no market cap';
  return 'below the floor, outside the early radar';
}

/** Every protocol in the snapshot, accounted for: the ranked rows plus the set-aside, by reason. */
export function setAsideBreakdown(snapshot: Snapshot, rankedSlugs: Set<string>): SetAside {
  const reasons = new Map<string, string[]>();
  for (const p of snapshot.protocols) {
    if (rankedSlugs.has(p.slug)) continue;
    const reason = setAsideReason(p);
    const list = reasons.get(reason) ?? [];
    list.push(p.slug);
    reasons.set(reason, list);
  }
  const order = [
    'already has a token that trades',
    'records a token but no market cap',
    'a bridge, wrapped or staked product',
    'an exchange, not a protocol to farm',
    'a versioned pool of another protocol',
    'below the floor, outside the early radar',
  ];
  const out: SetAsideReason[] = [];
  for (const reason of order) {
    const slugs = reasons.get(reason) ?? [];
    if (slugs.length > 0) out.push({ reason, count: slugs.length, examples: slugs.slice(0, 3) });
    reasons.delete(reason);
  }
  for (const [reason, slugs] of reasons) {
    if (slugs.length > 0) out.push({ reason, count: slugs.length, examples: slugs.slice(0, 3) });
  }
  return { total: snapshot.protocols.length, ranked: rankedSlugs.size, reasons: out };
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants, validation: Validation, launch: LaunchModel): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but the
  // board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: pre-token protocols below the watchlist floor, by TVL, capped. Never a replacement
  // for a watchlist row: a chosen protocol stays chosen.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const { implied, growthPct, growthMult, maturityMult, chainsMult, age } = impliedValue(p, snapshot.as_of, model);
    const odds = launchOdds(p, snapshot.as_of, launch);
    const econ = verdictFor(implied, odds, p.tvl_usd, model, p.chains.length >= 2);
    return { p, implied, growthPct, growthMult, maturityMult, chainsMult, age, odds, econ };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      curve_intercept: model.curve_intercept,
      curve_slope: model.curve_slope,
      calibration: model.calibration,
      growth_pct: s.growthPct,
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      chains_multiplier: round4(s.chainsMult),
      age_days: s.age,
    },
    launch_odds: Math.round(s.odds * 1000) / 1000,
    verdict: s.econ.verdict,
    farm_value_usd: Math.round(s.econ.farmValue * 100) / 100,
    farm_net_usd: Math.round(s.econ.farmNet * 100) / 100,
    range_lo_usd: Math.max(1, Math.round(s.implied * validation.p25_factor)),
    range_hi_usd: Math.max(1, Math.round(s.implied * validation.p75_factor)),
    // Rank band: main.ts replaces the point rank with the 200-refit band; a board built
    // without it still carries a band, the rank itself, rather than nothing.
    rank_lo: i + 1,
    rank_hi: i + 1,
    expected_pool_usd: Math.round(s.econ.expectedPool * 100) / 100,
    farmers: s.econ.farmers,
    farm_per_hour_usd: Math.round(s.econ.perHour * 100) / 100,
    break_even_deposit_usd: s.econ.breakEven,
    clear25_deposit_usd: s.econ.clear25,
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** The category's weekly action: the same kind of activity every week, so the position stays live. */
function weeklyFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Borrow $10 against the supply on ${name} and repay it the same week, so the wallet shows both sides.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Swap $10 through ${name}'s main pool on ${chain} once a week, in and out of the pool token.`;
  if (c.includes('bridge')) return `Bridge $10 to ${chain} and back through ${name} once a week, keeping the route in use.`;
  if (c.includes('staking') || c.includes('restak')) return `Top up the stake by $10 through ${name} once a week and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Open and close one $10 hedge on ${name} each week, keeping the margin position alive.`;
  if (c.includes('prediction')) return `Place one $10 market position on ${name} each week and settle it.`;
  if (c.includes('curator') || c.includes('allocator')) return `Add $10 to the ${name} vault on ${chain} once a week and keep the shares.`;
  if (c.includes('stable')) return `Mint or redeem $10 of the stable asset through ${name} on ${chain} once a week.`;
  if (c.includes('rwa')) return `Buy $10 more of the yield asset on ${chain} through ${name} once a week and hold it.`;
  if (c.includes('insurance')) return `Renew or top up $10 of cover from ${name} on ${chain} once a week while the policy runs.`;
  return `Do one $10 action on ${name} each week, such as a deposit, a swap or a vote, and keep the wallet active.`;
}

/**
 * A protocol's farm plan: six or seven steps, each an action with a cost and a time. The plan is
 * derived from the protocol's own record (category, chains, TVL, age), never from a hand-written list
 * of names. Multi-chain protocols get a step for the second chain, so activity is recorded on both.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const steps: FarmStep[] = [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: weeklyFor(p, capital, chain),
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
  ];
  if (p.chains.length >= 2) {
    steps.push({
      text: `Repeat the position on ${p.chains[1]} too, so the wallet is active on both ${chain} and ${p.chains[1]}.`,
      cost: `$${Math.max(25, Math.round(capital / 4))} of capital and about $4 of gas`,
      time: '15 minutes to set up',
    });
  }
  steps.push(
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  );
  return steps;
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, with the farm plan carried from board.json. */
export function radarRow(row: BoardRow, watchlist: boolean): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    chains_multiplier: row.model.chains_multiplier,
    watchlist,
    launch_odds: row.launch_odds,
    verdict: row.verdict,
    farm_value_usd: row.farm_value_usd,
    farm_net_usd: row.farm_net_usd,
    range_lo_usd: row.range_lo_usd,
    range_hi_usd: row.range_hi_usd,
    rank_lo: row.rank_lo,
    rank_hi: row.rank_hi,
    expected_pool_usd: row.expected_pool_usd,
    farmers: row.farmers,
    farm_per_hour_usd: row.farm_per_hour_usd,
    break_even_deposit_usd: row.break_even_deposit_usd,
    clear25_deposit_usd: row.clear25_deposit_usd,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants, validation: Validation, launch: LaunchModel): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model, validation, launch);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const setAside = setAsideBreakdown(snapshot, new Set(board.map((r) => r.slug)));
  const coverLabels = ['tokenised', 'token record no mcap', 'wrapped/staked/bridged', 'exchange', 'versioned pool', 'below floor'];
  const coverReasons = [
    'already has a token that trades',
    'records a token but no market cap',
    'a bridge, wrapped or staked product',
    'an exchange, not a protocol to farm',
    'a versioned pool of another protocol',
    'below the floor, outside the early radar',
  ];
  const breakdown: CoverageBucket[] = coverReasons.map((reason, i) => ({
    label: coverLabels[i]!,
    count: setAside.reasons.find((r) => r.reason === reason)?.count ?? 0,
  }));
  const setAsideCount = breakdown.reduce((s, b) => s + b.count, 0);
  if (setAsideCount !== setAside.total - setAside.ranked) {
    throw new Error(`token radar: set-aside breakdown sums to ${setAsideCount}, expected ${setAside.total - setAside.ranked}`);
  }
  const coverage: Coverage = {
    total: setAside.total,
    ranked: board.length,
    rankedPct: (100 * board.length) / setAside.total,
    watchlist: { hit: board.filter((r) => snapshot.watchlist.includes(r.slug)).length, max: snapshot.watchlist.length },
    setAside: setAside.total - board.length,
    breakdown,
  };
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    validation,
    set_aside: setAside,
    checksums: { snapshot: '', board: '', rows: board.length },
    coverage,
    rows: board.map((r) => radarRow(r, snapshot.watchlist.includes(r.slug))),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
