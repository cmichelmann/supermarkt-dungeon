(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SupermarktLogic = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const SIZE = 15;
  const TILE = Object.freeze({ FLOOR: 0, SHELF: 1, WALL: 2, CHECKOUT: 3, ENTRANCE: 4, FREEZER: 5 });
  const PRODUCTS = Object.freeze({
    can: { name: 'Konservendose', short: 'DOSE', color: '#f6c85f', description: 'Wurfwaffe · macht Lärm' },
    pizza: { name: 'Tiefkühlpizza', short: 'PIZZA', color: '#ff8c69', description: 'Schild · absorbiert einen Treffer' },
    energy: { name: 'Energydrink', short: 'ENERGY', color: '#70e1ff', description: 'Tempo-Boost für sechs Sekunden' },
    tea: { name: 'Tee', short: 'TEA', color: '#b8f28b', description: 'Heilt ein Herz' },
    soap: { name: 'Seife', short: 'SEIFE', color: '#d6b5ff', description: 'Reduziert Lärm für zehn Sekunden' },
    milk: { name: 'Milch', short: 'MILCH', color: '#f4f1de', description: 'Quest-Item · sonst keine Stats' }
  });
  const PRODUCT_TYPES = Object.freeze(Object.keys(PRODUCTS));
  const RULES = Object.freeze([
    { id: 'shifting', name: 'Regale im Umzug', description: 'Regale rücken während des Runs. Licht und Geräusche warnen.' },
    { id: 'flicker', name: 'Stromsparaktion', description: 'Das Licht flackert. Kühlschatten werden aktiv.' },
    { id: 'fog', name: 'Frische Theke', description: 'Nebel in der Kühltheke. Sichtweite ist kürzer.' },
    { id: 'sale', name: 'Mitternachtssale', description: 'Mehr Beute und Münzen im Laden.' }
  ]);
  const ENEMY_TYPES = Object.freeze({
    janitor: { name: 'Hausmeister', hp: 4, speed: 1.75, color: '#f6c85f' },
    trolley: { name: 'Putztrolley', hp: 7, speed: 0.9, color: '#ff6b6b' },
    shadow: { name: 'Kühlschatten', hp: 2, speed: 2.85, color: '#b28dff' }
  });

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function cellKey(x, y) {
    return x + ',' + y;
  }

  function mulberry32(seed) {
    let value = seed >>> 0;
    return function () {
      value += 0x6D2B79F5;
      let t = value;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashSeed(value) {
    const text = String(value);
    let hash = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function shuffled(values, rng) {
    const result = values.slice();
    for (let i = result.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = result[i];
      result[i] = result[j];
      result[j] = tmp;
    }
    return result;
  }

  function createGrid(size) {
    return Array.from({ length: size }, function () {
      return Array(size).fill(TILE.FLOOR);
    });
  }

  function isCellWalkable(store, x, y) {
    if (x < 0 || y < 0 || x >= store.size || y >= store.size) return false;
    const tile = store.grid[y][x];
    return tile !== TILE.WALL && tile !== TILE.SHELF && tile !== TILE.FREEZER;
  }

  function isWalkable(store, x, y) {
    return isCellWalkable(store, Math.floor(x), Math.floor(y));
  }

  function findPath(store, start, goal) {
    const sx = Math.floor(start.x);
    const sy = Math.floor(start.y);
    const gx = Math.floor(goal.x);
    const gy = Math.floor(goal.y);
    if (!isCellWalkable(store, sx, sy) || !isCellWalkable(store, gx, gy)) return [];
    if (sx === gx && sy === gy) return [{ x: sx, y: sy }];
    const queue = [{ x: sx, y: sy }];
    const cameFrom = new Map();
    const visited = new Set([cellKey(sx, sy)]);
    const directions = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
    let found = false;
    for (let index = 0; index < queue.length; index += 1) {
      const current = queue[index];
      for (let d = 0; d < directions.length; d += 1) {
        const next = { x: current.x + directions[d].x, y: current.y + directions[d].y };
        const key = cellKey(next.x, next.y);
        if (!isCellWalkable(store, next.x, next.y) || visited.has(key)) continue;
        visited.add(key);
        cameFrom.set(key, current);
        queue.push(next);
        if (next.x === gx && next.y === gy) {
          found = true;
          break;
        }
      }
      if (found) break;
    }
    if (!found) return [];
    const path = [{ x: gx, y: gy }];
    let current = { x: gx, y: gy };
    while (!(current.x === sx && current.y === sy)) {
      current = cameFrom.get(cellKey(current.x, current.y));
      if (!current) return [];
      path.unshift({ x: current.x, y: current.y });
    }
    return path;
  }

  function reachableCells(store, start) {
    const sx = Math.floor(start.x);
    const sy = Math.floor(start.y);
    if (!isCellWalkable(store, sx, sy)) return [];
    const queue = [{ x: sx, y: sy, dist: 0 }];
    const visited = new Set([cellKey(sx, sy)]);
    const directions = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
    for (let index = 0; index < queue.length; index += 1) {
      const current = queue[index];
      for (let d = 0; d < directions.length; d += 1) {
        const next = { x: current.x + directions[d].x, y: current.y + directions[d].y, dist: current.dist + 1 };
        const key = cellKey(next.x, next.y);
        if (!isCellWalkable(store, next.x, next.y) || visited.has(key)) continue;
        visited.add(key);
        queue.push(next);
      }
    }
    return queue;
  }

  function hasLineOfSight(store, from, to) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) * 10));
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps;
      if (!isWalkable(store, from.x + dx * t, from.y + dy * t)) return false;
    }
    return true;
  }

  function isStoreSolvable(store, start, required) {
    const origin = start || store.start;
    const checkout = store.checkoutTile || store.checkout;
    if (!findPath(store, origin, checkout).length) return false;
    const targets = required || [];
    for (let i = 0; i < targets.length; i += 1) {
      if (!findPath(store, origin, targets[i]).length) return false;
    }
    return true;
  }

  function generateStore(rng) {
    const random = rng || Math.random;
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const size = SIZE;
      const grid = createGrid(size);
      for (let i = 0; i < size; i += 1) {
        grid[0][i] = TILE.WALL;
        grid[size - 1][i] = TILE.WALL;
        grid[i][0] = TILE.WALL;
        grid[i][size - 1] = TILE.WALL;
      }
      const entrance = { x: 7, y: size - 1 };
      const start = { x: 7, y: size - 2 };
      const checkout = { x: 7, y: 1 };
      grid[entrance.y][entrance.x] = TILE.ENTRANCE;
      grid[checkout.y][checkout.x] = TILE.CHECKOUT;
      grid[1][2] = TILE.FREEZER;
      grid[1][3] = TILE.FREEZER;
      grid[2][2] = TILE.FREEZER;
      for (let y = 3; y <= size - 3; y += 2) {
        const gap = 2 + Math.floor(random() * (size - 4));
        for (let x = 2; x <= size - 3; x += 1) {
          if (x === gap || x === gap + 1) continue;
          if (random() < 0.84) grid[y][x] = TILE.SHELF;
        }
      }
      for (let i = 0; i < 9; i += 1) {
        const x = 2 + Math.floor(random() * (size - 4));
        const y = 2 + Math.floor(random() * (size - 4));
        if (grid[y][x] === TILE.FLOOR && !(x === start.x && y === start.y) && !(x === checkout.x && y === checkout.y)) {
          grid[y][x] = TILE.SHELF;
        }
      }
      const store = { size, grid, entrance, start, checkout, pickups: [], enemies: [] };
      if (!findPath(store, start, checkout).length) continue;
      const reachable = reachableCells(store, start).filter(function (cell) {
        return cell.dist > 2 && !(cell.x === checkout.x && cell.y === checkout.y);
      });
      if (reachable.length < 35) continue;
      const reserved = new Set([cellKey(start.x, start.y), cellKey(checkout.x, checkout.y)]);
      function takeCell(minDistance) {
        const candidates = reachable.filter(function (cell) {
          const key = cellKey(cell.x, cell.y);
          if (reserved.has(key)) return false;
          if (minDistance && cell.dist < minDistance) return false;
          return true;
        });
        if (!candidates.length) return null;
        const cell = candidates[Math.floor(random() * candidates.length)];
        reserved.add(cellKey(cell.x, cell.y));
        return cell;
      }
      const questTypes = shuffled(PRODUCT_TYPES, random).slice(0, 3);
      const pickups = [];
      for (let i = 0; i < questTypes.length; i += 1) {
        const cell = takeCell(3);
        if (!cell) break;
        pickups.push({ id: 'quest-' + i, kind: 'product', type: questTypes[i], x: cell.x + 0.5, y: cell.y + 0.5, quest: true });
      }
      if (pickups.length !== 3) continue;
      const extraTypes = shuffled(['can', 'can', 'can', 'pizza', 'energy', 'tea', 'soap', 'coin', 'coin', 'coin'], random);
      const extraCount = random() < 0.35 ? 12 : 9;
      for (let i = 0; i < extraCount; i += 1) {
        const cell = takeCell(1);
        if (!cell) break;
        const type = extraTypes[i % extraTypes.length];
        pickups.push({ id: 'extra-' + i, kind: type === 'coin' ? 'coin' : 'product', type, x: cell.x + 0.5, y: cell.y + 0.5, quest: false });
      }
      const enemies = [];
      const enemyTypes = shuffled(['janitor', 'trolley', 'shadow'], random);
      for (let i = 0; i < enemyTypes.length; i += 1) {
        const cell = takeCell(5);
        if (!cell) break;
        const type = ENEMY_TYPES[enemyTypes[i]];
        enemies.push({
          id: 'enemy-' + i,
          type: enemyTypes[i],
          name: type.name,
          x: cell.x + 0.5,
          y: cell.y + 0.5,
          hp: type.hp,
          maxHp: type.hp,
          speed: type.speed,
          path: [],
          think: random() * 0.4,
          attackCooldown: 0,
          distracted: 0,
          state: 'patrol',
          angle: random() * Math.PI * 2,
          hitFlash: 0
        });
      }
      if (enemies.length !== 3) continue;
      store.pickups = pickups;
      store.enemies = enemies;
      store.rule = RULES[Math.floor(random() * RULES.length)];
      return store;
    }
    throw new Error('Could not generate a solvable store');
  }

  function createRun(seed) {
    const numericSeed = typeof seed === 'number' ? seed >>> 0 : hashSeed(seed || Date.now());
    const rng = mulberry32(numericSeed);
    const store = generateStore(rng);
    const quest = store.pickups.filter(function (pickup) { return pickup.quest; }).map(function (pickup) {
      return { pickupId: pickup.id, type: pickup.type, collected: false };
    });
    return {
      seed: numericSeed,
      size: store.size,
      grid: store.grid,
      entrance: store.entrance,
      start: store.start,
      checkoutTile: store.checkout,
      pickups: store.pickups,
      enemies: store.enemies,
      rule: store.rule,
      quest,
      mode: 'tip',
      time: 0,
      player: {
        x: store.start.x + 0.5,
        y: store.start.y + 0.5,
        hp: 3,
        maxHp: 3,
        items: { can: 5, pizza: 1, energy: 1, tea: 1, soap: 1, milk: 0 },
        coins: 3,
        noise: 0,
        shield: 0,
        energyTimer: 0,
        soapTimer: 0,
        invulnerable: 0,
        firstScanQuiet: false,
        facingX: 0,
        facingY: -1
      },
      projectiles: [],
      checkout: { active: false, timer: 0, duration: 8, nextScan: 0, scans: 0 },
      stats: { throws: 0, hits: 0, kills: 0, scans: 0, damage: 0, shifts: 0 },
      nextProjectileId: 1,
      nextEnemyId: 10,
      spawnTimer: 14,
      shiftTimer: 20,
      message: ''
    };
  }

  function addNoise(run, amount) {
    const multiplier = run.player.soapTimer > 0 ? 0.35 : 1;
    run.player.noise = clamp(run.player.noise + amount * multiplier, 0, 100);
    return run.player.noise;
  }

  function collectPickup(run, pickupId) {
    const index = run.pickups.findIndex(function (pickup) { return pickup.id === pickupId; });
    if (index < 0) return null;
    const pickup = run.pickups[index];
    run.pickups.splice(index, 1);
    if (pickup.kind === 'coin') {
      run.player.coins += 1;
      return { type: 'coin', quest: false, pickup };
    }
    run.player.items[pickup.type] = (run.player.items[pickup.type] || 0) + 1;
    const questItem = run.quest.find(function (entry) { return entry.pickupId === pickup.id; });
    if (questItem) questItem.collected = true;
    return { type: pickup.type, quest: Boolean(questItem), pickup };
  }

  function useItem(run, type) {
    const player = run.player;
    if (!player.items[type] || player.items[type] <= 0) return { ok: false, reason: 'Nicht vorhanden' };
    if (type === 'pizza') {
      if (player.shield > 0) return { ok: false, reason: 'Schild ist schon aktiv' };
      player.items[type] -= 1;
      player.shield = 1;
      return { ok: true, type };
    }
    if (type === 'energy') {
      player.items[type] -= 1;
      player.energyTimer = 6;
      return { ok: true, type };
    }
    if (type === 'tea') {
      if (player.hp >= player.maxHp) return { ok: false, reason: 'Herz ist schon voll' };
      player.items[type] -= 1;
      player.hp += 1;
      return { ok: true, type };
    }
    if (type === 'soap') {
      player.items[type] -= 1;
      player.soapTimer = 10;
      player.noise *= 0.25;
      return { ok: true, type };
    }
    return { ok: false, reason: 'Keine aktive Anwendung' };
  }

  function throwCan(run, targetX, targetY) {
    const player = run.player;
    if (player.items.can <= 0) return { ok: false, reason: 'Keine Dosen mehr' };
    let dx = targetX - player.x;
    let dy = targetY - player.y;
    const length = Math.hypot(dx, dy) || 1;
    dx /= length;
    dy /= length;
    player.items.can -= 1;
    player.facingX = dx;
    player.facingY = dy;
    run.stats.throws += 1;
    addNoise(run, 12);
    const projectile = {
      id: run.nextProjectileId,
      x: player.x,
      y: player.y,
      vx: dx * 9,
      vy: dy * 9,
      life: 1.35,
      bounces: 1,
      z: 0
    };
    run.nextProjectileId += 1;
    run.projectiles.push(projectile);
    return { ok: true, projectile };
  }

  function damagePlayer(run, amount) {
    const player = run.player;
    if (player.invulnerable > 0 || run.mode !== 'playing') return { hit: false };
    if (player.shield > 0) {
      player.shield = 0;
      player.invulnerable = 0.65;
      return { hit: true, shield: true, killed: false };
    }
    player.hp -= amount || 1;
    player.invulnerable = 1;
    run.stats.damage += amount || 1;
    if (player.hp <= 0) {
      player.hp = 0;
      run.mode = 'dead';
      return { hit: true, shield: false, killed: true };
    }
    return { hit: true, shield: false, killed: false };
  }

  function damageEnemy(run, enemy, amount) {
    enemy.hp -= amount || 1;
    enemy.hitFlash = 0.16;
    run.stats.hits += 1;
    if (enemy.hp <= 0) {
      run.stats.kills += 1;
      return { killed: true, enemy };
    }
    return { killed: false, enemy };
  }

  function startCheckout(run) {
    if (run.mode !== 'playing' || run.checkout.active) return { ok: false, reason: 'Kasse ist nicht verfügbar' };
    const checkoutPosition = { x: run.checkoutTile.x + 0.5, y: run.checkoutTile.y + 0.5 };
    if (distance(run.player, checkoutPosition) > 2.25) return { ok: false, reason: 'Zu weit von Kasse 1 entfernt' };
    const missing = run.quest.filter(function (entry) { return !entry.collected; });
    if (missing.length) return { ok: false, reason: 'Einkaufsliste ist unvollständig' };
    if (run.player.coins < 3) return { ok: false, reason: 'Kasse 1 akzeptiert nur Barzahlung · noch ' + (3 - run.player.coins) + ' Münzen fehlen' };
    run.player.coins -= 3;
    run.checkout.active = true;
    run.checkout.timer = 0;
    run.checkout.nextScan = 0;
    run.checkout.scans = 0;
    addNoise(run, 10);
    return { ok: true };
  }

  function updateCheckout(run, dt, inRange) {
    if (!run.checkout.active || run.mode !== 'playing') return [];
    const events = [];
    if (!inRange) return events;
    run.checkout.timer += dt;
    while (run.checkout.timer >= run.checkout.nextScan && run.checkout.scans < 7) {
      run.checkout.scans += 1;
      run.stats.scans += 1;
      const quiet = run.player.firstScanQuiet && run.checkout.scans === 1;
      if (quiet) run.player.firstScanQuiet = false;
      else addNoise(run, 17);
      events.push({ type: 'scan', scan: run.checkout.scans, quiet });
      run.checkout.nextScan += 1.05;
    }
    if (run.checkout.scans >= 7 || run.checkout.timer >= run.checkout.duration) {
      run.checkout.active = false;
      run.mode = 'won';
      events.push({ type: 'won' });
    }
    return events;
  }

  function shiftShelves(run, rng) {
    if (run.mode !== 'playing' || run.checkout.active) return null;
    const random = rng || Math.random;
    const rows = [3, 5, 7, 9, 11];
    const row = rows[Math.floor(random() * rows.length)];
    const protectedCells = new Set();
    protectedCells.add(cellKey(Math.floor(run.player.x), Math.floor(run.player.y)));
    protectedCells.add(cellKey(run.checkoutTile.x, run.checkoutTile.y));
    protectedCells.add(cellKey(run.entrance.x, run.entrance.y));
    run.pickups.forEach(function (pickup) { protectedCells.add(cellKey(Math.floor(pickup.x), Math.floor(pickup.y))); });
    run.enemies.forEach(function (enemy) { protectedCells.add(cellKey(Math.floor(enemy.x), Math.floor(enemy.y))); });
    const shelves = [];
    const floors = [];
    for (let x = 2; x <= run.size - 3; x += 1) {
      if (protectedCells.has(cellKey(x, row))) continue;
      if (run.grid[row][x] === TILE.SHELF) shelves.push(x);
      if (run.grid[row][x] === TILE.FLOOR) floors.push(x);
    }
    if (shelves.length < 2 || floors.length < 2) return null;
    const removed = shuffled(shelves, random).slice(0, Math.min(3, shelves.length - 1));
    const available = shuffled(floors.filter(function (x) { return removed.indexOf(x) < 0; }), random);
    const added = available.slice(0, removed.length);
    if (!added.length) return null;
    const original = run.grid[row].slice();
    removed.forEach(function (x) { run.grid[row][x] = TILE.FLOOR; });
    added.forEach(function (x) { run.grid[row][x] = TILE.SHELF; });
    const required = run.pickups.map(function (pickup) { return { x: Math.floor(pickup.x), y: Math.floor(pickup.y) }; });
    required.push(run.checkoutTile);
    const playerCell = { x: Math.floor(run.player.x), y: Math.floor(run.player.y) };
    if (!isStoreSolvable(run, playerCell, required)) {
      run.grid[row] = original;
      return null;
    }
    run.stats.shifts += 1;
    run.enemies.forEach(function (enemy) { enemy.think = 0; enemy.path = []; });
    return { row, removed, added };
  }

  function spawnEnemy(run, type, cell) {
    const definition = ENEMY_TYPES[type];
    const enemy = {
      id: 'enemy-' + run.nextEnemyId,
      type,
      name: definition.name,
      x: cell.x + 0.5,
      y: cell.y + 0.5,
      hp: definition.hp,
      maxHp: definition.hp,
      speed: definition.speed,
      path: [],
      think: 0,
      attackCooldown: 0,
      distracted: 0,
      state: 'patrol',
      angle: 0,
      hitFlash: 0
    };
    run.nextEnemyId += 1;
    run.enemies.push(enemy);
    return enemy;
  }

  return {
    SIZE,
    TILE,
    PRODUCTS,
    PRODUCT_TYPES,
    RULES,
    ENEMY_TYPES,
    clamp,
    distance,
    mulberry32,
    hashSeed,
    shuffled,
    isCellWalkable,
    isWalkable,
    findPath,
    reachableCells,
    hasLineOfSight,
    isStoreSolvable,
    generateStore,
    createRun,
    addNoise,
    collectPickup,
    useItem,
    throwCan,
    damagePlayer,
    damageEnemy,
    startCheckout,
    updateCheckout,
    shiftShelves,
    spawnEnemy
  };
});
