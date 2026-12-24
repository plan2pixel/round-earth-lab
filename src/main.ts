import { WW, WH, type Experiment, type Control } from "./exp/types";
import { rays } from "./exp/rays";
import { ship } from "./exp/ship";
import { sticks } from "./exp/sticks";
import { eclipse } from "./exp/eclipse";
import { sunset } from "./exp/sunset";
import { store } from "./store";
import { sfx, unlockAudio, isMuted, setMuted } from "./sound";

// Guess first, then try it. Each experiment starts with a prediction.
type Predict = { q: string; options: string[]; answer: number };
const PREDICT: Record<string, Predict> = {
  rays: { q: "From the ground, sunbeams through clouds seem to spread out from one spot. What's really going on?", options: ["The Sun is small and just above the clouds", "The beams are parallel and only look like they spread out", "The clouds bend the light outwards"], answer: 1 },
  ship: { q: "A big ship sails away from you across a calm sea. What disappears first?", options: ["The top of the mast", "The bottom of the hull", "Nothing, it just shrinks to a dot"], answer: 1 },
  sticks: { q: "At midday, a stick in one town has no shadow, but a stick 800 km north does. Why?", options: ["The ground is tilted between them, because Earth is curved", "The Sun is hotter in the first town", "Shadows are just random"], answer: 0 },
  eclipse: { q: "In a lunar eclipse, Earth's shadow slides across the Moon. What shape is the edge of the shadow?", options: ["Always a curve", "Sometimes a straight line", "A square"], answer: 0 },
  sunset: { q: "When the Sun sets in London, what's happening in Sydney, Australia?", options: ["It's sunset there too", "It's night, before sunrise", "It's the middle of the day"], answer: 1 },
};

const MAKERS = [rays, ship, sticks, eclipse, sunset];
const meta = MAKERS.map((m) => m());

type Progress = { done: boolean; guessed: boolean | null; bestTime: number | null };
let progress: Record<string, Progress> = store.get("progress", {});
const prog = (id: string): Progress => (progress[id] ??= { done: false, guessed: null, bestTime: null });
const save = () => store.set("progress", progress);
const solvedCount = () => meta.filter((e) => prog(e.id).done).length;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const screens = { home: $("home"), lab: $("lab") };
function show(name: keyof typeof screens) { for (const [k, el] of Object.entries(screens)) el.hidden = k !== name; }
const buzz = (ms: number | number[]) => { try { navigator.vibrate?.(ms); } catch { /* not allowed in this frame */ } };

// ---------- Home: the course map ----------
function renderHome() {
  const grid = $("cards");
  grid.innerHTML = "";
  meta.forEach((e, i) => {
    const p = prog(e.id);
    const b = document.createElement("button");
    b.type = "button";
    b.className = "card" + (p.done ? " done" : "");
    b.style.setProperty("--hue", String((i * 47 + 12) % 360));
    b.innerHTML = `<span class="card-icon" aria-hidden="true">${e.emoji}</span><span class="card-text"><span class="card-title">${e.title}</span><span class="card-topic">${e.topic}</span></span><span class="card-state">${p.done ? "✓" : "›"}</span>`;
    b.setAttribute("aria-label", `${e.title}, ${p.done ? "solved" : "not tried yet"}`);
    b.addEventListener("click", () => { unlockAudio(); sfx.click(); open(i); });
    grid.appendChild(b);
  });
  const n = solvedCount();
  $("home-progress").textContent = n === meta.length ? "All experiments solved" : `${n} of ${meta.length} solved`;
  $("home-pct").textContent = `${Math.round((n / meta.length) * 100)}%`;
  $("home-bar").style.width = `${(n / meta.length) * 100}%`;
  const next = meta.findIndex((e) => !prog(e.id).done);
  const cta = $("btn-continue") as HTMLButtonElement;
  cta.hidden = next < 0;
  if (next >= 0) {
    cta.innerHTML = `<span class="cta-k">${n === 0 ? "Start here" : "Up next"}</span><span class="cta-t">${meta[next].emoji} ${meta[next].title}</span><span class="cta-go">${n === 0 ? "Start" : "Continue"} ▶</span>`;
    cta.onclick = () => { unlockAudio(); sfx.click(); open(next); };
  }
}

