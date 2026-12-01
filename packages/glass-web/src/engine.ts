import type { LiquidController } from "./controller";
import { BLOB_COUNT, floatBlobs, lightBase } from "./liquid";
import { frameIsDue, Governor, isSoftwareRenderer, nextFrameDue, QUALITY } from "./governor";
import { FULL_VS, LIQUID_FS } from "./shaders";
import type { FallbackReason } from "./tier";

/**
 * The liquid world's WebGL engine: one canvas, one full-screen pass. A trimmed port of SplitIT's
 * engine (src/lib/glass/engine.ts): the wall only (no glass-surface canvas), with its frame pacing,
 * governor, pointer-leaning light, colour and touch ripples, context-loss handling and pause rules.
 * Loaded on demand by LiquidWorld, so it never weighs on the first view.
 */

export interface EngineStats {
  gpu: string;
  level: number;
  levelName: string;
  /** Frames per second the page achieved (every requestAnimationFrame), over the last ~2 s. */
  fps: number;
  /** 95th-percentile frame interval over the same window, ms. */
  p95Ms: number;
  /** Liquid frames drawn so far. */
  drawn: number;
  width: number;
  height: number;
}

interface Options {
  interactive: boolean;
  /** Called when the engine gives up and the CSS poster should take over. */
  onFallback: (reason: FallbackReason) => void;
  onPainted: () => void;
}

const UNIFORMS = [
  "uView",
  "uL",
  "uT",
  "uGloss",
  "uTouchA",
  "uFlash",
  "uA0",
  "uA1",
  "uC1",
  "uC2",
  "uA0p",
  "uA1p",
  "uC1p",
  "uC2p",
  "uGlow",
  "uRip",
  "uTouch",
  "uBl",
  "uMood",
] as const;
type Uniform = (typeof UNIFORMS)[number];

const LEVEL_KEY = "ff-liquid-level";
const TOUCH_MS = 850;
const RING = 120;
const GIVE_UP_AFTER_LOSSES = 3;

function readLevel(): number | null {
  try {
    const raw = window.localStorage.getItem(LEVEL_KEY);
    const n = raw === null ? NaN : Number(raw);
    return Number.isInteger(n) && n >= 0 && n < QUALITY.length ? n : null;
  } catch {
    return null;
  }
}

function saveLevel(level: number) {
  try {
    window.localStorage.setItem(LEVEL_KEY, String(level));
  } catch {
    /* private mode: the governor simply starts again next time */
  }
}

