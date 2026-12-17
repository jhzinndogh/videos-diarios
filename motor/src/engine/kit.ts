// Shared building blocks: toon materials, ink hulls (inverted-hull outlines, the cheap stand-in for the
// cartoon-3d-short InkPass), canvas textures for signs/faces, sprite stickers.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const INK = "#0b0a0c";
// Materiais: MeshStandard de rugosidade alta (tecido/plástico fosco, luz de sol + céu com sombra suave).
// O nome `toon` ficou por compatibilidade com o resto do motor.
const matCache = new Map<string, THREE.Material>();
export const std = (color: string, rough = 0.82, metal = 0, emissive = 0) => {
  const k = color + "|" + emissive + "|" + rough + "|" + metal;
  if (!matCache.has(k)) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    if (emissive) { m.emissive = new THREE.Color(color); m.emissiveIntensity = emissive; }
    matCache.set(k, m);
  }
  return matCache.get(k)! as THREE.MeshStandardMaterial;
};
export const toon = (color: string, emissive = 0) => std(color, 0.82, 0, emissive);
/** sempre aceso (janela iluminada, lâmpada): não sofre luz nem tone mapping */
export const glow = (color: string) => {
  const k = "glow|" + color;
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshBasicMaterial({ color, toneMapped: false }));
  return matCache.get(k)! as THREE.MeshBasicMaterial;
};
/** material com textura (cache pela chave dada) */
export const texStd = (key: string, make: () => THREE.Texture, rough = 0.9, color = "#ffffff") => {
  const k = "tex|" + key;
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ map: make(), roughness: rough, metalness: 0, color }));
  return matCache.get(k)! as THREE.MeshStandardMaterial;
};
const inkMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });

/** inverted hull with a constant world thickness t on every side of a w*h*d box-like mesh */
export const ink = (m: THREE.Mesh, w: number, h: number, d: number, t = 0.045) => {
  const o = new THREE.Mesh(m.geometry, inkMat);
  o.scale.set(1 + (2 * t) / w, 1 + (2 * t) / h, 1 + (2 * t) / d);
  o.castShadow = false; o.receiveShadow = false;
  m.add(o);
  return m;
};

const boxGeo = new Map<string, THREE.BoxGeometry>();
export const geo = (w: number, h: number, d: number) => {
  const k = `${w}|${h}|${d}`;
  if (!boxGeo.has(k)) boxGeo.set(k, new THREE.BoxGeometry(w, h, d));
  return boxGeo.get(k)!;
};

export const box = (parent: THREE.Object3D, w: number, h: number, d: number, color: string | THREE.Material | THREE.Material[],
  x = 0, y = 0, z = 0, t: number | false = 0.045) => {
  const mat = typeof color === "string" ? toon(color) : color;
  const m = new THREE.Mesh(geo(w, h, d), mat as THREE.Material);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  if (t !== false) ink(m, w, h, d, t);
  parent.add(m);
  return m;
};

export const canvasTex = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d")!;
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

/** unlit sign face (painted signs lit by a side sun go grey: gotcha from cartoon-3d-short) */
export const signTex = (text: string, bg: string, fg: string, w = 512, h = 160, font = 92) =>
  canvasTex(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = INK; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, h - 14);
    g.fillStyle = fg; g.font = `900 ${font}px "DejaVu Sans", Arial, sans-serif`;
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(text, w / 2, h / 2 + 4);
  });

export const sign = (parent: THREE.Object3D, text: string, bg: string, fg: string, w: number, h: number,
  x: number, y: number, z: number, ry = 0, font = 92) => {
  const tex = signTex(text, bg, fg, 512, Math.round((512 * h) / w), font);
  const faceM = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  const side = toon(bg);
  const m = new THREE.Mesh(geo(w, h, 0.18), [side, side, side, side, faceM, side]);
  m.position.set(x, y, z); m.rotation.y = ry;
  ink(m, w, h, 0.18, 0.04);
  parent.add(m);
  return m;
};

