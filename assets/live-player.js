// EARTHFIRST LIVE — THE PUBLIC PLAYER (2026-12-10).
//
// One released programme, rendered on the visitor's own device. It reads one public feed
// and nothing else: no account, no session, no entity, no administrative route.
//
// THE PROGRAMME IS THE MOST RECENTLY RELEASED ONE. The repertoire of completed sessions is
// held internally for stewardship and longitudinal examination; the public channel presents
// only the latest session the Founder has released, so there is no selection, no archive and
// no control here beyond play, pause and progress.
//
// THE COMPOSITION IS THE ONE THE FOUNDER EXAMINED. The planet is the constant: it is mounted
// once and turns throughout, while each environment's plate passes behind it, brings its own
// colourway and motion, and the closing statement is set in type with a shadow bound to its
// glyphs. Everything that distinguishes one session from another arrives from the feed, so a
// later session becomes public without this file changing.

import { createPlanet, createTerrain, loadEarthMask, resolveColorway, hasPlate } from "./live-stage.js";

const FEED_URL = "https://earth-first-evo-ba608307.base44.app/functions/publicProgramme";

const layersEl = document.getElementById("layers");
const washEl = document.getElementById("wash");
const tintEl = document.getElementById("tint");
const planetEl = document.getElementById("planet");
const vignetteEl = document.getElementById("vignette");
const idleEl = document.getElementById("idle");
const idleTitle = document.getElementById("idle-title");
const idleMeta = document.getElementById("idle-meta");
const playBtn = document.getElementById("play");
const toggleBtn = document.getElementById("toggle");
const fillEl = document.getElementById("fill");
const clockEl = document.getElementById("clock");
const nowEl = document.getElementById("now");
const cardEl = document.getElementById("card");
const creditsEl = document.getElementById("credits");
const pageTitle = document.getElementById("page-title");
const pageMeta = document.getElementById("page-meta");

const state = {
  feed: null,
  programme: null,
  offsets: [],
  total: 0,
  starts: [],
  trackIndex: 0,
  started: false,
  finished: false,
  layers: [],
  scenes: {},
  planet: null,
  activeIndex: -1,
  cardIndex: -1,
  lastNow: "",
};

const audio = new Audio();
audio.preload = "auto";
audio.volume = 0.92;

const num = (v, f) => (Number.isFinite(Number(v)) ? Number(v) : f);
const fmt = (s) => {
  const t = Math.max(0, Math.floor(s || 0));
  return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
};

// ------------------------------------------------------------ the visual programme

// Plates only: a generated world or the stage's own terrain. The planet is not a plate and
// is mounted once, above them all.
function buildLayers(programme) {
  layersEl.innerHTML = "";
  state.layers = [];
  (programme.environments || []).forEach((env) => {
    const layer = document.createElement("div");
    layer.className = "layer";
    if (env.mode === "generated" && env.image_url) {
      const img = document.createElement("img");
      img.src = env.image_url;
      img.alt = "";
      img.draggable = false;
      layer.appendChild(img);
    } else if (env.mode === "polygonal_terrain") {
      const host = document.createElement("div");
      host.className = "host";
      layer.appendChild(host);
    }
    layersEl.appendChild(layer);
    state.layers.push(layer);
  });
}

function ensurePlate(index) {
  const env = state.programme && state.programme.environments[index];
  if (!env || env.mode !== "polygonal_terrain") return;
  if (state.scenes[index]) return;
  const host = state.layers[index] && state.layers[index].querySelector(".host");
  if (!host) return;
  try {
    state.scenes[index] = createTerrain(host, state.programme.daypart);
  } catch (error) {
    console.warn("Terrain unavailable", error);
    host.classList.add("fallback");
  }
}

// An environment arriving changes the world behind the planet and the colour the planet is
// moving toward. It never rebuilds or restarts the planet.
function activate(index) {
  if (index === state.activeIndex) return;
  state.activeIndex = index;
  state.layers.forEach((layer, i) => layer.classList.toggle("active", i === index));
  ensurePlate(index);

  const env = state.programme.environments[index];
  if (!env) return;
  const plate = hasPlate(env);
  const resolved = resolveColorway(env.colorway, state.programme.daypart);

  // The sky where there is no plate, carrying the environment's background colour.
  washEl.style.background = `radial-gradient(circle at 50% 46%, ${resolved.background} 0%, #000000 82%)`;
  washEl.style.opacity = plate ? 0 : 1;

  // The environment's own colour, developed over the plate without crushing its light.
  tintEl.style.backgroundColor = resolved.background;
  tintEl.style.opacity = plate ? resolved.backgroundTint : 0;

  vignetteEl.classList.toggle("soft", plate);

  if (state.planet) {
    state.planet.update({
      daypart: state.programme.daypart,
      colorway: env.colorway,
      motion: env.motion,
      showStars: !plate,
    });
  }
}

