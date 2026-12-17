// Composição 9:16: mundo three.js posado pelo Engine + flash + textos na tela (poucos, >= 20 s entre eles).
import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { Engine, PLANO, W, FPS } from "./engine";

// sombra suave barata: o PCF de 17 amostras vira 4 amostras com mistura bilinear (borda macia de 1 texel).
// No render por software (swangle) isso corta boa parte do custo da sombra.
{
  const SC = THREE.ShaderChunk as unknown as Record<string, string>, src = SC.shadowmap_pars_fragment;
  const a = src.indexOf("#if defined( SHADOWMAP_TYPE_PCF )"), b = src.indexOf("#elif defined( SHADOWMAP_TYPE_PCF_SOFT )");
  if (a > 0 && b > a) SC.shadowmap_pars_fragment = src.slice(0, a) + `#if defined( SHADOWMAP_TYPE_PCF )
      vec2 texelSize = vec2( 1.0 ) / shadowMapSize; vec2 sp = shadowCoord.xy * shadowMapSize - 0.5; vec2 sf = fract( sp ); vec2 suv = ( floor( sp ) + 0.5 ) * texelSize;
      float s00 = texture2DCompare( shadowMap, suv, shadowCoord.z ), s10 = texture2DCompare( shadowMap, suv + vec2( texelSize.x, 0.0 ), shadowCoord.z );
      float s01 = texture2DCompare( shadowMap, suv + vec2( 0.0, texelSize.y ), shadowCoord.z ), s11 = texture2DCompare( shadowMap, suv + texelSize, shadowCoord.z );
      shadow = mix( mix( s00, s10, sf.x ), mix( s01, s11, sf.x ), sf.y );
    ` + src.slice(b);
}

const Inner: React.FC = () => {
  const f = useCurrentFrame();
  const { camera, scene, gl } = useThree();
  const eng = useMemo(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.0; gl.outputColorSpace = THREE.SRGBColorSpace;
    gl.shadowMap.type = THREE.PCFShadowMap; // PCF trocado por 4 amostras bilineares (abaixo)
    return new Engine();
  }, [gl, scene]);
  eng.update(f, camera as THREE.PerspectiveCamera, scene);
  return <primitive object={eng.root} dispose={null} />;
};

// textos na tela: aplica a regra dos 20 s mesmo se o plano errar
const TEXTOS = (() => {
  const out: { a: number; b: number; t: string; cor: string }[] = [];
  let last = -1e9;
  for (const x of [...(PLANO.textos ?? [])].sort((a, b) => a.palavra - b.palavra)) {
    const a = W(x.palavra);
    if (a - last < 20 * FPS) continue;
    out.push({ a, b: a + Math.round((x.dur ?? 2.4) * FPS), t: x.texto.toUpperCase(), cor: x.cor ?? "#ffe14d" });
    last = a;
  }
  return out;
})();
const FLASHES = (PLANO.tomadas ?? []).filter((t) => t.flash).map((t) => Math.max(0, W(t.palavra) - 2));

export const Video: React.FC = () => {
  const f = useCurrentFrame();
  let flash = 0;
  for (const a of FLASHES) if (f >= a && f < a + 4) flash = [0.9, 0.6, 0.35, 0.12][f - a];
  const tx = TEXTOS.find((x) => f >= x.a && f < x.b);
  let st: React.CSSProperties = {};
  if (tx) {
    const t = f - tx.a, rem = tx.b - f;
    const s = t < 3 ? 0.5 + (0.65 * t) / 3 : t < 6 ? 1.15 - (0.15 * (t - 3)) / 3 : 1;
    st = { transform: `scale(${s}) rotate(-2deg)`, opacity: rem < 5 ? rem / 5 : 1 };
  }
  return (
    <AbsoluteFill style={{ background: "#b8d0ec" }}>
      <ThreeCanvas width={1080} height={1920} shadows gl={{ antialias: true, preserveDrawingBuffer: true }} camera={{ fov: 50, near: 0.2, far: 1500 }}>
        <Inner />
      </ThreeCanvas>
      {flash > 0 && <AbsoluteFill style={{ background: "#ffffff", opacity: flash }} />}
      {tx && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-start", paddingTop: 1920 * 0.68 }}>
          <div style={{ ...st, maxWidth: 900, textAlign: "center", fontFamily: '"DejaVu Sans", Arial, sans-serif', fontWeight: 900, fontSize: tx.t.length > 18 ? 78 : 96, lineHeight: 1.08,
            color: tx.cor, WebkitTextStroke: "14px #0b0a0c", paintOrder: "stroke fill", textShadow: "0 10px 0 #0b0a0c", letterSpacing: 1 }}>{tx.t}</div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
