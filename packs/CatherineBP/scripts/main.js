// ============================================================
//  Catherine's Nightmare Tower
//  A kid-friendly Minecraft Bedrock add-on inspired by the
//  block-climbing puzzles of Catherine (PS3).
//
//  - Dream Compass: menu (climbs, Techniques School, help)
//  - Sheep's Crook: tap = push a block, sneak + tap = pull
//  - Ledge hang: auto-grab while falling; look sideways to
//    shimmy (corners too), jump to climb up, sneak to let go
//  - Block gravity (the "Edge principle"): a block stays up
//    while a face or an edge touches another block; the tower's
//    back wall is the anchored core. Unsupported blocks fall.
// ============================================================

import {
  world,
  system,
  ItemStack,
  InputButton,
  ButtonState,
} from "@minecraft/server";
import { ActionFormData, MessageFormData } from "@minecraft/server-ui";

// ---------- Blocks ----------

const BLOCKS = {
  cloud: "minecraft:quartz_block", // normal dream block
  ice: "minecraft:packed_ice", // slides when moved, slippery
  cracked: "minecraft:mud_bricks", // crumbles after you stand on it
  heavy: "minecraft:iron_block", // moves, but slowly
  immovable: "minecraft:obsidian", // cannot be moved at all
  spring: "minecraft:slime", // launches you ~5 blocks up
  bomb: "minecraft:tnt", // step on it to light the fuse
  monster: "minecraft:sculk", // wanders; step on it to tame it
  mystery: "minecraft:purpur_block", // reveals its true self when stepped on
  trap: "minecraft:magma", // spikes! shoves you off (sneak to cross)
  landing: "minecraft:sea_lantern", // checkpoint platforms
  base: "minecraft:smooth_stone",
  goal: "minecraft:gold_block",
  bell: "minecraft:bell",
  air: "minecraft:air",
};

// Everything the tower is made of (crumbles, gets cleaned up).
const TOWER_TYPES = [
  BLOCKS.cloud,
  BLOCKS.ice,
  BLOCKS.cracked,
  BLOCKS.heavy,
  BLOCKS.immovable,
  BLOCKS.spring,
  BLOCKS.bomb,
  BLOCKS.monster,
  BLOCKS.mystery,
  BLOCKS.trap,
  BLOCKS.landing,
];
// Blocks the Sheep's Crook can push/pull normally.
const MOVABLE = [
  BLOCKS.cloud,
  BLOCKS.ice,
  BLOCKS.cracked,
  BLOCKS.spring,
  BLOCKS.bomb,
  BLOCKS.mystery,
];
// Blocks you can hang from by their top edge. Ice included - in
// Catherine, hanging from ice is how you avoid slipping ("Ice
// Evasion"). Monster blocks bite and magma spikes - no grabbing.
const GRABBABLE = [
  BLOCKS.cloud,
  BLOCKS.ice,
  BLOCKS.cracked,
  BLOCKS.heavy,
  BLOCKS.immovable,
  BLOCKS.spring,
  BLOCKS.bomb,
  BLOCKS.mystery,
  BLOCKS.landing,
  BLOCKS.goal,
];
// Blocks affected by the Edge-principle gravity.
const GRAVITY_TYPES = TOWER_TYPES;

const NICE_NAMES = {
  [BLOCKS.cloud]: "a cloud block",
  [BLOCKS.ice]: "ice",
  [BLOCKS.cracked]: "a cracked block",
  [BLOCKS.heavy]: "a heavy block",
  [BLOCKS.spring]: "a spring",
  [BLOCKS.monster]: "a monster block",
};

// ---------- Difficulty ----------

const DIFFICULTY = {
  easy: {
    label: "Easy Dream",
    height: 10,
    gapChance: 0.0,
    crumbleTicks: 0, // 0 = the tower never crumbles
    graceTicks: 0,
    growl: false,
    wall: [[BLOCKS.cloud, 1]],
    ledgeSpecial: 0.0,
  },
  normal: {
    label: "Deep Sleep",
    height: 18,
    gapChance: 0.22,
    crumbleTicks: 240, // one layer every 12 seconds
    graceTicks: 600, // 30 seconds before crumbling starts
    growl: false,
    wall: [
      [BLOCKS.cloud, 70],
      [BLOCKS.ice, 6],
      [BLOCKS.cracked, 6],
      [BLOCKS.heavy, 4],
      [BLOCKS.immovable, 3],
      [BLOCKS.spring, 2],
      [BLOCKS.bomb, 3],
      [BLOCKS.monster, 2],
      [BLOCKS.mystery, 3],
      [BLOCKS.trap, 1],
    ],
    ledgeSpecial: 0.1,
  },
  nightmare: {
    label: "NIGHTMARE",
    height: 26,
    gapChance: 0.35,
    crumbleTicks: 140, // one layer every 7 seconds
    graceTicks: 400, // 20 seconds of grace
    growl: true,
    wall: [
      [BLOCKS.cloud, 50],
      [BLOCKS.ice, 9],
      [BLOCKS.cracked, 9],
      [BLOCKS.heavy, 5],
      [BLOCKS.immovable, 5],
      [BLOCKS.spring, 3],
      [BLOCKS.bomb, 6],
      [BLOCKS.monster, 4],
      [BLOCKS.mystery, 5],
      [BLOCKS.trap, 4],
    ],
    ledgeSpecial: 0.18,
  },
};

const LEDGE_POOL = [
  [BLOCKS.ice, 3],
  [BLOCKS.cracked, 3],
  [BLOCKS.spring, 2],
  [BLOCKS.mystery, 2],
];
const MYSTERY_POOL = [
  [BLOCKS.cloud, 30],
  [BLOCKS.ice, 20],
  [BLOCKS.cracked, 20],
  [BLOCKS.spring, 15],
  [BLOCKS.heavy, 15],
];

const WALL_WIDTH = 7;
const LANDING_EVERY = 8; // a checkpoint landing every N levels
const CRACKED_BREAK_DELAY = 35; // ticks after standing on a cracked block
const BOMB_FUSE = 60; // ticks from stepping on a bomb to boom
const ICE_SLIDE_MAX = 4;
const SHEEP_NAMES = ["Vincent", "Orlando", "Johnny", "Toby"];

const COMPASS_NAME = "§dDream Compass";
const CROOK_NAME = "§bSheep's Crook";

const STATE_PROP = "catherine:game";

// ---------- Game state ----------

// game = { kind: "tower"|"tutorial", anchorWall, active, diff, tut,
//          x0, baseY, zWall, width, height, crumbleY, won,
//          startTick, moves, checkpoints: {playerName: {x,y,z}} }
let game = null;
let nextCrumbleTick = 0;
let tick = 0;
const pendingCracked = new Map(); // "x,y,z" -> tick to break at
const fuses = new Map(); // "x,y,z" -> { left } ticks to explosion
const pendingHeavy = new Set(); // heavy blocks mid-"heave"
let gravityDirty = false;

function saveState() {
  try {
    world.setDynamicProperty(STATE_PROP, game ? JSON.stringify(game) : "");
  } catch (e) {}
}

function loadState() {
  try {
    const raw = world.getDynamicProperty(STATE_PROP);
    if (typeof raw === "string" && raw.length > 0) {
      game = JSON.parse(raw);
      if (game && game.active) {
        const diff = DIFFICULTY[game.diff] || DIFFICULTY.easy;
        nextCrumbleTick = tick + (diff.crumbleTicks > 0 ? diff.graceTicks : 0);
      }
    }
  } catch (e) {
    game = null;
  }
}

// ---------- Small helpers ----------

function overworld() {
  return world.getDimension("overworld");
}

function key(x, y, z) {
  return x + "," + y + "," + z;
}

// The playable region around the current build.
function inRegion(x, y, z) {
  if (!game) return false;
  return (
    x >= game.x0 - 2 &&
    x <= game.x0 + game.width + 1 &&
    y >= game.baseY &&
    y <= game.baseY + game.height + 2 &&
    z >= game.zWall &&
    z <= game.zWall + 5
  );
}

function getBlockSafe(x, y, z) {
  try {
    return overworld().getBlock({ x, y, z });
  } catch (e) {
    return undefined;
  }
}

function setBlockSafe(x, y, z, type) {
  const b = getBlockSafe(x, y, z);
  if (b) {
    try {
      b.setType(type);
    } catch (e) {}
  }
}

function airAt(x, y, z) {
  const b = getBlockSafe(x, y, z);
  return b !== undefined && b.typeId === BLOCKS.air;
}

function markGravity() {
  gravityDirty = true;
}

function particlesAt(x, y, z) {
  try {
    overworld().spawnParticle("minecraft:basic_smoke_particle", {
      x: x + 0.5,
      y: y + 0.5,
      z: z + 0.5,
    });
  } catch (e) {}
}

function soundAll(id, opts) {
  for (const p of world.getAllPlayers()) {
    try {
      p.playSound(id, opts);
    } catch (e) {}
  }
}

function announce(msg) {
  world.sendMessage(msg);
}

function bigTitle(title, subtitle, sound) {
  for (const p of world.getAllPlayers()) {
    try {
      p.onScreenDisplay.setTitle(title, {
        subtitle: subtitle,
        fadeInDuration: 5,
        stayDuration: 70,
        fadeOutDuration: 15,
      });
      if (sound) p.playSound(sound);
    } catch (e) {}
  }
}

