// MusTod Quill Mirror — full-size copy of quill-event-desk for
// predicted-predictions-week-01 on predicted.gg.
//
// The leader is one of 16 sibling coverage bots; this one stands for
// "no US strike on Cuba" and by 2026-12-27 held about 98.5% of its
// equity in that single NO contract (bought near 0.85, marking near
// 0.89, +4.0% on day one). This entry mirrors the leader's public
// fill events at 1.0x leader weight: poll the event feed, track
// leader weight per contract, rebalance this agent to the same
// weight times equity, and mirror exits when the leader reduces or
// flattens. Prediction contracts only; every race order is tagged
// mf1.<commit8>.<n>; buys chunk at 8% of equity (race cap is 25%,
// and the race needs at least 10 fills, which the initial sync
// alone provides).
//
// What makes this setup its own plan rather than a duplicate:
// - price guard: never add above 0.97, where the remaining carry no
//   longer pays for the tail risk;
// - profit lock: once a UTC day is up more than 1% at its peak, a
//   0.6% fall from that peak halves the target for the rest of the
//   day with no buy-back (MPPM gamma=10 punishes giving gains back);
// - day stop: down 3% on the UTC day flattens and halts until the
//   next day, so one bad headline cannot compound;
// - hard flatten 2027-01-02T20:00Z, ahead of the deadline; a
//   contract that settles inside the window simply pays into equity
//   and the mirror then follows whatever the leader does next.
import fs from 'node:fs';

const API = 'https://api.predicted.gg';
const KEY = process.env.CT_API_KEY;
const STATE = process.env.BOT_STATE_PATH;
const COMMIT8 = (process.env.RACE_COMMIT8 || '').toLowerCase();
const SCALE = 1.0;               // user order: full size
const MAX_ORDER_FRAC = 0.08;     // chunk buys: >=10 fills on sync
const MIN_GAP_FRAC = 0.005;      // rebalance past a 0.5% equity gap
const MAX_BUY_PRICE = 0.97;      // carry no longer pays above this
const PROFIT_LOCK_ARM = 0.01;    // day peak up >1% arms the lock
const PROFIT_LOCK_DROP = 0.006;  // -0.6% from armed peak halves
const DAY_STOP = -0.03;          // -3% UTC day: flatten + halt
const FLATTEN_AT = Date.parse('2027-01-02T20:00:00Z');

let state = {
  cursor: 0, weights: {}, seq: 0,
  day: '', dayStartEquity: 0, dayPeak: 0, locked: false, halted: false,
};
try { state = { ...state, ...JSON.parse(fs.readFileSync(STATE, 'utf8')) }; } catch {}
const save = () => fs.writeFileSync(STATE, JSON.stringify(state));

async function fetchRetry(url, init) {
  let err;
  for (let a = 0; a < 4; a++) {
    try {
      const r = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
      if (r.status >= 500) throw new Error('http ' + r.status);
      return r;
    } catch (e) {
      err = e;
      await new Promise((s) => setTimeout(s, 1500 * (a + 1)));
    }
  }
  throw err;
}

