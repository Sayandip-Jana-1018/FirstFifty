/**
 * Reads the DTCG sources in src/ and resolves aliases. Shared by build.mjs and contrast.mjs.
 * A token is an object with $value; $type is inherited from the nearest group that sets it.
 * Our one extension, $extensions["dev.firstfifty"], marks colours whose hue, chroma or
 * lightness come from the current accent at runtime (see color.mjs).
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");
export const EXT = "dev.firstfifty";

const read = (name) => JSON.parse(readFileSync(join(SRC, name), "utf8"));

export function loadSources() {
  return {
    primitives: read("primitives.json"),
    motion: read("motion.json"),
    materials: read("materials.json"),
    accents: read("accents.json"),
    worlds: read("worlds.json"),
    dark: read("semantic.dark.json"),
    light: read("semantic.light.json"),
  };
}

/** Every token under `node`, depth first, in source order. */
export function flatten(node, path = [], type = undefined, out = []) {
  const ownType = node.$type ?? type;
  if (Object.prototype.hasOwnProperty.call(node, "$value")) {
    out.push({
      path,
      name: path.join("."),
      type: ownType,
      value: node.$value,
      ext: node.$extensions?.[EXT],
      description: node.$description,
    });
    return out;
  }
  for (const [key, child] of Object.entries(node)) {
    if (key.startsWith("$") || typeof child !== "object" || child === null) continue;
    flatten(child, [...path, key], ownType, out);
  }
  return out;
}

const ALIAS = /^\{([^}]+)\}$/;

/** Resolves "{a.b.c}" values against `lookup` (name -> token), following chains. */
export function resolve(token, lookup, seen = new Set()) {
  if (typeof token.value !== "string") return token;
  const match = ALIAS.exec(token.value);
  if (!match) return token;
  if (seen.has(token.name)) throw new Error(`Alias loop at ${token.name}`);
  seen.add(token.name);
  const target = lookup.get(match[1]);
  if (!target) throw new Error(`${token.name} points at missing ${match[1]}`);
  const resolved = resolve(target, lookup, seen);
  return {
    ...token,
    type: token.type ?? resolved.type,
    value: resolved.value,
    ext: token.ext ?? resolved.ext,
    aliasOf: match[1],
  };
}

/** The shared tokens plus one mode's semantic tokens, all resolved. */
export function tokensFor(sources, mode) {
  const groups = [
    sources.primitives,
    sources.motion,
    sources.materials,
    sources.accents,
    sources.worlds,
  ];
  const shared = groups.flatMap((g) => flatten(g));
  const semantic = mode ? flatten(sources[mode]).map((t) => ({ ...t, semantic: true })) : [];
  const all = [...shared, ...semantic];
  const lookup = new Map(all.map((t) => [t.name, t]));
  return all.map((t) => resolve(t, lookup));
}

/** The accents as plain numbers: { teal: { hue, chroma, fill, onAccent } }. */
export function accentTable(sources) {
  const tokens = tokensFor(sources);
  const get = (name) => tokens.find((t) => t.name === name);
  const out = {};
  for (const id of Object.keys(sources.accents.accent)) {
    if (id.startsWith("$")) continue;
    out[id] = {
      hue: get(`accent.${id}.hue`).value,
      chroma: get(`accent.${id}.chroma`).value,
      fill: get(`accent.${id}.fill`).value,
      onAccent: get(`accent.${id}.on-accent`),
    };
  }
  return out;
}

/** The worlds, with aliases (brand) followed: { id: { mood, aliasOf?, dark: {a0..glow}, light } }. */
export function worldTable(sources) {
  const groups = sources.worlds.world;
  const lookup = new Map(tokensFor(sources).map((t) => [t.name, t]));
  const out = {};
  for (const [id, group] of Object.entries(groups)) {
    if (id.startsWith("$")) continue;
    const ext = group.$extensions?.[EXT] ?? {};
    const source = ext.aliasOf ? groups[ext.aliasOf] : group;
    const colour = (mode, k) => {
      const token = lookup.get(`world.${ext.aliasOf ?? id}.${mode}.${k}`);
      return { value: token.value, ext: token.ext };
    };
    const pick = (mode) =>
      Object.fromEntries(Object.keys(source[mode]).map((k) => [k, colour(mode, k)]));
    const content =
      ext.content ??
      (ext.aliasOf ? (groups[ext.aliasOf].$extensions?.[EXT]?.content ?? true) : true);
    out[id] = {
      mood: ext.mood ?? "calm",
      content,
      aliasOf: ext.aliasOf,
      dark: pick("dark"),
      light: pick("light"),
    };
  }
  return out;
}