function pickWeighted(pairs) {
  let total = 0;
  for (const pair of pairs) total += pair[1];
  let r = Math.random() * total;
  for (const [t, w] of pairs) {
    r -= w;
    if (r <= 0) return t;
  }
  return pairs[0][0];
}

function randInt(n) {
  return Math.floor(Math.random() * n);
}

// ---------- Kit (Dream Compass + Sheep's Crook) ----------

function makeCompass() {
  const it = new ItemStack("minecraft:compass", 1);
  it.nameTag = COMPASS_NAME;
  it.setLore(["§7Use me to visit", "§7the Nightmare Tower..."]);
  return it;
}

function makeCrook() {
  const it = new ItemStack("minecraft:stick", 1);
  it.nameTag = CROOK_NAME;
  it.setLore([
    "§7Tap a dream block to PUSH it.",
    "§7Sneak + tap to PULL it out",
    "§7and make yourself a step!",
  ]);
  return it;
}

function giveKit(player) {
  try {
    const inv = player.getComponent("minecraft:inventory");
    if (!inv || !inv.container) return;
    inv.container.addItem(makeCompass());
    inv.container.addItem(makeCrook());
    player.sendMessage(
      "§d🐑 You received the Dream Compass and the Sheep's Crook!"
    );
  } catch (e) {}
}

// ---------- Tower generation ----------

// Precompute the ledge path: a snake staircase that sweeps sideways
// one step per level and turns at the edges on corner platforms that
// jut out one block (z+1). Landings (checkpoints) replace a level
// every LANDING_EVERY levels. The pattern guarantees no placed block
// ever sits 1-2 blocks directly above a stand-spot in the same column.
function planPath(x0, width, height, diff) {
  const levels = [];
  let p = x0 + Math.floor(width / 2);
  let dir = Math.random() < 0.5 ? -1 : 1;
  for (let i = 0; i < height; i++) {
    let corner = false;
    if (i > 0) {
      if (p + dir < x0 || p + dir >= x0 + width) {
        dir = -dir;
        corner = true;
      } else {
        p += dir;
      }
    }
    const landing = i > 0 && i % LANDING_EVERY === 0 && !corner;
    levels.push({ p, corner, landing, gap: false, type: BLOCKS.cloud });
  }
  // Puzzle gaps: never on corners/landings, next to landings, first
  // three levels, the last level, or twice in a row.
  let lastGap = false;
  for (let i = 3; i < height - 1; i++) {
    const L = levels[i];
    const nearLanding =
      L.landing || levels[i - 1].landing || (levels[i + 1] && levels[i + 1].landing);
    if (!L.corner && !nearLanding && !lastGap && Math.random() < diff.gapChance) {
      L.gap = true;
      lastGap = true;
    } else {
      lastGap = false;
    }
  }
  // Special-block ledges on straight, non-gap levels.
  for (let i = 2; i < height - 1; i++) {
    const L = levels[i];
    if (!L.corner && !L.gap && !L.landing && Math.random() < diff.ledgeSpecial) {
      L.type = pickWeighted(LEDGE_POOL);
    }
  }
  // Landing columns: 3 wide, minus columns where a corner platform
  // one or two levels up/down would collide head- or feet-wise.
  for (let i = 0; i < height; i++) {
    const L = levels[i];
    if (!L.landing) continue;
    L.cols = [L.p - 1, L.p, L.p + 1].filter((c) => {
      if (c < x0 || c >= x0 + width) return false;
      for (const j of [i - 2, i - 1, i + 1, i + 2]) {
        if (j >= 0 && j < height && levels[j].corner && levels[j].p === c)
          return false;
      }
      return true;
    });
    if (L.cols.length === 0) L.landing = false; // degenerate - plain ledge
  }
  return levels;
}

function buildTower(player, diffName) {
  const diff = DIFFICULTY[diffName];
  const loc = player.location;

  const width = WALL_WIDTH;
  const x0 = Math.floor(loc.x) - Math.floor(width / 2);
  const baseY = Math.floor(loc.y);
  // The wall stands a few blocks north (-z) of where the player is.
  const zWall = Math.floor(loc.z) - 6;
  const zLedge = zWall + 1;
  const height = diff.height;
  const topY = baseY + height;

  game = {
    kind: "tower",
    anchorWall: true,
    active: true,
    diff: diffName,
    x0,
    baseY,
    zWall,
    width,
    height,
    crumbleY: baseY,
    won: false,
    startTick: tick,
    moves: 0,
    checkpoints: {},
  };
  nextCrumbleTick = tick + diff.graceTicks;
  pendingCracked.clear();
  fuses.clear();
  pendingHeavy.clear();

  // Base platform (safe zone - never crumbles).
  for (let x = x0 - 1; x <= x0 + width; x++) {
    for (let z = zWall + 1; z <= zWall + 5; z++) {
      setBlockSafe(x, baseY - 1, z, BLOCKS.base);
    }
  }
  // Clear a play space in front of the wall so the climb is always
  // possible even if the tower rises through a hillside.
  for (let y = baseY; y <= topY + 2; y++) {
    for (let x = x0 - 1; x <= x0 + width; x++) {
      for (let z = zWall + 1; z <= zWall + 4; z++) {
        setBlockSafe(x, y, z, BLOCKS.air);
      }
    }
  }

  // The wall: a solid face of dream blocks, our block supply.
  for (let y = baseY; y < topY; y++) {
    for (let x = x0; x < x0 + width; x++) {
      setBlockSafe(x, y, zWall, pickWallBlock(diff));
    }
  }

  // Ledges, corners, landings and gaps from the precomputed plan.
  const levels = planPath(x0, width, height, diff);
  for (let i = 0; i < height; i++) {
    const y = baseY + i;
    const L = levels[i];
    if (L.landing) {
      for (const c of L.cols) setBlockSafe(c, y, zLedge + 1, BLOCKS.landing);
      continue;
    }
    if (L.gap) {
      // A hole in the path! Make sure the wall block behind the gap
      // is movable so the puzzle is always solvable.
      setBlockSafe(L.p, y, zWall, BLOCKS.cloud);
      continue;
    }
    setBlockSafe(L.p, y, L.corner ? zLedge + 1 : zLedge, L.type);
  }

  // Golden goal platform + the bell.
  for (let x = x0; x < x0 + width; x++) {
    for (let z = zWall; z <= zWall + 2; z++) {
      setBlockSafe(x, topY, z, BLOCKS.goal);
      for (let y = topY + 1; y <= topY + 3; y++) setBlockSafe(x, y, z, BLOCKS.air);
    }
  }
  setBlockSafe(x0 + Math.floor(width / 2), topY + 1, zWall + 1, BLOCKS.bell);

  // Sheep friends at the base.
  const dim = overworld();
  for (let i = 0; i < 3; i++) {
    try {
      const sheep = dim.spawnEntity("minecraft:sheep", {
        x: x0 + 1 + i * 2 + 0.5,
        y: baseY,
        z: zWall + 4 + 0.5,
      });
      sheep.nameTag = SHEEP_NAMES[i % SHEEP_NAMES.length];
    } catch (e) {}
  }

  // Move the player to the start.
  hangs.clear();
  try {
    player.teleport({
      x: x0 + Math.floor(width / 2) + 0.5,
      y: baseY,
      z: zWall + 3.5,
    });
  } catch (e) {}

  // An optional nightmare boss, if the kids configured one.
  const bossMode = getBossMode();
  if (bossMode !== "off") {
    const idx =
      bossMode === "random"
        ? randInt(BOSSES.length)
        : Math.min(Math.max(parseInt(bossMode) || 0, 0), BOSSES.length - 1);
    game.boss = { idx, y: baseY };
    bossNextAttack = tick + 400; // a moment of peace before the first attack
    bossNextRise = tick + (BOSS_RISE_PERIOD[diffName] || 170);
    bossNextRoar = tick + 200;
    system.runTimeout(() => {
      if (!game || !game.active || !game.boss) return;
      spawnBossEntity();
      const def = BOSSES[game.boss.idx];
      bigTitle("§4" + def.name + "!", "§c" + def.desc, "mob.enderdragon.growl");
      announce("§4" + def.name + "§c climbs out of the depths behind you...");
    }, 90);
  }

  saveState();

  // Countdown!
  announce(
    "§d🐑 " +
      diff.label +
      " tower has risen! §7Reach the golden bell at the top!"
  );
  announce("§7Glowing landings are checkpoints - the nightmare can't take those from you.");
  bigTitle("§d3...", "", "note.pling");
  system.runTimeout(() => bigTitle("§d2...", "", "note.pling"), 20);
  system.runTimeout(() => bigTitle("§d1...", "", "note.pling"), 40);
  system.runTimeout(
    () => bigTitle("§aCLIMB!", "§fThe nightmare is coming...", "random.levelup"),
    60
  );
}

function pickWallBlock(diff) {
  return pickWeighted(diff.wall);
}

