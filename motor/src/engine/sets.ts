// Cenários reutilizáveis ("um lugar, revisitado"). Cada cenário é montado em volta da origem local e devolve
// marcas nomeadas (onde os personagens ficam), lugares de figurantes e, para interiores, os limites da câmera.
// Visual da skill roblox-reels: toon de 3 tons, contorno preto, cores saturadas.
import * as THREE from "three";
import { box, toon, sign, canvasTex, geo, ink, rng, INK } from "./kit";

export type Mark = { x: number; z: number; r: number; sentado?: boolean; y?: number };
export type SetInfo = {
  g: THREE.Group;
  marks: Record<string, Mark>;
  extras: Mark[];
  bounds?: { x0: number; x1: number; z0: number; z1: number }; // interiores: a câmera fica dentro
  anim?: (f: number) => void;
  interior: boolean;
  minY?: number;
};
export const SET_TYPES = ["praca", "rua", "sala_aula", "padaria", "onibus", "casa", "quintal", "vazio"] as const;
export type SetType = (typeof SET_TYPES)[number];

const gm = () => (toon("#ffffff") as THREE.MeshToonMaterial).gradientMap;
const texMat = (t: THREE.Texture) => new THREE.MeshToonMaterial({ map: t, gradientMap: gm() });

const floorTex = (kind: "cobble" | "tiles" | "wood" | "check" | "asphalt" | "grass", rep = 20) => {
  const t = canvasTex(512, 512, (g) => {
    const r = rng(11);
    if (kind === "cobble") {
      g.fillStyle = "#b9ab93"; g.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 9; x++) {
        const l = 200 + r() * 22; g.fillStyle = `rgb(${l},${l - 12},${l - 34})`;
        g.beginPath(); g.roundRect(x * 64 + (y % 2) * 32 - 32 + 4, y * 64 + 4, 56, 56, 12); g.fill();
      }
    } else if (kind === "tiles" || kind === "check") {
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        g.fillStyle = kind === "check" ? ((x + y) % 2 ? "#f3efe6" : "#3a3f4a") : ((x + y) % 2 ? "#dfe6ea" : "#cfd8de");
        g.fillRect(x * 64, y * 64, 64, 64);
      }
      g.strokeStyle = "rgba(0,0,0,0.25)"; g.lineWidth = 3;
      for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 512); g.stroke(); g.beginPath(); g.moveTo(0, i * 64); g.lineTo(512, i * 64); g.stroke(); }
    } else if (kind === "wood") {
      for (let y = 0; y < 8; y++) { const l = 150 + r() * 30; g.fillStyle = `rgb(${l + 30},${l - 10},${l - 60})`; g.fillRect(0, y * 64, 512, 64); }
      g.strokeStyle = "rgba(60,30,10,0.6)"; g.lineWidth = 4;
      for (let y = 0; y < 8; y++) { g.beginPath(); g.moveTo(0, y * 64); g.lineTo(512, y * 64); g.stroke(); const o = r() * 512; g.beginPath(); g.moveTo(o, y * 64); g.lineTo(o, y * 64 + 64); g.stroke(); }
    } else if (kind === "asphalt") {
      g.fillStyle = "#4a4d55"; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 900; i++) { const l = 60 + r() * 40; g.fillStyle = `rgb(${l},${l},${l + 6})`; g.fillRect(r() * 512, r() * 512, 3, 3); }
    } else {
      g.fillStyle = "#79ad52"; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 700; i++) { g.fillStyle = r() > 0.5 ? "#6c9c47" : "#8cc061"; g.fillRect(r() * 512, r() * 512, 6, 10); }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep);
  return t;
};
const floor = (g: THREE.Group, w: number, d: number, kind: Parameters<typeof floorTex>[0], cx = 0, cz = 0, rep = 8, y = 0) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), texMat(floorTex(kind, rep)));
  m.rotation.x = -Math.PI / 2; m.position.set(cx, y, cz); m.receiveShadow = true; g.add(m);
  return m;
};

