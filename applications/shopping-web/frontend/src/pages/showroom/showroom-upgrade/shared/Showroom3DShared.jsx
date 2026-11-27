import React, { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Html, Image as DreiImage, RoundedBox } from "@react-three/drei";
import * as THREE from "three";

export function pickRoomProducts(products = [], categories = [], limit = 6) {
  const valid = Array.isArray(products) ? products : [];
  const filtered = categories.length
    ? valid.filter((p) => categories.includes(String(p.category || "").toLowerCase()))
    : valid;

  return filtered.slice(0, limit);
}

export function ProductImageCard({
  product,
  position = [0, 0, 0],
  index = 0,
  accent = "#c6a66b",
  width = 1.6,
  height = 1.9,
  rotationY = 0,
  onInspect
}) {
  const group = useRef();

  useFrame((state) => {
    if (!group.current) return;
    const t = state.clock.elapsedTime;
    group.current.position.y = position[1] + Math.sin(t * 0.65 + index) * 0.045;
    group.current.rotation.y = rotationY + Math.sin(t * 0.3 + index) * 0.025;
  });

  if (!product) return null;

  return (
    <group ref={group} position={position} rotation={[0, rotationY, 0]}>
      <RoundedBox args={[width + 0.13, height + 0.13, 0.13]} radius={0.055} smoothness={4}>
        <meshStandardMaterial color="#25282a" metalness={0.82} roughness={0.28} />
      </RoundedBox>

      <RoundedBox args={[width + 0.045, height + 0.045, 0.145]} radius={0.035} smoothness={4}>
        <meshStandardMaterial color={accent} metalness={0.78} roughness={0.3} />
      </RoundedBox>

      <mesh position={[0, 0, 0.083]}>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial color="#111315" />
      </mesh>

      {product.image && (
        <DreiImage
          url={product.image}
          position={[0, 0, 0.105]}
          scale={[width - 0.08, height - 0.08]}
          transparent
          toneMapped={false}
        />
      )}

      <mesh
        position={[0, 0, 0.18]}
        onClick={(event) => {
          event.stopPropagation();
          onInspect?.(product);
        }}
      >
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial transparent opacity={0} side={THREE.DoubleSide} />
      </mesh>

      <Html position={[0, -height / 2 - 0.22, 0.12]} center distanceFactor={10}>
        <div style={{
          color: "#f5ead5",
          background: "rgba(12,14,16,.88)",
          border: `1px solid ${accent}`,
          borderRadius: 5,
          padding: "5px 9px",
          whiteSpace: "nowrap",
          fontSize: 10,
          letterSpacing: ".5px",
          pointerEvents: "none"
        }}>
          {product.name || product.title || "Featured Product"}
        </div>
      </Html>
    </group>
  );
}

/* Room 2: solid circular disc with front and back surfaces */
export function CircularProductDisplay({
  product,
  position = [0, 0, 0],
  index = 0,
  onInspect
}) {
  const group = useRef();

  useFrame((state) => {
    if (!group.current) return;
    group.current.rotation.y += 0.0025;
    group.current.position.y = position[1] + Math.sin(state.clock.elapsedTime * 0.7 + index) * 0.045;
  });

  if (!product) return null;

  return (
    <group ref={group} position={position}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.92, 0.92, 0.24, 64]} />
        <meshStandardMaterial color="#a98750" metalness={0.88} roughness={0.22} />
      </mesh>

      <mesh position={[0, 0, 0.126]}>
        <circleGeometry args={[0.84, 64]} />
        <meshStandardMaterial color="#17191b" metalness={0.35} roughness={0.35} />
      </mesh>

      {product.image && (
        <DreiImage
          url={product.image}
          position={[0, 0, 0.145]}
          scale={[1.52, 1.52]}
          transparent
          toneMapped={false}
        />
      )}

      <mesh position={[0, 0, 0.16]} onClick={(e) => {
        e.stopPropagation();
        onInspect?.(product);
      }}>
        <circleGeometry args={[0.82, 64]} />
        <meshBasicMaterial transparent opacity={0} side={THREE.DoubleSide} />
      </mesh>

      <mesh position={[0, 0, -0.13]}>
        <circleGeometry args={[0.82, 64]} />
        <meshStandardMaterial color="#29251e" metalness={0.7} roughness={0.32} />
      </mesh>

      <mesh position={[0, 0, 0.17]}>
        <torusGeometry args={[0.86, 0.035, 12, 64]} />
        <meshStandardMaterial color="#e4c58a" metalness={0.9} roughness={0.2} />
      </mesh>

      <Html position={[0, -1.05, 0.12]} center distanceFactor={10}>
        <div style={{
          background: "rgba(17,16,14,.9)",
          color: "#f0d9ad",
          border: "1px solid #b9965c",
          padding: "5px 9px",
          borderRadius: 4,
          whiteSpace: "nowrap",
          fontSize: 10,
          pointerEvents: "none"
        }}>
          {product.name || product.title || "Gallery Selection"}
        </div>
      </Html>
    </group>
  );
}