// ---------- Lab: guess, explore and learn on one screen ----------
type Step = "guess" | "explore" | "why";
const cv = $("cv") as HTMLCanvasElement;
const g = cv.getContext("2d")!;
let current = 0;
let exp: Experiment = meta[0];
let step: Step = "guess";
let guess = -1;
let paused = false;
let solved = false;
let elapsed = 0;
let toastTimer = 0;

function setStep(s: Step) {
  step = s;
  const order: Step[] = ["guess", "explore", "why"];
  const at = order.indexOf(s);
  order.forEach((k, i) => { const li = $(`st-${k}`); li.className = i < at ? "done" : i === at ? "now" : ""; });
  $("pane-guess").hidden = s !== "guess";
  $("pane-explore").hidden = s === "guess";
  $("veil").hidden = s !== "guess";
  $("tabs").hidden = s !== "why";
  if (s === "why") tab("why"); else tab("explore");
  paintBar();
}

function tab(which: "explore" | "why") {
  $("explore-body").hidden = which !== "explore";
  $("why-body").hidden = which !== "why";
  $("tab-explore").setAttribute("aria-selected", String(which === "explore"));
  $("tab-why").setAttribute("aria-selected", String(which === "why"));
}
$("tab-explore").addEventListener("click", () => { sfx.click(); tab("explore"); });
$("tab-why").addEventListener("click", () => { sfx.click(); tab("why"); });

function paintBar() {
  const bar = $("bar"), btn = $("bar-btn") as HTMLButtonElement;
  bar.className = "bar";
  if (step === "guess") {
    bar.classList.add("show");
    $("bar-title").textContent = guess < 0 ? "What do you think?" : "Happy with that?";
    $("bar-sub").textContent = guess < 0 ? "Pick an answer. It's fine to be wrong!" : "Then test it yourself.";
    btn.textContent = "Test my guess ▶";
    btn.disabled = guess < 0;
  } else if (step === "explore") {
    if (solved) {
      bar.classList.add("show", "good");
      $("bar-title").textContent = "Goal reached!";
      $("bar-sub").textContent = "Keep experimenting as long as you like.";
      btn.textContent = "See why ▶";
      btn.disabled = false;
    }
  } else {
    bar.classList.add("show", "good");
    const allDone = solvedCount() === meta.length;
    const next = nextIndex();
    $("bar-title").textContent = allDone ? "You've solved them all" : "Nice work";
    $("bar-sub").textContent = allDone ? "Every experiment done." : `Next: ${meta[next].emoji} ${meta[next].title}`;
    btn.textContent = allDone ? "Finish ▶" : "Next experiment ▶";
    btn.disabled = false;
  }
}

function nextIndex() {
  const n = meta.findIndex((x, k) => k > current && !prog(x.id).done);
  if (n >= 0) return n;
  const any = meta.findIndex((x) => !prog(x.id).done);
  return any >= 0 ? any : (current + 1) % meta.length;
}

$("bar-btn").addEventListener("click", () => {
  unlockAudio();
  sfx.click();
  if (step === "guess") { if (guess >= 0) { setStep("explore"); toast("Guess locked in. Now try it!"); } }
  else if (step === "explore") { if (solved) { setStep("why"); } }
  else if (solvedCount() === meta.length) finish();
  else open(nextIndex());
});

function open(i: number) {
  current = i;
  exp = MAKERS[i]();
  exp.reset();
  guess = -1;
  solved = false;
  elapsed = 0;
  paused = false;
  $("pause").hidden = true;
  $("finish").hidden = true;
  $("l-emoji").textContent = exp.emoji;
  $("l-topic").textContent = exp.topic;
  $("l-title").textContent = exp.title;
  $("l-intro").textContent = exp.intro;
  $("l-goal").textContent = exp.goal;
  $("goal").classList.remove("met");
  buildGuess();
  buildControls(exp.controls);
  fillWhy();
  show("lab");
  setStep("guess");
  resize();
}

function buildGuess() {
  const pr = PREDICT[exp.id];
  $("p-q").textContent = pr.q;
  const box = $("p-options");
  box.innerHTML = "";
  pr.options.forEach((o, k) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "option";
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", "false");
    b.innerHTML = `<span class="key">${"ABC"[k]}</span><span>${o}</span>`;
    b.addEventListener("click", () => {
      guess = k;
      sfx.click();
      for (const el of box.children) el.setAttribute("aria-checked", "false");
      b.setAttribute("aria-checked", "true");
      paintBar();
    });
    box.appendChild(b);
  });
}