type B = { x: number; z: number; w: number; h: number; d: number; wall: string; roof: string; face: number };
export const building = (root: THREE.Object3D, b: B, signText?: [string, string, string]) => {
  const g = new THREE.Group();
  g.position.set(b.x, 0, b.z); g.rotation.y = b.face; root.add(g);
  box(g, b.w, b.h, b.d, b.wall, 0, b.h / 2, 0, 0.06);
  box(g, b.w + 0.3, 0.5, b.d + 0.3, "#e9e0cc", 0, b.h + 0.25, 0, 0.05);
  box(g, b.w + 0.2, 0.7, b.d + 0.2, "#8d8273", 0, 0.35, 0, 0.05);
  const rd = b.d + 0.6, rise = b.d * 0.32, rw = b.w + 0.6;
  const sh = new THREE.Shape(); sh.moveTo(-rd / 2, 0); sh.lineTo(rd / 2, 0); sh.lineTo(0, rise); sh.closePath();
  const rg = new THREE.ExtrudeGeometry(sh, { depth: rw, bevelEnabled: false }); rg.center();
  const roof = new THREE.Mesh(rg, toon(b.roof));
  roof.rotation.y = Math.PI / 2; roof.position.set(0, b.h + 0.5 + rise / 2, 0); roof.castShadow = true;
  ink(roof, rd, rise, rw, 0.06); g.add(roof);
  const zf = b.d / 2 + 0.05;
  for (let row = 0; row < 2; row++) for (let i = 0; i < 3; i++) {
    const x = (i - 1) * (b.w / 3.2), y = b.h * (0.55 + row * 0.25);
    box(g, 1.6, 2.0, 0.2, "#efe6d2", x, y, zf, 0.04);
    box(g, 1.2, 1.6, 0.12, toon("#ffcf7a", 0.35), x, y, zf + 0.08, false);
  }
  box(g, 2.2, 3.4, 0.3, "#6b3f2a", 0, 2.4, zf, 0.05);
  if (signText) sign(g, signText[0], signText[1], signText[2], Math.min(b.w - 1.5, 8), 1.8, 0, b.h * 0.36 + 1.6, zf + 0.15, 0, signText[0].length > 9 ? 64 : 84);
  return g;
};
const tree = (root: THREE.Object3D, x: number, z: number, s = 1) => {
  box(root, 0.8 * s, 3 * s, 0.8 * s, "#7a5233", x, 1.5 * s, z, 0.05);
  box(root, 3.4 * s, 2.4 * s, 3.4 * s, "#5f9e3d", x, 3.8 * s, z, 0.06);
  box(root, 2.2 * s, 1.6 * s, 2.2 * s, "#6fb048", x, 5.6 * s, z, 0.06);
};
const lamp = (root: THREE.Object3D, x: number, z: number) => {
  box(root, 0.3, 6, 0.3, "#2f3540", x, 3, z, 0.04);
  box(root, 0.9, 1, 0.9, toon("#ffd98a", 0.6), x, 6.4, z, 0.05);
  box(root, 1.1, 0.25, 1.1, "#2f3540", x, 7.0, z, 0.04);
};
const bench = (root: THREE.Object3D, x: number, z: number, ry: number) => {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; root.add(g);
  box(g, 3.2, 0.25, 1, "#a8743f", 0, 1, 0, 0.04); box(g, 3.2, 0.8, 0.2, "#a8743f", 0, 1.6, -0.45, 0.04);
  box(g, 0.25, 1, 0.9, "#2f3540", -1.3, 0.5, 0, 0.03); box(g, 0.25, 1, 0.9, "#2f3540", 1.3, 0.5, 0, 0.03);
};
const car = (root: THREE.Object3D, x: number, z: number, ry: number, c: string) => {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; root.add(g);
  box(g, 7, 1.6, 3.2, c, 0, 1.3, 0, 0.05); box(g, 4, 1.3, 3.0, c, -0.3, 2.7, 0, 0.05);
  box(g, 3.6, 1.0, 3.06, toon("#bfe3ff", 0.15), -0.3, 2.75, 0, false);
  [[-2.3, 1.5], [2.3, 1.5], [-2.3, -1.5], [2.3, -1.5]].forEach(([a, b]) => box(g, 1.3, 1.3, 0.5, "#1e1e22", a, 0.65, b, 0.03));
};
// quarto fechado de 4 paredes, sem teto (diorama). Parede de trás em z0, frente em z1.
const room = (g: THREE.Group, w: number, z0: number, z1: number, wall: string, trim: string, h = 9) => {
  const d = z1 - z0, cz = (z0 + z1) / 2;
  box(g, w, h, 0.5, wall, 0, h / 2, z0, 0.05);
  box(g, w, h, 0.5, wall, 0, h / 2, z1, 0.05);
  box(g, 0.5, h, d, wall, -w / 2, h / 2, cz, 0.05);
  box(g, 0.5, h, d, wall, w / 2, h / 2, cz, 0.05);
  box(g, w, 0.6, 0.6, trim, 0, 0.3, z0 + 0.3, 0.04);
  box(g, 0.6, 0.6, d, trim, -w / 2 + 0.3, 0.3, cz, 0.04);
  box(g, 0.6, 0.6, d, trim, w / 2 - 0.3, 0.3, cz, 0.04);
};
const windowOn = (g: THREE.Group, x: number, y: number, z: number, ry = 0, w = 3, h = 2.6, glow = "#bfe3ff") => {
  const p = new THREE.Group(); p.position.set(x, y, z); p.rotation.y = ry; g.add(p);
  box(p, w + 0.4, h + 0.4, 0.3, "#f3ead8", 0, 0, 0, 0.04);
  box(p, w, h, 0.34, toon(glow, 0.45), 0, 0, 0, false);
  box(p, 0.14, h, 0.38, "#f3ead8", 0, 0, 0, false); box(p, w, 0.14, 0.38, "#f3ead8", 0, 0, 0, false);
};
const frame = (g: THREE.Group, x: number, y: number, z: number, c: string) => {
  box(g, 2.2, 1.6, 0.15, "#6b4a2b", x, y, z, 0.03); box(g, 1.8, 1.2, 0.18, c, x, y, z, false);
};
const chair = (g: THREE.Group, x: number, z: number, ry: number, c = "#8a5a35") => {
  const p = new THREE.Group(); p.position.set(x, 0, z); p.rotation.y = ry; g.add(p);
  box(p, 2.0, 0.3, 2.0, c, 0, 1.0, 0, 0.04); box(p, 2.0, 2.4, 0.3, c, 0, 2.2, -0.95, 0.04);
  [[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85]].forEach(([a, b]) => box(p, 0.25, 1.0, 0.25, c, a, 0.5, b, false));
};
const loaf = (g: THREE.Object3D, x: number, y: number, z: number, s = 1) => {
  box(g, 1.1 * s, 0.5 * s, 0.6 * s, "#c98a3e", x, y, z, 0.03); box(g, 0.8 * s, 0.15 * s, 0.45 * s, "#e0a85a", x, y + 0.3 * s, z, 0.02);
};

