import React from "react";
import * as THREE from "three";
import {
  ProductImageCard,
  pickRoomProducts
} from "../shared/Showroom3DShared.jsx";

const ROOM = {
  width: 28.65,
  depth: 24.65,
  wallHeight: 16,
  floorY: 0,
  backZ: -14.95,
  frontZ: 9.3,
  leftX: -16.95,
  rightX: 11.3
};

const GOLD = "#c6a36a";
const GOLD_LIGHT = "#ead5a7";
const IVORY = "#eee7d9";
const MARBLE = "#d8d0c2";
const DARK = "#282522";
const WARM = "#fff0d2";

function MarbleFloor() {
  const tileLines = [];

  for (let x = -15; x <= 9; x += 3) {
    tileLines.push(
      <mesh key={`fx-${x}`} position={[x, 0.018, -2.825]}>
        <boxGeometry args={[0.025, 0.012, 24.35]} />
        <meshStandardMaterial color="#b8a98f" roughness={0.42} />
      </mesh>
    );
  }

  for (let z = -14; z <= 10; z += 3) {
    tileLines.push(
      <mesh key={`fz-${z}`} position={[-2.825, 0.019, z]}>
        <boxGeometry args={[28.35, 0.012, 0.025]} />
        <meshStandardMaterial color="#b8a98f" roughness={0.42} />
      </mesh>
    );
  }

  return (
    <group>
      <mesh receiveShadow position={[-2.825, -0.12, -2.825]}>
        <boxGeometry args={[28.65, 0.24, 24.65]} />
        <meshStandardMaterial
          color={MARBLE}
          roughness={0.28}
          metalness={0.04}
        />
      </mesh>

      <mesh position={[-2.825, 0.015, -2.825]}>
        <boxGeometry args={[28.25, 0.025, 24.25]} />
        <meshStandardMaterial color="#e8e0d2" roughness={0.25} />
      </mesh>

      {tileLines}

      <mesh position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.05, 3.18, 96]} />
        <meshStandardMaterial
          color={GOLD}
          metalness={0.8}
          roughness={0.25}
        />
      </mesh>

      <mesh position={[0, 0.038, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.55, 2.62, 96]} />
        <meshStandardMaterial color="#b8a17c" metalness={0.55} />
      </mesh>

      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[2.52, 96]} />
        <meshStandardMaterial color="#d7cdbb" roughness={0.32} />
      </mesh>

      <mesh position={[0, 0.055, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.85, 1.9, 96]} />
        <meshStandardMaterial color={GOLD_LIGHT} metalness={0.8} />
      </mesh>

      {Array.from({ length: 8 }, (_, i) => (
        <mesh
          key={`medallion-${i}`}
          position={[
            Math.cos((i * Math.PI) / 4) * 2.12,
            0.06,
            Math.sin((i * Math.PI) / 4) * 2.12
          ]}
          rotation={[-Math.PI / 2, 0, (i * Math.PI) / 4]}
        >
          <planeGeometry args={[0.38, 0.045]} />
          <meshStandardMaterial color={GOLD} metalness={0.75} />
        </mesh>
      ))}

      <mesh position={[0, 0.045, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[8.85, 9.0, 96]} />
        <meshStandardMaterial color={GOLD} metalness={0.8} />
      </mesh>
    </group>
  );
}

function WallPanel({ position, size, color = IVORY }) {
  return (
    <mesh position={position} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial
        color={color}
        roughness={0.68}
        metalness={0.025}
      />
    </mesh>
  );
}

function GoldStrip({ position, size, rotation = [0, 0, 0] }) {
  return (
    <mesh position={position} rotation={rotation}>
      <boxGeometry args={size} />
      <meshStandardMaterial
        color={GOLD}
        metalness={0.86}
        roughness={0.22}
      />
    </mesh>
  );
}

