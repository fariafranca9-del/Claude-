export function createHud(root) {
  if (!root || typeof root.appendChild !== "function") {
    throw new TypeError("createHud requires a DOM root element");
  }

  const style = document.createElement("style");
  style.textContent = `
    .miami-hud {
      --hud-ink: #f5f7f8;
      --hud-muted: rgba(224, 232, 235, .7);
      --hud-cyan: #67e8e2;
      --hud-pink: #ff6d9d;
      --hud-panel: rgba(8, 17, 26, .72);
      position: absolute;
      inset: 0;
      z-index: 20;
      overflow: hidden;
      color: var(--hud-ink);
      font: 500 12px/1.35 Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      letter-spacing: .045em;
      pointer-events: none;
      user-select: none;
      -webkit-font-smoothing: antialiased;
    }
    .miami-hud *, .miami-hud *::before, .miami-hud *::after { box-sizing: border-box; }
    .miami-hud__top {
      position: absolute;
      top: clamp(14px, 3vh, 30px);
      left: 50%;
      display: flex;
      align-items: center;
      gap: 12px;
      transform: translateX(-50%);
      white-space: nowrap;
    }
    .miami-hud__compass {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 154px;
      padding: 8px 13px;
      border: 1px solid rgba(255,255,255,.13);
      border-radius: 999px;
      background: var(--hud-panel);
      box-shadow: 0 6px 24px rgba(0,0,0,.2);
      backdrop-filter: blur(12px);
    }
    .miami-hud__needle { color: var(--hud-pink); font-size: 15px; }
    .miami-hud__direction { color: var(--hud-cyan); font-weight: 800; letter-spacing: .12em; }
    .miami-hud__bearing { color: var(--hud-muted); font-variant-numeric: tabular-nums; }
    .miami-hud__conditions {
      padding: 8px 12px;
      border: 1px solid rgba(255,255,255,.1);
      border-radius: 999px;
      background: var(--hud-panel);
      color: var(--hud-muted);
      backdrop-filter: blur(12px);
    }
    .miami-hud__conditions strong { color: var(--hud-ink); font-weight: 650; }
    .miami-hud__left {
      position: absolute;
      top: clamp(18px, 7vh, 64px);
      left: clamp(16px, 3vw, 42px);
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 10px;
      max-width: min(360px, 44vw);
    }
    .miami-hud__wanted {
      display: flex;
      gap: 4px;
      padding: 7px 10px;
      border: 1px solid rgba(255,255,255,.1);
      border-radius: 8px;
      background: rgba(8,17,26,.58);
    }
    .miami-hud__star { color: rgba(255,255,255,.25); font-size: 16px; line-height: 1; }
    .miami-hud__star.is-active { color: #ffd166; text-shadow: 0 0 10px rgba(255,209,102,.6); }
    .miami-hud__location {
      display: grid;
      gap: 2px;
      padding-left: 11px;
      border-left: 2px solid var(--hud-cyan);
      text-shadow: 0 2px 8px rgba(0,0,0,.6);
    }
    .miami-hud__eyebrow { color: var(--hud-cyan); font-size: 9px; font-weight: 800; letter-spacing: .19em; text-transform: uppercase; }
    .miami-hud__district { font-size: 15px; font-weight: 700; letter-spacing: .07em; text-transform: uppercase; }
    .miami-hud__objective {
      position: absolute;
      top: clamp(92px, 18vh, 155px);
      left: 50%;
      width: max-content;
      max-width: min(440px, 84vw);
      padding: 11px 17px 12px;
      border: 1px solid rgba(103,232,226,.34);
      border-radius: 5px;
      background: linear-gradient(100deg, rgba(7,18,27,.82), rgba(7,18,27,.46));
      box-shadow: 0 8px 26px rgba(0,0,0,.2);
      text-align: center;
      text-shadow: 0 1px 5px rgba(0,0,0,.8);
      transform: translateX(-50%);
      backdrop-filter: blur(8px);
    }
    .miami-hud__objective-label { display: block; margin-bottom: 3px; color: var(--hud-cyan); font-size: 9px; font-weight: 800; letter-spacing: .2em; text-transform: uppercase; }
    .miami-hud__objective-text { font-size: 13px; font-weight: 650; letter-spacing: .025em; }
    .miami-hud__vehicle {
      position: absolute;
      right: clamp(20px, 3.2vw, 48px);
      bottom: clamp(25px, 5vh, 48px);
      display: flex;
      align-items: flex-end;
      gap: 9px;
      min-width: 138px;
      padding: 10px 13px;
      border: 1px solid rgba(255,255,255,.13);
      border-radius: 8px;
      background: var(--hud-panel);
      box-shadow: 0 8px 26px rgba(0,0,0,.22);
      backdrop-filter: blur(12px);
    }
    .miami-hud__speed { font-size: 31px; font-weight: 750; line-height: .95; letter-spacing: -.06em; font-variant-numeric: tabular-nums; }
    .miami-hud__speed-unit { padding-bottom: 2px; color: var(--hud-muted); font-size: 9px; letter-spacing: .12em; }
    .miami-hud__vehicle-state { align-self: center; margin-left: auto; color: var(--hud-cyan); font-size: 9px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; }
    .miami-hud__map-wrap {
      position: absolute;
      right: clamp(16px, 2.5vw, 36px);
      bottom: clamp(96px, 15vh, 138px);
      width: clamp(140px, 19vw, 205px);
      aspect-ratio: 1;
      overflow: hidden;
      border: 1px solid rgba(255,255,255,.32);
      border-radius: 50%;
      background: rgba(6,16,24,.82);
      box-shadow: 0 8px 28px rgba(0,0,0,.3), 0 0 0 5px rgba(7,18,27,.27);
    }
    .miami-hud__map { display: block; width: 100%; height: 100%; }
    .miami-hud__map-label {
      position: absolute;
      top: 10px;
      left: 50%;
      color: rgba(245,247,248,.72);
      font-size: 8px;
      font-weight: 800;
      letter-spacing: .2em;
      text-shadow: 0 1px 4px #07121b;
      transform: translateX(-50%);
    }
    .miami-hud__attribution {
      position: absolute;
      right: clamp(16px, 2.5vw, 36px);
      bottom: clamp(78px, 14vh, 124px);
      color: rgba(235, 244, 241, .67);
      font-size: 8px;
      letter-spacing: .03em;
      text-shadow: 0 1px 5px rgba(0,0,0,.8);
    }
    .miami-hud__hints {
      position: absolute;
      bottom: clamp(22px, 4vh, 38px);
      left: clamp(16px, 3vw, 42px);
      display: flex;
      gap: 11px;
      color: rgba(245,247,248,.76);
      font-size: 10px;
      text-shadow: 0 1px 5px rgba(0,0,0,.8);
    }
    .miami-hud__hint-key {
      display: inline-block;
      min-width: 19px;
      margin-right: 4px;
      padding: 2px 4px;
      border: 1px solid rgba(255,255,255,.3);
      border-radius: 3px;
      color: var(--hud-ink);
      font-size: 9px;
      text-align: center;
    }
    .miami-hud__message {
      position: absolute;
      top: 54%;
      left: 50%;
      max-width: 84vw;
      padding: 11px 19px;
      border: 1px solid rgba(255,109,157,.55);
      border-radius: 4px;
      background: rgba(13,17,27,.88);
      color: #fff;
      font-size: 13px;
      font-weight: 700;
      letter-spacing: .08em;
      text-align: center;
      text-shadow: 0 0 12px rgba(255,109,157,.45);
      opacity: 0;
      transform: translate(-50%, 8px);
      transition: opacity .2s ease, transform .2s ease;
    }
    .miami-hud__message.is-visible { opacity: 1; transform: translate(-50%, 0); }
    @media (max-width: 620px) {
      .miami-hud__top { top: 12px; gap: 6px; }
      .miami-hud__compass { min-width: 0; gap: 6px; padding: 7px 10px; }
      .miami-hud__conditions { padding: 7px 9px; font-size: 10px; }
      .miami-hud__left { top: 64px; left: 14px; gap: 7px; max-width: 46vw; }
      .miami-hud__district { font-size: 12px; }
      .miami-hud__map-wrap { right: 12px; bottom: 93px; width: clamp(128px, 35vw, 166px); }
      .miami-hud__vehicle { right: 13px; bottom: 20px; min-width: 124px; }
      .miami-hud__hints { left: 13px; bottom: 21px; display: grid; gap: 5px; font-size: 9px; }
      .miami-hud__objective { top: 21vh; }
    }
    @media (max-width: 380px) {
      .miami-hud__conditions { display: none; }
      .miami-hud__compass { min-width: 145px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .miami-hud__message { transition: none; }
    }
  `;

  const hud = document.createElement("div");
  hud.className = "miami-hud";
  hud.innerHTML = `
    <div class="miami-hud__top">
      <div class="miami-hud__compass" aria-label="Compass">
        <span class="miami-hud__needle" aria-hidden="true">◆</span>
        <span class="miami-hud__direction">N</span>
        <span class="miami-hud__bearing">000°</span>
      </div>
      <div class="miami-hud__conditions"><strong class="miami-hud__clock">21:34</strong><span> &nbsp;·&nbsp; </span><span class="miami-hud__weather">CLEAR</span></div>
    </div>
    <div class="miami-hud__left">
      <div class="miami-hud__wanted" aria-label="Wanted level"></div>
      <div class="miami-hud__location"><span class="miami-hud__eyebrow">Now entering</span><span class="miami-hud__district">Downtown Miami</span></div>
    </div>
    <div class="miami-hud__objective"><span class="miami-hud__objective-label">Current objective</span><span class="miami-hud__objective-text">Explore the city</span></div>
    <div class="miami-hud__map-wrap" aria-label="Minimap">
      <canvas class="miami-hud__map"></canvas><span class="miami-hud__map-label">MIAMI</span>
    </div>
    <span class="miami-hud__attribution">Map data © OpenStreetMap contributors</span>
    <div class="miami-hud__vehicle">
      <span class="miami-hud__speed">0</span><span class="miami-hud__speed-unit">MPH</span>
      <span class="miami-hud__vehicle-state">ON FOOT</span>
    </div>
    <div class="miami-hud__hints">
      <span><b class="miami-hud__hint-key">WASD</b> MOVE</span>
      <span><b class="miami-hud__hint-key">E</b> ENTER / EXIT</span>
      <span><b class="miami-hud__hint-key">B</b> BOAT</span>
      <span><b class="miami-hud__hint-key">F</b> SWIM</span>
      <span><b class="miami-hud__hint-key">I</b> STORE</span>
      <span><b class="miami-hud__hint-key">H</b> START A CHASE</span>
    </div>
    <div class="miami-hud__message" role="status" aria-live="polite"></div>
  `;
  root.appendChild(style);
  root.appendChild(hud);

  const $ = (selector) => hud.querySelector(selector);
  const canvas = $(".miami-hud__map");
  const context = canvas.getContext("2d");
  const starNodes = [];
  for (let i = 0; i < 5; i += 1) {
    const star = document.createElement("span");
    star.className = "miami-hud__star";
    star.textContent = "★";
    starNodes.push(star);
    $(".miami-hud__wanted").appendChild(star);
  }

  let messageTimer = null;
  let disposed = false;
  let resizeObserver = null;
  const resizeCanvas = () => {
    if (disposed || !canvas.isConnected) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(rect.width * ratio));
    const height = Math.max(1, Math.round(rect.height * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  };
  if (typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(resizeCanvas);
    resizeObserver.observe(canvas);
  } else {
    window.addEventListener("resize", resizeCanvas);
  }

  const number = (value, fallback = 0) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  };
  const point = (value) => {
    if (Array.isArray(value)) return { x: number(value[0]), y: number(value[1]) };
    if (value && typeof value === "object") {
      return {
        x: number(value.x ?? value.lon ?? value.longitude),
        y: number(value.y ?? value.z ?? value.lat ?? value.latitude),
      };
    }
    return null;
  };
  const pointsFrom = (road) => {
    const list = Array.isArray(road)
      ? road
      : road && (road.points || road.path || road.coordinates || road.coords);
    if (Array.isArray(list)) return list.map(point).filter(Boolean);
    const start = point(road && (road.start || road.from));
    const end = point(road && (road.end || road.to));
    return start && end ? [start, end] : [];
  };

  function drawMap(map = {}) {
    resizeCanvas();
    if (!context) return;
    const width = canvas.width;
    const height = canvas.height;
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const size = Math.min(width, height);
    const center = size / 2;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, width, height);
    context.fillStyle = "#10232b";
    context.fillRect(0, 0, width, height);

    const roads = Array.isArray(map.roads) ? map.roads : [];
    const player = point(map.player) || { x: 0, y: 0 };
    const police = Array.isArray(map.police) ? map.police : [];
    const bounds = map.bounds;
    const hasBounds = bounds && ["minX", "maxX", "minY", "maxY"].every((key) => Number.isFinite(Number(bounds[key])));
    const allPoints = hasBounds ? [] : roads.flatMap(pointsFrom);
    const range = hasBounds
      ? Math.max(number(bounds.maxX) - number(bounds.minX), number(bounds.maxY) - number(bounds.minY), 1)
      : Math.max(1, ...allPoints.map((p) => Math.max(Math.abs(p.x - player.x), Math.abs(p.y - player.y))));
    const suppliedScale = number(map.scale ?? map.zoom, 0);
    const scale = hasBounds
      ? (size * .82) / range
      : suppliedScale > 0
        ? suppliedScale * ratio
        : (size * .82) / Math.max(range * 2.25, 1);
    const project = (p) => {
      if (hasBounds) {
        const xRange = Math.max(1, number(bounds.maxX) - number(bounds.minX));
        const yRange = Math.max(1, number(bounds.maxY) - number(bounds.minY));
        return {
          x: (number(p.x) - number(bounds.minX)) / xRange * size,
          y: size - (number(p.y) - number(bounds.minY)) / yRange * size,
        };
      }
      return { x: center + (p.x - player.x) * scale, y: center - (p.y - player.y) * scale };
    };

    context.save();
    context.beginPath();
    context.arc(center, center, size / 2, 0, Math.PI * 2);
    context.clip();
    context.strokeStyle = "rgba(77, 116, 121, .38)";
    context.lineWidth = Math.max(1, ratio * 1.1);
    context.setLineDash([ratio * 3, ratio * 4]);
    context.beginPath();
    context.moveTo(center, 0);
    context.lineTo(center, size);
    context.moveTo(0, center);
    context.lineTo(size, center);
    context.stroke();
    context.setLineDash([]);

    roads.forEach((road) => {
      const path = pointsFrom(road);
      if (path.length < 2) return;
      const isHighway = road && !Array.isArray(road) && (road.type === "highway" || road.type === "major" || road.major);
      context.beginPath();
      path.forEach((p, index) => {
        const projected = project(p);
        if (index === 0) context.moveTo(projected.x, projected.y);
        else context.lineTo(projected.x, projected.y);
      });
      context.strokeStyle = isHighway ? "rgba(255, 166, 112, .82)" : "rgba(193, 214, 205, .64)";
      context.lineWidth = (isHighway ? 2.3 : 1.25) * ratio;
      context.lineCap = "round";
      context.lineJoin = "round";
      context.stroke();
    });

    police.forEach((unit) => {
      const p = point(unit && (unit.position || unit)) || point(unit);
      if (!p) return;
      const projected = project(p);
      const radius = 4 * ratio;
      context.beginPath();
      context.arc(projected.x, projected.y, radius * 2.2, 0, Math.PI * 2);
      context.fillStyle = "rgba(255, 73, 113, .2)";
      context.fill();
      context.beginPath();
      context.arc(projected.x, projected.y, radius, 0, Math.PI * 2);
      context.fillStyle = "#ff557a";
      context.fill();
      context.strokeStyle = "rgba(255,255,255,.85)";
      context.lineWidth = ratio;
      context.stroke();
    });

    const playerScreen = hasBounds ? project(player) : { x: center, y: center };
    context.save();
    context.translate(playerScreen.x, playerScreen.y);
    const heading = number(map.heading ?? map.player?.heading, 0);
    context.rotate(-heading * Math.PI / 180);
    context.beginPath();
    context.moveTo(0, -8 * ratio);
    context.lineTo(5.5 * ratio, 6 * ratio);
    context.lineTo(0, 3.5 * ratio);
    context.lineTo(-5.5 * ratio, 6 * ratio);
    context.closePath();
    context.fillStyle = "#67e8e2";
    context.shadowColor = "rgba(103,232,226,.75)";
    context.shadowBlur = 7 * ratio;
    context.fill();
    context.restore();
    context.restore();
  }

  function update(state = {}) {
    if (disposed) return;
    const wanted = Math.max(0, Math.min(5, Math.floor(number(state.wanted))));
    starNodes.forEach((star, index) => star.classList.toggle("is-active", index < wanted));

    const speed = Math.max(0, Math.round(Math.abs(number(state.speed))));
    $(".miami-hud__speed").textContent = String(speed);
    $(".miami-hud__vehicle-state").textContent = state.vehicleLabel || (state.inVehicle ? "DRIVING" : "ON FOOT");
    $(".miami-hud__clock").textContent = state.clock == null ? "21:34" : String(state.clock);
    $(".miami-hud__weather").textContent = state.weather == null ? "CLEAR" : String(state.weather).toUpperCase();
    $(".miami-hud__district").textContent = state.district == null ? "Downtown Miami" : String(state.district);
    $(".miami-hud__objective-text").textContent = state.objective == null || state.objective === "" ? "Explore the city" : String(state.objective);
    $(".miami-hud__attribution").textContent = state.mapSource === "offline"
      ? "Offline city layout · OSM attribution applies to live data"
      : "Map data © OpenStreetMap contributors";

    const heading = number(state.heading ?? state.map?.heading, 0);
    const bearing = ((Math.round(heading) % 360) + 360) % 360;
    const directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    $(".miami-hud__direction").textContent = directions[Math.round(bearing / 45) % 8];
    $(".miami-hud__bearing").textContent = `${String(bearing).padStart(3, "0")}°`;
    $(".miami-hud__needle").style.transform = `rotate(${bearing}deg)`;
    drawMap(state.map || {});
  }

  function showMessage(text, duration = 3500) {
    if (disposed) return;
    const message = $(".miami-hud__message");
    message.textContent = String(text ?? "");
    message.classList.add("is-visible");
    if (messageTimer !== null) window.clearTimeout(messageTimer);
    messageTimer = window.setTimeout(() => {
      message.classList.remove("is-visible");
      messageTimer = null;
    }, Math.max(0, number(duration, 3500)));
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (messageTimer !== null) window.clearTimeout(messageTimer);
    if (resizeObserver) resizeObserver.disconnect();
    else window.removeEventListener("resize", resizeCanvas);
    hud.remove();
    style.remove();
  }

  update({});
  return { update, showMessage, dispose };
}
