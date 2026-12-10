// EARTHFIRST LIVE — THE STAGE (public renderer, 2026-12-10).
//
// The corrected renderer, ported from the private workstation so that the public player
// reproduces a programme exactly as the Founder examined it: real 1:50m coastline geometry
// rasterised into a distance field, thin illuminated grid lines measured in screen pixels,
// a dark surface carrying relief, settlement light gathered along coasts and in inland
// clusters, colourways interpolated while the planet keeps turning, and the established
// orbital and atmospheric geometry.
//
// NOTHING HERE PRESCRIBES A PALETTE OR A PROGRAMME. Every colour, lever, hold, motion and
// closing card arrives from the public feed, so a later session becomes public without this
// file changing and without a website deployment.

import * as THREE from "./three.module.js";

// ---------------------------------------------------------------- the geography
//
// Three quantities are baked into one texture, because the renderer needs them per pixel:
//   R  land     1 inside a continent, 0 over water
//   G  coast    falls off within a few pixels of the coastline
//   B  inland   how far a point is from the sea, used to keep the interior dark
//
// The geometry is Natural Earth 1:50m land and lakes, public domain, simplified to about
// 0.03 degrees and encoded at 1/100 degree.

const WIDTH = 2048;
const HEIGHT = 1024;
const COAST_FALLOFF_PX = 3.4;
const INLAND_REACH_PX = 90;
const WRAPS = [-360, 0, 360];

// Colour develops toward an environment's colourway over a few unhurried seconds, in the
// same loop that turns the planet, so nothing restarts at an environment change.
const COLOUR_EASE_SECONDS = 2.2;

function decodeRing(encoded) {
  const count = parseInt(encoded.slice(0, 4), 36);
  let lon = parseInt(encoded.slice(4, 8), 36) / 100 - 180;
  let lat = parseInt(encoded.slice(8, 12), 36) / 100 - 90;
  const xs = new Float64Array(count);
  const ys = new Float64Array(count);
  xs[0] = lon;
  ys[0] = lat;
  let at = 12;
  for (let i = 1; i < count; i += 1) {
    const zl = parseInt(encoded.slice(at, at + 2), 36);
    const zt = parseInt(encoded.slice(at + 2, at + 4), 36);
    at += 4;
    lon += (zl % 2 ? -(zl + 1) / 2 : zl / 2) / 100;
    lat += (zt % 2 ? -(zt + 1) / 2 : zt / 2) / 100;
    xs[i] = lon;
    ys[i] = lat;
  }
  return { xs, ys };
}

