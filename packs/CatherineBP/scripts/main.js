// ============================================================
//  Catherine's Nightmare Tower
//  A kid-friendly Minecraft Bedrock add-on inspired by the
//  block-climbing puzzles of Catherine (PS3).
//
//  How it works:
//   - Use the Dream Compass to open the menu and build a tower.
//   - Climb the ledges. Where a ledge is missing, use the
//     Sheep's Crook on a wall block: tap = PUSH, sneak+tap = PULL.
//   - Pulling a block out of the tower face creates a new step.
//   - On Normal/Nightmare the tower crumbles from the bottom!
//   - Ring the top: reach the golden platform to win.
// ============================================================

import { world, system, ItemStack } from "@minecraft/server";
import { ActionFormData, MessageFormData } from "@minecraft/server-ui";

// ---------- Tunables ----------

const BLOCKS = {
  cloud: "minecraft:quartz_block", // normal dream block
  ice: "minecraft:packed_ice", // slides when pushed or pulled
  cracked: "minecraft:mud_bricks", // crumbles shortly after you stand on it
  heavy: "minecraft:iron_block", // cannot be moved
  base: "minecraft:smooth_stone",
  goal: "minecraft:gold_block",
  bell: "minecraft:bell",
  air: "minecraft:air",
};

const MOVABLE = [BLOCKS.cloud, BLOCKS.ice, BLOCKS.cracked];
const TOWER_TYPES = [BLOCKS.cloud, BLOCKS.ice, BLOCKS.cracked, BLOCKS.heavy];

const DIFFICULTY = {
  easy: {
    label: "Easy Dream",
    height: 10,
    gapChance: 0.0,
    crumbleTicks: 0, // 0 = the tower never crumbles
    graceTicks: 0,
    iceChance: 0.0,
    crackedChance: 0.0,
    heavyChance: 0.0,
    growl: false,
  },
  normal: {
    label: "Deep Sleep",
    height: 18,
    gapChance: 0.22,
    crumbleTicks: 240, // one layer every 12 seconds
    graceTicks: 600, // 30 seconds before crumbling starts
    iceChance: 0.08,
    crackedChance: 0.08,
    heavyChance: 0.05,
    growl: false,
  },
  nightmare: {
    label: "NIGHTMARE",
    height: 26,
    gapChance: 0.35,
    crumbleTicks: 140, // one layer every 7 seconds
    graceTicks: 400, // 20 seconds of grace
    iceChance: 0.12,
    crackedChance: 0.12,
    heavyChance: 0.08,
    growl: true,
  },
};

const WALL_WIDTH = 7;
const CRACKED_BREAK_DELAY = 35; // ticks after standing on a cracked block
const ICE_SLIDE_MAX = 4;
const SHEEP_NAMES = ["Vincent", "Orlando", "Johnny", "Toby"];

const COMPASS_NAME = "§dDream Compass";
const CROOK_NAME = "§bSheep's Crook";

const STATE_PROP = "catherine:game";

// ---------- Game state ----------

// game = { active, diff, x0, baseY, zWall, width, height, crumbleY, won }
let game = null;
let nextCrumbleTick = 0;
let tick = 0;
const pendingCracked = new Map(); // "x,y,z" -> tick to break at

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
        const diff = DIFFICULTY[game.diff];
        nextCrumbleTick = tick + (diff.crumbleTicks > 0 ? diff.graceTicks : 0);
      }
    }
  } catch (e) {
    game = null;
  }
}

// ---------- Geometry helpers ----------

function overworld() {
  return world.getDimension("overworld");
}

function key(x, y, z) {
  return x + "," + y + "," + z;
}

// The playable region around the tower (wall plane and a few blocks
// in front of it, with a small margin on the sides).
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

function randInt(n) {
  return Math.floor(Math.random() * n);
}

