import React from "react";
import * as THREE from "three";
import { Html, Image as DreiImage } from "@react-three/drei";
import { pickRoomProducts } from "../shared/Showroom3DShared.jsx";

const C = {
  ivory: "#e9dfca",
  limestone: "#cfc1a8",
  stone: "#a99a80",
  bronze: "#725333",
  bronzeLight: "#b08a53",
  oak: "#98734b",
  oakLight: "#c19a68",
  green: "#49694a",
  darkGreen: "#263e30",
  water: "#668e88",
  soil: "#40372c",
  white: "#fff2d9"
};

function Box({ position, size, color, roughness = 0.55, metalness = 0, rotation = [0, 0, 0], opacity = 1, transparent = false, castShadow = true, receiveShadow = true }) {
  return (
    <mesh position={position} rotation={rotation} castShadow={castShadow} receiveShadow={receiveShadow}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} transparent={transparent} opacity={opacity} />
    </mesh>
  );
}

function GalleryCard({ product, position, rotationY = 0, width = 2.05, height = 2.45, accent = C.bronzeLight, onInspect }) {
  if (!product) return null;

  const name = product.name || product.title || "Featured Product";
  const category = product.category || "Collection";
  const price = product.price ?? product.displayPrice ?? "";

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh castShadow>
        <boxGeometry args={[width + 0.22, height + 0.22, 0.18]} />
        <meshStandardMaterial color={accent} metalness={0.72} roughness={0.3} />
      </mesh>

      <mesh position={[0, 0, 0.105]}>
        <boxGeometry args={[width + 0.08, height + 0.08, 0.035]} />
        <meshStandardMaterial color="#332d25" roughness={0.35} />
      </mesh>

      <mesh position={[0, 0, 0.13]}>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial color="#282722" roughness={0.3} />
      </mesh>

      {product.image && (
        <DreiImage
          url={product.image}
          position={[0, 0.02, 0.155]}
          scale={[width - 0.12, height - 0.16]}
          toneMapped={false}
        />
      )}

      <mesh
        position={[0, 0, 0.22]}
        onClick={(event) => {
          event.stopPropagation();
          onInspect?.(product);
        }}
      >
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial transparent opacity={0} side={THREE.DoubleSide} />
      </mesh>

      <Box position={[0, -height / 2 - 0.16, 0.05]} size={[width + 0.18, 0.28, 0.16]} color="#5a4934" roughness={0.42} />
      <Html position={[0, -height / 2 - 0.16, 0.15]} center distanceFactor={9} style={{ pointerEvents: "none" }}>
        <div style={{
          width: 150,
          color: "#f5ead8",
          background: "rgba(34,29,23,.94)",
          border: "1px solid #b08a53",
          borderRadius: 3,
          padding: "4px 6px",
          textAlign: "center",
          fontSize: 9,
          lineHeight: 1.35,
          fontFamily: "Arial,sans-serif"
        }}>
          <strong>{name}</strong>
          <div style={{ opacity: .75 }}>{category}{price !== "" ? ` · ₹${price}` : ""}</div>
        </div>
      </Html>
    </group>
  );
}

function FloorArchitecture() {
  const lines = [];
  for (let x = -15; x <= 15; x += 3) {
    lines.push(
      <Box key={`x-${x}`} position={[x, 0.025, 0]} size={[0.025, 0.012, 27.5]} color="#b8a98f" />
    );
  }
  for (let z = -12; z <= 12; z += 3) {
    lines.push(
      <Box key={`z-${z}`} position={[0, 0.026, z]} size={[35.5, 0.012, 0.025]} color="#b8a98f" />
    );
  }

  return (
    <group>
      <Box position={[0, -0.15, 0]} size={[36, 0.3, 28]} color={C.limestone} roughness={0.52} />
      <Box position={[0, 0.015, 0]} size={[35.5, 0.035, 27.5]} color={C.ivory} roughness={0.42} />
      {lines}
      <Box position={[0, 0.045, 13.2]} size={[13, 0.07, 1.4]} color="#b9a78b" />
      <Box position={[0, 0.055, 13.2]} size={[8, 0.025, 0.12]} color={C.bronzeLight} />
      <Box position={[0, 0.05, -0.5]} size={[13, 0.04, 11]} color="#a99b83" roughness={0.75} />
    </group>
  );
}