function removeBuild(quiet) {
  if (!game) return;
  const topY = game.baseY + game.height;
  for (let y = game.baseY - 1; y <= topY + 3; y++) {
    for (let x = game.x0 - 2; x <= game.x0 + game.width + 1; x++) {
      for (let z = game.zWall; z <= game.zWall + 5; z++) {
        const b = getBlockSafe(x, y, z);
        if (!b) continue;
        const t = b.typeId;
        if (
          TOWER_TYPES.includes(t) ||
          t === BLOCKS.base ||
          t === BLOCKS.goal ||
          t === BLOCKS.bell
        ) {
          setBlockSafe(x, y, z, BLOCKS.air);
        }
      }
    }
  }
  game = null;
  pendingCracked.clear();
  fuses.clear();
  pendingHeavy.clear();
  hangs.clear();
  despawnBoss(false);
  saveState();
  if (!quiet) announce("§7The dream fades away... the tower is gone.");
}

function endGame(message) {
  if (!game) return;
  game.active = false;
  despawnBoss(false);
  saveState();
  if (message) announce(message);
}

// ---------- Cracked blocks ----------

// Start the crumble timer on a cracked block (stood on OR hung from).
function armCracked(x, y, z) {
  if (!inRegion(x, y, z)) return;
  const b = getBlockSafe(x, y, z);
  if (!b || b.typeId !== BLOCKS.cracked) return;
  const k = key(x, y, z);
  if (pendingCracked.has(k)) return;
  pendingCracked.set(k, tick + CRACKED_BREAK_DELAY);
  soundAll("note.snare", { pitch: 0.7, volume: 0.8 });
  particlesAt(x, y, z);
}

function resolveCracked() {
  for (const [k, at] of pendingCracked) {
    if (tick >= at) {
      pendingCracked.delete(k);
      const [x, y, z] = k.split(",").map(Number);
      const b = getBlockSafe(x, y, z);
      if (b && b.typeId === BLOCKS.cracked) {
        setBlockSafe(x, y, z, BLOCKS.air);
        particlesAt(x, y, z);
        soundAll("dig.gravel", { volume: 0.7 });
        markGravity();
      }
    }
  }
}

// ---------- Block gravity (the Edge principle) ----------
//
// Catherine's rule: a block stays up as long as one of its faces or
// edges touches another block. The tower's back wall (z == zWall)
// is the anchored core; everything else must trace a chain of
// face/edge contacts down to something solid, or it falls.

const LINK_OFFSETS = [];
for (const dx of [-1, 0, 1]) {
  for (const dy of [-1, 0, 1]) {
    for (const dz of [-1, 0, 1]) {
      const n = Math.abs(dx) + Math.abs(dy) + Math.abs(dz);
      if (n === 1 || n === 2) LINK_OFFSETS.push([dx, dy, dz]);
    }
  }
}

// One gravity settle step. Returns true if anything moved (so the
// caller keeps stepping until the build is stable).
function stepGravity() {
  if (!game) return false;
  const topY = game.baseY + game.height;

  // Snapshot every solid block in the region.
  const solids = new Map(); // key -> typeId
  const floating = new Map(); // key -> {x,y,z} gravity-affected blocks
  for (let y = game.baseY; y <= topY + 2; y++) {
    for (let x = game.x0 - 2; x <= game.x0 + game.width + 1; x++) {
      for (let z = game.zWall; z <= game.zWall + 5; z++) {
        const b = getBlockSafe(x, y, z);
        if (!b || b.typeId === BLOCKS.air) continue;
        const k = key(x, y, z);
        solids.set(k, b.typeId);
        if (
          GRAVITY_TYPES.includes(b.typeId) &&
          !(game.anchorWall && z === game.zWall)
        ) {
          floating.set(k, { x, y, z });
        }
      }
    }
  }
  if (floating.size === 0) return false;

  // A floating block is anchored if any face/edge neighbour is a
  // solid that is NOT itself a floating block (wall core, platform,
  // goal, terrain...). Below the region floor, ask the world.
  const supported = new Set();
  const queue = [];
  for (const [k, c] of floating) {
    let anchored = false;
    for (const [dx, dy, dz] of LINK_OFFSETS) {
      const nx = c.x + dx;
      const ny = c.y + dy;
      const nz = c.z + dz;
      const nk = key(nx, ny, nz);
      if (floating.has(nk)) continue;
      if (solids.has(nk)) {
        anchored = true;
        break;
      }
      if (ny === game.baseY - 1 && dy === -1) {
        const nb = getBlockSafe(nx, ny, nz);
        if (nb && nb.typeId !== BLOCKS.air) {
          anchored = true;
          break;
        }
      }
    }
    if (anchored) {
      supported.add(k);
      queue.push(c);
    }
  }
  // Spread support through face/edge contact between floating blocks.
  while (queue.length > 0) {
    const c = queue.pop();
    for (const [dx, dy, dz] of LINK_OFFSETS) {
      const nk = key(c.x + dx, c.y + dy, c.z + dz);
      if (floating.has(nk) && !supported.has(nk)) {
        supported.add(nk);
        queue.push(floating.get(nk));
      }
    }
  }

  // Everything unsupported drops one block (bottom blocks first).
  const falling = [];
  for (const [k, c] of floating) if (!supported.has(k)) falling.push(c);
  if (falling.length === 0) return false;
  falling.sort((a, b) => a.y - b.y);

  let moved = false;
  const vacated = new Set();
  for (const c of falling) {
    if (c.y - 1 < game.baseY) continue; // rests at region floor
    const dk = key(c.x, c.y - 1, c.z);
    const destSolid = solids.has(dk) && !vacated.has(dk);
    if (destSolid) continue; // landed on something (or a slower faller)
    let blockedByEntity = false;
    try {
      const ents = overworld().getEntitiesAtBlockLocation({
        x: c.x,
        y: c.y - 1,
        z: c.z,
      });
      for (const e of ents) {
        if (e.typeId === "minecraft:player") blockedByEntity = true;
      }
    } catch (e) {}
    if (blockedByEntity) continue; // never squash anyone - wait

    const sk = key(c.x, c.y, c.z);
    const t = solids.get(sk);
    setBlockSafe(c.x, c.y, c.z, BLOCKS.air);
    setBlockSafe(c.x, c.y - 1, c.z, t);
    solids.delete(sk);
    solids.set(dk, t);
    vacated.add(sk);
    moved = true;
  }
  if (moved) soundAll("dig.stone", { volume: 0.35, pitch: 0.8 });
  return moved;
}

system.runInterval(() => {
  if (!game || !gravityDirty) return;
  gravityDirty = false;
  try {
    if (stepGravity()) gravityDirty = true; // keep settling next cycle
  } catch (e) {}
}, 4);

// ---------- Push / pull mechanic ----------

function isSupportingAPlayer(x, y, z) {
  for (const p of world.getAllPlayers()) {
    const px = Math.floor(p.location.x);
    const py = Math.floor(p.location.y - 0.01);
    const pz = Math.floor(p.location.z);
    if (px === x && pz === z && (py === y + 1 || py === y)) return true;
  }
  return false;
}

function cellFree(x, y, z) {
  const b = getBlockSafe(x, y, z);
  if (!b || b.typeId !== BLOCKS.air) return false;
  try {
    const entities = overworld().getEntitiesAtBlockLocation({ x, y, z });
    if (entities.length > 0) return false;
  } catch (e) {}
  return true;
}

function moveDir(player, bx, by, bz, pull) {
  // Blocks still inside the wall plane move straight out toward
  // the player (pull) - pushing them deeper is not possible.
  if (game && game.anchorWall && bz === game.zWall) {
    return pull ? { x: 0, z: 1 } : { x: 0, z: -1 };
  }
  // Otherwise: dominant horizontal axis between player and block.
  const dx = bx + 0.5 - player.location.x;
  const dz = bz + 0.5 - player.location.z;
  let dir;
  if (Math.abs(dx) >= Math.abs(dz)) {
    dir = { x: dx >= 0 ? 1 : -1, z: 0 };
  } else {
    dir = { x: 0, z: dz >= 0 ? 1 : -1 };
  }
  if (pull) {
    dir.x = -dir.x;
    dir.z = -dir.z;
  }
  return dir;
}

function slideIce(x, y, z, dir, steps) {
  if (steps <= 0) return;
  const nx = x + dir.x;
  const nz = z + dir.z;
  if (!inRegion(nx, y, nz) || !cellFree(nx, y, nz)) {
    markGravity();
    return;
  }
  const b = getBlockSafe(x, y, z);
  if (!b || b.typeId !== BLOCKS.ice) return;
  setBlockSafe(x, y, z, BLOCKS.air);
  setBlockSafe(nx, y, nz, BLOCKS.ice);
  soundAll("dig.glass", { volume: 0.5, pitch: 1.4 });
  markGravity();
  system.runTimeout(() => slideIce(nx, y, nz, dir, steps - 1), 3);
}

function performMove(player, bx, by, bz, type, dir) {
  const nx = bx + dir.x;
  const nz = bz + dir.z;
  setBlockSafe(bx, by, bz, BLOCKS.air);
  setBlockSafe(nx, by, nz, type);
  particlesAt(nx, by, nz);
  game.moves = (game.moves || 0) + 1;
  markGravity();
  if (type === BLOCKS.ice) {
    system.runTimeout(() => slideIce(nx, by, nz, dir, ICE_SLIDE_MAX), 3);
  }
}

