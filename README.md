# 🐔 Cluck & Cover

[![Deploy](https://github.com/pinardy/cluck-and-cover/actions/workflows/deploy.yml/badge.svg)](https://github.com/pinardy/cluck-and-cover/actions/workflows/deploy.yml)

**▶️ Play it at [pinardy.github.io/cluck-and-cover](https://pinardy.github.io/cluck-and-cover/)**

A turn-based barnyard artillery game in the spirit of Gunbound and Worms. Squads of chickens take turns lobbing eggs across ground that every blast digs into. Knock the other squad out, or knock them into the pond.

The birds and their art come from [Pecking Order](https://github.com/pinardy/pecking-order).

## ✨ Core features

- 🥚 **Thirteen birds**, each with a plain egg and a signature shot (a second one unlocks as they level up): honey that sticks feet, frost that freezes, eggs that swap birds round.
- 🗺️ **Eleven seeded battlefields** with ground that every blast digs into, plus wind, water, fire, fog and snow.
- 🤝 **Team play:** combos, shoves and fury, with items (shovels and scarecrows among them) and close-range moves like peck, kick and brace.
- 🏗️ **Dig in first:** an optional opening of two building rounds, before the farm's hawks, foxes and mudslides join in.
- 🤖 **A CPU opponent** with three personalities and a level that adapts to you.
- 📈 **Progress:** birds level up and pick perks, stats track every battle, and unfinished battles are saved.
- 🎓 **Tutorial and lessons**, an optional aim guide, slingshot aiming, a minimap and close-ups.

## 🎮 Ways to play

| | |
|---|---|
| ⚔️ Quick battle | You against the CPU, with your own rules and mutators |
| 🏰 Campaign | Nine stages up the yard to Old Spur, then a second chapter beyond it |
| 🧩 Challenges | Short puzzles, some against straw bullies and lobbers that fight back, with a Show me when you are stuck, plus puzzles you build yourself, with a Check it that finds a way through |
| 📅 Daily field | The same field for everyone, scored |
| 🌊 Survival / 🛣️ Long road | Battle after battle, with wounds carrying over |
| 👑 King of the hill | Hold the hilltop to score |
| ⛳ Egg golf | A hole on every field, nine-hole rounds, up to four players or a CPU golfer, and a ghost of your best |
| 🦃 Boss raid | Team up against the Gobbler |
| 💀 Boss rush | The campaign's five hardest fights back to back, one squad, wounds carry over |
| 👥 Team, free-for-all, two players | Up to four squads on one device |
| 🌐 Online | Up to four players, peer to peer, with no server |
| 🎯 Practice range | Every shot, as often as you like |

## 🕹️ Controls

| | ⌨️ Keyboard | 📱 Touch |
|---|---|---|
| Walk | A D | ◀ ▶ |
| Aim | W S | Drag from the bird |
| Jump | Enter | Jump |
| Throw | Hold Space | Hold Throw |
| Change shot | Q | Tap a shot |
| Items | 3 – 8 | Tap an item |
| Peck / Kick / Brace | E / R / G | Their buttons |
| Pause | Esc | ⏸ |

Gamepads work too, and every key and button can be changed in Settings.

## 📱 Built for phones

Installable, works offline, supports portrait and landscape, and pinch to zoom. Every chicken, backdrop and sound is drawn or synthesized in code, so there are no image or audio files.

## 🛠️ Development

```bash
npm install
npm run dev     # dev server
npm test        # every test, CPU battles included
npm run test:quick  # leaves out the slow ones (*.slow.test.ts): about a third of the time
npm run unused  # flags files, exports and packages nothing uses
npm run build   # single-file build in dist/
```

Every push to `main` runs the tests (split three ways, side by side), builds, and deploys `dist/` to GitHub Pages (`.github/workflows/deploy.yml`). Pull requests run the same checks without deploying.

| Folder | What it is |
|---|---|
| `src/game/` | Deterministic 60 Hz engine, with no DOM: maps, birds, CPU, replays |
| `src/render/` | Canvas drawing: the scene in layers, the effects each event shows, the camera |
| `src/ui/` | React screens; each way of playing keeps its menu and its battle in one file |
| `src/ui/battle/` | The battle screen's parts, the running battle (`run.ts`) and its input (`input.ts`) |
| `src/ui/setup/` | The setup screen's parts: field, opponents, options, the bird card |
| `src/styles/` | Shared styles and screens; `battle/` holds the battle's, one file per part |
| `src/net.ts` | WebRTC peer-to-peer link |

## 🙏 Credits

The chicken rig, roster, palette, sounds, music and Fredoka font come from [Pecking Order](https://github.com/pinardy/pecking-order). Fredoka is used under the SIL Open Font License; see `src/assets/Fredoka-OFL.txt`.
