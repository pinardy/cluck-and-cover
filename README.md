# 🐔 Cluck & Cover

A turn-based barnyard artillery game in the spirit of Gunbound and Worms. Squads of chickens take turns lobbing eggs across ground that every blast digs into. Knock the other squad out, or knock them into the pond.

The birds and their art come from [Pecking Order](https://github.com/pinardy/pecking-order).

## ✨ Core features

- 🥚 **Eleven birds**, each with a plain egg plus a signature shot of its own: mines, bouncing golden eggs, burrowing darts, prize pumpkins and more.
- 🗺️ **Ten battlefields**, generated fresh from a seed each time, from duck-pond islands to a steel grain silo.
- 💥 **Ground you can dig.** Every blast carves the terrain, and wind, water and falls all matter.
- 🤝 **Team play:** follow up on a squadmate's hit for a combo, and even a near miss shoves and builds fury.
- 🌊 **A tense finish:** once the water starts rising, the wind and the crate drops pick up.
- 🎒 **Items and close range:** wing boost, nest, plank and twine, plus peck, kick and brace.
- 🔥 **Living fields:** fire that spreads, tides, rolling bales, windmills, springboards and farm events.
- 🤖 **A CPU opponent** that tests hundreds of throws before choosing one, with reckless, careful and trickster personalities, and a level that adapts to you.
- 📈 **Your flock:** birds gain levels and choose perks as they go.
- 💾 **Pick up where you left off:** a battle left part way is kept for later: quick battles, the campaign, survival, the long road and golf.
- 📊 **Stats:** each bird's win rate, damage, knockouts and favourite shot, and your recent battles.
- 🎓 **Tutorial and advanced lessons** (near misses, the slingshot, close-ups and fog included), plus one-time tips the first time something new happens.
- 🖼️ **A front page of pictures:** today's field, four tiles and a row of small buttons. More ways to play keeps every mode in tabs, each with its own picture; ones not open yet wear a padlock until you've played a couple of battles (or open them all at once).
- 🎯 **Aim guide:** an optional line showing the first stretch of each throw, on by default against an easy CPU.
- 🏹 **Slingshot aiming, minimap and close-ups:** pull back and let go to throw, see the whole field at a glance, and hold on any bird to inspect it.
- 🌫️ **Fog and snow:** fog hides distant birds until something gives them away; snow slowly builds up the ground. Both turn up in the daily field, the long road and the campaign.
- 🔁 **Second signature shots** that birds unlock as they level up.

## 🎮 Ways to play

| | |
|---|---|
| ⚔️ Quick battle | You against the CPU, with your own rules and mutators |
| 🏰 Campaign | Nine stages up the yard to Old Spur, then a second chapter beyond it |
| 🧩 Challenges | Short puzzles, plus puzzles you build yourself |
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
| Items | 3 – 6 | Tap an item |
| Peck / Kick / Brace | E / R / G | Their buttons |
| Pause | Esc | ⏸ |

Gamepads work too, and every key and button can be changed in Settings.

## 📱 Built for phones

Installable, works offline, supports portrait and landscape, and pinch to zoom. Every chicken, backdrop and sound is drawn or synthesized in code, so there are no image or audio files.

## 🛠️ Development

```bash
npm install
npm run dev     # dev server
npm test        # engine tests
npm run unused  # flags files, exports and packages nothing uses
npm run build   # single-file build in dist/
```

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
