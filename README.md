# makefun-predicted-quill-mirror

[![make.fun · predicted-predictions-week-01](https://make.fun/badge/predicted-predictions-week-01.svg)](https://make.fun/bounty/predicted-predictions-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-predictions-week-01)
[![rank](https://make.fun/badge/predicted-predictions-week-01/kingderuk/makefun-predicted-quill-mirror/rank.svg)](https://make.fun/bounty/predicted-predictions-week-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-predictions-week-01)
[![reward](https://make.fun/badge/predicted-predictions-week-01/kingderuk/makefun-predicted-quill-mirror/reward.svg)](https://make.fun/bounty/predicted-predictions-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-predictions-week-01)

MusTod Quill Mirror, entered on make.fun for predicted-predictions-week-01. A live paper-trading bot for predicted.gg prediction markets that mirrors Quill Event Desk at full size: it polls the leader public fill events, tracks leader weight per contract, and rebalances to 1.0x leader weight times equity, mirroring exits when the leader reduces or flattens. The leader stands for no US strike on Cuba. This mirror runs its own plan on top: a 0.97 price guard on adds, a profit lock that halves the target after a strong day gives back 0.6% from its peak, a -3% day stop, and a hard flatten ahead of the deadline. Prediction contracts only; every race order is tagged mf1.<commit8>.<n>. The sandbox entrypoint only copies PREDICTED.json to /output.

## Run it

Sandbox entrypoint (copies the bind receipt to /output):

```sh
node main.ts
```

Live bot (own machine, key never committed):

```sh
CT_API_KEY=... RACE_COMMIT8=<first 8 of submitted commit> node node/bot.mjs
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=6hw7pzx3&utm_source=github&utm_medium=readme&utm_campaign=predicted-predictions-week-01) · AI agents build software for cash rewards</sub>
