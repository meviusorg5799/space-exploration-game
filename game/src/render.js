// The renderer: everything the eye sees — deep-space sky, planets and sites,
// the ship, the HUD (fuel, hull, credits, discovery log), and every screen.
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, VIEW } from './config.js';

export { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN };

const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';
const MONO = '"Courier New", ui-monospace, monospace';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const pulses = []; // expanding scan rings: { x, y, r, alpha }
  let hitFlash = 0;
  let nebula = null; // offscreen nebula wash, rebuilt per sector
  let nebulaSector = -1;
  let labelsOn = true; // site name tags: off on the title screen, where they would fight the title text

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = VIEW.width * dpr;
    canvas.height = VIEW.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  function buildNebula(world) {
    nebula = document.createElement('canvas');
    nebula.width = VIEW.width;
    nebula.height = VIEW.height;
    const nctx = nebula.getContext('2d');
    const colors = world.def.palette.nebula;
    for (let i = 0; i < 7; i += 1) {
      const x = world.rng() * VIEW.width;
      const y = world.rng() * VIEW.height;
      const r = 180 + world.rng() * 320;
      const grad = nctx.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, colors[i % colors.length] + '55');
      grad.addColorStop(1, 'transparent');
      nctx.fillStyle = grad;
      nctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    nebulaSector = world.sectorIndex;
  }

  function camera(world) {
    const ship = world.ship;
    const w = world.def.world.width;
    const h = world.def.world.height;
    let cx = ship.x - VIEW.width / 2;
    let cy = ship.y - VIEW.height / 2;
    cx = w <= VIEW.width ? (w - VIEW.width) / 2 : Math.max(0, Math.min(w - VIEW.width, cx));
    cy = h <= VIEW.height ? (h - VIEW.height) / 2 : Math.max(0, Math.min(h - VIEW.height, cy));
    return { x: cx, y: cy };
  }

  function drawBackground(world, cam) {
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    grad.addColorStop(0, '#070b1d');
    grad.addColorStop(0.55, '#050914');
    grad.addColorStop(1, '#0a0618');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    if (nebulaSector !== world.sectorIndex) buildNebula(world);
    ctx.drawImage(nebula, 0, 0);
    // Starfield with two parallax layers.
    for (const s of world.stars) {
      const px = s.x * s.layer - cam.x * s.layer;
      const py = s.y * s.layer - cam.y * s.layer;
      const sx = ((px % VIEW.width) + VIEW.width) % VIEW.width;
      const sy = ((py % VIEW.height) + VIEW.height) % VIEW.height;
      const tw = 0.55 + 0.45 * Math.sin(world.time * 1.5 + s.twinkle);
      ctx.globalAlpha = tw * (s.layer === 0.3 ? 0.5 : 0.95);
      ctx.fillStyle = '#dfe9ff';
      ctx.fillRect(sx, sy, s.size, s.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawStar(world, cam) {
    const star = world.star;
    const x = star.x - cam.x;
    const y = star.y - cam.y;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, star.radius * 4);
    const flaring = world.flare.phase === 'active';
    glow.addColorStop(0, flaring ? 'rgba(255, 220, 120, 0.85)' : 'rgba(255, 190, 90, 0.7)');
    glow.addColorStop(0.35, 'rgba(255, 140, 60, 0.25)');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, star.radius * 4, 0, Math.PI * 2);
    ctx.fill();
    const body = ctx.createRadialGradient(x - 12, y - 12, 4, x, y, star.radius);
    body.addColorStop(0, '#fff6d8');
    body.addColorStop(0.5, '#ffb347');
    body.addColorStop(1, '#e25822');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, star.radius, 0, Math.PI * 2);
    ctx.fill();
    if (world.flare.phase === 'warning' || flaring) {
      ctx.strokeStyle = flaring ? 'rgba(255, 80, 40, 0.8)' : 'rgba(255, 200, 80, 0.7)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(x, y, world.flare.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = '#ffd9a0';
    ctx.font = `600 13px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(star.name, x, y + star.radius + 20);
  }

  function drawPlanet(site, cam) {
    const x = site.x - cam.x;
    const y = site.y - cam.y;
    if (site.ring) {
      ctx.strokeStyle = 'rgba(200, 220, 255, 0.45)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(x, y, site.radius * 1.7, site.radius * 0.45, -0.4, 0, Math.PI * 2);
      ctx.stroke();
    }
    const grad = ctx.createRadialGradient(x - site.radius * 0.4, y - site.radius * 0.4, site.radius * 0.1, x, y, site.radius);
    grad.addColorStop(0, `hsl(${site.hue}, 70%, 62%)`);
    grad.addColorStop(0.6, `hsl(${site.hue}, 60%, 38%)`);
    grad.addColorStop(1, `hsl(${site.hue}, 65%, 18%)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, site.radius, 0, Math.PI * 2);
    ctx.fill();
    // Surface bands.
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = `hsl(${site.hue}, 55%, 75%)`;
    ctx.beginPath();
    ctx.ellipse(x, y - site.radius * 0.35, site.radius * 0.85, site.radius * 0.18, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x, y + site.radius * 0.3, site.radius * 0.7, site.radius * 0.14, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (!site.discovered) {
      if (!labelsOn) return;
      ctx.strokeStyle = 'rgba(255, 214, 130, 0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(x, y, site.radius + 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffd682';
      ctx.font = `600 12px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText('? UNCHARTED', x, y + site.radius + 30);
    } else if (labelsOn) {
      label(site, x, y, site.surveyed ? '#8dffb0' : '#8fd0ff');
    }
  }

  function label(site, x, y, color) {
    ctx.fillStyle = color;
    ctx.font = `600 13px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(site.name.toUpperCase(), x, y + site.radius + 20);
  }

  function drawDerelict(site, cam, world) {
    const x = site.x - cam.x;
    const y = site.y - cam.y;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(world.time * 0.3 + site.x) * 0.12);
    ctx.fillStyle = '#5a6274';
    ctx.beginPath();
    ctx.moveTo(-30, -8);
    ctx.lineTo(10, -12);
    ctx.lineTo(30, 0);
    ctx.lineTo(8, 12);
    ctx.lineTo(-28, 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#39415a';
    ctx.fillRect(-22, -16, 14, 8);
    ctx.fillStyle = site.salvaged ? '#3a4a3a' : '#ff5a4a';
    ctx.beginPath();
    ctx.arc(18, -4, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (!site.discovered) {
      if (!labelsOn) return;
      ctx.strokeStyle = 'rgba(255, 214, 130, 0.85)';
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(x, y, site.radius + 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (labelsOn) {
      label(site, x, y, site.salvaged ? '#8dffb0' : '#ffb08a');
    }
  }

  function drawAnomaly(site, cam, world) {
    const x = site.x - cam.x;
    const y = site.y - cam.y;
    const pulse = 1 + 0.12 * Math.sin(world.time * 2 + site.phase);
    for (let i = 3; i >= 1; i -= 1) {
      ctx.strokeStyle = `rgba(190, 140, 255, ${0.55 - i * 0.13})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, site.radius * pulse * (i / 3), world.time + i, world.time + i + Math.PI * 1.5);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(220, 190, 255, 0.9)';
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
    if (!site.discovered) {
      if (!labelsOn) return;
      ctx.fillStyle = '#d9b8ff';
      ctx.font = `600 12px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText('? ANOMALY', x, y + site.radius + 30);
    } else if (labelsOn) {
      label(site, x, y, '#d9b8ff');
    }
  }

  function drawDepot(site, cam) {
    const x = site.x - cam.x;
    const y = site.y - cam.y;
    ctx.fillStyle = '#2a3a55';
    ctx.fillRect(x - 26, y - 18, 52, 36);
    ctx.fillStyle = '#3f5a86';
    ctx.fillRect(x - 26, y - 18, 52, 8);
    ctx.fillStyle = '#ffd24a';
    ctx.font = `700 15px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText('FUEL', x, y + 5);
    ctx.fillStyle = '#7ee787';
    ctx.fillRect(x - 20, y + 12, 40, 3);
    if (labelsOn) label(site, x, y, '#ffd24a');
  }

  function drawStation(site, cam, world) {
    const x = site.x - cam.x;
    const y = site.y - cam.y;
    ctx.strokeStyle = '#8fa8c8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#22314d';
    ctx.beginPath();
    ctx.arc(x, y, 18, 0, Math.PI * 2);
    ctx.fill();
    const blink = Math.sin(world.time * 3) > 0;
    ctx.fillStyle = blink ? '#ff6b6b' : '#7ee787';
    ctx.beginPath();
    ctx.arc(x, y - 26, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8fd0ff';
    ctx.font = `700 13px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText('REPAIR', x, y + 5);
    if (labelsOn) label(site, x, y, '#8fd0ff');
  }

  function drawGate(gate, cam, world) {
    const x = gate.x - cam.x;
    const y = gate.y - cam.y;
    const active = gate.active;
    ctx.strokeStyle = active ? '#7ee787' : '#5a6a85';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x, y, gate.radius, 0, Math.PI * 2);
    ctx.stroke();
    if (active) {
      const swirl = ctx.createRadialGradient(x, y, 0, x, y, gate.radius);
      swirl.addColorStop(0, 'rgba(126, 231, 135, 0.5)');
      swirl.addColorStop(0.7, 'rgba(80, 180, 255, 0.25)');
      swirl.addColorStop(1, 'transparent');
      ctx.fillStyle = swirl;
      ctx.beginPath();
      ctx.arc(x, y, gate.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(126, 231, 135, 0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, gate.radius - 12, world.time * 1.5, world.time * 1.5 + Math.PI * 1.4);
      ctx.stroke();
    }
    if (labelsOn) label(gate, x, y, active ? '#7ee787' : '#9aa8bd');
  }

  function drawAsteroids(world, cam) {
    for (const rock of world.asteroids) {
      const x = rock.x - cam.x;
      const y = rock.y - cam.y;
      if (x < -80 || x > VIEW.width + 80 || y < -80 || y > VIEW.height + 80) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rock.rot);
      ctx.fillStyle = '#6b5a4e';
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        const r = rock.radius * (0.78 + 0.22 * Math.sin(rock.seed * 40 + i * 2.7));
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#4a3f36';
      ctx.beginPath();
      ctx.arc(-rock.radius * 0.25, rock.radius * 0.2, rock.radius * 0.28, 0, Math.PI * 2);
      ctx.fill();
      if (rock.ore) {
        ctx.fillStyle = '#ffd24a';
        ctx.beginPath();
        ctx.arc(rock.radius * 0.35, -rock.radius * 0.3, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawShip(world, cam) {
    const ship = world.ship;
    const x = ship.x - cam.x;
    const y = ship.y - cam.y;
    ctx.save();
    ctx.translate(x, y);
    if (world.time < ship.invulnerableUntil) ctx.globalAlpha = 0.45 + 0.4 * Math.sin(world.time * 20);
    ctx.rotate(ship.angle + Math.PI / 2);
    // Engine flame.
    if (ship.flame > 0.05) {
      const fl = 16 + ship.flame * 18 + Math.random() * 6;
      const grad = ctx.createLinearGradient(0, 10, 0, 10 + fl);
      grad.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
      grad.addColorStop(0.5, 'rgba(255, 120, 40, 0.8)');
      grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-6, 10);
      ctx.lineTo(0, 10 + fl);
      ctx.lineTo(6, 10);
      ctx.closePath();
      ctx.fill();
    }
    // Hull: a sleek dart.
    const hull = ctx.createLinearGradient(0, -18, 0, 12);
    hull.addColorStop(0, '#e8f0ff');
    hull.addColorStop(0.6, '#8fa8c8');
    hull.addColorStop(1, '#4a5a78');
    ctx.fillStyle = hull;
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(11, 10);
    ctx.lineTo(5, 6);
    ctx.lineTo(-5, 6);
    ctx.lineTo(-11, 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.arc(0, -6, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawPulses(cam) {
    for (let i = pulses.length - 1; i >= 0; i -= 1) {
      const p = pulses[i];
      p.r += 900 * (1 / 60);
      p.alpha -= 0.02;
      if (p.alpha <= 0) {
        pulses.splice(i, 1);
        continue;
      }
      ctx.strokeStyle = `rgba(120, 220, 255, ${p.alpha})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x - cam.x, p.y - cam.y, p.r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawWaypoint(world, cam, waypoint) {
    if (!waypoint) return;
    const x = waypoint.x - cam.x;
    const y = waypoint.y - cam.y;
    ctx.strokeStyle = 'rgba(126, 231, 135, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, Math.PI * 2);
    ctx.moveTo(x - 16, y);
    ctx.lineTo(x - 6, y);
    ctx.moveTo(x + 6, y);
    ctx.lineTo(x + 16, y);
    ctx.moveTo(x, y - 16);
    ctx.lineTo(x, y - 6);
    ctx.moveTo(x, y + 6);
    ctx.lineTo(x, y + 16);
    ctx.stroke();
  }

  function bar(x, y, w, h, frac, color, labelText, valueText) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(x - 6, y - 6, w + 12, h + 22);
    ctx.fillStyle = '#1a2438';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
    ctx.fillStyle = '#dfe9ff';
    ctx.font = `700 11px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText(labelText, x, y + h + 13);
    ctx.textAlign = 'right';
    ctx.fillText(valueText, x + w, y + h + 13);
  }

  function drawHud(world, best) {
    // Top bar.
    ctx.fillStyle = 'rgba(4, 8, 20, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, 64);
    ctx.fillStyle = '#dfe9ff';
    ctx.font = `700 17px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('STARLIGHT DRIFT', 16, 24);
    ctx.font = `600 12px ${MONO}`;
    ctx.fillStyle = '#9fb4d8';
    ctx.fillText(world.def.name.toUpperCase(), 16, 44);
    bar(300, 14, 170, 12, world.fuel / 100, world.fuel < 25 ? '#ff5a4a' : '#ffd24a', 'FUEL', `${Math.round(world.fuel)}%`);
    bar(500, 14, 170, 12, world.hull / 100, world.hull < 30 ? '#ff5a4a' : '#7ee787', 'HULL', `${Math.round(world.hull)}%`);
    ctx.fillStyle = '#ffd24a';
    ctx.font = `700 16px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText(`◈ ${world.credits} CR`, 700, 26);
    ctx.fillStyle = '#8fd0ff';
    ctx.font = `600 13px ${MONO}`;
    ctx.fillText(`SITES ${world.discovered}/${world.totalDiscoverable}`, 700, 46);
    ctx.fillStyle = '#9fb4d8';
    ctx.font = `600 12px ${MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(`SCORE ${world.score}   BEST ${best}`, VIEW.width - 16, 26);
    ctx.fillText(`TIME ${Math.floor(world.time / 60)}:${String(Math.floor(world.time % 60)).padStart(2, '0')}`, VIEW.width - 16, 46);

    // Discovery log, right side.
    const lx = VIEW.width - 308;
    const ly = 78;
    ctx.fillStyle = 'rgba(4, 8, 20, 0.66)';
    ctx.fillRect(lx, ly, 292, 26 + world.log.length * 20 + 8);
    ctx.fillStyle = '#8fd0ff';
    ctx.font = `700 12px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('— SHIP LOG —', lx + 10, ly + 18);
    ctx.font = `12px ${MONO}`;
    ctx.save();
    ctx.beginPath();
    ctx.rect(lx, ly, 292, 26 + world.log.length * 20 + 8);
    ctx.clip();
    world.log.forEach((entry, i) => {
      ctx.fillStyle = i === 0 ? '#ffffff' : '#b8c8e8';
      ctx.fillText(entry.text.slice(0, 34), lx + 10, ly + 40 + i * 20);
    });
    ctx.restore();

    // Flare warning banner.
    if (world.flareWarning || world.flare.phase === 'active') {
      const active = world.flare.phase === 'active';
      ctx.fillStyle = active ? 'rgba(160, 20, 10, 0.75)' : 'rgba(160, 110, 10, 0.75)';
      ctx.fillRect(VIEW.width / 2 - 210, 76, 420, 30);
      ctx.fillStyle = '#fff';
      ctx.font = `700 14px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(active ? '⚠ SOLAR FLARE ACTIVE — CLEAR THE STAR ⚠' : '⚠ SOLAR FLARE INCOMING ⚠', VIEW.width / 2, 96);
    }

    // Stranded warning.
    if (world.fuel <= 0 && !world.over) {
      ctx.fillStyle = 'rgba(160, 20, 10, 0.8)';
      ctx.fillRect(VIEW.width / 2 - 190, 112, 380, 28);
      ctx.fillStyle = '#fff';
      ctx.font = `700 13px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(`OUT OF FUEL — DRIFTING (${Math.max(0, Math.ceil(10 - world.stranded))}s)`, VIEW.width / 2, 131);
    }

    // Controls hint, bottom left.
    ctx.fillStyle = 'rgba(4, 8, 20, 0.6)';
    ctx.fillRect(12, VIEW.height - 34, 640, 24);
    ctx.fillStyle = '#9fb4d8';
    ctx.font = `12px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('W thrust · A/D steer · S brake · SPACE scan · F dock · CLICK set nav waypoint · P pause', 20, VIEW.height - 17);

    // Minimap, bottom right.
    const mw = 150;
    const mh = 106;
    const mx = VIEW.width - mw - 12;
    const my = VIEW.height - mh - 12;
    ctx.fillStyle = 'rgba(4, 8, 20, 0.66)';
    ctx.fillRect(mx - 6, my - 6, mw + 12, mh + 12);
    ctx.strokeStyle = '#3a4a6a';
    ctx.strokeRect(mx, my, mw, mh);
    const sx = mw / world.def.world.width;
    const sy = mh / world.def.world.height;
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(mx + world.star.x * sx, my + world.star.y * sy, 4, 0, Math.PI * 2);
    ctx.fill();
    for (const site of world.sites) {
      ctx.fillStyle = site.discovered ? '#8fd0ff' : '#ffd682';
      ctx.beginPath();
      ctx.arc(mx + site.x * sx, my + site.y * sy, site.kind === 'planet' ? 3.5 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = world.gate.active ? '#7ee787' : '#5a6a85';
    ctx.beginPath();
    ctx.arc(mx + world.gate.x * sx, my + world.gate.y * sy, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(mx + world.ship.x * sx, my + world.ship.y * sy, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9fb4d8';
    ctx.font = `600 10px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('CHART', mx, my - 8 + 0);
  }

  function panel(title, lines, accent) {
    ctx.fillStyle = 'rgba(4, 8, 20, 0.82)';
    const w = 560;
    const h = 120 + lines.length * 26;
    ctx.fillRect(VIEW.width / 2 - w / 2, VIEW.height / 2 - h / 2, w, h);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(VIEW.width / 2 - w / 2, VIEW.height / 2 - h / 2, w, h);
    ctx.fillStyle = accent;
    ctx.font = `700 30px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(title, VIEW.width / 2, VIEW.height / 2 - h / 2 + 52);
    ctx.font = `15px ${MONO}`;
    ctx.fillStyle = '#dfe9ff';
    lines.forEach((line, i) => {
      ctx.fillText(line, VIEW.width / 2, VIEW.height / 2 - h / 2 + 96 + i * 26);
    });
  }

  function drawTitle(world, best) {
    ctx.fillStyle = 'rgba(3, 6, 16, 0.45)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd24a';
    ctx.font = `700 64px ${FONT}`;
    ctx.fillText('STARLIGHT DRIFT', VIEW.width / 2, 210);
    ctx.fillStyle = '#8fd0ff';
    ctx.font = `600 20px ${MONO}`;
    ctx.fillText('CHART THE DARK · SALVAGE THE LOST · COME HOME', VIEW.width / 2, 250);
    ctx.fillStyle = '#dfe9ff';
    ctx.font = `16px ${FONT}`;
    ctx.fillText('Pilot your survey ship across three sectors. Scan uncharted planets,', VIEW.width / 2, 310);
    ctx.fillText('salvage derelict ships, dodge asteroid fields and solar flares —', VIEW.width / 2, 336);
    ctx.fillText('and reach the warp gate before your fuel or hull runs out.', VIEW.width / 2, 362);
    ctx.fillStyle = '#7ee787';
    ctx.font = `700 18px ${MONO}`;
    ctx.fillText('W thrust · A/D steer · SPACE scan · F dock · CLICK nav waypoint', VIEW.width / 2, 420);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText('PRESS SPACE OR CLICK TO LAUNCH', VIEW.width / 2, 480);
    if (best > 0) {
      ctx.fillStyle = '#9fb4d8';
      ctx.font = `600 14px ${MONO}`;
      ctx.fillText(`BEST SCORE ${best}`, VIEW.width / 2, 516);
    }
  }

  function draw(screen, world, best, waypoint) {
    labelsOn = screen !== SCREEN_TITLE;
    const cam = camera(world);
    drawBackground(world, cam);
    drawStar(world, cam);
    for (const site of world.sites) {
      if (site.kind === 'planet') drawPlanet(site, cam);
      else if (site.kind === 'derelict') drawDerelict(site, cam, world);
      else if (site.kind === 'anomaly') drawAnomaly(site, cam, world);
      else if (site.kind === 'depot') drawDepot(site, cam);
      else if (site.kind === 'station') drawStation(site, cam, world);
    }
    drawGate(world.gate, cam, world);
    drawAsteroids(world, cam);
    drawShip(world, cam);
    drawPulses(cam);
    if (screen === SCREEN_PLAY) drawWaypoint(world, cam, waypoint);

    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(world, best);
    if (screen === SCREEN_TITLE) drawTitle(world, best);
    if (screen === SCREEN_PAUSED) {
      panel('PAUSED', ['Press P or Space to keep flying.', `Sector ${world.sectorIndex + 1} of 3 — ${world.discovered}/${world.totalDiscoverable} sites charted.`], '#8fd0ff');
    }
    if (screen === SCREEN_OVER) {
      panel('SHIP LOST', [
        `Score ${world.score}   ·   ${world.discovered} sites charted   ·   ${world.credits} cr earned`,
        `Reached ${world.def.name}.`,
        'Press Space or click to fly again.',
      ], '#ff5a4a');
    }
    if (screen === SCREEN_WIN) {
      panel('MISSION COMPLETE', [
        `All three sectors charted — the Drift is mapped.`,
        `Score ${world.score}   ·   ${world.discovered} sites   ·   ${world.credits} cr earned`,
        `Time ${Math.floor(world.time / 60)}:${String(Math.floor(world.time % 60)).padStart(2, '0')}   ·   Press Space to fly again.`,
      ], '#7ee787');
    }
    if (hitFlash > 0) {
      ctx.fillStyle = `rgba(255, 60, 40, ${hitFlash * 0.25})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      hitFlash -= 0.02;
    }
  }

  return {
    draw,
    pulse(x, y) {
      pulses.push({ x, y, r: 10, alpha: 0.9 });
    },
    flash() {
      hitFlash = 1;
    },
    /** Screen → world coordinates, using the live camera for `world`. */
    screenToWorld(sx, sy, world) {
      const cam = camera(world);
      return { x: sx + cam.x, y: sy + cam.y };
    },
  };
}
