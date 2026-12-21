const assert = require('node:assert/strict');
const L = require('../logic.js');

let checks = 0;

function check(name, fn) {
  fn();
  checks += 1;
  console.log('✓ ' + name);
}

function requiredTargets(run) {
  return run.pickups.map(function (pickup) {
    return { x: Math.floor(pickup.x), y: Math.floor(pickup.y) };
  }).concat([run.checkoutTile]);
}

check('150 prozedurale Läden sind von Start zu Kasse und allen Waren lösbar', function () {
  for (let seed = 1; seed <= 150; seed += 1) {
    const run = L.createRun(seed);
    assert.equal(run.size, 15);
    assert.equal(run.quest.length, 3);
    assert.equal(new Set(run.quest.map(function (entry) { return entry.type; })).size, 3);
    assert.ok(L.findPath(run, run.start, run.checkoutTile).length > 0, 'Kasse nicht erreichbar bei Seed ' + seed);
    assert.ok(L.isStoreSolvable(run, run.start, requiredTargets(run)), 'Ware nicht erreichbar bei Seed ' + seed);
    run.pickups.forEach(function (pickup) {
      assert.ok(L.isCellWalkable(run, Math.floor(pickup.x), Math.floor(pickup.y)), 'Ware auf blockierter Kachel');
    });
    assert.deepEqual(new Set(run.enemies.map(function (enemy) { return enemy.type; })), new Set(['janitor', 'trolley', 'shadow']));
  }
});

check('Generierung ist mit demselben Seed reproduzierbar', function () {
  const a = L.createRun(991);
  const b = L.createRun(991);
  assert.deepEqual(a.grid, b.grid);
  assert.deepEqual(a.quest, b.quest);
  assert.deepEqual(a.pickups, b.pickups);
});

check('Wegfindung umgeht Regale und findet einen Lösungspfad', function () {
  const run = L.createRun(22);
  const path = L.findPath(run, run.start, run.checkoutTile);
  assert.ok(path.length > 1);
  path.forEach(function (cell) {
    assert.ok(L.isCellWalkable(run, cell.x, cell.y));
  });
  for (let i = 1; i < path.length; i += 1) {
    assert.equal(Math.abs(path[i].x - path[i - 1].x) + Math.abs(path[i].y - path[i - 1].y), 1);
  }
});

check('Sammeln erfüllt Listenpunkte und legt Items in den Warenkorb', function () {
  const run = L.createRun(8);
  const questPickup = run.pickups.find(function (pickup) { return pickup.quest; });
  const result = L.collectPickup(run, questPickup.id);
  assert.equal(result.quest, true);
  assert.equal(run.quest.find(function (entry) { return entry.pickupId === questPickup.id; }).collected, true);
  assert.ok(run.player.items[questPickup.type] >= 1);
  assert.equal(run.pickups.some(function (pickup) { return pickup.id === questPickup.id; }), false);
});

check('Pizza, Energydrink, Tee und Seife haben ihre klaren Effekte', function () {
  const run = L.createRun(9);
  run.player.items.pizza = 1;
  assert.equal(L.useItem(run, 'pizza').ok, true);
  assert.equal(run.player.shield, 1);
  assert.equal(L.useItem(run, 'pizza').ok, false);
  run.player.items.energy = 1;
  assert.equal(L.useItem(run, 'energy').ok, true);
  assert.equal(run.player.energyTimer, 6);
  run.player.hp = 1;
  run.player.items.tea = 1;
  assert.equal(L.useItem(run, 'tea').ok, true);
  assert.equal(run.player.hp, 2);
  run.player.items.soap = 1;
  run.player.noise = 80;
  assert.equal(L.useItem(run, 'soap').ok, true);
  assert.equal(run.player.soapTimer, 10);
  assert.ok(run.player.noise <= 20);
  const before = run.player.noise;
  L.addNoise(run, 20);
  assert.ok(run.player.noise - before < 20);
});

check('Dosen werden verbraucht und erzeugen Lärm', function () {
  const run = L.createRun(10);
  run.mode = 'playing';
  const before = run.player.noise;
  const result = L.throwCan(run, run.player.x + 3, run.player.y);
  assert.equal(result.ok, true);
  assert.equal(run.player.items.can, 4);
  assert.equal(run.projectiles.length, 1);
  assert.ok(run.player.noise > before);
});

check('Kasse verlangt vollständige Liste, Münzen und Nähe', function () {
  const run = L.createRun(11);
  run.mode = 'playing';
  run.player.x = run.checkoutTile.x + 0.5;
  run.player.y = run.checkoutTile.y + 0.5;
  assert.equal(L.startCheckout(run).ok, false);
  run.quest.forEach(function (entry) { entry.collected = true; });
  run.player.coins = 2;
  assert.equal(L.startCheckout(run).ok, false);
  run.player.coins = 3;
  assert.equal(L.startCheckout(run).ok, true);
  assert.equal(run.player.coins, 0);
  assert.equal(run.checkout.active, true);
});

check('Kassen-Sequenz erzeugt Scans und beendet den Run mit Sieg', function () {
  const run = L.createRun(12);
  run.mode = 'playing';
  run.quest.forEach(function (entry) { entry.collected = true; });
  run.player.x = run.checkoutTile.x + 0.5;
  run.player.y = run.checkoutTile.y + 0.5;
  assert.equal(L.startCheckout(run).ok, true);
  let events = [];
  for (let i = 0; i < 100 && run.mode === 'playing'; i += 1) {
    events = events.concat(L.updateCheckout(run, 0.1, true));
  }
  assert.equal(run.mode, 'won');
  assert.equal(run.checkout.scans, 7);
  assert.ok(events.some(function (event) { return event.type === 'scan'; }));
  assert.ok(events.some(function (event) { return event.type === 'won'; }));
});

check('Regalverschiebungen erhalten alle kritischen Wege', function () {
  for (let seed = 1; seed <= 40; seed += 1) {
    const run = L.createRun(seed);
    run.mode = 'playing';
    const shifted = L.shiftShelves(run, L.mulberry32(seed * 17));
    if (!shifted) continue;
    assert.ok(L.isStoreSolvable(run, { x: Math.floor(run.player.x), y: Math.floor(run.player.y) }, requiredTargets(run)));
  }
});

check('Treffer und Schild schützen die Herzen korrekt', function () {
  const run = L.createRun(13);
  run.mode = 'playing';
  run.player.shield = 1;
  const shielded = L.damagePlayer(run, 1);
  assert.equal(shielded.shield, true);
  assert.equal(run.player.hp, 3);
  run.player.invulnerable = 0;
  const hit = L.damagePlayer(run, 1);
  assert.equal(hit.hit, true);
  assert.equal(run.player.hp, 2);
});

console.log('\n' + checks + ' Logikgruppen bestanden.');