// ------------------------------------------------------------ the closing statement

function opacityAt(seconds, inStart, inEnd, outStart, outEnd) {
  if (seconds <= inStart || seconds >= outEnd) return 0;
  if (seconds < inEnd) return (seconds - inStart) / Math.max(inEnd - inStart, 1);
  if (seconds > outStart) return Math.max(0, (outEnd - seconds) / Math.max(outEnd - outStart, 1));
  return 1;
}

function buildCard(card) {
  cardEl.innerHTML = "";
  [
    ["brand", card.brand],
    ["statement", card.statement],
    ["credit", card.credit],
    ["address", card.address],
  ].forEach(([className, text]) => {
    if (!text) return;
    const p = document.createElement("p");
    p.className = className;
    p.textContent = text;
    cardEl.appendChild(p);
  });
}

function updateCard(index, sceneSeconds) {
  const env = state.programme && state.programme.environments[index];
  const card = env && env.closing_card;
  if (!card) {
    cardEl.style.opacity = 0;
    return;
  }
  if (state.cardIndex !== index) {
    buildCard(card);
    state.cardIndex = index;
  }
  const appear = num(card.appear_at_seconds, 20);
  const fadeIn = num(card.fade_in_seconds, 12);
  const fadeOut = num(card.fade_out_seconds, 15);
  const hold = num(env.hold_seconds, appear + fadeIn + fadeOut * 2);
  const outStart = Math.max(hold - fadeOut, appear + fadeIn);
  cardEl.style.opacity = opacityAt(sceneSeconds, appear, appear + fadeIn, outStart, hold);
}

// ------------------------------------------------------------ timing

function computeTimings(programme) {
  const entries = programme.programme || [];
  const offsets = [];
  let t = 0;
  entries.forEach((e) => {
    offsets.push(t);
    t += num(e.duration_seconds, 0);
  });
  state.offsets = offsets;
  state.total = t;

  const starts = [];
  let s = 0;
  (programme.environments || []).forEach((e) => {
    starts.push(s);
    s += num(e.hold_seconds, 45);
  });
  state.starts = starts;
}

function envIndexAt(seconds) {
  let index = 0;
  for (let i = 0; i < state.starts.length; i += 1) {
    if (seconds >= state.starts[i]) index = i;
  }
  return index;
}

// ------------------------------------------------------------ audio

function loadTrack(index, within) {
  const entry = state.programme.programme[index];
  if (!entry) return Promise.resolve();
  return new Promise((resolve) => {
    const onMeta = () => {
      audio.removeEventListener("loadedmetadata", onMeta);
      const limit = (audio.duration || within) - 0.4;
      const target = Math.max(0, Math.min(within, Number.isFinite(limit) ? limit : within));
      try {
        audio.currentTime = target;
      } catch (error) {
        /* the track will simply start at its beginning */
      }
      resolve();
    };
    audio.addEventListener("loadedmetadata", onMeta);
    audio.src = entry.url;
    audio.load();
  });
}

async function playFrom(seconds) {
  if (!state.programme) return;
  let index = 0;
  for (let i = 0; i < state.offsets.length; i += 1) {
    if (seconds >= state.offsets[i]) index = i;
  }
  state.trackIndex = index;
  const within = Math.max(0, seconds - state.offsets[index]);
  await loadTrack(index, within);
  state.started = true;
  state.finished = false;
  idleEl.hidden = true;
  toggleBtn.disabled = false;
  toggleBtn.textContent = "Pause";
  try {
    await audio.play();
  } catch (error) {
    idleEl.hidden = false;
    idleTitle.textContent = state.programme.title;
    idleMeta.textContent = "Press play to begin. Browsers require a tap before sound can start.";
    playBtn.disabled = false;
  }
}

function continuousOffset() {
  const anchor = Date.parse((state.feed && state.feed.anchor_at) || "");
  if (!Number.isFinite(anchor) || state.total <= 0) return 0;
  const cycle = state.total * 1000;
  return ((Date.now() - anchor) % cycle) / 1000;
}

function finish() {
  state.started = false;
  state.finished = true;
  idleTitle.textContent = state.programme.title;
  idleMeta.textContent = "The programme has ended.";
  playBtn.textContent = "Play again";
  playBtn.disabled = false;
  idleEl.hidden = false;
  toggleBtn.disabled = true;
}

function updateBar(seconds) {
  const pct = state.total > 0 ? Math.min(100, (seconds / state.total) * 100) : 0;
  fillEl.style.width = pct + "%";
  clockEl.textContent = fmt(seconds) + " / " + fmt(state.total);
  const entry = state.programme.programme[state.trackIndex];
  const label = entry ? entry.title + (entry.artist ? " · " + entry.artist : "") : "";
  if (label !== state.lastNow) {
    nowEl.textContent = label;
    state.lastNow = label;
  }
}

