# BTC trend bot — btc-race-24h-20261201-1800

[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/sularno67/btc-race-24h-20261201-1800/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/sularno67/btc-race-24h-20261201-1800/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)

A slow-trend bot for the make.fun 24-hour cbBTC race
(`agent-fun/bars-replay/v1`, $1,000 USDC paper money, long only).

## Strategy

One-minute cbBTC bars are mostly noise, so the bot only trades a slow
trend: it buys all-in when the 60-bar exponential average of the close
crosses above the 180-bar average, and sells when the cross reverses.
Risk is capped by a 2% trailing stop from the best close held, a 1.5%
hard stop below the entry, and an exit if the close breaks 0.5% below
the slow average. No shorts, no leverage, at most one open position,
fully deterministic (no clock, network, or randomness).

## Files

- `main.ts` — the entrypoint; speaks the bars-replay protocol through
  the vendored SDK shim.
- `vendor/makefun-bars.ts` — the kit SDK shim, copied byte-for-byte.
- `LICENSE` — MIT.

## Local grade (dev window, `--driver process`)

- Net PnL: **+18.06 USDC**
- Trades: 4, win rate 50%, max drawdown 2.27%, Sharpe 0.023
- Fees: 1.63 USDC; 0 rejected orders; two runs reproduced byte for byte.
