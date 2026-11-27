import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  OrbitControls,
  RoundedBox,
  Html,
  useTexture
} from "@react-three/drei";
import * as THREE from "three";

/* =========================================================
   ROOM 2 - ARCHITECTURAL PRODUCT GALLERY
   All components are local to this file.
   Shared showroom components are not modified.
========================================================= */

const ROOM = {
  width: 50,
  depth: 54,
  height: 12,
  centerZ: 0,
  rearZ: -27,
  frontZ: 27
};


// Procedural architectural surface texture generator.
function createGalleryTexture(seed, repeatX, repeatY) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;

  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#d0d0d0";
  ctx.fillRect(0, 0, 512, 512);

  let state = seed >>> 0;

  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };

  for (let i = 0; i < 18000; i++) {
    const value = random();
    const alpha = 0.025 + random() * 0.10;

    ctx.fillStyle = value > 0.5
      ? `rgba(255,255,255,${alpha})`
      : `rgba(35,35,35,${alpha})`;

    const x = random() * 512;
    const y = random() * 512;
    const size = 1 + random() * 3;

    ctx.fillRect(x, y, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);

  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = 8;
  texture.colorSpace = THREE.SRGBColorSpace;

  return texture;
}

const floorTexture = createGalleryTexture(101, 8, 9);
const wallTexture = createGalleryTexture(202, 7, 4);
const darkWallTexture = createGalleryTexture(303, 6, 3);
const ceilingTexture = createGalleryTexture(404, 8, 7);
const materials = {
  floor: new THREE.MeshStandardMaterial({
    color: "#77716a",
    map: floorTexture,
    bumpMap: floorTexture,
    bumpScale: 0.075,
    roughness: 0.36,
    metalness: 0.10
  }),
  wall: new THREE.MeshStandardMaterial({
    color: "#b9ad9a",
    map: wallTexture,
    bumpMap: wallTexture,
    bumpScale: 0.035,
    roughness: 0.91
  }),
  darkWall: new THREE.MeshStandardMaterial({
    color: "#343638",
    map: darkWallTexture,
    bumpMap: darkWallTexture,
    bumpScale: 0.025,
    roughness: 0.88
  }),
  ceiling: new THREE.MeshStandardMaterial({
    color: "#d4cbbb",
    map: ceilingTexture,
    bumpMap: ceilingTexture,
    bumpScale: 0.025,
    roughness: 0.94
  }),
  brass: new THREE.MeshStandardMaterial({
    color: "#b18b50",
    metalness: 0.78,
    roughness: 0.24
  }),
  wood: new THREE.MeshStandardMaterial({
    color: "#634a36",
    roughness: 0.68
  }),
  blackMetal: new THREE.MeshStandardMaterial({
    color: "#25292b",
    metalness: 0.68,
    roughness: 0.3
  }),
  stone: new THREE.MeshStandardMaterial({
    color: "#aaa194",
    roughness: 0.4,
    metalness: 0.05
  }),
  glass: new THREE.MeshPhysicalMaterial({
    color: "#dce5e5",
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.24,
    transmission: 0.35
  })
};