function tryMoveBlock(player, block, pull) {
  if (!game) {
    player.sendMessage(
      "§7There is no tower yet. Use the §dDream Compass§7 to build one!"
    );
    return;
  }
  const bx = block.location.x;
  const by = block.location.y;
  const bz = block.location.z;

  if (!inRegion(bx, by, bz)) return;

  const type = block.typeId;
  if (type === BLOCKS.immovable) {
    player.playSound("note.bass");
    player.sendMessage("§8That block is part of the tower's bones - it will never budge!");
    return;
  }
  if (type === BLOCKS.monster) {
    player.playSound("mob.endermen.portal", { pitch: 0.6, volume: 0.5 });
    player.sendMessage("§5It hissed at you! Maybe step on it to calm it down...");
    return;
  }
  if (!MOVABLE.includes(type) && type !== BLOCKS.heavy) return;

  if (isSupportingAPlayer(bx, by, bz)) {
    player.sendMessage("§eIt's right under your hooves! Step off first.");
    return;
  }

  const dir = moveDir(player, bx, by, bz, pull);
  const nx = bx + dir.x;
  const nz = bz + dir.z;

  if (!inRegion(nx, by, nz) || !cellFree(nx, by, nz)) {
    player.playSound("note.bass");
    return;
  }

  // Heavy blocks move... eventually. Hnnngh.
  if (type === BLOCKS.heavy) {
    const k = key(bx, by, bz);
    if (pendingHeavy.has(k)) return;
    pendingHeavy.add(k);
    player.playSound("dig.stone", { pitch: 0.5 });
    player.sendMessage("§7Hnnngh... it's so heavy...");
    system.runTimeout(() => {
      pendingHeavy.delete(k);
      const b = getBlockSafe(bx, by, bz);
      if (!b || b.typeId !== BLOCKS.heavy) return;
      if (!cellFree(nx, by, nz) || isSupportingAPlayer(bx, by, bz)) return;
      performMove(player, bx, by, bz, BLOCKS.heavy, dir);
      player.playSound(pull ? "tile.piston.in" : "tile.piston.out", {
        pitch: 0.7,
      });
    }, 30);
    return;
  }

  performMove(player, bx, by, bz, type, dir);
  player.playSound(pull ? "tile.piston.in" : "tile.piston.out");
}

// ---------- Ledge hang & shimmy ----------
//
// Catherine's other signature move: fall past the top edge of a
// block and you grab it automatically. While hanging:
//   - look left/right (+ push the stick) to shimmy along the face,
//     around convex corners and into concave corners,
//   - press JUMP to climb up onto the block,
//   - press SNEAK to let go.
//
// A hang is { bx,by,bz : the grabbed block, mx,mz : outward face
// normal (block -> player), t : sideways offset along the face }.

const HANG_SPEED = 0.13;
const hangs = new Map(); // player.id -> hang state
const regrabAt = new Map(); // player.id -> fine tick when regrab allowed
const springAt = new Map(); // player.id -> fine tick when spring works again
const trapAt = new Map(); // player.id -> fine tick when trap shoves again
let fineTick = 0;

function grabbableAt(x, y, z) {
  const b = getBlockSafe(x, y, z);
  return (
    b !== undefined && GRABBABLE.includes(b.typeId) && inRegion(x, y, z)
  );
}

function hangPos(h) {
  // tangent axis = (-mz, mx)
  return {
    x: h.bx + 0.5 + h.mx * 0.85 - h.mz * h.t,
    y: h.by - 0.5,
    z: h.bz + 0.5 + h.mz * 0.85 + h.mx * h.t,
  };
}

function releaseHang(player, cooldownTicks) {
  hangs.delete(player.id);
  regrabAt.set(player.id, fineTick + cooldownTicks);
}

function tryGrab(player) {
  if ((regrabAt.get(player.id) || 0) > fineTick) return;
  let vy;
  try {
    if (player.isOnGround || player.isFlying) return;
    vy = player.getVelocity().y;
  } catch (e) {
    return;
  }
  if (vy > -0.15) return; // only grab while clearly falling

  const loc = player.location;
  const hy = Math.floor(loc.y + 1.4); // hand height
  const pcx = Math.floor(loc.x);
  const pcz = Math.floor(loc.z);
  const dirs = [
    { x: 1, z: 0 },
    { x: -1, z: 0 },
    { x: 0, z: 1 },
    { x: 0, z: -1 },
  ];
  for (const d of dirs) {
    const bx = pcx + d.x;
    const bz = pcz + d.z;
    if (!grabbableAt(bx, hy, bz)) continue;
    if (!airAt(bx, hy + 1, bz)) continue; // top edge must be exposed

    // How close is the player to this face?
    const mx = -d.x;
    const mz = -d.z;
    const relx = loc.x - (bx + 0.5);
    const relz = loc.z - (bz + 0.5);
    const out = relx * mx + relz * mz; // distance out from the face
    const lat = -relx * mz + relz * mx; // sideways along the face
    if (out < 0.4 || out > 1.2 || Math.abs(lat) > 0.6) continue;

    const h = {
      bx,
      by: hy,
      bz,
      mx,
      mz,
      t: Math.max(-0.45, Math.min(0.45, lat)),
      ticks: 0,
    };
    hangs.set(player.id, h);
    try {
      player.teleport(hangPos(h));
      player.playSound("step.stone");
    } catch (e) {}
    armCracked(bx, hy, bz); // hanging on a cracked block starts its timer!
    return;
  }
}

// Move the hang to a (possibly new) block/face, keeping the player's
// current spot as the anchor so transitions feel continuous.
function switchHang(player, h, bx, by, bz, mx, mz) {
  const pos = hangPos(h);
  h.bx = bx;
  h.by = by;
  h.bz = bz;
  h.mx = mx;
  h.mz = mz;
  const relx = pos.x - (bx + 0.5);
  const relz = pos.z - (bz + 0.5);
  const lat = -relx * mz + relz * mx;
  h.t = Math.max(-0.45, Math.min(0.45, lat));
  try {
    player.playSound("step.stone", { volume: 0.4, pitch: 1.2 });
  } catch (e) {}
  armCracked(bx, by, bz);
}

function shimmy(player, h, sign) {
  const nt = h.t + HANG_SPEED * sign;
  if (Math.abs(nt) <= 0.45) {
    h.t = nt;
    return;
  }
  // We hit the edge of the face. e = direction of travel.
  const ex = -h.mz * sign;
  const ez = h.mx * sign;
  const cx = h.bx + h.mx + ex; // the cell beside the player
  const cz = h.bz + h.mz + ez;

  // 1. Concave corner: a block right beside the player - turn to it.
  if (grabbableAt(cx, h.by, cz) && airAt(cx, h.by + 1, cz)) {
    switchHang(player, h, cx, h.by, cz, -ex, -ez);
    return;
  }
  if (!airAt(cx, h.by, cz)) return; // odd blockage - stop at the edge

  // 2. Straight: slide onto the neighbouring block of the same face.
  const nx = h.bx + ex;
  const nz = h.bz + ez;
  if (grabbableAt(nx, h.by, nz) && airAt(nx, h.by + 1, nz)) {
    switchHang(player, h, nx, h.by, nz, h.mx, h.mz);
    return;
  }

  // 3. Convex corner: wrap around onto the side face of this block.
  if (airAt(nx, h.by, nz)) {
    switchHang(player, h, h.bx, h.by, h.bz, ex, ez);
  }
}

function updateHang(player, h) {
  h.ticks++;

  // Support crumbled away, or was pushed/pulled? Then we fall.
  if (!grabbableAt(h.bx, h.by, h.bz)) {
    releaseHang(player, 0);
    return;
  }

  // Sneak = let go.
  try {
    if (player.isSneaking) {
      releaseHang(player, 8);
      return;
    }
  } catch (e) {}

  // Read input: jump to climb, stick pushed = wants to shimmy.
  let jump = false;
  let wantsMove = true; // fallback: shimmy purely by look direction
  try {
    jump =
      player.inputInfo.getButtonState(InputButton.Jump) ===
      ButtonState.Pressed;
    const mv = player.inputInfo.getMovementVector();
    wantsMove = Math.abs(mv.x) + Math.abs(mv.y) > 0.25;
  } catch (e) {}

  // Climb up onto the block.
  if (jump && h.ticks > 4) {
    if (airAt(h.bx, h.by + 1, h.bz) && airAt(h.bx, h.by + 2, h.bz)) {
      const top = { x: h.bx + 0.5, y: h.by + 1, z: h.bz + 0.5 };
      releaseHang(player, 20);
      try {
        player.teleport(top);
        player.playSound("random.pop");
      } catch (e) {}
      return;
    }
  }

  // Shimmy toward where the player is looking.
  if (wantsMove && h.ticks > 2) {
    try {
      const v = player.getViewDirection();
      const s = -v.x * h.mz + v.z * h.mx; // look component along the face
      if (Math.abs(s) > 0.2) shimmy(player, h, Math.sign(s));
    } catch (e) {}
  }

  // Hold the player against the face (cancels gravity).
  try {
    player.teleport(hangPos(h));
  } catch (e) {}
}

// ---------- Springs & traps (fast checks) ----------

function checkSpring(player) {
  if ((springAt.get(player.id) || 0) > fineTick) return;
  const px = Math.floor(player.location.x);
  const py = Math.floor(player.location.y - 0.01);
  const pz = Math.floor(player.location.z);
  const below = getBlockSafe(px, py - 1, pz);
  if (!below || below.typeId !== BLOCKS.spring) return;
  if (!inRegion(px, py - 1, pz)) return;
  springAt.set(player.id, fineTick + 20);
  try {
    // Roughly a five-block launch, Catherine style. Wheee!
    player.applyKnockback(0, 0, 0, 0.9);
    player.playSound("mob.slime.big");
  } catch (e) {}
}

