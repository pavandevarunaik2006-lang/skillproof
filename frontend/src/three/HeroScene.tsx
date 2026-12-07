/**
 * Hero: a slowly rotating skill constellation. Claims arrive as particles, pass through the
 * "evidence" ring and settle on verified nodes. Loaded lazily after first paint (see
 * HeroBackdrop); never the only place information lives.
 *
 * Performance: one InstancedMesh for nodes, one for particles, one LineSegments for edges;
 * DPR capped at 2; quality steps down automatically via PerformanceMonitor.
 */
import { PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, DepthOfField, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { buildConstellation, seededRandom, type Vec3 } from "./constellation";
import { initialQuality, qualitySettings, stepQuality, type Quality } from "./webgl";

const CYAN = new THREE.Color("#22d3ee");
const VIOLET = new THREE.Color("#8b5cf6");
const CLAIM = new THREE.Color("#e8ecf8");
const DIM = new THREE.Color("#3b4670");

interface HeroSceneProps {
  /** False when off-screen or the tab is hidden: rendering stops completely. */
  active: boolean;
  /** Reduced motion: render one still frame, no animation. */
  still: boolean;
}

export default function HeroScene({ active, still }: HeroSceneProps) {
  const [quality, setQuality] = useState<Quality>(initialQuality);
  const settings = qualitySettings[quality];

  return (
    <Canvas
      dpr={settings.dpr}
      camera={{ position: [0, 0, 9], fov: 45, near: 0.1, far: 50 }}
      gl={{ antialias: false, alpha: true, powerPreference: "high-performance" }}
      frameloop={still ? "demand" : active ? "always" : "never"}
      aria-hidden="true"
    >
      <PerformanceMonitor
        onDecline={() => setQuality((q) => stepQuality(q, "down"))}
        onIncline={() => setQuality((q) => stepQuality(q, "up"))}
        flipflops={3}
        onFallback={() => setQuality("low")}
      />
      <Constellation particleCount={settings.particles} still={still} />
      {settings.bloom && settings.dof && (
        <EffectComposer multisampling={0}>
          <Bloom mipmapBlur intensity={1.15} luminanceThreshold={0.15} luminanceSmoothing={0.3} />
          <DepthOfField focusDistance={0.02} focalLength={0.06} bokehScale={2.2} />
          <Vignette eskil={false} offset={0.2} darkness={0.75} />
        </EffectComposer>
      )}
      {settings.bloom && !settings.dof && (
        <EffectComposer multisampling={0}>
          <Bloom mipmapBlur intensity={1.15} luminanceThreshold={0.15} luminanceSmoothing={0.3} />
          <Vignette eskil={false} offset={0.2} darkness={0.75} />
        </EffectComposer>
      )}
    </Canvas>
  );
}

function Constellation({ particleCount, still }: { particleCount: number; still: boolean }) {
  const layout = useMemo(() => buildConstellation(48, 3, 2), []);
  const group = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const pointer = useRef(new THREE.Vector2());
  const { camera } = useThree();

  useFrame((state, delta) => {
    if (still) return;
    const dt = Math.min(delta, 0.05);
    pointer.current.lerp(state.pointer, 0.05);
    if (group.current) {
      group.current.rotation.y += dt * 0.06;
      group.current.rotation.x = THREE.MathUtils.lerp(group.current.rotation.x, pointer.current.y * 0.12, 0.05);
    }
    if (ring.current) ring.current.rotation.z += dt * 0.25;
    // Parallax: the camera drifts a little toward the pointer.
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, pointer.current.x * 0.6, 0.04);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, pointer.current.y * 0.4, 0.04);
    camera.lookAt(0, 0, 0);
  });

  return (
    <>
      <group ref={group}>
        <Nodes nodes={layout.nodes} verified={layout.verified} pointer={pointer} still={still} />
        <Edges nodes={layout.nodes} edges={layout.edges} />
        <ClaimParticles count={particleCount} targets={layout.nodes} still={still} />
      </group>
      <mesh ref={ring} rotation={[Math.PI / 2.4, 0, 0]}>
        <torusGeometry args={[1.25, 0.012, 12, 160]} />
        <meshBasicMaterial color={VIOLET} toneMapped={false} />
      </mesh>
      <mesh rotation={[Math.PI / 2.4, 0, 0]}>
        <torusGeometry args={[1.25, 0.06, 12, 160]} />
        <meshBasicMaterial color={VIOLET} transparent opacity={0.12} toneMapped={false} depthWrite={false} />
      </mesh>
    </>
  );
}