// Longitudes are unwrapped continuously in the data, so a ring is drawn at three offsets
// and the copy that falls inside the map is the one that lands.
function trace(ctx, ring, shift) {
  const { xs, ys } = ring;
  ctx.beginPath();
  for (let i = 0; i < xs.length; i += 1) {
    const x = ((xs[i] + shift + 180) / 360) * WIDTH;
    const y = ((90 - ys[i]) / 180) * HEIGHT;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

function buildEarthMask(geometry) {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.fillStyle = "#ffffff";
  geometry.land.forEach((encoded) => {
    const ring = decodeRing(encoded);
    WRAPS.forEach((shift) => trace(ctx, ring, shift));
  });

  // Lakes are cut out of the land, so an inland sea reads as water.
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = "#000000";
  geometry.lakes.forEach((encoded) => {
    const ring = decodeRing(encoded);
    WRAPS.forEach((shift) => trace(ctx, ring, shift));
  });
  ctx.globalCompositeOperation = "source-over";

  const source = ctx.getImageData(0, 0, WIDTH, HEIGHT).data;
  const total = WIDTH * HEIGHT;
  const land = new Uint8Array(total);
  for (let i = 0; i < total; i += 1) land[i] = source[i * 4] > 110 ? 1 : 0;

  // Distance to the coastline, by chamfer transform: exact enough at this scale and
  // linear in the pixel count, so it is built once rather than sampled per frame.
  const distance = new Float32Array(total).fill(1e6);
  for (let y = 0; y < HEIGHT; y += 1) {
    const row = y * WIDTH;
    for (let x = 0; x < WIDTH; x += 1) {
      const i = row + x;
      const v = land[i];
      if (
        (x > 0 && land[i - 1] !== v) ||
        (x < WIDTH - 1 && land[i + 1] !== v) ||
        (y > 0 && land[i - WIDTH] !== v) ||
        (y < HEIGHT - 1 && land[i + WIDTH] !== v)
      ) {
        distance[i] = 0;
      }
    }
  }

  const DIAG = 1.4142;
  for (let y = 0; y < HEIGHT; y += 1) {
    const row = y * WIDTH;
    for (let x = 0; x < WIDTH; x += 1) {
      const i = row + x;
      let d = distance[i];
      if (x > 0 && distance[i - 1] + 1 < d) d = distance[i - 1] + 1;
      if (y > 0) {
        if (distance[i - WIDTH] + 1 < d) d = distance[i - WIDTH] + 1;
        if (x > 0 && distance[i - WIDTH - 1] + DIAG < d) d = distance[i - WIDTH - 1] + DIAG;
        if (x < WIDTH - 1 && distance[i - WIDTH + 1] + DIAG < d) d = distance[i - WIDTH + 1] + DIAG;
      }
      distance[i] = d;
    }
  }
  for (let y = HEIGHT - 1; y >= 0; y -= 1) {
    const row = y * WIDTH;
    for (let x = WIDTH - 1; x >= 0; x -= 1) {
      const i = row + x;
      let d = distance[i];
      if (x < WIDTH - 1 && distance[i + 1] + 1 < d) d = distance[i + 1] + 1;
      if (y < HEIGHT - 1) {
        if (distance[i + WIDTH] + 1 < d) d = distance[i + WIDTH] + 1;
        if (x < WIDTH - 1 && distance[i + WIDTH + 1] + DIAG < d) d = distance[i + WIDTH + 1] + DIAG;
        if (x > 0 && distance[i + WIDTH - 1] + DIAG < d) d = distance[i + WIDTH - 1] + DIAG;
      }
      distance[i] = d;
    }
  }

  const out = ctx.createImageData(WIDTH, HEIGHT);
  const px = out.data;
  for (let i = 0; i < total; i += 1) {
    const d = distance[i];
    const coast = Math.pow(Math.max(0, 1 - d / COAST_FALLOFF_PX), 1.35);
    const inland = Math.min(1, d / INLAND_REACH_PX);
    const j = i * 4;
    px[j] = land[i] ? 255 : 0;
    px[j + 1] = coast * 255;
    px[j + 2] = inland * 255;
    px[j + 3] = 255;
  }
  ctx.putImageData(out, 0, 0);
  return canvas;
}

let maskPromise = null;

// The geometry travels with the site, so the mask is built once per visit rather than
// fetched from the application. A failure here is reported to the caller, which shows the
// environments without the planet rather than an error page.
export function loadEarthMask() {
  if (maskPromise) return maskPromise;
  maskPromise = (async () => {
    const response = await fetch(new URL("./ne50-land.json", import.meta.url));
    if (!response.ok) throw new Error("geography " + response.status);
    return buildEarthMask(await response.json());
  })();
  return maskPromise;
}

// ---------------------------------------------------------------- colour
//
// The baseline is the daypart palette the channel was built on: what an environment gets
// when nothing is asked for, and what any shaped colourway returns to. A colourway is a
// refinement for one environment, never a replacement for the planet's identity.

export const BASELINE_PALETTES = {
  morning: { c1: [0.12, 0.82, 0.78], c2: [0.38, 0.94, 0.66], c3: [1.0, 0.84, 0.46], rim: [0.45, 1.0, 0.94] },
  midday: { c1: [0.14, 0.72, 0.95], c2: [0.52, 0.95, 0.9], c3: [1.0, 0.93, 0.6], rim: [0.6, 1.0, 1.0] },
  evening: { c1: [0.96, 0.24, 0.74], c2: [0.72, 0.34, 1.0], c3: [1.0, 0.58, 0.24], rim: [1.0, 0.44, 0.86] },
  night: { c1: [0.44, 0.24, 0.96], c2: [0.24, 0.54, 0.96], c3: [0.6, 0.9, 1.0], rim: [0.56, 0.4, 1.0] },
};

const DARK_BACKGROUND = "#03040a";

function toRgb(value) {
  if (typeof value !== "string") return null;
  const hex = value.trim().replace(/^#/, "");
  const expanded = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) return null;
  return [
    parseInt(expanded.slice(0, 2), 16) / 255,
    parseInt(expanded.slice(2, 4), 16) / 255,
    parseInt(expanded.slice(4, 6), 16) / 255,
  ];
}

function toHex(value) {
  const rgb = toRgb(value);
  if (!rgb) return null;
  return `#${rgb.map((c) => Math.round(c * 255).toString(16).padStart(2, "0")).join("")}`;
}

function bounded(value, fallback, min, max) {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

// The colours and levers the renderer holds for one environment. Every value that was not
// given falls back to the baseline, so a partial colourway is still a complete palette.
export function resolveColorway(colorway, daypart) {
  const base = BASELINE_PALETTES[daypart] || BASELINE_PALETTES.evening;

  const surface = toRgb(colorway?.surface) || base.c1;
  const secondary = toRgb(colorway?.surface_secondary) || base.c2;
  const accent = toRgb(colorway?.surface_accent) || base.c3;
  const atmosphere = toRgb(colorway?.atmosphere) || base.rim;
  const ringColor = toRgb(colorway?.rings);
  const ringAccent = toRgb(colorway?.ring_accent);
  const limbSecondary = toRgb(colorway?.limb_secondary);

  const alternate = ringAccent || accent;
  const rings = ringColor
    ? [ringColor, alternate, ringColor, alternate]
    : ringAccent
      ? [base.c3, ringAccent, base.c1, ringAccent]
      : [base.c3, base.c1, base.c2, base.c3];

  return {
    surface,
    secondary,
    accent,
    atmosphere,
    rings,
    background: toHex(colorway?.background) || DARK_BACKGROUND,
    limbSecondary: limbSecondary || [0, 0, 0],
    limbWeight: limbSecondary ? 1 : 0,
    limbAzimuth: bounded(colorway?.limb_azimuth_deg, 250, -360, 360),
    emissive: bounded(colorway?.emissive, 1, 0, 3),
    ringGlow: bounded(colorway?.ring_glow, 1, 0, 3),
    backgroundTint: bounded(colorway?.background_tint, 0.55, 0, 1),
  };
}

// ---------------------------------------------------------------- motion

const CHARACTER_SWAY = { baseline: 1, calm: 0.55, alive: 1.6 };

function pace(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 1;
  return Math.min(Math.max(n, 0.2), 3);
}

export function resolveMotion(motion) {
  const character = Object.keys(CHARACTER_SWAY).includes(motion?.character) ? motion.character : "baseline";
  return { earthSpeed: pace(motion?.earth_speed), ringSpeed: pace(motion?.ring_speed), sway: CHARACTER_SWAY[character] };
}

// A plate is a world behind the planet. A holographic environment has none, and the planet
// then stands on its own sky.
export function hasPlate(environment) {
  if (!environment) return false;
  if (environment.mode === "generated") return Boolean(environment.image_url);
  return environment.mode === "polygonal_terrain";
}

// ---------------------------------------------------------------- the planet

const FRAGMENT = `
  uniform sampler2D uMap;
  uniform vec3 uC1;
  uniform vec3 uC2;
  uniform vec3 uC3;
  uniform vec3 uRim;
  uniform float uTime;
  uniform float uLights;
  uniform vec3 uLimb2;
  uniform vec3 uLimb2Dir;
  uniform float uLimb2W;
  uniform float uEmissive;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vView;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.0; a *= 0.5; }
    return v;
  }

  // A grid line of a chosen width in PIXELS. Measuring the distance to the cell boundary
  // and dividing by the screen-space derivative keeps a line a line at any scale, and the
  // line fades out where a whole cell falls below about a pixel and a half.
  float gridLine(float v, float cells, float widthPx) {
    float c = v * cells;
    float aa = fwidth(c);
    float f = fract(c);
    float px = min(f, 1.0 - f) / max(aa, 1e-5);
    float halfWidth = widthPx * 0.5;
    float line = 1.0 - smoothstep(halfWidth - 0.5, halfWidth + 0.5, px);
    return line * (1.0 - smoothstep(0.75, 1.7, aa));
  }

  void main() {
    vec4 map = texture2D(uMap, vUv);
    float land = smoothstep(0.34, 0.62, map.r);
    float coast = map.g;
    float inland = map.b;

    vec3 normal = normalize(vNormal);
    vec3 lightDir = normalize(vec3(-0.45, 0.55, 0.72));
    float lambert = clamp(dot(normal, lightDir), 0.0, 1.0);
    float shade = 0.24 + 0.76 * pow(lambert, 0.85);

    float relief = fbm(vUv * vec2(26.0, 13.0) + 4.0);
    float grain = fbm(vUv * vec2(96.0, 48.0) + 19.0);

    vec3 ocean = vec3(0.007, 0.015, 0.034) + uC1 * 0.032;
    ocean += ocean * grain * 0.85;

    vec3 landBody = mix(uC1 * 0.075, uC2 * 0.135, relief);
    landBody += landBody * grain * 0.55;
    landBody *= mix(1.0, 0.62, smoothstep(0.15, 0.95, inland));

    vec3 col = mix(ocean, landBody, land) * shade;
    col += uRim * 0.032 * pow(1.0 - lambert, 2.0);

    float gridMain = max(gridLine(vUv.x, 96.0, 1.25), gridLine(vUv.y, 48.0, 1.25));
    float gridFine = max(gridLine(vUv.x, 144.0, 0.9), gridLine(vUv.y, 72.0, 0.9));

    vec3 detail = vec3(0.0);
    detail += uC3 * coast * 1.00;
    detail += mix(uC2, uC3, 0.62) * gridMain * land * 0.52;
    detail += uC2 * gridFine * land * 0.17;
    detail += uC3 * inland * land * 0.085;

    vec2 cell = floor(vUv * vec2(1500.0, 750.0));
    float h = hash(cell);
    float h2 = hash(cell + 41.0);
    float cluster = smoothstep(0.40, 0.82, fbm(vUv * vec2(24.0, 12.0) + 11.0));
    float coastal = smoothstep(0.10, 0.90, coast);
    float density = mix(coastal, 0.45 * cluster + 0.35 * inland, 0.45);
    float lights = step(0.982, h) * land * density * (0.75 + 0.25 * sin(uTime * 1.1 + h * 45.0));
    float hubs = step(0.9988, h) * land * coastal;
    vec3 lightCol = mix(vec3(1.0, 0.72, 0.38), vec3(0.72, 0.86, 1.0), h2);
    detail += lightCol * (lights * 2.4 + hubs * 3.2) * uLights;

    col += detail * uEmissive * (0.38 + 0.62 * lambert);

    float fres = pow(1.0 - clamp(dot(normal, normalize(vView)), 0.0, 1.0), 2.2);
    col += uRim * fres * 1.45;
    col += uRim * 0.05 * smoothstep(0.0, 1.0, sin(vUv.y * 3.14159));

    float d2 = max(0.0, dot(normal, normalize(uLimb2Dir)));
    col += uLimb2 * uLimb2W * (fres * pow(d2, 1.6) * 1.55 + pow(d2, 3.0) * 0.13);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const VERTEX = `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vView = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

function limbDirection(azimuthDeg) {
  const az = (azimuthDeg * Math.PI) / 180;
  return new THREE.Vector3(Math.cos(az) * 0.85, Math.sin(az) * 0.85, 0.5).normalize();
}

const RING_SPECS = [
  { radius: 1.26, tube: 0.0035, opacity: 0.55, tilt: 0.06 },
  { radius: 1.4, tube: 0.006, opacity: 0.42, tilt: -0.32 },
  { radius: 1.56, tube: 0.0045, opacity: 0.34, tilt: 0.46 },
  { radius: 1.78, tube: 0.003, opacity: 0.22, tilt: -0.6 },
];

// THE CONSTANT. One planet, mounted once, turning throughout the programme and never
// re-created at an environment change: colour is interpolated toward the new colourway in
// the same loop that turns it, so the rotation, the orbital geometry and the identity of
// the channel are untouched.
export function createPlanet(host, { maskCanvas, daypart = "evening", colorway = null, motion = null, showStars = true }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 200);
  camera.position.set(0, 0, 3.15);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.style.display = "block";
  host.appendChild(renderer.domElement);

  const target = { colorway: resolveColorway(colorway, daypart), motion: resolveMotion(motion), stars: showStars !== false };

  const start = target.colorway;
  const shown = {
    surface: new THREE.Vector3(...start.surface),
    secondary: new THREE.Vector3(...start.secondary),
    accent: new THREE.Vector3(...start.accent),
    atmosphere: new THREE.Vector3(...start.atmosphere),
    rings: start.rings.map((c) => new THREE.Vector3(...c)),
    limb: new THREE.Vector3(...start.limbSecondary),
    limbWeight: start.limbWeight,
    emissive: start.emissive,
    ringGlow: start.ringGlow,
  };

  const globeGroup = new THREE.Group();
  scene.add(globeGroup);

  // The mask carries land, coastline and inland distance; mipmaps keep it calm as the
  // planet turns away and anisotropy keeps the coasts legible at the limb.
  const maskTexture = new THREE.CanvasTexture(maskCanvas);
  maskTexture.wrapS = THREE.RepeatWrapping;
  maskTexture.minFilter = THREE.LinearMipmapLinearFilter;
  maskTexture.magFilter = THREE.LinearFilter;
  maskTexture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const uniforms = {
    uMap: { value: maskTexture },
    uC1: { value: shown.surface.clone() },
    uC2: { value: shown.secondary.clone() },
    uC3: { value: shown.accent.clone() },
    uRim: { value: shown.atmosphere.clone() },
    uTime: { value: 0 },
    uLights: { value: 1 },
    uLimb2: { value: shown.limb.clone() },
    uLimb2Dir: { value: limbDirection(start.limbAzimuth) },
    uLimb2W: { value: shown.limbWeight },
    uEmissive: { value: shown.emissive },
  };

  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(1, 128, 128),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      // The grid is measured in screen pixels, which needs derivatives.
      extensions: { derivatives: true },
    }),
  );
  globeGroup.add(planet);

  // Atmospheric bloom and haze — the established channel geometry.
  const bloomUniforms = { uRim: { value: shown.atmosphere.clone() } };
  globeGroup.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(1.12, 64, 64),
      new THREE.ShaderMaterial({
        uniforms: bloomUniforms,
        vertexShader: `varying vec3 vNormal; void main(){ vNormal = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform vec3 uRim; varying vec3 vNormal; void main(){ float i = pow(0.62 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 5.0); gl_FragColor = vec4(uRim, 1.0) * max(i, 0.0); }`,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    ),
  );

  const hazeUniforms = { uRim: { value: shown.atmosphere.clone() } };
  globeGroup.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(1.28, 48, 48),
      new THREE.ShaderMaterial({
        uniforms: hazeUniforms,
        vertexShader: `varying vec3 vNormal; void main(){ vNormal = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform vec3 uRim; varying vec3 vNormal; void main(){ float i = pow(max(0.30 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 0.0), 3.0); gl_FragColor = vec4(uRim, 1.0) * i * 0.75; }`,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    ),
  );

  // Orbital geometry. Radii, tilts and opacities are the channel's established geometry;
  // only their colour and luminosity are creative.
  const ringMats = [];
  const rings = [];
  RING_SPECS.forEach((spec, i) => {
    const material = new THREE.MeshBasicMaterial({
      color: new THREE.Color(...shown.rings[i].toArray()),
      transparent: true,
      opacity: spec.opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(spec.radius, spec.tube, 12, 220), material);
    ring.rotation.x = Math.PI / 2 + spec.tilt;
    ring.rotation.z = spec.tilt * 0.8;
    scene.add(ring);
    rings.push(ring);
    ringMats.push(material);
  });

  const horizon = new THREE.Mesh(
    new THREE.TorusGeometry(1.3, 0.0042, 12, 240),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(1, 0.92, 1),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  horizon.rotation.x = Math.PI / 2 + 0.02;
  scene.add(horizon);

  // The planet's own sky, drawn only where no plate stands behind it.
  const starCount = 900;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i += 1) {
    const r = 9 + Math.random() * 22;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    starPositions[i * 3 + 2] = r * Math.cos(phi);
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
  const starMaterial = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.045,
    transparent: true,
    opacity: target.stars ? 0.55 : 0,
    depthWrite: false,
  });
  const stars = new THREE.Points(starGeometry, starMaterial);
  scene.add(stars);

  const resize = () => {
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(host);

  const ease = (vector, to, k) => {
    vector.x += (to[0] - vector.x) * k;
    vector.y += (to[1] - vector.y) * k;
    vector.z += (to[2] - vector.z) * k;
  };

  let frame = 0;
  const clock = new THREE.Clock();
  let elapsed = 0;
  let earthSpin = 0;
  const ringSpin = RING_SPECS.map(() => 0);

  const animate = () => {
    frame = requestAnimationFrame(animate);
    const dt = clock.getDelta();
    elapsed += dt;
    const paceNow = target.motion;

    uniforms.uTime.value = elapsed;

    const to = target.colorway;
    const k = Math.min(1, 1 - Math.exp(-dt / COLOUR_EASE_SECONDS));
    ease(shown.surface, to.surface, k);
    ease(shown.secondary, to.secondary, k);
    ease(shown.accent, to.accent, k);
    ease(shown.atmosphere, to.atmosphere, k);
    shown.rings.forEach((vec, i) => ease(vec, to.rings[i], k));
    ease(shown.limb, to.limbSecondary, k);
    shown.limbWeight += (to.limbWeight - shown.limbWeight) * k;
    shown.emissive += (to.emissive - shown.emissive) * k;
    shown.ringGlow += (to.ringGlow - shown.ringGlow) * k;

    uniforms.uC1.value.copy(shown.surface);
    uniforms.uC2.value.copy(shown.secondary);
    uniforms.uC3.value.copy(shown.accent);
    uniforms.uRim.value.copy(shown.atmosphere);
    uniforms.uLimb2.value.copy(shown.limb);
    uniforms.uLimb2W.value = shown.limbWeight;
    uniforms.uEmissive.value = shown.emissive;
    uniforms.uLimb2Dir.value.copy(limbDirection(to.limbAzimuth));
    bloomUniforms.uRim.value.copy(shown.atmosphere);
    hazeUniforms.uRim.value.copy(shown.atmosphere);
    ringMats.forEach((material, i) => {
      material.color.setRGB(shown.rings[i].x, shown.rings[i].y, shown.rings[i].z);
      material.opacity = RING_SPECS[i].opacity * shown.ringGlow;
    });

    // Unhurried rotation, unchanged: roughly four minutes for one turn at the baseline
    // pace, accumulated so a change of pace bends it rather than jumping it.
    earthSpin += dt * 0.026 * paceNow.earthSpeed;
    globeGroup.rotation.y = earthSpin;

    rings.forEach((ring, i) => {
      ringSpin[i] += dt * (0.012 + i * 0.004) * (i % 2 === 0 ? 1 : -1) * paceNow.ringSpeed;
      ring.rotation.y = ringSpin[i];
      ring.rotation.z = RING_SPECS[i].tilt * 0.8 + Math.sin(elapsed * 0.05 + i) * 0.05 * paceNow.sway;
    });
    horizon.rotation.z = Math.sin(elapsed * 0.03) * 0.08 * paceNow.sway;

    stars.rotation.y = elapsed * 0.004;
    const starTarget = target.stars ? 0.55 : 0;
    starMaterial.opacity += (starTarget - starMaterial.opacity) * k;

    camera.position.x = Math.sin(elapsed * 0.06) * 0.06 * paceNow.sway;
    camera.position.y = Math.sin(elapsed * 0.045) * 0.04 * paceNow.sway;
    camera.lookAt(0, 0, 0);

    renderer.render(scene, camera);
  };
  animate();

  return {
    update({ daypart: nextDaypart = daypart, colorway: nextColorway, motion: nextMotion, showStars: nextStars }) {
      target.colorway = resolveColorway(nextColorway, nextDaypart);
      target.motion = resolveMotion(nextMotion);
      target.stars = nextStars !== false;
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      maskTexture.dispose();
      starGeometry.dispose();
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
    },
  };
}