export const buildSet = (type: SetType, placas: string[] = [], seed = 1, opts: { semCarteiras?: boolean } = {}): SetInfo => {
  const g = new THREE.Group();
  const r = rng(seed * 31 + 7);
  const P = (i: number, d: string) => (placas[i] ?? d).toUpperCase();
  const walls = ["#e7c9a0", "#d9a98a", "#efe0bd", "#c7b48f", "#e6d2b5", "#b9c7a7", "#f0c9c0", "#bcd3e0"], roofs = ["#9c4a3a", "#566a8c", "#7a5a3c", "#a2573f"];
  const M = (x: number, z: number, r = 0, sentado = false): Mark => ({ x, z, r, sentado });
  let info: SetInfo;

  if (type === "praca") {
    floor(g, 300, 300, "grass", 0, 0, 30, -0.03); floor(g, 90, 80, "cobble", 0, -5, 14);
    building(g, { x: -17, z: -23, w: 12, h: 11, d: 12, wall: "#e3d2a8", roof: "#b5523b", face: 0 }, [P(0, "PADARIA"), "#f6ead0", "#8a3b22"]);
    building(g, { x: 0, z: -26, w: 14, h: 15, d: 14, wall: "#c98f6b", roof: "#4f5a7a", face: 0 }, [P(1, "PREFEITURA"), "#2f3b5c", "#f6e7b8"]);
    building(g, { x: 17, z: -23, w: 12, h: 10, d: 12, wall: "#9fb8c9", roof: "#4b6b8a", face: 0 }, [P(2, "MERCADO"), "#f2f2f2", "#c0392b"]);
    for (let i = 0; i < 4; i++) {
      building(g, { x: -36, z: -12 + i * 13, w: 12, h: 9 + (i % 2) * 2.5, d: 10, wall: walls[i], roof: roofs[i % 4], face: Math.PI / 2 });
      building(g, { x: 36, z: -12 + i * 13, w: 12, h: 10 - (i % 2) * 2, d: 10, wall: walls[(i + 2) % 8], roof: roofs[(i + 1) % 4], face: -Math.PI / 2 });
    }
    for (let i = 0; i < 5; i++) building(g, { x: -28 + i * 14, z: 36, w: 13, h: 9 + (i % 3) * 1.8, d: 10, wall: walls[(i + 3) % 8], roof: roofs[(i + 2) % 4], face: Math.PI });
    for (let i = 0; i < 6; i++) building(g, { x: -40 + i * 16, z: -48, w: 14, h: 13 + (i % 3) * 3, d: 12, wall: walls[i % 8], roof: roofs[i % 4], face: 0 });
    // chafariz
    box(g, 7, 0.8, 7, "#cfc5b4", 0, 0.4, -12, 0.05); box(g, 6, 0.3, 6, toon("#6ec3ef", 0.2), 0, 0.85, -12, false);
    box(g, 1.2, 3, 1.2, "#cfc5b4", 0, 1.5, -12, 0.04); box(g, 2.6, 0.5, 2.6, "#cfc5b4", 0, 3.1, -12, 0.04);
    [[-27, -10], [27, -10], [-27, 20], [27, 22], [-12, 26], [12, 27]].forEach(([x, z], i) => tree(g, x, z, 1 + (i % 2) * 0.2));
    [[-9, -14], [9, -14], [-14, 10], [14, 10]].forEach(([x, z]) => lamp(g, x, z));
    bench(g, -20, 6, Math.PI / 2); bench(g, 21, 4, -Math.PI / 2);
    info = { g, interior: false,
      marks: { A: M(0, 0), B: M(4, -0.5, -0.25), C: M(-4, -0.5, 0.25), D: M(2.5, -5, 0), E: M(-2.5, -5, 0), F: M(8, 2, -0.4), G: M(-8, 2, 0.4), H: M(0, 5, 0) },
      extras: [[-11, -6], [-14, -2], [12, -6], [15, -1], [-7, -16], [7, -16], [-25, -3], [19, 9], [-5, 12], [6, 13], [-22, -12], [22, -12]].map(([x, z]) => M(x, z, Math.atan2(-x, 4 - z))) };
  } else if (type === "rua") {
    floor(g, 300, 300, "grass", 0, 0, 30, -0.03);
    floor(g, 220, 9, "asphalt", 0, -10, 20, 0.0);
    for (let i = -10; i <= 10; i++) box(g, 3, 0.05, 0.4, "#f2f2f2", i * 8, 0.03, -10, false);
    floor(g, 220, 12, "tiles", 0, 0, 30, 0.01); box(g, 220, 0.35, 0.5, "#bdb6a8", 0, 0.17, -5.6, false);
    floor(g, 220, 6, "tiles", 0, -17.5, 30, 0.01);
    for (let i = 0; i < 9; i++) building(g, { x: -48 + i * 12, z: -27, w: 11, h: 8 + (i % 3) * 2.5, d: 10, wall: walls[i % 8], roof: roofs[i % 4], face: 0 }, i === 4 ? [P(0, "FARMÁCIA"), "#ffffff", "#1f8a4c"] : i === 2 ? [P(1, "BAR DO ZÉ"), "#f6d94a", "#8a2b22"] : undefined);
    for (let i = 0; i < 8; i++) building(g, { x: -42 + i * 12, z: 14, w: 11, h: 8 + (i % 2) * 2, d: 10, wall: walls[(i + 3) % 8], roof: roofs[(i + 1) % 4], face: Math.PI });
    // ponto de ônibus
    box(g, 6, 0.3, 2.4, "#3d6fb0", 9, 4.6, -3.2, 0.04); box(g, 0.25, 4.5, 0.25, "#2f3540", 6.2, 2.25, -2.2, 0.03); box(g, 0.25, 4.5, 0.25, "#2f3540", 11.8, 2.25, -2.2, 0.03);
    box(g, 6, 2.5, 0.15, toon("#cfe9ff", 0.1), 9, 2.4, -4.3, 0.03); bench(g, 9, -3.4, 0);
    sign(g, "PONTO", "#3d6fb0", "#ffffff", 2.2, 0.8, 9, 5.3, -2.0, 0, 70);
    car(g, -14, -8.2, 0, "#d64545"); car(g, 24, -11.8, Math.PI, "#3f7fd6"); car(g, 40, -8.2, 0, "#f2c230");
    [-24, -4, 18, 34].forEach((x) => lamp(g, x, -4.8)); [-30, 28].forEach((x) => tree(g, x, 3.5));
    info = { g, interior: false,
      marks: { A: M(0, 0), B: M(4, 0, -0.2), C: M(-4, 0, 0.2), D: M(9, -2.6, 0), E: M(-9, 1, 0.3), F: M(2, 3.5), G: M(-2, 3.5), H: M(13, 0, -0.4) },
      extras: [[-16, 1], [-20, -1], [18, 2], [22, -1], [-27, 2], [28, 0], [6.5, -3.0], [11.5, -2.8], [-12, -17], [14, -17]].map(([x, z]) => M(x, z, z < -10 ? Math.PI : (x < 0 ? 0.5 : -0.5))) };
  } else if (type === "sala_aula") {
    floor(g, 300, 300, "grass", 0, 0, 30, -0.03);
    floor(g, 28, 24, "wood", 0, 1, 6, 0.01);
    room(g, 28, -11, 13, "#f1e3b5", "#9b7a50");
    box(g, 14, 5, 0.3, "#2f5a44", 0, 5, -10.6, 0.06); box(g, 14.6, 0.4, 0.6, "#a8743f", 0, 2.4, -10.4, 0.04);
    sign(g, P(0, "PROVA HOJE"), "#2f5a44", "#f4f4ea", 9, 2.2, 0, 5.6, -10.4, 0, 72);
    [-6, 0, 6].forEach((x) => windowOn(g, -13.7, 5.2, x, Math.PI / 2, 3.6, 3));
    box(g, 6, 2.2, 2.6, "#8a5a35", -6, 1.1, -6.5, 0.05); // mesa da professora
    box(g, 2.2, 1.2, 0.3, "#ffffff", 10, 7.2, -10.6, 0.03); // relógio
    frame(g, 10, 4.8, -10.6, "#e05a4a"); frame(g, 13.6, 5, 4, "#4aa0e0");
    const desks: Mark[] = [];
    [-7, 0, 7].forEach((x) => [-1.5, 3.5, 8.5].forEach((z) => {
      if (!opts.semCarteiras) {
        box(g, 3.4, 0.3, 2.2, "#c79a5e", x, 2.7, z - 1.9, 0.04); box(g, 0.3, 2.6, 1.8, "#7b7f88", x, 1.3, z - 1.9, false);
        chair(g, x, z, Math.PI, "#3d6fb0");
      }
      desks.push(M(x, z, Math.PI, true));
    }));
    info = { g, interior: true, minY: 3.6, bounds: { x0: -13, x1: 13, z0: -10.4, z1: 12.4 },
      marks: { A: desks[4], B: desks[1], C: desks[7], D: desks[3], E: desks[5], P: M(0, -7, 0), Q: M(4, -7.5, -0.3), F: M(10, 0, -1.2), G: M(-10.5, 1, 1.2), H: M(0, 11, Math.PI) },
      extras: [desks[0], desks[2], desks[6], desks[8]] };
  } else if (type === "padaria") {
    floor(g, 300, 300, "cobble", 0, 0, 40, -0.03);
    floor(g, 26, 22, "check", 0, 0, 5, 0.01);
    room(g, 26, -11, 11, "#f7dfb8", "#a35a3a");
    box(g, 16, 2.6, 2.2, "#b5523b", -2, 1.3, -4, 0.05); box(g, 16.2, 0.3, 2.4, "#f3ead8", -2, 2.7, -4, 0.04);
    { const gl = box(g, 15.4, 1.4, 1.8, "#d9f1ff", -2, 3.5, -4, 0.03); gl.material = new THREE.MeshBasicMaterial({ color: "#d9f1ff", transparent: true, opacity: 0.25, depthWrite: false }); gl.castShadow = false; }
    for (let i = 0; i < 7; i++) loaf(g, -8 + i * 2, 3.2, -4, 0.9);
    for (let s = 0; s < 3; s++) { box(g, 18, 0.25, 1.6, "#8a5a35", -1, 2.6 + s * 1.8, -10.2, 0.04); for (let i = 0; i < 8; i++) loaf(g, -9 + i * 2.3, 2.95 + s * 1.8, -10.1, 1); }
    sign(g, P(0, "PADARIA"), "#f6ead0", "#8a3b22", 9, 1.8, -1, 8.2, -10.6, 0, 84);
    sign(g, P(1, "PÃO 0,50"), "#2e3b33", "#f5f1e6", 4.4, 1.6, 9, 5.4, -10.6, 0, 62);
    box(g, 2.6, 3.4, 2.2, "#c0c4cc", 9.5, 1.7, -8.6, 0.05); // máquina de café
    [[7, 5], [-8, 6]].forEach(([x, z]) => { box(g, 3.4, 0.3, 3.4, "#f3ead8", x, 2.6, z, 0.04); box(g, 0.4, 2.5, 0.4, "#2f3540", x, 1.25, z, false); });
    windowOn(g, -13, 5, 3, Math.PI / 2, 4, 3); windowOn(g, 13, 5, 3, -Math.PI / 2, 4, 3);
    info = { g, interior: true, minY: 3.4, bounds: { x0: -12.4, x1: 12.4, z0: -10.4, z1: 10.4 },
      marks: { A: M(-2, 0.5), B: M(2, 0.6, -0.2), C: M(-5.5, 0.8, 0.3), D: M(-2, -7, 0), E: M(3, -7, 0), F: M(5.5, 3.5, -0.5), G: M(-8, 3, 0.5), H: M(1, 7, Math.PI) },
      extras: [M(7, 3.2, Math.PI), M(-8, 4.2, Math.PI), M(9, 1, -0.8), M(-10, -1, 0.9), M(6, -1, -0.4)] };
  } else if (type === "onibus") {
    floor(g, 400, 400, "asphalt", 0, 0, 60, -0.6);
    floor(g, 8, 34, "tiles", 0, 0, 4, 0.01);
    const side = (x: number) => {
      box(g, 0.4, 2.2, 34, "#e2e4e8", x, 1.1, 0, 0.05);
      box(g, 0.4, 1.2, 34, "#e2e4e8", x, 7.6, 0, 0.05);
      for (let i = 0; i < 6; i++) box(g, 0.45, 4.2, 0.5, "#e2e4e8", x, 4.4, -15 + i * 6, 0.03);
      box(g, 0.2, 4.2, 34, toon("#cfe9ff", 0.1), x, 4.4, 0, false).material = new THREE.MeshBasicMaterial({ color: "#cfe9ff", transparent: true, opacity: 0.25 });
    };
    side(-4); side(4);
    box(g, 8.4, 8.2, 0.4, "#e2e4e8", 0, 4.1, -17, 0.05); box(g, 8.4, 2.4, 0.4, "#e2e4e8", 0, 1.2, 17, 0.05);
    box(g, 8.4, 0.6, 0.4, "#f2c230", 0, 8.0, 17, 0.04);
    box(g, 0.15, 7.6, 0.15, "#c9ccd2", -1.2, 3.8, -6, false); box(g, 0.15, 7.6, 0.15, "#c9ccd2", 1.2, 3.8, 6, false);
    box(g, 0.12, 0.12, 34, "#c9ccd2", -1.5, 7.2, 0, false); box(g, 0.12, 0.12, 34, "#c9ccd2", 1.5, 7.2, 0, false);
    const seats: Mark[] = [];
    [-2.4, 2.4].forEach((x) => [-12, -7.5, -3, 1.5, 6].forEach((z) => {
      box(g, 2.0, 0.5, 2.0, "#3d6fb0", x, 1.1, z, 0.04); box(g, 2.0, 1.6, 0.35, "#3d6fb0", x, 2.0, z - 1.0, 0.04);
      seats.push(M(x, z + 0.1, 0, true));
    }));
    box(g, 3, 2.2, 2.2, "#3a3f4a", -2, 1.1, 12, 0.05); // painel do motorista
    sign(g, P(0, "LINHA 042"), "#1e1e22", "#ffb020", 5.5, 0.9, 0, 6.4, 16.6, Math.PI, 70);
    // paisagem que passa pela janela
    const out = new THREE.Group(); g.add(out);
    const R2 = rng(5);
    for (let i = 0; i < 18; i++) {
      const sd = i % 2 ? 1 : -1, z = -60 + i * 7;
      const h = 6 + R2() * 10;
      box(out, 6, h, 6, walls[i % 8], sd * (14 + R2() * 6), h / 2 - 0.6, z, 0.05);
      if (i % 3 === 0) tree(out, sd * 9, z + 3);
    }
    info = { g, interior: true, minY: 4.4, bounds: { x0: -3.4, x1: 3.4, z0: -16.2, z1: 16.2 },
      anim: (f: number) => { out.position.z = ((f * 0.9) % 63); },
      marks: { A: seats[3], B: seats[8], C: seats[2], D: seats[7], E: seats[4], F: M(0, 3.5, 0), G: M(0, -1, 0), H: M(-2, 12, Math.PI), P: M(-2.0, 13.5, Math.PI) },
      extras: [seats[0], seats[1], seats[5], seats[6], seats[9]] };
  } else if (type === "casa") {
    floor(g, 300, 300, "grass", 0, 0, 30, -0.03);
    floor(g, 28, 24, "wood", 0, 1, 6, 0.01);
    room(g, 28, -11, 13, "#e8d4c0", "#8a5a35");
    windowOn(g, -5, 5.4, -10.6, 0, 4, 3.2, "#ffd9a0"); frame(g, 5, 5.6, -10.6, "#7fb2d6"); frame(g, 9, 5, -10.6, "#e0a050");
    box(g, 9, 0.4, 4.6, "#9a6234", 0, 2.6, -1.5, 0.05); [[-4, -3.4], [4, -3.4], [-4, 0.4], [4, 0.4]].forEach(([x, z]) => box(g, 0.4, 2.4, 0.4, "#7a4a2a", x, 1.2, z, false));
    box(g, 8.6, 0.06, 4.2, "#f7f3ea", 0, 2.83, -1.5, false);
    [[-2.5, -1.5], [0, -1.5], [2.5, -1.5]].forEach(([x, z]) => { box(g, 1.2, 0.15, 1.2, "#ffffff", x, 2.92, z, 0.02); });
    box(g, 2.2, 0.7, 1.2, "#c46b4b", 0, 3.2, -1.2, 0.03); // travessa
    chair(g, -2.5, -5.2, 0); chair(g, 2.5, -5.2, 0); chair(g, -6.4, -1.5, Math.PI / 2); chair(g, 6.4, -1.5, -Math.PI / 2);
    // sofá + tv
    box(g, 7, 1.4, 2.6, "#5d7fa8", -7, 0.7, 8, 0.05); box(g, 7, 2, 0.6, "#5d7fa8", -7, 1.8, 9.4, 0.05);
    box(g, 4.4, 2.6, 0.3, "#16161a", 9, 4, 12.5, 0.04); box(g, 4.0, 2.2, 0.32, toon("#6cc3ff", 0.5), 9, 4, 12.4, false);
    box(g, 0.2, 2.6, 0.2, "#2f3540", 0, 7.7, -1.5, false); box(g, 1.6, 0.8, 1.6, toon("#ffe2a0", 0.7), 0, 6.2, -1.5, 0.04); // luminária
    info = { g, interior: true, bounds: { x0: -13, x1: 13, z0: -10.4, z1: 12.4 },
      marks: { A: M(-2.5, -5.2, 0, true), B: M(2.5, -5.2, 0, true), C: M(-6.4, -1.5, Math.PI / 2, true), D: M(6.4, -1.5, -Math.PI / 2, true), E: M(-3, 4, 0.1), F: M(3, 4, -0.1), G: M(-7, 8.4, Math.PI, true), H: M(0, 8, Math.PI) },
      extras: [] };
  } else if (type === "quintal") {
    floor(g, 300, 300, "grass", 0, 0, 40, 0.0);
    box(g, 60, 5, 0.8, "#d9c7a8", 0, 2.5, -14, 0.06); box(g, 0.8, 5, 40, "#d9c7a8", 22, 2.5, 4, 0.06);
    building(g, { x: -24, z: -2, w: 14, h: 10, d: 18, wall: "#e7c9a0", roof: "#9c4a3a", face: Math.PI / 2 });
    box(g, 4.4, 3.4, 2.6, "#b5523b", -8, 1.7, -11, 0.05); box(g, 4.6, 0.3, 2.8, "#2f3540", -8, 3.5, -11, 0.03);
    box(g, 1.6, 5, 1.6, "#b5523b", -8, 6.2, -11.8, 0.05);
    for (let i = 0; i < 4; i++) box(g, 0.9, 0.35, 0.35, "#8a3b22", -9.5 + i * 1, 3.8, -11, 0.02);
    const smoke: THREE.Mesh[] = [];
    for (let i = 0; i < 5; i++) { const s = box(g, 1, 1, 1, "#e6e6e6", -8, 9, -11.8, 0.03); smoke.push(s); }
    box(g, 8, 0.3, 4, "#f2f2f2", 5, 2.4, -3, 0.04); [[2, -4.6], [8, -4.6], [2, -1.4], [8, -1.4]].forEach(([x, z]) => box(g, 0.3, 2.3, 0.3, "#f2f2f2", x, 1.15, z, false));
    chair(g, 2.5, -6.2, 0, "#f2f2f2"); chair(g, 7.5, -6.2, 0, "#f2f2f2");
    box(g, 2.4, 1.8, 1.6, "#3f7fd6", 12, 0.9, -6, 0.04); box(g, 2.5, 0.3, 1.7, "#ffffff", 12, 1.95, -6, 0.03);
    for (let i = 0; i < 14; i++) box(g, 0.35, 0.35, 0.35, toon(["#ffd24a", "#ff6b6b", "#6be0ff"][i % 3], 0.8), -14 + i * 2.4, 6.4 - Math.sin((i / 13) * Math.PI) * 1.2, -8, false);
    tree(g, 16, -10, 1.3);
    info = { g, interior: false,
      anim: (f: number) => smoke.forEach((s, i) => { const t = ((f + i * 14) % 70) / 70; s.position.set(-8 + Math.sin(t * 6 + i) * 0.6, 9 + t * 6, -11.8); const k = 0.6 + t * 1.4; s.scale.set(k, k, k); }),
      marks: { A: M(0, 0), B: M(4, 0, -0.2), C: M(-4, -1, 0.3), D: M(-8, -8, 0), E: M(2.5, -6.2, 0, true), F: M(7.5, -6.2, 0, true), G: M(10, 2, -0.4), H: M(0, 5, 0) },
      extras: [M(-12, -4, 0.6), M(13, -2, -0.6), M(-4, -9, 0.3), M(15, 3, -0.8)] };
  } else {
    // vazio: palco escuro com estrelas, para terror cósmico e revelações
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshToonMaterial({ color: "#1a1830", gradientMap: gm() }));
    fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; g.add(fl);
    for (let i = -10; i <= 10; i++) { box(g, 200, 0.03, 0.08, toon("#5a4fd6", 0.8), 0, 0.02, i * 8, false); box(g, 0.08, 0.03, 200, toon("#5a4fd6", 0.8), i * 8, 0.02, 0, false); }
    const starGeo = new THREE.BufferGeometry(); const pts: number[] = [];
    for (let i = 0; i < 800; i++) { const a = r() * Math.PI * 2, b = r() * 0.9 + 0.05, R = 300; pts.push(Math.cos(a) * Math.cos(b) * R, Math.sin(b) * R, Math.sin(a) * Math.cos(b) * R); }
    starGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    g.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: "#ffffff", size: 1.6, fog: false })));
    const moon = new THREE.Mesh(new THREE.SphereGeometry(28, 32, 16), new THREE.MeshBasicMaterial({ color: "#f3e7c4", fog: false }));
    moon.position.set(40, 70, -200); g.add(moon);
    info = { g, interior: false,
      marks: { A: M(0, 0), B: M(4, 0, -0.2), C: M(-4, 0, 0.2), D: M(0, -8), E: M(6, -5), F: M(-6, -5), G: M(10, 2, -0.4), H: M(0, 6) },
      extras: [] };
  }
  return info;
};
