// Procedural studio lighting: emissive "lightformer" planes rendered once into a PMREM environment map.
// No HDRI is downloaded.
import { Color, DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry, PMREMGenerator, Scene, type Texture, type WebGLRenderer } from 'three';

export function makeEnvironment(gl: WebGLRenderer, signal: string): Texture {
  const scene = new Scene();
  scene.background = new Color('#04050a');
  const geo = new PlaneGeometry(1, 1);
  const mats: MeshBasicMaterial[] = [];
  const add = (color: string, intensity: number, pos: [number, number, number], scale: [number, number]) => {
    const mat = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(intensity), side: DoubleSide, toneMapped: false });
    mats.push(mat);
    const m = new Mesh(geo, mat);
    m.position.set(...pos);
    m.scale.set(scale[0], scale[1], 1);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  add('#ffffff', 4.0, [0, 6, 2.5], [9, 2.6]); // overhead softbox
  add('#ffffff', 2.4, [-6, 1, 3], [1.1, 7]); // left strip
  add('#eaf2ff', 1.6, [6, 0.5, 2], [0.7, 7]); // right strip
  add(signal, 3.0, [4, -1.5, -5], [6, 1.1]); // teal rim, behind right
  add('#2b2f77', 2.2, [-4, -4, -4], [10, 3.5]); // indigo bounce
  add('#ffffff', 0.9, [0, 0.5, 7], [5, 3]); // soft front fill
  const pmrem = new PMREMGenerator(gl);
  const rt = pmrem.fromScene(scene, 0.03);
  pmrem.dispose();
  geo.dispose();
  mats.forEach((m) => m.dispose());
  return rt.texture;
}
