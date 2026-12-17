// Cenários reutilizáveis ("um lugar, revisitado"). Cada cenário é montado em volta da origem local e devolve
// marcas nomeadas (onde os personagens ficam), lugares de figurantes e, para interiores, os limites da câmera.
// Visual: materiais foscos (MeshStandard) com sombra suave, texturas procedurais em escala de mundo, contorno fino
// só nas peças grandes. No fim o cenário inteiro é "assado" (bake) em poucas malhas: render leve.
import * as THREE from "three";
import { box, toon, std, glow, texStd, sign, canvasTex, geo, ink, rng, sphere, cyl, halo, bake } from "./kit";

export type Mark = { x: number; z: number; r: number; sentado?: boolean; y?: number };
export type SetInfo = {
  g: THREE.Group;
  marks: Record<string, Mark>;
  extras: Mark[];
  multidao?: Mark[]; // figurantes de fundo extras (exteriores)
  bounds?: { x0: number; x1: number; z0: number; z1: number }; // interiores: a câmera fica dentro
  anim?: (f: number) => void;
  interior: boolean;
  minY?: number;
  occ?: THREE.Object3D[]; // peças que somem quando a câmera entra nelas (copas de árvore)
  luz?: [number, number, number]; // luz quente local (luminária / poça dos postes à noite)
};
export const SET_TYPES = ["praca", "rua", "sala_aula", "padaria", "onibus", "casa", "quintal", "vazio"] as const;
export type SetType = (typeof SET_TYPES)[number];

// ---------------- texturas procedurais (em escala de mundo: 1 repetição = `tile` unidades) ----------------
const wrap = (t: THREE.Texture) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
const hexRGB = (h: string) => { const c = new THREE.Color(h); return [c.r * 255, c.g * 255, c.b * 255]; };
const vary = (h: string, r: () => number, a = 18) => { const [R, G, B] = hexRGB(h); const k = (r() - 0.5) * a; return `rgb(${R + k | 0},${G + k | 0},${B + k | 0})`; };

const TEX: Record<string, (c: string) => THREE.Texture> = {
  grass: () => wrap(canvasTex(512, 512, (g) => {
    const r = rng(3); g.fillStyle = "#6aa548"; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 40; i++) {
      const x = r() * 512, y = r() * 512, R = 30 + r() * 90, gr = g.createRadialGradient(x, y, 0, x, y, R);
      const col = r() > 0.5 ? "120,178,82" : "86,146,60"; gr.addColorStop(0, `rgba(${col},0.55)`); gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr; for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) { g.save(); g.translate(dx, dy); g.fillRect(x - R, y - R, 2 * R, 2 * R); g.restore(); }
    }
    for (let i = 0; i < 2600; i++) { g.fillStyle = ["#5e9a40", "#7fbb57", "#89c45f", "#548c38"][i % 4]; g.fillRect(r() * 512, r() * 512, 2, 5 + r() * 4); }
  })),
  cobble: () => wrap(canvasTex(512, 512, (g) => {
    const r = rng(11); g.fillStyle = "#8f8a80"; g.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 16; y++) for (let x = -1; x < 17; x++) {
      const l = 150 + r() * 40, t = r() * 10; g.fillStyle = `rgb(${l + t},${l + t - 6},${l - 8})`;
      g.beginPath(); g.roundRect(x * 32 + (y % 2) * 16 + 2, y * 32 + 2, 28, 28, 7); g.fill();
      g.fillStyle = "rgba(255,255,255,0.08)"; g.fillRect(x * 32 + (y % 2) * 16 + 5, y * 32 + 4, 20, 4);
    }
  })),
  sidewalk: () => wrap(canvasTex(256, 256, (g) => {
    const r = rng(5); g.fillStyle = "#c9c5bc"; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) { const l = 180 + r() * 40; g.fillStyle = `rgba(${l},${l},${l - 6},0.5)`; g.fillRect(r() * 256, r() * 256, 2, 2); }
    g.strokeStyle = "rgba(70,66,60,0.55)"; g.lineWidth = 3; for (const p of [0, 128]) { g.beginPath(); g.moveTo(p, 0); g.lineTo(p, 256); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(256, p); g.stroke(); }
  })),
  asphalt: () => wrap(canvasTex(512, 512, (g) => {
    const r = rng(7); g.fillStyle = "#3d4047"; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5000; i++) { const l = 48 + r() * 42; g.fillStyle = `rgb(${l},${l},${l + 5})`; g.fillRect(r() * 512, r() * 512, 2, 2); }
    g.strokeStyle = "rgba(20,20,24,0.6)"; g.lineWidth = 2;
    for (let i = 0; i < 6; i++) { let x = r() * 512, y = r() * 512; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 40; y += (r() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); }
  })),
  wood: () => wrap(canvasTex(512, 512, (g) => {
    const r = rng(13);
    for (let y = 0; y < 8; y++) {
      let x = -r() * 200;
      while (x < 512) {
        const len = 140 + r() * 200, l = 0.82 + r() * 0.3;
        g.fillStyle = `rgb(${176 * l | 0},${118 * l | 0},${70 * l | 0})`; g.fillRect(x, y * 64, len, 64);
        g.strokeStyle = `rgba(90,50,20,0.18)`; g.lineWidth = 2;
        for (let k = 0; k < 4; k++) { g.beginPath(); const yy = y * 64 + 10 + r() * 44; g.moveTo(x, yy); g.bezierCurveTo(x + len * 0.3, yy + (r() - 0.5) * 10, x + len * 0.6, yy + (r() - 0.5) * 10, x + len, yy); g.stroke(); }
        g.fillStyle = "rgba(50,26,10,0.7)"; g.fillRect(x, y * 64, 3, 64); x += len;
      }
      g.fillStyle = "rgba(50,26,10,0.7)"; g.fillRect(0, y * 64, 512, 3);
    }
  })),
  check: () => wrap(canvasTex(256, 256, (g) => {
    const r = rng(2);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? vary("#f1ede4", r, 8) : vary("#3a3f4a", r, 8); g.fillRect(x * 64, y * 64, 64, 64); }
    g.strokeStyle = "rgba(0,0,0,0.25)"; g.lineWidth = 2; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 256); g.stroke(); g.beginPath(); g.moveTo(0, i * 64); g.lineTo(256, i * 64); g.stroke(); }
  })),
  tiles: () => wrap(canvasTex(256, 256, (g) => {
    const r = rng(4);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = vary("#d9e0e4", r, 12); g.fillRect(x * 64, y * 64, 64, 64); }
    g.strokeStyle = "rgba(60,70,80,0.35)"; g.lineWidth = 3; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 256); g.stroke(); g.beginPath(); g.moveTo(0, i * 64); g.lineTo(256, i * 64); g.stroke(); }
  })),
  brick: (c) => wrap(canvasTex(256, 256, (g) => {
    const r = rng(9); g.fillStyle = "#d8d0c2"; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 16; y++) for (let x = -1; x < 5; x++) { g.fillStyle = vary(c, r, 34); g.fillRect(x * 64 + (y % 2) * 32 + 2, y * 16 + 2, 60, 13); }
  })),
  siding: (c) => wrap(canvasTex(128, 256, (g) => {
    const r = rng(6);
    for (let y = 0; y < 8; y++) { g.fillStyle = vary(c, r, 8); g.fillRect(0, y * 32, 128, 32); g.fillStyle = "rgba(0,0,0,0.22)"; g.fillRect(0, y * 32 + 28, 128, 4); g.fillStyle = "rgba(255,255,255,0.12)"; g.fillRect(0, y * 32, 128, 3); }
  })),
  plaster: (c) => wrap(canvasTex(256, 256, (g) => {
    const r = rng(8); g.fillStyle = c; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1400; i++) { g.fillStyle = r() > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.05)"; g.fillRect(r() * 256, r() * 256, 3, 3); }
  })),
  shingle: (c) => wrap(canvasTex(256, 256, (g) => {
    const r = rng(10); g.fillStyle = vary(c, r, 0); g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++) for (let x = -1; x < 9; x++) { g.fillStyle = vary(c, r, 26); g.fillRect(x * 32 + (y % 2) * 16 + 1, y * 32 + 1, 30, 29); g.fillStyle = "rgba(0,0,0,0.28)"; g.fillRect(x * 32 + (y % 2) * 16, y * 32 + 27, 32, 5); }
  })),
  tower: (c) => wrap(canvasTex(128, 128, (g) => {
    g.fillStyle = c; g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = "rgba(40,60,90,0.55)"; g.fillRect(x * 32 + 8, y * 32 + 8, 16, 18); }
  })),
  towerN: (c) => wrap(canvasTex(128, 128, (g) => {
    const r = rng(c.length * 7 + 1); g.fillStyle = "#1b2133"; g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = r() > 0.55 ? "#ffd27a" : "#2a3350"; g.fillRect(x * 32 + 8, y * 32 + 8, 16, 18); }
  })),
};
const tmat = (kind: string, c = "", rough = 0.92) => texStd(kind + c, () => TEX[kind](c), rough);
/** caixa com UV em escala de mundo (a textura não estica) */
const uvGeo = new Map<string, THREE.BoxGeometry>();
const tbox = (parent: THREE.Object3D, w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, tile = 4, t: number | false = false, shadow = true) => {
  const k = `${w}|${h}|${d}|${tile}`;
  if (!uvGeo.has(k)) {
    const gg = new THREE.BoxGeometry(w, h, d), uv = gg.attributes.uv as THREE.BufferAttribute;
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v; uv.setXY(i, (uv.getX(i) * dims[f][0]) / tile, (uv.getY(i) * dims[f][1]) / tile); }
    uvGeo.set(k, gg);
  }
  const m = new THREE.Mesh(uvGeo.get(k)!, mat);
  m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true;
  if (t !== false) ink(m, w, h, d, t);
  parent.add(m); return m;
};
const floor = (g: THREE.Group, w: number, d: number, kind: string, cx = 0, cz = 0, tile = 8, y = 0) => {
  const t = TEX[kind]("").clone(); t.needsUpdate = true; t.repeat.set(w / tile, d / tile); wrap(t);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, metalness: 0 }));
  m.rotation.x = -Math.PI / 2; m.position.set(cx, y, cz); m.receiveShadow = true; m.userData.dyn = true; g.add(m);
  return m;
};

