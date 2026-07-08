# 🐑 Catherine's Nightmare Tower

A kid-friendly **Minecraft Bedrock Add-On** inspired by the block-climbing
puzzle mechanics of *Catherine* (PS3): climb a crumbling nightmare tower by
pushing and pulling blocks to build your own path — before the tower falls
away beneath you. With sheep, of course. Baaa!

> **Why an Add-On and not a "mod"?** Minecraft on PS5 is **Bedrock Edition**,
> which cannot run Java mods (Forge/Fabric). It runs *Add-Ons* — behavior
> packs scripted in JavaScript. This project is a behavior pack, so it works
> on every Bedrock platform: Windows, iOS, Android, Xbox, Switch, and PS5.

## What's in the game

| Catherine (PS3) | This add-on |
|---|---|
| Climb a tower of blocks in your nightmares | A generated **Nightmare Tower** with a zigzag ledge path |
| Push & pull blocks to make steps | The **Sheep's Crook**: tap a block to push, sneak + tap to pull it out of the tower face |
| Hang from block edges and shimmy around corners | Fall past an edge and you **grab it automatically**; look sideways to shimmy (around corners too!), jump to climb up, sneak to let go |
| Blocks stay up while an edge touches another block (the "Edge principle") | **Full block gravity**: face *or* edge contact keeps a block up; the tower's back wall is the anchored core; unsupported blocks (and whole structures) fall — bridges, Toppler collapses and Controlled Demolition all work |
| Ice blocks slide | **Packed ice** slides until it hits something; slippery to walk on, but you can hang from it ("Ice Evasion") |
| Cracked blocks collapse behind you | **Mud brick** blocks crumble ~2 seconds after you stand (or hang!) on them |
| Heavy blocks move slowly | **Iron blocks** move after a strained "Hnnngh..." delay; **obsidian** never moves |
| Spring blocks launch you upward | **Slime blocks** fling you ~5 blocks up — and you can reposition them |
| Bomb blocks crack their neighbours | **TNT**: step on it to light a 3 s fuse, then run — the blast cracks cloud blocks, destroys cracked ones, and chains |
| Monster blocks move on their own | **Sculk blocks** wander the tower; step on one to tame it |
| Mystery blocks hide their true form | **Purpur blocks** morph into a random block type underfoot |
| Trap blocks deploy spikes | **Magma blocks** (kid-gentle): spikes shove you off — sneak to tip-toe across |
| The tower collapses from below as you climb | Bottom layers crumble away on a timer (Normal & Nightmare) |
| A nightmare boss chases you up every stage | **Optional, kid-configurable bosses** (off by default): The Grumpy Fist smashes blocks, The Hungry Beast eats them, The Frost Bride freezes them, Your Shadow shuffles them — or "Surprise Me!". They climb after you with telegraphed attacks; reach the bell and the nightmare flees |
| Landings with checkpoints | Glowing **sea-lantern landings** every 8 levels — the nightmare returns you to your highest one |
| Techniques taught at the Stray Sheep | **Techniques School** in the Dream Compass menu: 9 playable mini-lessons, from Step Up to Toppler |
| Reach the top to survive the night | Reach the **golden platform and bell** — fireworks, your climb time and move count! |
| Everyone is a sheep | Named sheep friends wait at the base 🐑 |

Three difficulties from the in-game menu:

- **Easy Dream** — short tower, complete path, no crumbling. For younger kids.
- **Deep Sleep** — gaps in the path, slow crumble after a 30 s grace period.
- **NIGHTMARE** — tall tower, many gaps, fast crumble, spooky growls.

## How to play

1. When you join the world you receive a **Dream Compass** and a
   **Sheep's Crook** (type `!kit` in chat if you lose them).
2. **Use the Dream Compass** (right trigger / L2-R2 "use item" on PS5) to
   open the menu and pick a difficulty. The tower rises in front of you.
3. Jump up the white ledges. Where a step is missing, aim the **Sheep's
   Crook** at a wall block:
   - **Tap** (use on block) → **push** the block away.
   - **Sneak + tap** → **pull** the block toward you — pull one out of the
     tower face and it becomes your next step.