export class LiquidEngine {
  private gl: WebGLRenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private u = {} as Record<Uniform, WebGLUniformLocation | null>;
  private governor: Governor;
  private raf = 0;
  private frameDue = 0;
  private lastPaced = 0;
  private lastRaf = 0;
  private ring = new Float32Array(RING);
  private ringAt = 0;
  private ringFull = false;
  private paced = 0;
  private drawn = 0;
  private painted = false;
  private losses = 0;
  private destroyed = false;
  private paused = false;
  private hidden = false;
  private offscreen = false;
  private gpu = "";
  private cssW = 1;
  private cssH = 1;
  private rect = { left: 0, top: 0 };
  /** Set by a scroll; the rect is read again only when a pointer needs it, never during the scroll. */
  private rectDirty = false;
  private blobs = new Float32Array(BLOB_COUNT * 3);
  private light: [number, number] = [-0.5, -0.85];
  private lean: [number, number] = [0, 0];
  private touch: { x: number; y: number; t0: number } | null = null;
  private visibility: IntersectionObserver | null = null;
  private resize: ResizeObserver | null = null;
  private unsubscribe: () => void;

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly controller: LiquidController,
    private readonly options: Options,
  ) {
    this.governor = new Governor(readLevel() ?? (navigator.maxTouchPoints > 0 ? 2 : 1));
    this.unsubscribe = controller.subscribe(this.onChange);
  }

  /** An engine, or null when this device should get the CSS poster instead. */
  static create(
    canvas: HTMLCanvasElement,
    controller: LiquidController,
    options: Options,
  ): LiquidEngine | { fallback: FallbackReason } {
    const engine = new LiquidEngine(canvas, controller, options);
    const failure = engine.setUpGl();
    if (failure) {
      engine.destroy();
      return { fallback: failure };
    }
    engine.listen();
    engine.start();
    return engine;
  }

  /* ── GPU ─────────────────────────────────────────────────── */

  private setUpGl(): FallbackReason | null {
    const gl = this.canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      powerPreference: "low-power",
      failIfMajorPerformanceCaveat: true,
    });
    if (!gl) return "no-webgl";
    this.gl = gl;
    const debug = gl.getExtension("WEBGL_debug_renderer_info");
    if (debug) this.gpu = String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL));
    // A software renderer is worse than the CSS poster; the caveat flag doesn't catch SwiftShader.
    if (isSoftwareRenderer(this.gpu)) return "software-gpu";
    const program = this.link(gl);
    if (!program) return "no-webgl";
    this.program = program;
    gl.useProgram(program);
    for (const name of UNIFORMS) this.u[name] = gl.getUniformLocation(program, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    return null;
  }

  private link(gl: WebGLRenderingContext): WebGLProgram | null {
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
        console.warn("LiquidWorld shader:", gl.getShaderInfoLog(shader));
        return null;
      }
      return shader;
    };
    const vs = compile(gl.VERTEX_SHADER, FULL_VS);
    const fs = compile(gl.FRAGMENT_SHADER, LIQUID_FS);
    const prog = gl.createProgram();
    if (!vs || !fs || !prog) return null;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.bindAttribLocation(prog, 0, "a");
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS) && !gl.isContextLost()) {
      console.warn("LiquidWorld program:", gl.getProgramInfoLog(prog));
      return null;
    }
    return prog;
  }

  /* ── Events ──────────────────────────────────────────────── */

  private listen() {
    this.canvas.addEventListener("webglcontextlost", this.onLost);
    this.canvas.addEventListener("webglcontextrestored", this.onRestored);
    document.addEventListener("visibilitychange", this.onVisibility);
    window.addEventListener("scroll", this.onScroll, { passive: true });
    if (this.options.interactive) {
      window.addEventListener("pointermove", this.onPointerMove, { passive: true });
      window.addEventListener("pointerdown", this.onPointerDown, { passive: true });
    }
    const box = this.canvas.parentElement ?? this.canvas;
    if ("IntersectionObserver" in window) {
      this.visibility = new IntersectionObserver((entries) => {
        this.offscreen = !entries.some((e) => e.isIntersecting);
        if (this.offscreen) this.stop();
        else this.start();
      });
      this.visibility.observe(box);
    }
    if ("ResizeObserver" in window) {
      this.resize = new ResizeObserver(() => {
        this.measure();
        if (!this.raf) this.drawStill();
      });
      this.resize.observe(box);
    }
    this.hidden = document.hidden;
    this.measure();
  }

  /** Measures the LiquidWorld box, not the canvas: the canvas is display:none until WebGL is chosen. */
  private measure = () => {
    const r = (this.canvas.parentElement ?? this.canvas).getBoundingClientRect();
    this.rect = { left: r.left, top: r.top };
    this.cssW = Math.max(1, r.width);
    this.cssH = Math.max(1, r.height);
    this.rectDirty = false;
  };

  private onScroll = () => {
    this.rectDirty = true;
  };

  private onVisibility = () => {
    this.hidden = document.hidden;
    if (this.hidden) this.stop();
    else this.start();
  };

  private onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    if (this.rectDirty) this.measure();
    this.lean = [
      ((e.clientX - this.rect.left - this.cssW / 2) / this.cssW) * 1.5,
      ((e.clientY - this.rect.top - this.cssH / 2) / this.cssH) * 1.1,
    ];
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.rectDirty) this.measure();
    this.touch = {
      x: e.clientX - this.rect.left,
      y: e.clientY - this.rect.top,
      t0: performance.now(),
    };
  };

  /** A change while the loop is stopped (paused, or a still picture): draw it once. */
  private onChange = () => {
    if (!this.raf && !this.destroyed) this.drawStill();
  };

  private onLost = (e: Event) => {
    e.preventDefault();
    this.stop();
    this.losses++;
    if (this.losses >= GIVE_UP_AFTER_LOSSES) this.options.onFallback("context-lost");
  };

  private onRestored = () => {
    const failure = this.setUpGl();
    if (failure) this.options.onFallback(failure);
    else this.start();
  };

  /* ── Loop ────────────────────────────────────────────────── */

  setPaused(paused: boolean) {
    this.paused = paused;
    if (paused) {
      this.stop();
      this.drawStill();
    } else {
      this.start();
    }
  }

  start() {
    if (this.raf || this.destroyed || this.paused || this.hidden || this.offscreen || !this.program)
      return;
    this.frameDue = 0;
    this.lastPaced = 0;
    this.lastRaf = 0;
    this.raf = requestAnimationFrame(this.tick);
  }

  stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick);
    if (this.lastRaf) {
      this.ring[this.ringAt] = now - this.lastRaf;
      this.ringAt = (this.ringAt + 1) % RING;
      if (this.ringAt === 0) this.ringFull = true;
    }
    this.lastRaf = now;
    const level = QUALITY[this.governor.level];
    if (!frameIsDue(now, this.frameDue)) return;
    this.frameDue = nextFrameDue(now, this.frameDue, level.frameMs);
    if (this.lastPaced) this.judge(now - this.lastPaced);
    this.lastPaced = now;
    this.controller.step(now, true);
    this.paced++;
    const busy = this.controller.busy || this.touch !== null;
    if (!busy && this.paced % level.liquidEvery !== 0) return;
    this.draw(now);
  };

  private judge(ms: number) {
    const before = this.governor.level;
    const event = this.governor.sample(ms);
    if (event === "calm") {
      this.options.onFallback("struggling");
    } else if (this.governor.level !== before) {
      saveLevel(this.governor.level);
    }
  }

  private drawStill() {
    if (!this.program || this.destroyed) return;
    this.controller.step(performance.now(), false);
    this.draw(performance.now());
  }

  /* ── Drawing ─────────────────────────────────────────────── */

  private fit(): boolean {
    const level = QUALITY[this.governor.level];
    const dpr = Math.min(window.devicePixelRatio || 1, level.dpr);
    const w = Math.max(2, Math.round(this.cssW * dpr * level.scale));
    const h = Math.max(2, Math.round(this.cssH * dpr * level.scale));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    return true;
  }

  private draw(now: number) {
    const gl = this.gl;
    const u = this.u;
    if (!gl || !this.program || gl.isContextLost()) return;
    this.fit();
    const c = this.controller;
    const w = this.cssW;
    const h = this.cssH;
    const t = c.time;
    floatBlobs(t, w, h, this.blobs);

    // The light drifts on its own and leans toward the pointer (SplitIT engine.ts:784-790).
    const [bx, by] = lightBase(t);
    const lx = bx + this.lean[0];
    const ly = by + this.lean[1];
    const len = Math.hypot(lx, ly) || 1;
    this.light[0] += (lx / len - this.light[0]) * 0.1;
    this.light[1] += (ly / len - this.light[1]) * 0.1;

    let rip: [number, number, number] = [0, 0, -1];
    if (c.ripple) {
      const p = Math.min(1, (now - c.ripple.t0) / c.ripple.ms);
      const ox = c.ripple.x < 0 ? w / 2 : c.ripple.x;
      const oy = c.ripple.y < 0 ? h / 2 : c.ripple.y;
      const reach =
        Math.max(
          Math.hypot(ox, oy),
          Math.hypot(w - ox, oy),
          Math.hypot(ox, h - oy),
          Math.hypot(w - ox, h - oy),
        ) + 90;
      rip = [ox, oy, (1 - (1 - p) ** 3) * reach];
    }
    let touch: [number, number, number, number] = [0, 0, 0, 0];
    if (this.touch) {
      const p = (now - this.touch.t0) / TOUCH_MS;
      if (p >= 1) this.touch = null;
      else touch = [this.touch.x, this.touch.y, (1 - (1 - p) ** 2) * 170, 1 - p];
    }

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.uniform2f(u.uView, w, h);
    gl.uniform2f(u.uL, this.light[0], this.light[1]);
    gl.uniform1f(u.uT, t);
    // Big masses on a big screen would get a white band for a glint (SplitIT engine.ts:830-831).
    gl.uniform1f(u.uGloss, Math.max(0.35, Math.min(0.7, 300 / Math.min(w, h))) * c.mood.gloss);
    gl.uniform3fv(u.uA0, c.palette.a0);
    gl.uniform3fv(u.uA1, c.palette.a1);
    gl.uniform3fv(u.uC1, c.palette.c1);
    gl.uniform3fv(u.uC2, c.palette.c2);
    gl.uniform3fv(u.uA0p, c.prev.a0);
    gl.uniform3fv(u.uA1p, c.prev.a1);
    gl.uniform3fv(u.uC1p, c.prev.c1);
    gl.uniform3fv(u.uC2p, c.prev.c2);
    gl.uniform3fv(u.uGlow, c.palette.glow);
    gl.uniform3fv(u.uBl, this.blobs);
    gl.uniform3f(u.uRip, rip[0], rip[1], rip[2]);
    gl.uniform3f(u.uTouch, touch[0], touch[1], touch[2]);
    gl.uniform1f(u.uTouchA, touch[3]);
    const energy = Math.max(0, c.intensity);
    gl.uniform4f(
      u.uMood,
      c.mood.warp * energy,
      c.flicker,
      c.mood.arcs * Math.min(energy, 1.5),
      c.mood.shade,
    );
    gl.uniform1f(u.uFlash, c.flash);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.drawn++;
    if (!this.painted) {
      this.painted = true;
      this.options.onPainted();
    }
  }

  /* ── Reporting and teardown ──────────────────────────────── */

  setLevel(level: number) {
    this.governor.level = Math.max(0, Math.min(QUALITY.length - 1, level));
  }

  stats(): EngineStats {
    const n = this.ringFull ? RING : this.ringAt;
    const frames = Array.from(this.ring.subarray(0, n)).sort((a, b) => a - b);
    const mean = frames.length ? frames.reduce((s, x) => s + x, 0) / frames.length : 0;
    return {
      gpu: this.gpu,
      level: this.governor.level,
      levelName: QUALITY[this.governor.level].name,
      fps: mean ? Math.round((1000 / mean) * 10) / 10 : 0,
      p95Ms: frames.length ? Math.round(frames[Math.floor(frames.length * 0.95)] * 10) / 10 : 0,
      drawn: this.drawn,
      width: this.canvas.width,
      height: this.canvas.height,
    };
  }

  destroy() {
    this.destroyed = true;
    this.stop();
    this.unsubscribe();
    this.visibility?.disconnect();
    this.resize?.disconnect();
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onRestored);
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("scroll", this.onScroll);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerdown", this.onPointerDown);
  }
}