function EntranceAtrium() {
  return (
    <group>
      <Box position={[-5.35, 3.5, 13.8]} size={[0.75, 7, 0.9]} color={C.bronze} metalness={0.65} />
      <Box position={[5.35, 3.5, 13.8]} size={[0.75, 7, 0.9]} color={C.bronze} metalness={0.65} />
      <Box position={[0, 7.1, 13.8]} size={[11.5, 0.55, 0.9]} color={C.bronze} metalness={0.65} />

      {[-3.7, -1.25, 1.25, 3.7].map((x, i) => (
        <group key={i}>
          <Box position={[x, 3.45, 13.72]} size={[2.25, 6.1, 0.07]} color="#b9c6bd" opacity={0.2} transparent roughness={0.12} />
          <Box position={[x - 1.15, 3.5, 13.65]} size={[0.1, 6.3, 0.16]} color={C.bronze} metalness={0.8} />
          <Box position={[x + 1.15, 3.5, 13.65]} size={[0.1, 6.3, 0.16]} color={C.bronze} metalness={0.8} />
        </group>
      ))}

      <Box position={[0, 7.35, 12.2]} size={[13, 0.18, 3.5]} color={C.bronze} metalness={0.65} />
      <Box position={[0, 7.18, 12.2]} size={[12.5, 0.08, 3.2]} color="#d9c9ac" roughness={0.35} />
      <Box position={[-6.2, 6.9, 10.6]} size={[0.14, 0.18, 0.14]} color="#d9b979" />
      <Box position={[6.2, 6.9, 10.6]} size={[0.14, 0.18, 0.14]} color="#d9b979" />
    </group>
  );
}

function SideAndRearWalls() {
  return (
    <group>
      <Box position={[-17.8, 7.5, 0]} size={[0.6, 15, 28]} color="#d8cdb9" />
      <Box position={[17.8, 7.5, 0]} size={[0.6, 15, 28]} color="#d8cdb9" />
      <Box position={[0, 8, -13.8]} size={[36, 16, 0.6]} color="#d7cbb6" />
      <Box position={[0, 15.8, -13.42]} size={[35.6, 0.25, 0.25]} color={C.bronze} metalness={0.65} />
      <Box position={[-17.45, 7.5, 0]} size={[0.15, 14.5, 27.5]} color={C.bronze} metalness={0.6} />
      <Box position={[17.45, 7.5, 0]} size={[0.15, 14.5, 27.5]} color={C.bronze} metalness={0.6} />
    </group>
  );
}

function VaultRib({ z }) {
  const geometry = React.useMemo(() => {
    const points = [];
    for (let i = 0; i <= 24; i++) {
      const x = -16 + (32 * i) / 24;
      const y = 13.2 + 4.3 * Math.sqrt(Math.max(0, 1 - (x * x) / 256));
      points.push(new THREE.Vector3(x, y, z));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 72, 0.16, 8, false);
  }, [z]);

  return (
    <mesh geometry={geometry} castShadow>
      <meshStandardMaterial color={C.bronze} metalness={0.78} roughness={0.28} />
    </mesh>
  );
}

function GlassVault() {
  const panels = [];
  for (let x = -14; x < 14; x += 4) {
    const centre = x + 2;
    const y = 13.2 + 4.3 * Math.sqrt(Math.max(0, 1 - (centre * centre) / 256));
    const slope = -0.27 * centre / Math.sqrt(Math.max(1, 256 - centre * centre));
    for (let z = -10; z <= 10; z += 2.5) {
      panels.push(
        <Box
          key={`${x}-${z}`}
          position={[centre, y, z]}
          size={[3.85, 0.075, 2.35]}
          color="#c4d1c9"
          roughness={0.12}
          opacity={0.2}
          transparent
          rotation={[0, 0, slope]}
          castShadow={false}
        />
      );
    }
  }

  return (
    <group>
      {Array.from({ length: 9 }, (_, i) => -11 + i * 2.75).map((z) => <VaultRib key={z} z={z} />)}
      {panels}
      {[-14, 14].map((x) => (
        <Box key={x} position={[x, 13.3, 0]} size={[0.3, 0.3, 24]} color={C.bronze} metalness={0.8} />
      ))}
      {[-8.25, -2.75, 2.75, 8.25].map((z) => (
        <Box key={z} position={[0, 13.25, z]} size={[31, 0.12, 0.12]} color={C.bronzeLight} metalness={0.75} />
      ))}
    </group>
  );
}