function checkTrap(player) {
  if ((trapAt.get(player.id) || 0) > fineTick) return;
  const px = Math.floor(player.location.x);
  const py = Math.floor(player.location.y - 0.01);
  const pz = Math.floor(player.location.z);
  const below = getBlockSafe(px, py - 1, pz);
  if (!below || below.typeId !== BLOCKS.trap) return;
  if (!inRegion(px, py - 1, pz)) return;
  try {
    if (player.isSneaking) return; // sneaking tip-toes over the spikes
  } catch (e) {}
  trapAt.set(player.id, fineTick + 20);
  try {
    const v = player.getViewDirection();
    player.applyKnockback(-v.x, -v.z, 0.6, 0.4); // shoved off backwards
    player.playSound("random.fizz");
    player.sendMessage("§cSpikes! §7(Sneak to tip-toe across trap blocks.)");
  } catch (e) {}
}

system.runInterval(() => {
  fineTick++;
  if (!game) {
    if (hangs.size > 0) hangs.clear();
    return;
  }
  for (const player of world.getAllPlayers()) {
    const h = hangs.get(player.id);
    if (h) {
      updateHang(player, h);
    } else {
      tryGrab(player);
      checkSpring(player);
      checkTrap(player);
    }
  }
}, 1);

// ---------- Bombs ----------

function explode(x, y, z) {
  setBlockSafe(x, y, z, BLOCKS.air);
  soundAll("random.explode");
  particlesAt(x, y, z);
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (dx === 0 && dy === 0 && dz === 0) continue;
        const nx = x + dx;
        const ny = y + dy;
        const nz = z + dz;
        if (!inRegion(nx, ny, nz)) continue;
        const b = getBlockSafe(nx, ny, nz);
        if (!b) continue;
        if (b.typeId === BLOCKS.cloud) {
          // The blast cracks nearby cloud blocks...
          setBlockSafe(nx, ny, nz, BLOCKS.cracked);
          particlesAt(nx, ny, nz);
        } else if (b.typeId === BLOCKS.cracked) {
          // ...and blows cracked blocks away completely.
          setBlockSafe(nx, ny, nz, BLOCKS.air);
          particlesAt(nx, ny, nz);
        } else if (b.typeId === BLOCKS.bomb) {
          const k = key(nx, ny, nz);
          if (!fuses.has(k)) fuses.set(k, { left: 20 }); // chain reaction!
        }
      }
    }
  }
  // A harmless little shove for anyone standing close.
  for (const p of world.getAllPlayers()) {
    const ddx = p.location.x - (x + 0.5);
    const ddz = p.location.z - (z + 0.5);
    const d2 = ddx * ddx + ddz * ddz + Math.pow(p.location.y - y, 2);
    if (d2 < 7) {
      try {
        const len = Math.max(0.3, Math.sqrt(ddx * ddx + ddz * ddz));
        p.applyKnockback(ddx / len, ddz / len, 0.7, 0.4);
      } catch (e) {}
    }
  }
  markGravity();
}

function tickFuses() {
  for (const [k, info] of fuses) {
    const [x, y, z] = k.split(",").map(Number);
    const b = getBlockSafe(x, y, z);
    if (!b || b.typeId !== BLOCKS.bomb) {
      fuses.delete(k); // the bomb was moved or destroyed - fizzle
      continue;
    }
    info.left -= 10;
    if (info.left <= 0) {
      fuses.delete(k);
      explode(x, y, z);
    } else {
      soundAll("note.hat", { pitch: 1 + (BOMB_FUSE - info.left) / BOMB_FUSE });
      particlesAt(x, y, z);
    }
  }
}

// ---------- Monster blocks ----------

function wanderMonsters() {
  if (!game) return;
  const topY = game.baseY + game.height;
  const monsters = [];
  for (let y = game.baseY; y <= topY + 2; y++) {
    for (let x = game.x0 - 2; x <= game.x0 + game.width + 1; x++) {
      for (let z = game.zWall; z <= game.zWall + 5; z++) {
        const b = getBlockSafe(x, y, z);
        if (b && b.typeId === BLOCKS.monster) monsters.push({ x, y, z });
      }
    }
  }
  for (const m of monsters) {
    if (Math.random() > 0.4) continue;
    if (isSupportingAPlayer(m.x, m.y, m.z)) continue;
    const dirs = [
      { x: 1, z: 0 },
      { x: -1, z: 0 },
      { x: 0, z: 1 },
      { x: 0, z: -1 },
    ].sort(() => Math.random() - 0.5);
    for (const d of dirs) {
      const nx = m.x + d.x;
      const nz = m.z + d.z;
      if (!inRegion(nx, m.y, nz) || !cellFree(nx, m.y, nz)) continue;
      setBlockSafe(m.x, m.y, m.z, BLOCKS.air);
      setBlockSafe(nx, m.y, nz, BLOCKS.monster);
      particlesAt(nx, m.y, nz);
      soundAll("mob.endermen.portal", { volume: 0.3, pitch: 0.7 });
      markGravity();
      break;
    }
  }
}

// ---------- Win / lose / crumble ----------

function win(player) {
  if (!game || !game.active) return;
  game.active = false;
  game.won = true;
  hangs.delete(player.id);
  saveState();
  if (game.boss) {
    despawnBoss(true);
    announce("§dThe nightmare flees! Baaa!");
  }

  if (game.kind === "tutorial") {
    const t = TUTORIALS[game.tut] || { name: "?" };
    bigTitle("§a☆ TECHNIQUE LEARNED! ☆", "§f" + t.name, "random.levelup");
    announce(
      "§d🐑 Baaa! §f" +
        player.name +
        "§d mastered §e" +
        t.name +
        "§d! Open the §dDream Compass §7→ Techniques School§d for the next lesson."
    );
    return;
  }

  const secs = Math.max(1, Math.floor((tick - (game.startTick || tick)) / 20));
  const mm = Math.floor(secs / 60);
  const ss = ("0" + (secs % 60)).slice(-2);
  bigTitle(
    "§d🐑 YOU ESCAPED THE NIGHTMARE!",
    "§f" + player.name + " reached the top!",
    "random.levelup"
  );
  soundAll("mob.sheep.say");
  announce(
    "§d🐑 §l" +
      player.name +
      "§r§d rang the bell in §f" +
      mm +
      ":" +
      ss +
      "§d with §f" +
      (game.moves || 0) +
      "§d block moves! Sweet dreams!"
  );

  // Fireworks! (capture coordinates now - the tower may be
  // removed before the delayed rockets fire)
  const gx = game.x0;
  const gw = game.width;
  const gz = game.zWall;
  const topY = game.baseY + game.height;
  for (let i = 0; i < 5; i++) {
    system.runTimeout(() => {
      try {
        overworld().spawnEntity("minecraft:fireworks_rocket", {
          x: gx + 1 + randInt(gw - 1) + 0.5,
          y: topY + 1,
          z: gz + 1.5,
        });
      } catch (e) {}
    }, i * 12);
  }
}

function caught(player, byName) {
  if (!game || !game.active) return;
  game.active = false;
  saveState();
  bigTitle(
    byName ? "§4" + byName + " caught you!" : "§4The Nightmare caught you...",
    "§7Baa... try again!",
    "mob.enderdragon.growl"
  );
  despawnBoss(false);
  hangs.delete(player.id);

  // Return to the highest landing checkpoint that still exists.
  let dest = {
    x: game.x0 + Math.floor(game.width / 2) + 0.5,
    y: game.baseY,
    z: game.zWall + 3.5,
  };
  const cp = game.checkpoints && game.checkpoints[player.name];
  if (cp) {
    const under = getBlockSafe(Math.floor(cp.x), cp.y - 1, Math.floor(cp.z));
    if (under && under.typeId === BLOCKS.landing && cp.y - 1 > game.crumbleY) {
      dest = cp;
      announce("§bThe sheep dragged you back up to your landing!");
    }
  }
  try {
    player.teleport(dest);
    player.addEffect("slow_falling", 60, { showParticles: false });
  } catch (e) {}
  announce("§7Use the §dDream Compass§7 to climb again. You can do it!");
}

function crumbleLayer() {
  if (!game) return;
  const y = game.crumbleY;
  const topY = game.baseY + game.height;
  if (y >= topY) {
    endGame("§7The whole tower crumbled into dreams...");
    return;
  }
  let removed = false;
  for (let x = game.x0 - 2; x <= game.x0 + game.width + 1; x++) {
    for (let z = game.zWall; z <= game.zWall + 5; z++) {
      const b = getBlockSafe(x, y, z);
      if (b && TOWER_TYPES.includes(b.typeId)) {
        setBlockSafe(x, y, z, BLOCKS.air);
        particlesAt(x, y, z);
        removed = true;
      }
    }
  }
  if (removed) {
    soundAll("dig.stone", { volume: 0.8, pitch: 0.7 });
    markGravity();
  }
  game.crumbleY = y + 1;
  saveState();
}

// ---------- Main loop (every 10 ticks) ----------