function FlutedColumn({ position }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.28, 0]} castShadow>
        <cylinderGeometry args={[0.78, 0.86, 0.56, 48]} />
        <meshStandardMaterial color="#b8a78d" roughness={0.32} />
      </mesh>

      <mesh position={[0, 0.62, 0]}>
        <cylinderGeometry args={[0.67, 0.75, 0.16, 48]} />
        <meshStandardMaterial color={GOLD} metalness={0.78} roughness={0.25} />
      </mesh>

      <mesh position={[0, 6.15, 0]} castShadow>
        <cylinderGeometry args={[0.48, 0.62, 11, 48]} />
        <meshStandardMaterial
          color="#e4d8c4"
          roughness={0.34}
          metalness={0.04}
        />
      </mesh>

      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return (
          <mesh
            key={i}
            position={[
              Math.cos(a) * 0.49,
              6.15,
              Math.sin(a) * 0.49
            ]}
          >
            <boxGeometry args={[0.035, 10.6, 0.035]} />
            <meshStandardMaterial color="#c8b89e" roughness={0.4} />
          </mesh>
        );
      })}

      <mesh position={[0, 11.72, 0]} castShadow>
        <cylinderGeometry args={[0.67, 0.58, 0.32, 48]} />
        <meshStandardMaterial color={GOLD} metalness={0.72} roughness={0.28} />
      </mesh>

      <mesh position={[0, 12.02, 0]}>
        <cylinderGeometry args={[0.88, 0.72, 0.28, 48]} />
        <meshStandardMaterial color="#e4d6bd" roughness={0.35} />
      </mesh>

      <mesh position={[0, 12.22, 0]}>
        <cylinderGeometry args={[0.98, 0.88, 0.14, 48]} />
        <meshStandardMaterial color={GOLD} metalness={0.8} roughness={0.22} />
      </mesh>

      <mesh position={[0, 12.42, 0]}>
        <cylinderGeometry args={[0.76, 0.88, 0.28, 48]} />
        <meshStandardMaterial color="#e7ddcc" roughness={0.35} />
      </mesh>
    </group>
  );
}

function RearNiche({ x, index }) {
  return (
    <group position={[x, 0, ROOM.backZ + 0.12]}>
      <mesh position={[0, 5.25, 0]}>
        <boxGeometry args={[3.35, 7.2, 0.22]} />
        <meshStandardMaterial color="#d3c6b1" roughness={0.55} />
      </mesh>

      <mesh position={[0, 5.25, 0.13]}>
        <boxGeometry args={[3.08, 6.9, 0.035]} />
        <meshStandardMaterial color="#b9a98f" roughness={0.42} />
      </mesh>

      <mesh position={[0, 5.25, 0.18]}>
        <boxGeometry args={[2.88, 6.7, 0.025]} />
        <meshStandardMaterial color="#e6dccb" roughness={0.48} />
      </mesh>

      <mesh position={[0, 8.82, 0.2]}>
        <torusGeometry args={[1.48, 0.065, 12, 64, Math.PI]} />
        <meshStandardMaterial color={GOLD} metalness={0.84} roughness={0.2} />
      </mesh>

      <GoldStrip position={[-1.53, 5.15, 0.22]} size={[0.075, 7.2, 0.08]} />
      <GoldStrip position={[1.53, 5.15, 0.22]} size={[0.075, 7.2, 0.08]} />
      <GoldStrip position={[0, 1.58, 0.22]} size={[3.12, 0.075, 0.08]} />

      <mesh position={[0, 1.95, 0.26]}>
        <boxGeometry args={[2.8, 0.09, 0.34]} />
        <meshStandardMaterial color={GOLD} metalness={0.7} roughness={0.28} />
      </mesh>

      <pointLight
        position={[0, 8.1, 0.7]}
        color="#ffe4b2"
        intensity={0.65}
        distance={5}
      />
    </group>
  );
}