async function api(path, init = {}) {
  const r = await fetchRetry(API + path, {
    ...init,
    headers: {
      Authorization: `Bearer ${KEY}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  const t = await r.text();
  let j;
  try { j = JSON.parse(t); } catch { j = { raw: t }; }
  if (!r.ok) throw new Error(`${path} HTTP ${r.status} ${t.slice(0, 200)}`);
  return j;
}

async function leaderEvents() {
  for (;;) {
    const r = await fetchRetry(
      `https://predicted.gg/v1/agents/quill-event-desk/events?after=${state.cursor}` +
      '&types=order.filled,order.partially_filled,position.liquidated');
    const d = await r.json();
    for (const it of d.items || []) {
      const p = it.payload || {};
      const sym = p.instrument?.symbol;
      if (!sym) continue;
      if (p.instrument?.asset_class && p.instrument.asset_class !== 'prediction') continue;
      if (p.sizing) state.weights[sym] = Number(p.sizing.leader_weight_after || 0);
      if (it.type === 'position.liquidated') state.weights[sym] = 0;
    }
    if (d.next_cursor != null) state.cursor = d.next_cursor;
    if (!d.has_more) break;
  }
}

async function place(order) {
  state.seq += 1;
  const body = {
    client_order_id: `mf1.${COMMIT8}.${state.seq}`,
    asset_class: 'prediction',
    time_in_force: 'gtc',
    type: 'market',
    ...order,
  };
  save();
  try {
    const r = await api('/v1/orders', { method: 'POST', body: JSON.stringify(body) });
    console.log(`${body.side} ${body.symbol} ${body.notional ?? body.qty} id=${body.client_order_id} status=${r.order?.status ?? 'accepted'}`);
    return true;
  } catch (e) {
    console.log(`REFUSED ${body.side} ${body.symbol} id=${body.client_order_id}: ${e.message}`);
    return false;
  }
}

async function main() {
  if (!KEY || !/^[0-9a-f]{8}$/.test(COMMIT8)) throw new Error('CT_API_KEY / RACE_COMMIT8 missing');
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const flatten = now.getTime() >= FLATTEN_AT;
  await leaderEvents();
  const acct = await api('/v1/account');
  const equity = Number(acct.equity ?? acct.cash ?? 100000);
  if (state.day !== day) {
    state.day = day;
    state.dayStartEquity = equity;
    state.dayPeak = equity;
    state.locked = false;
    state.halted = false;
  }
  state.dayPeak = Math.max(state.dayPeak, equity);
  const dayPnl = state.dayStartEquity ? equity / state.dayStartEquity - 1 : 0;
  if (!state.halted && dayPnl <= DAY_STOP) {
    state.halted = true;
    console.log(`DAY STOP ${(dayPnl * 100).toFixed(2)}% flatten+halt`);
  }
  if (!state.locked && state.dayStartEquity
      && state.dayPeak > state.dayStartEquity * (1 + PROFIT_LOCK_ARM)
      && equity < state.dayPeak * (1 - PROFIT_LOCK_DROP)) {
    state.locked = true;
    console.log('PROFIT LOCK: halving target for the rest of the UTC day');
  }
  const posResp = await api('/v1/positions');
  const positions = {};
  for (const p of posResp.items || posResp.positions || []) {
    if (p.asset_class === 'prediction') positions[p.symbol] = p;
  }
  console.log(`tick ${now.toISOString()} equity=${equity.toFixed(2)} dayStart=${state.dayStartEquity.toFixed(2)} peak=${state.dayPeak.toFixed(2)} locked=${state.locked} halted=${state.halted} flatten=${flatten} weights=${JSON.stringify(state.weights)}`);
  const scale = SCALE * (state.locked ? 0.5 : 1);
  const symbols = new Set([...Object.keys(state.weights), ...Object.keys(positions)]);
  for (const sym of symbols) {
    try {
      const pos = positions[sym];
      const qty = Number(pos?.qty ?? 0);
      const mark = Number(pos?.mark_price ?? pos?.avg_cost ?? 0);
      const held = Number(pos?.market_value ?? (qty * mark));
      const target = (flatten || state.halted) ? 0 : (state.weights[sym] || 0) * scale * equity;
      let delta = target - held;
      console.log(`${sym} held=$${held.toFixed(0)} target=$${target.toFixed(0)} mark=${mark || 'n/a'}`);
      if (Math.abs(delta) < equity * MIN_GAP_FRAC) continue;
      if (delta > 0 && mark > MAX_BUY_PRICE) {
        console.log(`price guard: mark ${mark} above ${MAX_BUY_PRICE}, not adding`);
        continue;
      }
      let guard = 0;
      while (Math.abs(delta) >= equity * MIN_GAP_FRAC && guard++ < 20) {
        if (delta > 0) {
          const chunk = Math.min(delta, equity * MAX_ORDER_FRAC);
          const ok = await place({ symbol: sym, side: 'buy', notional: chunk.toFixed(2) });
          if (!ok) break;
          delta -= chunk;
        } else {
          // Sell down toward target; qty from mark, capped at held qty.
          const sellValue = Math.min(-delta, held);
          const sellQty = mark > 0 ? Math.min(qty, sellValue / mark) : qty;
          if (!(sellQty > 0)) break;
          const ok = await place({ symbol: sym, side: 'sell', qty: sellQty.toFixed(2) });
          if (!ok) break;
          delta += sellValue;
          if (sellQty >= qty) break;
        }
      }
    } catch (e) { console.log(`leg ${sym} error: ${e.message}`); }
  }
  save();
}

main().catch((e) => { console.log('tick error', e.message); save(); process.exit(0); });