function Pendant({ position }) {
  return (
    <group position={position}>
      <mesh>
        <torusGeometry args={[0.48, 0.045, 8, 40]} />
        <meshStandardMaterial color={C.bronzeLight} metalness={0.8} roughness={0.25} />
      </mesh>
      <mesh position={[0, -0.12, 0]}>
        <sphereGeometry args={[0.24, 20, 16]} />
        <meshStandardMaterial color="#f6e6c8" emissive="#b58c50" emissiveIntensity={0.22} roughness={0.2} />
      </mesh>
      <pointLight position={[0, -0.25, 0]} color="#ffe5bb" intensity={0.45} distance={5} />
    </group>
  );
}

function RearProductGallery({ products, onInspect }) {
  const xs = [-14, -10, -6, -2, 2, 6, 10, 14];

  return (
    <group>
      {xs.map((x, i) => (
        <group key={x}>
          <Box position={[x, 5.5, -13.35]} size={[3.55, 9.3, 0.65]} color="#b6a58b" />
          <Box position={[x, 5.5, -12.96]} size={[3.05, 8.8, 0.1]} color="#d7c7aa" />
          <mesh position={[x, 9.65, -12.84]}>
            <torusGeometry args={[1.55, 0.11, 8, 36, Math.PI]} />
            <meshStandardMaterial color={C.bronze} metalness={0.72} roughness={0.28} />
          </mesh>
          <Box position={[x, 2.05, -12.72]} size={[2.6, 0.16, 0.7]} color={C.oak} />
          <GalleryCard product={products[i]} position={[x, 5.6, -12.68]} onInspect={onInspect} />
          {i % 2 === 0 && (
            <Box position={[x, 2.45, -12.6]} size={[2.3, 0.12, 0.45]} color={C.oakLight} />
          )}
          <spotLight position={[x, 10.5, -11.8]} target-position={[x, 5.5, -12.5]} color="#ffe7c3" intensity={0.55} angle={0.55} distance={9} />
        </group>
      ))}
    </group>
  );
}

function ElevatedWoodGallery({ products, onInspect }) {
  const zs = [9, 5, 1, -3, -7, -11];

  return (
    <group>
      <Box position={[-15.2, 4.5, 0]} size={[4, 0.35, 20]} color={C.oak} />
      <Box position={[-15.2, 4.73, 0]} size={[3.85, 0.08, 19.8]} color="#b28c5d" />

      {zs.map((z, i) => (
        <group key={z}>
          <Box position={[-17.25, 5.9, z]} size={[0.12, 2.6, 2.5]} color={C.bronze} metalness={0.65} />
          <GalleryCard product={products[8 + i]} position={[-17.1, 5.6, z]} rotationY={Math.PI / 2} width={1.8} height={2.15} accent="#6d5136" onInspect={onInspect} />
        </group>
      ))}

      {Array.from({ length: 14 }, (_, i) => -9.5 + i * 1.45).map((z) => (
        <group key={z}>
          <Box position={[-13.25, 5.1, z]} size={[0.08, 1.15, 0.08]} color={C.bronze} metalness={0.7} />
          <Box position={[-15.2, 5.68, z]} size={[3.9, 0.07, 0.07]} color="#b9c8c1" opacity={0.45} transparent />
        </group>
      ))}

      <Box position={[-15.2, 5.72, 10]} size={[4, 0.12, 0.12]} color={C.oakLight} />
      <Box position={[-15.2, 5.72, -10]} size={[4, 0.12, 0.12]} color={C.oakLight} />

      {[-6, 6].map((z) => (
        <group key={z}>
          <Box position={[-15.1, 4.95, z]} size={[1.8, 0.28, 0.65]} color={C.oakLight} />
          <Box position={[-15.1, 4.65, z]} size={[0.12, 0.5, 0.12]} color={C.bronze} />
        </group>
      ))}
    </group>
  );
}

