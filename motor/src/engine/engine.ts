// Motor genérico: lê src/data/plano.json + src/data/palavras.json e posa o mundo 3D quadro a quadro.
// A voz é o relógio: tudo é ancorado no índice global da palavra (palavras.json), como W(linha, palavra) na skill.
import * as THREE from "three";
import planoRaw from "../data/plano.json";
import palavrasRaw from "../data/palavras.json";
import { smooth, makeSticker, poseSticker, Sticker, box, toon, sign, canvasTex, rng, INK, halo } from "./kit";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Char, Expr, Look, HAT_H } from "./chars";
import { buildSet, SetInfo, SetType, Mark } from "./sets";

export const FPS = 30;
type V = [number, number, number];
type Palavra = { w: string; line: number; s: number; e: number };
const PAL = palavrasRaw as Palavra[];
export const W = (i: number) => Math.round(PAL[Math.max(0, Math.min(PAL.length - 1, i))].s * FPS);
export const TOTAL = Math.ceil(((PAL.length ? PAL[PAL.length - 1].e : 5) + 1.4) * FPS);

// ---------------- tipos do plano ----------------
type Estado = {
  lugar?: string; pos?: string | [number, number]; dur?: number; olha?: string | number;
  cara?: string; pose?: string; fala?: number; numero?: string | null; nuca?: string | null; blocos?: number; brilho?: string | null; chapeu?: string | null;
  escala?: number; flutua?: number; mao?: string | null; visivel?: boolean; sentado?: boolean;
  orelha?: number | null;
};
type Tomada = {
  palavra: number; lugar: string; plano?: string; foco?: string; com?: string; mov?: string; lado?: number;
  dist?: number; fov?: number; altura?: number; mira?: number; atores?: Record<string, Estado>; flash?: boolean; tremor?: boolean;
  cam?: { p: V; l: V; fov?: number }; cam2?: { p: V; l: V; fov?: number };
};
type Evento = Estado & { palavra: number; ator: string };
type Objeto = {
  lugar: string; tipo?: string; pos: V; tam?: V; cor?: string; texto?: string; de?: number; ate?: number;
  gira?: boolean; brilho?: number; anima?: string; segue?: string; rot?: number; queda?: number;
};
export type Plano = {
  titulo?: string; genero?: string;
  lugares: Record<string, { tipo: SetType; ceu?: string; placas?: string[]; figurantes?: number }>;
  elenco: Record<string, Record<string, any>>;
  figurantes?: { orelha?: [number, number]; orelhaPof?: number[]; numero?: [number, number]; blocos?: [number, number]; brilho?: string; cara?: string; escala?: [number, number]; flutua?: boolean };
  tomadas: Tomada[];
  eventos?: Evento[];
  adesivos?: { palavra: number; texto: string; cor?: string; em?: string | V; lugar?: string; tam?: number; dur?: number }[];
  textos?: { palavra: number; texto: string; dur?: number; cor?: string }[];
  objetos?: Objeto[];
};
export const PLANO = planoRaw as unknown as Plano;

// ---------------- céu e luz ----------------
type Sky = { top: string; hor: string; sun: string; sunI: number; hemi: number; fog: [number, number]; hs: string; hg: string; nuvem: string; nuvemE: string; disco: number; noite?: boolean; luz?: number };
const SKIES: Record<string, Sky> = {
  dia: { top: "#2f6fd0", hor: "#cfe0f2", sun: "#fff1da", sunI: 3.0, hemi: 1.0, fog: [70, 300], hs: "#cfe4ff", hg: "#7f8a5c", nuvem: "#ffffff", nuvemE: "#b9c9de", disco: 1 },
  tarde: { top: "#5a63c4", hor: "#ffbf88", sun: "#ffbe80", sunI: 2.7, hemi: 0.9, fog: [60, 270], hs: "#ffd2b0", hg: "#7a6a52", nuvem: "#ffe2c8", nuvemE: "#d89a8a", disco: 1 },
  noite: { top: "#070c24", hor: "#24305c", sun: "#9fb6ff", sunI: 0.6, hemi: 0.45, fog: [45, 210], hs: "#5a70b8", hg: "#2a2a3a", nuvem: "#55618a", nuvemE: "#1c2240", disco: 0, noite: true, luz: 1 },
  vazio: { top: "#05040d", hor: "#1b1440", sun: "#b9a8ff", sunI: 1.0, hemi: 0.6, fog: [60, 400], hs: "#dfeeff", hg: "#b49f80", nuvem: "#000000", nuvemE: "#000000", disco: 0 },
};
// direção do sol (luz e disco no céu) e da lua
const SUN_DIR = new THREE.Vector3(28, 60, 42).normalize();
const SUN_DISC = new THREE.Vector3(0.5, 0.36, -0.79).normalize();
const MOON_DIR = new THREE.Vector3(-0.42, 0.42, -0.8).normalize();
export let SKY_HOR_NOW = "#b8d0ec";

// ---------------- vocabulário em português ----------------
const CARAS: Record<string, Expr> = {
  neutro: "neutral", sorriso: "smile", convencido: "smug", risada: "grin", desconfiado: "suspicious", orgulhoso: "proud",
  chocado: "shocked", maravilhado: "awe", nervoso: "nervous", entediado: "bored", piscando: "wink", preocupado: "worried",
  triste: "sad", bravo: "angry", medo: "scared", sono: "sleepy",
};
const cara = (s?: string): Expr => (s && (CARAS[s] ?? (s as Expr))) || "neutral";

const lookOf = (o: Record<string, any>, i: number): Look => {
  const skins = ["#f1c6a6", "#d9a07c", "#8d5a3b", "#e8b48f", "#b57a52", "#f0d0b0", "#6b4430"];
  const hairs: Record<string, string> = { preto: "#151515", castanho: "#3b2a20", ruivo: "#d9752b", loiro: "#d9b45a", grisalho: "#a8a8a8", branco: "#eeeeee" };
  const est: Record<string, Look["hairStyle"]> = { curto: "short", rabo: "pony", baguncado: "messy", careca: "bald", longo: "long", coque: "bun" };
  return {
    skin: o.pele ?? skins[i % skins.length], shirt: o.camisa ?? "#7d8a99", pants: o.calca ?? "#3d4352",
    hair: hairs[o.cabelo] ?? o.cabelo ?? "#3b2a20", hairStyle: est[o.estilo] ?? "short", hat: o.chapeu ?? "#a07c5b", hat2: o.chapeu2,
    apron: o.avental, sash: o.faixa, glasses: o.oculos === true ? "#1e1e22" : o.oculos, cap: o.bone, capBack: o.bone_tras === true, beard: o.barba, tie: o.gravata, skirt: o.saia,
  };
};

