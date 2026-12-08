import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { Suspense, memo, useEffect, useRef, useState } from "react";
import { CanvasTexture, Color, OrthographicCamera, SRGBColorSpace, TextureLoader } from "three";

import eventLogo from "@/assets/sicredi-event-logo.png.asset.json";
import trackImage from "@/assets/sicredi-feather-outside.jpg.asset.json";
import treeImage from "@/assets/sicredi-tree.png.asset.json";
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
        <cylinderGeometry args={[r + 0.055, r + 0.055, 0.19, 20]} />
        <meshStandardMaterial color={dark} roughness={0.65} />
      </mesh>
      <mesh position={[0, 0, 0.12]} scale={[1, 1, 0.35]}>
        <sphereGeometry args={[r, 20, 12]} />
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
        <torusGeometry args={[r + 0.014, 0.018, 6, 24]} />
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

function Sign({ palette }: { palette: Palette }) {
  const logo = useLoader(TextureLoader, eventLogo.url);
  const [texture, setTexture] = useState<CanvasTexture | null>(null);
  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 384;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = palette["scene-white"] ?? "";
    ctx.fillRect(0, 0, 1024, 384);
    ctx.drawImage(logo.image as CanvasImageSource, 212, 8, 600, 200);
    ctx.fillStyle = palette["scene-dark"] ?? "";
    ctx.font = "bold 112px Arial";
    ctx.textAlign = "center";
    ctx.fillText("Arrancadão 2027", 512, 352);
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    setTexture(tex);
    return () => tex.dispose();
  }, [logo, palette]);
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

function Tree({ lights, palette }: { lights: TreeLights; palette: Palette }) {
  const tree = useLoader(TextureLoader, treeImage.url);
  // Bulb positions are pixel coordinates on the 360x810 tree artwork.
  const px = (v: number) => (v / 360 - 0.5) * 1.78;
  const py = (v: number) => 4.25 - (v / 810) * 4;
  const amber = palette["scene-amber"] ?? "";
  return (
    <group>
      <Sign palette={palette} />
      <mesh position={[0, 2.25, -0.02]}>
        <planeGeometry args={[1.78, 4]} />
        <meshBasicMaterial map={tree} transparent toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.14, -0.06]}>
        <boxGeometry args={[1.15, 0.2, 0.65]} />
        <meshStandardMaterial
          color={palette["scene-dark"] ?? ""}
          metalness={0.75}
          roughness={0.4}
        />
      </mesh>
      {[49, 96, 246, 294].map((x) => (
        <group key={x}>
          <Bulb x={px(x)} y={py(69)} on={lights.preStaged} color={amber} palette={palette} small />
          <Bulb x={px(x)} y={py(183)} on={lights.staged} color={amber} palette={palette} small />
        </group>
      ))}
      {[50, 310].map((x) => (
        <group key={x}>
          {[270, 396, 520].map((y, i) => (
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
            y={py(645)}
            on={lights.green}
            color={palette["scene-green"] ?? ""}
            palette={palette}
          />
          <Bulb
            x={px(x)}
            y={py(766)}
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

// Weak phones: fewer pixels and no antialiasing keep the tree responsive.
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
          dpr={lowEnd ? 1 : [1, 1.5]}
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
            <Tree lights={lights} palette={palette} />
            <ReadySignal onReady={() => setReady(true)} />
          </Suspense>
        </Canvas>
      )}
    </div>
  );
}