/** comic sticker: camera-facing sprite, drawn on top, pops in (0.6 -> 1.15 -> 1) */
export type Sticker = { sprite: THREE.Sprite; at: number; dur: number; size: number; follow?: () => THREE.Vector3 };
export const makeSticker = (text: string, fill: string, size: number, at: number, dur: number, pos: THREE.Vector3 | (() => THREE.Vector3)): Sticker => {
  const W = 512, H = 256;
  const tex = canvasTex(W, H, (g) => {
    g.font = `900 ${text.length > 4 ? 120 : 170}px "DejaVu Sans", Arial, sans-serif`;
    g.textAlign = "center"; g.textBaseline = "middle";
    g.lineJoin = "round";
    g.fillStyle = INK; g.fillText(text, W / 2 + 10, H / 2 + 12);
    g.strokeStyle = INK; g.lineWidth = 26; g.strokeText(text, W / 2, H / 2);
    g.fillStyle = fill; g.fillText(text, W / 2, H / 2);
  });
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true, toneMapped: false, fog: false });
  const s = new THREE.Sprite(mat);
  s.renderOrder = 999;
  if (typeof pos !== "function") s.position.copy(pos);
  return { sprite: s, at, dur, size, follow: typeof pos === "function" ? pos : undefined };
};
export const poseSticker = (s: Sticker, f: number) => {
  const t = f - s.at;
  const on = t >= 0 && t < s.dur;
  s.sprite.visible = on;
  if (!on) return;
  if (s.follow) s.sprite.position.copy(s.follow());
  const pop = t < 3 ? 0.6 + (0.55 * t) / 3 : t < 6 ? 1.15 - (0.15 * (t - 3)) / 3 : 1;
  const out = s.dur - t < 4 ? (s.dur - t) / 4 : 1;
  const k = s.size * pop * out;
  s.sprite.scale.set(k * 2, k, 1);
  s.sprite.position.y += Math.sin(t * 0.25) * 0.02 * s.size;
};

export const rng = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
export const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * t * (t * (t * 6 - 15) + 10); };

// ---- formas arredondadas e geometria juntada (menos chamadas de desenho = render mais leve)
const sphG = new THREE.SphereGeometry(1, 16, 11), cylG = new Map<string, THREE.CylinderGeometry>();
export const sphere = (parent: THREE.Object3D, color: string | THREE.Material, x: number, y: number, z: number, sx: number, sy = sx, sz = sx, shadow = true) => {
  const m = new THREE.Mesh(sphG, typeof color === "string" ? toon(color) : color);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m;
};
export const cyl = (parent: THREE.Object3D, rt: number, rb: number, h: number, color: string | THREE.Material, x: number, y: number, z: number, seg = 12, shadow = true) => {
  const k = `${rt}|${rb}|${h}|${seg}`;
  if (!cylG.has(k)) cylG.set(k, new THREE.CylinderGeometry(rt, rb, h, seg));
  const m = new THREE.Mesh(cylG.get(k)!, typeof color === "string" ? toon(color) : color);
  m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m;
};
/** halo de luz (sprite aditivo) para postes e lâmpadas acesas à noite */
let haloT: THREE.Texture | null = null;
export const halo = (parent: THREE.Object3D, color: string, x: number, y: number, z: number, size = 4, opacity = 0.75) => {
  if (!haloT) haloT = canvasTex(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.18, "rgba(255,255,255,0.55)"); gr.addColorStop(0.5, "rgba(255,255,255,0.12)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloT, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
  s.position.set(x, y, z); s.scale.set(size, size, 1); s.userData.dyn = true; parent.add(s); return s;
};

/** junta todas as malhas estáticas de um grupo por material (cenário inteiro vira poucas malhas).
 *  Pula: sprites, malhas com vários materiais, quem tem userData.dyn e grupos com userData.noBake. */
export const bake = (root: THREE.Group) => {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map<string, { mat: THREE.Material; cast: boolean; geos: THREE.BufferGeometry[] }>();
  const kill: THREE.Mesh[] = [];
  const walk = (o: THREE.Object3D, hidden: boolean) => {
    if (o !== root && (o.userData.noBake || o.userData.dyn)) return;
    const h = hidden || !o.visible;
    if ((o as THREE.Mesh).isMesh && !(o as any).isInstancedMesh && !Array.isArray((o as THREE.Mesh).material)) {
      const m = o as THREE.Mesh, mat = m.material as THREE.Material;
      if (!h) {
        const gg = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone());
        for (const k of Object.keys(gg.attributes)) if (!["position", "normal", "uv"].includes(k)) gg.deleteAttribute(k);
        gg.clearGroups();
        gg.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
        const key = mat.uuid + (m.castShadow ? "|c" : "|n");
        if (!buckets.has(key)) buckets.set(key, { mat, cast: m.castShadow, geos: [] });
        buckets.get(key)!.geos.push(gg);
      }
      kill.push(m);
    }
    o.children.forEach((c) => walk(c, h));
  };
  walk(root, false);
  // tira as malhas originais (os filhos não-malha delas, se houver, sobem para o pai)
  for (const m of kill) {
    const kids = m.children.filter((c) => !(c as THREE.Mesh).isMesh || (c.userData.dyn));
    for (const c of kids) { m.parent!.attach(c); }
    m.removeFromParent();
  }
  for (const { mat, cast, geos } of buckets.values()) {
    const ok = geos.filter((g) => g.attributes.uv && g.attributes.normal);
    if (!ok.length) continue;
    for (let i = 0; i < ok.length; i += 4000) {
      const merged = mergeGeometries(ok.slice(i, i + 4000), false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mm = new THREE.Mesh(merged, mat); mm.castShadow = cast; mm.receiveShadow = true; mm.frustumCulled = false;
      root.add(mm);
    }
  }
};