// ---------------- peças ----------------
let NIGHT = false;
const glass = () => (NIGHT ? glow("#ffcf7e") : std("#9ec4e4", 0.25, 0.05, 0.18));
const winFramed = (g: THREE.Object3D, x: number, y: number, z: number, w = 1.6, h = 2, trim = "#f3ede0", ry = 0, lit = true) => {
  const p = new THREE.Group(); p.position.set(x, y, z); p.rotation.y = ry; g.add(p);
  box(p, w + 0.36, h + 0.36, 0.16, trim, 0, 0, 0, false);
  box(p, w, h, 0.2, lit ? glass() : std("#7f9bb4", 0.3, 0.05, 0.1), 0, 0, 0.0, false);
  box(p, 0.1, h, 0.26, trim, 0, 0, 0, false); box(p, w, 0.1, 0.26, trim, 0, 0, 0, false);
  box(p, w + 0.6, 0.16, 0.5, trim, 0, -h / 2 - 0.25, 0.18, false);
};
const door = (g: THREE.Object3D, x: number, z: number, c = "#7a3f2a", trim = "#f3ede0", w = 1.9, h = 3.3) => {
  box(g, w + 0.4, h + 0.25, 0.18, trim, x, h / 2 + 0.6, z, false);
  box(g, w, h, 0.24, c, x, h / 2 + 0.55, z + 0.02, 0.025);
  box(g, w * 0.7, h * 0.3, 0.27, std(c, 0.7, 0, 0), x, h * 0.72 + 0.55, z + 0.02, false);
  sphere(g, std("#d6b04a", 0.35, 0.6), x + w * 0.35, h * 0.48 + 0.55, z + 0.2, 0.09, 0.09, 0.09, false);
  box(g, w + 1.0, 0.3, 1.1, "#a9a296", x, 0.45, z + 0.55, false);
};
// telhado de duas águas com beiral (cumeeira ao longo de z do grupo) + oitão
const gable = (g: THREE.Object3D, w: number, d: number, y: number, roof: string, wall: string, ang = 0.6) => {
  const s = w / 2 + 0.55, L = s / Math.cos(ang), rise = (w / 2) * Math.tan(ang);
  const mat = tmat("shingle", roof, 0.88);
  for (const sd of [-1, 1]) {
    const m = tbox(g, L + 0.1, 0.32, d + 1.0, mat, sd * s / 2, y + (w / 2 - s / 2) * Math.tan(ang) + 0.16, 0, 3, 0.035);
    m.rotation.z = -sd * ang;
  }
  box(g, 0.45, 0.4, d + 1.1, std(roof, 0.8), 0, y + rise + 0.1, 0, false);
  const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(0, rise); sh.closePath();
  const eg = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false }); eg.translate(0, 0, -d / 2);
  const tri = new THREE.Mesh(eg, std(wall, 0.9)); tri.position.y = y; tri.castShadow = true; tri.receiveShadow = true; g.add(tri);
  return rise;
};
type B = { x: number; z: number; w: number; h: number; d: number; wall: string; roof: string; face: number };
/** prédio comercial (com placa) ou sobrado; frente em +z local */
export const building = (root: THREE.Object3D, b: B, signText?: [string, string, string], kind: "tijolo" | "reboco" = "reboco") => {
  const g = new THREE.Group();
  g.position.set(b.x, 0, b.z); g.rotation.y = b.face; root.add(g);
  tbox(g, b.w, b.h, b.d, kind === "tijolo" ? tmat("brick", b.wall) : tmat("plaster", b.wall), 0, b.h / 2, 0, 4, 0.04);
  box(g, b.w + 0.4, 0.45, b.d + 0.4, "#ece4d2", 0, b.h + 0.22, 0, 0.03);
  box(g, b.w + 0.2, 0.8, b.d + 0.2, "#8d8478", 0, 0.4, 0, 0.03);
  const g2 = new THREE.Group(); g2.rotation.y = Math.PI / 2; g2.position.y = b.h + 0.45; g.add(g2);
  gable(g2, b.d + 0.4, b.w + 0.4, 0, b.roof, b.wall, 0.42);
  const zf = b.d / 2 + 0.06, cols = Math.max(2, Math.round(b.w / 3.6)), rows = Math.max(1, Math.floor((b.h - 4.2) / 3.2));
  for (let row = 0; row < rows; row++) for (let i = 0; i < cols; i++) {
    const x = (i - (cols - 1) / 2) * (b.w / cols), y = 5.6 + row * 3.2;
    if (signText && row === 0 && Math.abs(x) < 4.5) continue;
    winFramed(g, x, y, zf, 1.5, 1.9, "#f3ede0", 0, !NIGHT || (i + row + b.x) % 3 !== 0);
  }
  door(g, 0, zf, "#6b3f2a");
  if (signText) {
    sign(g, signText[0], signText[1], signText[2], Math.min(b.w - 1.5, 8), 1.8, 0, 5.6, zf + 0.15, 0, signText[0].length > 9 ? 64 : 84);
    // toldo listrado
    const aw = texStd("toldo" + signText[1], () => wrap(canvasTex(128, 64, (c) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? "#f6f1e6" : signText[2]; c.fillRect(i * 16, 0, 16, 64); } })), 0.9);
    const m = tbox(g, 5.2, 0.12, 1.8, aw, 0, 4.4, zf + 0.85, 1.6, 0.025); m.rotation.x = 0.35;
    [-2.6, 2.6].forEach((x) => { box(g, 0.5, 1.1, 0.5, std("#8b5a3a", 0.9), x, 0.55, zf + 0.9, false); sphere(g, "#4f8f3a", x, 1.4, zf + 0.9, 0.55); });
  }
  return g;
};
/** casinha com telhado de duas águas, porta, janelas com moldura, caixa de correio e cerca; frente em +z local */
const house = (root: THREE.Object3D, x: number, z: number, face: number, w: number, d: number, h: number, wall: string, roof: string, kind: "tijolo" | "madeira" | "reboco", seed: number, extras = true) => {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = face; root.add(g);
  const r = rng(seed * 13 + 5);
  const wm = kind === "tijolo" ? tmat("brick", wall) : kind === "madeira" ? tmat("siding", wall) : tmat("plaster", wall);
  tbox(g, w, h, d, wm, 0, h / 2, 0, 4, 0.035);
  box(g, w + 0.3, 0.6, d + 0.3, "#8a8378", 0, 0.3, 0, false);
  const front = r() > 0.5;
  if (front) gable(g, w, d, h, roof, wall, 0.62);
  else { const g2 = new THREE.Group(); g2.rotation.y = Math.PI / 2; g2.position.y = h; g.add(g2); gable(g2, d, w, 0, roof, wall, 0.55); }
  if (r() > 0.4) box(g, 1.1, 3.2, 1.1, tmat("brick", "#9a5a44"), w * 0.25, h + 2.2, -d * 0.15, 0.03);
  const zf = d / 2 + 0.05, dx = (r() - 0.5) * w * 0.3, trim = r() > 0.5 ? "#f5f0e6" : "#ece2cf";
  door(g, dx, zf, ["#7a3f2a", "#2f5a7a", "#8a2f2f", "#3e6b45"][seed % 4], trim);
  [-1, 1].forEach((sd) => { const wx = dx + sd * (w * 0.3 + 0.4); if (Math.abs(wx) < w / 2 - 1) winFramed(g, wx, 3.0, zf, 1.7, 1.7, trim); });
  if (h > 8) [-1, 1].forEach((sd) => winFramed(g, sd * w * 0.25, h - 2.6, zf, 1.4, 1.5, trim));
  winFramed(g, w / 2 + 0.05, 3.0, 0, 1.6, 1.7, trim, Math.PI / 2); winFramed(g, -w / 2 - 0.05, 3.0, 0, 1.6, 1.7, trim, -Math.PI / 2);
  if (extras) {
    // caixa de correio, arbustos, cerquinha
    const mx = dx + (dx > 0 ? -2.6 : 2.6);
    box(g, 0.2, 2.2, 0.2, "#6b4a2b", mx, 1.1, zf + 4.2, false); box(g, 0.7, 0.6, 1.0, ["#3a64a8", "#c23b2e", "#2f2f33"][seed % 3], mx, 2.4, zf + 4.2, 0.02);
    bush(g, -w / 2 + 1.2, zf + 0.9, 0.9); bush(g, w / 2 - 1.2, zf + 0.9, 0.8);
    if (r() > 0.45) { fence(g, -w / 2 - 0.5, zf + 5.2, dx - 1.6, zf + 5.2); fence(g, dx + 1.6, zf + 5.2, w / 2 + 0.5, zf + 5.2); }
  }
  return g;
};
const fence = (g: THREE.Object3D, x0: number, z0: number, x1: number, z1: number, c = "#f4f1ea", h = 1.5) => {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(L / 0.55)), a = Math.atan2(z1 - z0, x1 - x0);
  const p = new THREE.Group(); p.position.set(x0, 0, z0); p.rotation.y = -a; g.add(p);
  for (let i = 0; i <= n; i++) box(p, 0.22, h, 0.1, c, (i / n) * L, h / 2, 0, false);
  box(p, L, 0.16, 0.08, c, L / 2, h * 0.35, -0.08, false); box(p, L, 0.16, 0.08, c, L / 2, h * 0.75, -0.08, false);
};
const LEAF = ["#4f9a3a", "#5aa843", "#468a33", "#62ad4a"];
let OCC: THREE.Object3D[] = [];
const tree = (root0: THREE.Object3D, x0: number, z0: number, s = 1, k = 0) => {
  // árvore = grupo próprio (assado à parte) que some se a câmera entrar na copa
  const root = new THREE.Group(); root.position.set(x0, 0, z0); root0.add(root); const x = 0, z = 0;
  cyl(root, 0.3 * s, 0.45 * s, 4 * s, std("#7a5233", 0.95), x, 2 * s, z, 8);
  const c = LEAF[k % 4], c2 = LEAF[(k + 1) % 4];
  sphere(root, c, x, 5.4 * s, z, 2.6 * s, 2.3 * s, 2.6 * s);
  sphere(root, c2, x + 1.3 * s, 4.7 * s, z + 0.5 * s, 1.8 * s);
  sphere(root, c2, x - 1.2 * s, 4.9 * s, z - 0.6 * s, 1.9 * s);
  sphere(root, c, x + 0.2 * s, 6.9 * s, z - 0.2 * s, 1.7 * s);
  bake(root); root.userData.dyn = true; root.userData.occ = 3.6 * s; OCC.push(root);
};
const bush = (root: THREE.Object3D, x: number, z: number, s = 1) => {
  sphere(root, "#3f8432", x, 0.6 * s, z, 1.0 * s, 0.8 * s, 1.0 * s, false);
  sphere(root, "#4c973b", x + 0.7 * s, 0.5 * s, z + 0.2 * s, 0.75 * s, 0.6 * s, 0.75 * s, false);
  sphere(root, "#4c973b", x - 0.6 * s, 0.45 * s, z - 0.1 * s, 0.7 * s, 0.55 * s, 0.7 * s, false);
};
const flowers = (root: THREE.Object3D, x: number, z: number, w: number, d: number, seed: number) => {
  const r = rng(seed); box(root, w, 0.4, d, std("#6b4a33", 0.95), x, 0.2, z, false);
  for (let i = 0; i < Math.round(w * d * 1.4); i++) sphere(root, ["#ff6f91", "#ffd23f", "#ffffff", "#c86bff", "#ff8c3a"][i % 5], x + (r() - 0.5) * (w - 0.4), 0.55, z + (r() - 0.5) * (d - 0.4), 0.18, 0.18, 0.18, false);
};
const lamp = (root: THREE.Object3D, x: number, z: number) => {
  cyl(root, 0.32, 0.4, 0.8, std("#2b2f36", 0.6, 0.3), x, 0.4, z, 8);
  cyl(root, 0.13, 0.16, 7.2, std("#2b2f36", 0.6, 0.3), x, 4.2, z, 8);
  box(root, 0.18, 0.18, 1.3, std("#2b2f36", 0.6, 0.3), x, 7.7, z + 0.55, false);
  box(root, 0.8, 0.75, 0.8, NIGHT ? glow("#ffe2a6") : std("#f4ecd8", 0.4, 0, 0.1), x, 7.25, z + 1.15, false);
  box(root, 1.0, 0.22, 1.0, std("#2b2f36", 0.6, 0.3), x, 7.7, z + 1.15, false);
  if (NIGHT) halo(root, "#ffcf80", x, 7.2, z + 1.15, 6, 0.7);
};
const bench = (root: THREE.Object3D, x: number, z: number, ry: number) => {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; root.add(g);
  for (let i = 0; i < 3; i++) box(g, 3.2, 0.14, 0.3, "#a8743f", 0, 1, -0.35 + i * 0.35, 0.02);
  for (let i = 0; i < 2; i++) box(g, 3.2, 0.3, 0.12, "#a8743f", 0, 1.45 + i * 0.4, -0.5, 0.02);
  box(g, 0.2, 1, 0.9, std("#2b2f36", 0.6, 0.3), -1.3, 0.5, 0, false); box(g, 0.2, 1, 0.9, std("#2b2f36", 0.6, 0.3), 1.3, 0.5, 0, false);
};
const bin = (root: THREE.Object3D, x: number, z: number) => { cyl(root, 0.5, 0.42, 1.4, std("#3d6b4a", 0.6, 0.2), x, 0.7, z, 10); cyl(root, 0.56, 0.56, 0.12, std("#2b2f36", 0.6, 0.3), x, 1.45, z, 10); };
const hydrant = (root: THREE.Object3D, x: number, z: number) => { cyl(root, 0.25, 0.3, 1.1, std("#d6362e", 0.5, 0.1), x, 0.55, z, 10); sphere(root, std("#d6362e", 0.5, 0.1), x, 1.15, z, 0.27, 0.22, 0.27, false); };
const car = (root: THREE.Object3D, x: number, z: number, ry: number, c: string) => {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; root.add(g);
  const paint = std(c, 0.35, 0.25);
  box(g, 7, 1.4, 3.2, paint, 0, 1.25, 0, 0.035); box(g, 4, 1.3, 3.0, paint, -0.3, 2.6, 0, 0.035);
  box(g, 3.7, 1.05, 3.06, std("#2a3a4c", 0.15, 0.4), -0.3, 2.62, 0, false); box(g, 4.1, 1.05, 2.6, std("#2a3a4c", 0.15, 0.4), -0.3, 2.62, 0, false);
  box(g, 7.15, 0.35, 3.3, std("#2b2b2f", 0.6), 0, 0.65, 0, false);
  [[3.5, 1.1], [3.5, -1.1]].forEach(([a, b]) => box(g, 0.1, 0.4, 0.6, NIGHT ? glow("#fff3c4") : std("#fff6d8", 0.3, 0, 0.3), a, 1.5, b, false));
  [[-3.5, 1.1], [-3.5, -1.1]].forEach(([a, b]) => box(g, 0.1, 0.35, 0.6, NIGHT ? glow("#ff4a3a") : std("#c0302a", 0.3, 0, 0.4), a, 1.5, b, false));
  [[-2.3, 1.5], [2.3, 1.5], [-2.3, -1.5], [2.3, -1.5]].forEach(([a, b]) => {
    const w = cyl(g, 0.68, 0.68, 0.5, std("#1c1c20", 0.8), a, 0.68, b, 14); w.rotation.x = Math.PI / 2;
    const h = cyl(g, 0.34, 0.34, 0.54, std("#b9bec6", 0.3, 0.7), a, 0.68, b, 10, false); h.rotation.x = Math.PI / 2;
  });
};
/** fundo: morros e, se pedido, uma skyline de prédios na névoa */
const fundo = (g: THREE.Group, seed: number, sky = true) => {
  const r = rng(seed * 7 + 3);
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI * 0.95 + (i / 8) * Math.PI * 1.9 + Math.PI, R = 150 + r() * 60;
    sphere(g, NIGHT ? "#203024" : ["#6e9e4a", "#7aa957", "#628f42"][i % 3], Math.sin(a) * R, -6, Math.cos(a) * R - 20, 55 + r() * 40, 18 + r() * 14, 40 + r() * 20, false);
  }
  if (!sky) return;
  for (let i = 0; i < 26; i++) {
    const a = Math.PI + (r() - 0.5) * 1.9, R = 175 + r() * 40, w = 8 + r() * 10, h = 22 + r() * 55;
    const c = ["#a9b7c8", "#bcc6d2", "#97a8bd", "#c9cfd6"][i % 4];
    tbox(g, w, h, w, NIGHT ? tmat("towerN", c + i % 3, 0.9) : tmat("tower", c, 0.8), Math.sin(a) * R, h / 2, Math.cos(a) * R, 6, false, false);
  }
};
// interiores
const room = (g: THREE.Group, w: number, z0: number, z1: number, wall: string, trim: string, h = 9) => {
  const d = z1 - z0, cz = (z0 + z1) / 2, wm = tmat("plaster", wall);
  const low = std(new THREE.Color(wall).multiplyScalar(0.8).getStyle(), 0.85);
  tbox(g, w, h, 0.5, wm, 0, h / 2, z0, 4, 0.04, false);
  tbox(g, w, h, 0.5, wm, 0, h / 2, z1, 4, 0.04, false);
  tbox(g, 0.5, h, d, wm, -w / 2, h / 2, cz, 4, 0.04, false);
  tbox(g, 0.5, h, d, wm, w / 2, h / 2, cz, 4, 0.04, false);
  // lambri (parte de baixo mais escura) + rodapé + roda-teto
  box(g, w - 0.6, 2.6, 0.12, low, 0, 1.3, z0 + 0.3, false); box(g, w - 0.6, 2.6, 0.12, low, 0, 1.3, z1 - 0.3, false);
  box(g, 0.12, 2.6, d - 0.6, low, -w / 2 + 0.3, 1.3, cz, false); box(g, 0.12, 2.6, d - 0.6, low, w / 2 - 0.3, 1.3, cz, false);
  box(g, w - 0.5, 0.2, 0.2, trim, 0, 2.65, z0 + 0.32, false); box(g, w - 0.5, 0.2, 0.2, trim, 0, 2.65, z1 - 0.32, false);
  box(g, 0.2, 0.2, d - 0.5, trim, -w / 2 + 0.32, 2.65, cz, false); box(g, 0.2, 0.2, d - 0.5, trim, w / 2 - 0.32, 2.65, cz, false);
  box(g, w, 0.6, 0.6, trim, 0, 0.3, z0 + 0.3, false);
  box(g, 0.6, 0.6, d, trim, -w / 2 + 0.3, 0.3, cz, false);
  box(g, 0.6, 0.6, d, trim, w / 2 - 0.3, 0.3, cz, false);
  box(g, w, 0.35, 0.7, trim, 0, h - 0.2, z0 + 0.3, false);
};
const windowOn = (g: THREE.Group, x: number, y: number, z: number, ry = 0, w = 3, h = 2.6) => {
  const p = new THREE.Group(); p.position.set(x, y, z); p.rotation.y = ry; g.add(p);
  box(p, w + 0.5, h + 0.5, 0.36, "#f3ead8", 0, 0, 0, 0.03);
  box(p, w, h, 0.4, NIGHT ? std("#1d2a4a", 0.3, 0, 0.6) : glow("#cfe6ff"), 0, 0, 0, false);
  box(p, 0.14, h, 0.46, "#f3ead8", 0, 0, 0, false); box(p, w, 0.14, 0.46, "#f3ead8", 0, 0, 0, false);
  box(p, w + 0.9, 0.2, 0.7, "#f3ead8", 0, -h / 2 - 0.3, 0.2, false);
  // cortinas
  [-1, 1].forEach((sd) => box(p, 0.7, h + 1, 0.2, "#c0574a", sd * (w / 2 + 0.55), 0.2, 0.35, false));
};
const frame = (g: THREE.Group, x: number, y: number, z: number, c: string, ry = 0) => {
  const p = new THREE.Group(); p.position.set(x, y, z); p.rotation.y = ry; g.add(p);
  box(p, 2.2, 1.6, 0.15, "#6b4a2b", 0, 0, 0, 0.02); box(p, 1.8, 1.2, 0.18, c, 0, 0, 0, false);
  box(p, 1.8, 0.5, 0.2, new THREE.Color(c).multiplyScalar(0.6).getStyle(), 0, -0.35, 0, false); sphere(p, "#fff3c0", 0.45, 0.25, 0.1, 0.18, 0.18, 0.05, false);
};
const chair = (g: THREE.Group, x: number, z: number, ry: number, c = "#8a5a35") => {
  const p = new THREE.Group(); p.position.set(x, 0, z); p.rotation.y = ry; g.add(p);
  box(p, 2.0, 0.3, 2.0, c, 0, 1.0, 0, 0.03); box(p, 2.0, 0.3, 0.3, c, 0, 3.2, -0.95, 0.03);
  [-0.7, 0, 0.7].forEach((xx) => box(p, 0.22, 2.0, 0.22, c, xx, 2.1, -0.95, false));
  [[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85]].forEach(([a, b]) => box(p, 0.22, 1.0, 0.22, c, a, 0.5, b, false));
};
const loaf = (g: THREE.Object3D, x: number, y: number, z: number, s = 1) => {
  sphere(g, "#c98a3e", x, y, z, 0.6 * s, 0.32 * s, 0.34 * s, false); sphere(g, "#e0a85a", x, y + 0.12 * s, z, 0.45 * s, 0.22 * s, 0.26 * s, false);
};
/** luminária pendente acesa (fio, cúpula, lâmpada com halo) */
const pendant = (g: THREE.Group, x: number, y: number, z: number, c = "#2f3a3a", s = 1) => {
  cyl(g, 0.04, 0.04, 14 - y, std("#1a1a1a", 0.7), x, (14 + y) / 2, z, 5, false);
  cyl(g, 0.35 * s, 1.3 * s, 0.9 * s, std(c, 0.5, 0.2), x, y, z, 16, false);
  sphere(g, glow("#fff2c8"), x, y - 0.45 * s, z, 0.32 * s, 0.32 * s, 0.32 * s, false);
  halo(g, "#ffd894", x, y - 0.6 * s, z, 3.6 * s, 0.55);
};
const plant = (g: THREE.Object3D, x: number, z: number, s = 1) => {
  cyl(g, 0.55 * s, 0.4 * s, 1.1 * s, std("#b9653d", 0.9), x, 0.55 * s, z, 12);
  cyl(g, 0.5 * s, 0.5 * s, 0.1 * s, std("#4a3222", 1), x, 1.08 * s, z, 12, false);
  sphere(g, "#3f8a3a", x, 2.0 * s, z, 0.9 * s, 1.2 * s, 0.9 * s);
  sphere(g, "#4f9e45", x + 0.5 * s, 2.6 * s, z + 0.2 * s, 0.6 * s, 0.8 * s, 0.6 * s, false);
  sphere(g, "#4f9e45", x - 0.45 * s, 2.5 * s, z - 0.2 * s, 0.55 * s, 0.75 * s, 0.55 * s, false);
};
const shelf = (g: THREE.Group, x: number, z: number, ry: number, seed: number) => {
  const p = new THREE.Group(); p.position.set(x, 0, z); p.rotation.y = ry; g.add(p);
  const r = rng(seed), wd = "#7a4f2e";
  box(p, 4, 6.5, 0.2, wd, 0, 3.25, -0.6, 0.03); box(p, 0.2, 6.5, 1.3, wd, -2, 3.25, 0, 0.03); box(p, 0.2, 6.5, 1.3, wd, 2, 3.25, 0, 0.03);
  for (let s = 0; s < 4; s++) {
    box(p, 4, 0.18, 1.3, wd, 0, 0.4 + s * 1.9, 0, false);
    let bx = -1.8; while (bx < 1.6) { const bw = 0.18 + r() * 0.22, bh = 0.9 + r() * 0.6; box(p, bw, bh, 0.9, ["#b84a3a", "#3d6fb0", "#e0b040", "#4a8a5a", "#7a4a8a", "#e8e0d0"][Math.floor(r() * 6)], bx + bw / 2, 0.5 + s * 1.9 + bh / 2, 0.05, false); bx += bw + 0.03; }
  }
};
const rug = (g: THREE.Group, x: number, z: number, w: number, d: number, c: string, c2: string) => {
  const m = texStd("rug" + c + c2, () => canvasTex(256, 256, (q) => { q.fillStyle = c; q.fillRect(0, 0, 256, 256); q.strokeStyle = c2; q.lineWidth = 14; q.strokeRect(20, 20, 216, 216); q.lineWidth = 6; q.strokeRect(44, 44, 168, 168); }), 1);
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); p.rotation.x = -Math.PI / 2; p.position.set(x, 0.04, z); p.receiveShadow = true; g.add(p);
};

