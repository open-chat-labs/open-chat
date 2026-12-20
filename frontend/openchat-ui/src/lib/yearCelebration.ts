// The streak-year celebration's engine (YearCelebration.svelte mounts it): an imperative animation over a canvas and a
// handful of layers inside the overlay (data-yc="…"). Your year as 365 squares lighting up in a wave (insured days
// outlined), its dates and the CHIT it earned; the squares gather into an ember that drifts to the middle lighting the app
// around it; hold to ignite (the app behind rumbles: the part marked data-yc-shake); let go, a beat of stillness, then the
// burst (flash, shockwave, sparks, a crackle of small bursts, confetti) into the year's badge; embers flow, that year's own
// effect plays, your own streak medallions pop ([data-ub-mine] [data-ub-disc="streak"]), the day count races up and becomes
// the year's name, and the year card settles in. Closing fades the card and the room and lets the particles linger, each
// fading on its own, with the pointer passing through to the app; onClose fires once the last has gone (6s at most).
// Reduced motion: only the card. Ported from the design prototype's lib/YearCelebration (2026-12-17); keep the two in
// step by hand. It is DOM and canvas plumbing; the rules worth testing live in userBadges.ts.

export type CelebrationTier = 1 | 2 | 3 | 4 | 5;

export interface CelebrationOptions {
  /** The current streak, in days (dates count back from today). */
  streak: number;
  /** Resolves the library's resource keys (useT()). */
  t: (key: string, params?: Record<string, string | number>) => string;
  /** BCP 47 locale for numbers and dates. */
  locale?: string;
  /** Days of the celebrated year the streak insurance covered (0-based), outlined in the grid; without it the "not one
   *  missed" / "saved by insurance" line is left out. */
  insuredDays?: number[];
  /** CHIT earned in the celebrated year; the line is left out without it. */
  chit?: number;
  /** Called once the celebration has closed and its last particle has gone. */
  onClose?: () => void;
}

/** What the host can do with a running celebration. */
export interface YearCelebrationEngine {
  /** Plays tier `t` from the start (a replay restarts it). */
  play: (t: CelebrationTier) => void;
  /** Closes as "Keep it going" does: the particles linger, then onClose. */
  dismiss: () => void;
  /** Stops at once (unmount). */
  stop: () => void;
}

/** A year's look (or the day before the first year's): its colour, fill, tint, ring and glow. */
interface Look {
  solid: string;
  fill: string;
  soft: string;
  ring: string | null;
  glow: string | null;
  shim: boolean;
}

/** A year: its look, its name's resource key and the colours its particles take. */
interface Tier extends Look {
  name: string;
  title: string;
  pal: string[];
}

/** A particle the burst leaves: rising embers, sparks, confetti and petals. `f0`/`fd`: its own fade once closing. */
interface Fading {
  life: number;
  max: number;
  f0?: number;
  fd?: number;
}
interface Ember extends Fading { k: "ember"; x: number; y: number; vx: number; vy: number; r: number; c: string; ph: number }
interface Spark extends Fading { k: "spark"; x: number; y: number; px: number; py: number; vx: number; vy: number; c: string; r: number }
interface Confetti extends Fading { k: "conf"; x: number; y: number; vx: number; vy: number; c: string; w: number; h: number; rot: number; vr: number; ph: number; fs: number }
interface Petal extends Fading { k: "petal"; x: number; y: number; vx: number; vy: number; rot: number; vr: number; s: number; c: string; ph: number }
type Particle = Ember | Spark | Confetti | Petal;

/** A mote before the burst: the ember's trail as it drifts, and what the charge pulls in. */
interface Trail { k: "trail"; x: number; y: number; vx: number; vy: number; c: string; life: number; max: number; r: number }
interface Suck { k: "suck"; x: number; y: number; tx: number; ty: number; c: string; life: number; max: number; r: number; sp: number }
type Mote = Trail | Suck;

/** A day's square in the year's grid: its home, its colour, whether insurance covered it, and when the wave lights it. */
interface Cell { hx: number; hy: number; x: number; y: number; s: number; c: string; ins: boolean; on: number; i: number }
interface Grid { cells: Cell[]; x0: number; y0: number; gw: number; gh: number; cell: number }

type PrePhase = "story" | "gather" | "descend" | "hold" | "still";

/** The run up to the burst: the grid, the ember's path and the charge (times in ms from `t0`). */
interface PreState {
  t: CelebrationTier;
  phase: PrePhase;
  t0: number;
  last: number;
  grid: Grid;
  cx: number;
  cy: number;
  ex: number;
  ey: number;
  px: number;
  py: number;
  charge: number;
  holding: boolean;
  rumble: number;
  gatherAt: number;
  descAt: number;
  holdAt: number;
  fullAt: number;
}

/** The burst's effects while they play (times in s from the engine's `t0`). */
interface Effects { tier: CelebrationTier; pal: string[]; spawn: number; aurora: number; beams: number; offAt: number }

interface EngineState {
  root: HTMLElement;
  dummy: HTMLElement;
  onClose: (() => void) | null;
  tier: CelebrationTier;
  timers: ReturnType<typeof setTimeout>[];
  raf: number;
  rumble: number;
  pre: PreState | null;
  parts: Particle[];
  motes: Mote[];
  t0: number;
  fx: Effects | null;
  streak: number;
  closing: boolean;
  closeBy: ReturnType<typeof setTimeout> | undefined;
  passed: { el: HTMLElement; prev: string }[] | null;
}

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ESCAPES[c] ?? c);