// adereços de mão
const PROPS: Record<string, (g: THREE.Group) => void> = {
  celular: (g) => { box(g, 0.5, 0.9, 0.12, "#1e1e22", 0, 0.1, 0.1, 0.02); box(g, 0.42, 0.78, 0.14, toon("#6cc3ff", 0.6), 0, 0.1, 0.11, false); },
  livro: (g) => box(g, 1.0, 1.3, 0.3, "#c0392b", 0, 0.2, 0.1, 0.03),
  pao: (g) => { box(g, 1.2, 0.5, 0.6, "#c98a3e", 0, 0, 0.1, 0.03); },
  xicara: (g) => box(g, 0.5, 0.5, 0.5, "#ffffff", 0, 0.1, 0.2, 0.03),
  carta: (g) => box(g, 1.0, 0.7, 0.06, "#fbf6e8", 0, 0.2, 0.2, 0.02),
  bola: (g) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 10), toon("#f2f2f2")); m.position.set(0, 0, 0.3); g.add(m); },
  chave: (g) => box(g, 0.2, 0.7, 0.08, "#f2c230", 0, 0.1, 0.2, 0.02),
  caixa: (g) => box(g, 1.2, 1.0, 1.0, "#c79a5e", 0, 0.1, 0.4, 0.04),
  flor: (g) => { box(g, 0.1, 0.9, 0.1, "#3f8f3f", 0, 0.3, 0.2, false); box(g, 0.45, 0.45, 0.45, "#ff6b9a", 0, 0.8, 0.2, 0.03); },
  microfone: (g) => { box(g, 0.2, 0.8, 0.2, "#2f3540", 0, 0.2, 0.2, 0.02); box(g, 0.4, 0.4, 0.4, "#9aa0a8", 0, 0.7, 0.2, 0.03); },
  lanterna: (g) => { box(g, 0.3, 0.3, 0.9, "#2f3540", 0, 0, 0.4, 0.02); box(g, 0.32, 0.32, 0.1, toon("#fff3b0", 1), 0, 0, 0.88, false); },
  prato: (g) => box(g, 1.2, 0.1, 1.2, "#ffffff", 0, 0, 0.4, 0.02),
  regua: (g) => { box(g, 0.12, 2.8, 0.42, "#f2d04a", 0, -1.0, 0.25, 0.02); for (let i = 0; i < 9; i++) box(g, 0.14, 0.05, i % 2 ? 0.14 : 0.24, "#2a2a2a", 0, -2.2 + i * 0.3, 0.25 + (i % 2 ? 0.14 : 0.09), false); },
};

const visorTex = new Map<string, THREE.Texture>();
const visor = (txt: string) => {
  if (!visorTex.has(txt)) visorTex.set(txt, canvasTex(512, 256, (g) => {
    g.fillStyle = INK; g.beginPath(); g.roundRect(8, 8, 496, 240, 40); g.fill();
    g.fillStyle = "#122016"; g.beginPath(); g.roundRect(30, 30, 452, 196, 26); g.fill();
    g.fillStyle = "#6dff8a"; g.font = `900 ${txt.length > 6 ? 96 : 150}px "DejaVu Sans Mono", monospace`;
    g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(txt, 256, 134);
  }));
  return visorTex.get(txt)!;
};

// número pequeno desenhado na nuca (fica embaixo do cabelo comprido; aparece com cabelo curto/careca)
const nucaTex = new Map<string, THREE.Texture>();
const nucaMap = (txt: string) => {
  if (!nucaTex.has(txt)) nucaTex.set(txt, canvasTex(256, 256, (g) => {
    g.clearRect(0, 0, 256, 256);
    g.fillStyle = INK; g.font = `900 ${txt.length > 2 ? 120 : 200}px "DejaVu Sans", sans-serif`;
    g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(txt, 128, 140);
  }));
  return nucaTex.get(txt)!;
};

// orelha que muda dá um POF (estoura e assenta em 8 quadros)
const POF = [0.25, 0.75, 1.2, 1.28, 1.12, 0.96, 1.02, 1];
const earPop = (k: number | null | undefined, de: number | undefined, at: number | undefined, f: number) => {
  if (k == null) return k;
  if (at === undefined || de === undefined || f - at >= POF.length || f < at) return k;
  const d0 = de || 1; // escondida -> aparece: estoura a partir do tamanho normal
  return d0 + (k - d0) * POF[f - at];
};

// ---------------- linha do tempo por personagem ----------------
type Track = { f: number; e: Estado }[];
const lerp3 = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const add3 = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const rotY = (v: V, a: number): V => [v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], -v[0] * Math.sin(a) + v[2] * Math.cos(a)];
const norm2 = (v: V): V => { const l = Math.hypot(v[0], v[2]) || 1; return [v[0] / l, 0, v[2] / l]; };

export class Engine {
  root = new THREE.Group();
  sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight;
  skyMat: THREE.ShaderMaterial; sky: THREE.Mesh;
  sets: Record<string, SetInfo & { o: V; ceu: string }> = {};
  cast: Record<string, Char> = {};
  aura: Record<string, THREE.Mesh> = {};
  badge: Record<string, THREE.Sprite> = {};
  nucaM: Record<string, THREE.Mesh> = {};
  props: Record<string, Record<string, THREE.Group>> = {};
  tracks: Record<string, Track> = {};
  extras: { c: Char; set: string; m: Mark; seed: number; num?: string; hat: number; sc: number; fl: boolean; ear?: number }[] = [];
  objs: { o: Objeto; g: THREE.Object3D }[] = [];
  stickers: (Sticker & { lugar?: string })[] = [];
  shots: (Tomada & { a: number; b: number })[];
  fogRef: THREE.Fog | null = null;
  lamp: THREE.PointLight; skyFx: THREE.Group; clouds: THREE.Mesh; cloudMat: THREE.MeshStandardMaterial; moon: THREE.Group;

