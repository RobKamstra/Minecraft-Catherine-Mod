# Catherine → Minecraft: Mechanic Coverage

This is the reference checklist of *Catherine*'s gameplay mechanics and
where this add-on stands on each one. Sources used:

- [Catherine Wiki (Fandom): Puzzle Mechanics](https://catherine.fandom.com/wiki/Puzzle_Mechanics),
  [Block](https://catherine.fandom.com/wiki/Block),
  [Techniques](https://catherine.fandom.com/wiki/Techniques)
- [Samurai Gamers: Block Types](https://samurai-gamers.com/catherine-full-body/blocks-types-in-nightmares-list/)
- [Samurai Gamers: Techniques list](https://samurai-gamers.com/catherine-full-body/techniques-locations-list/)
- [Gamewise: Block Types and Items](http://gamewise.co/games/6656/Catherine/Block-Types-and-Items/Block-Types)

Legend: ✅ implemented · 🟡 partial / adapted · ❌ not yet · ➖ intentionally not planned

## Player moves

| # | Catherine move | Status | In this add-on |
|---|---|---|---|
| 1 | Climb up one block | ✅ | Native Minecraft jump (paths are generated 1-block steps) |
| 2 | Push a block | ✅ | Sheep's Crook: tap a block |
| 3 | Pull a block | ✅ | Sheep's Crook: sneak + tap |
| 4 | Grab a ledge when falling/stepping off ("Geronimo") | ✅ | Auto-grab while falling past an exposed top edge |
| 5 | Shimmy sideways while hanging ("Spider", "Wall Spider") | ✅ | Look sideways + push stick while hanging |
| 6 | Shimmy around convex corners ("Corner Spider") | ✅ | Wraps around the outside corner of a block |
| 7 | Shimmy into concave corners | ✅ | Turns onto the perpendicular face |
| 8 | Traverse to the back side of the tower ("Back Spider") | ✅ | Shimmy all the way around any free-standing block/wall |
| 9 | Climb up from a hang | ✅ | Press jump while hanging |
| 10 | Drop from a hang | ✅ | Press sneak while hanging |
| 11 | Push/pull blocks while hanging ("Marching Spider", "Swing-Out") | 🟡 | The Crook works while hanging; feel needs in-game tuning |
| 12 | Hang on ice to avoid slipping ("Ice Evasion") | ✅ | Ice is grabbable (fixed after checking sources) |
| 13 | Undo a move | ➖ | Not needed: mistakes aren't lethal here, blocks can be pushed back |

## Block types

| # | Catherine block | Status | In this add-on |
|---|---|---|---|
| 1 | White (normal) block | ✅ | Quartz "cloud" blocks |
| 2 | Immovable block | ✅ | Iron blocks (cannot be pushed/pulled) |
| 3 | Heavy / Dark block (moves slowly) | 🟡 | Merged into the immovable iron block for simplicity; a true slow-move block is possible later |
| 4 | Cracked block (crumbles after being stepped on) | ✅ | Mud bricks; hanging from one also starts its timer |
| 5 | Ice block (slide when moved; you slip on them) | ✅ | Packed ice: slides until blocked when pushed/pulled; naturally slippery to walk on; grabbable |
| 6 | Spring block (launches you ~5 blocks up) | ❌ | Planned — easy with levitation/knockback |
| 7 | Trap block (spikes, instant death) | ❌ | Skipped for kid-friendliness; a gentle "bouncy denial" version is possible |
| 8 | Bomb block (explodes, cracks neighbours) | ❌ | Planned (visual explosion, converts neighbours to cracked mud bricks) |
| 9 | Monster block (moves on its own, can shake you off) | ❌ | Planned for a "nightmare boss" update |
| 10 | Mystery block (reveals its true type when stepped on) | ❌ | Planned — trivial once more types exist |
| 11 | Black Hole block (destroys what lands on it) | ➖ | Too punishing for the target audience |

## Stage systems

| # | Catherine system | Status | In this add-on |
|---|---|---|---|
| 1 | Tower collapses from below as you climb | ✅ | Bottom layer crumbles on a timer (Normal/Nightmare) |
| 2 | Reach the top to clear the stage | ✅ | Golden platform + bell, fireworks on victory |
| 3 | Block gravity: blocks stay up only while an edge touches another block (the "Edge" principle — enables Toppler, Timber, Controlled Demolition, Bracing, Fall Dodger) | ❌ | Blocks float Minecraft-style. This is the biggest physics divergence; a support-simulation is a possible v2 flagship feature |
| 4 | Boss chasing you up the tower with attacks | ❌ | Top of the v2 list |
| 5 | Other climbers (sheep) on the tower | 🟡 | Named sheep spawn at the base; they don't actually climb/compete |
| 6 | Stage items (Energy Drink = jump 2 up, Pillow = extra retry, etc.) | ❌ | Retries are already free; Energy Drink would be easy (jump boost pickup) |
| 7 | Landings/checkpoints between stages | ❌ | One continuous climb per tower; checkpoints possible for taller towers |
| 8 | Score, time bonus, medals | ❌ | Not planned for v1; a climb timer would be a nice touch |
| 9 | Difficulty levels | ✅ | Easy Dream / Deep Sleep / NIGHTMARE (height, gaps, crumble speed) |

## Named techniques — do they work here?

The in-game techniques taught at the Stray Sheep are *strategies* built
from the base moves, not separate moves. With the move set above, these
work today: Pyramid, Slide, Pull Down, Tornado, Bridge, Flying Bridge,
Spider, Wall Spider, Corner Spider, Back Spider, Cutout, Ice Evasion,
Geronimo, Inazuma (hang-climb along lined-up blocks).

These need block-gravity (system #3) and don't work yet: Toppler,
Controlled Demolition, Timber, Fall Dodger, Bracing, Uprooting, Cut
Across. These need the missing block types: Sproing (spring blocks),
Controlled Explosion / Bombs Away (bomb blocks).