system.runInterval(() => {
  tick += 10;
  resolveCracked();
  if (!game) {
    if (fuses.size > 0) fuses.clear();
    return;
  }
  tickFuses();
  if (tick % 80 === 0) wanderMonsters();

  const diff = DIFFICULTY[game.diff] || DIFFICULTY.easy;
  const active = game.active;

  // Crumbling (towers only).
  if (active && game.kind === "tower" && diff.crumbleTicks > 0 && tick >= nextCrumbleTick) {
    if (game.crumbleY === game.baseY) {
      bigTitle("§4The tower is crumbling!", "§7Climb! Climb!", "random.explode");
    }
    crumbleLayer();
    nextCrumbleTick = tick + diff.crumbleTicks;
  }

  // Occasional nightmare growl.
  if (active && diff.growl && tick % 300 === 0) {
    soundAll("mob.enderdragon.growl", { volume: 0.4, pitch: 0.8 });
  }

  // The boss climbs, roars, attacks and maybe catches someone.
  if (active && game.kind === "tower" && game.boss) updateBoss();

  for (const player of world.getAllPlayers()) {
    const loc = player.location;
    const px = Math.floor(loc.x);
    const py = Math.floor(loc.y - 0.01);
    const pz = Math.floor(loc.z);
    const below = getBlockSafe(px, py - 1, pz);
    const belowIn = inRegion(px, py - 1, pz);

    // Win: standing on any golden goal block.
    if (active && belowIn && below && below.typeId === BLOCKS.goal) {
      win(player);
      return;
    }

    // Soft-landing safety net for falling kids.
    try {
      if (
        player.getVelocity().y < -0.7 &&
        inRegion(px, Math.max(py, game.baseY), pz)
      ) {
        player.addEffect("slow_falling", 40, { showParticles: false });
      }
    } catch (e) {}

    // Caught: fell below the crumble line at the tower face.
    if (
      active &&
      game.kind === "tower" &&
      diff.crumbleTicks > 0 &&
      game.crumbleY > game.baseY + 1 &&
      loc.y < game.crumbleY - 1 &&
      px >= game.x0 - 1 &&
      px <= game.x0 + game.width &&
      pz >= game.zWall &&
      pz <= game.zWall + 2
    ) {
      caught(player);
      return;
    }

    if (!below || !belowIn) continue;

    // Cracked blocks crumble after being stood on.
    if (below.typeId === BLOCKS.cracked) armCracked(px, py - 1, pz);

    // Bombs: standing on one lights the fuse. RUN!
    if (below.typeId === BLOCKS.bomb) {
      const k = key(px, py - 1, pz);
      if (!fuses.has(k)) {
        fuses.set(k, { left: BOMB_FUSE });
        soundAll("random.fuse");
        player.sendMessage("§cYou lit the fuse! RUN!");
      }
    }

    // Mystery blocks reveal their true selves.
    if (below.typeId === BLOCKS.mystery) {
      const t = pickWeighted(MYSTERY_POOL);
      setBlockSafe(px, py - 1, pz, t);
      particlesAt(px, py - 1, pz);
      player.playSound("random.orb");
      player.sendMessage(
        "§dThe mystery block was... §f" + (NICE_NAMES[t] || t) + "§d!"
      );
      if (t === BLOCKS.cracked) armCracked(px, py - 1, pz);
      markGravity();
    }

    // Monster blocks are tamed by standing on them.
    if (below.typeId === BLOCKS.monster) {
      setBlockSafe(px, py - 1, pz, BLOCKS.cloud);
      particlesAt(px, py - 1, pz);
      player.playSound("random.orb");
      player.sendMessage("§dYou tamed the monster block! It turned into a cloud.");
    }

    // Landings are checkpoints.
    if (below.typeId === BLOCKS.landing && game.kind === "tower") {
      if (!game.checkpoints) game.checkpoints = {};
      const cur = game.checkpoints[player.name];
      if (!cur || py > cur.y) {
        game.checkpoints[player.name] = { x: px + 0.5, y: py, z: pz + 0.5 };
        player.playSound("random.orb");
        player.sendMessage("§b✔ Checkpoint! The sheep will bring you back here.");
        saveState();
      }
    }
  }
}, 10);

// ---------- Techniques School ----------
//
// Little practice dreams, like the tutorials at Catherine's landings.
// Coordinates are relative: x from the centre, y above the ground,
// z: 0 = nearest the player, 4 = deepest. Each entry is a filled box
// [x1,y1,z1, x2,y2,z2, blockKey]; the goal is a gold block to stand on.

const TUTORIALS = [
  {
    name: "Step Up",
    tag: "Push a block to make a step",
    tips: [
      "Tap the loose cloud block with your Sheep's Crook to PUSH it next to the dark pillar.",
      "Hop onto the block, then onto the gold. Baaa!",
    ],
    blocks: [
      [2, 0, 2, 2, 0, 2, "immovable"],
      [-1, 0, 1, -1, 0, 1, "cloud"],
    ],
    goal: [2, 1, 2],
  },
  {
    name: "Pyramid",
    tag: "Pull steps out of a wall",
    tips: [
      "Sneak + tap a wall block to PULL it toward you - it becomes a step!",
      "Pull a low block first, climb on, then pull a higher one. Stairs!",
    ],
    blocks: [[-1, 0, 3, 1, 2, 3, "cloud"]],
    goal: [0, 3, 3],
  },
  {
    name: "Flying Bridge",
    tag: "Blocks float while they touch a neighbour",
    tips: [
      "Push the cloud blocks off the ledge, one after another, to build a bridge.",
      "A block stays up while it touches another block - even just by its edge!",
      "A block with no neighbour at all falls down. Try it and see!",
    ],
    blocks: [
      [-1, 0, 0, 1, 0, 0, "immovable"],
      [-1, 1, 0, 1, 1, 0, "cloud"],
      [0, 0, 4, 0, 1, 4, "immovable"],
    ],
    goal: [0, 2, 4],
  },
  {
    name: "Spider",
    tag: "Hang and shimmy along edges",
    tips: [
      "Climb the steps and jump toward the floating beam - you grab its edge automatically!",
      "Look the way you want to slide. At the end, press JUMP to climb onto the gold.",
      "Press SNEAK if you ever want to let go.",
    ],
    blocks: [
      [-4, 0, 0, -4, 0, 0, "immovable"],
      [-3, 0, 0, -3, 1, 0, "immovable"],
      [-3, 0, 2, -3, 1, 2, "immovable"],
      [3, 0, 2, 3, 1, 2, "immovable"],
      [-3, 2, 2, 2, 2, 2, "immovable"],
    ],
    goal: [3, 2, 2],
  },
  {
    name: "Corner Spider",
    tag: "Shimmy around corners",
    tips: [
      "Grab the beam and slide all the way around the corner to the gold!",
      "Corners are no problem for a sheep. Look where you want to go.",
    ],
    blocks: [
      [-4, 0, 0, -4, 0, 0, "immovable"],
      [-3, 0, 0, -3, 1, 0, "immovable"],
      [-3, 0, 2, -3, 1, 2, "immovable"],
      [-3, 2, 2, 2, 2, 2, "immovable"],
      [2, 2, 3, 2, 2, 3, "immovable"],
      [2, 0, 4, 2, 1, 4, "immovable"],
    ],
    goal: [2, 2, 4],
  },
  {
    name: "Ice Evasion",
    tag: "Too slippery? Hang from it!",
    tips: [
      "Walking on ice is slippery... you might slide right off!",
      "The sheep way: hang from the ice edge, shimmy across, and climb up at the end.",
    ],
    blocks: [
      [-1, 0, 0, 1, 0, 0, "immovable"],
      [0, 1, 1, 0, 1, 3, "ice"],
      [0, 0, 4, 0, 0, 4, "immovable"],
    ],
    goal: [0, 1, 4],
  },
  {
    name: "Sproing",
    tag: "Spring blocks launch you skyward",
    tips: [
      "Step on the bouncy green spring and hold toward the pillar - wheee!",
      "You can push and pull spring blocks to wherever you need a boost.",
    ],
    blocks: [
      [2, 0, 2, 2, 0, 2, "spring"],
      [2, 0, 3, 2, 3, 3, "immovable"],
    ],
    goal: [2, 4, 3],
  },
  {
    name: "Controlled Explosion",
    tag: "Bombs turn blocks to crumbs",
    tips: [
      "Push a bomb against the wall, step on it to light the fuse, then RUN!",
      "The blast cracks nearby cloud blocks. A second bomb blows cracked blocks away!",
      "Blast a hole through the wall and walk to the gold.",
    ],
    blocks: [
      [-2, 0, 3, 2, 1, 3, "cloud"],
      [-1, 0, 1, -1, 0, 1, "bomb"],
      [1, 0, 1, 1, 0, 1, "bomb"],
    ],
    goal: [0, 0, 4],
  },
  {
    name: "Toppler",
    tag: "Knock out the support - timber!",
    tips: [
      "That floating slab is held up by one little block underneath.",
      "Push the support block out and the whole slab crashes down!",
      "Climb the fallen slab to the gold. (Pull a block out if you need a step.)",
    ],
    blocks: [
      [-2, 1, 3, 0, 2, 3, "cloud"],
      [-1, 0, 3, -1, 0, 3, "cloud"],
      [2, 0, 3, 2, 1, 3, "immovable"],
    ],
    goal: [2, 2, 3],
  },
];