/* Room 4: floating frame */
export function FloatingProductFrame({
  product,
  position = [0, 0, 0],
  index = 0,
  onInspect
}) {
  const group = useRef();

  useFrame((state) => {
    if (!group.current) return;
    group.current.position.y = position[1] + Math.sin(state.clock.elapsedTime * 0.8 + index) * 0.055;
    group.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.25 + index) * 0.045;
  });

  if (!product) return null;

  return (
    <group ref={group} position={position}>
      <RoundedBox args={[1.85, 2.15, 0.12]} radius={0.04}>
        <meshStandardMaterial color="#a67d4d" metalness={0.48} roughness={0.42} />
      </RoundedBox>

      <mesh position={[0, 0, 0.07]}>
        <planeGeometry args={[1.68, 1.98]} />
        <meshStandardMaterial color="#29251f" />
      </mesh>

      {product.image && (
        <DreiImage
          url={product.image}
          position={[0, 0, 0.09]}
          scale={[1.64, 1.94]}
          toneMapped={false}
        />
      )}

      <mesh position={[0, 0, 0.14]} onClick={(e) => {
        e.stopPropagation();
        onInspect?.(product);
      }}>
        <planeGeometry args={[1.65, 1.95]} />
        <meshBasicMaterial transparent opacity={0} side={THREE.DoubleSide} />
      </mesh>

      <mesh position={[0, -1.12, 0]}>
        <boxGeometry args={[1.35, 0.045, 0.28]} />
        <meshStandardMaterial color="#d3b88b" metalness={0.5} roughness={0.4} />
      </mesh>
    </group>
  );
}

/* Room 5: pyramid-inspired illuminated product frame */
export function PyramidProductDisplay({
  product,
  position = [0, 0, 0],
  index = 0,
  onInspect
}) {
  const group = useRef();

  useFrame((state) => {
    if (!group.current) return;
    group.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.25 + index) * 0.08;
    group.current.position.y = position[1] + Math.sin(state.clock.elapsedTime * 0.65 + index) * 0.035;
  });

  if (!product) return null;

  return (
    <group ref={group} position={position}>
      <mesh position={[0, 0, -0.16]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[1.2, 2.35, 4, 1, true]} />
        <meshStandardMaterial
          color="#19cde2"
          wireframe
          emissive="#087b9b"
          emissiveIntensity={0.65}
          metalness={0.8}
          roughness={0.2}
        />
      </mesh>

      <RoundedBox args={[1.58, 1.9, 0.12]} radius={0.045}>
        <meshStandardMaterial
          color="#14313c"
          metalness={0.8}
          roughness={0.22}
          emissive="#063b50"
          emissiveIntensity={0.35}
        />
      </RoundedBox>

      <mesh position={[0, 0, 0.07]}>
        <planeGeometry args={[1.43, 1.75]} />
        <meshStandardMaterial color="#07141d" />
      </mesh>

      {product.image && (
        <DreiImage
          url={product.image}
          position={[0, 0, 0.09]}
          scale={[1.4, 1.72]}
          toneMapped={false}
        />
      )}

      <mesh position={[0, 0, 0.14]} onClick={(e) => {
        e.stopPropagation();
        onInspect?.(product);
      }}>
        <planeGeometry args={[1.42, 1.72]} />
        <meshBasicMaterial transparent opacity={0} side={THREE.DoubleSide} />
      </mesh>

      <pointLight position={[0, 0, 0.5]} color="#27dfff" intensity={0.7} distance={3} />
    </group>
  );
}