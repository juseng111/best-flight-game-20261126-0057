// hud.js — SkyCourier's instruments: the DOM heads-up display and the
// little attitude indicator drawn on a 2D canvas. Everything here is lit
// and glowing so the panel reads as flown, not drawn.

export function makeHud(document) {
  const el = (id) => document.getElementById(id);
  const refs = {
    altitude: el('hud-alt'),
    speed: el('hud-speed'),
    heading: el('hud-heading'),
    throttle: el('hud-throttle'),
    throttleBar: el('hud-throttle-bar'),
    fuel: el('hud-fuel'),
    fuelBar: el('hud-fuel-bar'),
    score: el('hud-score'),
    hull: el('hud-hull'),
    mission: el('hud-mission'),
    objective: el('hud-objective'),
    compass: el('hud-compass'),
    message: el('hud-message'),
    attitude: el('hud-attitude'),
    vsi: el('hud-vsi'),
    distance: el('hud-distance'),
  };
  const actx = refs.attitude.getContext('2d');
  let messageTimer = 0;
  let lastVy = null;

  function compassText(heading) {
    // Heading in degrees, 0 = north; a 16-point compass rose label.
    const deg = ((Math.round((-heading * 180) / Math.PI) % 360) + 360) % 360;
    const points = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    const label = points[Math.round(deg / 22.5) % 16];
    return { deg, label };
  }

  function drawAttitude(roll, pitch) {
    // Artificial horizon: a sky/ground disc that rolls and pitches with
    // the plane, with a fixed amber aircraft mark in the middle.
    const w = refs.attitude.width;
    const h = refs.attitude.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = w / 2 - 2;
    actx.save();
    actx.clearRect(0, 0, w, h);
    actx.beginPath();
    actx.arc(cx, cy, r, 0, Math.PI * 2);
    actx.clip();
    actx.translate(cx, cy);
    actx.rotate(roll);
    const pitchPx = pitch * 46;
    actx.fillStyle = '#3f7fc4';
    actx.fillRect(-r - 4, -r - 4 - pitchPx, (r + 4) * 2, r + 4 + pitchPx);
    actx.fillStyle = '#7a5a34';
    actx.fillRect(-r - 4, -pitchPx, (r + 4) * 2, r + 4 + pitchPx);
    actx.strokeStyle = '#f5f2e8';
    actx.lineWidth = 2;
    actx.beginPath();
    actx.moveTo(-r, -pitchPx);
    actx.lineTo(r, -pitchPx);
    actx.stroke();
    actx.restore();
    // Fixed aircraft symbol.
    actx.strokeStyle = '#ffb347';
    actx.lineWidth = 3;
    actx.beginPath();
    actx.moveTo(cx - 16, cy);
    actx.lineTo(cx + 16, cy);
    actx.moveTo(cx, cy);
    actx.lineTo(cx, cy + 6);
    actx.stroke();
    actx.strokeStyle = '#f5f2e8';
    actx.lineWidth = 1.5;
    actx.beginPath();
    actx.arc(cx, cy, r, 0, Math.PI * 2);
    actx.stroke();
  }

  function drawCompass(heading) {
    // A scrolling tape: marks every 15° of absolute heading slide past a
    // fixed centre needle as the heading changes. Cardinals are letters,
    // every 30° is a number, the rest are ticks.
    const deg = ((-heading * 180) / Math.PI % 360 + 360) % 360;
    const base = Math.floor((deg - 60) / 15) * 15;
    let tape = '';
    for (let k = 0; k <= 8; k++) {
      const h = (base + k * 15 + 360) % 360;
      const off = ((h - deg + 540) % 360) - 180;
      const mark = h % 90 === 0 ? ['N', 'E', 'S', 'W'][Math.floor(h / 90) % 4] : h % 30 === 0 ? String(h) : '·';
      tape += (Math.abs(off) < 8 ? '[' + mark + ']' : ' ' + mark + ' ') + ' ';
    }
    refs.compass.textContent = tape;
  }

  function showMessage(text, seconds) {
    refs.message.textContent = text;
    refs.message.classList.add('show');
    messageTimer = seconds;
  }

  function update(state, mission, dt) {
    const alt = Math.max(0, Math.round(state.y - 0));
    const agl = Math.max(0, Math.round(state.y - mission.groundHeight));
    const speedKnots = Math.round(state.speed * 1.944);
    const { deg, label } = compassText(state.heading);
    refs.altitude.textContent = String(alt).padStart(4, '0') + ' m';
    refs.speed.textContent = String(speedKnots).padStart(3, '0') + ' kt';
    refs.heading.textContent = String(deg).padStart(3, '0') + '° ' + label;
    refs.throttle.textContent = Math.round(state.throttle * 100) + '%';
    refs.throttleBar.style.width = Math.round(state.throttle * 100) + '%';
    refs.fuel.textContent = Math.round(mission.fuel) + '%';
    refs.fuelBar.style.width = Math.max(0, Math.round(mission.fuel)) + '%';
    refs.fuelBar.classList.toggle('low', mission.fuel < 25);
    refs.score.textContent = String(mission.score).padStart(5, '0');
    refs.hull.textContent = '✦'.repeat(mission.hull) + '✧'.repeat(Math.max(0, 3 - mission.hull));
    refs.mission.textContent = mission.name;
    refs.objective.textContent = mission.objective;
    const vsi = lastVy === null ? 0 : (state.y - lastVy) / Math.max(dt, 0.001);
    lastVy = state.y;
    refs.vsi.textContent = (vsi >= 0 ? '+' : '') + vsi.toFixed(1) + ' m/s';
    refs.distance.textContent = mission.targetDistance != null
      ? 'NEXT ' + Math.round(mission.targetDistance) + ' m · AGL ' + agl + ' m'
      : 'AGL ' + agl + ' m';
    drawAttitude(state.roll, state.pitch);
    drawCompass(state.heading);
    if (messageTimer > 0) {
      messageTimer -= dt;
      if (messageTimer <= 0) refs.message.classList.remove('show');
    }
  }

  return { update, showMessage };
}