const fallbackImage =
  "data:image/svg+xml;charset=UTF-8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
      <rect width="512" height="512" fill="#343638"/>
      <circle cx="256" cy="220" r="95" fill="#b18b50" opacity=".65"/>
      <text x="256" y="390" text-anchor="middle" fill="#ffffff"
        font-family="Arial" font-size="25">PRORETAIL</text>
    </svg>`
  );

function getProductImage(product) {
  return (
    product?.image ||
    product?.imageUrl ||
    product?.thumbnail ||
    product?.images?.[0] ||
    fallbackImage
  );
}

function getProductName(product, index) {
  return product?.name || product?.title || `Featured Product ${index + 1}`;
}

function ProductTexture({ product, index, rectangular = false }) {
  const texture = useTexture(getProductImage(product));

  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  return (
    <mesh>
      {rectangular ? (
        <planeGeometry args={[1.55, 1.55]} />
      ) : (
        <circleGeometry args={[0.72, 72]} />
      )}
      <meshStandardMaterial
        map={texture}
        roughness={0.42}
        metalness={0.02}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

/* =========================================================
   INTERACTIVE CIRCULAR PRODUCT DISPLAY

   - No automatic rotation
   - User manually drags horizontally
   - Rotation is restricted to Y axis
   - Smooth movement and gradual stop
   - Same product image on both sides
   - Circle geometry clips image edges
========================================================= */

function HangingCircularCard({ product, position, index, onInspect }) {
  const groupRef = useRef(null);
  const targetRotation = useRef(0);
  const dragState = useRef({
    active: false,
    lastX: 0
  });

  const image = getProductImage(product);
  const name = getProductName(product, index);

  function startDrag(event) {
    event.stopPropagation();
    dragState.current.active = true;
    dragState.current.lastX = event.nativeEvent.clientX;

    if (event.target?.setPointerCapture) {
      event.target.setPointerCapture(event.pointerId);
    }
  }

  function moveDrag(event) {
    if (!dragState.current.active) return;

    event.stopPropagation();

    const currentX = event.nativeEvent.clientX;
    const delta = currentX - dragState.current.lastX;

    dragState.current.lastX = currentX;

    targetRotation.current += delta * 0.008;
  }

  function stopDrag(event) {
    dragState.current.active = false;

    if (event.target?.releasePointerCapture) {
      try {
        event.target.releasePointerCapture(event.pointerId);
      } catch {
        // Pointer capture may already have been released.
      }
    }
  }

  useFrame(() => {
    if (!groupRef.current) return;

    const difference =
      targetRotation.current - groupRef.current.rotation.y;

    groupRef.current.rotation.y += difference * 0.11;
  });

  return (
    <group position={position}>
      {/* Hanging thread */}
      <mesh position={[0, -0.43, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.86, 8]} />
        <primitive object={materials.brass} attach="material" />
      </mesh>

      {/* Brass top connector */}
      <mesh position={[0, -0.86, 0]}>
        <sphereGeometry args={[0.075, 16, 16]} />
        <primitive object={materials.brass} attach="material" />
      </mesh>

      <group ref={groupRef} position={[0, -1.52, 0]}>
        {/* Card outer structure */}
        <mesh>
          <cylinderGeometry args={[0.82, 0.82, 0.095, 64]} />
          <primitive object={materials.brass} attach="material" />
        </mesh>

        {/* Front image */}
        <group position={[0, 0, 0.052]}>
          <mesh
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onPointerUp={stopDrag}
            onPointerCancel={stopDrag}
            onClick={(event) => {
              event.stopPropagation();
              if (onInspect) onInspect(product);
            }}
          >
            <circleGeometry args={[0.735, 72]} />
            <meshBasicMaterial
              color="#ffffff"
              transparent
              opacity={0}
            />
          </mesh>

          <ProductTexture product={product} index={index} />
        </group>

        {/* Back image - same product */}
        <group rotation={[0, Math.PI, 0]} position={[0, 0, -0.052]}>
          <ProductTexture product={product} index={index} />
        </group>

        {/* Outer decorative rings */}
        <mesh position={[0, 0, 0.065]}>
          <torusGeometry args={[0.77, 0.018, 8, 80]} />
          <primitive object={materials.brass} attach="material" />
        </mesh>

        <mesh position={[0, 0, -0.065]} rotation={[0, Math.PI, 0]}>
          <torusGeometry args={[0.77, 0.018, 8, 80]} />
          <primitive object={materials.brass} attach="material" />
        </mesh>

        {/* Product label */}
      </group>
    </group>
  );
}

/* =========================================================
   RECTANGULAR PRODUCT DISPLAY
========================================================= */

function RectangularProductCard({ product, position, index, rotation = [0, 0, 0], onInspect }) {
  const name = getProductName(product, index);

  const magnetRef = useRef(null);
  const magnetTarget = useRef({
    x: 0,
    y: 0,
    rx: 0,
    ry: 0
  });

  useFrame((_, delta) => {
    if (!magnetRef.current) return;

    const target = magnetTarget.current;
    const speed = 9;

    magnetRef.current.position.x = THREE.MathUtils.damp(
      magnetRef.current.position.x,
      target.x,
      speed,
      delta
    );

    magnetRef.current.position.y = THREE.MathUtils.damp(
      magnetRef.current.position.y,
      target.y,
      speed,
      delta
    );

    magnetRef.current.rotation.x = THREE.MathUtils.damp(
      magnetRef.current.rotation.x,
      target.rx,
      speed,
      delta
    );

    magnetRef.current.rotation.y = THREE.MathUtils.damp(
      magnetRef.current.rotation.y,
      target.ry,
      speed,
      delta
    );
  });

  const fastenerPositions = [
    [-0.91, 1.13], [0.91, 1.13],
    [-0.91, -1.13], [0.91, -1.13],
    [-0.91, 0], [0.91, 0]
  ];

  return (
    <group position={position} rotation={rotation}>
      <group ref={magnetRef}>

      {/* Deep rear mounting plate */}
      <RoundedBox
        args={[1.98, 2.48, 0.10]}
        radius={0.075}
        smoothness={8}
        position={[0, 0, -0.16]}
      >
        <meshStandardMaterial
          color="#20282d"
          metalness={0.88}
          roughness={0.30}
        />
      </RoundedBox>

      {/* Rear inset panel */}
      <RoundedBox
        args={[1.76, 2.24, 0.045]}
        radius={0.045}
        smoothness={6}
        position={[0, 0, -0.102]}
      >
        <meshStandardMaterial
          color="#444d51"
          metalness={0.72}
          roughness={0.38}
        />
      </RoundedBox>

      {/* Main structural frame */}
      <RoundedBox
        args={[2.13, 2.63, 0.17]}
        radius={0.10}
        smoothness={10}
      >
        <meshStandardMaterial
          color="#202629"
          metalness={0.91}
          roughness={0.23}
        />
      </RoundedBox>

      {/* Brushed champagne-metal outer rim */}
      <RoundedBox
        args={[2.04, 2.54, 0.055]}
        radius={0.085}
        smoothness={8}
        position={[0, 0, 0.091]}
      >
        <meshStandardMaterial
          color="#b99b68"
          metalness={0.94}
          roughness={0.24}
        />
      </RoundedBox>

      {/* Inner dark recessed border */}
      <RoundedBox
        args={[1.91, 2.41, 0.045]}
        radius={0.065}
        smoothness={8}
        position={[0, 0, 0.12]}
      >
        <meshStandardMaterial
          color="#111719"
          metalness={0.78}
          roughness={0.25}
        />
      </RoundedBox>

      {/* Inner silver retaining frame */}
      <RoundedBox
        args={[1.83, 2.30, 0.035]}
        radius={0.05}
        smoothness={8}
        position={[0, 0, 0.145]}
      >
        <meshStandardMaterial
          color="#aab3b5"
          metalness={0.96}
          roughness={0.18}
        />
      </RoundedBox>

      {/* Recessed product display backing */}
      <mesh position={[0, 0.19, 0.166]}>
        <planeGeometry args={[1.75, 1.91]} />
        <meshStandardMaterial
          color="#d7d5ce"
          roughness={0.82}
          metalness={0.04}
        />
      </mesh>

      {/* Product image */}
      <group position={[0, 0.19, 0.177]}>
        <mesh
          onPointerMove={(event) => {
            const uv = event.uv;
            if (!uv) return;

            const target = magnetTarget.current;

            target.x = (uv.x - 0.5) * 0.075;
            target.y = (uv.y - 0.5) * 0.075;

            target.rx = -(uv.y - 0.5) * 0.045;
            target.ry = (uv.x - 0.5) * 0.045;
          }}
          onPointerOut={() => {
            magnetTarget.current.x = 0;
            magnetTarget.current.y = 0;
            magnetTarget.current.rx = 0;
            magnetTarget.current.ry = 0;
          }}
          onClick={(event) => {
            event.stopPropagation();
            onInspect?.(product);
          }}
        >
          <planeGeometry args={[1.75, 1.91]} />
          <meshBasicMaterial transparent opacity={0} />
        </mesh>

        <ProductTexture
          product={product}
          index={index}
          rectangular
        />
      </group>

      {/* Clear protective glass */}
      <mesh position={[0, 0.19, 0.192]}>
        <planeGeometry args={[1.79, 1.95]} />
        <meshPhysicalMaterial
          color="#eef7f7"
          transparent
          opacity={0.105}
          roughness={0.045}
          metalness={0.08}
          clearcoat={1}
          clearcoatRoughness={0.025}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      {/* Upper and lower precision retaining rails */}
      {[-1, 1].map((side) => (
        <mesh
          key={`card-horizontal-rail-${side}`}
          position={[0, side * 1.19, 0.17]}
        >
          <boxGeometry args={[1.79, 0.035, 0.055]} />
          <meshStandardMaterial
            color="#d0b47e"
            metalness={0.96}
            roughness={0.19}
          />
        </mesh>
      ))}

      {/* Side retaining rails */}
      {[-1, 1].map((side) => (
        <mesh
          key={`card-vertical-rail-${side}`}
          position={[side * 0.91, 0, 0.17]}
        >
          <boxGeometry args={[0.035, 2.30, 0.055]} />
          <meshStandardMaterial
            color="#b6a078"
            metalness={0.95}
            roughness={0.22}
          />
        </mesh>
      ))}

      {/* Six visible precision fasteners */}
      {fastenerPositions.map(([x, y], boltIndex) => (
        <group
          key={`card-fastener-${boltIndex}`}
          position={[x, y, 0.205]}
        >
          <cylinderGeometry args={[0.045, 0.045, 0.018, 20]} />
          <meshStandardMaterial
            color="#d2d5d2"
            metalness={1}
            roughness={0.16}
          />
        </group>
      ))}

      {/* Fastener heads */}
      {fastenerPositions.map(([x, y], boltIndex) => (
        <mesh
          key={`card-fastener-head-${boltIndex}`}
          position={[x, y, 0.218]}
        >
          <cylinderGeometry args={[0.025, 0.025, 0.012, 16]} />
          <meshStandardMaterial
            color="#333b3e"
            metalness={0.95}
            roughness={0.22}
          />
        </mesh>
      ))}

      {/* Bottom information label housing */}
      <RoundedBox
        args={[1.72, 0.27, 0.055]}
        radius={0.025}
        smoothness={5}
        position={[0, -1.075, 0.17]}
      >
        <meshStandardMaterial
          color="#101719"
          metalness={0.68}
          roughness={0.28}
        />
      </RoundedBox>

      {/* Four independent heavy-duty mounting brackets */}
      {[-1, 1].map((x) =>
        [-1, 1].map((y) => (
          <group
            key={`mount-${x}-${y}`}
            position={[x * 0.73, y * 0.87, -0.22]}
          >
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.065, 0.065, 0.40, 20]} />
              <meshStandardMaterial
                color="#9ba7aa"
                metalness={0.96}
                roughness={0.19}
              />
            </mesh>

            <mesh position={[0, 0, -0.23]}>
              <cylinderGeometry args={[0.115, 0.115, 0.075, 24]} />
              <meshStandardMaterial
                color="#6f7a7e"
                metalness={0.94}
                roughness={0.22}
              />
            </mesh>

            <mesh position={[0, 0, -0.275]}>
              <cylinderGeometry args={[0.075, 0.075, 0.025, 20]} />
              <meshStandardMaterial
                color="#c1a16c"
                metalness={0.96}
                roughness={0.20}
              />
            </mesh>
          </group>
        ))
      )}

      {/* Rear horizontal reinforcement bars */}
      {[-0.82, 0.82].map((y) => (
        <mesh
          key={`rear-reinforcement-${y}`}
          position={[0, y, -0.225]}
        >
          <boxGeometry args={[1.45, 0.065, 0.065]} />
          <meshStandardMaterial
            color="#879195"
            metalness={0.92}
            roughness={0.25}
          />
        </mesh>
      ))}

      {/* Rear vertical reinforcement */}
      <mesh position={[0, 0, -0.225]}>
        <boxGeometry args={[0.075, 1.65, 0.07]} />
        <meshStandardMaterial
          color="#879195"
          metalness={0.92}
          roughness={0.25}
        />
      </mesh>

      </group>
    </group>
  );
}

/* =========================================================
   ARCHITECTURAL ROOM STRUCTURE
========================================================= */



function RoomShell() {
  return (
    <group>
      {/* Expanded architectural stone floor */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, ROOM.centerZ]}
        receiveShadow
      >
        <planeGeometry args={[ROOM.width, ROOM.depth]} />
        <primitive object={materials.floor} attach="material" />
      </mesh>

      {/* Premium stone floor inlay grid */}
      {[-20, -10, 0, 10, 20].map((x) => (
        <mesh key={`floor-x-${x}`} position={[x, 0.012, ROOM.centerZ]}>
          <boxGeometry args={[0.025, 0.012, ROOM.depth]} />
          <primitive object={materials.brass} attach="material" />
        </mesh>
      ))}

      {[-10, -2, 6, 14, 22].map((z) => (
        <mesh key={`floor-z-${z}`} position={[0, 0.013, z]}>
          <boxGeometry args={[ROOM.width, 0.012, 0.025]} />
          <primitive object={materials.brass} attach="material" />
        </mesh>
      ))}

      {/* Floor perimeter detailing */}
      {[-1, 1].map((side) => (
        <mesh key={`floor-side-trim-${side}`}
          position={[side * 24.5, 0.025, ROOM.centerZ]}>
          <boxGeometry args={[0.07, 0.025, ROOM.depth - 2]} />
          <primitive object={materials.blackMetal} attach="material" />
        </mesh>
      ))}

      {[-1, 1].map((side) => (
        <mesh key={`floor-end-trim-${side}`}
          position={[0, 0.025, ROOM.centerZ + side * 20.5]}>
          <boxGeometry args={[ROOM.width - 2, 0.025, 0.07]} />
          <primitive object={materials.blackMetal} attach="material" />
        </mesh>
      ))}

      {/* Rear wall: fixed to preserve product-card mounting positions */}
      <mesh position={[0, ROOM.height / 2, ROOM.rearZ]}>
        <boxGeometry args={[ROOM.width, ROOM.height, 0.45]} />
        <primitive object={materials.wall} attach="material" />
      </mesh>

      {/* Expanded side walls */}
      <mesh position={[-25, ROOM.height / 2, ROOM.centerZ]}>
        <boxGeometry args={[0.45, ROOM.height, ROOM.depth]} />
        <primitive object={materials.wall} attach="material" />
      </mesh>

      <mesh position={[25, ROOM.height / 2, ROOM.centerZ]}>
        <boxGeometry args={[0.45, ROOM.height, ROOM.depth]} />
        <primitive object={materials.wall} attach="material" />
      </mesh>

      {/* Continuous front wall - no entrance, no gate, no opening */}
      <mesh
        position={[0, ROOM.height / 2, ROOM.frontZ]}
        receiveShadow
      >
        <boxGeometry args={[ROOM.width, ROOM.height, 0.45]} />
        <primitive object={materials.wall} attach="material" />
      </mesh>

      {/* Front wall architectural horizontal bands */}
      {[-1, 1].map((side) => (
        <mesh
          key={`front-wall-band-${side}`}
          position={[0, side === 1 ? 11.45 : 0.62, ROOM.frontZ - 0.245]}
        >
          <boxGeometry args={[ROOM.width - 0.6, 0.12, 0.08]} />
          <primitive object={materials.brass} attach="material" />
        </mesh>
      ))}

      {/* Front wall vertical architectural reveals */}
      {[-22, -14, -6, 2, 10, 18, 22].map((x) => (
        <mesh
          key={`front-wall-reveal-${x}`}
          position={[x, 6, ROOM.frontZ - 0.245]}
        >
          <boxGeometry args={[0.045, 9.8, 0.075]} />
          <primitive object={materials.blackMetal} attach="material" />
        </mesh>
      ))}

      

      {/* Extended ceiling */}
      <mesh position={[0, ROOM.height, ROOM.centerZ]}>
        <boxGeometry args={[ROOM.width, 0.5, ROOM.depth]} />
        <primitive object={materials.ceiling} attach="material" />
      </mesh>

      {/* Structural ceiling beams */}
      {[-20, -10, 0, 10, 20].map((x) => (
        <mesh key={`beam-${x}`}
          position={[x, ROOM.height - 0.32, ROOM.centerZ]}>
          <boxGeometry args={[0.16, 0.16, ROOM.depth]} />
          <primitive object={materials.wood} attach="material" />
        </mesh>
      ))}

      {/* Architectural wall skirting */}
      {[-1, 1].map((side) => (
        <mesh key={`wall-skirt-${side}`}
          position={[side * 24.72, 0.32, ROOM.centerZ]}>
          <boxGeometry args={[0.10, 0.48, ROOM.depth]} />
          <primitive object={materials.blackMetal} attach="material" />
        </mesh>
      ))}

      <mesh position={[0, 0.32, -14.72]}>
        <boxGeometry args={[ROOM.width - 0.5, 0.48, 0.10]} />
        <primitive object={materials.blackMetal} attach="material" />
      </mesh>

      {/* Layered ceiling perimeter trim */}
      {[-1, 1].map((side) => (
        <mesh key={`ceiling-side-trim-${side}`}
          position={[side * 24.4, ROOM.height - 0.55, ROOM.centerZ]}>
          <boxGeometry args={[0.18, 0.18, ROOM.depth]} />
          <primitive object={materials.wood} attach="material" />
        </mesh>
      ))}

      {[-1, 1].map((side) => (
        <mesh key={`ceiling-end-trim-${side}`}
          position={[0, ROOM.height - 0.55, ROOM.centerZ + side * 20.4]}>
          <boxGeometry args={[ROOM.width, 0.18, 0.18]} />
          <primitive object={materials.wood} attach="material" />
        </mesh>
      ))}

      {/* Recessed-style ceiling light strips */}
      {[-15, -5, 5, 15].map((x) => (
        <mesh key={`ceiling-light-strip-${x}`}
          position={[x, ROOM.height - 0.72, ROOM.centerZ]}>
          <boxGeometry args={[0.055, 0.025, ROOM.depth - 5]} />
          <meshBasicMaterial color="#f4e4c5" />
        </mesh>
      ))}

      {/* Expanded side-wall architectural panels */}
      {[-23, -15, -7, 1, 9, 17, 25].map((z) => (
        <group key={`left-panel-${z}`}
          position={[-24.72, 5.8, z]}>
          <mesh>
            <boxGeometry args={[0.06, 7.2, 4.2]} />
            <primitive object={materials.darkWall} attach="material" />
          </mesh>
          <mesh position={[0.05, 0, 0]}>
            <boxGeometry args={[0.04, 6.7, 3.7]} />
            <primitive object={materials.wall} attach="material" />
          </mesh>
          <mesh position={[0.08, 0, 0]}>
            <boxGeometry args={[0.035, 6.2, 0.045]} />
            <primitive object={materials.brass} attach="material" />
          </mesh>
        </group>
      ))}

      {[-23, -15, -7, 1, 9, 17, 25].map((z) => (
        <group key={`right-panel-${z}`}
          position={[24.72, 5.8, z]}>
          <mesh>
            <boxGeometry args={[0.06, 7.2, 4.2]} />
            <primitive object={materials.darkWall} attach="material" />
          </mesh>
          <mesh position={[-0.05, 0, 0]}>
            <boxGeometry args={[0.04, 6.7, 3.7]} />
            <primitive object={materials.wall} attach="material" />
          </mesh>
          <mesh position={[-0.08, 0, 0]}>
            <boxGeometry args={[0.035, 6.2, 0.045]} />
            <primitive object={materials.brass} attach="material" />
          </mesh>
        </group>
      ))}

      {/* Additional layered side-wall architectural detailing */}
      {[-1, 1].map((side) => (
        <group key={`side-wall-detail-${side}`}>
          {[0.72, 11.25].map((y) => (
            <mesh
              key={`side-wall-horizontal-${side}-${y}`}
              position={[side * 24.70, y, ROOM.centerZ]}
            >
              <boxGeometry args={[0.11, 0.13, ROOM.depth - 1]} />
              <primitive object={materials.brass} attach="material" />
            </mesh>
          ))}

          {[-21, -13, -5, 3, 11, 19].map((z) => (
            <group
              key={`side-wall-joint-${side}-${z}`}
              position={[side * 24.69, 5.8, z]}
            >
              <mesh>
                <boxGeometry args={[0.055, 6.8, 0.055]} />
                <primitive object={materials.blackMetal} attach="material" />
              </mesh>

              <mesh position={[side * 0.035, 0, 0]}>
                <boxGeometry args={[0.025, 6.4, 0.018]} />
                <primitive object={materials.brass} attach="material" />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      {/* Rear feature wall */}
      <mesh position={[0, 6.2, -14.72]}>
        <boxGeometry args={[20, 8.4, 0.12]} />
        <primitive object={materials.darkWall} attach="material" />
      </mesh>

      <mesh position={[0, 6.2, -14.62]}>
        <boxGeometry args={[19.2, 7.8, 0.05]} />
        <meshStandardMaterial
          color="#a99a82"
          roughness={0.9}
        />
      </mesh>

      {/* Room title */}
      <Html
        position={[0, 9.7, -14.5]}
        center
        distanceFactor={16}
        style={{ pointerEvents: "none" }}
      >
        <div style={{
          color: "#292724",
          fontFamily: "Georgia, serif",
          fontSize: "25px",
          letterSpacing: "5px",
          whiteSpace: "nowrap",
          textAlign: "center"
        }}>
          ARCHITECTURAL GALLERY
          <div style={{
            fontFamily: "Arial",
            fontSize: "9px",
            letterSpacing: "4px",
            marginTop: "8px"
          }}>
            PRORETAIL COLLECTION
          </div>
        </div>
      </Html>
    </group>
  );
}

/* =========================================================
   DISPLAY TABLES
========================================================= */

function DisplayTable({ position, width = 4.2, depth = 2.2 }) {
  const cornerX = width * 0.43;
  const cornerZ = depth * 0.40;

  return (
    <group position={position}>

      {/* Heavy structural lower chassis */}
      <RoundedBox
        args={[width * 0.72, 0.16, depth * 0.70]}
        radius={0.055}
        smoothness={8}
        position={[0, 0.12, 0]}
      >
        <meshStandardMaterial
          color="#171d20"
          metalness={0.91}
          roughness={0.28}
        />
      </RoundedBox>

      {/* Floor contact feet */}
      {[-1, 1].map((x) =>
        [-1, 1].map((z) => (
          <group
            key={`table-foot-${x}-${z}`}
            position={[x * cornerX, 0, z * cornerZ]}
          >
            <mesh position={[0, 0.09, 0]}>
              <boxGeometry args={[0.30, 0.18, 0.30]} />
              <meshStandardMaterial
                color="#111719"
                metalness={0.90}
                roughness={0.28}
              />
            </mesh>

            <mesh position={[0, 0.20, 0]}>
              <boxGeometry args={[0.18, 0.12, 0.18]} />
              <meshStandardMaterial
                color="#b18d56"
                metalness={0.95}
                roughness={0.20}
              />
            </mesh>

            <mesh position={[0, 0.91, 0]}>
              <boxGeometry args={[0.13, 1.45, 0.13]} />
              <meshStandardMaterial
                color="#41494c"
                metalness={0.94}
                roughness={0.24}
              />
            </mesh>

            <mesh position={[0, 1.59, 0]}>
              <boxGeometry args={[0.20, 0.11, 0.20]} />
              <meshStandardMaterial
                color="#c0a16b"
                metalness={0.95}
                roughness={0.18}
              />
            </mesh>
          </group>
        ))
      )}

      {/* Central sculpted pedestal */}
      <RoundedBox
        args={[width * 0.43, 1.26, depth * 0.47]}
        radius={0.09}
        smoothness={10}
        position={[0, 0.86, 0]}
      >
        <meshStandardMaterial
          color="#39332e"
          metalness={0.20}
          roughness={0.38}
        />
      </RoundedBox>

      {/* Pedestal front decorative panels */}
      {[-1, 1].map((side) => (
        <mesh
          key={`table-panel-${side}`}
          position={[side * width * 0.13, 0.88, depth * 0.237]}
        >
          <boxGeometry args={[0.055, 0.95, 0.035]} />
          <meshStandardMaterial
            color="#c3a16b"
            metalness={0.96}
            roughness={0.20}
          />
        </mesh>
      ))}

      {/* Structural cross braces */}
      <mesh position={[0, 1.42, 0]}>
        <boxGeometry args={[width * 0.83, 0.075, 0.09]} />
        <meshStandardMaterial
          color="#777e80"
          metalness={0.91}
          roughness={0.26}
        />
      </mesh>

      <mesh
        position={[0, 1.42, 0]}
        rotation={[0, Math.PI / 2, 0]}
      >
        <boxGeometry args={[depth * 0.72, 0.075, 0.09]} />
        <meshStandardMaterial
          color="#777e80"
          metalness={0.91}
          roughness={0.26}
        />
      </mesh>

      {/* Thick natural stone countertop */}
      <RoundedBox
        args={[width, 0.25, depth]}
        radius={0.10}
        smoothness={12}
        position={[0, 1.69, 0]}
      >
        <meshStandardMaterial
          color="#a49d91"
          metalness={0.08}
          roughness={0.30}
        />
      </RoundedBox>

      {/* Dark inset stone surface */}
      <RoundedBox
        args={[width - 0.20, 0.045, depth - 0.20]}
        radius={0.065}
        smoothness={10}
        position={[0, 1.826, 0]}
      >
        <meshStandardMaterial
          color="#282e30"
          metalness={0.32}
          roughness={0.20}
        />
      </RoundedBox>

      {/* Premium metal perimeter band */}
      <mesh position={[0, 1.62, 0]}>
        <boxGeometry args={[width + 0.035, 0.055, depth + 0.035]} />
        <meshStandardMaterial
          color="#b18a4a"
          metalness={0.97}
          roughness={0.19}
        />
      </mesh>

      {/* Thin tabletop edge highlight */}
      <mesh position={[0, 1.76, depth * 0.495]}>
        <boxGeometry args={[width - 0.16, 0.025, 0.018]} />
        <meshStandardMaterial
          color="#e0c18a"
          metalness={0.98}
          roughness={0.16}
        />
      </mesh>

      {/* Recessed glass-like top finish */}
      <mesh position={[0, 1.852, 0]}>
        <boxGeometry args={[width - 0.27, 0.012, depth - 0.27]} />
        <meshPhysicalMaterial
          color="#d7e1e1"
          transparent
          opacity={0.12}
          roughness={0.07}
          metalness={0.08}
          clearcoat={1}
          clearcoatRoughness={0.04}
        />
      </mesh>

      {/* Corner metal fasteners */}
      {[-1, 1].map((x) =>
        [-1, 1].map((z) => (
          <group
            key={`table-bolt-${x}-${z}`}
            position={[x * width * 0.455, 1.86, z * depth * 0.445]}
          >
            <mesh>
              <cylinderGeometry args={[0.045, 0.045, 0.025, 20]} />
              <meshStandardMaterial
                color="#d0b17b"
                metalness={1}
                roughness={0.15}
              />
            </mesh>

            <mesh position={[0, 0.015, 0]}>
              <cylinderGeometry args={[0.018, 0.018, 0.008, 12]} />
              <meshStandardMaterial
                color="#313638"
                metalness={0.9}
                roughness={0.2}
              />
            </mesh>
          </group>
        ))
      )}

      {/* Subtle under-counter illumination */}
      <mesh position={[0, 1.48, 0]}>
        <boxGeometry args={[width * 0.84, 0.025, depth * 0.84]} />
        <meshBasicMaterial
          color="#d5b47c"
          transparent
          opacity={0.32}
        />
      </mesh>

    </group>
  );
}

/* =========================================================
   METAL DISPLAY RACKS
========================================================= */

function DisplayRack({ position, rotation = [0, 0, 0] }) {
  return (
    <group position={position} rotation={rotation}>
      {/* Vertical supports */}
      {[-1.5, 1.5].map((x) => (
        <mesh key={`rack-post-${x}`} position={[x, 2.2, 0]}>
          <cylinderGeometry args={[0.055, 0.055, 4.4, 12]} />
          <primitive object={materials.blackMetal} attach="material" />
        </mesh>
      ))}

      {/* Horizontal rails */}
      {[0.5, 2.2, 3.9].map((y) => (
        <mesh key={`rack-rail-${y}`} position={[0, y, 0]}>
          <cylinderGeometry
            args={[0.045, 0.045, 3.05, 12]}
            rotation={[0, 0, Math.PI / 2]}
          />
          <primitive object={materials.brass} attach="material" />
        </mesh>
      ))}

      {/* Hanging hooks */}
      {[-1, 0, 1].map((x) => (
        <mesh key={`hook-${x}`} position={[x, 1.25, 0]}>
          <cylinderGeometry args={[0.025, 0.025, 0.5, 8]} />
          <primitive object={materials.brass} attach="material" />
        </mesh>
      ))}

      {/* Base */}
      <mesh position={[0, 0.08, 0]}>
        <boxGeometry args={[3.4, 0.16, 0.8]} />
        <primitive object={materials.blackMetal} attach="material" />
      </mesh>
    </group>
  );
}

/* =========================================================
   DECORATIVE ARCHES AND COLUMNS
========================================================= */

function ArchitecturalColumn({ position }) {
  return (
    <group position={position}>
      <mesh position={[0, 2.2, 0]}>
        <cylinderGeometry args={[0.42, 0.5, 4.4, 24]} />
        <meshStandardMaterial color="#b9ad9a" roughness={0.82} />
      </mesh>

      <mesh position={[0, 4.45, 0]}>
        <cylinderGeometry args={[0.62, 0.62, 0.18, 24]} />
        <primitive object={materials.brass} attach="material" />
      </mesh>

      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.62, 0.62, 0.24, 24]} />
        <primitive object={materials.stone} attach="material" />
      </mesh>
    </group>
  );
}

function DecorativeArch({ position }) {
  return (
    <group position={position}>
      <mesh position={[-2.1, 2.5, 0]}>
        <boxGeometry args={[0.28, 5, 0.42]} />
        <primitive object={materials.brass} attach="material" />
      </mesh>

      <mesh position={[2.1, 2.5, 0]}>
        <boxGeometry args={[0.28, 5, 0.42]} />
        <primitive object={materials.brass} attach="material" />
      </mesh>

      <mesh position={[0, 5, 0]}>
        <boxGeometry args={[4.5, 0.28, 0.42]} />
        <primitive object={materials.brass} attach="material" />
      </mesh>

      <mesh position={[0, 4.3, 0]}>
        <torusGeometry args={[2.05, 0.13, 12, 48, Math.PI]} />
        <primitive object={materials.brass} attach="material" />
      </mesh>
    </group>
  );
}

/* =========================================================
   CEILING PENDANT LIGHTS
========================================================= */

function PendantLight({ position }) {
  return (
    <group position={position}>
      <mesh position={[0, 1.2, 0]}>
        <cylinderGeometry args={[0.018, 0.018, 2.4, 8]} />
        <primitive object={materials.blackMetal} attach="material" />
      </mesh>

      <mesh position={[0, -0.1, 0]}>
        <cylinderGeometry args={[0.15, 0.65, 0.42, 32, 1, true]} />
        <primitive object={materials.brass} attach="material" />
      </mesh>

      <mesh position={[0, -0.34, 0]}>
        <circleGeometry args={[0.48, 32]} />
        <meshBasicMaterial
          color="#ffe4ad"
          side={THREE.DoubleSide}
        />
      </mesh>

      <pointLight
        position={[0, -0.45, 0]}
        intensity={24}
        distance={9}
        color="#ffe1b3"
        decay={2}
      />
    </group>
  );
}

/* =========================================================
   DECORATIVE OBJECTS
========================================================= */

function GalleryDecor({ position, type = 0 }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry
          args={type % 2 === 0 ? [0.32, 0.42, 1, 24] : [0.24, 0.3, 1, 24]}
        />
        <meshStandardMaterial
          color={type % 2 === 0 ? "#77766f" : "#9a8062"}
          roughness={0.48}
        />
      </mesh>

      <mesh position={[0, 1.12, 0]}>
        <sphereGeometry args={[0.3, 20, 16]} />
        <meshStandardMaterial
          color={type % 2 === 0 ? "#b18b50" : "#777e7b"}
          metalness={0.4}
          roughness={0.32}
        />
      </mesh>
    </group>
  );
}

/* =========================================================
   PRODUCT LAYOUT
========================================================= */

function RoomProductDisplays({ products, onInspect }) {
  const selected = Array.isArray(products) ? products.slice(0, 40) : [];

  const wallCards = [
    // Existing rear feature-wall card positions
    { p: [-14.7, 5.1, -13.8], r: [0, 0, 0] },
    { p: [-9.5, 5.1, -13.8], r: [0, 0, 0] },
    { p: [9.5, 5.1, -13.8], r: [0, 0, 0] },
    { p: [14.7, 5.1, -13.8], r: [0, 0, 0] },

    // Existing side-wall cards
    { p: [-24.65, 3.2, -11], r: [0, Math.PI / 2, 0] },
    { p: [-24.65, 6.5, -11], r: [0, Math.PI / 2, 0] },
    { p: [-24.65, 3.2, 1], r: [0, Math.PI / 2, 0] },
    { p: [-24.65, 6.5, 1], r: [0, Math.PI / 2, 0] },
    { p: [24.65, 3.2, -11], r: [0, -Math.PI / 2, 0] },
    { p: [24.65, 6.5, -11], r: [0, -Math.PI / 2, 0] },
    { p: [24.65, 3.2, 1], r: [0, -Math.PI / 2, 0] },
    { p: [24.65, 6.5, 1], r: [0, -Math.PI / 2, 0] },

    // Front wall - six columns, two rows, facing into the showroom
    { p: [-20, 3.2, 26.55], r: [0, Math.PI, 0] },
    { p: [-12, 3.2, 26.55], r: [0, Math.PI, 0] },
    { p: [-4, 3.2, 26.55], r: [0, Math.PI, 0] },
    { p: [4, 3.2, 26.55], r: [0, Math.PI, 0] },
    { p: [12, 3.2, 26.55], r: [0, Math.PI, 0] },
    { p: [20, 3.2, 26.55], r: [0, Math.PI, 0] },

    { p: [-20, 6.7, 26.55], r: [0, Math.PI, 0] },
    { p: [-12, 6.7, 26.55], r: [0, Math.PI, 0] },
    { p: [-4, 6.7, 26.55], r: [0, Math.PI, 0] },
    { p: [4, 6.7, 26.55], r: [0, Math.PI, 0] },
    { p: [12, 6.7, 26.55], r: [0, Math.PI, 0] },
    { p: [20, 6.7, 26.55], r: [0, Math.PI, 0] }
  ];

  const tableCards = [
    [-7.5, 3.1, -2.5],
    [0, 3.1, -2.5],
    [7.5, 3.1, -2.5],
    [-7.5, 3.1, 5],
    [0, 3.1, 5],
    [7.5, 3.1, 5],
    [-14, 3.1, 7],
    [14, 3.1, 7],
    [-14, 3.1, -5],
    [14, 3.1, -5]
  ];

  const tables = [
    { p: [-7.5, 0, -2.5], w: 4.2, d: 2.2 },
    { p: [0, 0, -2.5], w: 4.2, d: 2.2 },
    { p: [7.5, 0, -2.5], w: 4.2, d: 2.2 },
    { p: [-7.5, 0, 5], w: 4.2, d: 2.2 },
    { p: [0, 0, 5], w: 4.2, d: 2.2 },
    { p: [7.5, 0, 5], w: 4.2, d: 2.2 },
    { p: [-14, 0, 7], w: 3.6, d: 2 },
    { p: [14, 0, 7], w: 3.6, d: 2 },
    { p: [-14, 0, -5], w: 3.6, d: 2 },
    { p: [14, 0, -5], w: 3.6, d: 2 }
  ];

  return (
    <group>
      {tables.map((table, index) => (
        <DisplayTable
          key={`display-table-${index}`}
          position={table.p}
          width={table.w}
          depth={table.d}
        />
      ))}

      {wallCards.map((slot, index) => {
        const product = selected[index];
        if (!product) return null;

        return (
          <RectangularProductCard
            key={`wall-product-${index}`}
            product={product}
            position={slot.p}
            rotation={slot.r}
            index={index}
            onInspect={onInspect}
          />
        );
      })}

      {tableCards.map((position, index) => {
        const product = selected[index + wallCards.length];
        if (!product) return null;

        return (
          <RectangularProductCard
            key={`table-product-${index}`}
            product={product}
            position={position}
            rotation={[0, 0, 0]}
            index={index + wallCards.length}
            onInspect={onInspect}
          />
        );
      })}
    </group>
  );
}

/* =========================================================
   COMPLETE ROOM SCENE
========================================================= */

export function ElectronicsScene({ products = [], onInspect }) {
  const { camera } = useThree();
  useEffect(() => {
    // Rear interior starting position, close to the room's maximum safe zoom-out.
    // Camera and target share the same height for a straight horizontal view.
    camera.position.set(0, 6.2, -22);
    camera.fov = 58;
    camera.updateProjectionMatrix();
    camera.lookAt(0, 6.2, 0);
  }, [camera]);
  return (
    <group>
      <RoomShell />

      {/* Structural columns */}
      {[
        [-22.5, 0, -10],
        [-22.5, 0, 6],
        [-22.5, 0, 22],
        [22.5, 0, -10],
        [22.5, 0, 6],
        [22.5, 0, 22]
      ].map((position, index) => (
        <ArchitecturalColumn
          key={`column-${index}`}
          position={position}
        />
      ))}

      {/* Decorative arches */}
      <DecorativeArch position={[-11, 0, -13.5]} />
      <DecorativeArch position={[11, 0, -13.5]} />


      {/* Metal product racks */}
      <DisplayRack position={[-13, 0, 5]} rotation={[0, Math.PI / 2, 0]} />
      <DisplayRack position={[13, 0, 5]} rotation={[0, Math.PI / 2, 0]} />
      <DisplayRack position={[-13, 0, -5]} rotation={[0, Math.PI / 2, 0]} />
      <DisplayRack position={[13, 0, -5]} rotation={[0, Math.PI / 2, 0]} />

      {/* Decorative objects */}
      <GalleryDecor position={[-14, 0, -12]} type={0} />
      <GalleryDecor position={[14, 0, -12]} type={1} />
      <GalleryDecor position={[-14, 0, 11]} type={2} />
      <GalleryDecor position={[14, 0, 11]} type={3} />

      {/* Pendant lighting */}
      {[
        [-9, 9.4, -5],
        [-3, 9.4, -5],
        [3, 9.4, -5],
        [9, 9.4, -5],
        [-9, 9.4, 5],
        [-3, 9.4, 5],
        [3, 9.4, 5],
        [9, 9.4, 5]
      ].map((position, index) => (
        <PendantLight key={`pendant-${index}`} position={position} />
      ))}

      {/* Product displays */}
      <RoomProductDisplays
        products={products}
        onInspect={onInspect}
      />

      {/* Main architectural lighting */}
      <ambientLight intensity={0.55} color="#e8e1d5" />
      <hemisphereLight
        skyColor="#f3eadb"
        groundColor="#62584c"
        intensity={1.1}
      />

      <directionalLight
        position={[0, 9, 7]}
        intensity={1.4}
        color="#fff0d6"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
      />

      <directionalLight
        position={[-10, 7, -8]}
        intensity={0.8}
        color="#d7e0ed"
      />

      <directionalLight
        position={[10, 6, 2]}
        intensity={0.7}
        color="#ffe0b1"
      />

      {/* Camera limits: keep the view inside the gallery */}
      <OrbitControls
        makeDefault
        target={[0, 6.2, 0]}
        enablePan={false}
        enableDamping
        dampingFactor={0.07}
        rotateSpeed={0.42}
        zoomSpeed={0.45}
        minDistance={10}
        maxDistance={23}
        minPolarAngle={1.48}
        maxPolarAngle={1.66}
        minAzimuthAngle={-0.85}
        maxAzimuthAngle={0.85}
      />
    </group>
  );
}

export default ElectronicsScene;