function pickWallBlock(diff) {
  const r = Math.random();
  if (r < diff.iceChance) return BLOCKS.ice;
  if (r < diff.iceChance + diff.crackedChance) return BLOCKS.cracked;
  if (r < diff.iceChance + diff.crackedChance + diff.heavyChance)
    return BLOCKS.heavy;
  return BLOCKS.cloud;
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
    active: true,
    diff: diffName,
    x0,
    baseY,
    zWall,
    width,
    height,
    crumbleY: baseY,
    won: false,
  };
  nextCrumbleTick = tick + diff.graceTicks;
  pendingCracked.clear();

  // Base platform (safe zone - never crumbles).
  for (let x = x0 - 1; x <= x0 + width; x++) {
    for (let z = zWall + 1; z <= zWall + 5; z++) {
      setBlockSafe(x, baseY - 1, z, BLOCKS.base);
      // Clear standing room above the platform.
      for (let y = baseY; y <= baseY + 2; y++) setBlockSafe(x, y, z, BLOCKS.air);
    }
  }

  // Clear a play space in front of the wall so the climb is
  // always possible even if the tower rises through a hillside.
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

  // The ledge path: a snake staircase on the wall face. It sweeps
  // sideways one step per level and turns around at the edges on
  // corner platforms that jut out one block further. This pattern
  // guarantees no ledge ever sits directly above another in the
  // same column (which would block the player's head).
  let p = x0 + Math.floor(width / 2);
  let dir = Math.random() < 0.5 ? -1 : 1;
  let lastWasGap = false;
  for (let i = 0; i < height; i++) {
    const y = baseY + i;
    let corner = false;
    if (i > 0) {
      if (p + dir < x0 || p + dir >= x0 + width) {
        dir = -dir;
        corner = true; // turn around on a jutting corner platform
      } else {
        p += dir;
      }
    }

    const isGap =
      !corner &&
      i > 2 &&
      !lastWasGap &&
      i < height - 1 &&
      Math.random() < diff.gapChance;
    lastWasGap = isGap;

    if (isGap) {
      // A hole in the path! Make sure the wall block behind the
      // gap is movable so the puzzle is always solvable.
      setBlockSafe(p, y, zWall, BLOCKS.cloud);
    } else {
      setBlockSafe(p, y, corner ? zLedge + 1 : zLedge, BLOCKS.cloud);
    }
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
  try {
    player.teleport({
      x: x0 + Math.floor(width / 2) + 0.5,
      y: baseY,
      z: zWall + 3.5,
    });
  } catch (e) {}

  saveState();

  // Countdown!
  announce(
    "§d🐑 " +
      diff.label +
      " tower has risen! §7Reach the golden bell at the top!"
  );
  bigTitle("§d3...", "", "note.pling");
  system.runTimeout(() => bigTitle("§d2...", "", "note.pling"), 20);
  system.runTimeout(() => bigTitle("§d1...", "", "note.pling"), 40);
  system.runTimeout(
    () => bigTitle("§aCLIMB!", "§fThe nightmare is coming...", "random.levelup"),
    60
  );
}

function removeTower(quiet) {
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
  saveState();
  if (!quiet) announce("§7The dream fades away... the tower is gone.");
}

function endGame(message) {
  if (!game) return;
  game.active = false;
  saveState();
  if (message) announce(message);
}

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
  if (game && bz === game.zWall) {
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
  if (!inRegion(nx, y, nz) || !cellFree(nx, y, nz)) return;
  const b = getBlockSafe(x, y, z);
  if (!b || b.typeId !== BLOCKS.ice) return;
  setBlockSafe(x, y, z, BLOCKS.air);
  setBlockSafe(nx, y, nz, BLOCKS.ice);
  soundAll("dig.glass", { volume: 0.5, pitch: 1.4 });
  system.runTimeout(() => slideIce(nx, y, nz, dir, steps - 1), 3);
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
  if (type === BLOCKS.heavy) {
    player.playSound("note.bass");
    player.sendMessage("§8That block is too heavy, even for a sheep!");
    return;
  }
  if (!MOVABLE.includes(type)) return;

  if (isSupportingAPlayer(bx, by, bz)) {
    player.sendMessage("§eIt's right under your hooves! Step off first.");
    return;
  }

  const dir = moveDir(player, bx, by, bz, pull);
  const nx = bx + dir.x;
  const nz = bz + dir.z;

  if (!inRegion(nx, by, nz)) {
    player.playSound("note.bass");
    return;
  }
  if (!cellFree(nx, by, nz)) {
    player.playSound("note.bass");
    return;
  }

  setBlockSafe(bx, by, bz, BLOCKS.air);
  setBlockSafe(nx, by, nz, type);
  particlesAt(nx, by, nz);
  player.playSound(pull ? "tile.piston.in" : "tile.piston.out");

  if (type === BLOCKS.ice) {
    system.runTimeout(() => slideIce(nx, by, nz, dir, ICE_SLIDE_MAX), 3);
  }
}

// ---------- Menu ----------

function showHelp(player) {
  const form = new MessageFormData()
    .title("🐑 How to Play")
    .body(
      "Climb the Nightmare Tower and ring the bell at the top!\n\n" +
        "§b1.§r Jump up the white ledges on the tower face.\n\n" +
        "§b2.§r Missing a step? Hold the Sheep's Crook:\n" +
        "   §7- Tap a block: PUSH it away.\n" +
        "   §7- Sneak + tap: PULL it toward you.\n" +
        "   Pull a block out of the wall to make a new step!\n\n" +
        "§b3.§r Special blocks:\n" +
        "   §bIce§r slides until it hits something.\n" +
        "   §6Mud bricks§r crumble after you stand on them - keep moving!\n" +
        "   §8Iron§r is too heavy to move. Go around!\n\n" +
        "§b4.§r On Deep Sleep and NIGHTMARE the tower crumbles from the bottom. Climb faster than it falls!\n\n" +
        "Good luck, little sheep. Baaa!"
    )
    .button1("Baaa! (Got it)")
    .button2("Close");
  form.show(player).catch(() => {});
}