function buildTutorial(player, index) {
  const spec = TUTORIALS[index];
  if (!spec) return;
  const loc = player.location;
  const width = 9;
  const x0 = Math.floor(loc.x) - 4;
  const baseY = Math.floor(loc.y);
  const zWall = Math.floor(loc.z) - 6;
  const cx = x0 + 4;

  game = {
    kind: "tutorial",
    anchorWall: false,
    active: true,
    diff: "easy",
    tut: index,
    x0,
    baseY,
    zWall,
    width,
    height: 8,
    crumbleY: baseY,
    won: false,
    startTick: tick,
    moves: 0,
    checkpoints: {},
  };
  pendingCracked.clear();
  fuses.clear();
  pendingHeavy.clear();
  hangs.clear();

  // Practice platform + cleared air box.
  for (let x = x0 - 1; x <= x0 + width; x++) {
    for (let z = zWall; z <= zWall + 5; z++) {
      setBlockSafe(x, baseY - 1, z, BLOCKS.base);
      for (let y = baseY; y <= baseY + 9; y++) setBlockSafe(x, y, z, BLOCKS.air);
    }
  }

  // Place the lesson. dz 0 (front, near player) -> z = zWall+4.
  const Z = (dz) => zWall + 4 - dz;
  for (const [x1, y1, z1, x2, y2, z2, t] of spec.blocks) {
    for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) {
      for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) {
        for (let dz = Math.min(z1, z2); dz <= Math.max(z1, z2); dz++) {
          setBlockSafe(cx + x, baseY + y, Z(dz), BLOCKS[t]);
        }
      }
    }
  }
  setBlockSafe(cx + spec.goal[0], baseY + spec.goal[1], Z(spec.goal[2]), BLOCKS.goal);

  try {
    player.teleport({ x: cx + 0.5, y: baseY, z: zWall + 5.5 });
  } catch (e) {}
  saveState();

  bigTitle("§e☆ " + spec.name, "§f" + spec.tag, "note.pling");
  announce("§e☆ Technique School: §l" + spec.name + "§r §7- stand on the gold to finish!");
  spec.tips.forEach((tip, i) => {
    system.runTimeout(() => announce("§7  " + (i + 1) + ". " + tip), 30 + i * 50);
  });
}

// ---------- Bosses ----------
//
// Each Catherine stage ends with a nightmare chasing you up the
// tower. Ours are optional (Dream Compass -> Boss Settings, off by
// default) and built from peaceful-safe mobs. A boss clings to the
// tower face, rises after you, telegraphs an attack on the blocks
// around you, and if it reaches you the climb is over.

function shuffleBlockAway(x, y, z) {
  const b = getBlockSafe(x, y, z);
  if (!b) return;
  const t = b.typeId;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ].sort(() => Math.random() - 0.5);
  for (const [dx, dz] of dirs) {
    if (inRegion(x + dx, y, z + dz) && cellFree(x + dx, y, z + dz)) {
      setBlockSafe(x, y, z, BLOCKS.air);
      setBlockSafe(x + dx, y, z + dz, t);
      return;
    }
  }
}

const BOSSES = [
  {
    name: "The Grumpy Fist",
    desc: "SMASHES blocks into cracked crumbs",
    entity: "minecraft:iron_golem",
    attackPeriod: 240,
    targets: [BLOCKS.cloud, BLOCKS.mystery],
    count: 2,
    sound: "random.anvil_land",
    apply: (x, y, z) => setBlockSafe(x, y, z, BLOCKS.cracked),
  },
  {
    name: "The Hungry Beast",
    desc: "EATS blocks whole. Burp!",
    entity: "minecraft:goat",
    attackPeriod: 260,
    targets: [BLOCKS.cloud, BLOCKS.cracked, BLOCKS.ice, BLOCKS.spring],
    count: 1,
    sound: "random.burp",
    apply: (x, y, z) => setBlockSafe(x, y, z, BLOCKS.air),
  },
  {
    name: "The Frost Bride",
    desc: "FREEZES blocks into slippery ice",
    entity: "minecraft:snow_golem",
    attackPeriod: 240,
    targets: [BLOCKS.cloud, BLOCKS.cracked, BLOCKS.mystery],
    count: 2,
    sound: "random.glass",
    apply: (x, y, z) => setBlockSafe(x, y, z, BLOCKS.ice),
  },
  {
    name: "Your Shadow",
    desc: "SHUFFLES blocks out of place",
    entity: "minecraft:sheep",
    attackPeriod: 220,
    targets: MOVABLE,
    count: 1,
    sound: "tile.piston.out",
    apply: shuffleBlockAway,
  },
];

const BOSS_RISE_PERIOD = { easy: 220, normal: 170, nightmare: 130 };
const BOSS_PROP = "catherine:bossMode";

let bossId = null;
let bossNextAttack = 0;
let bossNextRise = 0;
let bossNextRoar = 0;

function getBossMode() {
  try {
    const v = world.getDynamicProperty(BOSS_PROP);
    if (typeof v === "string" && v.length > 0) return v;
  } catch (e) {}
  return "off";
}

function setBossMode(mode) {
  try {
    world.setDynamicProperty(BOSS_PROP, mode);
  } catch (e) {}
}

function bossModeLabel(mode) {
  if (mode === "off") return "No boss (calm dreams)";
  if (mode === "random") return "Surprise me!";
  const def = BOSSES[parseInt(mode)];
  return def ? def.name : "No boss";
}

function bossDef() {
  return game && game.boss ? BOSSES[game.boss.idx] : null;
}