function Nodes({ nodes, verified, pointer, still }: { nodes: Vec3[]; verified: boolean[]; pointer: RefObject<THREE.Vector2>; still: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useLayoutEffect(() => {
    if (!mesh.current) return;
    nodes.forEach((_, i) => {
      // Verified nodes glow (values above 1 feed the bloom pass); claim-only nodes stay dim.
      const c = verified[i] ? CYAN.clone().lerp(VIOLET, (i % 7) / 7).multiplyScalar(1.6) : DIM;
      mesh.current!.setColorAt(i, c);
    });
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  }, [nodes, verified]);

  useFrame((state) => {
    if (!mesh.current) return;
    const t = still ? 0 : state.clock.elapsedTime;
    const px = pointer.current.x * 4.5;
    const py = pointer.current.y * 2.8;
    nodes.forEach(([x, y, z], i) => {
      // Gentle attraction toward the pointer for nearby nodes.
      const dx = px - x;
      const dy = py - y;
      const pull = still ? 0 : Math.max(0, 1 - Math.hypot(dx, dy) / 2.2) * 0.25;
      dummy.position.set(x + dx * pull, y + dy * pull, z);
      const pulse = 1 + Math.sin(t * 1.6 + i) * 0.12;
      dummy.scale.setScalar((verified[i] ? 1.25 : 0.8) * pulse);
      dummy.updateMatrix();
      mesh.current!.setMatrixAt(i, dummy.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, nodes.length]} frustumCulled={false}>
      <icosahedronGeometry args={[0.065, 2]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

function Edges({ nodes, edges }: { nodes: Vec3[]; edges: Array<[number, number]> }) {
  const geometry = useMemo(() => {
    const positions = new Float32Array(edges.length * 6);
    const colors = new Float32Array(edges.length * 6);
    edges.forEach(([a, b], i) => {
      positions.set([...nodes[a], ...nodes[b]], i * 6);
      CYAN.toArray(colors, i * 6);
      VIOLET.toArray(colors, i * 6 + 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g;
  }, [nodes, edges]);

  return (
    <lineSegments geometry={geometry}>
      <lineBasicMaterial vertexColors transparent opacity={0.32} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </lineSegments>
  );
}

/** Particles fly in from far away, pass through the ring at the centre, then settle on a node. */
function ClaimParticles({ count, targets, still }: { count: number; targets: Vec3[]; still: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);
  const paths = useMemo(() => {
    const rand = seededRandom(99);
    return Array.from({ length: count }, () => {
      const angle = rand() * Math.PI * 2;
      const start = new THREE.Vector3(Math.cos(angle) * 9, (rand() - 0.5) * 6, Math.sin(angle) * 9 - 2);
      const gate = new THREE.Vector3(Math.cos(angle) * 1.1, 0, Math.sin(angle) * 0.35);
      const target = new THREE.Vector3(...targets[Math.floor(rand() * targets.length)]);
      return { start, gate, target, speed: 0.05 + rand() * 0.07, offset: rand() };
    });
  }, [count, targets]);
  const point = useMemo(() => new THREE.Vector3(), []);

  useFrame((state) => {
    if (!mesh.current) return;
    const t = still ? 0.37 : state.clock.elapsedTime;
    paths.forEach((p, i) => {
      const life = (p.offset + t * p.speed) % 1;
      if (life < 0.55) {
        const k = easeInOut(life / 0.55);
        point.lerpVectors(p.start, p.gate, k);
        color.copy(CLAIM);
      } else {
        const k = easeInOut((life - 0.55) / 0.45);
        point.lerpVectors(p.gate, p.target, k);
        color.copy(CLAIM).lerp(CYAN, Math.min(1, k * 1.5)).multiplyScalar(1.4);
      }
      // Fade in at the start and shrink as it settles into the node.
      const size = Math.min(1, life * 8) * (life > 0.9 ? (1 - life) * 10 : 1);
      dummy.position.copy(point);
      dummy.scale.setScalar(Math.max(0.0001, size));
      dummy.updateMatrix();
      mesh.current!.setMatrixAt(i, dummy.matrix);
      mesh.current!.setColorAt(i, color);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, count]} frustumCulled={false}>
      <sphereGeometry args={[0.022, 8, 8]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

function easeInOut(x: number): number {
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
}
