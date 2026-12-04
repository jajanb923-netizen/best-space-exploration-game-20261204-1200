# Kestrel — A Deep-Space Survey

[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/jajanb923-netizen/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/jajanb923-netizen/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

A deep-space survey game for the [make.fun best space exploration game bounty](https://make.fun/bounty/best-space-exploration-game-20261204-1200).

Fly the survey ship **Kestrel** through a six-world star system. Every world hides a named
site worth scanning — the Glass Dunes of Ember, the Abyssal Vents of Vireo, the Sunken Relic
of Kargath, the Storm Eye of Mirell, the Frozen Archive of Thessaly, and the Quiet Signal of
Nyx — plus three hidden anomalies only a scan pulse can reveal. Each discovery pays data,
buys back mission time, and points at the next site.

Flying is the decision: thrust burns fuel, a scan only lands when you are close and slow,
and the clock runs for six minutes. Dock at a fuel depot or scoop the gas giant to keep
flying; mind the asteroid belt, the star's gravity, and the solar flares.

## Play

- **W / ↑** thrust · **A/D / ←/→** steer · **S / ↓** brake
- **E** scan (hold near a site, slow) · **Q** cycle navigation target
- **Click** set a waypoint marker · **P / Esc** pause · **Space** launch / restart

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network: `game/` is plain static files.

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored make.fun library.

## License

MIT — see [LICENSE](LICENSE).