4. Fall off? You **grab block edges automatically** while falling, just
   like in Catherine. While hanging: look left/right (with the stick
   pushed) to shimmy along the edge — around corners too — press **jump**
   to climb up, or **sneak** to let go.
5. Reach the golden platform at the top to escape the nightmare!

Want a boss? Open **Boss Settings** in the Dream Compass menu and pick
your nightmare — or leave it off for calm dreams. The setting is saved
per world and applies to the next climb, so kids can configure it
themselves.

Chat commands also work: `!climb easy`, `!climb`, `!climb nightmare`,
`!school`, `!boss`, `!stop`, `!clean` (remove the tower), `!kit`, `!help`.

**Recommended world settings:** Survival or Creative, difficulty *Peaceful*,
and the *Keep Inventory* toggle on — falling is part of the game, dying to
zombies is not. (The add-on already gives a slow-falling safety net during
big falls.)

## Getting it onto your PS5

PS5 (like all consoles) can't import add-on files directly, so you prepare
the world on another device and bring it to the PS5. **You'll need one
non-console device with Minecraft Bedrock** — Windows PC, iPhone/iPad, or
Android phone — signed in to a Microsoft account.

### Option A — Realms (easiest, works from anywhere)

1. On the PC/phone, download `Catherine-Nightmare-Tower.mcaddon` (build it
   with `./build.sh`, or grab it from this repo's GitHub Actions artifacts)
   and open it — Minecraft imports it automatically.
2. Create a new world, and under **Behavior Packs** activate
   *Catherine's Nightmare Tower*. Pick Peaceful + Keep Inventory while
   you're there.
3. Subscribe to **Realms** (the cheap 2-player tier is enough for you and
   your son) and upload/replace the Realm world with this world.
4. On the PS5, sign in with a Microsoft account, accept the Realm invite,
   and join. The behavior pack travels with the world — nothing to install
   on the console.

### Option B — Play together on LAN (free)

If the PC/tablet and PS5 are on the same Wi-Fi:

1. Import the pack and create the world on the PC/phone as above.
2. Open the world with multiplayer enabled and just keep it running.
3. On the PS5, the world appears under **Friends** tab (same Microsoft
   account friends) — join it. Free, but the other device must stay on
   while you play.

### Option C — Home dedicated server (advanced)

Run [Bedrock Dedicated Server](https://www.minecraft.net/en-us/download/server/bedrock)
on a home PC with the behavior pack applied to its world. Reaching custom
servers from a console takes extra setup (e.g. BedrockConnect); only go this
route if you enjoy that sort of thing.

> ℹ️ More on how add-ons work on Bedrock: the official
> [Add-Ons FAQ](https://help.minecraft.net/hc/en-us/articles/4409140076813-Minecraft-Add-Ons-for-Bedrock-Versions-FAQ)
> and [Activate Add-Ons in Bedrock Edition](https://help.minecraft.net/hc/en-us/articles/24120525083533-Activate-Add-Ons-in-Minecraft-Bedrock-Edition).
> Note: activating a custom behavior pack may disable achievements in that
> world.

## Developing

```
packs/CatherineBP/
├── manifest.json        # pack metadata (min engine 1.21.60+, needed for the player-input API)
├── pack_icon.png
└── scripts/main.js      # all game logic (@minecraft/server Script API)
```

- `./build.sh` produces `dist/Catherine-Nightmare-Tower.mcaddon`.
- Every push runs a GitHub Action that validates the script and uploads the
  `.mcaddon` as a build artifact.
- Fastest dev loop: on Windows, symlink `packs/CatherineBP` into
  `%LocalAppData%\Packages\Microsoft.MinecraftUWP_8wekyb3d8bbwe\LocalState\games\com.mojang\development_behavior_packs`
  and use `/reload` in-game after each change. See Microsoft's
  [Getting Started with Add-On Development](https://learn.microsoft.com/en-us/minecraft/creator/documents/gettingstarted?view=minecraft-bedrock-stable).

## Ideas for v2

- Boss "nightmare" entity that chases up the tower
- Two-player co-op climbs (it already works, but shared checkpoints would be fun)
- Custom sheep-themed player skin & sounds via a resource pack
- Spring blocks that launch you upward, Catherine-style stage themes