function GlassCabinet({ z }) {
  return (
    <group position={[ROOM.leftX + 0.12, 0, z]} rotation={[0, Math.PI / 2, 0]}>
      <mesh position={[0, 4.2, 0]}>
        <boxGeometry args={[3.25, 7.7, 0.55]} />
        <meshStandardMaterial
          color="#d8cbb8"
          roughness={0.35}
          metalness={0.12}
        />
      </mesh>

      <mesh position={[0, 4.2, 0.3]}>
        <boxGeometry args={[2.95, 7.35, 0.035]} />
        <meshStandardMaterial
          color="#c4b49b"
          roughness={0.25}
          metalness={0.08}
        />
      </mesh>

      {[2.4, 4.3, 6.2].map((y) => (
        <group key={y}>
          <mesh position={[0, y, 0.48]}>
            <boxGeometry args={[2.8, 0.08, 0.55]} />
            <meshStandardMaterial color={GOLD} metalness={0.8} />
          </mesh>
          <mesh position={[0, y + 0.08, 0.3]}>
            <boxGeometry args={[2.7, 0.025, 0.35]} />
            <meshStandardMaterial
              color="#fff0d2"
              emissive="#8e6c36"
              emissiveIntensity={0.12}
            />
          </mesh>
        </group>
      ))}

      <mesh position={[-1.5, 4.2, 0.3]}>
        <boxGeometry args={[0.07, 7.4, 0.08]} />
        <meshStandardMaterial color={GOLD} metalness={0.85} />
      </mesh>

      <mesh position={[1.5, 4.2, 0.3]}>
        <boxGeometry args={[0.07, 7.4, 0.08]} />
        <meshStandardMaterial color={GOLD} metalness={0.85} />
      </mesh>

      <pointLight position={[0, 7.2, 0.8]} color="#ffe0a6" intensity={0.55} distance={4} />
      <pointLight position={[0, 2.3, 0.8]} color="#ffe0a6" intensity={0.35} distance={3} />
    </group>
  );
}

function RightDisplayPanel({ z }) {
  return (
    <group position={[ROOM.rightX - 0.12, 0, z]} rotation={[0, -Math.PI / 2, 0]}>
      <mesh position={[0, 5.2, 0]}>
        <boxGeometry args={[3.7, 8.1, 0.35]} />
        <meshStandardMaterial color="#d7c9b4" roughness={0.5} />
      </mesh>

      <mesh position={[0, 5.2, 0.2]}>
        <boxGeometry args={[3.35, 7.7, 0.06]} />
        <meshStandardMaterial color="#b9a98a" roughness={0.38} />
      </mesh>

      <mesh position={[0, 5.2, 0.25]}>
        <boxGeometry args={[3.1, 7.4, 0.035]} />
        <meshStandardMaterial color="#eee5d6" roughness={0.48} />
      </mesh>

      <GoldStrip position={[0, 9.05, 0.28]} size={[3.2, 0.065, 0.07]} />
      <GoldStrip position={[0, 1.35, 0.28]} size={[3.2, 0.065, 0.07]} />
      <GoldStrip position={[-1.6, 5.2, 0.28]} size={[0.065, 7.7, 0.07]} />
      <GoldStrip position={[1.6, 5.2, 0.28]} size={[0.065, 7.7, 0.07]} />

      <mesh position={[0, 9.5, 0.3]}>
        <boxGeometry args={[1.2, 0.08, 0.08]} />
        <meshStandardMaterial color={GOLD_LIGHT} metalness={0.8} />
      </mesh>

      <pointLight position={[0, 8.5, 0.8]} color="#ffe4b8" intensity={0.6} distance={4} />
    </group>
  );
}

function CentralIsland() {
  return (
    <group position={[0, 0, 0.25]}>
      <mesh position={[0, 0.52, 0]} castShadow receiveShadow>
        <boxGeometry args={[5.5, 1.04, 2.4]} />
        <meshStandardMaterial
          color="#e6ddcf"
          roughness={0.23}
          metalness={0.04}
        />
      </mesh>

      <mesh position={[0, 1.08, 0]}>
        <boxGeometry args={[5.65, 0.13, 2.55]} />
        <meshStandardMaterial color={GOLD} metalness={0.8} roughness={0.2} />
      </mesh>

      <mesh position={[0, 1.17, 0]}>
        <boxGeometry args={[5.48, 0.08, 2.38]} />
        <meshStandardMaterial color="#f0e8dc" roughness={0.2} />
      </mesh>

      {[-1.8, 0, 1.8].map((x, i) => (
        <group key={i} position={[x, 0, 0]}>
          <mesh position={[0, 1.42, 0]} castShadow>
            <cylinderGeometry args={[0.58, 0.7, 0.48, 48]} />
            <meshStandardMaterial color="#d2c2a8" roughness={0.28} />
          </mesh>

          <mesh position={[0, 1.69, 0]}>
            <cylinderGeometry args={[0.62, 0.58, 0.1, 48]} />
            <meshStandardMaterial color={GOLD} metalness={0.85} roughness={0.2} />
          </mesh>

          <mesh position={[0, 1.76, 0]}>
            <cylinderGeometry args={[0.55, 0.55, 0.06, 48]} />
            <meshStandardMaterial color="#f1e9db" roughness={0.22} />
          </mesh>

          <pointLight position={[0, 2.05, 0]} color="#ffe3ad" intensity={0.25} distance={2.5} />
        </group>
      ))}

      <GoldStrip position={[0, 0.55, 1.22]} size={[5.3, 0.045, 0.035]} />
      <GoldStrip position={[0, 0.55, -1.22]} size={[5.3, 0.045, 0.035]} />
    </group>
  );
}

