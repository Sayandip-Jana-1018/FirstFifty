/**
 * Asset loading for the 3D scenes: meshopt-compressed GLBs (one mesh each) and textures, cached
 * per URL so chapters that share them load them once.
 */
import { BufferGeometry, Mesh, NoColorSpace, TextureLoader, type Texture } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

let loader: GLTFLoader | null = null;
const geometries = new Map<string, Promise<BufferGeometry>>();
const textures = new Map<string, Promise<Texture>>();

/** The first mesh's geometry with its node transform applied. */
export function loadGeometry(url: string): Promise<BufferGeometry> {
  let p = geometries.get(url);
  if (!p) {
    if (!loader) {
      loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);
    }
    const l = loader;
    p = l.loadAsync(url).then((gltf) => {
      let mesh: Mesh | null = null;
      gltf.scene.traverse((o) => {
        if (!mesh && (o as Mesh).isMesh) mesh = o as Mesh;
      });
      if (!mesh) throw new Error(`no mesh in ${url}`);
      const m = mesh as Mesh;
      m.updateWorldMatrix(true, false);
      const g = (m.geometry as BufferGeometry).clone();
      g.applyMatrix4(m.matrixWorld);
      if (!g.getAttribute("normal")) g.computeVertexNormals();
      return g;
    });
    geometries.set(url, p);
  }
  return p;
}

/** Tries each URL in turn (AVIF first, then WebP). Display-space values: no colour conversion. */
export function loadTexture(urls: string[]): Promise<Texture> {
  const key = urls.join("|");
  let p = textures.get(key);
  if (!p) {
    const tl = new TextureLoader();
    p = (async () => {
      let last: unknown = null;
      for (const url of urls) {
        try {
          const t = await tl.loadAsync(url);
          t.colorSpace = NoColorSpace;
          t.anisotropy = 4;
          return t;
        } catch (e) {
          last = e;
        }
      }
      throw last ?? new Error("texture failed");
    })();
    textures.set(key, p);
  }
  return p;
}
