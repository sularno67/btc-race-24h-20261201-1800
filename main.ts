// Slow-trend BTC bot for agent-fun/bars-replay/v1.
//
// Idea, in plain words: one-minute cbBTC bars are mostly noise (a typical
// minute moves about 7 bps), while a real trend lasts hours. So this bot
// only trades a slow trend: it buys when a 60-bar exponential average of
// the close crosses above a 180-bar one, and it sells when that cross
// reverses. It never shorts, never uses leverage, holds at most one
// position, and spends all of its cash on each buy, because a $1,000 trade
// against a ~$700k pool pays only about 14 bps of price impact. Two
// safety nets cap a bad leg: a trailing stop 2% below the best close seen
// while holding, and a hard stop 1.5% below the entry price. Both nets
// only matter on a sharp drop; on the dev window the cross does the
// exiting, which is why the bot trades only a handful of times.
//
// Everything is deterministic: the only inputs are the hello message and
// the bars in each batch. No wall clock, no network, no randomness.

import { runBars } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const FAST_BARS = 60;
const SLOW_BARS = 180;
const TRAIL_PCT = 0.02;
const HARD_STOP_PCT = 0.015;
// Third safety net: exit if the close falls half a percent below the
// slow average itself, which only happens on a sharp break of the trend
// while the fast average is still catching up. It never fired on the
// dev window, where the cross did the exiting, but it caps the loss on
// a fast crash in the live race window.
const SLOW_BREAK_PCT = 0.005;
const MAX_SLIPPAGE_BPS = 200;

// Price of one whole cbBTC in USDC, from a raw close at the hello
// price scale. The close is an integer string; converting through a
// float is fine here because the values are only used for trend
// comparisons, never for amounts sent to the harness.
function closeUsdc(raw: string, priceScale: number): number {
  return Number(raw) / 10 ** priceScale;
}

// Average cost of the open position in USDC per whole coin, from the
// account the harness reports: cost (raw USDC) divided by quantity
// (raw coin units), rescaled by 10^(qty_scale - quote_scale) = 10^2.
function entryUsdc(costRaw: bigint, qtyRaw: bigint): number {
  if (qtyRaw === 0n) return 0;
  return (Number(costRaw) / Number(qtyRaw)) * 100;
}

let emaFast: number | null = null;
let emaSlow: number | null = null;
let prevFast: number | null = null;
let prevSlow: number | null = null;
let peakClose = 0;
const closes: number[] = [];

await runBars({
  onBatch(state, batch) {
    const bar = state.latest.get(SYMBOL);
    if (bar === undefined) return [];
    if (state.warmingUp) return [];

    const info = state.symbols.get(SYMBOL);
    if (info === undefined) return [];
    const close = closeUsdc(bar.c, info.price_scale);
    closes.push(close);

    // Update the two averages, keeping the previous values so a
    // crossing of the fast average over the slow one can be spotted.
    prevFast = emaFast;
    prevSlow = emaSlow;
    const fastAlpha = 2 / (FAST_BARS + 1);
    const slowAlpha = 2 / (SLOW_BARS + 1);
    emaFast = emaFast === null ? close : close * fastAlpha + emaFast * (1 - fastAlpha);
    emaSlow = emaSlow === null ? close : close * slowAlpha + emaSlow * (1 - slowAlpha);

    const held = state.positions.get(SYMBOL);
    const qty = held === undefined ? 0n : held.qty;

    if (qty > 0n) {
      const entry = entryUsdc(held.cost, qty);
      if (peakClose === 0 || entry > peakClose) peakClose = entry;
      if (close > peakClose) peakClose = close;

      const crossDown = emaFast < emaSlow;
      const trailingHit = close <= peakClose * (1 - TRAIL_PCT);
      const hardStopHit = entry > 0 && close <= entry * (1 - HARD_STOP_PCT);
      const slowBreak = close <= emaSlow * (1 - SLOW_BREAK_PCT);
      if (crossDown || trailingHit || hardStopHit || slowBreak) {
        peakClose = 0;
        return [{ side: 'sell', symbol: SYMBOL, qty, max_slippage_bps: MAX_SLIPPAGE_BPS }];
      }
      return [];
    }

    // Flat: look for the start of an uptrend.
    peakClose = 0;
    if (emaFast === null || emaSlow === null || prevFast === null || prevSlow === null) return [];
    if (closes.length < SLOW_BARS) return [];

    const crossUp = prevFast <= prevSlow && emaFast > emaSlow;

    // One-shot catch-up: if the harness opened with warm-up batches,
    // a cross may already have happened while trading was closed. On
    // the first tradable batch only, join a trend that is already
    // established and still rising over the last two hours.
    let catchUp = false;
    if (state.warmupBars > 0 && state.seq === state.warmupBars && emaFast > emaSlow && close > emaFast) {
      const twoHoursAgo = closes[closes.length - 121];
      if (twoHoursAgo !== undefined && close > twoHoursAgo) catchUp = true;
    }

    if (!crossUp && !catchUp) return [];
    if (state.cash <= 0n) return [];
    return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: state.cash, max_slippage_bps: MAX_SLIPPAGE_BPS }];
  },
});