export function createYearCelebration(root: HTMLElement, o: CelebrationOptions): YearCelebrationEngine {
  const YC_TIERS: Record<CelebrationTier, Tier> = {
    1: { name: "ui.userBadges.years.amethyst", title: "", solid: "#9C8CFF", fill: "#9C8CFF", soft: "color-mix(in oklch,#9C8CFF 26%,#0e0e12)", ring: null, glow: null, shim: false, pal: ["#9C8CFF", "#C7BDFF", "#7A6BFF", "#FFFFFF"] },
    2: { name: "ui.userBadges.years.rose", title: "", solid: "#FF8FC4", fill: "linear-gradient(135deg,#FF5FA2,#9C8CFF)", soft: "linear-gradient(135deg,rgba(255,95,162,.26),rgba(156,140,255,.26)),#0e0e12", ring: "#FF8FC4", glow: null, shim: false, pal: ["#FF5FA2", "#FF8FC4", "#C78BFF", "#9C8CFF"] },
    3: { name: "ui.userBadges.years.sunset", title: "", solid: "#FFB25A", fill: "linear-gradient(110deg,#FFC94D,#FF7A59,#FF5FA2,#FF7A59,#FFC94D)", soft: "linear-gradient(110deg,rgba(255,201,77,.26),rgba(255,122,89,.26),rgba(255,95,162,.26),rgba(255,122,89,.26),rgba(255,201,77,.26)),#0e0e12", ring: "#FFC94D", glow: "rgba(255,122,89,.55)", shim: true, pal: ["#FFC94D", "#FF7A59", "#FF5FA2", "#FFB25A"] },
    4: { name: "ui.userBadges.years.aurora", title: "", solid: "#5AD8FF", fill: "linear-gradient(110deg,#2EE6A8,#5AD8FF,#9C8CFF,#5AD8FF,#2EE6A8)", soft: "linear-gradient(110deg,rgba(46,230,168,.26),rgba(90,216,255,.26),rgba(156,140,255,.26),rgba(90,216,255,.26),rgba(46,230,168,.26)),#0e0e12", ring: "#5AD8FF", glow: "rgba(90,216,255,.5)", shim: true, pal: ["#2EE6A8", "#5AD8FF", "#9C8CFF", "#B8F5FF"] },
    5: { name: "ui.userBadges.years.prism", title: "", solid: "#FFFFFF", fill: "linear-gradient(110deg,#FFC94D,#FF5FA2,#9C8CFF,#5AD8FF,#2EE6A8,#FFC94D)", soft: "linear-gradient(110deg,rgba(255,201,77,.26),rgba(255,95,162,.26),rgba(156,140,255,.26),rgba(90,216,255,.26),rgba(46,230,168,.26),rgba(255,201,77,.26)),#0e0e12", ring: "conic-gradient(from 210deg,#FFC94D,#FF5FA2,#9C8CFF,#5AD8FF,#2EE6A8,#FFC94D)", glow: "rgba(255,95,162,.6)", shim: true, pal: ["#FFC94D", "#FF5FA2", "#9C8CFF", "#5AD8FF", "#2EE6A8", "#FFFFFF"] },
  };
  // the year after each (Prism's card names Prism again: every year from five keeps it)
  const YC_NEXT: Record<Exclude<CelebrationTier, 5>, CelebrationTier> = { 1: 2, 2: 3, 3: 4, 4: 5 };
  // a 100-day streak's look, for the day before the first year
  const YC_BEFORE: Look = { solid: "#F4F4F8", fill: "#F4F4F8", soft: "color-mix(in oklch,#F4F4F8 26%,#0e0e12)", ring: null, glow: null, shim: false };

  // the room's darkness, the same from the first frame to the card: the ember only lights a pool in it
  const YC_DIM = 0.68;
  const yc: EngineState = { root, dummy: document.createElement("div"), onClose: o.onClose ?? null, tier: 3, timers: [], raf: 0, rumble: 0, pre: null, parts: [], motes: [], t0: 0, fx: null, streak: o.streak, closing: false, closeBy: undefined, passed: null };

  // elements live in the mounted overlay (data-yc="…"); the app behind it marks the part that shakes with data-yc-shake
  function ycFind(id: string): HTMLElement | null {
    const name = id.replace(/^yc-?/, "");
    if (name === "frame") return yc.root;
    if (name === "app") return document.querySelector<HTMLElement>("[data-yc-shake]") || yc.dummy;
    return yc.root ? yc.root.querySelector<HTMLElement>('[data-yc="' + name + '"]') : null;
  }
  // one the overlay always has
  function ycEl(id: string): HTMLElement {
    const el = ycFind(id);
    if (!el) throw new Error("year celebration: no " + id);
    return el;
  }
  function ycIn(parent: HTMLElement, selector: string): HTMLElement {
    const el = parent.querySelector<HTMLElement>(selector);
    if (!el) throw new Error("year celebration: no " + selector);
    return el;
  }
  function ycFxCanvas(): HTMLCanvasElement | null {
    const cv = ycFind("yc-fx");
    return cv instanceof HTMLCanvasElement ? cv : null;
  }
  function ycContext(cv: HTMLCanvasElement): CanvasRenderingContext2D {
    const ctx = cv.getContext("2d");
    if (!ctx) throw new Error("year celebration: no 2d context");
    return ctx;
  }
  function ycLater(ms: number, fn: () => void) { yc.timers.push(setTimeout(fn, ms)); }
  function ycReduced() { return typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches; }

  function ycPaintGlyph(g: HTMLElement, t: 0 | CelebrationTier, holoClass?: string) {
    const p = t === 0 ? YC_BEFORE : YC_TIERS[t];
    const mask = t === 0 ? "var(--icon-flame)" : t >= 5 ? "var(--icon-flame-solid)" : "var(--icon-flame-core)";
    g.style.background = p.fill;
    g.style.backgroundSize = p.shim ? "300% 100%" : "";
    g.style.webkitMask = mask + " center/contain no-repeat";
    g.style.mask = mask + " center/contain no-repeat";
    g.classList.toggle(holoClass || "yc-holo", !!p.shim);
  }

  // a medallion's fill with its year ring drawn inside its edge, so the ring adds no size
  function ycRingFill(p: Look, w: number) {
    const paint = (c: string) => (c.indexOf("gradient") >= 0 ? c : "linear-gradient(" + c + "," + c + ")");
    const m = /^(linear-gradient\(.*\)),(#[0-9a-fA-F]{6})$/.exec(p.soft);
    const fill = m ? m[1] : paint(p.soft), base = m ? m[2] : null;
    const layers = [fill + " padding-box"], sizes = [p.shim ? "300% 100%" : "100% 100%"];
    if (base) { layers.push(paint(base) + " padding-box"); sizes.push("100% 100%"); }
    if (p.ring) { layers.push(paint(p.ring) + " border-box"); sizes.push("100% 100%"); }
    return { background: layers.join(","), backgroundSize: sizes.join(","), border: p.ring ? w + "px solid transparent" : "0" };
  }

  function ycApplyRing(el: HTMLElement, p: Look, w: number) {
    const f = ycRingFill(p, w);
    el.style.background = f.background;
    el.style.backgroundSize = f.backgroundSize;
    el.style.border = f.border;
    el.style.boxSizing = "border-box";
  }

  // your own streak medallions, wherever they show in the app
  function ycBadges() { return Array.from(document.querySelectorAll<HTMLElement>('[data-ub-mine] [data-ub-disc="streak"]')); }

  function ycStop() {
    yc.closing = false;
    clearTimeout(yc.closeBy);
    ycPassThrough(false);
    yc.timers.forEach(clearTimeout);
    yc.timers = [];
    cancelAnimationFrame(yc.raf);
    yc.raf = 0;
    cancelAnimationFrame(yc.rumble);
    yc.pre = null;
    ycHoldOff();
    const st = ycFind("yc-story");
    if (st) { st.getAnimations().forEach((a) => a.cancel()); st.innerHTML = ""; }
    const app = ycFind("yc-app");
    if (app) app.style.transform = "";
    yc.parts = [];
    yc.motes = [];
    yc.fx = null;
    ["yc-dim", "yc-haze", "yc-glow", "yc-sweep", "yc-num", "yc-ring", "yc-medal", "yc-card", "yc-app", "yc-drop", "yc-drop-tail", "yc-flash", "yc-light"].forEach((id) => {
      const el = ycFind(id);
      if (!el) return;
      el.getAnimations().forEach((a) => a.cancel());
      if (id !== "yc-app") el.style.opacity = "0";
    });
    const card = ycFind("yc-card");
    if (card) { card.style.pointerEvents = "none"; card.innerHTML = ""; }
    const cv = ycFxCanvas();
    if (cv) ycContext(cv).clearRect(0, 0, cv.width, cv.height);
  }

  function ycSetTier(t: CelebrationTier) { yc.tier = t; }

  function ycCard(t: CelebrationTier) {
    const p = YC_TIERS[t];
    const days = (365 * t).toLocaleString(o.locale);
    const after = t === 5 ? null : YC_TIERS[YC_NEXT[t]];
    const next = after
      ? esc(o.t("ui.yearCelebration.next", { name: "\u0000", days: 365 })).replace("\u0000", "<b style=\"color:" + after.solid + "\">" + esc(o.t(after.name)) + "</b>")
      : esc(o.t("ui.yearCelebration.keepsPrism", { name: "\u0000" })).replace("\u0000", "<b style=\"color:#fff\">" + esc(o.t(YC_TIERS[5].name)) + "</b>");
    const rf = ycRingFill(p, 2.5);
    const ring = "border:" + rf.border + ";box-sizing:border-box;" + (p.glow ? "box-shadow:0 0 28px 4px " + p.glow : p.ring ? "" : "box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)");
    return (
      "<div style=\"display:flex;flex-direction:column;align-items:center;gap:13px;width:330px;padding:26px 24px 20px;box-sizing:border-box;border-radius:24px;text-align:center;background:radial-gradient(120% 70% at 50% 0%," + (p.glow || "rgba(156,140,255,.25)") + ",transparent 70%),#1a1a21;box-shadow:0 0 0 1px rgba(255,255,255,.08),0 24px 60px rgba(0,0,0,.6);color:#ECECF1\">" +
      "<span class=\"" + (p.shim ? "yc-holo" : "") + "\" style=\"display:grid;place-items:center;width:72px;height:72px;border-radius:50%;background:" + rf.background + ";background-size:" + rf.backgroundSize + ";" + ring + "\"><span class=\"yc-card-g\" style=\"display:block;width:38px;height:38px\"></span></span>" +
      "<span style=\"font:600 10px/1 var(--font-mono);letter-spacing:.1em;text-transform:uppercase;color:" + p.solid + "\">" + esc(o.t("ui.yearCelebration.daysInARow", { days })) + "</span>" +
      "<span style=\"font:800 24px/1.15 var(--font-sans);letter-spacing:-.01em\">" + esc(o.t("ui.yearCelebration.title", { years: t, name: o.t(p.name) })) + "</span>" +
      "<span style=\"font:400 13.5px/1.5 var(--font-sans);color:#B9B9C6\">" + esc(o.t("ui.yearCelebration.body")) + "</span>" +
      "<span style=\"align-self:stretch;margin-top:2px;padding:10px 12px;border-radius:14px;background:rgba(255,255,255,.05);text-align:start;font:500 12.5px/1.3 var(--font-sans);color:#9A9AA8\">" + next + "</span>" +
      "<span style=\"align-self:stretch;display:flex;gap:8px;margin-top:2px\">" +
      "<button type=\"button\" data-yc=\"replay\" style=\"flex:1;display:flex;align-items:center;justify-content:center;gap:8px;height:40px;border:0;border-radius:12px;background:rgba(255,255,255,.08);color:#ECECF1;font:600 13.5px/1 var(--font-sans);cursor:pointer\"><span style=\"display:block;width:13px;height:13px;background:#ECECF1;mask:var(--icon-refresh) center/contain no-repeat;-webkit-mask:var(--icon-refresh) center/contain no-repeat\"></span>" + esc(o.t("ui.yearCelebration.replay")) + "</button>" +
      "<button type=\"button\" data-yc=\"close\" style=\"flex:1;height:40px;border:0;border-radius:12px;background:var(--accent);color:var(--on-accent);font:700 13.5px/1 var(--font-sans);cursor:pointer\">" + esc(o.t("ui.yearCelebration.keepGoing")) + "</button></span></div>"
    );
  }

  function ycShowCard(t: CelebrationTier, instant: boolean) {
    const card = ycEl("yc-card");
    card.innerHTML = ycCard(t);
    ycPaintGlyph(ycIn(card, ".yc-card-g"), t);
    ycIn(card, "[data-yc=replay]").addEventListener("click", () => ycPlay(yc.tier));
    ycIn(card, "[data-yc=close]").addEventListener("click", ycDismiss);
    card.style.pointerEvents = "auto";
    card.animate(
      instant
        ? [{ opacity: 1, transform: "translate(-50%,-50%)" }, { opacity: 1, transform: "translate(-50%,-50%)" }]
        : [{ opacity: 0, transform: "translate(-50%,-46%) scale(.86)" }, { opacity: 1, transform: "translate(-50%,-50%) scale(1.02)", offset: 0.7 }, { opacity: 1, transform: "translate(-50%,-50%) scale(1)" }],
      { duration: instant ? 1 : 520, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" });
  }

  // while the particles linger, clicks go through to the app: the overlay and the host's wrapper(s) around it
  // (the elements that cover the same box, up to the page) stop catching the pointer, and get it back after
  function ycPassThrough(on: boolean) {
    if (on) {
      if (!yc.root || yc.passed) return;
      const box = yc.root.getBoundingClientRect();
      const list: (HTMLElement | null)[] = [yc.root, ycFind("yc-dim")];
      for (let el = yc.root.parentElement; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
        const r = el.getBoundingClientRect();
        if (r.width > box.width + 1 || r.height > box.height + 1) break;
        list.push(el);
      }
      yc.passed = list.filter((el): el is HTMLElement => !!el).map((el) => ({ el, prev: el.style.pointerEvents }));
      yc.passed.forEach((x) => { x.el.style.pointerEvents = "none"; });
    } else if (yc.passed) {
      yc.passed.forEach((x) => { x.el.style.pointerEvents = x.prev; });
      if (yc.root) yc.root.style.pointerEvents = "auto";
      yc.passed = null;
    }
  }

  // each particle's own fade once the card has closed (1 until then)
  const ycF = (p: Fading) => (p.fd ? Math.max(0, 1 - (p.life - (p.f0 ?? 0)) / p.fd) : 1);

  function ycDismiss() {
    if (yc.closing) return;
    // nothing left to linger (reduced motion, or closed before the burst): close now
    const fx = yc.fx;
    if (!fx || ycReduced()) { if (yc.onClose) { const f = yc.onClose; ycStop(); f(); } else ycStop(); return; }
    yc.closing = true;
    ycPassThrough(true);
    // anything with a long life left winks out on its own, one by one, over the next few seconds
    for (const p of yc.parts) {
      const left = (p.max || 600) - p.life;
      if (p.k === "petal" || left > 150) { p.f0 = p.life + Math.random() * 130; p.fd = 30 + Math.random() * 70; }
    }
    yc.closeBy = setTimeout(ycClosed, 6000);
    const fade: KeyframeAnimationOptions = { duration: 380, easing: "ease-out", fill: "forwards" };
    ["yc-card", "yc-dim", "yc-haze", "yc-glow"].forEach((id) => ycEl(id).animate([{ opacity: getComputedStyle(ycEl(id)).opacity }, { opacity: 0 }], fade));
    ycEl("yc-card").style.pointerEvents = "none";
    fx.spawn = 0;
    fx.offAt = (performance.now() - yc.t0) / 1000;
  }

  // the last particle has gone: hand back to the host
  function ycClosed() {
    if (!yc.closing) return;
    yc.closing = false;
    clearTimeout(yc.closeBy);
    if (yc.onClose) { const f = yc.onClose; ycStop(); f(); }
  }

  // ---- particles -----------------------------------------------------------------
  function ycCanvas() {
    const cv = ycFxCanvas();
    if (!cv) throw new Error("year celebration: no canvas");
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const ctx = ycContext(cv);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { cv, ctx, w, h };
  }

  // a soft glow per colour, drawn once and stamped: canvas shadowBlur on hundreds of particles a frame
  // is what made the burst crawl, so nothing in the particle loop uses it
  const ycGlows: Record<string, HTMLCanvasElement> = {};
  function ycGlow(c: string) {
    if (ycGlows[c]) return ycGlows[c];
    const g = document.createElement("canvas"); g.width = g.height = 32;
    const x = ycContext(g), rg = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    rg.addColorStop(0, "#ffffff"); rg.addColorStop(0.18, c); rg.addColorStop(0.45, c + "55"); rg.addColorStop(1, c + "00");
    x.fillStyle = rg; x.fillRect(0, 0, 32, 32);
    return (ycGlows[c] = g);
  }

  function ycPick<T>(a: readonly T[]): T { return a[(Math.random() * a.length) | 0]; }

  // rising embers, falling petals and confetti all drift at 75% of their first speed (YC_DRIFT); lives are
  // stretched to match so they still travel as far
  const YC_DRIFT = 0.75;

  function ycEmber(W: number, H: number, pal: string[], big: boolean): Ember {
    return { k: "ember", x: Math.random() * W, y: H + 6, vx: (Math.random() - 0.5) * 0.4, vy: -(0.7 + Math.random() * (big ? 2.6 : 1.8)) * YC_DRIFT, r: (big ? 1.6 : 1.1) + Math.random() * (big ? 2.6 : 1.8), c: ycPick(pal), life: 0, max: (160 + Math.random() * 140) / YC_DRIFT, ph: Math.random() * 6.28 };
  }

  function ycBurst(cx: number, cy: number, pal: string[], n: number, power: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = power * (0.35 + Math.random() * 0.65);
      yc.parts.push({ k: "spark", x: cx, y: cy, px: cx, py: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c: ycPick(pal), life: 0, max: 50 + Math.random() * 50, r: 1.2 + Math.random() * 1.6 });
    }
  }

  // confetti: paper squares and strips thrown out of the burst, tumbling as they fall
  function ycConfetti(cx: number, cy: number, pal: string[], n: number, power: number) {
    const cols = pal.concat(["#FFFFFF", "#FFFFFF"]);
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.9, v = power * (0.45 + Math.random() * 0.75);
      yc.parts.push({ k: "conf", x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.25, c: ycPick(cols), life: 0, max: (200 + Math.random() * 160) / YC_DRIFT,
        w: 4 + Math.random() * 5, h: Math.random() < 0.35 ? 10 + Math.random() * 6 : 4 + Math.random() * 4, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.3, ph: Math.random() * 6.28, fs: 0.08 + Math.random() * 0.1 });
    }
  }

  // crackle: small bursts going off around the main one, a beat after it
  function ycCrackle(cx: number, cy: number, pal: string[], R: number, power: number) {
    const n = 7, a0 = Math.random() * 6.28;
    for (let k = 0; k < n; k++) {
      ycLater(140 + k * 55 + Math.random() * 60, () => {
        if (!yc.fx) return;
        const a = a0 + (k / n) * 6.283 + (Math.random() - 0.5) * 0.5, d = R * (0.75 + Math.random() * 0.5);
        ycBurst(cx + Math.cos(a) * d, cy + Math.sin(a) * d, pal, 26, power * 0.42);
      });
    }
  }

  function ycPetals(W: number, pal: string[], n: number) {
    for (let i = 0; i < n; i++) {
      yc.parts.push({ k: "petal", x: Math.random() * W, y: -20 - Math.random() * 220, vx: (0.2 + Math.random() * 0.6) * YC_DRIFT, vy: (0.7 + Math.random() * 1.1) * YC_DRIFT, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.08 * YC_DRIFT, s: 5 + Math.random() * 6, c: ycPick(pal), life: 0, max: 600 / YC_DRIFT, ph: Math.random() * 6.28 });
    }
  }

  function ycLoop() {
    const { ctx, w: W, h: H } = ycCanvas();
    const fx = yc.fx;
    if (!fx) return;
    const now = performance.now(), t = (now - yc.t0) / 1000;
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";

    // embers from the bottom edge: heavy for the first seconds, then a soft trickle while the card shows
    const rate = fx.spawn * (t < 3.2 ? 1 : 0.25);
    for (let i = 0; i < rate; i++) if (Math.random() < 0.9) yc.parts.push(ycEmber(W, H, fx.pal, fx.tier === 3));

    // Aurora: ribbons across the top
    if (fx.tier === 4 && fx.aurora > 0) {
      fx.aurora = Math.min(1, fx.aurora + 0.012);
      for (let b = 0; b < 3; b++) {
        const grad = ctx.createLinearGradient(0, 0, W, 0);
        fx.pal.forEach((c, i) => grad.addColorStop(i / (fx.pal.length - 1), c));
        ctx.save();
        ctx.globalAlpha = 0.16 * fx.aurora * (fx.spawn ? 1 : Math.max(0, 1 - (t - fx.offAt) / 0.6));
        ctx.filter = "blur(14px)";
        ctx.fillStyle = grad;
        ctx.beginPath();
        const base = 40 + b * 38, amp = 26 + b * 8, sp = 0.6 + b * 0.25;
        for (let x = 0; x <= W; x += 20) ctx.lineTo(x, base + Math.sin(x / 130 + t * sp + b) * amp);
        for (let x = W; x >= 0; x -= 20) ctx.lineTo(x, base + 70 + Math.sin(x / 110 + t * sp * 1.3 + b * 2) * amp * 1.2);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // Prism: beams from the medallion after the sweep
    if (fx.tier === 5 && fx.beams > 0) {
      const a0 = t * 0.35;
      const alpha = Math.min(1, fx.beams) * (fx.spawn ? 1 : Math.max(0, 1 - (t - fx.offAt) / 0.6));
      fx.beams += 0.02;
      fx.pal.forEach((c, i) => {
        const a = a0 + (i / fx.pal.length) * Math.PI * 2;
        const g = ctx.createLinearGradient(W / 2, H / 2, W / 2 + Math.cos(a) * W * 0.6, H / 2 + Math.sin(a) * W * 0.6);
        g.addColorStop(0, c);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.save();
        ctx.globalAlpha = 0.22 * alpha;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(W / 2, H / 2);
        ctx.arc(W / 2, H / 2, W * 0.7, a - 0.09, a + 0.09);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      });
    }

    const keep: Particle[] = [];
    for (const p of yc.parts) {
      p.life++;
      if (p.k === "ember") {
        p.x += p.vx + Math.sin(p.ph + p.life * YC_DRIFT / 18) * 0.35 * YC_DRIFT;
        p.y += p.vy;
        const a = Math.max(0, Math.min(1, p.life / 20)) * Math.max(0, 1 - p.life / p.max) * ycF(p);
        ctx.globalAlpha = a;
        const gs = p.r * 6;
        ctx.drawImage(ycGlow(p.c), p.x - gs / 2, p.y - gs / 2, gs, gs);
        if (p.life < p.max && p.y > -10 && ycF(p) > 0) keep.push(p);
      } else if (p.k === "spark") {
        p.px = p.x; p.py = p.y;
        p.vx *= 0.955; p.vy = p.vy * 0.955 + 0.06;
        p.x += p.vx; p.y += p.vy;
        ctx.globalAlpha = Math.max(0, 1 - p.life / p.max) * ycF(p);
        ctx.strokeStyle = p.c;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(p.px - p.vx * 2, p.py - p.vy * 2);
        ctx.lineTo(p.x, p.y);
        // a wide faint stroke under a thin bright one reads as the glow
        const sa = ctx.globalAlpha;
        ctx.globalAlpha = sa * 0.28; ctx.lineWidth = p.r * 3.2; ctx.stroke();
        ctx.globalAlpha = sa; ctx.lineWidth = p.r; ctx.stroke();
        if (p.life < p.max && ycF(p) > 0) keep.push(p);
      } else if (p.k === "conf") {
        p.vx *= 0.965; p.vy = p.vy * 0.965 + 0.13 * YC_DRIFT;
        p.x += p.vx + Math.sin(p.ph + p.life * p.fs) * 0.6; p.y += p.vy;
        p.rot += p.vr * (0.4 + Math.min(1, Math.hypot(p.vx, p.vy) / 4));
        ctx.save();
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = Math.min(1, (p.max - p.life) / 50) * (p.y > H - 40 ? Math.max(0, (H - p.y) / 40) : 1) * ycF(p);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.cos(p.ph + p.life * p.fs * 2.2));
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
        if (p.life < p.max && p.y < H + 20 && ycF(p) > 0) keep.push(p);
      } else if (p.k === "petal") {
        p.x += p.vx + Math.sin(p.ph + p.life * YC_DRIFT / 30) * 0.8 * YC_DRIFT;
        p.y += p.vy;
        p.rot += p.vr;
        ctx.save();
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 0.85 * Math.min(1, p.life / 20) * (p.y > H - 60 ? Math.max(0, (H - p.y) / 60) : 1) * ycF(p);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.sin(p.life / 22 + p.ph)));
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.s, p.s * 0.6, 0, 0, 6.283);
        ctx.fill();
        ctx.restore();
        if (p.y < H + 10 && ycF(p) > 0) keep.push(p);
      }
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    yc.parts = keep;
    if (fx.spawn || keep.length || (fx.tier === 4 && t - fx.offAt < 0.7)) yc.raf = requestAnimationFrame(ycLoop);
    else if (yc.closing) ycClosed();
  }

  // ---- the sequence ---------------------------------------------------------------
  // story: your year as a grid of days, lighting up in a wave · it pulls together into an ember ·
  // the ember drifts down, lighting the app around it · it waits: hold to ignite · a beat of
  // stillness · the burst

  // the day year t was reached, counting back from today along the current streak
  function ycReachedOn(t: CelebrationTier) { const d = new Date(); d.setDate(d.getDate() - (yc.streak - 365 * t)); return d; }
  function ycFmt(d: Date) { return d.toLocaleDateString(o.locale, { day: "numeric", month: "short", year: "numeric" }); }

  function ycStoryLines(t: CelebrationTier): string[] {
    const reached = ycReachedOn(t);
    const from = new Date(reached); from.setDate(from.getDate() - 365);
    const ins = (o.insuredDays ?? []).length;
    return [
      ycFmt(from) + "  →  " + ycFmt(reached),
      // without the insured days (not known) the line is left out: "not one missed" might not be so
      ...(o.insuredDays != null ? [ins ? o.t("ui.yearCelebration.daysInsured", { count: ins }) : o.t("ui.yearCelebration.noneMissed")] : []),
      ...(o.chit != null ? [o.t("ui.yearCelebration.chitThisYear", { amount: o.chit.toLocaleString(o.locale) })] : []),
    ];
  }

  function ycGrid(t: CelebrationTier, W: number, H: number): Grid {
    // 53 weeks across; on a narrow screen the squares shrink to fit
    const unit = Math.max(5, Math.min(12, Math.floor((W - 32) / 53))), cols = 53, rows = 7, cell = unit - (unit >= 9 ? 3 : 2), gap = unit - cell, gw = cols * (cell + gap) - gap, gh = rows * (cell + gap) - gap;
    const x0 = (W - gw) / 2, y0 = Math.max(74, Math.round(H * 0.16));
    const from = new Date(ycReachedOn(t)); from.setDate(from.getDate() - 365);
    const off = (from.getDay() + 6) % 7;
    const insured = new Set(o.insuredDays ?? []);
    const pal = YC_TIERS[t].pal;
    const cells: Cell[] = [];
    for (let i = 0; i < 365; i++) {
      const k = i + off, c = Math.floor(k / rows), r = k % rows;
      cells.push({ hx: x0 + c * (cell + gap), hy: y0 + r * (cell + gap), x: 0, y: 0, s: cell, c: pal[(i * 7 + r) % pal.length], ins: insured.has(i), on: 120 + c * 24 + r * 6, i });
    }
    return { cells, x0, y0, gw, gh, cell };
  }

  function ycPre() {
    const { ctx, w: W, h: H } = ycCanvas();
    const s = yc.pre;
    if (!s) return;
    const now = performance.now(), el = now - s.t0, dt = Math.min(120, now - (s.last || now)) / 1000;
    s.last = now;
    ctx.clearRect(0, 0, W, H);
    const p = YC_TIERS[s.t];

    // the grid: the wave lights each day, then the days fly into the ember
    if (s.phase === "story" || s.phase === "gather") {
      for (const c of s.grid.cells) {
        let x = c.hx, y = c.hy, size = c.s, a = 0.07;
        const lit = el - c.on;
        if (lit > 0) a = Math.min(1, 0.25 + lit / 220);
        if (s.phase === "gather") {
          const d = Math.hypot(c.hx - s.ex, c.hy - s.ey);
          const k = Math.max(0, Math.min(1, (el - s.gatherAt - (600 - d) * 0.9) / 520));
          const e = k * k * k;
          x = c.hx + (s.ex - c.hx) * e; y = c.hy + (s.ey - c.hy) * e; size = c.s * (1 - 0.8 * e);
          a = 1 - e * 0.3;
          if (k >= 1) continue;
        }
        const pop = lit > 0 && lit < 180 ? 1 + 0.35 * Math.sin((lit / 180) * Math.PI) : 1;
        const sz = size * pop;
        ctx.globalAlpha = a;
        if (c.ins && lit > 0) {
          ctx.strokeStyle = "#ECECF1"; ctx.lineWidth = 1.5;
          ctx.strokeRect(x + (size - sz) / 2 + 1, y + (size - sz) / 2 + 1, sz - 2, sz - 2);
        } else {
          ctx.fillStyle = lit > 0 ? c.c : "#ffffff";
          ctx.beginPath();
          ctx.roundRect(x + (size - sz) / 2, y + (size - sz) / 2, sz, sz, 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      if (s.phase === "gather" && el - s.gatherAt > 1150) {
        s.phase = "descend"; s.descAt = el; ycStoryOut();
      }
    }

    // the ember: gathered at the grid's centre, it drifts down to the middle
    if (s.phase === "gather" || s.phase === "descend" || s.phase === "hold" || s.phase === "still") {
      let ex = s.ex, ey = s.ey, glow = 1;
      if (s.phase === "gather") glow = Math.max(0, Math.min(1, (el - s.gatherAt - 300) / 700));
      if (s.phase === "descend") {
        const k = Math.min(1, (el - s.descAt) / 2600), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        ey = s.ey + (s.cy - s.ey) * e;
        ex = s.cx + Math.sin(k * Math.PI * 2.2) * 26 * (1 - k);
        s.rumble = 1.6 * k;
        if (Math.random() < 0.6) yc.motes.push({ k: "trail", x: ex + (Math.random() - 0.5) * 6, y: ey, vx: (Math.random() - 0.5) * 0.4, vy: -0.3 - Math.random() * 0.5, c: ycPick(p.pal), life: 0, max: 40 + Math.random() * 30, r: 1 + Math.random() * 1.5 });
        if (k >= 1) { s.phase = "hold"; s.holdAt = el; ycHoldOn(); }
      }
      if (s.phase === "hold" || s.phase === "still") { ex = s.cx; ey = s.cy; }
      s.px = ex; s.py = ey;

      // holding charges it; letting go early lets it cool
      if (s.phase === "hold" && !s.holding && s.fullAt) { ycIgnite(); }
      if (s.phase === "hold") {
        s.charge = Math.max(0, Math.min(1, s.charge + (s.holding ? dt / 1.5 : -dt / 0.7)));
        s.rumble = 1.6 + 9 * Math.pow(s.charge, 1.6);
        if (s.holding) for (let i = 0; i < 1 + s.charge * 5; i++) {
          const a = Math.random() * 6.283, r = 160 + Math.random() * 220;
          yc.motes.push({ k: "suck", x: ex + Math.cos(a) * r, y: ey + Math.sin(a) * r, tx: ex, ty: ey, c: ycPick(p.pal), life: 0, max: 60, r: 1 + Math.random() * 1.6, sp: 0.04 + Math.random() * 0.05 });
        }
        if (s.charge >= 1) {
          if (!s.fullAt) { s.fullAt = el; ycHoldLabel(o.t("ui.yearCelebration.letGo")); }
          if (!s.holding || el - s.fullAt > 1600) ycIgnite();
        } else if (s.fullAt) { s.fullAt = 0; ycHoldLabel(o.t("ui.yearCelebration.hold")); }
        ycHoldRing(s.charge);
      }
      if (s.phase === "still") s.rumble = 0;

      // light the app around it, like a flame carried through a dark room
      const lightR = 150 + 120 * (s.charge || 0);
      ycEl("yc-dim").style.background = "radial-gradient(" + lightR + "px " + lightR + "px at " + ex + "px " + ey + "px,rgba(4,4,8," + (YC_DIM - (YC_DIM - 0.25) * glow).toFixed(3) + "),rgba(4,4,8," + YC_DIM + "))";
      ycEl("yc-light").style.background = "radial-gradient(" + (lightR * 0.9) + "px " + (lightR * 0.9) + "px at " + ex + "px " + ey + "px," + p.solid + "40,transparent 70%)";
      ycEl("yc-light").style.opacity = String(glow);

      const flick = 1 + Math.sin(el / 60) * 0.08 + Math.sin(el / 23) * 0.05;
      const r = (5 + 9 * (s.charge || 0)) * flick * glow;
      ctx.globalCompositeOperation = "lighter";
      ctx.shadowColor = p.solid; ctx.shadowBlur = 30 + 40 * (s.charge || 0);
      const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, r * 3);
      g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, p.solid); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.globalAlpha = glow;
      ctx.beginPath(); ctx.arc(ex, ey, r * 3, 0, 6.283); ctx.fill();
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    }

    // small particles: the ember's trail, and what the charge pulls in
    const frozen = s.phase === "still";
    const keep: Mote[] = [];
    ctx.globalCompositeOperation = "lighter";
    for (const q of yc.motes) {
      if (!frozen) {
        q.life++;
        if (q.k === "suck") { q.x += (q.tx - q.x) * q.sp * 2; q.y += (q.ty - q.y) * q.sp * 2; }
        else { q.x += q.vx; q.y += q.vy; }
      }
      ctx.globalAlpha = Math.max(0, 1 - q.life / q.max);
      ctx.fillStyle = q.c;
      ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 6.283); ctx.fill();
      if (frozen || (q.life < q.max && !(q.k === "suck" && Math.hypot(q.x - q.tx, q.y - q.ty) < 6))) keep.push(q);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    yc.motes = keep;

    const app = ycEl("yc-app");
    const ri = s.rumble || 0;
    app.style.transform = ri > 0.05 ? "translate(" + ((Math.random() - 0.5) * 2 * ri).toFixed(2) + "px," + ((Math.random() - 0.5) * 2 * ri).toFixed(2) + "px)" : "";

    if (yc.pre) yc.rumble = requestAnimationFrame(ycPre);
  }

  function ycStoryIn(t: CelebrationTier) {
    const pre = yc.pre;
    if (!pre) return;
    const st = ycEl("yc-story");
    const lines = ycStoryLines(t);
    st.innerHTML = lines.map((l, i) => "<span data-i=\"" + i + "\" style=\"display:block;opacity:0;font:" + (i === 0 ? "600 12px/1 var(--font-mono);letter-spacing:.08em;color:#9A9AA8" : "700 18px/1.2 var(--font-sans);color:#ECECF1") + "\">" + esc(l) + "</span>").join("");
    st.style.top = (pre.grid.y0 + pre.grid.gh + 22) + "px";
    st.style.opacity = "1";
    Array.from(st.children).forEach((c, i) => ycLater(500 + i * 650, () => c.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" })));
  }
  function ycStoryOut() { const st = ycEl("yc-story"); st.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: "forwards" }); }

  function ycHoldOn() {
    const pre = yc.pre;
    if (!pre) return;
    const h = ycEl("yc-hold");
    h.style.left = (pre.cx - 70) + "px";
    h.style.top = (pre.cy - 70) + "px";
    h.style.display = "block";
    h.animate([{ opacity: 0, transform: "scale(.8)" }, { opacity: 1, transform: "scale(1)" }], { duration: 400, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" });
    ycHoldLabel(o.t("ui.yearCelebration.hold"));
    h.focus({ preventScroll: true });
  }
  function ycHoldLabel(txt: string) { const l = ycFind("yc-hold-l"); if (l) l.textContent = txt; }
  function ycHoldRing(c: number) {
    const pre = yc.pre;
    if (!pre) return;
    const p = YC_TIERS[pre.t];
    ycEl("yc-hold-r").style.background = "conic-gradient(" + p.solid + " " + (c * 360) + "deg,rgba(255,255,255,.14) 0)";
  }
  function ycHoldOff() {
    const h = ycFind("yc-hold");
    if (!h) return;
    h.getAnimations().forEach((a) => a.cancel());
    h.style.display = "none";
  }

  function ycHoldBind() {
    const h = ycFind("yc-hold");
    if (!h || h.dataset.bound) return;
    h.dataset.bound = "1";
    const down = (e?: Event) => { if (yc.pre && yc.pre.phase === "hold") { yc.pre.holding = true; if (e && e.preventDefault) e.preventDefault(); } };
    const up = () => {
      if (!yc.pre) return;
      yc.pre.holding = false;
      if (yc.pre.phase === "hold" && yc.pre.charge >= 1) ycIgnite();
    };
    h.addEventListener("pointerdown", (e: PointerEvent) => { h.setPointerCapture?.(e.pointerId); down(e); });
    h.addEventListener("pointerup", up);
    h.addEventListener("pointercancel", up);
    h.addEventListener("keydown", (e: KeyboardEvent) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!e.repeat) down(); } });
    h.addEventListener("keyup", (e: KeyboardEvent) => { if (e.key === " " || e.key === "Enter") up(); });
  }

  // letting go: everything stops for a breath, then it goes
  function ycIgnite() {
    const s = yc.pre;
    if (!s || s.phase !== "hold") return;
    s.phase = "still";
    s.holding = false;
    ycHoldOff();
    ycEl("yc-dim").animate([{ filter: "none" }, { filter: "brightness(.7)" }], { duration: 120, fill: "forwards" });
    ycLater(380, () => {
      cancelAnimationFrame(yc.rumble);
      const t = s.t, cx = s.cx, cy = s.cy;
      yc.pre = null;
      yc.motes = [];
      ycEl("yc-dim").getAnimations().forEach((a) => a.cancel());
      ycEl("yc-dim").style.opacity = "1";
      ycEl("yc-dim").style.background = "radial-gradient(70% 70% at 50% 50%,rgba(4,4,8,.45),rgba(4,4,8," + YC_DIM + "))";
      ycEl("yc-light").animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, fill: "forwards" });
      ycEl("yc-app").style.transform = "";
      ycBoom(t, cx, cy);
    });
  }

  function ycPlay(t: CelebrationTier) {
    ycStop();
    ycSetTier(t);
    ycHoldBind();
    const frame = ycFind("yc-frame");
    if (!frame) return;
    const idle = ycFind("yc-idle");
    if (idle) idle.style.display = "none";
    if (ycReduced()) {
      ycEl("yc-dim").style.opacity = "1";
      ycShowCard(t, true);
      return;
    }
    // layout size, not the on-screen one: the canvas zooms the page
    const W = frame.offsetWidth, H = frame.offsetHeight;
    ycEl("yc-dim").style.background = "rgba(4,4,8," + YC_DIM + ")";
    ycEl("yc-dim").animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, fill: "forwards" });
    const grid = ycGrid(t, W, H);
    yc.pre = { t, phase: "story", t0: performance.now(), last: 0, grid, cx: W / 2, cy: H / 2 - 16, ex: W / 2, ey: grid.y0 + grid.gh / 2, px: 0, py: 0, charge: 0, holding: false, rumble: 0, gatherAt: 0, descAt: 0, holdAt: 0, fullAt: 0 };
    ycStoryIn(t);
    yc.rumble = requestAnimationFrame(ycPre);
    // the wave takes about 1.6s; the lines read for a moment more, then the days gather
    ycLater(3400, () => { if (yc.pre) { yc.pre.phase = "gather"; yc.pre.gatherAt = performance.now() - yc.pre.t0; } });
  }

  // the burst, and what follows it
  function ycBoom(t: CelebrationTier, cx: number, cy: number) {
    const p = YC_TIERS[t];
    const frame = ycEl("yc-frame");
    const fr = frame.getBoundingClientRect();
    const W = frame.offsetWidth, H = frame.offsetHeight;
    // the page may be zoomed: screen distances back to the frame's own pixels
    const zoom = fr.width / W || 1;
    const keep: KeyframeAnimationOptions = { fill: "forwards" };
    ycEl("yc-haze").animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, ...keep });
    ycEl("yc-app").animate([
      { transform: "translate(0,0) scale(1)" }, { transform: "translate(0,12px) scale(.98)" }, { transform: "translate(-8px,-7px)" },
      { transform: "translate(6px,4px)" }, { transform: "translate(-3px,-1px)" }, { transform: "translate(0,0)" },
    ], { duration: 600, easing: "ease-out" });
    const flash = ycEl("yc-flash");
    flash.style.background = "radial-gradient(62% 80% at 50% " + (cy / H * 100) + "%,rgba(255,255,255,.95)," + p.solid + "88 35%,transparent 70%)";
    flash.animate([{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 0 }], { duration: 800, easing: "ease-out" });
    const ring = ycEl("yc-ring");
    ring.style.boxShadow = "0 0 0 3px " + p.solid + ",0 0 30px 6px " + (p.glow || p.solid + "66");
    ring.style.top = cy + "px";
    ring.animate([{ opacity: 0.95, transform: "scale(.3)" }, { opacity: 0, transform: "scale(" + Math.max(5.5, Math.min(W, H) / 70).toFixed(1) + ")" }], { duration: 1100, easing: "cubic-bezier(.2,.8,.2,1)" });

    const medal = ycEl("yc-medal");
    ycApplyRing(medal, p, 3.5);
    medal.classList.toggle("yc-holo", p.shim);
    medal.style.boxShadow = p.glow ? "0 0 40px 8px " + p.glow : p.ring ? "0 0 40px 6px " + p.solid + "55" : "inset 0 0 0 2px rgba(255,255,255,.15),0 0 40px 6px " + p.solid + "55";
    ycPaintGlyph(ycEl("yc-medal-g"), t);
    const mx = cx - 56, my = cy - 56;
    medal.animate([
      { opacity: 0, transform: "translate(" + mx + "px," + my + "px) scale(.15)" },
      { opacity: 1, transform: "translate(" + mx + "px," + my + "px) scale(1.3)", offset: 0.45 },
      { opacity: 1, transform: "translate(" + mx + "px," + my + "px) scale(.95)", offset: 0.75 },
      { opacity: 1, transform: "translate(" + mx + "px," + my + "px) scale(1)" },
    ], { duration: 620, easing: "cubic-bezier(.2,.8,.2,1)", ...keep });

    yc.t0 = performance.now();
    const fx: Effects = { tier: t, pal: p.pal, spawn: t === 3 ? 3 : 2, aurora: 0, beams: 0, offAt: 99 };
    yc.fx = fx;
    // bigger on bigger screens: the burst reaches about the same share of the frame on a phone and a desktop
    const pow = Math.max(11, Math.min(20, Math.min(W, H) / 42));
    ycBurst(cx, cy, p.pal, t === 1 ? 260 : 200, pow * (t === 1 ? 1.15 : 1));
    ycBurst(cx, cy, ["#FFFFFF"], 40, pow * 0.6);
    ycCrackle(cx, cy, p.pal, Math.min(W, H) * 0.24, pow);
    ycConfetti(cx, cy, p.pal, Math.round(Math.min(220, Math.max(110, W / 6))), pow * 1.1);
    yc.raf = requestAnimationFrame(ycLoop);
    if (t === 2) ycPetals(W, p.pal, 90);
    if (t === 3) {
      const g = ycEl("yc-glow");
      g.style.background = "radial-gradient(50% 60% at 50% 100%,rgba(255,201,77,.55),rgba(255,122,89,.35) 40%,rgba(255,95,162,.15) 65%,transparent 80%)";
      g.animate([{ opacity: 0, transform: "translateY(30%)" }, { opacity: 1, transform: "translateY(0)" }], { duration: 1500, easing: "cubic-bezier(.2,.8,.2,1)", ...keep });
    }
    if (t === 4) fx.aurora = 0.01;
    if (t === 5) {
      const sw = ycEl("yc-sweep");
      sw.style.background = "linear-gradient(90deg,transparent,rgba(255,201,77,.5),rgba(255,95,162,.5),rgba(156,140,255,.5),rgba(90,216,255,.5),rgba(46,230,168,.5),transparent)";
      sw.animate([{ opacity: 1, transform: "translateX(-120%) skewX(-18deg)" }, { opacity: 1, transform: "translateX(260%) skewX(-18deg)" }], { duration: 950, easing: "cubic-bezier(.4,0,.2,1)" });
      ycLater(500, () => { if (yc.fx) yc.fx.beams = 0.01; });
    }

    ycBadges().forEach((b) => {
      const r = b.getBoundingClientRect();
      const bx = (r.left - fr.left + r.width / 2) / zoom, by = (r.top - fr.top + r.height / 2) / zoom;
      const d = Math.hypot(bx - cx, by - cy);
      ycLater(200 + d * 1.3, () => {
        b.animate([{ transform: "scale(1)" }, { transform: "scale(1.9)", offset: 0.35 }, { transform: "scale(1)" }], { duration: 520, easing: "cubic-bezier(.2,.8,.2,1)" });
        ycBurst(bx, by, p.pal, 10, 3.2);
      });
    });

    const num = ycEl("yc-num");
    num.style.top = "50%";
    ycLater(250, () => {
      num.style.background = p.fill;
      num.style.backgroundSize = p.shim ? "300% 100%" : "";
      num.style.webkitBackgroundClip = "text";
      num.style.backgroundClip = "text";
      num.style.color = "transparent";
      num.style.fontSize = Math.round(Math.min(150, W * 0.3)) + "px";
      num.classList.toggle("yc-holo", p.shim);
      num.animate([{ opacity: 0, transform: "translateY(-50%) scale(.8)" }, { opacity: 0.32, transform: "translateY(-50%) scale(1)" }], { duration: 300, ...keep });
      const end = 365 * t, start = performance.now();
      const tick = () => {
        const k = Math.min(1, (performance.now() - start) / 1300);
        num.textContent = Math.round(end * (1 - Math.pow(1 - k, 3))).toLocaleString(o.locale);
        if (k < 1 && yc.fx) yc.timers.push(setTimeout(tick, 16));
      };
      tick();
    });
    ycLater(1750, () => {
      num.animate([{ opacity: 0.32, transform: "translateY(-50%) scale(1)" }, { opacity: 0, transform: "translateY(-50%) scale(1.15)" }], { duration: 200, ...keep });
      ycLater(200, () => {
        num.textContent = o.t("ui.userBadges.streakYearsEyebrow", { name: o.t(p.name), years: t }).toUpperCase();
        num.style.fontSize = Math.round(Math.min(54, W * 0.085)) + "px";
        num.style.top = (cy + 110) + "px";
        num.animate([{ opacity: 0, transform: "translateY(-50%) scale(.9)" }, { opacity: 1, transform: "translateY(-50%) scale(1)" }], { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)", ...keep });
      });
    });
    ycLater(4300, () => {
      const out: KeyframeAnimationOptions = { duration: 350, easing: "ease-in", ...keep };
      ycEl("yc-medal").animate([{ opacity: 1 }, { opacity: 0 }], out);
      num.animate([{ opacity: 1 }, { opacity: 0 }], out);
      ycShowCard(t, false);
    });
    ycLater(5600, () => {
      if (!yc.fx) return;
      yc.fx.spawn = 0.6;
      yc.fx.offAt = (performance.now() - yc.t0) / 1000;
    });
  }

  return {
    play: (t: CelebrationTier) => ycPlay(t),
    dismiss: () => ycDismiss(),
    stop: () => ycStop(),
  };
}