  constructor() {
    const R = this.root, P = PLANO;
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color("#3e7fd2") }, hor: { value: new THREE.Color("#b8d0ec") }, sunCol: { value: new THREE.Color("#fff1da") },
        sunDir: { value: SUN_DISC }, sunOn: { value: 1 }, night: { value: 0 } },
      vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunCol; uniform vec3 sunDir; uniform float sunOn; uniform float night; varying vec3 vP;
        float hash(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        void main(){
          vec3 d = normalize(vP); float h = clamp(d.y, 0.0, 1.0);
          vec3 c = mix(hor, top, pow(clamp(h*1.35+0.01, 0.0, 1.0), 0.55));
          c = mix(c, hor*1.04, exp(-abs(d.y)*18.0)*0.45);
          float sd = max(dot(d, sunDir), 0.0);
          c += sunCol*(pow(sd, 900.0)*6.0 + pow(sd, 60.0)*0.45 + pow(sd, 6.0)*0.10)*sunOn;
          if (night > 0.5) { float s = hash(floor(d*300.0)); c += vec3(step(0.9972, s))*(0.5+0.5*hash(floor(d*300.0)+3.1))*smoothstep(0.04, 0.3, d.y); }
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 16), this.skyMat); this.sky.renderOrder = -10; R.add(this.sky);
    this.hemi = new THREE.HemisphereLight("#dfeeff", "#b49f80", 1.15); R.add(this.hemi);
    this.sun = new THREE.DirectionalLight("#fff3dc", 2.4); this.sun.castShadow = true; this.sun.shadow.mapSize.set(1536, 1536);
    const sc = this.sun.shadow.camera; sc.left = -45; sc.right = 45; sc.top = 50; sc.bottom = -40; sc.near = 1; sc.far = 300;
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.05; R.add(this.sun); R.add(this.sun.target);
    // luz quente local: luminária dos interiores / postes à noite (uma só, sempre presente: sem recompilar shader)
    this.lamp = new THREE.PointLight("#ffcf8a", 0, 40, 1.4); R.add(this.lamp);
    // nuvens fofas (uma malha só), lua e seu halo: seguem a câmera, longe
    this.skyFx = new THREE.Group(); R.add(this.skyFx);
    {
      const rr = rng(4242), parts: THREE.BufferGeometry[] = [];
      const base = new THREE.SphereGeometry(1, 14, 10);
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2 + rr() * 0.3, R0 = 230 + rr() * 170, cy = 55 + rr() * 70;
        const cx = Math.sin(a) * R0, cz = Math.cos(a) * R0, n = 5 + Math.floor(rr() * 5), sz = 9 + rr() * 9;
        for (let j = 0; j < n; j++) {
          const r0 = sz * (0.55 + rr() * 0.6), ox = (j - n / 2) * sz * 0.75 + (rr() - 0.5) * sz * 0.4;
          const gg = base.clone(); gg.applyMatrix4(new THREE.Matrix4().compose(
            new THREE.Vector3(cx + ox * Math.cos(a), cy + rr() * sz * 0.5 + (j % 2 ? 0 : sz * 0.25), cz - ox * Math.sin(a)),
            new THREE.Quaternion(), new THREE.Vector3(r0, r0 * 0.78, r0)));
          parts.push(gg);
        }
      }
      this.cloudMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1, metalness: 0, fog: false, emissive: "#b9c9de", emissiveIntensity: 0.55 });
      this.clouds = new THREE.Mesh(mergeGeometries(parts, false)!, this.cloudMat); this.clouds.frustumCulled = false; this.skyFx.add(this.clouds);
      this.moon = new THREE.Group(); this.skyFx.add(this.moon);
      const mp = MOON_DIR.clone().multiplyScalar(500);
      const mm = new THREE.Mesh(new THREE.SphereGeometry(16, 24, 16), new THREE.MeshBasicMaterial({ color: "#fff6dc", fog: false, toneMapped: false })); mm.position.copy(mp); this.moon.add(mm);
      halo(this.moon, "#bcd0ff", mp.x, mp.y, mp.z, 110, 0.55);
    }

    // cenários: um por lugar, longe uns dos outros (a neblina esconde o resto)
    Object.entries(P.lugares).forEach(([id, L], i) => {
      const s = buildSet(L.tipo, L.placas ?? [], i + 1, L.tipo === "vazio" ? "vazio" : L.ceu ?? "dia");
      const o: V = [i * 1400, 0, 0];
      s.g.position.set(...o); R.add(s.g);
      this.sets[id] = { ...s, o, ceu: L.tipo === "vazio" ? "vazio" : L.ceu ?? "dia" };
    });

    // elenco
    Object.entries(P.elenco).forEach(([id, o], i) => {
      const c = new Char(lookOf(o, i), 30); this.cast[id] = c; R.add(c.root);
      c.root.userData.escala = o.escala ?? 1;
      const au = new THREE.Mesh(new THREE.BoxGeometry(3.1, 6.6, 1.9), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending }));
      au.position.y = 2.9; c.root.add(au); au.visible = false; this.aura[id] = au;
      const b = new THREE.Sprite(new THREE.SpriteMaterial({ map: visor("0"), transparent: true, toneMapped: false })); b.visible = false; R.add(b); this.badge[id] = b;
      const nm = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ map: nucaMap("1"), transparent: true, depthWrite: false }));
      nm.position.set(0, 0.2, -0.645); nm.rotation.y = Math.PI; nm.visible = false; c.head.add(nm); this.nucaM[id] = nm;
      this.props[id] = {};
      for (const [k, fn] of Object.entries(PROPS)) { const g = new THREE.Group(); fn(g); g.visible = false; c.prop.add(g); this.props[id][k] = g; }
      this.tracks[id] = [];
    });

    // tomadas -> intervalos; atores das tomadas viram eventos no começo da tomada
    const T = [...P.tomadas].sort((a, b) => a.palavra - b.palavra);
    this.shots = T.map((t, i) => ({ ...t, a: i === 0 ? 0 : Math.max(0, W(t.palavra) - 2), b: 0 }));
    this.shots.forEach((s, i) => (s.b = i + 1 < this.shots.length ? this.shots[i + 1].a : TOTAL));
    for (const s of this.shots) for (const [id, e] of Object.entries(s.atores ?? {})) this.push(id, s.a, { lugar: s.lugar, ...e });
    for (const ev of P.eventos ?? []) this.push(ev.ator, W(ev.palavra), ev);
    Object.values(this.tracks).forEach((t) => t.sort((a, b) => a.f - b.f));

    // figurantes
    const F = P.figurantes ?? {}, r = rng(99);
    const shirts = ["#8a9bb0", "#b08a7a", "#7f9c86", "#a99a7a", "#9a86a8", "#c0a070", "#7a8fa0", "#b0907f", "#d07a5a", "#5a9a9a"];
    const hairs = ["#3b2a20", "#151515", "#7a4a2a", "#c9a35a", "#a8a8a8"];
    Object.entries(P.lugares).forEach(([id, L]) => {
      const s = this.sets[id]; const n0 = Math.min(L.figurantes ?? s.extras.length, s.extras.length);
      // multidão de fundo (exteriores): mais gente ao longe sempre que o lugar tem figurantes
      const spots = n0 > 0 ? [...s.extras.slice(0, n0), ...(s.multidao ?? [])] : [];
      const n = spots.length;
      for (let i = 0; i < n; i++) {
        const k = this.extras.length;
        const c = new Char({ skin: ["#f1c6a6", "#d9a07c", "#8d5a3b", "#e8b48f", "#b57a52", "#6b4430"][k % 6], shirt: shirts[k % 10], pants: ["#3d4352", "#4a3f35", "#2f3a56"][k % 3], hair: hairs[k % 5], hairStyle: (["short", "pony", "long", "bald", "bun"] as const)[k % 5], hat: ["#5a6e8c", "#8c5a5a", "#5a8c6e", "#8c7a5a"][k % 4] }, F.blocos ? 14 : 0);
        R.add(c.root);
        const num = F.numero ? String(Math.round(F.numero[0] + r() * (F.numero[1] - F.numero[0]))) : undefined;
        const sc = F.escala ? F.escala[0] + r() * (F.escala[1] - F.escala[0]) : 1;
        this.extras.push({ c, set: id, m: spots[i], seed: r() * 100, num, hat: F.blocos ? Math.round(F.blocos[0] + r() * (F.blocos[1] - F.blocos[0])) : 0, sc, fl: !!F.flutua, ear: F.orelha ? F.orelha[0] + r() * (F.orelha[1] - F.orelha[0]) : undefined });
        if (num) { const b = new THREE.Sprite(new THREE.SpriteMaterial({ map: visor(num), transparent: true, toneMapped: false })); c.root.userData.badge = b; R.add(b); }
        if (F.brilho) { const au = new THREE.Mesh(new THREE.BoxGeometry(3.1, 6.6, 1.9), new THREE.MeshBasicMaterial({ color: F.brilho, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending })); au.position.y = 2.9; c.root.add(au); }
      }
    });

    // objetos
    for (const o of P.objetos ?? []) {
      const s = this.sets[o.lugar]; if (!s) continue;
      const t = o.tam ?? [2, 2, 2], cor = o.cor ?? "#c79a5e";
      let g: THREE.Object3D;
      const holder = new THREE.Group();
      if (o.tipo === "placa") g = sign(holder, o.texto ?? "", cor, "#1e1e22", t[0], t[1], 0, 0, 0, 0, (o.texto ?? "").length > 10 ? 60 : 84);
      else if (o.tipo === "bola") { const m = new THREE.Mesh(new THREE.SphereGeometry(t[0] / 2, 24, 16), toon(cor, o.brilho ?? 0)); m.castShadow = true; holder.add(m); g = m; }
      else if (o.tipo === "cilindro") { const m = new THREE.Mesh(new THREE.CylinderGeometry(t[0] / 2, t[0] / 2, t[1], 20), toon(cor, o.brilho ?? 0)); m.castShadow = true; holder.add(m); g = m; }
      else if (o.tipo === "cone") { const m = new THREE.Mesh(new THREE.ConeGeometry(t[0] / 2, t[1], 4), toon(cor, o.brilho ?? 0)); m.castShadow = true; holder.add(m); g = m; }
      else { g = box(holder, t[0], t[1], t[2], toon(cor, o.brilho ?? 0), 0, 0, 0, 0.05); if (o.texto) sign(holder, o.texto, cor, "#1e1e22", t[0] * 0.9, Math.min(t[1] * 0.5, 1.8), 0, 0, t[2] / 2 + 0.12, 0, o.texto.length > 10 ? 60 : 84); }
      holder.rotation.y = o.rot ?? 0;
      s.g.add(holder); this.objs.push({ o, g: holder });
    }

    // adesivos
    for (const a of P.adesivos ?? []) {
      const at = W(a.palavra);
      let pos: THREE.Vector3 | (() => THREE.Vector3);
      if (typeof a.em === "string" && this.cast[a.em]) { const c = this.cast[a.em], id = a.em; pos = () => this.headTop(id).add(new THREE.Vector3(0, 1.3, 0)); void c; }
      else if (Array.isArray(a.em)) { const o = this.sets[a.lugar ?? this.shotAtFrame(at).lugar]?.o ?? [0, 0, 0]; pos = new THREE.Vector3(...add3(a.em, o)); }
      else pos = () => this.camAhead.clone();
      const st = makeSticker(a.texto, a.cor ?? "#ffd21f", a.tam ?? 1, at, Math.round((a.dur ?? 1.1) * FPS), pos) as Sticker & { lugar?: string };
      st.lugar = a.lugar; this.stickers.push(st); R.add(st.sprite);
    }
  }
  camAhead = new THREE.Vector3();

  push(id: string, f: number, e: Estado) { if (this.tracks[id]) this.tracks[id].push({ f, e }); }
  shotIdx(f: number) { let i = 0; while (i + 1 < this.shots.length && this.shots[i + 1].a <= f) i++; return i; }
  shotAtFrame(f: number) { return this.shots[this.shotIdx(f)]; }

  /** estado acumulado do personagem no quadro f (+ de onde veio, para caminhar) */
  stateAt(id: string, f: number) {
    const st: Estado & { fromPos?: string | [number, number]; posAt?: number; falaAt?: number; orelhaDe?: number; orelhaAt?: number } = {};
    for (const { f: kf, e } of this.tracks[id]) {
      if (kf > f) break;
      if (e.lugar && e.lugar !== st.lugar) { st.fromPos = undefined; }
      if (e.pos !== undefined && e.pos !== st.pos) { st.fromPos = e.lugar && e.lugar !== st.lugar ? undefined : st.pos; st.posAt = kf; st.dur = e.dur; }
      if (e.fala !== undefined) st.falaAt = kf;
      if (e.orelha !== undefined && e.orelha !== st.orelha) { st.orelhaDe = st.orelha ?? 0; st.orelhaAt = kf; }
      Object.assign(st, e);
      if (e.pos === undefined) st.dur = st.dur;
    }
    return st;
  }
  markPos(set: SetInfo & { o: V }, p: string | [number, number] | undefined, i: number): Mark {
    if (Array.isArray(p)) return { x: p[0], z: p[1], r: 0 };
    return (p && set.marks[p]) || Object.values(set.marks)[i % 8];
  }
  headTop(id: string) {
    const c = this.cast[id], n = c.blocks.filter((b) => b.visible).length;
    return c.head.localToWorld(new THREE.Vector3(0, c.hat.position.y + n * HAT_H + 0.2, 0));
  }
  head(id: string) { return this.cast[id].head.localToWorld(new THREE.Vector3(0, 0.62, 0)); }

  update(f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const si = this.shotIdx(f), shot = this.shots[si], set = this.sets[shot.lugar] ?? Object.values(this.sets)[0];
    const O = set.o;
    // céu / luz do lugar atual
    const sk = SKIES[set.ceu] ?? SKIES.dia;
    (this.skyMat.uniforms.top.value as THREE.Color).set(sk.top); (this.skyMat.uniforms.hor.value as THREE.Color).set(sk.hor);
    SKY_HOR_NOW = sk.hor;
    const U = this.skyMat.uniforms; (U.sunCol.value as THREE.Color).set(sk.sun); U.sunOn.value = sk.disco; U.night.value = sk.noite ? 1 : 0;
    this.sun.color.set(sk.sun); this.sun.intensity = sk.sunI * (set.interior ? 0.92 : 1); this.hemi.intensity = sk.hemi;
    this.hemi.color.set(sk.hs); this.hemi.groundColor.set(sk.hg);
    this.cloudMat.color.set(sk.nuvem); this.cloudMat.emissive.set(sk.nuvemE);
    this.clouds.visible = set.ceu !== "vazio"; this.moon.visible = !!sk.noite;
    // luz local: luminária acesa (interior) ou poça quente dos postes (exterior à noite)
    const lz = set.luz && (set.interior || sk.noite) ? set.luz : null;
    this.lamp.intensity = lz ? (set.interior ? (sk.noite ? 170 : 110) : 110) : 0;
    if (lz) this.lamp.position.set(O[0] + lz[0], lz[1], O[2] + lz[2]);
    if (!scene.fog) scene.fog = new THREE.Fog(sk.hor, sk.fog[0], sk.fog[1]);
    const fog = scene.fog as THREE.Fog; fog.color.set(sk.hor); fog.near = sk.fog[0]; fog.far = sk.fog[1];
    Object.values(this.sets).forEach((s) => { s.g.visible = s === set; s.anim?.(f); });

    // ---- elenco
    const here: string[] = [];
    const olhaCam: { id: string; sentado: boolean; r: number }[] = [];
    Object.entries(this.cast).forEach(([id, c], i) => {
      rest(c);
      const st = this.stateAt(id, f);
      const vis = st.lugar === shot.lugar && st.visivel !== false;
      c.root.visible = vis; this.badge[id].visible = false;
      { const nm = this.nucaM[id]; nm.visible = vis && st.nuca != null && st.nuca !== ""; if (nm.visible) (nm.material as THREE.MeshBasicMaterial).map = nucaMap(String(st.nuca)); }
      if (!vis) { c.root.position.set(O[0] + 900, -50, 0); return; }
      here.push(id);
      const m = this.markPos(set, st.pos, i);
      let x = m.x, z = m.z, r = m.r, walking = false;
      if (st.fromPos !== undefined && st.posAt !== undefined) {
        const m0 = this.markPos(set, st.fromPos, i), d = Math.max(1, (st.dur ?? 1.2) * FPS), t = (f - st.posAt) / d;
        if (t < 1) { const k = smooth(t); x = m0.x + (m.x - m0.x) * k; z = m0.z + (m.z - m0.z) * k; r = Math.atan2(m.x - m0.x, m.z - m0.z); walking = true; }
      }
      const sentado = !walking && (st.sentado ?? m.sentado ?? false);
      const sc = (st.escala ?? 1) * (c.root.userData.escala ?? 1);
      c.root.scale.setScalar(sc);
      const fl = st.flutua ? st.flutua + Math.sin(f * 0.08 + i) * 0.25 : 0;
      c.root.position.set(O[0] + x, fl, O[2] + z);
      // olhar
      if (!walking && st.olha !== undefined) {
        let tx: number | undefined, tz: number | undefined;
        if (typeof st.olha === "number") r = (st.olha * Math.PI) / 180;
        else if (st.olha === "camera") { if (id !== shot.foco) olhaCam.push({ id, sentado, r }); }
        else if (this.cast[st.olha]) { const o = this.stateAt(st.olha, f); if (o.lugar === shot.lugar) { const mm = this.markPos(set, o.pos, Object.keys(this.cast).indexOf(st.olha)); tx = O[0] + mm.x; tz = O[2] + mm.z; } }
        if (tx !== undefined && tz !== undefined) {
          const want = Math.atan2(tx - c.root.position.x, tz - c.root.position.z);
          if (sentado) { let d = want - r; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; c.head.rotation.y = Math.max(-1.0, Math.min(1.0, d)); }
          else r = want;
        }
      }
      c.root.rotation.y = r;
      if (sentado) { c.hips.position.y = -0.8; c.legL.rotation.x = -Math.PI / 2; c.legR.rotation.x = -Math.PI / 2; }
      pose(c, walking ? "anda" : st.pose ?? "parado", f, i, sentado);
      const talk = st.falaAt !== undefined && (st.fala ?? 0) > 0 && f - st.falaAt < (st.fala ?? 0) * FPS && ((f >> 2) & 1) === 0;
      const ex = cara(st.cara);
      c.setFace(ex, talk, ex !== "sleepy" && ex !== "wink" && blinkAt(f, i * 0.37));
      if (!sentado && !walking) c.hips.position.y += Math.sin(f * 0.09 + i) * 0.03;
      c.setEars(earPop(st.orelha, st.orelhaDe, st.orelhaAt, f));
      c.setHatColor(st.chapeu ?? c.look.hat);
      c.setHat(st.blocos ?? 0, f - (st.posAt ?? 0) < 6 ? 99 : 99, (st.blocos ?? 0) > 8 ? 0.08 : 0, f);
      // mão
      Object.entries(this.props[id]).forEach(([k, g]) => (g.visible = st.mao === k));
      if (st.mao && st.pose === undefined) { c.armR.rotation.x = -1.2; }
      // aura
      const au = this.aura[id]; au.visible = !!st.brilho;
      if (st.brilho) { (au.material as THREE.MeshBasicMaterial).color.set(st.brilho); (au.material as THREE.MeshBasicMaterial).opacity = 0.22 + Math.sin(f * 0.2) * 0.08; }
    });
    this.root.updateMatrixWorld(true);
    // visor de número acima da cabeça (depois da pose)
    Object.keys(this.cast).forEach((id) => {
      const st = this.stateAt(id, f), b = this.badge[id];
      if (!this.cast[id].root.visible || st.numero == null || st.numero === "") return;
      b.visible = true; (b.material as THREE.SpriteMaterial).map = visor(String(st.numero));
      const sc = (st.escala ?? 1) * (this.cast[id].root.userData.escala ?? 1);
      b.position.copy(this.headTop(id)).add(new THREE.Vector3(0, 0.55 * sc, 0)); b.scale.set(1.5 * sc, 0.75 * sc, 1);
    });

    // ---- figurantes
    this.extras.forEach((e, i) => {
      const c = e.c, vis = e.set === shot.lugar; c.root.visible = vis;
      const bd = c.root.userData.badge as THREE.Sprite | undefined; if (bd) bd.visible = false;
      if (!vis) { c.root.position.set(O[0] + 900, -50, 0); return; }
      rest(c);
      const s = this.sets[e.set];
      const fl = e.fl ? 1.5 + Math.sin(f * 0.07 + e.seed) * 0.3 : 0;
      c.root.position.set(s.o[0] + e.m.x, fl, s.o[2] + e.m.z); c.root.rotation.y = e.m.r; c.root.scale.setScalar(e.sc);
      if (e.m.sentado) { c.hips.position.y = -0.8; c.legL.rotation.x = -Math.PI / 2; c.legR.rotation.x = -Math.PI / 2; }
      else c.hips.position.y = Math.sin(f * 0.09 + e.seed) * 0.03;
      c.head.rotation.y = Math.sin(f * 0.02 + e.seed) * 0.35;
      if (!e.m.sentado && i % 3 === 0) { c.armR.rotation.x = -0.7 + Math.sin(f * 0.3 + e.seed) * 0.25; }
      const fx = cara(PLANO.figurantes?.cara ?? (["neutro", "sorriso", "entediado", "convencido"][i % 4]));
      c.setFace(fx, i % 3 === 0 && ((f + i * 5) % 90) < 40 && ((f >> 2) & 1) === 0, blinkAt(f, e.seed));
      c.setHat(e.hat, 99, 0.06, f + e.seed * 10);
      if (e.ear !== undefined) {
        // orelhaPof: cada palavra listada aumenta +1 a orelha de todos os figurantes (POF escalonado)
        let k = e.ear, from = e.ear, at: number | undefined;
        for (const w of PLANO.figurantes?.orelhaPof ?? []) { const a = W(w) + Math.floor((e.seed * 7) % 9); if (f >= a) { from = k; k += 1; at = a; } }
        c.setEars(earPop(k, from, at, f));
      }
    });
    this.root.updateMatrixWorld(true);
    this.extras.forEach((e) => {
      const bd = e.c.root.userData.badge as THREE.Sprite | undefined; if (!bd || !e.c.root.visible) return;
      bd.visible = true; const n = e.c.blocks.filter((b) => b.visible).length;
      bd.position.copy(e.c.head.localToWorld(new THREE.Vector3(0, e.c.hat.position.y + n * HAT_H + 0.75, 0))); bd.scale.set(1.5 * e.sc, 0.75 * e.sc, 1);
    });

    // ---- objetos
    this.objs.forEach(({ o, g }) => {
      const s = this.sets[o.lugar];
      const de = o.de !== undefined ? W(o.de) : -1, ate = o.ate !== undefined ? W(o.ate) : 1e9;
      g.visible = f >= de && f < ate && o.lugar === shot.lugar;
      if (!g.visible) return;
      let p: V = add3(o.pos, s.o);
      if (o.segue && this.cast[o.segue]) { const h = this.headTop(o.segue); p = [h.x + o.pos[0], h.y + o.pos[1], h.z + o.pos[2]]; }
      const t = f - de;
      let k = 1;
      if (o.anima === "cresce" && de >= 0) k = t < 10 ? [0.1, 0.4, 0.8, 1.1, 1.2, 1.15, 1.08, 1.03, 1.0, 1.0][t] : 1;
      if (o.anima === "pulsa") k = 1 + Math.sin(f * 0.25) * 0.08;
      if (o.anima === "cai" && de >= 0) p = [p[0], p[1] + Math.max(0, 24 - 0.5 * 0.35 * t * t), p[2]];
      if (o.anima === "sobe") p = [p[0], p[1] + Math.max(0, t) * 0.05, p[2]];
      if (o.anima === "neve") { const ph = Math.abs(Math.sin(o.pos[0] * 12.9898 + o.pos[2] * 78.233 + o.pos[1] * 3.7) * 43758.5453) % 1, H = o.queda ?? 6, sp = 0.045 + ph * 0.03; p = [p[0] + Math.sin(f * 0.06 + ph * 6.28) * 0.35, p[1] - ((f * sp + ph * H) % H), p[2] + Math.cos(f * 0.05 + ph * 9) * 0.2]; }
      if (o.anima === "flutua") p = [p[0], p[1] + Math.sin(f * 0.07) * 0.5, p[2]];
      g.position.set(p[0] - s.o[0], p[1] - s.o[1], p[2] - s.o[2]); g.scale.setScalar(k);
      if (o.gira) g.rotation.y = (o.rot ?? 0) + f * 0.03;
    });

    // ---- câmera
    const c = this.camFor(shot, si, f, set, here);
    for (const o of olhaCam) {
      const ch = this.cast[o.id], want = Math.atan2(c.p[0] - ch.root.position.x, c.p[2] - ch.root.position.z);
      if (o.sentado) { let d = want - o.r; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; ch.head.rotation.y = Math.max(-1, Math.min(1, d)); }
      else ch.root.rotation.y = want;
    }
    this.hideOccluders(c.p, c.l, shot);
    cam.position.set(...c.p); cam.fov = c.fov; cam.up.set(0, 1, 0); cam.lookAt(...c.l); cam.rotateZ(c.roll); cam.updateProjectionMatrix();
    this.camAhead.copy(cam.position).add(new THREE.Vector3(...sub3(c.l, c.p)).normalize().multiplyScalar(6)).add(new THREE.Vector3(0, 1.2, 0));
    this.sky.position.copy(cam.position);
    this.skyFx.position.set(cam.position.x, 0, cam.position.z);
    for (const o of set.occ ?? []) { const wp = o.getWorldPosition(new THREE.Vector3()); o.visible = Math.hypot(wp.x - c.p[0], wp.z - c.p[2]) > o.userData.occ + 1.2 || c.p[1] > 12 * o.userData.occ / 3.6; }
    {
      const dx = c.l[0] - c.p[0], dz = c.l[2] - c.p[2], hd = Math.hypot(dx, dz) || 1;
      const want = Math.min(52, Math.max(15, hd * 1.0 + 9 + Math.max(0, c.p[1] - 8) * 0.6));
      const half = [15, 20, 26, 34, 44, 52].find((h) => h >= want) ?? 52;
      const T = new THREE.Vector3(c.l[0] + (dx / hd) * half * 0.3, 0, c.l[2] + (dz / hd) * half * 0.3);
      const fwd = SUN_DIR.clone().negate(), right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(right, fwd);
      const tex = (2 * half) / 1536, tx = Math.round(T.dot(right) / tex) * tex, ty = Math.round(T.dot(up) / tex) * tex, tz = T.dot(fwd);
      T.copy(right).multiplyScalar(tx).addScaledVector(up, ty).addScaledVector(fwd, tz);
      this.sun.target.position.copy(T); this.sun.position.copy(T).addScaledVector(SUN_DIR, 130);
      const sc = this.sun.shadow.camera;
      if (sc.right !== half) { sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.updateProjectionMatrix(); }
    }
    this.root.updateMatrixWorld(true);
    this.stickers.forEach((s) => { poseSticker(s, f); if (s.lugar && s.lugar !== shot.lugar) s.sprite.visible = false; });
  }

  /** quem fica entre a lente e o alvo, perto da lente, some neste quadro (evita câmera dentro de gente) */
  hideOccluders(p: V, l: V, s: Tomada) {
    const keep = new Set([s.foco, s.plano === "ombro" ? s.com : undefined]);
    const dir = sub3(l, p), L = Math.hypot(...dir) || 1;
    const test = (root: THREE.Object3D, extra?: THREE.Object3D) => {
      if (!root.visible) return;
      const q = root.position, sc = root.scale.x;
      const top = q.y + 5.6 * sc + 0.8, near = Math.hypot(p[0] - q.x, p[2] - q.z);
      let hide = near < 2.7 * sc && p[1] < top;
      if (!hide) {
        // distância do personagem à linha câmera->alvo, só na parte perto da lente
        const v: V = [q.x - p[0], q.y + 3 * sc - p[1], q.z - p[2]];
        const t = (v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2]) / L;
        if (t > 0 && t < Math.min(9, L * 0.8)) {
          const c = add3(p, mul3(dir, t / L)), dd = Math.hypot(q.x - c[0], q.z - c[2]);
          if (dd < 2.0 * sc && c[1] > q.y - 0.5 && c[1] < top) hide = true;
        }
      }
      if (hide) { root.visible = false; if (extra) extra.visible = false; }
    };
    Object.entries(this.cast).forEach(([id, c]) => { if (!keep.has(id)) test(c.root, this.badge[id]); });
    this.extras.forEach((e) => test(e.c.root, e.c.root.userData.badge));
  }

  camFor(s: Tomada & { a: number; b: number }, si: number, f: number, set: SetInfo & { o: V }, here: string[]) {
    const O = set.o;
    const t = Math.min(1, (f - s.a) / Math.max(1, s.b - s.a));
    let p: V, l: V, fov: number;
    if (s.cam) {
      const k = s.cam2 ? smooth(t) : 0, c2 = s.cam2 ?? s.cam;
      p = add3(lerp3(s.cam.p, c2.p, k), O); l = add3(lerp3(s.cam.l, c2.l, k), O); fov = (s.cam.fov ?? 50) + ((c2.fov ?? s.cam.fov ?? 50) - (s.cam.fov ?? 50)) * k;
    } else {
      const foco = s.foco && here.includes(s.foco) ? s.foco : undefined;
      const lado = ((s.lado ?? (si % 2 ? 14 : -14)) * Math.PI) / 180;
      const centro: V = here.length ? mul3(here.map((id) => this.head(id).toArray() as V).reduce(add3, [0, 0, 0] as V), 1 / here.length) : add3(O, [0, 4.5, 0]);
      const H: V = foco ? (this.head(foco).toArray() as V) : centro;
      const ry = foco ? this.cast[foco].root.rotation.y : 0;
      const fwd = rotY([Math.sin(ry), 0, Math.cos(ry)], lado);
      const sc = foco ? this.cast[foco].root.scale.x : 1;
      const plano = s.plano ?? (foco ? "medio" : "aberto");
      const D = (d: number) => (s.dist ?? d) * (plano === "aberto" || plano === "aereo" ? 1 : Math.max(1, sc * 0.9));
      const Y = (y: number) => y + (s.altura ?? 0);
      if (plano === "close") { p = add3(H, add3(mul3(fwd, D(7.4)), [0, Y(0.5), 0])); l = add3(H, [0, -0.55, 0]); fov = 48; }
      else if (plano === "detalhe") { p = add3(H, add3(mul3(fwd, D(5.4)), [0, Y(0.4), 0])); l = add3(H, [0, -0.2, 0]); fov = 44; }
      else if (plano === "baixo") { p = add3(H, add3(mul3(fwd, D(6.2)), [0, Y(-3.3), 0])); l = add3(H, [0, 0.4, 0]); fov = 56; }
      else if (plano === "aereo") { p = add3(H, add3(mul3(fwd, D(12)), [0, Y(22), 0])); l = add3(H, [0, -3, 0]); fov = 55; }
      else if (plano === "aberto") { const fw = foco ? fwd : rotY([0, 0, 1], lado * 1.6); p = add3(H, add3(mul3(fw, D(17)), [0, Y(3.5), 0])); l = add3(H, [0, -1.8, 0]); fov = 55; }
      else if ((plano === "ombro" || plano === "dois") && s.com && here.includes(s.com) && foco) {
        const A = H, B = this.head(s.com).toArray() as V;
        if (plano === "ombro") {
          const d = norm2(sub3(B, A)), side: V = [-d[2], 0, d[0]];
          const sg = (s.lado ?? 1) >= 0 ? 1 : -1;
          p = add3(B, add3(mul3(d, D(4.6)), add3(mul3(side, 2.4 * sg), [0, Y(1.0), 0]))); l = add3(A, [0, -0.6, 0]); fov = 46;
        } else {
          const m = mul3(add3(A, B), 0.5), d = norm2(sub3(B, A));
          let n: V = [-d[2], 0, d[0]];
          const avg = norm2(add3(add3(fwd, [0, 0, 0.35]), rotY([Math.sin(this.cast[s.com].root.rotation.y), 0, Math.cos(this.cast[s.com].root.rotation.y)], 0)));
          if (n[0] * avg[0] + n[2] * avg[2] < 0) n = mul3(n, -1);
          const sep = Math.hypot(B[0] - A[0], B[2] - A[2]);
          p = add3(m, add3(mul3(rotY(n, lado * 0.5), D(Math.max(10, sep * 3.2))), [0, Y(1.4), 0])); l = add3(m, [0, -1.0, 0]); fov = 50;
        }
      } else { p = add3(H, add3(mul3(fwd, D(8.5)), [0, Y(0.6), 0])); l = add3(H, [0, -1.3, 0]); fov = 50; }
      if (s.fov) fov = s.fov;
      if (s.mira) l = add3(l, [0, s.mira, 0]);
    }
    // movimento
    const mv = s.mov ?? "creep", k = smooth(t), rel = sub3(p, l);
    if (mv === "creep") p = lerp3(p, l, 0.12 * t);
    else if (mv === "empurra") p = add3(l, mul3(rel, 1.35 - 0.6 * k));
    else if (mv === "afasta") p = add3(l, mul3(rel, 0.75 + 0.75 * k));
    else if (mv === "orbita") p = add3(l, rotY(rel, (-0.35 + 0.7 * k) * ((s.lado ?? 1) >= 0 ? 1 : -1)));
    else if (mv === "sobe") p = add3(p, [0, -3 + 9 * k, 0]);
    else if (mv === "desce") p = add3(p, [0, 9 - 9 * k, 0]);
    else if (mv === "fixo") { /* parado de propósito */ }
    let roll = 0;
    if (mv === "whip" || mv === "chicote") {
      const w = Math.min(1, (f - s.a) / 7), a = (1 - smooth(w)) * 0.7;
      l = add3(p, rotY(sub3(l, p), a)); p = lerp3(p, l, 0.1 * t);
    }
    // interiores: a câmera fica dentro das paredes
    if (set.bounds && !s.cam) {
      const b = set.bounds;
      p = [Math.min(O[0] + b.x1 - 0.5, Math.max(O[0] + b.x0 + 0.5, p[0])), p[1], Math.min(O[2] + b.z1 - 0.5, Math.max(O[2] + b.z0 + 0.5, p[2]))];
    }
    p[1] = Math.max(set.minY ?? 0.8, p[1]);
    // soco / tremor no começo da tomada
    if (s.tremor) {
      const d = f - s.a;
      if (d >= 0 && d < 9) { const kk = (d % 2 ? -1 : 1) * (1 - d / 9) * 0.25; l = add3(l, [kk, kk * 0.6, 0]); roll = kk * 0.05; fov -= (1 - d / 9) * 6; }
    }
    return { p, l, fov, roll };
  }
}