function showMenu(player) {
  const form = new ActionFormData()
    .title("🐑 Nightmare Tower")
    .body("Choose your dream, little sheep...")
    .button("Easy Dream\n§7Short tower, no crumbling")
    .button("Deep Sleep\n§7Gaps in the path, slow crumble")
    .button("NIGHTMARE\n§4Tall, tricky, fast crumble!")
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
          if (game) removeTower(true);
          buildTower(player, names[res.selection]);
          break;
        }
        case 3:
          showHelp(player);
          break;
        case 4:
          removeTower(false);
          break;
      }
    })
    .catch(() => {});
}

// ---------- Win / lose / crumble ----------

function win(player) {
  if (!game || !game.active) return;
  game.active = false;
  game.won = true;
  saveState();
  bigTitle(
    "§d🐑 YOU ESCAPED THE NIGHTMARE!",
    "§f" + player.name + " reached the top!",
    "random.levelup"
  );
  soundAll("mob.sheep.say");
  announce("§d🐑 §l" + player.name + "§r§d rang the bell! Sweet dreams!");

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

function caught(player) {
  if (!game || !game.active) return;
  game.active = false;
  saveState();
  bigTitle("§4The Nightmare caught you...", "§7Baa... try again!", "mob.enderdragon.growl");
  try {
    player.teleport({
      x: game.x0 + Math.floor(game.width / 2) + 0.5,
      y: game.baseY,
      z: game.zWall + 3.5,
    });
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
  if (removed) soundAll("dig.stone", { volume: 0.8, pitch: 0.7 });
  game.crumbleY = y + 1;
  saveState();
}

// ---------- Main loop ----------

system.runInterval(() => {
  tick += 10;
  if (!game || !game.active) return;

  const diff = DIFFICULTY[game.diff];
  const topY = game.baseY + game.height;

  // Crumbling.
  if (diff.crumbleTicks > 0 && tick >= nextCrumbleTick) {
    if (game.crumbleY === game.baseY && nextCrumbleTick > 0) {
      bigTitle("§4The tower is crumbling!", "§7Climb! Climb!", "random.explode");
    }
    crumbleLayer();
    nextCrumbleTick = tick + diff.crumbleTicks;
  }

  // Occasional nightmare growl.
  if (diff.growl && tick % 300 === 0) {
    soundAll("mob.enderdragon.growl", { volume: 0.4, pitch: 0.8 });
  }

  for (const player of world.getAllPlayers()) {
    const loc = player.location;
    const px = Math.floor(loc.x);
    const py = Math.floor(loc.y - 0.01);
    const pz = Math.floor(loc.z);

    // Win: standing on/above the golden platform.
    if (
      loc.y >= topY + 0.9 &&
      px >= game.x0 - 1 &&
      px <= game.x0 + game.width &&
      pz >= game.zWall - 1 &&
      pz <= game.zWall + 4
    ) {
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

    // Cracked blocks crumble after being stood on.
    const below = getBlockSafe(px, py - 1, pz);
    if (
      below &&
      below.typeId === BLOCKS.cracked &&
      inRegion(px, py - 1, pz)
    ) {
      const k = key(px, py - 1, pz);
      if (!pendingCracked.has(k)) {
        pendingCracked.set(k, tick + CRACKED_BREAK_DELAY);
        player.playSound("note.snare", { pitch: 0.7 });
        particlesAt(px, py - 1, pz);
      }
    }
  }

  // Resolve scheduled cracked-block breaks.
  for (const [k, at] of pendingCracked) {
    if (tick >= at) {
      pendingCracked.delete(k);
      const [x, y, z] = k.split(",").map(Number);
      const b = getBlockSafe(x, y, z);
      if (b && b.typeId === BLOCKS.cracked) {
        setBlockSafe(x, y, z, BLOCKS.air);
        particlesAt(x, y, z);
        soundAll("dig.gravel", { volume: 0.7 });
      }
    }
  }
}, 10);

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
      if (game) removeTower(true);
      buildTower(player, "normal");
    } else if (msg === "!climb easy") {
      if (game) removeTower(true);
      buildTower(player, "easy");
    } else if (msg === "!climb nightmare") {
      if (game) removeTower(true);
      buildTower(player, "nightmare");
    } else if (msg === "!stop") {
      endGame("§7The nightmare pauses... for now.");
    } else if (msg === "!clean") {
      removeTower(false);
    } else if (msg === "!help") {
      player.sendMessage(
        "§d🐑 Commands: §f!climb easy§7, §f!climb§7, " +
          "§f!climb nightmare§7, §f!stop§7, §f!clean§7, §f!kit§7. " +
          "Or just use the Dream Compass!"
      );
    } else {
      player.sendMessage("§7Unknown command. Try §f!help");
    }
  });
});

// Resume a saved game after the world reloads.
loadState();