function fillWhy() {
  $("s-title").textContent = exp.learn.title;
  $("s-body").innerHTML = exp.learn.body.map((t) => `<p>${t}</p>`).join("");
  $("s-words").innerHTML = exp.learn.words.map(([w, d]) => `<li><b>${w}</b><span>${d}</span></li>`).join("");
}

function buildControls(list: Control[]) {
  const box = $("controls");
  box.innerHTML = "";
  for (const c of list) {
    if (c.kind === "slider") {
      const wrap = document.createElement("label");
      wrap.className = "ctl slider";
      const top = document.createElement("span");
      top.className = "ctl-top";
      const name = document.createElement("span");
      name.textContent = c.label;
      const out = document.createElement("span");
      out.className = "val";
      out.textContent = c.fmt(c.value);
      top.append(name, out);
      const input = document.createElement("input");
      input.type = "range";
      input.min = String(c.min); input.max = String(c.max); input.step = String(c.step); input.value = String(c.value);
      const paint = () => input.style.setProperty("--p", `${((Number(input.value) - c.min) / (c.max - c.min)) * 100}%`);
      paint();
      input.addEventListener("input", () => { const v = Number(input.value); out.textContent = c.fmt(v); paint(); exp.set(c.id, v); });
      wrap.append(top, input);
      box.appendChild(wrap);
    } else if (c.kind === "choice") {
      const wrap = document.createElement("div");
      wrap.className = "ctl choice";
      const name = document.createElement("span");
      name.className = "ctl-top";
      name.textContent = c.label;
      const row = document.createElement("div");
      row.className = "seg";
      row.setAttribute("role", "radiogroup");
      row.setAttribute("aria-label", c.label);
      for (const [label, v] of c.options) {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = label;
        b.setAttribute("role", "radio");
        b.setAttribute("aria-checked", String(v === c.value));
        b.addEventListener("click", () => {
          sfx.click();
          for (const el of row.children) el.setAttribute("aria-checked", "false");
          b.setAttribute("aria-checked", "true");
          exp.set(c.id, v);
        });
        row.appendChild(b);
      }
      wrap.append(name, row);
      box.appendChild(wrap);
    } else {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn" + (c.primary ? " primary" : "");
      b.textContent = c.label;
      b.addEventListener("click", () => { sfx.click(); exp.press?.(c.id); });
      box.appendChild(b);
    }
  }
}

function toast(msg: string, good = false) {
  const t = $("toast");
  t.textContent = msg;
  t.className = "toast show" + (good ? " good" : "");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { t.className = "toast"; }, 2200);
}

function onSolved() {
  solved = true;
  const p = prog(exp.id);
  const pr = PREDICT[exp.id];
  const right = guess === pr.answer;
  p.done = true;
  if (p.guessed === null) p.guessed = right;
  p.bestTime = p.bestTime === null ? elapsed : Math.min(p.bestTime, elapsed);
  save();
  $("goal").classList.add("met");
  $("s-guess").className = "verdict " + (right ? "right" : "wrong");
  $("s-guess").textContent = right ? `✓ You guessed right: ${pr.options[pr.answer]}` : `You guessed “${pr.options[guess]}”. The answer is: ${pr.options[pr.answer]}`;
  sfx.solved();
  buzz([30, 40, 60]);
  toast("Goal reached!", true);
  paintBar();
}

let scale = 1, offX = 0, offY = 0;
function resize() {
  const r = cv.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.max(1, Math.round(r.width * dpr));
  cv.height = Math.max(1, Math.round(r.height * dpr));
  scale = Math.min(cv.width / WW, cv.height / WH);
  offX = (cv.width - WW * scale) / 2;
  offY = (cv.height - WH * scale) / 2;
}
window.addEventListener("resize", resize);
new ResizeObserver(resize).observe(cv);