function Chandelier() {
  return (
    <group position={[0, 13.8, 0]}>
      <mesh position={[0, 2.05, 0]}>
        <cylinderGeometry args={[0.48, 0.7, 0.2, 48]} />
        <meshStandardMaterial color={GOLD} metalness={0.9} roughness={0.18} />
      </mesh>

      <mesh position={[0, 1.7, 0]}>
        <cylinderGeometry args={[0.08, 0.08, 0.6, 24]} />
        <meshStandardMaterial color={GOLD_LIGHT} metalness={0.9} />
      </mesh>

      {[1.25, 0.55, -0.25, -1.05].map((y, i) => (
        <mesh key={i} position={[0, y, 0]}>
          <torusGeometry args={[1.65 - i * 0.2, 0.055, 12, 72]} />
          <meshStandardMaterial
            color={GOLD_LIGHT}
            metalness={0.92}
            roughness={0.14}
            emissive="#8a672e"
            emissiveIntensity={0.12}
          />
        </mesh>
      ))}

      {Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        const r = 1.25;
        return (
          <group key={i}>
            <mesh
              position={[Math.cos(a) * r, 0.15, Math.sin(a) * r]}
              rotation={[0, -a, 0]}
            >
              <cylinderGeometry args={[0.025, 0.025, 2.3, 8]} />
              <meshStandardMaterial color={GOLD} metalness={0.9} />
            </mesh>

            <mesh
              position={[Math.cos(a) * 1.48, -1.75, Math.sin(a) * 1.48]}
              rotation={[0, 0, 0.12]}
            >
              <octahedronGeometry args={[0.2, 0]} />
              <meshPhysicalMaterial
                color="#fff7df"
                transmission={0.55}
                thickness={0.5}
                roughness={0.08}
                metalness={0.12}
                transparent
                opacity={0.88}
              />
            </mesh>
          </group>
        );
      })}

      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return (
          <mesh
            key={`outer-${i}`}
            position={[
              Math.cos(a) * 1.85,
              -0.85,
              Math.sin(a) * 1.85
            ]}
          >
            <octahedronGeometry args={[0.16, 0]} />
            <meshPhysicalMaterial
              color="#fff4d6"
              transmission={0.5}
              thickness={0.35}
              roughness={0.1}
              transparent
              opacity={0.9}
            />
          </mesh>
        );
      })}

      <pointLight position={[0, -0.2, 0]} color="#ffe2a8" intensity={2.2} distance={10} />
      <pointLight position={[0, -2.0, 0]} color="#fff0d2" intensity={1.0} distance={7} />
    </group>
  );
}

