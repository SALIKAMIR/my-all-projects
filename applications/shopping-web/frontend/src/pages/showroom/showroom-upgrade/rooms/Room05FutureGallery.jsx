import React from "react";
import * as THREE from "three";
import { Html, Image as DreiImage } from "@react-three/drei";
import { pickRoomProducts } from "../shared/Showroom3DShared.jsx";

const C = {
  floor: "#11171d",
  graphite: "#202a32",
  dark: "#0b1117",
  titanium: "#687782",
  steel: "#9ba8ad",
  cyan: "#36c8dc",
  violet: "#8d69d9",
  white: "#dce8eb"
};

function Block({ position, size, color, roughness = 0.42, metalness = 0.35, rotation = [0, 0, 0], opacity = 1, transparent = false, castShadow = true }) {
  return (
    <mesh position={position} size={size} rotation={rotation} castShadow={castShadow}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} transparent={transparent} opacity={opacity} />
    </mesh>
  );
}

function TechCard({ product, position, rotationY = 0, width = 2.15, height = 2.65, accent = C.cyan, onInspect }) {
  if (!product) return null;

  const name = product.name || product.title || "Featured Product";
  const category = product.category || "Technology";
  const price = product.price ?? product.displayPrice ?? "";

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <Block position={[0, 0, -0.08]} size={[width + 0.25, height + 0.25, 0.22]} color="#10171d" />
      <Block position={[0, 0, 0.045]} size={[width + 0.12, height + 0.12, 0.08]} color={C.titanium} metalness={0.88} roughness={0.24} />
      <Block position={[0, 0, 0.095]} size={[width + 0.04, height + 0.04, 0.025]} color={accent} metalness={0.75} roughness={0.25} />

      <mesh position={[0, 0, 0.12]}>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial color="#12191f" roughness={0.28} metalness={0.2} />
      </mesh>

      {product.image && (
        <DreiImage
          url={product.image}
          position={[0, 0.02, 0.15]}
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

      <Block position={[0, -height / 2 - 0.17, 0.02]} size={[width + 0.2, 0.3, 0.16]} color="#242d34" />
      <Html position={[0, -height / 2 - 0.17, 0.14]} center distanceFactor={9} style={{ pointerEvents: "none" }}>
        <div style={{
          width: 158,
          color: "#e5edf0",
          background: "rgba(9,14,19,.96)",
          border: `1px solid ${accent}`,
          padding: "4px 6px",
          textAlign: "center",
          fontSize: 9,
          lineHeight: 1.35,
          fontFamily: "Arial,sans-serif"
        }}>
          <strong>{name}</strong>
          <div style={{ color: "#aab8c0" }}>{category}{price !== "" ? ` · ₹${price}` : ""}</div>
        </div>
      </Html>
    </group>
  );
}

function MuseumFloor() {
  return (
    <group>
      <Block position={[0, -0.16, 0]} size={[36, 0.32, 28]} color={C.floor} roughness={0.27} metalness={0.3} />
      <Block position={[0, 0.015, 0]} size={[35.5, 0.035, 27.5]} color="#1a2229" roughness={0.3} metalness={0.25} />

      {[-16, 16].map((x) => (
        <Block key={x} position={[x, 0.04, 0]} size={[0.045, 0.025, 27]} color="#657781" metalness={0.8} />
      ))}
      <Block position={[0, 0.04, 0]} size={[0.05, 0.025, 25]} color={C.cyan} metalness={0.85} />
      <Block position={[-16.5, 0.04, 0]} size={[0.05, 0.025, 26]} color={C.violet} />
      <Block position={[16.5, 0.04, 0]} size={[0.05, 0.025, 26]} color={C.violet} />

      {[-12, -6, 0, 6, 12].flatMap((z) => [-12, -6, 0, 6, 12].map((x) => (
        <Block key={`${x}-${z}`} position={[x, 0.035, z]} size={[2.8, 0.012, 0.025]} color="#39464f" metalness={0.7} />
      )))}
    </group>
  );
}

function MonumentalEntrance() {
  return (
    <group>
      <Block position={[-6.1, 7.5, 13.7]} size={[0.8, 15, 0.8]} color="#29343d" metalness={0.65} />
      <Block position={[6.1, 7.5, 13.7]} size={[0.8, 15, 0.8]} color="#29343d" metalness={0.65} />
      <Block position={[0, 14.6, 13.7]} size={[12.8, 0.8, 0.8]} color="#29343d" metalness={0.65} />
      <Block position={[0, 7.2, 13.25]} size={[10, 7.1, 0.12]} color="#111b23" opacity={0.38} transparent />

      <Block position={[-7, 6, 13.35]} size={[0.65, 12, 0.7]} color={C.titanium} metalness={0.8} />
      <Block position={[7, 6, 13.35]} size={[0.65, 12, 0.7]} color={C.titanium} metalness={0.8} />

      <Block position={[-5.72, 7.5, 13.1]} size={[0.08, 14, 0.08]} color={C.cyan} metalness={0.7} />
      <Block position={[5.72, 7.5, 13.1]} size={[0.08, 14, 0.08]} color={C.violet} metalness={0.7} />
      <Block position={[0, 0.08, 13.15]} size={[10, 0.08, 0.4]} color={C.cyan} metalness={0.7} />
    </group>
  );
}

function MuseumWalls() {
  return (
    <group>
      <Block position={[-17.7, 7.5, 0]} size={[0.6, 15, 28]} color="#222c34" />
      <Block position={[17.7, 7.5, 0]} size={[0.6, 15, 28]} color="#222c34" />
      <Block position={[0, 7.5, -13.7]} size={[36, 15, 0.6]} color="#1b252d" />
      <Block position={[0, 14.9, -13.3]} size={[35.5, 0.35, 0.35]} color={C.titanium} />
      <Block position={[0, 0.4, -13.3]} size={[35.5, 0.8, 0.5]} color="#303b43" />
    </group>
  );
}

function RearPortals({ products, onInspect }) {
  const xs = [-14, -10, -6, -2, 2, 6, 10, 14];

  return (
    <group>
      {xs.map((x, i) => (
        <group key={x}>
          <Block position={[x, 6.2, -13.28]} size={[3.65, 10.4, 0.7]} color="#080f15" />
          <Block position={[x, 6.2, -12.87]} size={[3.38, 10.1, 0.1]} color="#53616b" metalness={0.9} />
          <Block position={[x, 6.2, -12.79]} size={[3.15, 9.8, 0.08]} color="#141d25" />
          <Block position={[x, 11.45, -12.68]} size={[3.6, 0.18, 0.12]} color={i % 2 ? C.violet : C.cyan} />
          <Block position={[x - 1.72, 6.2, -12.68]} size={[0.12, 10.4, 0.12]} color={C.titanium} metalness={0.9} />
          <Block position={[x + 1.72, 6.2, -12.68]} size={[0.12, 10.4, 0.12]} color={C.titanium} metalness={0.9} />
          <TechCard product={products[i]} position={[x, 6.4, -12.55]} onInspect={onInspect} />
          <spotLight position={[x, 12, -10.8]} target-position={[x, 6, -12]} color="#e9f5ff" intensity={0.55} angle={0.5} distance={9} />
        </group>
      ))}
    </group>
  );
}

function LeftSuspendedGallery({ products, onInspect }) {
  const zs = [9, 5, 1, -3, -7, -11];

  return (
    <group>
      <Block position={[-15.2, 4.5, 0]} size={[4, 0.35, 20]} color="#202a32" metalness={0.55} />
      <Block position={[-15.2, 4.72, 0]} size={[3.8, 0.07, 19.8]} color="#39454e" metalness={0.65} />

      {[-16, -12, -8, -4, 0, 4, 8].map((z) => (
        <Block key={z} position={[-16.8, 2.25, z]} size={[0.38, 4.5, 0.38]} color={C.titanium} metalness={0.85} />
      ))}

      {zs.map((z, i) => (
        <group key={z}>
          <Block position={[-17.15, 7, z]} size={[0.18, 2.8, 2.25]} color="#303b44" metalness={0.65} />
          <TechCard product={products[8 + i]} position={[-17.0, 7, z]} rotationY={Math.PI / 2} width={1.9} height={2.35} accent={C.cyan} onInspect={onInspect} />
        </group>
      ))}

      {Array.from({ length: 14 }, (_, i) => -9.5 + i * 1.45).map((z) => (
        <Block key={z} position={[-13.25, 5.25, z]} size={[0.08, 1.3, 0.08]} color={C.titanium} />
      ))}

      <Block position={[-15.2, 5.75, 10]} size={[4, 0.1, 0.12]} color={C.cyan} />
      <Block position={[-15.2, 5.75, -10]} size={[4, 0.1, 0.12]} color={C.cyan} />

      {[-6, 6].map((z) => (
        <group key={z}>
          <Block position={[-15.2, 4.95, z]} size={[1.9, 0.28, 0.65]} color="#56636c" />
          <Block position={[-15.2, 4.65, z]} size={[0.12, 0.5, 0.12]} color={C.titanium} />
        </group>
      ))}
    </group>
  );
}

function RightTitaniumGallery({ products, onInspect }) {
  const zs = [9, 5, 1, -3, -7, -11];
  const fins = [11, 7.3, 3.6, 0, -3.6, -7.3, -11];

  return (
    <group>
      {fins.map((z, i) => (
        <group key={z}>
          <Block position={[17.25, 5.5, z]} size={[0.38, 11, 0.65]} color="#53616b" metalness={0.9} rotation={[0, (i % 2 ? -1 : 1) * 0.08, 0]} />
          <Block position={[17.0, 5.5, z]} size={[0.05, 10.5, 0.08]} color={i % 2 ? C.violet : C.cyan} />
        </group>
      ))}

      {zs.map((z, i) => (
        <group key={z}>
          <Block position={[17.05, 5.8, z]} size={[0.4, 6.1, 2.5]} color="#121a21" />
          <TechCard product={products[14 + i]} position={[16.8, 5.8, z]} rotationY={-Math.PI / 2} width={1.9} height={2.35} accent={C.violet} onInspect={onInspect} />
        </group>
      ))}
    </group>
  );
}

function GeometricCanopy() {
  const cross = [-11, -7.3, -3.6, 0, 3.6, 7.3, 11];

  return (
    <group>
      <Block position={[0, 14.25, 0]} size={[34, 0.45, 0.55]} color="#303c45" metalness={0.82} />
      <Block position={[0, 14.25, -12.8]} size={[34, 0.45, 0.55]} color="#303c45" metalness={0.82} />
      <Block position={[-16.8, 14.25, 0]} size={[0.55, 0.45, 25.5]} color="#303c45" metalness={0.82} />
      <Block position={[16.8, 14.25, 0]} size={[0.55, 0.45, 25.5]} color="#303c45" metalness={0.82} />

      {cross.map((z, i) => (
        <group key={z}>
          <Block position={[0, i % 2 ? 14.55 : 14.05, z]} size={[33, 0.55, 0.35]} color="#56636c" metalness={0.88} />
          <Block position={[0, i % 2 ? 14.24 : 13.76, z]} size={[31, 0.045, 0.06]} color={i % 2 ? C.cyan : "#c0cbd0"} metalness={0.75} />
        </group>
      ))}

      {[-8, -6, -4, -2, -1, 1, 2, 4, 6, 8].map((x, i) => (
        <Block
          key={x}
          position={[x, 13.15 + (i % 2) * 0.3, -1]}
          size={[0.32, 0.42, 8]}
          color="#45525c"
          metalness={0.85}
          rotation={[0, 0, (i % 2 ? 1 : -1) * 0.08]}
        />
      ))}

      <Block position={[-6.2, 14.8, -1]} size={[0.35, 0.3, 12]} color={C.cyan} metalness={0.75} />
      <Block position={[6.2, 14.8, -1]} size={[0.35, 0.3, 12]} color={C.violet} metalness={0.75} />

      {/* Open central ceiling void remains clear. */}
      <Block position={[-6.2, 14.85, -1]} size={[0.25, 0.2, 12]} color={C.titanium} />
      <Block position={[6.2, 14.85, -1]} size={[0.25, 0.2, 12]} color={C.titanium} />
      <Block position={[0, 14.85, -7.2]} size={[12.4, 0.2, 0.25]} color={C.titanium} />
      <Block position={[0, 14.85, 5.2]} size={[12.4, 0.2, 0.25]} color={C.titanium} />
    </group>
  );
}

function ObsidianMonolith() {
  return (
    <group position={[0, 0, -1]}>
      <Block position={[0, 0.55, 0]} size={[5.2, 1.1, 3.7]} color="#29343c" metalness={0.75} />
      <Block position={[0, 4.65, 0]} size={[3.2, 8.2, 2.2]} color="#11191f" metalness={0.48} roughness={0.25} />
      <Block position={[-1.72, 4.65, 0]} size={[0.16, 8.4, 2.35]} color={C.cyan} metalness={0.85} />
      <Block position={[1.72, 4.65, 0]} size={[0.16, 8.4, 2.35]} color={C.violet} metalness={0.85} />
      <Block position={[0, 8.7, 0]} size={[3.5, 0.22, 2.5]} color={C.titanium} metalness={0.9} />
      <Block position={[0, 4.8, 1.16]} size={[1.6, 5.8, 0.12]} color="#33424b" metalness={0.8} />
      <Block position={[0, 1.7, 1.25]} size={[2.3, 0.18, 0.15]} color="#d2e0e5" metalness={0.85} />
      <Block position={[0, 9.25, 0]} size={[2.4, 0.18, 1.5]} color="#53636d" metalness={0.8} />
      <pointLight position={[-2.2, 5, 0]} color={C.cyan} intensity={0.7} distance={9} />
      <pointLight position={[2.2, 5, 0]} color={C.violet} intensity={0.65} distance={9} />
      <pointLight position={[0, 9, 2]} color="#e6f3ff" intensity={0.55} distance={8} />
    </group>
  );
}

function ExhibitionBridges() {
  return (
    <group>
      <Block position={[-9.5, 4.5, 1]} size={[9, 0.3, 2.2]} color="#303b44" metalness={0.75} />
      <Block position={[-9.5, 5.15, 0.02]} size={[9, 1.2, 0.08]} color="#8a9ba4" opacity={0.35} transparent />
      <Block position={[-9.5, 5.15, 1.98]} size={[9, 1.2, 0.08]} color="#8a9ba4" opacity={0.35} transparent />
      <Block position={[-9.5, 5.78, 1]} size={[9, 0.08, 0.12]} color={C.cyan} />

      <Block position={[9.5, 4.5, -3]} size={[9, 0.3, 2.2]} color="#303b44" metalness={0.75} />
      <Block position={[9.5, 5.15, -4]} size={[9, 1.2, 0.08]} color="#8a9ba4" opacity={0.35} transparent />
      <Block position={[9.5, 5.15, -2]} size={[9, 1.2, 0.08]} color="#8a9ba4" opacity={0.35} transparent />
      <Block position={[9.5, 5.78, -3]} size={[9, 0.08, 0.12]} color={C.violet} />
    </group>
  );
}

function CentralIsland({ products, onInspect }) {
  return (
    <group>
      <Block position={[0, 0.55, 5]} size={[6.4, 1.1, 2.5]} color="#303b44" metalness={0.72} />
      <Block position={[0, 1.15, 5]} size={[5.9, 0.12, 2.1]} color="#111a21" metalness={0.4} />
      <Block position={[0, 1.75, 5]} size={[5.4, 1, 0.12]} color="#54636c" metalness={0.8} />
      <TechCard product={products[20]} position={[-1.5, 2.8, 5]} width={1.8} height={2.2} accent={C.cyan} onInspect={onInspect} />
      <TechCard product={products[21]} position={[1.5, 2.8, 5]} width={1.8} height={2.2} accent={C.violet} onInspect={onInspect} />
    </group>
  );
}

function DisplayTower({ product, position, accent, onInspect }) {
  return (
    <group position={position}>
      <Block position={[0, 0.4, 0]} size={[1.8, 0.8, 1.8]} color="#303a42" metalness={0.82} />
      <Block position={[0, 1.75, 0]} size={[0.18, 2.1, 0.18]} color={C.titanium} metalness={0.9} />
      <Block position={[0, 2.8, 0]} size={[1.25, 0.15, 0.65]} color="#52616a" metalness={0.82} />
      <TechCard product={product} position={[0, 3.1, 0.18]} width={1.7} height={2.1} accent={accent} onInspect={onInspect} />
      <pointLight position={[0, 3.2, 1]} color={accent} intensity={0.25} distance={4} />
    </group>
  );
}

export function FutureGallery({ products = [], onInspect }) {
  const roomProducts = pickRoomProducts(products, [], 26);

  return (
    <group>
      <color attach="background" args={["#101820"]} />
      <fog attach="fog" args={["#101820", 45, 105]} />

      <ambientLight intensity={0.55} color="#a9bdc8" />
      <hemisphereLight args={["#8fa7b8", "#111820", 0.75]} />
      <directionalLight position={[-10, 18, 12]} intensity={1.1} color="#dce9f2" castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} />
      <directionalLight position={[12, 12, -8]} intensity={0.45} color="#8ba9c3" />
      <pointLight position={[-10, 8, 0]} intensity={0.65} color={C.cyan} distance={28} />
      <pointLight position={[10, 8, -2]} intensity={0.55} color={C.violet} distance={28} />
      <pointLight position={[0, 12, 0]} intensity={0.6} color="#d8e6ec" distance={30} />

      <MuseumFloor />
      <MonumentalEntrance />
      <MuseumWalls />
      <GeometricCanopy />

      <RearPortals products={roomProducts} onInspect={onInspect} />
      <LeftSuspendedGallery products={roomProducts} onInspect={onInspect} />
      <RightTitaniumGallery products={roomProducts} onInspect={onInspect} />
      <ObsidianMonolith />
      <ExhibitionBridges />
      <CentralIsland products={roomProducts} onInspect={onInspect} />

      <DisplayTower product={roomProducts[22]} position={[-7.5, 0, 5]} accent={C.cyan} onInspect={onInspect} />
      <DisplayTower product={roomProducts[23]} position={[-7.5, 0, -7]} accent={C.violet} onInspect={onInspect} />
      <DisplayTower product={roomProducts[24]} position={[7.5, 0, 5]} accent={C.cyan} onInspect={onInspect} />
      <DisplayTower product={roomProducts[25]} position={[7.5, 0, -7]} accent={C.violet} onInspect={onInspect} />

      {[-16, 16].flatMap((x) => [10, 3, -4, -11].map((z) => (
        <group key={`${x}-${z}`}>
          <Block position={[x, 6.75, z]} size={[0.7, 13.5, 0.7]} color="#46545e" metalness={0.82} />
          <Block position={[x, 13.6, z]} size={[1, 0.35, 1]} color={C.titanium} metalness={0.85} />
          <Block position={[x, 0.35, z]} size={[1, 0.7, 1]} color="#303b43" metalness={0.7} />
        </group>
      )))}

      <Block position={[0, 0.08, 13.4]} size={[35.5, 0.08, 0.25]} color={C.cyan} />
      <Block position={[0, 0.08, -13.4]} size={[35.5, 0.08, 0.25]} color={C.violet} />
    </group>
  );
}