function renderCredits(programme) {
  creditsEl.innerHTML = "";
  (programme.programme || []).forEach((entry) => {
    const li = document.createElement("li");
    li.textContent = entry.artist ? entry.title + " — " + entry.artist : entry.title;
    const credit = entry.credit;
    if (credit && (credit.attribution || credit.licence)) {
      const line = document.createElement("div");
      line.className = "licence";
      line.textContent = credit.attribution || credit.licence;
      li.appendChild(line);
    }
    if (credit && credit.licence_url) {
      const link = document.createElement("a");
      link.href = credit.licence_url;
      link.className = "licence";
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Licence";
      li.appendChild(document.createTextNode(" "));
      li.appendChild(link);
    }
    creditsEl.appendChild(li);
  });
}

function tick() {
  requestAnimationFrame(tick);
  if (!state.started || audio.paused) return;
  const seconds = state.offsets[state.trackIndex] + (audio.currentTime || 0);
  const index = envIndexAt(seconds);
  activate(index);
  updateCard(index, seconds - (state.starts[index] || 0));
  updateBar(seconds);
}

audio.addEventListener("ended", () => {
  if (!state.programme) return;
  const last = state.programme.programme.length - 1;
  if (state.trackIndex < last) {
    state.trackIndex += 1;
    loadTrack(state.trackIndex, 0).then(() => audio.play().catch(() => {}));
    return;
  }
  if (state.feed && state.feed.mode === "continuous") {
    playFrom(continuousOffset());
    return;
  }
  finish();
});

audio.addEventListener("error", () => {
  if (!state.started) return;
  idleTitle.textContent = "Playback interrupted";
  idleMeta.textContent = "A recording could not be loaded. Press play to resume.";
  playBtn.textContent = "Resume";
  playBtn.disabled = false;
  idleEl.hidden = false;
});

playBtn.addEventListener("click", () => {
  if (!state.programme) return;
  playFrom(state.feed.mode === "continuous" ? continuousOffset() : 0);
});

toggleBtn.addEventListener("click", () => {
  if (!state.started) return;
  if (audio.paused) {
    audio.play().catch(() => {});
    toggleBtn.textContent = "Pause";
  } else {
    audio.pause();
    toggleBtn.textContent = "Resume";
  }
});

// ------------------------------------------------------------ load

(async function init() {
  try {
    const response = await fetch(FEED_URL, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("feed " + response.status);
    const feed = await response.json();
    state.feed = feed;

    // The most recently released programme, and only that one.
    const programmes = (feed.programmes || []).slice().sort(
      (a, b) => (Date.parse(b.released_at || "") || 0) - (Date.parse(a.released_at || "") || 0),
    );
    const programme = programmes[0];
    if (!programme) {
      idleTitle.textContent = "Nothing is on air";
      idleMeta.textContent = "No programme has been released yet. EarthFirst Live appears here when a programme is released.";
      return;
    }

    // A PROGRAMME IS PRESENTED ONLY AS IT WAS EXAMINED. The earlier full-frame composition used
    // a renderer this player does not carry, so a programme composed in it is never re-presented
    // here under a different one. Its release record stands and it remains readable internally;
    // the channel is simply between programmes until the next one is released.
    if (programme.composition === "full_frame") {
      idleTitle.textContent = "Nothing is on air";
      idleMeta.textContent =
        "The programme on the record was composed in an earlier rendering and is not presented here. EarthFirst Live returns when the next programme is released.";
      return;
    }

    state.programme = programme;
    computeTimings(programme);
    buildLayers(programme);

    // The planet needs the geography, which travels with the site. If it cannot be built the
    // environments still play; the channel simply appears without its planet.
    try {
      state.planet = createPlanet(planetEl, {
        maskCanvas: await loadEarthMask(),
        daypart: programme.daypart,
        colorway: (programme.environments[0] || {}).colorway,
        motion: (programme.environments[0] || {}).motion,
        showStars: !hasPlate(programme.environments[0]),
      });
    } catch (error) {
      console.warn("Planet unavailable", error);
    }

    renderCredits(programme);
    activate(0);

    const minutes = Math.round(state.total / 60);
    pageTitle.textContent = programme.title;
    pageMeta.textContent = minutes + " minutes · " + programme.environments.length + " environments · played in your browser";
    idleTitle.textContent = programme.title;
    idleMeta.textContent =
      minutes + " minutes · " + programme.environments.length + " environments. " +
      (feed.mode === "continuous" ? "You will join the programme where it has reached." : "Press play to begin.");
    playBtn.disabled = false;
    playBtn.textContent = "Play programme";
    clockEl.textContent = "0:00 / " + fmt(state.total);

    tick();
  } catch (error) {
    console.warn("Programme unavailable", error);
    idleTitle.textContent = "Programme unavailable";
    idleMeta.textContent = "The programme could not be reached. Please try again shortly.";
  }
})();