function CeilingArchitecture() {
  return (
    <group>
      <mesh position={[-2.825, 15.75, -2.825]}>
        <boxGeometry args={[28.65, 0.5, 24.65]} />
        <meshStandardMaterial color="#e6dece" roughness={0.55} />
      </mesh>

      <mesh
        position={[0, 13.0, 0]}
        scale={[1, 0.55, 1]}
      >
        <sphereGeometry args={[5.7, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial
          color="#eee5d6"
          roughness={0.38}
          metalness={0.03}
          side={THREE.DoubleSide}
        />
      </mesh>

      <mesh position={[0, 13.15, 0]}>
        <torusGeometry args={[5.45, 0.12, 16, 96]} />
        <meshStandardMaterial color={GOLD} metalness={0.85} roughness={0.22} />
      </mesh>

      <mesh position={[0, 13.05, 0]}>
        <torusGeometry args={[4.95, 0.035, 12, 96]} />
        <meshStandardMaterial color={GOLD_LIGHT} metalness={0.9} />
      </mesh>

      {[-14.15, 8.5].map((x) => (
        <group key={x}>
          <GoldStrip position={[x, 15.35, -2.825]} size={[0.12, 0.12, 24.0]} />
          <GoldStrip position={[x, 14.95, -2.825]} size={[0.035, 0.04, 24.0]} />
        </group>
      ))}

      {[-14.15, 7.5].map((z) => (
        <GoldStrip key={z} position={[-2.825, 15.35, z]} size={[28.25, 0.12, 0.12]} />
      ))}

      <pointLight position={[0, 14.9, 0]} color="#fff0d2" intensity={0.75} distance={15} />
    </group>
  );
}

function FrontEntrance() {
  return (
    <group>
      <WallPanel position={[-10.325, 8, ROOM.frontZ]} size={[13.65, 16, 0.45]} />
      <WallPanel position={[7.5, 8, ROOM.frontZ]} size={[8, 16, 0.45]} />
      <WallPanel position={[-2.825, 10.75, ROOM.frontZ]} size={[28.65, 10.5, 0.45]} color="#e4dac9" />

      <GoldStrip position={[-3.52, 2.75, 9.05]} size={[0.12, 5.5, 0.12]} />
      <GoldStrip position={[3.52, 2.75, 9.05]} size={[0.12, 5.5, 0.12]} />
      <GoldStrip position={[0, 5.48, 9.05]} size={[7.1, 0.12, 0.12]} />

      <mesh position={[0, 5.65, 9.02]}>
        <boxGeometry args={[7.35, 0.22, 0.55]} />
        <meshStandardMaterial color={GOLD} metalness={0.85} roughness={0.2} />
      </mesh>

      <mesh position={[0, 5.82, 9.02]}>
        <boxGeometry args={[6.9, 0.08, 0.45]} />
        <meshStandardMaterial color="#f1e7d6" roughness={0.4} />
      </mesh>
    </group>
  );
}

function SideWalls() {
  return (
    <group>
      <WallPanel position={[ROOM.leftX, 8, -2.825]} size={[0.45, 16, 24.65]} />
      <WallPanel position={[ROOM.rightX, 8, -2.825]} size={[0.45, 16, 24.65]} />

      <GoldStrip position={[-16.69, 8, -2.825]} size={[0.08, 15.8, 24.25]} />
      <GoldStrip position={[11.04, 8, -2.825]} size={[0.08, 15.8, 24.25]} />
    </group>
  );
}

function RearWall() {
  return (
    <group>
      <WallPanel position={[-2.825, 8, ROOM.backZ]} size={[28.65, 16, 0.45]} />
      <GoldStrip position={[-2.825, 15.5, -14.69]} size={[28.25, 0.1, 0.1]} />
      <GoldStrip position={[-2.825, 0.55, -14.69]} size={[28.25, 0.1, 0.1]} />
    </group>
  );
}

function WallSconces() {
  const positions = [
    [-16.6, 10.2, -12, Math.PI / 2],
    [-16.6, 10.2, -6, Math.PI / 2],
    [-16.6, 10.2, 0, Math.PI / 2],
    [-16.6, 10.2, 6, Math.PI / 2],
    [10.95, 10.2, -12, -Math.PI / 2],
    [10.95, 10.2, -6, -Math.PI / 2],
    [10.95, 10.2, 0, -Math.PI / 2],
    [10.95, 10.2, 6, -Math.PI / 2]
  ];

  return (
    <group>
      {positions.map(([x, y, z, ry], i) => (
        <group key={i} position={[x, y, z]} rotation={[0, ry, 0]}>
          <mesh>
            <cylinderGeometry args={[0.11, 0.11, 0.18, 20]} />
            <meshStandardMaterial color={GOLD} metalness={0.85} />
          </mesh>
          <mesh position={[0, 0.35, 0]}>
            <sphereGeometry args={[0.2, 20, 16]} />
            <meshStandardMaterial
              color="#fff1d2"
              emissive="#ffc66d"
              emissiveIntensity={0.55}
            />
          </mesh>
          <pointLight position={[0, 0.4, 0.2]} color="#ffdfaa" intensity={0.5} distance={4} />
        </group>
      ))}
    </group>
  );
}

export function IndustrialAtelier({ products = [], onInspect }) {
  const roomProducts = pickRoomProducts(products, [], 17);

  const backSlots = [
    [-10.825, 6.0, -14.33],
    [-6.825, 6.0, -14.33],
    [-2.825, 6.0, -14.33],
    [1.175, 6.0, -14.33],
    [5.175, 6.0, -14.33]
  ].map(([x, y, z]) => ({
    position: [x, y, z],
    rotationY: 0,
    width: 1.45,
    height: 1.85
  }));

  const leftSlots = [
    [-16.43, 4.15, -5.0],
    [-16.43, 6.45, -5.0],
    [-16.43, 4.15, 0],
    [-16.43, 6.45, 0],
    [-16.43, 4.15, 5.0],
    [-16.43, 6.45, 5.0]
  ].map(([x, y, z]) => ({
    position: [x, y, z],
    rotationY: Math.PI / 2,
    width: 1.3,
    height: 1.7
  }));

  const rightSlots = [
    [10.78, 6.0, -5.0],
    [10.78, 6.0, 0],
    [10.78, 6.0, 5.0]
  ].map(([x, y, z]) => ({
    position: [x, y, z],
    rotationY: -Math.PI / 2,
    width: 1.45,
    height: 1.9
  }));

  const islandSlots = [
    [-1.8, 2.75, 0.55],
    [0, 2.75, 0.55],
    [1.8, 2.75, 0.55]
  ].map(([x, y, z]) => ({
    position: [x, y, z],
    rotationY: 0,
    width: 1.2,
    height: 1.55
  }));

  const allSlots = [
    ...backSlots,
    ...leftSlots,
    ...rightSlots,
    ...islandSlots
  ];

  return (
    <group>
      <ambientLight intensity={0.72} color="#fff0d8" />

      <hemisphereLight
        skyColor="#fff4df"
        groundColor="#6b5944"
        intensity={0.65}
      />

      <directionalLight
        position={[-5, 14, 8]}
        color="#fff0d6"
        intensity={1.35}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
      />

      <spotLight
        position={[0, 15, 3]}
        target-position={[0, 0, -1]}
        angle={0.7}
        penumbra={0.7}
        intensity={1.5}
        color="#ffe8bd"
        distance={28}
      />

      <spotLight
        position={[-8, 13, -5]}
        target-position={[-4, 2, -4]}
        angle={0.55}
        penumbra={0.65}
        intensity={0.85}
        color="#ffedcf"
        distance={20}
      />

      <spotLight
        position={[8, 13, -5]}
        target-position={[4, 2, -4]}
        angle={0.55}
        penumbra={0.65}
        intensity={0.85}
        color="#ffedcf"
        distance={20}
      />

      <MarbleFloor />
      <RearWall />
      <SideWalls />
      <FrontEntrance />
      <CeilingArchitecture />

      {[-9, 9].flatMap((x) =>
        [-5, 0, 5].map((z) => (
          <FlutedColumn key={`${x}-${z}`} position={[x, 0, z]} />
        ))
      )}

      {[-10.825, -6.825, -2.825, 1.175, 5.175].map((x, i) => (
        <RearNiche key={i} x={x} index={i} />
      ))}

      {[-5, 0, 5].map((z, i) => (
        <GlassCabinet key={`cabinet-${i}`} z={z} />
      ))}

      {[-5, 0, 5].map((z, i) => (
        <RightDisplayPanel key={`panel-${i}`} z={z} />
      ))}

      <CentralIsland />
      <Chandelier />
      <WallSconces />

      {allSlots.map((slot, index) => {
        const product = roomProducts[index];
        if (!product) return null;

        return (
          <ProductImageCard
            key={`royal-atrium-product-${product.id ?? product._id ?? index}`}
            product={product}
            index={index}
            position={slot.position}
            rotationY={slot.rotationY}
            width={slot.width}
            height={slot.height}
            accent={GOLD}
            onInspect={onInspect}
          />
        );
      })}
    </group>
  );
}

