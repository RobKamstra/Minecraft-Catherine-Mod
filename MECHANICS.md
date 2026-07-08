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
| 3 | Heavy / Dark block (moves slowly) | ✅ | Iron blocks: the Crook moves them after a strained delay ("Hnnngh...") |
| 4 | Cracked block (crumbles after being stepped on) | ✅ | Mud bricks; hanging from one also starts its timer |
| 5 | Ice block (slide when moved; you slip on them) | ✅ | Packed ice: slides until blocked when pushed/pulled; naturally slippery to walk on; grabbable |
| 6 | Spring block (launches you ~5 blocks up) | ✅ | Slime blocks: standing on one launches you skyward; movable to where you need a boost |
| 7 | Trap block (spikes, instant death) | 🟡 | Magma blocks, kid-gentle: spikes shove you off (small sting); sneaking tip-toes across |
| 8 | Bomb block (explodes, cracks neighbours) | ✅ | TNT: stepping on it lights a 3 s fuse; blast cracks cloud blocks, destroys cracked ones, chains to other bombs |
| 9 | Monster block (moves on its own, can shake you off) | ✅ | Sculk blocks wander on their own; step on one to tame it into a cloud block; can't be grabbed or moved |
| 10 | Mystery block (reveals its true type when stepped on) | ✅ | Purpur blocks morph into a random type underfoot |
| 11 | Black Hole block (destroys what lands on it) | ➖ | Too punishing for the target audience |
| — | Immovable block (never moves) | ✅ | Obsidian (previously iron played this role) |

## Stage systems

| # | Catherine system | Status | In this add-on |
|---|---|---|---|
| 1 | Tower collapses from below as you climb | ✅ | Bottom layer crumbles on a timer (Normal/Nightmare) |
| 2 | Reach the top to clear the stage | ✅ | Golden platform + bell, fireworks on victory |
| 3 | Block gravity: blocks stay up only while an edge touches another block (the "Edge" principle — enables Toppler, Timber, Controlled Demolition, Bracing, Fall Dodger) | ✅ | Implemented: face **or edge** contact keeps a block up, the tower's back wall is the anchored core, unsupported blocks fall (whole structures collapse intact, one level per settle step) |
| 4 | Boss chasing you up the tower with attacks | ✅ | Optional & kid-configurable (Dream Compass → Boss Settings, off by default): four Catherine-homage bosses — The Grumpy Fist (smashes blocks to cracked), The Hungry Beast (eats blocks), The Frost Bride (freezes blocks to ice), Your Shadow (shuffles blocks) — plus random mode. The boss clings to the tower face, rises after you (riding the crumble line), telegraphs attacks on nearby blocks, and ends the climb if it reaches you; winning makes it flee |
| 5 | Other climbers (sheep) on the tower | 🟡 | Named sheep spawn at the base; they don't actually climb/compete |
| 6 | Stage items (Energy Drink = jump 2 up, Pillow = extra retry, etc.) | ❌ | Retries are already free; Energy Drink would be easy (jump boost pickup) |
| 7 | Landings/checkpoints between stages | ✅ | Glowing sea-lantern landings every 8 levels; the nightmare returns you to your highest landing |
| 8 | Score, time bonus, medals | 🟡 | Climb time + block-move count announced on victory; no medals |
| 9 | Difficulty levels | ✅ | Easy Dream / Deep Sleep / NIGHTMARE (height, gaps, special-block mix, crumble speed) |
| 10 | Technique tutorials at landings | ✅ | **Techniques School** in the Dream Compass menu: 9 playable mini-lessons (Step Up, Pyramid, Flying Bridge, Spider, Corner Spider, Ice Evasion, Sproing, Controlled Explosion, Toppler) |

## Named techniques — do they work here?

The in-game techniques taught at the Stray Sheep are *strategies* built
from the base moves, not separate moves. With the move set, gravity and
block types above, all of these now work: Pyramid, Slide, Pull Down,
Tornado, Bridge, Flying Bridge, Spider, Wall Spider, Corner Spider,
Back Spider, Cutout, Cut Across, Ice Evasion, Ice Pulling, Geronimo,
Inazuma, Toppler, Controlled Demolition, Timber, Fall Dodger, Bracing,
Uprooting, Sproing, Controlled Explosion, Bombs Away.

Nine of them have guided practice stages in the **Techniques School**
(Dream Compass → Techniques School).