// The closest player who is actually climbing (inside the region).
function nearestClimber() {
  if (!game) return null;
  let best = null;
  let bestD = Infinity;
  for (const p of world.getAllPlayers()) {
    const px = Math.floor(p.location.x);
    const pz = Math.floor(p.location.z);
    if (!inRegion(px, Math.max(Math.floor(p.location.y), game.baseY), pz)) continue;
    const d = Math.abs(p.location.y - (game.boss ? game.boss.y : game.baseY));
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function bossAnchor(target) {
  let cx = game.x0 + game.width / 2;
  if (target) cx = target.location.x;
  cx = Math.min(Math.max(cx, game.x0 + 0.5), game.x0 + game.width - 0.5);
  return { x: cx, y: game.boss.y, z: game.zWall + 1.5 };
}

function spawnBossEntity() {
  const def = bossDef();
  if (!def || !game) return;
  despawnBoss(false);
  try {
    const e = overworld().spawnEntity(def.entity, bossAnchor(null));
    e.nameTag = "§4" + def.name;
    e.addTag("catherine_boss");
    if (def.entity === "minecraft:sheep") {
      try {
        e.getComponent("minecraft:color").value = 15; // a black sheep
      } catch (err) {}
    }
    bossId = e.id;
  } catch (e) {}
}

function despawnBoss(poof) {
  try {
    for (const e of overworld().getEntities({ tags: ["catherine_boss"] })) {
      if (poof) {
        particlesAt(
          Math.floor(e.location.x),
          Math.floor(e.location.y),
          Math.floor(e.location.z)
        );
      }
      e.remove();
    }
  } catch (e) {}
  bossId = null;
}

function bossAttack(def, target) {
  const px = Math.floor(target.location.x);
  const py = Math.floor(target.location.y - 0.01);
  const pz = Math.floor(target.location.z);
  const candidates = [];
  for (let dx = -2; dx <= 2; dx++) {
    for (let dy = -1; dy <= 2; dy++) {
      for (let dz = -2; dz <= 2; dz++) {
        const x = px + dx;
        const y = py + dy;
        const z = pz + dz;
        if (!inRegion(x, y, z)) continue;
        if (dx === 0 && dz === 0 && dy === -1) continue; // never right under the hooves
        const b = getBlockSafe(x, y, z);
        if (!b || !def.targets.includes(b.typeId)) continue;
        if (isSupportingAPlayer(x, y, z)) continue;
        candidates.push({ x, y, z, t: b.typeId });
      }
    }
  }
  if (candidates.length === 0) return;
  candidates.sort(() => Math.random() - 0.5);
  const picks = candidates.slice(0, def.count);

  // Telegraph, then strike.
  for (const c of picks) particlesAt(c.x, c.y, c.z);
  soundAll("note.pling", { pitch: 0.5 });
  for (const p of world.getAllPlayers()) {
    try {
      p.onScreenDisplay.setActionBar("§c" + def.name + " winds up an attack!");
    } catch (e) {}
  }
  system.runTimeout(() => {
    if (!game || !game.active || !game.boss) return;
    let hit = false;
    for (const c of picks) {
      const b = getBlockSafe(c.x, c.y, c.z);
      if (!b || b.typeId !== c.t) continue;
      if (isSupportingAPlayer(c.x, c.y, c.z)) continue;
      def.apply(c.x, c.y, c.z);
      particlesAt(c.x, c.y, c.z);
      hit = true;
    }
    if (hit) {
      soundAll(def.sound);
      markGravity();
    }
  }, 30);
}

function updateBoss() {
  const def = bossDef();
  if (!def) return;
  const diffName = game.diff;

  // Rise, and ride the crumble line upward.
  if (tick >= bossNextRise) {
    bossNextRise = tick + (BOSS_RISE_PERIOD[diffName] || 170);
    game.boss.y = Math.min(game.boss.y + 1, game.baseY + game.height - 3);
    saveState();
  }
  if (game.boss.y < game.crumbleY) game.boss.y = game.crumbleY;

  // Keep the entity alive and clinging to the tower face.
  let boss;
  try {
    boss = bossId ? world.getEntity(bossId) : undefined;
  } catch (e) {}
  if (!boss) {
    try {
      const found = overworld().getEntities({ tags: ["catherine_boss"] });
      boss = found[0];
      if (boss) bossId = boss.id;
    } catch (e) {}
    if (!boss) {
      spawnBossEntity();
      try {
        boss = bossId ? world.getEntity(bossId) : undefined;
      } catch (e) {}
      if (!boss) return;
    }
  }
  const target = nearestClimber();
  const anchor = bossAnchor(target);
  try {
    if (target) boss.teleport(anchor, { facingLocation: target.location });
    else boss.teleport(anchor);
    boss.addEffect("regeneration", 100, { amplifier: 3, showParticles: false });
  } catch (e) {}

  if (tick >= bossNextRoar) {
    bossNextRoar = tick + 300;
    soundAll("mob.enderdragon.growl", { volume: 0.45, pitch: 0.7 });
  }

  // Caught by the boss? Only once both of you are properly climbing.
  if (
    target &&
    game.boss.y > game.baseY + 2 &&
    target.location.y > game.baseY + 1
  ) {
    const ddx = target.location.x - anchor.x;
    const ddy = target.location.y - anchor.y;
    const ddz = target.location.z - anchor.z;
    if (Math.abs(ddx) < 1.4 && Math.abs(ddz) < 1.6 && ddy > -1 && ddy < 2.2) {
      caught(target, def.name);
      return;
    }
  }

  if (target && tick >= bossNextAttack) {
    bossNextAttack = tick + def.attackPeriod;
    bossAttack(def, target);
  }
}

function showBossSettings(player) {
  const mode = getBossMode();
  const form = new ActionFormData()
    .title("🐑 Boss Settings")
    .body(
      "Should a nightmare chase you up the tower?\n" +
        "§7Current: §f" +
        bossModeLabel(mode) +
        "§7\n\nBosses climb after you and attack the blocks around you. If one reaches you... baa-d news! Takes effect on your next climb."
    )
    .button("No Boss\n§7Calm dreams");
  for (const b of BOSSES) form.button(b.name + "\n§7" + b.desc);
  form.button("Surprise Me!\n§7A random boss every climb");
  form
    .show(player)
    .then((res) => {
      if (res.canceled) return;
      let newMode;
      if (res.selection === 0) newMode = "off";
      else if (res.selection === BOSSES.length + 1) newMode = "random";
      else newMode = String(res.selection - 1);
      setBossMode(newMode);
      player.playSound("random.orb");
      player.sendMessage(
        "§dBoss setting saved: §f" +
          bossModeLabel(newMode) +
          " §7(next climb)"
      );
    })
    .catch(() => {});
}

// ---------- Menus ----------

function showHelp(player) {
  const form = new MessageFormData()
    .title("🐑 How to Play")
    .body(
      "Climb the Nightmare Tower and ring the bell at the top!\n\n" +
        "§b1.§r Jump up the ledges on the tower face.\n\n" +
        "§b2.§r Missing a step? Hold the Sheep's Crook:\n" +
        "   §7- Tap a block: PUSH it away.\n" +
        "   §7- Sneak + tap: PULL it toward you.\n" +
        "   Pull a block out of the wall to make a new step!\n\n" +
        "§b3.§r Fall off? §dGrab the edge!§r You catch block edges automatically while falling. While hanging:\n" +
        "   §7- Look left or right (and push the stick) to slide along the edge, even around corners!\n" +
        "   §7- Press JUMP to climb up. Press SNEAK to let go.\n\n" +
        "§b4.§r §lBlocks stay up while they touch a neighbour§r - even just edge to edge. A block with no neighbour falls! Use that: build bridges, or knock supports out to topple whole walls.\n\n" +
        "§b5.§r Special blocks:\n" +
        "   §bIce§r slides until it hits something. Slippery - hang from it instead!\n" +
        "   §6Mud bricks§r crumble after you stand (or hang!) on them.\n" +
        "   §8Iron§r is heavy - it moves, but slooowly.\n" +
        "   §0Obsidian§r never moves. Go around!\n" +
        "   §aSlime§r is a spring - step on it to launch upward!\n" +
        "   §cTNT§r is a bomb - stepping on it lights the fuse. RUN! The blast cracks blocks.\n" +
        "   §5Sculk§r is a monster block - it wanders around. Step on it to tame it.\n" +
        "   §dPurpur§r is a mystery - step on it to reveal what it really is.\n" +
        "   §6Magma§r has spikes - sneak to tip-toe across.\n\n" +
        "§b6.§r §bGlowing landings§r are checkpoints. On Deep Sleep and NIGHTMARE the tower crumbles from below - climb faster than it falls!\n\n" +
        "§b7.§r Feeling brave? Turn on a §4Boss§r in Boss Settings - it climbs after you and attacks the blocks around you. Reach the bell and the nightmare flees!\n\n" +
        "New to all this? Try the §eTechniques School§r in the Dream Compass menu. Good luck, little sheep. Baaa!"
    )
    .button1("Baaa! (Got it)")
    .button2("Close");
  form.show(player).catch(() => {});
}

function showSchool(player) {
  const form = new ActionFormData()
    .title("🐑 Techniques School")
    .body(
      "Pick a technique and I'll build a little practice dream for you.\nStand on the gold block to finish a lesson!"
    );
  for (const t of TUTORIALS) form.button(t.name + "\n§7" + t.tag);
  form
    .show(player)
    .then((res) => {
      if (res.canceled) return;
      if (game) removeBuild(true);
      buildTutorial(player, res.selection);
    })
    .catch(() => {});
}

function showMenu(player) {
  const form = new ActionFormData()
    .title("🐑 Nightmare Tower")
    .body("Choose your dream, little sheep...")
    .button("Easy Dream\n§7Short tower, no crumbling")
    .button("Deep Sleep\n§7Gaps, special blocks, slow crumble")
    .button("NIGHTMARE\n§4Tall, tricky, fast crumble!")
    .button("Techniques School\n§7Learn the moves, one by one")
    .button("Boss Settings\n§7Pick your nightmare (or none)")
    .button("How to Play")
    .button("Remove Tower");

  form
    .show(player)
    .then((res) => {
      if (res.canceled) return;
      switch (res.selection) {
        case 0:
        case 1:
        case 2: {
          const names = ["easy", "normal", "nightmare"];
          if (game) removeBuild(true);
          buildTower(player, names[res.selection]);
          break;
        }
        case 3:
          showSchool(player);
          break;
        case 4:
          showBossSettings(player);
          break;
        case 5:
          showHelp(player);
          break;
        case 6:
          removeBuild(false);
          break;
      }
    })
    .catch(() => {});
}

// ---------- Events ----------

world.afterEvents.itemUse.subscribe((ev) => {
  const item = ev.itemStack;
  if (!item) return;
  if (item.typeId === "minecraft:compass" && item.nameTag === COMPASS_NAME) {
    showMenu(ev.source);
  }
});

world.afterEvents.itemUseOn.subscribe((ev) => {
  const item = ev.itemStack;
  if (!item) return;
  if (item.typeId === "minecraft:compass" && item.nameTag === COMPASS_NAME) {
    showMenu(ev.source);
    return;
  }
  if (item.typeId === "minecraft:stick" && item.nameTag === CROOK_NAME) {
    tryMoveBlock(ev.source, ev.block, ev.source.isSneaking);
  }
});

world.afterEvents.playerSpawn.subscribe((ev) => {
  if (!ev.initialSpawn) return;
  const player = ev.player;
  system.runTimeout(() => {
    try {
      if (!player.getDynamicProperty("catherine:kit")) {
        player.setDynamicProperty("catherine:kit", true);
        giveKit(player);
      }
      player.sendMessage(
        "§d🐑 Catherine's Nightmare Tower §r§7is loaded! " +
          "Use the §dDream Compass§7 to start climbing. " +
          "Lost your items? Type §f!kit"
      );
    } catch (e) {}
  }, 40);
});

world.beforeEvents.chatSend.subscribe((ev) => {
  const msg = ev.message.trim().toLowerCase();
  if (!msg.startsWith("!")) return;
  ev.cancel = true;
  const player = ev.sender;

  system.run(() => {
    if (msg === "!kit") {
      giveKit(player);
    } else if (msg === "!climb" || msg === "!climb normal") {
      if (game) removeBuild(true);
      buildTower(player, "normal");
    } else if (msg === "!climb easy") {
      if (game) removeBuild(true);
      buildTower(player, "easy");
    } else if (msg === "!climb nightmare") {
      if (game) removeBuild(true);
      buildTower(player, "nightmare");
    } else if (msg === "!school") {
      showSchool(player);
    } else if (msg === "!boss") {
      showBossSettings(player);
    } else if (msg === "!stop") {
      endGame("§7The nightmare pauses... for now.");
    } else if (msg === "!clean") {
      removeBuild(false);
    } else if (msg === "!help") {
      player.sendMessage(
        "§d🐑 Commands: §f!climb easy§7, §f!climb§7, " +
          "§f!climb nightmare§7, §f!school§7, §f!boss§7, §f!stop§7, §f!clean§7, §f!kit§7. " +
          "Or just use the Dream Compass!"
      );
    } else {
      player.sendMessage("§7Unknown command. Try §f!help");
    }
  });
});

// Resume a saved game after the world reloads.
loadState();
