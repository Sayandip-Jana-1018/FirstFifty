import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MeshTransmissionMaterial } from '@react-three/drei';
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, InstancedBufferAttribute,
  InstancedBufferGeometry, Matrix4, Mesh, MeshBasicMaterial, Object3D, MeshPhysicalMaterial, MeshStandardMaterial, PerspectiveCamera,
  PlaneGeometry, Points, ShaderMaterial, SphereGeometry, Vector3, Vector4,
} from 'three';
import { S, hero, motion } from '../state';
import { loadManifest } from '../manifest';
import { loadHeroGeometry, type HeroGeometry } from './assets';
import { makeAtlas, makeCardBack, makeCardFront, makeLetter, makeWordsAtlas } from './textures';
import { makeEnvironment } from './env';
import * as G from './glsl';

const SIGNAL = '#3BE8C4';
const v3 = (hex: string) => { const c = new Color(); c.setStyle(hex, 'srgb-linear' as never); return new Vector3(c.r, c.g, c.b); };
// display-space colour vectors for the custom shaders
const SIG = v3(SIGNAL), DANGER = v3('#FF3B4E'), INK = v3('#05060A'), INDIGO = v3('#2B2F77');

export type Quality = { dpr: number; storm: number; shards: number; particles: number; transmission: boolean; mtmRes: number; mtmSamples: number };

type Props = { quality: Quality; mobile: boolean; maxStorm: number; maxShards: number; onReady: () => void };

function rng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/** JS mirror of the GLSL storm pose (only used to choose which fake cards get real shards). */
function stormPosJS(o: Float32Array, s: Float32Array, i: number, flow: number, time: number, out: Vector3) {
  const ox = o[i * 3], oy = o[i * 3 + 1], oz = o[i * 3 + 2];
  const sx = s[i * 4], sy = s[i * 4 + 1], sz = s[i * 4 + 2], sw = s[i * 4 + 3];
  const zz = oz + flow * (0.55 + sx * 0.9);
  const z = zz - 38 * Math.floor(zz / 38) - 32;
  out.set(ox + Math.sin(time * (0.21 + sy * 0.2) + sz * 6.2831) * 0.22, oy + Math.cos(time * (0.17 + sz * 0.2) + sw * 6.2831) * 0.16, z);
}