const blinkAt = (f: number, seed: number) => ((f + Math.floor(seed * 37)) % 67) < 3;
const rest = (c: Char) => {
  c.armL.rotation.set(0, 0, 0); c.armR.rotation.set(0, 0, 0); c.head.rotation.set(0, 0, 0); c.hips.rotation.set(0, 0, 0);
  c.hips.position.set(0, 0, 0); c.legL.rotation.set(0, 0, 0); c.legR.rotation.set(0, 0, 0); c.root.rotation.set(0, 0, 0);
};
const pose = (c: Char, p: string, f: number, i: number, sentado: boolean) => {
  const s = Math.sin(f * 0.25 + i);
  switch (p) {
    case "bracos_cima": case "comemora": c.armL.rotation.z = -2.6 + s * 0.15; c.armR.rotation.z = 2.6 - s * 0.15; break;
    case "grita": c.armL.rotation.z = -2.5; c.armR.rotation.z = 2.5; c.head.rotation.x = -0.15; break;
    case "aponta": c.armR.rotation.x = -1.55; break;
    case "aponta_cima": c.armR.rotation.z = 2.9; break;
    case "acena": c.armR.rotation.z = 2.5 + Math.sin(f * 0.45) * 0.35; break;
    case "pensando": c.armR.rotation.x = -2.3; c.armR.rotation.z = 0.35; c.head.rotation.z = 0.12; break;
    case "maos_rosto": case "chora": c.armL.rotation.x = -2.55; c.armR.rotation.x = -2.55; c.armL.rotation.z = -0.35; c.armR.rotation.z = 0.35; c.head.rotation.x = 0.12; break;
    case "bracos_cruzados": c.armL.rotation.x = -1.2; c.armR.rotation.x = -1.2; c.armL.rotation.z = 0.75; c.armR.rotation.z = -0.75; break;
    case "segura": c.armR.rotation.x = -1.2; c.armL.rotation.x = -1.2; break;
    case "abraco": c.armL.rotation.x = -1.45; c.armR.rotation.x = -1.45; c.armL.rotation.z = 0.45; c.armR.rotation.z = -0.45; break;
    case "ombros": c.armL.rotation.z = -0.55; c.armR.rotation.z = 0.55; c.head.rotation.z = 0.15; break;
    case "celular": c.armR.rotation.x = -1.35; c.armR.rotation.z = -0.25; c.head.rotation.x = 0.38; break;
    case "olha_cima": c.head.rotation.x = -0.5; break;
    case "olha_baixo": c.head.rotation.x = 0.4; break;
    case "treme": c.hips.position.x = ((f % 2) ? 0.05 : -0.05); c.armL.rotation.z = -0.2; c.armR.rotation.z = 0.2; break;
    case "pula": c.hips.position.y += Math.abs(Math.sin(f * 0.22 + i)) * 1.4; c.armL.rotation.z = -2.4; c.armR.rotation.z = 2.4; break;
    case "danca": c.hips.rotation.y = Math.sin(f * 0.3) * 0.4; c.armL.rotation.z = -1.4 - s * 0.9; c.armR.rotation.z = 1.4 - s * 0.9; break;
    case "deitado": c.root.rotation.x = -Math.PI / 2; c.root.position.y += 0.6; break;
    case "anda": case "corre": {
      const sp = p === "corre" ? 0.5 : 0.28, am = p === "corre" ? 0.95 : 0.5, w = Math.sin(f * sp + i);
      if (!sentado) { c.legL.rotation.x = w * am; c.legR.rotation.x = -w * am; c.hips.position.y += Math.abs(Math.cos(f * sp + i)) * (p === "corre" ? 0.25 : 0.1); }
      c.armL.rotation.x = -w * am * 0.8; c.armR.rotation.x = w * am * 0.8; break;
    }
    default: break;
  }
};
