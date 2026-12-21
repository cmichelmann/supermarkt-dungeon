(function () {
  'use strict';

  const L = window.SupermarktLogic;
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const WIDTH = canvas.width;
  const HEIGHT = canvas.height;
  const ISO = { tileW: 64, tileH: 32, originX: WIDTH / 2, originY: 92 };
  const META_KEY = 'supermarkt-dungeon-meta-v1';
  const screens = ['title', 'tip', 'pause', 'end'];
  const ui = {
    overlay: document.getElementById('overlay'),
    hud: document.getElementById('hud'),
    hearts: document.getElementById('hearts'),
    quest: document.getElementById('questList'),
    items: document.getElementById('itemBar'),
    noise: document.getElementById('noiseFill'),
    noiseLabel: document.getElementById('noiseLabel'),
    timer: document.getElementById('runTimer'),
    coins: document.getElementById('coinCount'),
    rule: document.getElementById('runRule'),
    ruleDescription: document.getElementById('ruleDescription'),
    meta: document.getElementById('metaStats'),
    toast: document.getElementById('toast'),
    interaction: document.getElementById('interactionHint'),
    checkout: document.getElementById('checkoutProgress'),
    checkoutFill: document.getElementById('checkoutFill'),
    checkoutLabel: document.getElementById('checkoutLabel'),
    tipQuestion: document.getElementById('tipQuestion'),
    tipOptions: document.getElementById('tipOptions'),
    endTitle: document.getElementById('endTitle'),
    endText: document.getElementById('endText'),
    endStats: document.getElementById('endStats'),
    mute: document.getElementById('muteButton')
  };

  let run = L.createRun(12345);
  run.mode = 'title';
  let meta = loadMeta();
  let tip = null;
  let keys = new Set();
  let mouse = { x: WIDTH / 2, y: HEIGHT / 2 };
  let lastTime = performance.now();
  let hudClock = 0;
  let toastTimer = 0;
  let hitstop = 0;
  let shake = 0;
  let flash = 0;
  let flashColor = '#ffffff';
  let particles = [];
  let floaters = [];
  let rings = [];
  let audioContext = null;
  let muted = false;
  let footstepClock = 0;
  let outroClock = 0;

  function loadMeta() {
    try {
      const saved = JSON.parse(localStorage.getItem(META_KEY) || '{}');
      return {
        loyalty: Number(saved.loyalty) || 0,
        discovered: Array.isArray(saved.discovered) ? saved.discovered : [],
        runs: Number(saved.runs) || 0,
        wins: Number(saved.wins) || 0,
        bestTime: Number(saved.bestTime) || 0
      };
    } catch (error) {
      return { loyalty: 0, discovered: [], runs: 0, wins: 0, bestTime: 0 };
    }
  }

  function saveMeta() {
    try {
      localStorage.setItem(META_KEY, JSON.stringify(meta));
    } catch (error) {
      return;
    }
  }

  function initAudio() {
    if (audioContext) {
      if (audioContext.state === 'suspended') audioContext.resume();
      return;
    }
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    audioContext = new AudioContextClass();
  }

  function tone(frequency, duration, type, volume, endFrequency) {
    if (!audioContext || muted) return;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const now = audioContext.currentTime;
    oscillator.type = type || 'sine';
    oscillator.frequency.setValueAtTime(frequency, now);
    if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), now + duration);
    gain.gain.setValueAtTime(volume || 0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + duration);
  }

  function sound(name, variant) {
    if (!audioContext || muted) return;
    if (name === 'throw') {
      tone(190, 0.09, 'square', 0.025, 90);
    } else if (name === 'hit') {
      tone(110, 0.12, 'sawtooth', 0.05, 55);
      tone(420, 0.06, 'square', 0.025, 180);
    } else if (name === 'pickup') {
      tone(520 + (variant || 0) * 70, 0.08, 'sine', 0.035, 780 + (variant || 0) * 70);
    } else if (name === 'hurt') {
      tone(90, 0.25, 'sawtooth', 0.06, 45);
    } else if (name === 'shield') {
      tone(260, 0.18, 'triangle', 0.04, 620);
    } else if (name === 'scan') {
      tone(680 + (variant || 0) * 75, 0.07, 'square', 0.035, 920 + (variant || 0) * 75);
    } else if (name === 'shift') {
      tone(75, 0.45, 'sawtooth', 0.04, 42);
      tone(150, 0.25, 'triangle', 0.025, 90);
    } else if (name === 'win') {
      tone(392, 0.18, 'triangle', 0.04, 523);
      setTimeout(function () { tone(523, 0.2, 'triangle', 0.04, 784); }, 130);
      setTimeout(function () { tone(784, 0.35, 'sine', 0.035, 1046); }, 280);
    } else if (name === 'lose') {
      tone(180, 0.5, 'sawtooth', 0.045, 55);
    } else if (name === 'tip') {
      tone(440, 0.1, 'sine', 0.035, 660);
    } else if (name === 'bounce') {
      tone(300, 0.05, 'square', 0.018, 180);
    } else if (name === 'dash') {
      tone(160, 0.12, 'triangle', 0.03, 480);
    } else {
      tone(330, 0.08, 'sine', 0.025, 440);
    }
  }

  function showScreen(name) {
    screens.forEach(function (screen) {
      const element = document.getElementById(screen + 'Screen');
      if (element) element.classList.toggle('hidden', screen !== name);
    });
    ui.overlay.classList.toggle('hidden', !name);
    ui.hud.classList.toggle('hidden', name === 'title');
  }

  function showToast(text, toneName) {
    ui.toast.textContent = text;
    ui.toast.className = 'toast visible ' + (toneName || '');
    toastTimer = 2.8;
  }

  function addFloater(text, x, y, color) {
    floaters.push({ text, x, y, color: color || '#ffffff', life: 1.1, maxLife: 1.1 });
  }

  function burst(x, y, color, count, power) {
    const amount = count || 10;
    const force = power || 2;
    for (let i = 0; i < amount; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = force * (0.35 + Math.random() * 0.65);
      particles.push({
        x,
        y,
        z: 8 + Math.random() * 16,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        vz: 20 + Math.random() * 45,
        color,
        size: 2 + Math.random() * 4,
        life: 0.35 + Math.random() * 0.45,
        maxLife: 0.8
      });
    }
  }

  function ring(x, y, color, size) {
    rings.push({ x, y, color: color || '#ffffff', radius: size || 0.2, life: 0.55, maxLife: 0.55 });
  }

  function screenShake(amount) {
    shake = Math.max(shake, amount);
  }

  function screenFlash(color, amount) {
    flashColor = color;
    flash = Math.max(flash, amount);
  }

  function iso(x, y, z) {
    return {
      x: ISO.originX + (x - y) * (ISO.tileW / 2),
      y: ISO.originY + (x + y) * (ISO.tileH / 2) - (z || 0)
    };
  }

  function screenToWorld(x, y) {
    const sx = x - ISO.originX;
    const sy = y - ISO.originY;
    return { x: sx / ISO.tileW + sy / ISO.tileH, y: sy / ISO.tileH - sx / ISO.tileW };
  }

  function pathPolygon(points, fill, stroke, lineWidth) {
    if (!points.length) return;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth || 1;
      ctx.stroke();
    }
  }

  function drawFloor(x, y, tile) {
    const colors = (x + y) % 2 === 0 ? ['#111a29', '#162337'] : ['#0e1726', '#132135'];
    const base = tile === L.TILE.ENTRANCE ? '#263b38' : colors[0];
    const points = [iso(x, y), iso(x + 1, y), iso(x + 1, y + 1), iso(x, y + 1)];
    pathPolygon(points, base, colors[1], 1);
    if (tile === L.TILE.ENTRANCE) {
      const center = iso(x + 0.5, y + 0.5, 1);
      ctx.fillStyle = '#8bd8b0';
      ctx.font = '9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('EIN', center.x, center.y + 3);
    }
  }

  function drawIsoBox(x, y, width, depth, height, top, left, right, stroke) {
    const a = iso(x, y, height);
    const b = iso(x + width, y, height);
    const c = iso(x + width, y + depth, height);
    const d = iso(x, y + depth, height);
    const b0 = iso(x + width, y, 0);
    const c0 = iso(x + width, y + depth, 0);
    const d0 = iso(x, y + depth, 0);
    pathPolygon([b, c, c0, b0], left, stroke, 1);
    pathPolygon([c, d, d0, c0], right, stroke, 1);
    pathPolygon([a, b, c, d], top, stroke, 1);
  }

  function drawShelf(x, y) {
    drawIsoBox(x + 0.08, y + 0.08, 0.84, 0.84, 27, '#526174', '#273445', '#1b2736', '#71839a');
    const colors = ['#e76f51', '#f4a261', '#8ecae6', '#b8f28b', '#ffd166'];
    for (let i = 0; i < 3; i += 1) {
      const p = iso(x + 0.25 + i * 0.22, y + 0.45, 31);
      ctx.fillStyle = colors[(x * 3 + y + i) % colors.length];
      ctx.fillRect(p.x - 4, p.y - 8, 8, 10);
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.fillRect(p.x - 3, p.y - 7, 2, 7);
    }
  }

  function drawWall(x, y) {
    drawIsoBox(x, y, 1, 1, 43, '#28364a', '#111b2a', '#0b1421', '#35465c');
  }

  function drawFreezer(x, y) {
    drawIsoBox(x + 0.04, y + 0.04, 0.92, 0.92, 34, '#8bd8e8', '#285166', '#193b50', '#b5f4ff');
    const p = iso(x + 0.5, y + 0.5, 36);
    ctx.strokeStyle = 'rgba(230,253,255,.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x - 12, p.y);
    ctx.lineTo(p.x + 12, p.y);
    ctx.stroke();
  }

  function drawCheckout(x, y) {
    drawIsoBox(x + 0.03, y + 0.03, 0.94, 0.94, 25, '#b28dff', '#51427a', '#332a55', '#d6b5ff');
    const p = iso(x + 0.5, y + 0.5, 31);
    ctx.fillStyle = '#ff5d73';
    ctx.fillRect(p.x - 8, p.y - 5, 16, 5);
    ctx.fillStyle = '#f4f1de';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('KASSE 1', p.x, p.y - 12);
  }

  function drawVisionCone(enemy) {
    if (enemy.type !== 'janitor' || enemy.distracted > 0 || run.mode !== 'playing') return;
    const range = 5.2;
    const direction = enemy.angle;
    const spread = 0.48;
    const origin = iso(enemy.x, enemy.y, 2);
    const left = iso(enemy.x + Math.cos(direction - spread) * range, enemy.y + Math.sin(direction - spread) * range, 2);
    const right = iso(enemy.x + Math.cos(direction + spread) * range, enemy.y + Math.sin(direction + spread) * range, 2);
    const gradient = ctx.createLinearGradient(origin.x, origin.y, left.x, left.y);
    gradient.addColorStop(0, 'rgba(246,200,95,.18)');
    gradient.addColorStop(1, 'rgba(246,200,95,0)');
    pathPolygon([origin, left, right], gradient);
  }

  function drawPickup(pickup) {
    const bob = Math.sin(run.time * 3 + pickup.x * 2 + pickup.y) * 3;
    const p = iso(pickup.x, pickup.y, 10 + bob);
    const ground = iso(pickup.x, pickup.y, 0);
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.shadowColor = pickup.kind === 'coin' ? '#ffd166' : L.PRODUCTS[pickup.type].color;
    ctx.shadowBlur = 14;
    if (pickup.kind === 'coin') {
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.ellipse(0, 0, 9, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9c6b22';
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('€', 0, 3);
    } else if (pickup.type === 'can') {
      ctx.fillStyle = '#f6c85f';
      ctx.fillRect(-7, -12, 14, 20);
      ctx.fillStyle = '#fff3c4';
      ctx.fillRect(-7, -9, 14, 4);
      ctx.strokeStyle = '#9c6b22';
      ctx.strokeRect(-7, -12, 14, 20);
    } else if (pickup.type === 'pizza') {
      ctx.fillStyle = '#ff8c69';
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(13, 10);
      ctx.lineTo(-13, 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe8a3';
      ctx.fillRect(-7, 3, 14, 4);
    } else if (pickup.type === 'energy') {
      ctx.fillStyle = '#70e1ff';
      ctx.fillRect(-6, -14, 12, 23);
      ctx.fillStyle = '#e6fdff';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('⚡', 0, 2);
    } else if (pickup.type === 'tea') {
      ctx.fillStyle = '#b8f28b';
      ctx.fillRect(-9, -5, 18, 13);
      ctx.strokeStyle = '#b8f28b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(10, 1, 6, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
    } else if (pickup.type === 'soap') {
      ctx.fillStyle = '#d6b5ff';
      ctx.beginPath();
      ctx.roundRect(-11, -7, 22, 14, 5);
      ctx.fill();
      ctx.fillStyle = '#f4eaff';
      ctx.fillRect(-6, -4, 12, 3);
    } else {
      ctx.fillStyle = '#f4f1de';
      ctx.fillRect(-8, -14, 16, 24);
      ctx.fillStyle = '#70a5d8';
      ctx.fillRect(-8, -14, 16, 5);
      ctx.fillStyle = '#31465e';
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('MILCH', 0, 3);
    }
    ctx.restore();
    if (pickup.quest) {
      ctx.fillStyle = '#f6c85f';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('LISTE', p.x, p.y - 22);
    }
  }

  function drawPlayer() {
    const player = run.player;
    if (player.invulnerable > 0 && Math.floor(run.time * 18) % 2 === 0) return;
    const p = iso(player.x, player.y, 0);
    const ground = iso(player.x, player.y, 0);
    ctx.save();
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y + 2, 17, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (player.shield > 0) {
      ctx.strokeStyle = '#ff8c69';
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.65 + Math.sin(run.time * 8) * 0.2;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - 15, 25, 31, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (player.energyTimer > 0) {
      ctx.strokeStyle = 'rgba(112,225,255,.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 1, 23 + Math.sin(run.time * 12) * 3, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(p.x, p.y - 17);
    ctx.fillStyle = '#70e1ff';
    ctx.strokeStyle = '#d9fbff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-13, -13, 26, 23, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#18354a';
    ctx.fillRect(-9, -8, 18, 8);
    ctx.strokeStyle = '#d9fbff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-10, 12);
    ctx.lineTo(-14, 20);
    ctx.moveTo(10, 12);
    ctx.lineTo(14, 20);
    ctx.stroke();
    ctx.fillStyle = '#f4f1de';
    ctx.beginPath();
    ctx.arc(0, -18, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#18354a';
    ctx.fillRect(-4, -20, 8, 3);
    ctx.restore();
    const aim = screenToWorld(mouse.x, mouse.y);
    const aimAngle = Math.atan2(aim.y - player.y, aim.x - player.x);
    ctx.strokeStyle = 'rgba(112,225,255,.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 7]);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 17);
    ctx.lineTo(p.x + Math.cos(aimAngle) * 42, p.y - 17 + Math.sin(aimAngle) * 22);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawEnemy(enemy) {
    const p = iso(enemy.x, enemy.y, 0);
    const ground = iso(enemy.x, enemy.y, 0);
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y + 2, enemy.type === 'trolley' ? 20 : 15, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.translate(p.x, p.y - 16);
    if (enemy.hitFlash > 0) {
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 20;
    }
    if (enemy.type === 'janitor') {
      ctx.fillStyle = enemy.distracted > 0 ? '#8bd8b0' : '#f6c85f';
      ctx.strokeStyle = '#fff0b3';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#26364a';
      ctx.fillRect(-12, -15, 24, 6);
      ctx.fillStyle = '#26364a';
      ctx.fillRect(-5, -3, 3, 3);
      ctx.fillRect(3, -3, 3, 3);
      ctx.strokeStyle = '#26364a';
      ctx.beginPath();
      ctx.moveTo(-5, 6);
      ctx.lineTo(5, 6);
      ctx.stroke();
    } else if (enemy.type === 'trolley') {
      ctx.fillStyle = '#ff6b6b';
      ctx.strokeStyle = '#ffb3b3';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-18, -14, 36, 28, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#492b3a';
      ctx.fillRect(-12, -8, 24, 9);
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(-12, 17, 4, 0, Math.PI * 2);
      ctx.arc(12, 17, 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.globalAlpha = 0.82;
      ctx.fillStyle = '#17121f';
      ctx.strokeStyle = '#b28dff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 15, 21, Math.sin(run.time * 4) * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.shadowColor = '#b28dff';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#d6b5ff';
      ctx.fillRect(-7, -5, 4, 3);
      ctx.fillRect(3, -5, 4, 3);
    }
    ctx.restore();
    if (enemy.hp < enemy.maxHp) {
      const width = 30;
      ctx.fillStyle = 'rgba(0,0,0,.65)';
      ctx.fillRect(p.x - width / 2, p.y - 46, width, 4);
      ctx.fillStyle = enemy.type === 'shadow' ? '#b28dff' : '#ff6b6b';
      ctx.fillRect(p.x - width / 2, p.y - 46, width * (enemy.hp / enemy.maxHp), 4);
    }
    if (enemy.distracted > 0) {
      ctx.fillStyle = '#8bd8b0';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('ABGELENKT', p.x, p.y - 52);
    }
  }

  function drawProjectile(projectile) {
    const p = iso(projectile.x, projectile.y, 12 + projectile.z);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(run.time * 18);
    ctx.fillStyle = '#f6c85f';
    ctx.fillRect(-5, -9, 10, 18);
    ctx.fillStyle = '#fff3c4';
    ctx.fillRect(-5, -6, 10, 3);
    ctx.restore();
  }

  function drawEffects() {
    rings.forEach(function (item) {
      const p = iso(item.x, item.y, 2);
      const alpha = item.life / item.maxLife;
      ctx.globalAlpha = alpha * 0.65;
      ctx.strokeStyle = item.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, item.radius * 32, item.radius * 16, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    });
    particles.forEach(function (particle) {
      const p = iso(particle.x, particle.y, particle.z);
      ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
      ctx.fillStyle = particle.color;
      ctx.fillRect(p.x - particle.size / 2, p.y - particle.size / 2, particle.size, particle.size);
      ctx.globalAlpha = 1;
    });
    floaters.forEach(function (floater) {
      const p = iso(floater.x, floater.y, 42 + (1 - floater.life / floater.maxLife) * 24);
      ctx.globalAlpha = Math.min(1, floater.life * 2);
      ctx.fillStyle = floater.color;
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(floater.text, p.x, p.y);
      ctx.globalAlpha = 1;
    });
  }

  function drawLighting() {
    const player = iso(run.player.x, run.player.y, 0);
    const flicker = run.rule.id === 'flicker' && Math.sin(run.time * 17) > 0.72 ? 0.25 : 1;
    const radius = (run.rule.id === 'fog' ? 230 : 340) * flicker;
    const gradient = ctx.createRadialGradient(player.x, player.y, 30, player.x, player.y, radius);
    gradient.addColorStop(0, 'rgba(3,6,14,0)');
    gradient.addColorStop(0.55, 'rgba(3,6,14,.08)');
    gradient.addColorStop(1, run.rule.id === 'fog' ? 'rgba(8,12,22,.62)' : 'rgba(3,6,14,.42)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    if (run.rule.id === 'fog') {
      ctx.fillStyle = 'rgba(160,190,210,.035)';
      for (let i = 0; i < 7; i += 1) {
        const x = (i * 197 + run.time * 12) % (WIDTH + 240) - 120;
        const y = 160 + (i * 83) % 420;
        ctx.beginPath();
        ctx.ellipse(x, y, 150, 35, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function render() {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    for (let sum = 0; sum <= (run.size - 1) * 2; sum += 1) {
      for (let x = 0; x < run.size; x += 1) {
        const y = sum - x;
        if (y >= 0 && y < run.size) drawFloor(x, y, run.grid[y][x]);
      }
    }
    run.enemies.forEach(drawVisionCone);
    const drawables = [];
    for (let y = 0; y < run.size; y += 1) {
      for (let x = 0; x < run.size; x += 1) {
        const tile = run.grid[y][x];
        if (tile === L.TILE.FLOOR || tile === L.TILE.ENTRANCE) continue;
        drawables.push({ depth: x + y + 0.05, kind: 'tile', x, y, tile });
      }
    }
    run.pickups.forEach(function (pickup) { drawables.push({ depth: pickup.x + pickup.y, kind: 'pickup', value: pickup }); });
    run.enemies.forEach(function (enemy) { drawables.push({ depth: enemy.x + enemy.y, kind: 'enemy', value: enemy }); });
    run.projectiles.forEach(function (projectile) { drawables.push({ depth: projectile.x + projectile.y + 0.2, kind: 'projectile', value: projectile }); });
    if (run.mode !== 'dead') drawables.push({ depth: run.player.x + run.player.y + 0.1, kind: 'player' });
    drawables.sort(function (a, b) { return a.depth - b.depth; });
    drawables.forEach(function (item) {
      if (item.kind === 'tile') {
        if (item.tile === L.TILE.SHELF) drawShelf(item.x, item.y);
        else if (item.tile === L.TILE.WALL) drawWall(item.x, item.y);
        else if (item.tile === L.TILE.FREEZER) drawFreezer(item.x, item.y);
        else if (item.tile === L.TILE.CHECKOUT) drawCheckout(item.x, item.y);
      } else if (item.kind === 'pickup') drawPickup(item.value);
      else if (item.kind === 'enemy') drawEnemy(item.value);
      else if (item.kind === 'projectile') drawProjectile(item.value);
      else if (item.kind === 'player') drawPlayer();
    });
    drawEffects();
    drawLighting();
    ctx.restore();
    if (flash > 0) {
      ctx.globalAlpha = flash;
      ctx.fillStyle = flashColor;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.globalAlpha = 1;
    }
    const vignette = ctx.createRadialGradient(WIDTH / 2, HEIGHT / 2, 220, WIDTH / 2, HEIGHT / 2, 720);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,.48)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }

  function canOccupy(x, y) {
    const radius = 0.22;
    return L.isWalkable(run, x - radius, y - radius) && L.isWalkable(run, x + radius, y - radius) && L.isWalkable(run, x - radius, y + radius) && L.isWalkable(run, x + radius, y + radius);
  }

  function moveEntity(entity, dx, dy) {
    if (canOccupy(entity.x + dx, entity.y)) entity.x += dx;
    if (canOccupy(entity.x, entity.y + dy)) entity.y += dy;
  }

  function discoverProduct(type) {
    if (meta.discovered.indexOf(type) >= 0) return;
    meta.discovered.push(type);
    saveMeta();
    showToast('Stat entdeckt: ' + L.PRODUCTS[type].name + ' · ' + L.PRODUCTS[type].description, 'good');
  }

  function handlePickup(result) {
    if (!result) return;
    if (result.type === 'coin') {
      sound('pickup', 2);
      addFloater('+1 Münze', result.pickup.x, result.pickup.y, '#ffd166');
      burst(result.pickup.x, result.pickup.y, '#ffd166', 7, 1.2);
      return;
    }
    discoverProduct(result.type);
    sound('pickup', result.quest ? 2 : 0);
    addFloater(result.quest ? 'LISTE ✓' : '+ ' + L.PRODUCTS[result.type].short, result.pickup.x, result.pickup.y, L.PRODUCTS[result.type].color);
    burst(result.pickup.x, result.pickup.y, L.PRODUCTS[result.type].color, result.quest ? 16 : 8, 1.5);
    if (result.quest) showToast('Listenpunkt gesammelt: ' + L.PRODUCTS[result.type].name, 'good');
  }

  function updatePlayer(dt) {
    const player = run.player;
    player.invulnerable = Math.max(0, player.invulnerable - dt);
    player.energyTimer = Math.max(0, player.energyTimer - dt);
    player.soapTimer = Math.max(0, player.soapTimer - dt);
    player.dashCooldown = Math.max(0, (player.dashCooldown || 0) - dt);
    player.dashTimer = Math.max(0, (player.dashTimer || 0) - dt);
    player.noise = Math.max(0, player.noise - dt * (player.soapTimer > 0 ? 15 : 8));
    let dx = 0;
    let dy = 0;
    if (keys.has('w') || keys.has('arrowup')) dy -= 1;
    if (keys.has('s') || keys.has('arrowdown')) dy += 1;
    if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
    if (keys.has('d') || keys.has('arrowright')) dx += 1;
    const length = Math.hypot(dx, dy) || 1;
    dx /= length;
    dy /= length;
    let speed = 3.15 * (player.energyTimer > 0 ? 1.55 : 1);
    if (player.dashTimer > 0) speed *= 3.1;
    if (dx || dy) {
      moveEntity(player, dx * speed * dt, dy * speed * dt);
      footstepClock -= dt;
      if (footstepClock <= 0) {
        footstepClock = player.energyTimer > 0 ? 0.22 : 0.34;
        L.addNoise(run, 1.4);
        sound('step');
      }
    }
    const aim = screenToWorld(mouse.x, mouse.y);
    if (Math.hypot(aim.x - player.x, aim.y - player.y) > 0.2) {
      player.facingX = aim.x - player.x;
      player.facingY = aim.y - player.y;
      const aimLength = Math.hypot(player.facingX, player.facingY) || 1;
      player.facingX /= aimLength;
      player.facingY /= aimLength;
    }
    run.pickups.slice().forEach(function (pickup) {
      if (L.distance(player, pickup) < 0.58) handlePickup(L.collectPickup(run, pickup.id));
    });
  }

  function updateProjectiles(dt) {
    const remaining = [];
    run.projectiles.forEach(function (projectile) {
      projectile.life -= dt;
      if (projectile.life <= 0) {
        burst(projectile.x, projectile.y, '#f6c85f', 4, 0.7);
        return;
      }
      const nextX = projectile.x + projectile.vx * dt;
      const nextY = projectile.y + projectile.vy * dt;
      let bounced = false;
      if (!L.isWalkable(run, nextX, projectile.y)) {
        projectile.vx *= -1;
        bounced = true;
      }
      if (!L.isWalkable(run, projectile.x, nextY)) {
        projectile.vy *= -1;
        bounced = true;
      }
      if (bounced && projectile.bounces > 0) {
        projectile.bounces -= 1;
        ring(projectile.x, projectile.y, '#f6c85f', 0.15);
        sound('bounce');
      } else if (bounced) {
        burst(projectile.x, projectile.y, '#f6c85f', 7, 1.1);
        return;
      } else {
        projectile.x = nextX;
        projectile.y = nextY;
      }
      projectile.z = Math.sin((1 - projectile.life / 1.35) * Math.PI) * 18;
      let consumed = false;
      for (let i = 0; i < run.enemies.length; i += 1) {
        const enemy = run.enemies[i];
        if (L.distance(projectile, enemy) > 0.48) continue;
        const result = L.damageEnemy(run, enemy, enemy.type === 'shadow' ? 2 : 1);
        if (enemy.type === 'janitor') {
          enemy.distracted = 4;
          enemy.state = 'distracted';
          enemy.path = [];
          addFloater('ABLENKEN!', enemy.x, enemy.y, '#8bd8b0');
        }
        burst(enemy.x, enemy.y, result.killed ? '#ffffff' : '#ff8c69', result.killed ? 22 : 10, result.killed ? 3 : 1.8);
        addFloater(result.killed ? 'ERLEDIGT' : '-1', enemy.x, enemy.y, result.killed ? '#f6c85f' : '#ffffff');
        ring(enemy.x, enemy.y, '#ff8c69', 0.25);
        screenShake(result.killed ? 10 : 5);
        hitstop = result.killed ? 0.09 : 0.045;
        sound('hit');
        consumed = true;
        if (result.killed) {
          run.pickups.push({ id: 'drop-' + enemy.id, kind: 'coin', type: 'coin', x: enemy.x, y: enemy.y, quest: false });
        }
        break;
      }
      if (!consumed) remaining.push(projectile);
    });
    run.projectiles = remaining;
    run.enemies = run.enemies.filter(function (enemy) {
      if (enemy.hp > 0) return true;
      burst(enemy.x, enemy.y, L.ENEMY_TYPES[enemy.type].color, 18, 2.4);
      return false;
    });
  }

  function choosePatrolTarget(enemy) {
    const cells = L.reachableCells(run, enemy).filter(function (cell) { return cell.dist > 2; });
    if (!cells.length) return { x: enemy.x, y: enemy.y };
    const cell = cells[Math.floor(Math.random() * cells.length)];
    return { x: cell.x + 0.5, y: cell.y + 0.5 };
  }

  function updateEnemies(dt) {
    const player = run.player;
    run.enemies.forEach(function (enemy) {
      enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);
      enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
      enemy.distracted = Math.max(0, enemy.distracted - dt);
      const dist = L.distance(enemy, player);
      const seesPlayer = L.hasLineOfSight(run, enemy, player);
      if (enemy.distracted <= 0) {
        if (enemy.type === 'janitor') {
          const facingDot = Math.cos(enemy.angle) * (player.x - enemy.x) + Math.sin(enemy.angle) * (player.y - enemy.y);
          if (dist < 5.2 && seesPlayer && (facingDot > 0 || dist < 2)) enemy.state = 'chase';
          else if (enemy.state === 'chase' && (!seesPlayer || dist > 7)) enemy.state = 'patrol';
          if (player.noise > 42 && dist < 8) enemy.state = 'chase';
        } else if (enemy.type === 'trolley') {
          if (dist < 5 || player.noise > 48) enemy.state = 'chase';
          else if (dist > 8) enemy.state = 'patrol';
        } else if (enemy.type === 'shadow') {
          const dark = run.rule.id === 'flicker' || run.rule.id === 'fog';
          if (dist < 8 && (dark || player.noise > 18 || dist < 4)) enemy.state = 'chase';
          else if (dist > 10) enemy.state = 'patrol';
        }
      } else {
        enemy.state = 'distracted';
      }
      enemy.think -= dt;
      if (enemy.think <= 0 || !enemy.path.length) {
        const target = enemy.state === 'patrol' || enemy.state === 'distracted' ? choosePatrolTarget(enemy) : player;
        enemy.path = L.findPath(run, enemy, target);
        enemy.think = 0.28 + Math.random() * 0.22;
      }
      if (enemy.path.length > 1) {
        const next = enemy.path[1];
        const target = { x: next.x + 0.5, y: next.y + 0.5 };
        const dx = target.x - enemy.x;
        const dy = target.y - enemy.y;
        const length = Math.hypot(dx, dy) || 1;
        const speed = enemy.speed * (enemy.state === 'chase' ? 1.12 : 0.72);
        moveEntity(enemy, (dx / length) * speed * dt, (dy / length) * speed * dt);
        enemy.angle = Math.atan2(dy, dx);
        if (length < 0.12) enemy.path.shift();
      } else if (enemy.state === 'chase' && seesPlayer) {
        const dx = player.x - enemy.x;
        const dy = player.y - enemy.y;
        const length = Math.hypot(dx, dy) || 1;
        moveEntity(enemy, (dx / length) * enemy.speed * dt, (dy / length) * enemy.speed * dt);
        enemy.angle = Math.atan2(dy, dx);
      }
      if (dist < 0.66 && enemy.attackCooldown <= 0 && enemy.distracted <= 0) {
        enemy.attackCooldown = 1.05;
        const result = L.damagePlayer(run, 1);
        if (result.hit) {
          const dx = player.x - enemy.x;
          const dy = player.y - enemy.y;
          const length = Math.hypot(dx, dy) || 1;
          moveEntity(player, (dx / length) * 0.45, (dy / length) * 0.45);
          burst(player.x, player.y, result.shield ? '#ff8c69' : '#ff5d73', result.shield ? 16 : 12, 2);
          addFloater(result.shield ? 'SCHILD!' : '-1 HERZ', player.x, player.y, result.shield ? '#ff8c69' : '#ff5d73');
          screenShake(result.shield ? 7 : 13);
          screenFlash(result.shield ? '#ff8c69' : '#ff5d73', result.shield ? 0.12 : 0.22);
          hitstop = result.shield ? 0.06 : 0.11;
          sound(result.shield ? 'shield' : 'hurt');
          if (result.killed) {
            outroClock = 1.1;
            sound('lose');
          }
        }
      }
    });
  }

  function spawnWaveEnemy() {
    if (run.enemies.length >= 8) return;
    const cells = L.reachableCells(run, run.player).filter(function (cell) {
      return cell.dist > 6 && L.distance({ x: cell.x + 0.5, y: cell.y + 0.5 }, run.player) > 5;
    });
    if (!cells.length) return;
    const cell = cells[Math.floor(Math.random() * cells.length)];
    const types = ['janitor', 'trolley', 'shadow'];
    const type = types[Math.floor(Math.random() * types.length)];
    const enemy = L.spawnEnemy(run, type, cell);
    ring(enemy.x, enemy.y, L.ENEMY_TYPES[type].color, 0.4);
    showToast('Etwas bewegt sich im Gang ...', 'bad');
    sound('shift');
  }

  function tryCheckout() {
    if (run.mode !== 'playing') return;
    const result = L.startCheckout(run);
    if (!result.ok) {
      showToast(result.reason, 'bad');
      sound('bounce');
      return;
    }
    showToast('Kasse 1: Nur Barzahlung. Scannen läuft ...', 'bad');
    sound('scan', 0);
    ring(run.checkoutTile.x + 0.5, run.checkoutTile.y + 0.5, '#b28dff', 0.5);
    spawnWaveEnemy();
    spawnWaveEnemy();
  }

  function useProduct(type) {
    const result = L.useItem(run, type);
    if (!result.ok) {
      showToast(result.reason, 'bad');
      return;
    }
    const player = run.player;
    if (type === 'pizza') {
      ring(player.x, player.y, '#ff8c69', 0.5);
      addFloater('SCHILD AKTIV', player.x, player.y, '#ff8c69');
    } else if (type === 'energy') {
      ring(player.x, player.y, '#70e1ff', 0.5);
      addFloater('TURBO!', player.x, player.y, '#70e1ff');
    } else if (type === 'tea') {
      burst(player.x, player.y, '#b8f28b', 14, 1.5);
      addFloater('+1 HERZ', player.x, player.y, '#b8f28b');
    } else if (type === 'soap') {
      ring(player.x, player.y, '#d6b5ff', 0.6);
      addFloater('LEISE ...', player.x, player.y, '#d6b5ff');
    }
    sound('pickup', 1);
  }

  function dash() {
    const player = run.player;
    if (run.mode !== 'playing' || (player.dashCooldown || 0) > 0) return;
    player.dashTimer = 0.18;
    player.dashCooldown = 1.25;
    player.invulnerable = Math.max(player.invulnerable, 0.25);
    ring(player.x, player.y, '#70e1ff', 0.35);
    burst(player.x, player.y, '#70e1ff', 8, 1.4);
    sound('dash');
  }

  function updateEffects(dt) {
    particles.forEach(function (particle) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.z += particle.vz * dt;
      particle.vz -= 110 * dt;
      particle.life -= dt;
    });
    particles = particles.filter(function (particle) { return particle.life > 0 && particle.z > -10; });
    floaters.forEach(function (floater) {
      floater.life -= dt;
    });
    floaters = floaters.filter(function (floater) { return floater.life > 0; });
    rings.forEach(function (item) {
      item.life -= dt;
      item.radius += dt * 2.8;
    });
    rings = rings.filter(function (item) { return item.life > 0; });
    shake = Math.max(0, shake - dt * 35);
    flash = Math.max(0, flash - dt * 2.8);
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) ui.toast.className = 'toast';
    }
  }

  function update(dt) {
    if (run.mode === 'won' || run.mode === 'dead') {
      updateEffects(dt);
      outroClock -= dt;
      if (outroClock <= 0 && !run.metaSaved) finishRun(run.mode === 'won');
      return;
    }
    if (run.mode !== 'playing') {
      updateEffects(dt);
      return;
    }
    if (hitstop > 0) {
      hitstop -= dt;
      updateEffects(dt * 0.25);
      return;
    }
    run.time += dt;
    updatePlayer(dt);
    updateProjectiles(dt);
    if (run.mode === 'playing') updateEnemies(dt);
    if (run.mode !== 'playing') {
      updateEffects(dt);
      return;
    }
    run.spawnTimer -= dt;
    if (run.spawnTimer <= 0) {
      spawnWaveEnemy();
      run.spawnTimer = 13 + Math.random() * 7;
    }
    run.shiftTimer -= dt;
    if (run.shiftTimer <= 0) {
      const shifted = L.shiftShelves(run);
      if (shifted) {
        showToast('Regale rücken! Folge dem Licht.', 'bad');
        sound('shift');
        screenShake(8);
        screenFlash('#b28dff', 0.08);
        shifted.removed.forEach(function (x) { ring(x + 0.5, shifted.row + 0.5, '#f6c85f', 0.25); });
        shifted.added.forEach(function (x) { ring(x + 0.5, shifted.row + 0.5, '#b28dff', 0.25); });
      }
      run.shiftTimer = run.rule.id === 'shifting' ? 15 + Math.random() * 5 : 24 + Math.random() * 8;
    }
    if (run.checkout.active) {
      const checkoutPosition = { x: run.checkoutTile.x + 0.5, y: run.checkoutTile.y + 0.5 };
      const inRange = L.distance(run.player, checkoutPosition) < 3;
      const events = L.updateCheckout(run, dt, inRange);
      events.forEach(function (event) {
        if (event.type === 'scan') {
          sound('scan', event.scan);
          ring(run.checkoutTile.x + 0.5, run.checkoutTile.y + 0.5, event.quiet ? '#8bd8b0' : '#ff5d73', 0.3);
          addFloater(event.quiet ? 'LEISE SCAN' : 'BEEP ' + event.scan, run.checkoutTile.x + 0.5, run.checkoutTile.y + 0.5, event.quiet ? '#8bd8b0' : '#ff5d73');
          screenShake(3);
        } else if (event.type === 'won') {
          outroClock = 1.25;
          sound('win');
          screenFlash('#b8f28b', 0.25);
          burst(run.player.x, run.player.y, '#f6c85f', 35, 3.5);
        }
      });
      if (!inRange && toastTimer <= 0) showToast('Bleib nah an Kasse 1, sonst pausiert der Scan.', 'bad');
    }
    updateEffects(dt);
  }

  function finishRun(won) {
    run.metaSaved = true;
    meta.runs += 1;
    if (won) {
      meta.wins += 1;
      meta.loyalty += 4;
      if (!meta.bestTime || run.time < meta.bestTime) meta.bestTime = run.time;
    } else {
      meta.loyalty += 1;
    }
    saveMeta();
    ui.endTitle.textContent = won ? 'EINKAUF ERLEDIGT!' : 'PARKPLATZ, 3:00 UHR';
    ui.endText.textContent = won ? 'Kasse 1 hat bezahlt. Der Wagen rollt von allein weiter.' : 'Du wachst auf dem Parkplatz auf. Der Laden bleibt geöffnet.';
    ui.endStats.innerHTML = '<div><strong>' + formatTime(run.time) + '</strong><span>Run-Zeit</span></div><div><strong>' + run.stats.kills + '</strong><span>Gegner</span></div><div><strong>' + run.stats.scans + '</strong><span>Scans</span></div><div><strong>+' + (won ? 4 : 1) + '</strong><span>Treuepunkte</span></div>';
    showScreen('end');
    updateHUD();
  }

  function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const rest = Math.floor(seconds % 60);
    return minutes + ':' + String(rest).padStart(2, '0');
  }

  function updateHUD() {
    const player = run.player;
    ui.hearts.innerHTML = '';
    for (let i = 0; i < player.maxHp; i += 1) {
      const heart = document.createElement('span');
      heart.className = 'heart ' + (i < player.hp ? 'full' : 'empty');
      heart.textContent = '♥';
      ui.hearts.appendChild(heart);
    }
    ui.quest.innerHTML = run.quest.map(function (entry) {
      return '<li class="' + (entry.collected ? 'collected' : '') + '"><span>' + (entry.collected ? '✓' : '○') + '</span> ' + L.PRODUCTS[entry.type].name + '</li>';
    }).join('');
    const itemOrder = ['can', 'pizza', 'energy', 'tea', 'soap'];
    const itemKeys = { can: 'CLICK', pizza: '1', energy: '2', tea: '3', soap: '4' };
    ui.items.innerHTML = itemOrder.map(function (type) {
      const count = player.items[type] || 0;
      return '<button class="item-slot ' + (count ? '' : 'empty') + '" data-item="' + type + '" title="' + L.PRODUCTS[type].description + '"><span class="item-key">' + itemKeys[type] + '</span><span class="item-dot" style="background:' + L.PRODUCTS[type].color + '"></span><span>' + L.PRODUCTS[type].short + '</span><strong>' + count + '</strong></button>';
    }).join('');
    ui.items.querySelectorAll('[data-item]').forEach(function (button) {
      button.addEventListener('click', function () {
        if (button.dataset.item === 'can') showToast('Linksklick wirft eine Dose.', 'info');
        else useProduct(button.dataset.item);
      });
    });
    ui.noise.style.width = player.noise + '%';
    ui.noiseLabel.textContent = Math.round(player.noise) + '%';
    ui.timer.textContent = formatTime(run.time);
    ui.coins.textContent = player.coins;
    ui.rule.textContent = run.rule.name;
    ui.ruleDescription.textContent = run.rule.description;
    ui.meta.innerHTML = '<strong>' + meta.loyalty + '</strong> Treuepunkte<br><span>' + meta.wins + '/' + meta.runs + ' Einkäufe · ' + meta.discovered.length + '/6 Stats</span>';
    const checkoutPosition = { x: run.checkoutTile.x + 0.5, y: run.checkoutTile.y + 0.5 };
    const nearCheckout = L.distance(player, checkoutPosition) < 2.25;
    ui.interaction.textContent = run.mode === 'playing' && nearCheckout && !run.checkout.active ? 'E · Kasse 1 Scannen' : '';
    ui.checkout.classList.toggle('hidden', !run.checkout.active);
    if (run.checkout.active) {
      const progress = Math.min(1, run.checkout.scans / 7);
      ui.checkoutFill.style.width = (progress * 100) + '%';
      ui.checkoutLabel.textContent = 'SCAN ' + run.checkout.scans + '/7 ·Bleib in der Zone';
    }
    ui.mute.textContent = muted ? 'SOUND AN' : 'SOUND AUS';
  }

  function makeTip() {
    const choices = [
      { id: 'quiet', label: 'Leiser Warenkorb', clue: 'Der Aushang meint: „Der Wagen, den niemand hört.“' },
      { id: 'heart', label: 'Zusätzliches Herz', clue: 'Der Aushang meint: „Mehr Herz für die Nacht.“' },
      { id: 'speed', label: 'Energydrink-Start', clue: 'Der Aushang meint: „Der Kunde mit Tempo.“' }
    ];
    const correct = choices[Math.floor(Math.random() * choices.length)];
    return { correct: correct.id, question: 'NACHT-TIPP · ' + correct.clue, options: L.shuffled(choices, Math.random) };
  }

  function showTip() {
    tip = makeTip();
    ui.tipQuestion.textContent = tip.question;
    ui.tipOptions.innerHTML = '';
    tip.options.forEach(function (option, index) {
      const button = document.createElement('button');
      button.className = 'tip-option';
      button.innerHTML = '<span>' + (index + 1) + '</span>' + option.label;
      button.addEventListener('click', function () { chooseTip(option.id); });
      ui.tipOptions.appendChild(button);
    });
    showScreen('tip');
  }

  function chooseTip(id) {
    if (run.mode !== 'tip' || !tip) return;
    initAudio();
    const player = run.player;
    if (id === tip.correct) {
      if (id === 'quiet') player.soapTimer = 600;
      if (id === 'heart') {
        player.maxHp += 1;
        player.hp += 1;
      }
      if (id === 'speed') player.energyTimer = 600;
      showToast('Richtig getippt. Der Buffet ist dein.', 'good');
      sound('tip');
      burst(player.x, player.y, '#b8f28b', 20, 2);
    } else {
      L.addNoise(run, 65);
      run.enemies.forEach(function (enemy) { enemy.state = 'chase'; enemy.think = 0; });
      showToast('Falsch getippt. Der Hausmeister hat gehört.', 'bad');
      sound('hurt');
      screenShake(8);
    }
    run.mode = 'playing';
    showScreen(null);
    updateHUD();
  }

  function startNewRun() {
    initAudio();
    run = L.createRun(Date.now() + Math.floor(Math.random() * 100000));
    run.player.firstScanQuiet = meta.loyalty >= 5;
    particles = [];
    floaters = [];
    rings = [];
    hitstop = 0;
    shake = 0;
    flash = 0;
    outroClock = 0;
    showTip();
    updateHUD();
  }

  function togglePause() {
    if (run.mode === 'playing') {
      run.mode = 'paused';
      keys.clear();
      showScreen('pause');
    } else if (run.mode === 'paused') {
      run.mode = 'playing';
      showScreen(null);
      lastTime = performance.now();
    }
  }

  function updateMouse(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (event.clientX - rect.left) * (WIDTH / rect.width);
    mouse.y = (event.clientY - rect.top) * (HEIGHT / rect.height);
  }

  canvas.addEventListener('mousemove', updateMouse);
  canvas.addEventListener('mousedown', function (event) {
    if (event.button !== 0 || run.mode !== 'playing') return;
    updateMouse(event);
    initAudio();
    const target = screenToWorld(mouse.x, mouse.y);
    const result = L.throwCan(run, target.x, target.y);
    if (!result.ok) {
      showToast(result.reason, 'bad');
      return;
    }
    sound('throw');
    burst(run.player.x, run.player.y, '#f6c85f', 4, 0.8);
  });
  canvas.addEventListener('contextmenu', function (event) { event.preventDefault(); });

  window.addEventListener('keydown', function (event) {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(key) >= 0) event.preventDefault();
    if (key === 'escape') {
      togglePause();
      return;
    }
    if (run.mode === 'title' && (key === 'enter' || key === ' ')) {
      startNewRun();
      return;
    }
    if ((run.mode === 'won' || run.mode === 'dead') && (key === 'r' || key === 'enter')) {
      startNewRun();
      return;
    }
    if (run.mode === 'tip' && ['1', '2', '3'].indexOf(key) >= 0 && tip) {
      chooseTip(tip.options[Number(key) - 1].id);
      return;
    }
    if (run.mode !== 'playing') return;
    keys.add(key);
    if (key === 'e') tryCheckout();
    if (key === '1') useProduct('pizza');
    if (key === '2') useProduct('energy');
    if (key === '3') useProduct('tea');
    if (key === '4') useProduct('soap');
    if (key === 'shift') dash();
  });
  window.addEventListener('keyup', function (event) {
    keys.delete(event.key.toLowerCase());
  });
  window.addEventListener('blur', function () {
    keys.clear();
    if (run.mode === 'playing') togglePause();
  });

  document.getElementById('startButton').addEventListener('click', startNewRun);
  document.getElementById('resumeButton').addEventListener('click', togglePause);
  document.getElementById('pauseRestartButton').addEventListener('click', startNewRun);
  document.getElementById('endRestartButton').addEventListener('click', startNewRun);
  ui.mute.addEventListener('click', function () {
    muted = !muted;
    updateHUD();
  });

  function loop(now) {
    const dt = Math.min(0.034, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    update(dt);
    render();
    hudClock -= dt;
    if (hudClock <= 0) {
      updateHUD();
      hudClock = 0.08;
    }
    requestAnimationFrame(loop);
  }

  window.__supermarkt = {
    getRun: function () { return run; },
    startNewRun,
    chooseTip,
    tryCheckout,
    getMeta: function () { return meta; }
  };

  showScreen('title');
  updateHUD();
  requestAnimationFrame(loop);
})();