export function World({ quality, mobile, maxStorm, maxShards, onReady }: Props) {
  const { gl, scene, camera, size } = useThree();
  const cam = camera as PerspectiveCamera;
  const [geo, setGeo] = useState<HeroGeometry | null>(null);
  const ambient = useRef({ time: 0, flow: 0, orbSpin: 0, lastAssign: -1 });

  // ---------- assets ----------
  useEffect(() => {
    let alive = true;
    (async () => {
      const manifest = await loadManifest();
      hero.assets.manifest = Boolean(manifest);
      const g = await loadHeroGeometry(manifest);
      if (alive) setGeo(g);
    })();
    return () => { alive = false; };
  }, []);

  const tex = useMemo(() => {
    const w = mobile ? 1024 : 1280;
    return {
      atlas: makeAtlas(mobile ? 512 : 1024),
      front: makeCardFront(w),
      back: makeCardBack(w),
      letter: makeLetter(mobile ? 512 : 768),
      words: makeWordsAtlas(mobile ? 1024 : 1536),
    };
    // HighStage awaits the web fonts before mounting, so canvas text uses the real faces.
  }, [mobile]);

  useEffect(() => {
    // three renders one shared transmission buffer per frame, only while a transmissive object is visible.
    (gl as unknown as { transmissionResolutionScale?: number }).transmissionResolutionScale = mobile ? 0.5 : quality.transmission ? 1 : 0.75;
  }, [gl, mobile, quality.transmission]);

  useEffect(() => {
    const env = makeEnvironment(gl, SIGNAL);
    scene.environment = env;
    return () => { env.dispose(); scene.environment = null; };
  }, [gl, scene]);

  // ---------- background, words, beam (screen-space and far layers) ----------
  const bg = useMemo(() => new ShaderMaterial({
    vertexShader: G.FULLSCREEN_VERT, fragmentShader: G.BACKGROUND_FRAG, depthTest: false, depthWrite: false,
    uniforms: {
      uTime: { value: 0 }, uAspect: { value: 1 }, uLift: { value: 0 }, uInk: { value: INK }, uIndigo: { value: INDIGO }, uSignal: { value: SIG },
      uWords: { value: tex.words.texture }, uWord: { value: 0 }, uWordsOpacity: { value: 0.13 }, uWordsRect: { value: new Vector4(0.5, 0.5, 1, 0.25) },
    },
  }), [tex]);
  const beam = useMemo(() => new ShaderMaterial({
    vertexShader: G.FULLSCREEN_VERT, fragmentShader: G.BEAM_FRAG, depthTest: false, depthWrite: false, transparent: true, blending: AdditiveBlending,
    uniforms: { uBeam: { value: 0 }, uOn: { value: 0 }, uAspect: { value: 1 }, uSignal: { value: SIG } },
  }), []);
  const fullscreen = useMemo(() => new PlaneGeometry(2, 2), []);
  const beamMesh = useRef<Mesh>(null);

  // ---------- storm: one instanced draw call ----------
  const storm = useMemo(() => {
    const r = rng(42);
    const n = maxStorm;
    const off = new Float32Array(n * 3), seed = new Float32Array(n * 4), fake = new Float32Array(n), cell = new Float32Array(n), gather = new Float32Array(n * 4), slot = new Float32Array(n);
    const spanX = mobile ? 4.2 : 8.2, spanY = mobile ? 6.4 : 4.6;
    for (let i = 0; i < n; i++) {
      off[i * 3] = (r() * 2 - 1) * spanX;
      off[i * 3 + 1] = (r() * 2 - 1) * spanY;
      off[i * 3 + 2] = r() * 38;
      for (let k = 0; k < 4; k++) seed[i * 4 + k] = r();
      fake[i] = r() < 0.4 ? 1 : 0;
      cell[i] = Math.floor(r() * 16);
      gather[i * 4] = r() * 2 - 1; gather[i * 4 + 1] = r() * 2 - 1; gather[i * 4 + 2] = r() * 2 - 1; gather[i * 4 + 3] = r() * 0.42;
    }
    const g = new InstancedBufferGeometry();
    const plane = new PlaneGeometry(1.6, 1.0);
    g.index = plane.index;
    g.setAttribute('position', plane.getAttribute('position'));
    g.setAttribute('uv', plane.getAttribute('uv'));
    g.setAttribute('aOffset', new InstancedBufferAttribute(off, 3));
    g.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4));
    g.setAttribute('aFake', new InstancedBufferAttribute(fake, 1));
    g.setAttribute('aCell', new InstancedBufferAttribute(cell, 1));
    g.setAttribute('aGather', new InstancedBufferAttribute(gather, 4));
    const slotAttr = new InstancedBufferAttribute(slot, 1);
    g.setAttribute('aSlot', slotAttr);
    g.instanceCount = n;
    const mat = new ShaderMaterial({
      vertexShader: G.STORM_VERT, fragmentShader: G.STORM_FRAG, transparent: true, premultipliedAlpha: true, depthWrite: true,
      uniforms: {
        uTime: { value: 0 }, uFlow: { value: 0 }, uSweepVP: { value: new Matrix4() }, uBeam: { value: -1 }, uFall: { value: 0 },
        uGather: { value: 0 }, uCardPos: { value: new Vector3() }, uCardRot: { value: new Vector3() }, uCardScale: { value: 1 },
        uAtlas: { value: tex.atlas }, uSignal: { value: SIG }, uDanger: { value: DANGER }, uOpacity: { value: 1 },
      },
    });
    const mesh = new Mesh(g, mat);
    mesh.frustumCulled = false;
    return { mesh, mat, g, off, seed, fake, slot, slotAttr };
  }, [maxStorm, mobile, tex]);

  // ---------- shards: merged fracture geometry instanced per chosen fake card ----------
  const shards = useMemo(() => {
    if (!geo) return null;
    const base = geo.shards;
    const g = new InstancedBufferGeometry();
    for (const name of ['position', 'normal', 'aCentroid', 'aShardId', 'uv']) { const a = base.getAttribute(name); if (a) g.setAttribute(name, a); }
    const cardOff = new InstancedBufferAttribute(new Float32Array(maxShards * 3), 3);
    const cardSeed = new InstancedBufferAttribute(new Float32Array(maxShards * 4), 4);
    g.setAttribute('aCardOff', cardOff);
    g.setAttribute('aCardSeed', cardSeed);
    g.instanceCount = 0;
    const uniforms = { uTime: { value: 0 }, uFlow: { value: 0 }, uSweepVP: { value: new Matrix4() }, uBeam: { value: -1 }, uFall: { value: 0 }, uDanger: { value: DANGER } };
    const fresnel = new ShaderMaterial({ vertexShader: G.SHARD_VERT, fragmentShader: G.SHARD_FRAG, uniforms, transparent: true, premultipliedAlpha: true, depthWrite: false, side: DoubleSide });
    const glass = new MeshPhysicalMaterial({
      color: '#ffffff', transmission: 1, thickness: 0.05, roughness: 0.05, ior: 1.5, dispersion: 3, metalness: 0,
      attenuationColor: new Color('#ffd0d6'), attenuationDistance: 0.4, specularIntensity: 1, envMapIntensity: 1.5,
    });
    glass.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${G.SHARD_DECL}`)
        .replace('#include <beginnormal_vertex>', 'computeShard(position, normal);\nvec3 objectNormal = shardNormal;')
        .replace('#include <begin_vertex>', 'vec3 transformed = shardWorld;');
    };
    glass.customProgramCacheKey = () => 'hero-shard-glass';
    const mesh = new Mesh<InstancedBufferGeometry, ShaderMaterial | MeshPhysicalMaterial>(g, fresnel);
    mesh.frustumCulled = false;
    return { mesh, g, cardOff, cardSeed, uniforms, fresnel, glass };
  }, [geo, maxShards]);

  // ---------- hero card ----------
  const card = useRef<Group>(null);
  const faceFront = useMemo(() => new MeshBasicMaterial({ map: tex.front, transparent: true, toneMapped: false, depthWrite: false }), [tex]);
  const faceBack = useMemo(() => new MeshBasicMaterial({ map: tex.back, transparent: true, toneMapped: false, depthWrite: false }), [tex]);
  const fallbackGlass = useMemo(() => new MeshPhysicalMaterial({ color: '#d7ecff', roughness: 0.08, metalness: 0, transparent: true, opacity: 0.32, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.8, specularIntensity: 1 }), []);
  const facePlane = useMemo(() => new PlaneGeometry(1.6, 1.0), []);

  // ---------- orb, glows, particles ----------
  const orbMat = useMemo(() => new ShaderMaterial({ vertexShader: G.ORB_VERT, fragmentShader: G.ORB_FRAG, uniforms: { uTime: { value: 0 }, uSpin: { value: 0 }, uIntensity: { value: 1 }, uSignal: { value: SIG } } }), []);
  const orbGeo = useMemo(() => new SphereGeometry(1, mobile ? 40 : 64, mobile ? 28 : 48), [mobile]);
  const glowMat = (color: Vector3) => new ShaderMaterial({ vertexShader: G.GLOW_VERT, fragmentShader: G.GLOW_FRAG, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending, uniforms: { uColor: { value: color }, uIntensity: { value: 0 } } });
  const orbGlow = useMemo(() => glowMat(SIG), []);
  const flashMat = useMemo(() => glowMat(new Vector3(0.55, 0.95, 0.85)), []);
  const orb = useRef<Mesh>(null);
  const orbHalo = useRef<Mesh>(null);
  const flash = useRef<Mesh>(null);

  const particles = useMemo(() => {
    const n = mobile ? 280 : 700;
    const r = rng(7);
    const dir = new Float32Array(n * 3), rnd = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const th = r() * Math.PI * 2, u = r() * 0.9 + 0.1;
      const s = Math.sqrt(1 - u * u);
      dir[i * 3] = Math.cos(th) * s * 1.3; dir[i * 3 + 1] = u; dir[i * 3 + 2] = Math.sin(th) * s * 0.6 + 0.2;
      rnd[i * 4] = 0.3 + r() * 1.1; rnd[i * 4 + 1] = r(); rnd[i * 4 + 2] = 2 + r() * 6; rnd[i * 4 + 3] = r() < 0.55 ? 1 : r() * 0.4;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aDir', new BufferAttribute(dir, 3));
    g.setAttribute('aRnd', new BufferAttribute(rnd, 4));
    const mat = new ShaderMaterial({ vertexShader: G.PARTICLE_VERT, fragmentShader: G.PARTICLE_FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uBurst: { value: 0 }, uPx: { value: 300 }, uOrigin: { value: new Vector3() }, uSignal: { value: SIG } } });
    const pts = new Points(g, mat);
    pts.frustumCulled = false;
    return { pts, mat, g, n };
  }, [mobile]);

  // ---------- envelope ----------
  const envelope = useMemo(() => {
    if (!geo) return null;
    const { root, flap, letter, fromGlb } = geo.envelope;
    const frost = new MeshPhysicalMaterial({ color: '#e7eefb', roughness: 0.34, metalness: 0, transparent: true, opacity: 0.92, clearcoat: 1, clearcoatRoughness: 0.2, sheen: 0.5, sheenColor: new Color('#ffffff'), envMapIntensity: 1.3 });
    const flapMat = new MeshPhysicalMaterial({ color: '#f3f7fe', roughness: 0.3, metalness: 0, transparent: true, opacity: 0.94, clearcoat: 1, clearcoatRoughness: 0.15, envMapIntensity: 1.3 });
    const letterMat = new MeshStandardMaterial({ map: tex.letter, roughness: 0.75, envMapIntensity: 0.9 });
    const sealMat = new MeshBasicMaterial({ color: new Color(SIGNAL).multiplyScalar(1.6), toneMapped: false });
    const isUnder = (o: Object3D, a: Object3D) => { for (let n: Object3D | null = o; n; n = n.parent) if (n === a) return true; return false; };
    root.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      const name = (Array.isArray(m.material) ? m.material[0] : m.material)?.name ?? '';
      if (/seal/i.test(name)) m.material = sealMat;
      else if (/letter/i.test(name) || isUnder(m, letter)) m.material = letterMat;
      else if (isUnder(m, flap)) m.material = flapMat;
      else m.material = frost;
    });
    if (!fromGlb) {
      const seal = new Mesh(new CylinderGeometry(0.075, 0.075, 0.012, 32), sealMat);
      seal.rotation.x = Math.PI / 2;
      seal.position.set(0, -0.47, 0.012);
      flap.add(seal);
    }
    const holder = new Group();
    holder.add(root);
    holder.rotation.order = 'ZYX';
    return { holder, flap, letter, letterBase: letter.position.clone(), flapBase: flap.rotation.x };
  }, [geo, tex]);

  // ---------- quality changes ----------
  useEffect(() => { storm.g.instanceCount = Math.min(quality.storm, maxStorm); }, [quality.storm, maxStorm, storm]);
  useEffect(() => { if (shards) shards.mesh.material = quality.transmission ? shards.glass : shards.fresnel; }, [quality.transmission, shards]);

  // ---------- warm up: compile every program before the canvas fades in ----------
  const readyOnce = useRef(false);
  useEffect(() => {
    if (!geo || !envelope || !shards || readyOnce.current) return;
    readyOnce.current = true;
    // Everything visible for one compile pass (useFrame restores visibility next frame), textures uploaded up front.
    scene.traverse((o) => { o.visible = true; });
    for (const t of [tex.atlas, tex.front, tex.back, tex.letter, tex.words.texture]) gl.initTexture(t);
    const compile = (gl as unknown as { compileAsync?: (s: unknown, c: unknown) => Promise<void> }).compileAsync;
    const done = () => { hero.ready = true; onReady(); };
    if (compile) compile.call(gl, scene, camera).then(done, done);
    else done();
  }, [geo, envelope, shards, gl, scene, camera, onReady, tex]);

  // ---------- GPU memory estimate (textures + render targets + drawing buffer), for the probes ----------
  useEffect(() => {
    const img = (t: { image?: unknown }) => { const i = t.image as { width?: number; height?: number } | undefined; return (i?.width ?? 0) * (i?.height ?? 0) * 4 * 1.33; };
    const px = size.width * size.height * quality.dpr * quality.dpr;
    const aa = !mobile && (window.devicePixelRatio || 1) < 1.5;
    const parts = {
      textures: img(tex.atlas) + img(tex.front) + img(tex.back) + img(tex.letter) + img(tex.words.texture),
      environment: 768 * 1024 * 8,
      transmissionTarget: quality.mtmRes > 0 ? quality.mtmRes * quality.mtmRes * (8 + 4) : 0,
      shardTransmission: quality.transmission ? px * 8 * 1.33 : 0,
      drawingBuffer: px * (4 + 4) * (aa ? 5 : 1),
    };
    const total = Object.values(parts).reduce((a, b) => a + b, 0);
    hero.memory = { textures: gl.info.memory.textures, geometries: gl.info.memory.geometries, textureBytes: Math.round(total), parts } as typeof hero.memory;
  }, [quality, size, tex, gl, mobile]);

  // ---------- per frame ----------
  const sweepCam = useMemo(() => new PerspectiveCamera(), []);
  const tmp = useMemo(() => ({ v: new Vector3(), w: new Vector3(), m: new Matrix4(), list: [] as { i: number; d: number }[] }), []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 1 / 20);
    const amb = ambient.current;
    if (motion.loopsOn) {
      amb.time += dt;
      amb.flow += dt * 0.85 * S.flow;
      amb.orbSpin += dt * 0.45;
    }
    const flow = amb.flow + S.push;
    const aspect = size.width / size.height;
    const wide = aspect > 1.15;
    const visW = 2 * Math.tan((cam.fov * Math.PI) / 360) * 5.5 * aspect;
    const subjX = wide ? Math.min(2.4, visW * 0.21) : 0;
    const subjY = wide ? 0.02 : 0.72;

    // camera dolly
    cam.position.set(S.camX + subjX * 0.32, S.camY + subjY * 0.25, S.camZ);
    cam.lookAt(subjX * 0.58, subjY * 0.62 + S.camY * 0.5, 0);
    sweepCam.fov = cam.fov; sweepCam.aspect = aspect; sweepCam.near = cam.near; sweepCam.far = cam.far;
    sweepCam.position.set(0.15 + subjX * 0.32, subjY * 0.25, 7.9);
    sweepCam.lookAt(subjX * 0.58, subjY * 0.62, 0);
    sweepCam.updateProjectionMatrix();
    sweepCam.updateMatrixWorld();
    tmp.m.multiplyMatrices(sweepCam.projectionMatrix, sweepCam.matrixWorldInverse);

    // background and words
    bg.uniforms.uTime.value = amb.time;
    bg.uniforms.uAspect.value = aspect;
    bg.uniforms.uLift.value = Math.max(S.card * (1 - S.recede * 0.6), S.platform);
    // display words: a virtual plane at z = -6 projected to a screen rectangle (parallax with the dolly)
    bg.uniforms.uWord.value = S.word;
    {
      const dist = S.camZ + 6;
      const ww = 2 * Math.tan((cam.fov * Math.PI) / 360) * dist * aspect * (wide ? 1.0 : 1.05);
      const wx = subjX * 0.35 + (S.word - Math.round(S.word)) * -0.8;
      const wy = subjY * 0.4 + (wide ? 0.25 : 0.9);
      tmp.v.set(wx - ww / 2, wy - ww / tex.words.rowAspect / 2, -6).project(cam);
      tmp.w.set(wx + ww / 2, wy + ww / tex.words.rowAspect / 2, -6).project(cam);
      (bg.uniforms.uWordsRect.value as Vector4).set((tmp.v.x + tmp.w.x) / 4 + 0.5, (tmp.v.y + tmp.w.y) / 4 + 0.5, Math.abs(tmp.w.x - tmp.v.x) / 2, Math.abs(tmp.w.y - tmp.v.y) / 2);
    }

    // beam
    beam.uniforms.uBeam.value = S.beam;
    beam.uniforms.uOn.value = S.beamOn;
    beam.uniforms.uAspect.value = aspect;
    if (beamMesh.current) beamMesh.current.visible = S.beamOn > 0.002;

    // hero card pose
    const baseRotY = wide ? -0.26 : -0.12;
    const baseRotX = -0.08;
    const cx = subjX + S.recede * (wide ? 0.85 : 0);
    const cy = subjY + S.recede * 0.12 - S.platform * (wide ? 0.42 : 0.36);
    const cz = -S.recede * 1.5 - S.platform * 0.2;
    if (card.current) {
      card.current.rotation.order = 'ZYX';
      card.current.position.set(cx, cy, cz);
      card.current.rotation.set(baseRotX + S.platform * (1.18 - baseRotX), baseRotY + S.flip * Math.PI + S.platform * 0.12, 0);
      const s = 0.6 + 0.4 * Math.min(1, S.card * 1.2);
      card.current.scale.setScalar(S.card > 0.001 ? s : 0.0001);
      card.current.visible = S.card > 0.001;
      faceFront.opacity = faceBack.opacity = Math.min(1, Math.max(0, (S.card - 0.55) / 0.45)) * (1 - S.recede * 0.35);
      fallbackGlass.opacity = 0.32 * Math.min(1, S.card);
    }

    // storm uniforms
    const su = storm.mat.uniforms;
    su.uTime.value = amb.time; su.uFlow.value = flow; su.uBeam.value = S.beam; su.uFall.value = S.fall;
    su.uGather.value = S.gather; (su.uSweepVP.value as Matrix4).copy(tmp.m);
    (su.uCardPos.value as Vector3).set(subjX, subjY, 0);
    (su.uCardRot.value as Vector3).set(baseRotX, baseRotY, 0);
    su.uOpacity.value = 1 - Math.max(0, (S.card - 0.55) / 0.45);
    storm.mesh.visible = S.card < 0.999;

    // choose which fakes get real shards while the beam has not started
    if (shards) {
      const u = shards.uniforms;
      u.uTime.value = amb.time; u.uFlow.value = flow; u.uBeam.value = S.beam; u.uFall.value = S.fall;
      (u.uSweepVP.value as Matrix4).copy(tmp.m);
      shards.mesh.visible = S.beam > -0.05 && S.fall < 1;
      if (S.beam < -0.12 && state.clock.elapsedTime - amb.lastAssign > 0.25) {
        amb.lastAssign = state.clock.elapsedTime;
        const n = storm.g.instanceCount;
        tmp.list.length = 0;
        for (let i = 0; i < n; i++) {
          if (!storm.fake[i]) continue;
          stormPosJS(storm.off, storm.seed, i, flow, amb.time, tmp.v);
          const d = S.camZ - tmp.v.z;
          if (d < 3.5 || d > 21) continue;
          tmp.w.copy(tmp.v).applyMatrix4(tmp.m);
          if (Math.abs(tmp.w.x) > 1.05 || Math.abs(tmp.w.y) > 1.05) continue;
          tmp.list.push({ i, d });
        }
        tmp.list.sort((a, b) => a.d - b.d);
        const k = Math.min(quality.shards, maxShards, tmp.list.length);
        storm.slot.fill(0);
        for (let j = 0; j < k; j++) {
          const i = tmp.list[j].i;
          storm.slot[i] = 1;
          shards.cardOff.setXYZ(j, storm.off[i * 3], storm.off[i * 3 + 1], storm.off[i * 3 + 2]);
          shards.cardSeed.setXYZW(j, storm.seed[i * 4], storm.seed[i * 4 + 1], storm.seed[i * 4 + 2], storm.seed[i * 4 + 3]);
        }
        storm.slotAttr.needsUpdate = true;
        shards.cardOff.needsUpdate = true;
        shards.cardSeed.needsUpdate = true;
        shards.g.instanceCount = k;
      }
    }

    // orb (spins up with scroll, then turns slowly as an ambient loop)
    if (orb.current && orbHalo.current) {
      const o = S.orb * (1 - S.platform);
      const r = (wide ? 0.22 : 0.2) * o * (1 - S.recede * 0.35);
      orb.current.visible = orbHalo.current.visible = r > 0.002;
      orb.current.scale.setScalar(Math.max(r, 0.0001));
      orb.current.position.set(cx + (wide ? 0.78 : 0.6), cy + (wide ? 0.5 : 0.54), cz + 0.3);
      orbMat.uniforms.uSpin.value = S.orb * Math.PI * 5 + amb.orbSpin;
      orbMat.uniforms.uTime.value = amb.time;
      orbMat.uniforms.uIntensity.value = 0.4 + 0.6 * S.orb - S.recede * 0.25;
      orbHalo.current.position.copy(orb.current.position);
      orbHalo.current.quaternion.copy(cam.quaternion);
      orbHalo.current.scale.setScalar(r * 5.5);
      orbGlow.uniforms.uIntensity.value = 0.5 * o * (1 - S.recede * 0.5);
    }
    if (flash.current) {
      flash.current.position.set(subjX, subjY, 0.3);
      flash.current.quaternion.copy(cam.quaternion);
      flash.current.scale.setScalar(2.2 + S.flash * 1.8);
      flashMat.uniforms.uIntensity.value = S.flash * 0.9;
      flash.current.visible = S.flash > 0.002;
    }

    // envelope lands on the glass platform
    if (envelope) {
      const e = S.env;
      const h = envelope.holder;
      h.visible = e > 0.001;
      const landY = cy + 0.08, landZ = cz + 0.12;
      h.position.set(cx + Math.sin(e * Math.PI) * 0.35 * (1 - e), landY + (1 - e) * 3.4, landZ + (1 - e) * 0.6);
      h.rotation.set(-0.15 - e * 1.03, baseRotY + 0.12, (1 - e) * 0.5 * Math.sin(e * 6));
      const sc = wide ? 0.95 : 0.8;
      h.scale.setScalar(sc);
      envelope.flap.rotation.x = envelope.flapBase - S.flap * 2.95;
      envelope.letter.position.set(envelope.letterBase.x, envelope.letterBase.y + S.letter * 0.42, envelope.letterBase.z + S.flap * 0.004);
      const pu = particles.mat.uniforms;
      pu.uBurst.value = S.burst;
      (pu.uOrigin.value as Vector3).set(cx, landY + 0.25, landZ + 0.2);
      pu.uPx.value = size.height * state.viewport.dpr * 0.12;
      particles.pts.visible = S.burst > 0.001 && S.burst < 0.999;
    }

    // stats for the debug overlay and the probes
    hero.calls = gl.info.render.calls;
    hero.triangles = gl.info.render.triangles;
    hero.dpr = state.viewport.dpr;
  });

  return (
    <>
      <mesh geometry={fullscreen} material={bg} renderOrder={-100} frustumCulled={false} />
      <primitive object={storm.mesh} />
      {shards && <primitive object={shards.mesh} />}
      <group ref={card} visible={false}>
        {geo && (
          <mesh geometry={geo.card} renderOrder={2}>
            {quality.mtmRes > 0 ? (
              <MeshTransmissionMaterial
                transmission={1}
                thickness={0.45}
                roughness={0.05}
                ior={1.5}
                chromaticAberration={0.09}
                anisotropicBlur={0.12}
                distortion={0.1}
                distortionScale={0.35}
                temporalDistortion={0}
                clearcoat={1}
                clearcoatRoughness={0.05}
                attenuationDistance={2.5}
                attenuationColor="#e2fbf4"
                color="#f6fcff"
                samples={quality.mtmSamples}
                envMapIntensity={1.6}
                transmissionSampler
              />
            ) : (
              <primitive object={fallbackGlass} attach="material" />
            )}
          </mesh>
        )}
        <mesh geometry={facePlane} material={faceFront} position={[0, 0, 0.0195]} renderOrder={3} />
        <mesh geometry={facePlane} material={faceBack} position={[0, 0, -0.0195]} rotation={[0, Math.PI, 0]} renderOrder={3} />
      </group>
      <mesh ref={orbHalo} renderOrder={4} material={orbGlow}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={orb} geometry={orbGeo} material={orbMat} renderOrder={5} />
      {envelope && <primitive object={envelope.holder} />}
      <primitive object={particles.pts} />
      <mesh ref={flash} material={flashMat} renderOrder={20}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={beamMesh} geometry={fullscreen} material={beam} renderOrder={30} frustumCulled={false} />
      <directionalLight position={[2, 4, 3]} intensity={1.2} />
    </>
  );
}