export const buildSet = (type: SetType, placas: string[] = [], seed = 1, ceu = "dia"): SetInfo => {
  NIGHT = ceu === "noite"; OCC = [];
  const g = new THREE.Group();
  const r = rng(seed * 31 + 7);
  const P = (i: number, d: string) => (placas[i] ?? d).toUpperCase();
  const walls = ["#e7c9a0", "#d9a98a", "#efe0bd", "#c7b48f", "#e6d2b5", "#b9c7a7", "#f0c9c0", "#bcd3e0"], roofs = ["#9c4a3a", "#566a8c", "#7a5a3c", "#a2573f"];
  const kinds = ["madeira", "tijolo", "reboco"] as const;
  const M = (x: number, z: number, r = 0, sentado = false): Mark => ({ x, z, r, sentado });
  const face0 = (x: number, z: number, cx = 0, cz = 2): Mark => M(x, z, Math.atan2(cx - x, cz - z));
  let info: SetInfo;

  if (type === "praca") {
    floor(g, 400, 400, "grass", 0, 0, 14, -0.03); floor(g, 90, 80, "cobble", 0, -5, 6);
    // meio-fio em volta da praça
    box(g, 90.6, 0.3, 0.6, "#b9b2a5", 0, 0.12, 35.2, false); box(g, 90.6, 0.3, 0.6, "#b9b2a5", 0, 0.12, -45.2, false);
    box(g, 0.6, 0.3, 80, "#b9b2a5", -45.2, 0.12, -5, false); box(g, 0.6, 0.3, 80, "#b9b2a5", 45.2, 0.12, -5, false);
    building(g, { x: -17, z: -23, w: 12, h: 11, d: 12, wall: "#e3d2a8", roof: "#b5523b", face: 0 }, [P(0, "PADARIA"), "#f6ead0", "#8a3b22"]);
    building(g, { x: 0, z: -26, w: 14, h: 15, d: 14, wall: "#c98f6b", roof: "#4f5a7a", face: 0 }, [P(1, "PREFEITURA"), "#2f3b5c", "#f6e7b8"], "tijolo");
    building(g, { x: 17, z: -23, w: 12, h: 10, d: 12, wall: "#9fb8c9", roof: "#4b6b8a", face: 0 }, [P(2, "MERCADO"), "#f2f2f2", "#c0392b"]);
    for (let i = 0; i < 4; i++) {
      house(g, -36, -12 + i * 13, Math.PI / 2, 11, 9, 7 + (i % 2) * 2.5, walls[i], roofs[i % 4], kinds[i % 3], i, false);
      house(g, 36, -12 + i * 13, -Math.PI / 2, 11, 9, 8 - (i % 2) * 1.5, walls[(i + 2) % 8], roofs[(i + 1) % 4], kinds[(i + 1) % 3], i + 4, false);
    }
    for (let i = 0; i < 5; i++) house(g, -28 + i * 14, 38, Math.PI, 12, 9, 7 + (i % 3) * 1.6, walls[(i + 3) % 8], roofs[(i + 2) % 4], kinds[(i + 2) % 3], i + 8, false);
    for (let i = 0; i < 6; i++) building(g, { x: -40 + i * 16, z: -48, w: 14, h: 13 + (i % 3) * 3, d: 12, wall: walls[i % 8], roof: roofs[i % 4], face: 0 }, undefined, i % 2 ? "tijolo" : "reboco");
    // chafariz
    cyl(g, 3.6, 3.8, 0.9, std("#d4cbbb", 0.8), 0, 0.45, -12, 16); cyl(g, 3.2, 3.2, 0.1, std("#5fb7e6", 0.1, 0, 0.25), 0, 0.85, -12, 16, false);
    cyl(g, 0.6, 0.8, 3, std("#d4cbbb", 0.8), 0, 1.5, -12, 12); cyl(g, 1.6, 0.9, 0.5, std("#d4cbbb", 0.8), 0, 3.2, -12, 14);
    cyl(g, 0.15, 0.5, 1.4, std("#bfe6ff", 0.1, 0, 0.45), 0, 4.1, -12, 10, false);
    [[-27, -10], [27, -10], [-27, 20], [27, 22], [-12, 26], [12, 27]].forEach(([x, z], i) => tree(g, x, z, 1 + (i % 2) * 0.2, i));
    [[-40, 28], [40, 30], [-42, -32], [42, -34], [-20, 31], [24, 31]].forEach(([x, z], i) => tree(g, x, z, 1.1, i + 2));
    [[-9, -14], [9, -14], [-14, 10], [14, 10], [-30, -24], [30, -24], [-30, 30], [30, 30]].forEach(([x, z]) => lamp(g, x, z));
    bench(g, -20, 6, Math.PI / 2); bench(g, 21, 4, -Math.PI / 2);
    [[-5.5, -9], [5.5, -9], [-5.5, -15.5], [5.5, -15.5]].forEach(([x, z], i) => flowers(g, x, z, 1.6, 1.6, i + 3));
    [[-24, -17], [24, -17], [-10, -18], [10, -18]].forEach(([x, z]) => bush(g, x, z, 1));
    bin(g, -17, 8); bin(g, 18, 6); hydrant(g, 31, -6);
    fundo(g, seed);
    info = { g, interior: false, luz: [0, 10, 3],
      marks: { A: M(0, 0), B: M(4, -0.5, -0.25), C: M(-4, -0.5, 0.25), D: M(2.5, -5, 0), E: M(-2.5, -5, 0), F: M(8, 2, -0.4), G: M(-8, 2, 0.4), H: M(0, 5, 0) },
      extras: [[-11, -6], [-14, -2], [12, -6], [15, -1], [-7, -16], [7, -16], [-25, -3], [19, 9], [-5, 12], [6, 13], [-22, -12], [22, -12]].map(([x, z]) => M(x, z, Math.atan2(-x, 4 - z))),
      multidao: [[-17, -15], [17, -16], [-24, 12], [25, 15], [-31, -2], [31, 3], [-4, -20], [5, -20]].map(([x, z]) => face0(x, z)) };
  } else if (type === "rua") {
    floor(g, 400, 400, "grass", 0, 0, 14, -0.03);
    floor(g, 220, 9, "asphalt", 0, -10, 10, 0.0);
    for (let i = -14; i <= 14; i++) box(g, 3, 0.05, 0.3, std("#f2f2f2", 0.6), i * 8, 0.03, -10, false);
    box(g, 220, 0.04, 0.22, std("#f2d04a", 0.6), 0, 0.03, -6.3, false); box(g, 220, 0.04, 0.22, std("#f2f2f2", 0.6), 0, 0.03, -13.7, false);
    floor(g, 220, 12, "sidewalk", 0, 0, 3, 0.01); floor(g, 220, 6, "sidewalk", 0, -17.5, 3, 0.01);
    box(g, 220, 0.35, 0.5, "#bdb6a8", 0, 0.17, -5.75, false); box(g, 220, 0.35, 0.5, "#bdb6a8", 0, 0.17, -14.25, false);
    // faixa de pedestre
    for (let i = 0; i < 6; i++) box(g, 0.9, 0.05, 7, std("#f2f2f2", 0.6), -30 + i * 1.6, 0.035, -10, false);
    for (let i = 0; i < 9; i++) building(g, { x: -48 + i * 12, z: -27, w: 11, h: 8 + (i % 3) * 2.5, d: 10, wall: walls[i % 8], roof: roofs[i % 4], face: 0 }, i === 4 ? [P(0, "FARMÁCIA"), "#ffffff", "#1f8a4c"] : i === 2 ? [P(1, "BAR DO ZÉ"), "#f6d94a", "#8a2b22"] : undefined, i % 2 ? "tijolo" : "reboco");
    for (let i = 0; i < 8; i++) house(g, -42 + i * 12, 14, Math.PI, 10, 9, 7 + (i % 2) * 2, walls[(i + 3) % 8], roofs[(i + 1) % 4], kinds[i % 3], i, false);
    // ponto de ônibus
    box(g, 6.4, 0.3, 2.6, std("#3d6fb0", 0.5, 0.2), 9, 4.6, -3.2, 0.03); cyl(g, 0.13, 0.13, 4.5, std("#2b2f36", 0.5, 0.4), 6.2, 2.25, -2.2, 8); cyl(g, 0.13, 0.13, 4.5, std("#2b2f36", 0.5, 0.4), 11.8, 2.25, -2.2, 8);
    { const gl = box(g, 6, 2.5, 0.15, new THREE.MeshStandardMaterial({ color: "#cfe9ff", transparent: true, opacity: 0.35, roughness: 0.1 }), 9, 2.4, -4.3, 0.03); gl.castShadow = false; }
    bench(g, 9, -3.4, 0);
    sign(g, "PONTO", "#3d6fb0", "#ffffff", 2.2, 0.8, 9, 5.3, -2.0, 0, 70);
    car(g, -14, -8.2, 0, "#d64545"); car(g, 24, -11.8, Math.PI, "#3f7fd6"); car(g, 40, -8.2, 0, "#f2c230"); car(g, -40, -11.8, Math.PI, "#e8e8ea");
    [-24, -4, 18, 34, -44, 50].forEach((x) => lamp(g, x, -4.8)); [-30, 28, -52, 52].forEach((x, i) => tree(g, x, 3.5, 1, i));
    [-36, 40].forEach((x) => tree(g, x, -18, 0.9, 2)); [-46, 44].forEach((x) => bin(g, x, -15.5)); hydrant(g, -10, -4.6);
    [-20, -8, 6, 32].forEach((x, i) => bush(g, x, -20.8, 0.9 + (i % 2) * 0.2));
    fundo(g, seed);
    info = { g, interior: false, luz: [0, 10, 2],
      marks: { A: M(0, 0), B: M(4, 0, -0.2), C: M(-4, 0, 0.2), D: M(9, -2.6, 0), E: M(-9, 1, 0.3), F: M(2, 3.5), G: M(-2, 3.5), H: M(13, 0, -0.4) },
      extras: [[-16, 1], [-20, -1], [18, 2], [22, -1], [-27, 2], [28, 0], [6.5, -3.0], [11.5, -2.8], [-12, -17], [14, -17]].map(([x, z]) => M(x, z, z < -10 ? Math.PI : (x < 0 ? 0.5 : -0.5))),
      multidao: [[-6, -18, -1.6], [5, -17.2, 1.5], [24, -18, -1.6], [-24, -17.5, 1.5], [-35, 1, 1.2], [36, -1, -1.2]].map(([x, z, rr]) => M(x, z, rr)) };
  } else if (type === "sala_aula") {
    floor(g, 400, 400, "grass", 0, 0, 14, -0.03);
    floor(g, 28, 24, "wood", 0, 1, 6, 0.01);
    room(g, 28, -11, 13, "#f1e3b5", "#9b7a50");
    box(g, 14.4, 5.4, 0.25, "#8a5a35", 0, 5, -10.65, 0.03); box(g, 14, 5, 0.3, std("#2f5a44", 0.95), 0, 5, -10.55, false); box(g, 14.6, 0.3, 0.7, "#a8743f", 0, 2.4, -10.4, 0.03);
    [[-3, "#ffffff"], [-2.4, "#f2d04a"], [4, "#ffffff"]].forEach(([x, c]) => box(g, 0.4, 0.12, 0.12, c as string, x as number, 2.6, -10.3, false));
    sign(g, P(0, "PROVA HOJE"), "#2f5a44", "#f4f4ea", 9, 2.2, 0, 5.6, -10.4, 0, 72);
    [-6, 0, 6].forEach((x) => windowOn(g, -13.7, 5.2, x, Math.PI / 2, 3.6, 3));
    box(g, 6, 0.3, 2.8, "#8a5a35", -6, 2.3, -6.5, 0.03); box(g, 5.6, 2.1, 0.2, "#7a4a2a", -6, 1.1, -5.3, false); box(g, 1.8, 2.1, 2.4, "#7a4a2a", -8, 1.1, -6.5, false); // mesa da professora
    sphere(g, "#d63a2e", -4.6, 2.75, -6.4, 0.32); box(g, 1.2, 0.3, 0.9, "#3d6fb0", -6.6, 2.6, -6.6, false);
    cyl(g, 1.1, 1.1, 0.1, std("#ffffff", 0.4), 10, 7.4, -10.6, 20, false).rotation.x = Math.PI / 2; // relógio
    box(g, 0.08, 0.7, 0.05, "#111111", 10, 7.6, -10.45, false); box(g, 0.5, 0.08, 0.05, "#111111", 10.2, 7.4, -10.45, false);
    frame(g, 10, 4.8, -10.6, "#e05a4a"); frame(g, 13.6, 5, 4, "#4aa0e0", -Math.PI / 2); frame(g, 13.6, 5, -3, "#f2c230", -Math.PI / 2);
    shelf(g, 12, 9.5, -Math.PI / 2, 4); plant(g, -12, -9.5, 1.1); plant(g, 12, -9.4, 0.9);
    cyl(g, 0.15, 0.4, 1.2, std("#2b2f36", 0.6), -10.5, 2.3, -9.3, 8); sphere(g, "#4f8fd0", -10.5, 3.6, -9.3, 0.9); // globo
    [-6, 6].forEach((x) => [-3, 5].forEach((z) => pendant(g, x, 9.3, z, "#f2f2f2", 0.9)));
    const desks: Mark[] = [];
    [-7, 0, 7].forEach((x) => [-1.5, 3.5, 8.5].forEach((z) => {
      box(g, 3.4, 0.3, 2.2, "#c79a5e", x, 2.7, z - 1.9, 0.03); box(g, 0.25, 2.6, 0.25, "#7b7f88", x - 1.4, 1.3, z - 1.9, false); box(g, 0.25, 2.6, 0.25, "#7b7f88", x + 1.4, 1.3, z - 1.9, false);
      box(g, 1.2, 0.12, 0.9, "#f4f1e6", x + 0.6, 2.9, z - 1.9, false);
      chair(g, x, z, Math.PI, "#3d6fb0");
      desks.push(M(x, z, Math.PI, true));
    }));
    info = { g, interior: true, minY: 3.6, bounds: { x0: -13, x1: 13, z0: -10.4, z1: 12.4 }, luz: [0, 8.6, 1],
      marks: { A: desks[4], B: desks[1], C: desks[7], D: desks[3], E: desks[5], P: M(0, -7, 0), Q: M(4, -7.5, -0.3), F: M(10, 0, -1.2), G: M(-10.5, 1, 1.2), H: M(0, 11, Math.PI) },
      extras: [desks[0], desks[2], desks[6], desks[8]] };
  } else if (type === "padaria") {
    floor(g, 400, 400, "cobble", 0, 0, 6, -0.03);
    floor(g, 26, 22, "check", 0, 0, 3, 0.01);
    room(g, 26, -11, 11, "#f7dfb8", "#a35a3a");
    tbox(g, 16, 2.6, 2.2, tmat("brick", "#b5523b"), -2, 1.3, -4, 2, 0.04); box(g, 16.4, 0.3, 2.6, std("#efe8da", 0.3), -2, 2.75, -4, 0.03);
    { const gl = box(g, 15.4, 1.4, 1.8, "#d9f1ff", -2, 3.6, -4, 0.03); gl.material = new THREE.MeshStandardMaterial({ color: "#d9f1ff", transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false }); gl.castShadow = false; }
    for (let i = 0; i < 7; i++) loaf(g, -8 + i * 2, 3.2, -4, 0.9);
    // bolo e cesta no balcão
    cyl(g, 0.9, 0.9, 0.8, std("#f4d6e0", 0.7), 4.6, 3.3, -4.2, 16); cyl(g, 0.92, 0.92, 0.15, std("#d6456a", 0.6), 4.6, 3.75, -4.2, 16, false); sphere(g, "#d63a2e", 4.6, 3.95, -4.2, 0.18);
    cyl(g, 0.6, 0.6, 0.1, std("#d8d8dc", 0.3, 0.6), 5.4, 2.95, -4.3, 12, false);
    for (let s = 0; s < 3; s++) { box(g, 18, 0.25, 1.6, "#8a5a35", -1, 2.6 + s * 1.8, -10.2, 0.03); for (let i = 0; i < 8; i++) loaf(g, -9 + i * 2.3, 2.95 + s * 1.8, -10.1, 1); }
    [-10, 8].forEach((x) => box(g, 0.25, 6, 1.6, "#7a4a2a", x, 3, -10.2, false));
    sign(g, P(0, "PADARIA"), "#f6ead0", "#8a3b22", 9, 1.8, -1, 8.2, -10.6, 0, 84);
    sign(g, P(1, "PÃO 0,50"), "#2e3b33", "#f5f1e6", 4.4, 1.6, 9, 5.4, -10.6, 0, 62);
    box(g, 2.6, 3.4, 2.2, std("#c0c4cc", 0.3, 0.6), 9.5, 1.7, -8.6, 0.04); box(g, 1.6, 0.8, 0.3, "#2b2f36", 9.5, 2.6, -7.45, false); cyl(g, 0.3, 0.25, 0.5, std("#ffffff", 0.4), 9.5, 0.9, -7.2, 10, false);
    [[7, 5], [-8, 6]].forEach(([x, z]) => {
      cyl(g, 1.8, 1.8, 0.2, std("#efe8da", 0.4), x, 2.6, z, 18); cyl(g, 0.18, 0.18, 2.5, std("#2b2f36", 0.5, 0.4), x, 1.25, z, 8, false); cyl(g, 0.8, 0.9, 0.12, std("#2b2f36", 0.5, 0.4), x, 0.06, z, 10, false);
      cyl(g, 0.4, 0.4, 0.35, std("#ffffff", 0.4), x + 0.5, 2.85, z, 10, false);
    });
    windowOn(g, -13, 5, 3, Math.PI / 2, 4, 3); windowOn(g, 13, 5, 3, -Math.PI / 2, 4, 3);
    plant(g, -11.2, 9.2, 1.1); plant(g, 11.2, -0.5, 0.9);
    [-7, -2, 3].forEach((x) => pendant(g, x, 9.4, -4, "#2f4a3a", 0.75));
    info = { g, interior: true, minY: 3.4, bounds: { x0: -12.4, x1: 12.4, z0: -10.4, z1: 10.4 }, luz: [-2, 7.2, -1],
      marks: { A: M(-2, 0.5), B: M(2, 0.6, -0.2), C: M(-5.5, 0.8, 0.3), D: M(-2, -7, 0), E: M(3, -7, 0), F: M(5.5, 3.5, -0.5), G: M(-8, 3, 0.5), H: M(1, 7, Math.PI) },
      extras: [M(7, 3.2, Math.PI), M(-8, 4.2, Math.PI), M(9, 1, -0.8), M(-10, -1, 0.9), M(6, -1, -0.4)] };
  } else if (type === "onibus") {
    floor(g, 600, 600, "asphalt", 0, 0, 10, -0.6);
    floor(g, 8, 34, "tiles", 0, 0, 2, 0.01);
    const side = (x: number) => {
      box(g, 0.4, 2.2, 34, std("#e2e4e8", 0.5, 0.2), x, 1.1, 0, 0.04);
      box(g, 0.4, 1.2, 34, std("#e2e4e8", 0.5, 0.2), x, 7.6, 0, 0.04);
      box(g, 0.45, 0.4, 34, "#3d6fb0", x, 2.3, 0, false);
      for (let i = 0; i < 6; i++) box(g, 0.45, 4.2, 0.5, std("#e2e4e8", 0.5, 0.2), x, 4.4, -15 + i * 6, 0.03);
      const gl = box(g, 0.2, 4.2, 34, "#cfe9ff", x, 4.4, 0, false); gl.material = new THREE.MeshStandardMaterial({ color: "#cfe9ff", transparent: true, opacity: 0.18, roughness: 0.05 }); gl.castShadow = false;
    };
    side(-4); side(4);
    box(g, 8.4, 8.2, 0.4, std("#e2e4e8", 0.5, 0.2), 0, 4.1, -17, 0.04); box(g, 8.4, 2.4, 0.4, std("#e2e4e8", 0.5, 0.2), 0, 1.2, 17, 0.04);
    box(g, 8.4, 0.6, 0.4, "#f2c230", 0, 8.0, 17, 0.03);
    [[-1.2, -6], [1.2, 6], [-1.2, 8], [1.2, -10]].forEach(([x, z]) => cyl(g, 0.09, 0.09, 7.6, std("#f2c230", 0.4, 0.3), x, 3.8, z, 8, false));
    [-1.5, 1.5].forEach((x) => { const b = cyl(g, 0.07, 0.07, 34, std("#c9ccd2", 0.3, 0.7), x, 7.2, 0, 6, false); b.rotation.x = Math.PI / 2; });
    for (let i = 0; i < 4; i++) box(g, 0.5, 0.1, 5, glow("#f4fbff"), 0, 8.15, -13 + i * 8, false);
    const seats: Mark[] = [];
    [-2.4, 2.4].forEach((x) => [-12, -7.5, -3, 1.5, 6].forEach((z) => {
      box(g, 2.0, 0.5, 2.0, "#3d6fb0", x, 1.1, z, 0.03); box(g, 2.0, 1.8, 0.35, "#3d6fb0", x, 2.1, z - 1.0, 0.03);
      box(g, 2.1, 0.2, 0.45, std("#c9ccd2", 0.3, 0.6), x, 3.05, z - 1.0, false); box(g, 0.25, 0.9, 1.6, std("#2b2f36", 0.5, 0.4), x, 0.45, z, false);
      seats.push(M(x, z + 0.1, 0, true));
    }));
    box(g, 3, 2.2, 2.2, "#3a3f4a", -2, 1.1, 12, 0.04); cyl(g, 0.7, 0.7, 0.12, std("#1c1c20", 0.6), -2, 2.6, 12.6, 16, false).rotation.x = 1.1;
    sign(g, P(0, "LINHA 042"), "#1e1e22", "#ffb020", 5.5, 0.9, 0, 6.4, 16.6, Math.PI, 70);
    // paisagem que passa pela janela
    const out = new THREE.Group(); g.add(out);
    const R2 = rng(5);
    for (let i = 0; i < 18; i++) {
      const sd = i % 2 ? 1 : -1, z = -60 + i * 7;
      if (i % 3 === 2) { const h = 10 + R2() * 12; tbox(out, 6, h, 6, tmat("plaster", walls[i % 8]), sd * (15 + R2() * 6), h / 2 - 0.6, z, 4, 0.04); }
      else house(out, sd * (17 + R2() * 4), z, -sd * Math.PI / 2, 7, 6, 5 + R2() * 2, walls[i % 8], roofs[i % 4], kinds[i % 3], i, false);
      tree(out, sd * 10, z + 3, 0.9, i);
    }
    bake(out); out.userData.noBake = true;
    info = { g, interior: true, minY: 4.4, bounds: { x0: -3.4, x1: 3.4, z0: -16.2, z1: 16.2 }, luz: [0, 7.6, 0],
      anim: (f: number) => { out.position.z = ((f * 0.9) % 63); },
      marks: { A: seats[3], B: seats[8], C: seats[2], D: seats[7], E: seats[4], F: M(0, 3.5, 0), G: M(0, -1, 0), H: M(-2, 12, Math.PI), P: M(-2.0, 13.5, Math.PI) },
      extras: [seats[0], seats[1], seats[5], seats[6], seats[9]] };
  } else if (type === "casa") {
    floor(g, 400, 400, "grass", 0, 0, 14, -0.03);
    floor(g, 28, 24, "wood", 0, 1, 6, 0.01);
    room(g, 28, -11, 13, "#e8d4c0", "#8a5a35");
    rug(g, 0, -1.5, 13, 9, "#b0473c", "#f0d9a8"); rug(g, -7, 7.6, 8, 5, "#3e5f7d", "#d9e3ea");
    windowOn(g, -5, 5.4, -10.6, 0, 4, 3.2); frame(g, 5, 5.6, -10.6, "#7fb2d6"); frame(g, 9, 5, -10.6, "#e0a050"); frame(g, -13.6, 5.4, 4, "#9a7fd6", Math.PI / 2);
    box(g, 9, 0.4, 4.6, "#9a6234", 0, 2.6, -1.5, 0.04); [[-4, -3.4], [4, -3.4], [-4, 0.4], [4, 0.4]].forEach(([x, z]) => box(g, 0.4, 2.4, 0.4, "#7a4a2a", x, 1.2, z, false));
    box(g, 8.6, 0.06, 4.2, "#f7f3ea", 0, 2.83, -1.5, false);
    [[-2.5, -2.7], [2.5, -2.7], [-2.5, -0.3], [2.5, -0.3]].forEach(([x, z]) => { cyl(g, 0.6, 0.5, 0.1, std("#ffffff", 0.3), x, 2.92, z, 14, false); });
    cyl(g, 1.0, 0.8, 0.5, std("#c46b4b", 0.5), 0, 3.15, -1.5, 16); sphere(g, "#e8a64a", 0, 3.5, -1.5, 0.7, 0.35, 0.5, false); // travessa
    cyl(g, 0.25, 0.25, 0.8, std("#5aa0d0", 0.2, 0, 0.1), 1.2, 3.3, -1.5, 10, false);
    chair(g, -2.5, -5.2, 0); chair(g, 2.5, -5.2, 0); chair(g, -6.4, -1.5, Math.PI / 2); chair(g, 6.4, -1.5, -Math.PI / 2);
    // sofá com braços e almofadas + tv na estante
    box(g, 7, 1.4, 2.6, "#5d7fa8", -7, 0.7, 8, 0.04); box(g, 7, 2.2, 0.7, "#5d7fa8", -7, 1.9, 9.4, 0.04);
    [-10.7, -3.3].forEach((x) => box(g, 0.6, 2.0, 2.9, "#4f6f95", x, 1.0, 8.2, 0.03));
    [-8.6, -5.4].forEach((x) => box(g, 2.6, 0.6, 1.9, "#6e92bb", x, 1.65, 7.9, 0.02));
    box(g, 1.2, 1.2, 0.4, "#e0a050", -9.6, 2.3, 8.9, false);
    box(g, 6, 1.6, 1.6, "#7a4a2a", 9, 0.8, 12, 0.03);
    box(g, 4.4, 2.6, 0.3, std("#16161a", 0.3, 0.3), 9, 3.2, 12.3, 0.03); box(g, 4.0, 2.2, 0.32, glow("#6cc3ff"), 9, 3.2, 12.2, false);
    shelf(g, 12.4, 5, -Math.PI / 2, 9); plant(g, -12, -9.4, 1.2); plant(g, 12, -9.4, 0.9); plant(g, -12, 11.6, 0.8);
    // abajur de pé
    cyl(g, 0.5, 0.6, 0.15, std("#2b2f36", 0.5), -12, 0.08, 6, 10); cyl(g, 0.07, 0.07, 5, std("#2b2f36", 0.5), -12, 2.5, 6, 6, false); cyl(g, 0.5, 0.9, 1.0, std("#f2e6c8", 0.8, 0, 0.6), -12, 5.2, 6, 12, false);
    pendant(g, 0, 6.6, -1.5, "#2f3a3a", 1.1);
    info = { g, interior: true, bounds: { x0: -13, x1: 13, z0: -10.4, z1: 12.4 }, luz: [0, 6.0, -1.0],
      marks: { A: M(-2.5, -5.2, 0, true), B: M(2.5, -5.2, 0, true), C: M(-6.4, -1.5, Math.PI / 2, true), D: M(6.4, -1.5, -Math.PI / 2, true), E: M(-3, 4, 0.1), F: M(3, 4, -0.1), G: M(-7, 8.4, Math.PI, true), H: M(0, 8, Math.PI) },
      extras: [] };
  } else if (type === "quintal") {
    floor(g, 400, 400, "grass", 0, 0, 14, 0.0);
    tbox(g, 60, 5, 0.8, tmat("brick", "#c9a27c"), 0, 2.5, -14, 4, 0.04); tbox(g, 0.8, 5, 40, tmat("brick", "#c9a27c"), 22, 2.5, 4, 4, 0.04);
    box(g, 60.4, 0.3, 1.1, "#e9e0cc", 0, 5.1, -14, false); box(g, 1.1, 0.3, 40.4, "#e9e0cc", 22, 5.1, 4, false);
    house(g, -24, -2, Math.PI / 2, 14, 18, 9, "#e7c9a0", "#9c4a3a", "tijolo", 3, false);
    // calçadinha de pedra
    floor(g, 10, 6, "cobble", -11, -9, 3, 0.015);
    tbox(g, 4.4, 3.4, 2.6, tmat("brick", "#b5523b"), -8, 1.7, -11, 2, 0.04); box(g, 4.6, 0.3, 2.8, std("#2f3540", 0.5, 0.4), -8, 3.5, -11, 0.02);
    tbox(g, 1.6, 5, 1.6, tmat("brick", "#b5523b"), -8, 6.2, -11.8, 2, 0.04);
    for (let i = 0; i < 4; i++) box(g, 0.9, 0.35, 0.35, "#8a3b22", -9.5 + i * 1, 3.8, -11, 0.02);
    const smoke: THREE.Mesh[] = [];
    for (let i = 0; i < 5; i++) { const s = sphere(g, std("#e6e6e6", 1, 0, 0.2), -8, 9, -11.8, 0.6, 0.6, 0.6, false); s.userData.dyn = true; smoke.push(s); }
    box(g, 8, 0.3, 4, "#f2f2f2", 5, 2.4, -3, 0.03); [[2, -4.6], [8, -4.6], [2, -1.4], [8, -1.4]].forEach(([x, z]) => box(g, 0.3, 2.3, 0.3, "#f2f2f2", x, 1.15, z, false));
    cyl(g, 0.08, 0.08, 6, std("#dddddd", 0.4, 0.4), 5, 3, -3, 6, false); cyl(g, 0.1, 4.2, 1.4, std("#e05a4a", 0.8), 5, 6.4, -3, 16); // guarda-sol
    chair(g, 2.5, -6.2, 0, "#f2f2f2"); chair(g, 7.5, -6.2, 0, "#f2f2f2");
    box(g, 2.4, 1.8, 1.6, "#3f7fd6", 12, 0.9, -6, 0.03); box(g, 2.5, 0.3, 1.7, "#ffffff", 12, 1.95, -6, 0.02);
    for (let i = 0; i < 14; i++) {
      const y = 6.4 - Math.sin((i / 13) * Math.PI) * 1.2, x = -14 + i * 2.4, c = ["#ffd24a", "#ff6b6b", "#6be0ff"][i % 3];
      sphere(g, NIGHT ? glow(c) : std(c, 0.4, 0, 0.5), x, y, -8, 0.2, 0.26, 0.2, false);
      if (NIGHT && i % 2 === 0) halo(g, c, x, y, -8, 1.6, 0.6);
    }
    box(g, 33.6, 0.04, 0.04, "#222222", -14 + 15.6, 6.4, -8, false);
    tree(g, 16, -10, 1.3, 1); tree(g, -16, 12, 1.1, 2); tree(g, 18, 16, 1.0, 3);
    [[-2, -12.6], [8, -12.6], [14, -12.4], [20.6, -4], [20.6, 6]].forEach(([x, z], i) => bush(g, x, z, 0.9 + (i % 2) * 0.3));
    flowers(g, 1, -12.8, 4, 1.2, 9); plant(g, -14, -6, 1); plant(g, 19, 10, 1.1);
    // vizinhança atrás do muro
    [[-18, -26], [0, -28], [18, -25], [36, -2], [36, 16]].forEach(([x, z], i) => house(g, x, z, x > 30 ? -Math.PI / 2 : 0, 11, 9, 7 + (i % 2) * 2, walls[(i + 2) % 8], roofs[i % 4], kinds[i % 3], i + 20, false));
    fundo(g, seed, false);
    info = { g, interior: false, luz: [0, 9, -2],
      anim: (f: number) => smoke.forEach((s, i) => { const t = ((f + i * 14) % 70) / 70; s.position.set(-8 + Math.sin(t * 6 + i) * 0.6, 9 + t * 6, -11.8); const k = 0.6 + t * 1.4; s.scale.set(k, k, k); }),
      marks: { A: M(0, 0), B: M(4, 0, -0.2), C: M(-4, -1, 0.3), D: M(-8, -8, 0), E: M(2.5, -6.2, 0, true), F: M(7.5, -6.2, 0, true), G: M(10, 2, -0.4), H: M(0, 5, 0) },
      extras: [M(-12, -4, 0.6), M(13, -2, -0.6), M(-4, -9, 0.3), M(15, 3, -0.8)],
      multidao: [face0(-14, 2), face0(17, -9), face0(9, -11)] };
  } else {
    // vazio: palco escuro com estrelas, para terror cósmico e revelações
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), std("#1a1830", 0.6, 0.2));
    fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; fl.userData.dyn = true; g.add(fl);
    for (let i = -10; i <= 10; i++) { box(g, 200, 0.03, 0.08, glow("#6a5ff0"), 0, 0.02, i * 8, false); box(g, 0.08, 0.03, 200, glow("#6a5ff0"), i * 8, 0.02, 0, false); }
    const starGeo = new THREE.BufferGeometry(); const pts: number[] = [];
    for (let i = 0; i < 800; i++) { const a = r() * Math.PI * 2, b = r() * 0.9 + 0.05, R = 300; pts.push(Math.cos(a) * Math.cos(b) * R, Math.sin(b) * R, Math.sin(a) * Math.cos(b) * R); }
    starGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    g.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: "#ffffff", size: 1.6, fog: false, toneMapped: false })));
    const moon = new THREE.Mesh(new THREE.SphereGeometry(28, 32, 16), new THREE.MeshBasicMaterial({ color: "#f3e7c4", fog: false, toneMapped: false }));
    moon.position.set(40, 70, -200); moon.userData.dyn = true; g.add(moon);
    halo(g, "#9a8cff", 40, 70, -200, 150, 0.4);
    info = { g, interior: false,
      marks: { A: M(0, 0), B: M(4, 0, -0.2), C: M(-4, 0, 0.2), D: M(0, -8), E: M(6, -5), F: M(-6, -5), G: M(10, 2, -0.4), H: M(0, 6) },
      extras: [] };
  }
  bake(g);
  info.occ = OCC;
  return info;
};
