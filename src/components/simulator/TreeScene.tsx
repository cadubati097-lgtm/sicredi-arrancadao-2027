import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { Suspense, memo, useEffect, useRef, useState } from "react";
import { CanvasTexture, Color, OrthographicCamera, SRGBColorSpace, TextureLoader } from "three";

import eventLogo from "@/assets/sicredi-event-logo.png.asset.json";
import trackImage from "@/assets/sicredi-feather-outside.jpg.asset.json";
import type { TreeLights } from "@/lib/tree";

type Palette = Record<string, string>;

const SCENE_TOKENS = [
  "scene-background",
  "scene-metal",
  "scene-dark",
  "scene-off",
  "scene-white",
  "scene-floor",
  "scene-amber",
  "scene-green",
  "scene-red",
];

// three.js cannot parse oklch, so resolve the design tokens to rgb through a canvas.
function readPalette(): Palette {
  const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!ctx) return {};
  const styles = getComputedStyle(document.documentElement);
  return Object.fromEntries(
    SCENE_TOKENS.map((name) => {
      ctx.fillStyle = styles.getPropertyValue(`--${name}`).trim();
      ctx.fillRect(0, 0, 1, 1);
      const px = ctx.getImageData(0, 0, 1, 1).data;
      return [name, `rgb(${px[0]},${px[1]},${px[2]})`];
    }),
  );
}

interface BulbProps {
  x: number;
  y: number;
  on: boolean;
  color: string;
  palette: Palette;
  small?: boolean;
}