function toWorld(ev: PointerEvent) {
  const r = cv.getBoundingClientRect();
  const dpr = cv.width / r.width;
  return { x: ((ev.clientX - r.left) * dpr - offX) / scale, y: ((ev.clientY - r.top) * dpr - offY) / scale };
}
const live = () => !paused && step !== "guess";
cv.addEventListener("pointerdown", (ev) => {
  if (!live()) return;
  unlockAudio();
  cv.setPointerCapture(ev.pointerId);
  const p = toWorld(ev);
  exp.down?.(p.x, p.y);
  ev.preventDefault();
});
cv.addEventListener("pointermove", (ev) => { if (live()) { const p = toWorld(ev); exp.move?.(p.x, p.y); } });
const release = () => exp.up?.();
cv.addEventListener("pointerup", release);
cv.addEventListener("pointercancel", release);

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (!screens.lab.hidden) {
    if (live()) {
      exp.step(dt);
      elapsed += dt;
      if (!solved && exp.solved()) onSolved();
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = "#070b1f";
    g.fillRect(0, 0, cv.width, cv.height);
    g.setTransform(scale, 0, 0, scale, offX, offY);
    g.save(); g.beginPath(); g.rect(0, 0, WW, WH); g.clip();
    exp.draw(g, now);
    g.restore();
    const r = exp.readout();
    const ro = $("l-readout");
    if (ro.textContent !== r) { ro.textContent = r; ro.hidden = !r; }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function setPaused(p: boolean) {
  if (screens.lab.hidden || !$("finish").hidden) return;
  paused = p;
  $("pause").hidden = !p;
}
$("btn-pause").addEventListener("click", () => setPaused(!paused));
$("btn-resume").addEventListener("click", () => setPaused(false));
$("btn-restart").addEventListener("click", () => {
  setPaused(false);
  exp = MAKERS[current]();
  exp.reset();
  buildControls(exp.controls);
  toast("Experiment reset");
});
const goHome = () => { setPaused(false); $("finish").hidden = true; renderHome(); show("home"); };
$("btn-quit").addEventListener("click", goHome);
$("btn-back").addEventListener("click", goHome);
window.addEventListener("blur", () => setPaused(true));
document.addEventListener("visibilitychange", () => { if (document.hidden) setPaused(true); });
window.addEventListener("keydown", (ev) => {
  if ((ev.key === "p" || ev.key === "P" || ev.key === "Escape") && !screens.lab.hidden) { setPaused(!paused); ev.preventDefault(); }
});

// ---------- End of the course ----------
function finish() {
  const n = solvedCount();
  const good = meta.filter((e) => prog(e.id).guessed).length;
  const total = meta.reduce((s, e) => s + (prog(e.id).bestTime ?? 0), 0);
  $("f-solved").textContent = `${n}/${meta.length}`;
  $("f-guess").textContent = `${good}/${meta.length}`;
  $("f-time").textContent = `${Math.floor(total / 60)}m ${Math.round(total % 60)}s`;
  $("f-line").textContent = good >= 4 ? "Brilliant guessing. You think like a scientist!" : "Scientists get surprised all the time. That's how they learn.";
  $("finish").hidden = false;
  sfx.solved();
  buzz([40, 50, 40, 50, 90]);
}
$("btn-f-home").addEventListener("click", goHome);
$("btn-f-stay").addEventListener("click", () => { $("finish").hidden = true; });

// ---------- Mute + reset ----------
const muteBtns = document.querySelectorAll<HTMLButtonElement>(".mute");
const paintMute = () => muteBtns.forEach((b) => { b.textContent = isMuted() ? "🔇" : "🔊"; b.setAttribute("aria-label", isMuted() ? "Sound off" : "Sound on"); });
muteBtns.forEach((b) => b.addEventListener("click", () => { unlockAudio(); setMuted(!isMuted()); paintMute(); }));
paintMute();
$("btn-wipe").addEventListener("click", () => {
  const b = $("btn-wipe");
  if (b.dataset.sure) { progress = {}; save(); renderHome(); b.textContent = "Start over"; delete b.dataset.sure; }
  else { b.dataset.sure = "1"; b.textContent = "Tap again to wipe your progress"; }
});

renderHome();
show("home");

declare global { interface Window { __game: unknown } }
window.__game = {
  get exp() { return exp; },
  get step() { return step; },
  get screen() { return Object.entries(screens).find(([, el]) => !el.hidden)?.[0]; },
  get paused() { return paused; },
  open(i: number) { open(i); },
  guess(k: number) { (document.querySelectorAll("#p-options .option")[k] as HTMLElement).click(); },
};