function WaterGallery({ products, onInspect }) {
  const zs = [9, 5, 1, -3, -7, -11];

  return (
    <group>
      <Box position={[14.6, 0.2, 0]} size={[20, 0.4, 3.8]} color="#8c806c" />
      <Box position={[14.6, 0.43, 0]} size={[19.4, 0.08, 3.25]} color={C.water} roughness={0.12} metalness={0.2} />
      <Box position={[14.6, 0.5, -1.7]} size={[20, 0.18, 0.2]} color="#b6a58b" />
      <Box position={[14.6, 0.5, 1.7]} size={[20, 0.18, 0.2]} color="#b6a58b" />

      {[-8, -4, 0, 4, 8].map((z) => (
        <Box key={z} position={[14.6, 0.62, z]} size={[1.6, 0.16, 0.8]} color="#c4b69d" />
      ))}

      {zs.map((z, i) => (
        <group key={z}>
          <Box position={[17.15, 5.6, z]} size={[0.45, 5.8, 2.4]} color="#b6a58b" />
          <GalleryCard product={products[14 + i]} position={[17.0, 5.6, z]} rotationY={-Math.PI / 2} width={1.8} height={2.15} accent={C.bronzeLight} onInspect={onInspect} />
          <spotLight position={[15.5, 9, z]} target-position={[17, 5.6, z]} color="#fff0d7" intensity={0.45} angle={0.55} distance={7} />
        </group>
      ))}
    </group>
  );
}

function BotanicalTree({ position, height = 7, scale = 1 }) {
  const leaves = [
    [-0.8, 0.72, 0.1], [0.7, 0.8, 0.2], [0, 1, -0.65],
    [-0.3, 1.12, 0.7], [0.75, 1.25, -0.4], [-0.85, 1.35, -0.35],
    [0.1, 1.5, 0.1], [0.35, 0.6, 0.7]
  ];

  return (
    <group position={position} scale={scale}>
      <mesh position={[0, height / 2, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.42, height, 10]} />
        <meshStandardMaterial color="#76543a" roughness={0.9} />
      </mesh>

      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.55, height * 0.7, 0]} rotation={[0, 0, -side * 0.62]} castShadow>
          <cylinderGeometry args={[0.07, 0.16, height * 0.45, 8]} />
          <meshStandardMaterial color="#795b3c" roughness={0.9} />
        </mesh>
      ))}

      {leaves.map((p, i) => (
        <mesh key={i} position={[p[0] * 1.6, height * (0.67 + p[1] * 0.18), p[2] * 1.5]} scale={[1.2, 0.8, 1]}>
          <sphereGeometry args={[1.05, 12, 10]} />
          <meshStandardMaterial color={i % 3 === 0 ? "#536f49" : i % 3 === 1 ? "#6d8555" : "#3f6042"} roughness={0.95} />
        </mesh>
      ))}
    </group>
  );
}

