# token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/museshiro/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/museshiro/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token launch radar v5: value = size × launch odds × share, each term held out twice — walk-forward + leave-one-out, rank bands from 200 refits, farm plans netted to $/hour. It ranks the pre-token protocols in DefiLlama's index by implied launch value, with a concrete farm plan for each one. The model scores every protocol from the snapshot's own figures — TVL, seven-day growth, how long it has run with no token, and how many chains carry its TVL — and the static dashboard lets you sort, filter by category or chain, open a detail view with the model's full arithmetic, and re-rank the board live in a model sandbox.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=xrr5vp10&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