function Bulb({ x, y, on, color, palette, small = false }: BulbProps) {
  const r = small ? 0.08 : 0.21;
  const dark = palette["scene-dark"] ?? "";
  return (
    <group position={[x, y, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[r + 0.055, r + 0.055, 0.19, 40]} />
        <meshStandardMaterial color={dark} roughness={0.65} />
      </mesh>
      <mesh position={[0, 0, 0.12]} scale={[1, 1, 0.35]}>
        <sphereGeometry args={[r, 40, 20]} />
        <meshStandardMaterial
          color={on ? color : new Color(color).multiplyScalar(0.16)}
          emissive={color}
          emissiveIntensity={on ? 0.6 : 0}
          toneMapped={false}
          roughness={0.22}
          metalness={0.12}
        />
      </mesh>
      <mesh position={[0, 0, 0.13]}>
        <torusGeometry args={[r + 0.014, 0.018, 8, 48]} />
        <meshStandardMaterial color={dark} metalness={0.7} roughness={0.22} />
      </mesh>
      <mesh position={[0, r + 0.035, -0.025]}>
        <boxGeometry args={[r * 2.25, 0.028, 0.27]} />
        <meshStandardMaterial color={dark} metalness={0.65} roughness={0.3} />
      </mesh>
    </group>
  );
}

function ReadySignal({ onReady }: { onReady: () => void }) {
  const done = useRef(false);
  useFrame(() => {
    if (!done.current) {
      done.current = true;
      onReady();
    }
  });
  return null;
}

const SIGN_FONT = "700 260px Barlow";
const LABEL_FONT = "700 26px Barlow";

/** Canvas artwork as a texture that stays sharp at any zoom, with or without antialiasing. */
function useArtwork(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  deps: unknown[],
) {
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  const [texture, setTexture] = useState<CanvasTexture | null>(null);
  useEffect(() => {
    let cancelled = false;
    let tex: CanvasTexture | null = null;
    const paint = () => {
      if (cancelled) return;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.imageSmoothingQuality = "high";
      draw(ctx);
      tex = new CanvasTexture(canvas);
      tex.colorSpace = SRGBColorSpace;
      tex.anisotropy = gl.capabilities.getMaxAnisotropy();
      setTexture(tex);
      invalidate();
    };
    // Lettering waits for the web font so it is never drawn in a fallback face.
    Promise.all([document.fonts.load(SIGN_FONT), document.fonts.load(LABEL_FONT)]).then(
      paint,
      paint,
    );
    return () => {
      cancelled = true;
      tex?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, invalidate, width, height, ...deps]);
  return texture;
}

function Sign({ palette }: { palette: Palette }) {
  const logo = useLoader(TextureLoader, eventLogo.url);
  const texture = useArtwork(
    2048,
    768,
    (ctx) => {
      ctx.fillStyle = palette["scene-white"] ?? "";
      ctx.fillRect(0, 0, 2048, 768);
      ctx.drawImage(logo.image as CanvasImageSource, 424, 16, 1200, 400);
      ctx.fillStyle = palette["scene-dark"] ?? "";
      ctx.font = `${SIGN_FONT}, Arial, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillText("Arrancadão 2027", 1024, 712, 1940);
    },
    [logo, palette],
  );
  const dark = palette["scene-dark"] ?? "";
  return (
    <group>
      {[-0.55, 0.55].map((x) => (
        <mesh key={x} position={[x, 4.26, -0.07]}>
          <boxGeometry args={[0.065, 0.4, 0.1]} />
          <meshStandardMaterial color={dark} metalness={0.7} />
        </mesh>
      ))}
      <mesh position={[0, 4.55, -0.03]}>
        <boxGeometry args={[1.86, 0.72, 0.12]} />
        <meshStandardMaterial color={dark} metalness={0.5} />
      </mesh>
      {texture && (
        <mesh position={[0, 4.55, 0.04]}>
          <planeGeometry args={[1.78, 0.65]} />
          <meshBasicMaterial map={texture} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

// Tree artwork layout, in the same 360x810 units the bulbs are placed with.
const TREE_W = 360;
const TREE_H = 810;
const SMALL_X = [49, 96, 246, 294];
const SMALL_Y = [69, 183];
const BIG_X = [50, 310];
const BIG_Y = [270, 396, 520, 645, 766];

function drawTree(ctx: CanvasRenderingContext2D, scale: number, palette: Palette) {
  const dark = palette["scene-dark"] ?? "";
  const metal = palette["scene-metal"] ?? "";
  const off = palette["scene-off"] ?? "";
  const white = palette["scene-white"] ?? "";
  ctx.scale(scale, scale);

  // Post, lit down the middle.
  const post = ctx.createLinearGradient(135, 0, 215, 0);
  post.addColorStop(0, dark);
  post.addColorStop(0.5, off);
  post.addColorStop(1, dark);
  ctx.fillStyle = post;
  ctx.fillRect(135, 200, 80, TREE_H - 200);

  // Arms and lamp housings.
  for (const y of BIG_Y) {
    ctx.fillStyle = dark;
    ctx.fillRect(50, y - 20, 260, 40);
    ctx.fillStyle = metal;
    for (const x of [97, 216]) {
      ctx.beginPath();
      ctx.roundRect(x, y + 11, 47, 6, 3);
      ctx.fill();
    }
    ctx.fillStyle = dark;
    for (const x of BIG_X) {
      ctx.beginPath();
      ctx.arc(x, y, 48, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Stage box.
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.roundRect(8, 5, 344, 213, 6);
  ctx.fill();
  ctx.fillStyle = metal;
  ctx.beginPath();
  ctx.roundRect(26, 209, 308, 5, 2.5);
  ctx.fill();
  ctx.fillStyle = off;
  for (const y of SMALL_Y) {
    for (const x of SMALL_X) {
      ctx.beginPath();
      ctx.arc(x, y, 19, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = white;
  ctx.font = `${LABEL_FONT}, Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("PRE-STAGE", 180, 31);
  ctx.fillText("STAGE", 180, 124);
}

function Tree({
  lights,
  palette,
  lowEnd,
}: {
  lights: TreeLights;
  palette: Palette;
  lowEnd: boolean;
}) {
  const scale = lowEnd ? 2 : 4;
  const tree = useArtwork(
    TREE_W * scale,
    TREE_H * scale,
    (ctx) => drawTree(ctx, scale, palette),
    [palette, scale],
  );
  const px = (v: number) => (v / TREE_W - 0.5) * 1.78;
  const py = (v: number) => 4.25 - (v / TREE_H) * 4;
  const amber = palette["scene-amber"] ?? "";
  return (
    <group>
      <Sign palette={palette} />
      {tree && (
        <mesh position={[0, 2.25, -0.02]}>
          <planeGeometry args={[1.78, 4]} />
          <meshBasicMaterial map={tree} transparent toneMapped={false} />
        </mesh>
      )}
      <mesh position={[0, 0.14, -0.06]}>
        <boxGeometry args={[1.15, 0.2, 0.65]} />
        <meshStandardMaterial
          color={palette["scene-dark"] ?? ""}
          metalness={0.75}
          roughness={0.4}
        />
      </mesh>
      {SMALL_X.map((x) => (
        <group key={x}>
          <Bulb
            x={px(x)}
            y={py(SMALL_Y[0] ?? 0)}
            on={lights.preStaged}
            color={amber}
            palette={palette}
            small
          />
          <Bulb
            x={px(x)}
            y={py(SMALL_Y[1] ?? 0)}
            on={lights.staged}
            color={amber}
            palette={palette}
            small
          />
        </group>
      ))}
      {BIG_X.map((x) => (
        <group key={x}>
          {BIG_Y.slice(0, 3).map((y, i) => (
            <Bulb
              key={y}
              x={px(x)}
              y={py(y)}
              on={lights.amber[i] ?? false}
              color={amber}
              palette={palette}
            />
          ))}
          <Bulb
            x={px(x)}
            y={py(BIG_Y[3] ?? 0)}
            on={lights.green}
            color={palette["scene-green"] ?? ""}
            palette={palette}
          />
          <Bulb
            x={px(x)}
            y={py(BIG_Y[4] ?? 0)}
            on={lights.red}
            color={palette["scene-red"] ?? ""}
            palette={palette}
          />
        </group>
      ))}
    </group>
  );
}

function FitCamera() {
  const { camera, size } = useThree();
  useEffect(() => {
    if (camera instanceof OrthographicCamera) {
      camera.zoom = Math.min(size.width / (size.width < 600 ? 5.5 : 3.5), size.height / 5.7);
      camera.updateProjectionMatrix();
    }
    camera.position.set(0, 2.4, 10);
    camera.lookAt(0, 2.4, 0);
  }, [camera, size]);
  return null;
}

// Weak phones skip antialiasing; drawing on demand leaves room for a sharper pixel ratio.
function isLowEndDevice() {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4;
}

// The scene only changes when a bulb does, so it draws on demand instead of every frame.
export const TreeScene = memo(TreeSceneInner, (a, b) => {
  const x = a.lights;
  const y = b.lights;
  return (
    x.preStaged === y.preStaged &&
    x.staged === y.staged &&
    x.green === y.green &&
    x.red === y.red &&
    x.amber.join() === y.amber.join()
  );
});

function TreeSceneInner({ lights }: { lights: TreeLights }) {
  const [palette, setPalette] = useState<Palette | null>(null);
  const [ready, setReady] = useState(false);
  const [lowEnd, setLowEnd] = useState(false);
  useEffect(() => {
    setLowEnd(isLowEndDevice());
    setPalette(readPalette());
  }, []);
  return (
    <div className="scene-canvas" data-scene-ready={ready ? "true" : undefined}>
      <img
        className="track-background"
        src={trackImage.url}
        alt="Pista com bandeiras curvas Sicredi e hastes do lado externo das muretas"
        fetchPriority="high"
      />
      {palette && (
        <Canvas
          orthographic
          frameloop="demand"
          gl={{ alpha: true, antialias: !lowEnd, powerPreference: "high-performance" }}
          dpr={lowEnd ? [1, 1.5] : [1, 2.5]}
          camera={{ position: [0, 1.95, 10], zoom: 90 }}
        >
          <ambientLight intensity={0.8} />
          <directionalLight position={[-3, 6, 4]} intensity={2.5} />
          <Environment resolution={64}>
            <Lightformer intensity={3} position={[0, 5, 3]} scale={[10, 10, 1]} />
            <Lightformer
              intensity={2}
              position={[-4, 2, 0]}
              rotation-y={Math.PI / 2}
              scale={[5, 8, 1]}
            />
          </Environment>
          <FitCamera />
          <Suspense fallback={null}>
            <Tree lights={lights} palette={palette} lowEnd={lowEnd} />
            <ReadySignal onReady={() => setReady(true)} />
          </Suspense>
        </Canvas>
      )}
    </div>
  );
}