function GardenPlants() {
  const plants = [];
  for (let i = 0; i < 12; i++) {
    const angle = (Math.PI * 2 * i) / 12;
    const x = Math.cos(angle) * 5.1;
    const z = Math.sin(angle) * 4.1;
    plants.push([x, 0.45, z]);
  }

  return (
    <group>
      <Box position={[0, 0.2, -0.5]} size={[12, 0.4, 10]} color={C.soil} roughness={0.95} />
      {plants.map((p, i) => (
        <group key={i} position={p}>
          <mesh position={[0, 0.55, 0]}>
            <sphereGeometry args={[0.65, 10, 8]} />
            <meshStandardMaterial color={i % 2 ? "#4c6b43" : "#6d8250"} roughness={0.95} />
          </mesh>
          {Array.from({ length: 5 }, (_, j) => (
            <mesh key={j} position={[Math.cos(j * 1.25) * 0.4, 0.8 + (j % 2) * 0.18, Math.sin(j * 1.25) * 0.4]} rotation={[0, j, 0]}>
              <coneGeometry args={[0.18, 0.9, 5]} />
              <meshStandardMaterial color={j % 2 ? "#6f8a54" : "#3e6747"} roughness={0.95} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function CentralGarden({ products, onInspect }) {
  return (
    <group>
      <Box position={[0, 0.28, -0.5]} size={[12.5, 0.56, 10.5]} color="#a99a80" />
      <Box position={[0, 0.6, -0.5]} size={[11.9, 0.12, 9.9]} color="#c1b398" />
      <GardenPlants />

      <BotanicalTree position={[-3.4, 0.65, -2.8]} height={6.3} scale={0.85} />
      <BotanicalTree position={[3.4, 0.65, -2.8]} height={6.8} scale={0.9} />
      <BotanicalTree position={[0, 0.65, 2.8]} height={5.5} scale={0.78} />

      {[-1, 1].map((side) => (
        <group key={side} position={[side * 7.2, 0.55, -0.5]}>
          <Box position={[0, 0.28, 0]} size={[3, 0.55, 0.85]} color="#c6b89e" />
          <Box position={[0, 0.57, 0]} size={[2.7, 0.08, 0.7]} color="#ded1b8" />
        </group>
      ))}

      <GalleryCard product={products[20]} position={[-7.2, 2.8, 4.8]} width={1.65} height={2} accent={C.oakLight} onInspect={onInspect} />
      <GalleryCard product={products[21]} position={[-7.2, 2.8, -5.5]} width={1.65} height={2} accent={C.bronzeLight} onInspect={onInspect} />
      <GalleryCard product={products[22]} position={[7.2, 2.8, 4.8]} rotationY={-0.08} width={1.65} height={2} accent="#b7a58a" onInspect={onInspect} />
      <GalleryCard product={products[23]} position={[7.2, 2.8, -5.5]} width={1.65} height={2} accent={C.oakLight} onInspect={onInspect} />

      <Box position={[0, 4.5, 4.5]} size={[10, 0.25, 2]} color={C.oak} />
      <Box position={[0, 5.15, 3.58]} size={[10, 1.1, 0.08]} color="#b7c5bd" opacity={0.3} transparent />
      <Box position={[0, 5.15, 5.42]} size={[10, 1.1, 0.08]} color="#b7c5bd" opacity={0.3} transparent />
      <Box position={[0, 5.72, 4.5]} size={[10, 0.1, 0.12]} color={C.bronze} metalness={0.7} />
    </group>
  );
}

export function MediterraneanHouse({ products = [], onInspect }) {
  const roomProducts = pickRoomProducts(products, [], 24);

  return (
    <group>
      <color attach="background" args={["#c9c0ad"]} />
      <fog attach="fog" args={["#c9c0ad", 42, 95]} />

      <ambientLight intensity={0.8} color="#fff0d8" />
      <hemisphereLight args={["#fff3df", "#7d765f", 1.15]} />
      <directionalLight position={[-10, 20, 8]} target-position={[0, 0, -2]} intensity={1.65} color="#fff0d5" castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} />
      <directionalLight position={[8, 12, -8]} intensity={0.45} color="#f5e6cd" />
      <pointLight position={[0, 10, 0]} intensity={0.55} color="#ffe7c5" distance={32} />

      <FloorArchitecture />
      <EntranceAtrium />
      <SideAndRearWalls />
      <GlassVault />

      {[
        [-9, 12.5, -4], [-5, 14, 0], [-1.5, 13.5, -5],
        [1.5, 13.5, -5], [5, 14, 0], [9, 12.5, -4]
      ].map((p, i) => <Pendant key={i} position={p} />)}

      <RearProductGallery products={roomProducts} onInspect={onInspect} />
      <ElevatedWoodGallery products={roomProducts} onInspect={onInspect} />
      <WaterGallery products={roomProducts} onInspect={onInspect} />
      <CentralGarden products={roomProducts} onInspect={onInspect} />

      {[-16, 16].flatMap((x) => [10, 3, -4, -11].map((z) => (
        <group key={`${x}-${z}`}>
          <Box position={[x, 6, z]} size={[0.65, 12, 0.65]} color="#b6a58b" />
          <Box position={[x, 12.2, z]} size={[1, 0.35, 1]} color={C.bronze} metalness={0.55} />
          <Box position={[x, 0.35, z]} size={[1, 0.7, 1]} color="#c7b99f" />
        </group>
      )))}

      <Box position={[0, 0.08, -13.35]} size={[35.5, 0.25, 0.35]} color={C.bronze} metalness={0.55} />
      <Box position={[0, 0.08, 13.55]} size={[35.5, 0.25, 0.35]} color={C.bronze} metalness={0.55} />

      <spotLight position={[-3.4, 9, -2.8]} target-position={[-3.4, 0, -2.8]} intensity={0.7} color="#fff0d7" angle={0.6} distance={14} />
      <spotLight position={[3.4, 9, -2.8]} target-position={[3.4, 0, -2.8]} intensity={0.7} color="#fff0d7" angle={0.6} distance={14} />
      <spotLight position={[0, 8, 2.8]} target-position={[0, 0, 2.8]} intensity={0.6} color="#fff0d7" angle={0.6} distance={13} />
    </group>
  );
}