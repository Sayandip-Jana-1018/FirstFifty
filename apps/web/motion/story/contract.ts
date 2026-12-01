/**
 * Hero v2 story contract (see ../STORY-CONTRACT.md). Owned by the orchestrator; change only by agreement.
 * Both chapter builds import from here so they agree on chapters, ranges, worlds and the clock.
 */

export type ChapterId = "c0" | "c1" | "c2" | "c3" | "c4" | "c5" | "c6" | "c7" | "c8" | "c9" | "c10";

/** World colours and moods driven on LiquidWorld (@firstfifty/glass-web). */
export type WorldId = "indigo" | "crimson" | "electric" | "brand";
export type Mood = "calm" | "storm" | "electric";

export interface ChapterSpec {
  id: ChapterId;
  title: string;
  /** Start and end in viewport heights on desktop; mobile scales by MOBILE_SCALE. */
  start: number;
  end: number;
  world: WorldId;
  mood: Mood;
  /** Which build owns the chapter's DOM copy and UI. "cinematic" also owns ALL WebGL in every chapter. */
  owner: "cinematic" | "product";
}

export const STORY_LENGTH_VH = 15.5;
export const MOBILE_SCALE = 13 / 15.5;

export const CHAPTERS: readonly ChapterSpec[] = [
  {
    id: "c0",
    title: "Arrival",
    start: 0,
    end: 1,
    world: "indigo",
    mood: "calm",
    owner: "cinematic",
  },
  {
    id: "c1",
    title: "The crowd",
    start: 1,
    end: 2.5,
    world: "indigo",
    mood: "calm",
    owner: "cinematic",
  },
  {
    id: "c2",
    title: "The noise",
    start: 2.5,
    end: 4,
    world: "crimson",
    mood: "storm",
    owner: "cinematic",
  },
  {
    id: "c3",
    title: "The strike",
    start: 4,
    end: 5.5,
    world: "electric",
    mood: "electric",
    owner: "cinematic",
  },
  {
    id: "c4",
    title: "The signal",
    start: 5.5,
    end: 7,
    world: "brand",
    mood: "calm",
    owner: "cinematic",
  },
  {
    id: "c5",
    title: "Where it comes from",
    start: 7,
    end: 8.5,
    world: "brand",
    mood: "calm",
    owner: "cinematic",
  },
  {
    id: "c6",
    title: "Made for you",
    start: 8.5,
    end: 10,
    world: "brand",
    mood: "calm",
    owner: "product",
  },
  {
    id: "c7",
    title: "Your facts",
    start: 10,
    end: 11.5,
    world: "brand",
    mood: "calm",
    owner: "product",
  },
  {
    id: "c8",
    title: "First to know",
    start: 11.5,
    end: 13,
    world: "brand",
    mood: "calm",
    owner: "product",
  },
  {
    id: "c9",
    title: "The offer",
    start: 13,
    end: 14.5,
    world: "brand",
    mood: "calm",
    owner: "product",
  },
  {
    id: "c10",
    title: "Footer",
    start: 14.5,
    end: 15.5,
    world: "brand",
    mood: "calm",
    owner: "product",
  },
] as const;

export type Tier = "high" | "mid" | "low";

/**
 * The single scroll clock. The cinematic build implements it (one GSAP ScrollTrigger timeline);
 * chapters only read it. Reading is cheap and allocation-free, safe to call every frame.
 */
export interface StoryClock {
  /** 0..1 over the whole story. */
  global(): number;
  /** 0..1 inside a chapter (0 before it starts, 1 after it ends). */
  chapter(id: ChapterId): number;
  /** Called on every update (scroll or scrub); returns an unsubscribe function. Never setState per frame in here. */
  subscribe(fn: () => void): () => void;
}

/** What every chapter component receives. */
export interface ChapterProps {
  tier: Tier;
  reducedMotion: boolean;
  clock: StoryClock;
}
