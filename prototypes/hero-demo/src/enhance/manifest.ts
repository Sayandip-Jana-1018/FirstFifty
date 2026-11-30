// Reads public/hero/manifest.json (written by hero-assets). Any missing entry means "use the procedural placeholder".

export type SeqInfo = { frames: number; width: number; height: number; path: string; pad: number; formats: string[] };
export type Manifest = {
  version: number;
  glb?: { card?: string; shards?: string; envelope?: string };
  glbCompression?: string;
  shardCount?: number;
  sequence?: { covers?: string[]; desktop?: SeqInfo; mobile?: SeqInfo };
  posters?: Record<string, { desktop?: string; mobile?: string; formats?: string[] }>;
  stills?: Record<string, { path: string; width?: number; height?: number; formats?: string[] }>;
};

let cached: Promise<Manifest | null> | null = null;

export function loadManifest(fresh = false): Promise<Manifest | null> {
  if (cached && !fresh) return cached;
  cached = fetch('/hero/manifest.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? (r.json() as Promise<Manifest>) : null))
    .catch(() => null);
  return cached;
}

/** AVIF if the browser decodes it, else WebP. Cached. */
let avifOk: Promise<boolean> | null = null;
export function supportsAvif(): Promise<boolean> {
  if (!avifOk) {
    avifOk = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img.width > 0);
      img.onerror = () => resolve(false);
      img.src =
        'data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAABEAAABAAEAAAABAAABGgAAAB0AAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAIAAAACAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQ0MAAAAABNjb2xybmNseAACAAIAAYAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAACVtZGF0EgAKCBgANogQEAwgMg8f8D///8WfhwB8+ErK42A=';
    });
  }
  return avifOk;
}

export async function imageUrl(base: string, formats: string[] = ['avif', 'webp']): Promise<string> {
  const avif = formats.includes('avif') && (await supportsAvif());
  return `${base}.${avif ? 'avif' : formats.includes('webp') ? 'webp' : formats[0]}`;
}