// ---------------------------------------------------------------- the low-poly world
//
// Rendered live by the stage itself, so an environment that asks for it cannot fail to
// load. Unchanged from the established channel.

const TERRAIN_PALETTES = {
  morning: { facet: 0x07222a, wire: 0x5ffbe0, light: 0xffe08a },
  midday: { facet: 0x06202e, wire: 0x7ce8ff, light: 0xfff3b0 },
  evening: { facet: 0x1d0a24, wire: 0xff6ec7, light: 0xffb066 },
  night: { facet: 0x0a0a24, wire: 0x8f7bff, light: 0x9fd8ff },
};

function terrainHash(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function terrainNoise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = terrainHash(xi, yi);
  const b = terrainHash(xi + 1, yi);
  const c = terrainHash(xi, yi + 1);
  const d = terrainHash(xi + 1, yi + 1);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function terrainFbm(x, y) {
  let value = 0;
  let amplitude = 0.5;
  let px = x;
  let py = y;
  for (let i = 0; i < 4; i += 1) {
    value += amplitude * terrainNoise(px, py);
    px *= 2.1;
    py *= 2.1;
    amplitude *= 0.5;
  }
  return value;
}

export function createTerrain(host, daypart) {
  const palette = TERRAIN_PALETTES[daypart] || TERRAIN_PALETTES.evening;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x05060a, 16, 58);

  const camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 200);
  camera.position.set(0, 7.5, 17);
  camera.lookAt(0, 1.5, -4);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.style.display = "block";
  host.appendChild(renderer.domElement);

  const geometry = new THREE.PlaneGeometry(90, 90, 54, 54);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const height = terrainFbm(x * 0.045 + 12, z * 0.045 + 4) * 9 + terrainFbm(x * 0.16, z * 0.16) * 1.4 - 4.2;
    position.setY(i, height);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();

  const terrain = new THREE.Group();
  scene.add(terrain);

  terrain.add(
    new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ color: palette.facet, flatShading: true, roughness: 0.85, metalness: 0.15, transparent: true, opacity: 0.96 }),
    ),
  );

  const wire = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(palette.wire),
      wireframe: true,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  wire.position.y = 0.06;
  terrain.add(wire);

  scene.add(new THREE.HemisphereLight(0x223344, 0x000000, 0.7));
  const key = new THREE.DirectionalLight(new THREE.Color(palette.light), 1.5);
  key.position.set(-14, 16, 8);
  scene.add(key);
  const rim = new THREE.DirectionalLight(new THREE.Color(palette.wire), 0.9);
  rim.position.set(16, 6, -18);
  scene.add(rim);

  const resize = () => {
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(host);

  let frame = 0;
  const clock = new THREE.Clock();

  const animate = () => {
    frame = requestAnimationFrame(animate);
    const t = clock.getElapsedTime();
    terrain.rotation.y = Math.sin(t * 0.02) * 0.5 + t * 0.008;
    camera.position.y = 7.5 + Math.sin(t * 0.08) * 0.35;
    camera.lookAt(0, 1.5, -4);
    renderer.render(scene, camera);
  };
  animate();

  return {
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      geometry.dispose();
      scene.traverse((obj) => {
        if (obj.material) obj.material.dispose();
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
    },
  };
}
