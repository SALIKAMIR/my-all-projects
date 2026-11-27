import React, { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  Html,
  Image as DreiImage,
  OrbitControls,
  RoundedBox
} from "@react-three/drei";

const GOLD = '#c5a16d';

const DARK = '#211e1b';

function Metal({ color = GOLD }) {
  return <meshStandardMaterial color={color} metalness={0.8} roughness={0.23} />;
}

function RoomShell() {
  return (
    <group>
      <mesh position={[0, -0.12, 0]} receiveShadow>
        <boxGeometry args={[23, 0.2, 20]} />
        <meshStandardMaterial color="#39332d" roughness={0.32} />
      </mesh>

      <mesh position={[0, 4.5, -9.7]}>
        <boxGeometry args={[23, 9, 0.3]} />
        <meshStandardMaterial color="#28231f" roughness={0.8} />
      </mesh>

      <mesh position={[-11.3, 4.5, 0]}>
        <boxGeometry args={[0.3, 9, 20]} />
        <meshStandardMaterial color="#211e1c" />
      </mesh>

      <mesh position={[11.3, 4.5, 0]}>
        <boxGeometry args={[0.3, 9, 20]} />
        <meshStandardMaterial color="#211e1c" />
      </mesh>

      <mesh position={[0, 8.9, 0]}>
        <boxGeometry args={[22.8, 0.15, 19.5]} />
        <meshStandardMaterial color="#171615" />
      </mesh>

      {[-9, -6, -3, 0, 3, 6, 9].map((x, i) => (
        <mesh key={i} position={[x, 4.4, -9.48]}>
          <boxGeometry args={[0.035, 8.4, 0.045]} />
          <Metal />
        </mesh>
      ))}

      {[-7, -4, -1, 2, 5, 8].map((z, i) => (
        <mesh key={i} position={[0, 0.015, z]}>
          <boxGeometry args={[22, 0.018, 0.018]} />
          <meshStandardMaterial color="#6d5840" metalness={0.5} />
        </mesh>
      ))}

      <mesh position={[0, 8.35, -1]}>
        <boxGeometry args={[15, 0.09, 0.12]} />
        <Metal />
      </mesh>

      {[-6, -3, 0, 3, 6].map((x, i) => (
        <group key={i} position={[x, 8.05, -1]}>
          <mesh>
            <cylinderGeometry args={[0.045, 0.045, 0.45, 12]} />
            <Metal />
          </mesh>
          <pointLight position={[0, -0.4, 0]} intensity={22} distance={5} color="#f5d6a0" />
        </group>
      ))}
    </group>
  );
}

function ShelfProduct({ product, position, onInspect }) {
  return (
    <group position={position}>
      <mesh position={[0, 0, -0.035]}>
        <RoundedBox args={[0.91, 0.78, 0.07]} radius={0.035} smoothness={3}>
          <meshStandardMaterial color="#171615" metalness={0.45} roughness={0.4} />
        </RoundedBox>
      </mesh>

      <DreiImage
        url={product.image}
        position={[0, 0, 0.012]}
        scale={[0.82, 0.64]}
        toneMapped={false}
      />

      <mesh
        position={[0, 0, 0.035]}
        onClick={() => onInspect?.(product)}
      >
        <planeGeometry args={[0.84, 0.68]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      <mesh position={[0, -0.43, 0.04]}>
        <boxGeometry args={[0.88, 0.035, 0.05]} />
        <Metal />
      </mesh>
    </group>
  );
}

function WallShelves({ position, products = [], onInspect }) {
  return (
    <group position={position}>
      <mesh position={[0, 2.8, 0]}>
        <boxGeometry args={[4.7, 5.8, 0.18]} />
        <meshStandardMaterial color="#302923" roughness={0.72} />
      </mesh>

      {Array.from({ length: 4 }).map((_, shelfIndex) => {
        const y = 0.78 + shelfIndex * 1.28;
        const rowProducts = products.slice(shelfIndex * 3, shelfIndex * 3 + 3);

        return (
          <group key={`shelf-${shelfIndex}`}>
            <mesh position={[0, y, 0.25]} castShadow receiveShadow>
              <boxGeometry args={[4.65, 0.1, 0.9]} />
              <Metal />
            </mesh>

            {[-2.0, 2.0].map((x, supportIndex) => (
              <mesh key={supportIndex} position={[x, y - 0.25, 0.12]}>
                <boxGeometry args={[0.08, 0.46, 0.12]} />
                <Metal />
              </mesh>
            ))}

            {rowProducts.map((product, itemIndex) => (
              <ShelfProduct
                key={product.id}
                product={product}
                position={[-1.38 + itemIndex * 1.38, y + 0.48, 0.76]}
                onInspect={onInspect}
              />
            ))}
          </group>
        );
      })}

      <pointLight
        position={[0, 4.6, 1]}
        intensity={12}
        distance={7}
        color="#f3d5a8"
      />
    </group>
  );
}

function FabricGarment({ position, color, index }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.38, 0]}>
        <torusGeometry args={[0.11, 0.012, 8, 20, Math.PI]} />
        <Metal />
      </mesh>

      <mesh position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.015, 0.015, 0.35, 8]} />
        <Metal />
      </mesh>

      <mesh position={[0, -0.55, 0]}>
        <RoundedBox args={[0.52, 1.05, 0.18]} radius={0.09} smoothness={4}>
          <meshStandardMaterial color={color} roughness={0.88} />
        </RoundedBox>
      </mesh>

      <mesh position={[0, -0.08, 0.1]}>
        <boxGeometry args={[0.26, 0.07, 0.015]} />
        <meshStandardMaterial color="#e7ddce" roughness={0.9} />
      </mesh>
    </group>
  );
}

function ClothingRail({ position }) {
  const colors = ['#3e4141', '#9a8976', '#d6cabb', '#4a3430', '#b5a38c', '#282b31'];

  return (
    <group position={position}>
      <mesh position={[0, 2.4, 0]}>
        <boxGeometry args={[4.9, 0.09, 0.09]} />
        <Metal />
      </mesh>

      {[-2.3, 2.3].map((x, i) => (
        <mesh key={i} position={[x, 1.2, 0]}>
          <boxGeometry args={[0.09, 2.4, 0.09]} />
          <Metal />
        </mesh>
      ))}

      {colors.map((color, i) => (
        <FabricGarment
          key={i}
          position={[-1.85 + i * 0.74, 1.7, 0]}
          color={color}
          index={i}
        />
      ))}
    </group>
  );
}

function Mannequin({ position, color = '#c8bca9', outfit = '#343b42' }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.13, 0]}>
        <cylinderGeometry args={[0.56, 0.62, 0.2, 40]} />
        <Metal />
      </mesh>

      <mesh position={[0, 0.29, 0]}>
        <cylinderGeometry args={[0.09, 0.09, 0.22, 18]} />
        <Metal />
      </mesh>

      {[-0.19, 0.19].map((x, i) => (
        <mesh key={i} position={[x, 0.98, 0]}>
          <capsuleGeometry args={[0.14, 1.12, 8, 14]} />
          <meshStandardMaterial color="#242321" roughness={0.82} />
        </mesh>
      ))}

      <mesh position={[0, 2.12, 0]}>
        <RoundedBox args={[0.86, 1.2, 0.43]} radius={0.18} smoothness={5}>
          <meshStandardMaterial color={outfit} roughness={0.82} />
        </RoundedBox>
      </mesh>

      <mesh position={[0, 2.08, 0.224]}>
        <RoundedBox args={[0.67, 1.06, 0.035]} radius={0.08} smoothness={3}>
          <meshStandardMaterial color={color} roughness={0.9} />
        </RoundedBox>
      </mesh>

      {[-0.54, 0.54].map((x, i) => (
        <group
          key={i}
          position={[x, 2.27, 0]}
          rotation={[0, 0, i === 0 ? 0.16 : -0.16]}
        >
          <mesh position={[0, -0.53, 0]}>
            <capsuleGeometry args={[0.105, 0.88, 8, 12]} />
            <meshStandardMaterial color={outfit} roughness={0.84} />
          </mesh>

          <mesh position={[0, -1.04, 0.015]}>
            <sphereGeometry args={[0.13, 16, 16]} />
            <meshStandardMaterial color={color} roughness={0.65} />
          </mesh>
        </group>
      ))}

      <mesh position={[0, 2.82, 0]}>
        <cylinderGeometry args={[0.105, 0.12, 0.25, 18]} />
        <meshStandardMaterial color={color} roughness={0.7} />
      </mesh>

      <mesh position={[0, 3.16, 0]}>
        <sphereGeometry args={[0.27, 28, 28]} />
        <meshStandardMaterial color={color} roughness={0.58} />
      </mesh>

      {[-0.27, 0.27].map((x, i) => (
        <mesh key={i} position={[x, 3.16, 0]}>
          <sphereGeometry args={[0.045, 12, 12]} />
          <meshStandardMaterial color={color} />
        </mesh>
      ))}
    </group>
  );
}

function LoungeChair({ position }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.65, 0]}>
        <RoundedBox args={[1.5, 0.22, 1.3]} radius={0.12}>
          <meshStandardMaterial color="#9a826b" roughness={0.9} />
        </RoundedBox>
      </mesh>

      <mesh position={[0, 1.25, -0.48]} rotation={[-0.12, 0, 0]}>
        <RoundedBox args={[1.5, 1.15, 0.2]} radius={0.13}>
          <meshStandardMaterial color="#806a56" roughness={0.9} />
        </RoundedBox>
      </mesh>

      {[-0.55, 0.55].map((x, i) => (
        <mesh key={i} position={[x, 0.32, 0]}>
          <cylinderGeometry args={[0.045, 0.045, 0.65, 12]} />
          <Metal />
        </mesh>
      ))}
    </group>
  );
}

function DisplayTable({ position }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.9, 0]}>
        <RoundedBox args={[2.2, 0.16, 1.3]} radius={0.06}>
          <Metal />
        </RoundedBox>
      </mesh>

      {[-0.85, 0.85].map((x, i) => (
        <mesh key={i} position={[x, 0.42, 0]}>
          <boxGeometry args={[0.09, 0.85, 0.09]} />
          <Metal />
        </mesh>
      ))}

      <mesh position={[0, 0.16, 0]}>
        <boxGeometry args={[2, 0.07, 1.1]} />
        <meshStandardMaterial color="#514237" />
      </mesh>
    </group>
  );
}

function ProductBillboard({ product, index, onInspect, inspectionOpen }) {
  if (inspectionOpen) return null;
  const colors = ['#c7b69d', '#7d756b', '#a58e78', '#55565a'];

  return (
    <group position={[(index - 1.5) * 2.3, 0, 2.1]}>
      <mesh position={[0, 0.45, 0]} castShadow>
        <boxGeometry args={[0.9, 0.9, 0.9]} />
        <meshStandardMaterial color="#d3c9b9" roughness={0.4} />
      </mesh>

      <mesh position={[0, 0.94, 0]}>
        <boxGeometry args={[0.98, 0.07, 0.98]} />
        <Metal />
      </mesh>

      <Html
        position={[0, 1.7, 0.5]}
        transform
        distanceFactor={7}
        center
        occlude={false}
      >
        <button
          type="button"
          className="showroom-3d-product-button showroom-3d-product-v2"
          onClick={() => onInspect?.(product)}
        >
          <img src={product.image} alt={product.name} loading="lazy" />
          <span>{product.brand || 'ESSENZIAT'}</span>
          <strong>{product.name}</strong>
          <small>₹{Number(product.price || 0).toLocaleString('en-IN')}</small>
          <b>INSPECT PIECE ↗</b>
        </button>
      </Html>
    </group>
  );
}

function AnimatedCollectionDisplay({
  product,
  position,
  index,
  onInspect,
  inspectionOpen,
  accent
}) {
  const displayRef = useRef(null);

  useFrame(({ clock }) => {
    if (!displayRef.current) return;

    const t = clock.elapsedTime;
    displayRef.current.position.y =
      position[1] + Math.sin(t * 1.15 + index * 1.7) * 0.10;

    displayRef.current.rotation.y =
      Math.sin(t * 0.55 + index * 1.4) * 0.11;
  });

  return (
    <group ref={displayRef} position={position}>
      {/* Heavy circular pedestal */}
      <mesh position={[0, 0.38, 0]}>
        <cylinderGeometry args={[0.66, 0.78, 0.76, 40]} />
        <meshStandardMaterial
          color="#292a2e"
          metalness={0.68}
          roughness={0.26}
        />
      </mesh>

      <mesh position={[0, 0.79, 0]}>
        <cylinderGeometry args={[0.69, 0.69, 0.055, 40]} />
        <meshStandardMaterial
          color={accent}
          metalness={0.85}
          roughness={0.2}
        />
      </mesh>

      {/* Floating illuminated product frame */}
      <group position={[0, 1.88, 0]}>
        <mesh position={[0, 0, -0.075]}>
          <RoundedBox args={[1.48, 1.78, 0.15]} radius={0.09} smoothness={5}>
            <meshStandardMaterial
              color="#111519"
              metalness={0.65}
              roughness={0.25}
            />
          </RoundedBox>
        </mesh>

        {product.image && (
          <DreiImage
            url={product.image}
            position={[0, 0, 0.015]}
            scale={[1.30, 1.60]}
            toneMapped={false}
          />
        )}

        {!inspectionOpen && (
          <Html position={[0, -1.16, 0.10]} center distanceFactor={8}>
            <button
              type="button"
              className="showroom-3d-signature-label"
              onClick={() => onInspect?.(product)}
            >
              <span>{product.brand || 'ESSENZIAT'}</span>
              <strong>{product.name}</strong>
              <small>₹{Number(product.price || 0).toLocaleString('en-IN')}</small>
              <b>INSPECT PIECE ↗</b>
            </button>
          </Html>
        )}
      </group>

      {/* Decorative light ring */}
      <mesh
        position={[0, 0.84, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <torusGeometry args={[0.72, 0.018, 8, 48]} />
        <meshStandardMaterial
          color={accent}
          emissive={accent}
          emissiveIntensity={0.35}
          metalness={0.8}
        />
      </mesh>

      <pointLight
        position={[0, 2.7, 0.5]}
        intensity={4}
        distance={4.5}
        color={accent}
      />
    </group>
  );
}

function SignatureCollectionStage({
  section,
  products,
  onInspect,
  inspectionOpen
}) {
  const stageRef = useRef(null);

  const layouts = {
    luxury: [
      [-4.1, 0.05, 0.5],
      [-1.45, 0.40, -1.5],
      [1.45, 0.12, 0.65],
      [4.1, 0.55, -1.35]
    ],
    footwear: [
      [-4.0, 0.08, -1.1],
      [-1.45, 0.38, 1.1],
      [1.45, 0.05, -0.85],
      [4.0, 0.52, 0.9]
    ],
    accessories: [
      [-4.0, 0.42, 0.7],
      [-1.45, 0.05, -1.3],
      [1.45, 0.48, 0.8],
      [4.0, 0.12, -1.1]
    ]
  };

  const titles = {
    luxury: 'THE LUXURY VAULT',
    footwear: 'THE SHOE GALLERY',
    accessories: 'THE ACCESSORY ATELIER'
  };

  const accent =
    section === 'footwear'
      ? '#83b8dc'
      : section === 'accessories'
        ? '#c5a2d9'
        : '#d7b47c';

  const wallColor =
    section === 'footwear'
      ? '#1b2731'
      : section === 'accessories'
        ? '#29202d'
        : '#28231d';

  useFrame(({ clock }) => {
    if (!stageRef.current) return;

    const t = clock.elapsedTime;
    stageRef.current.rotation.y = Math.sin(t * 0.20) * 0.055;
  });

  return (
    <group ref={stageRef}>
      <color attach="background" args={['#11151a']} />
      <fog attach="fog" args={['#11151a', 20, 38]} />

      <ambientLight intensity={1.05} />
      <directionalLight position={[0, 9, 7]} intensity={2.3} />

      <pointLight position={[-5, 5, 1]} intensity={34} color={accent} />
      <pointLight position={[5, 5, -2]} intensity={30} color="#91b9df" />
      <pointLight position={[0, 6, -5]} intensity={24} color={accent} />

      {/* Reflective gallery floor */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.12, 0]}
      >
        <planeGeometry args={[19, 15]} />
        <meshStandardMaterial
          color="#24272b"
          metalness={0.32}
          roughness={0.30}
        />
      </mesh>

      {/* Rear architecture */}
      <mesh position={[0, 3.0, -5.5]}>
        <boxGeometry args={[17, 6.2, 0.28]} />
        <meshStandardMaterial color={wallColor} roughness={0.65} />
      </mesh>

      {/* Side architectural panels */}
      {[-8.2, 8.2].map((x, i) => (
        <mesh key={i} position={[x, 2.8, 0]}>
          <boxGeometry args={[0.22, 5.7, 11]} />
          <meshStandardMaterial color="#171a1e" roughness={0.7} />
        </mesh>
      ))}

      {/* Wall ribs */}
      {[-6, -4, -2, 0, 2, 4, 6].map((x, i) => (
        <mesh key={i} position={[x, 2.8, -5.30]}>
          <boxGeometry args={[0.045, 5.5, 0.06]} />
          <meshStandardMaterial
            color={accent}
            metalness={0.75}
            roughness={0.28}
          />
        </mesh>
      ))}

      {/* Ceiling light rails */}
      {[-5, 0, 5].map((x, i) => (
        <group key={i} position={[x, 5.45, -0.5]}>
          <mesh>
            <boxGeometry args={[0.07, 0.07, 8.5]} />
            <meshStandardMaterial color={accent} metalness={0.8} />
          </mesh>
          <pointLight
            position={[0, -0.35, 0]}
            intensity={12}
            distance={6}
            color={accent}
          />
        </group>
      ))}

      {/* Architectural columns */}
      {[-7.2, 7.2].map((x, i) => (
        <group key={i} position={[x, 0, -3.2]}>
          <mesh position={[0, 2.4, 0]}>
            <boxGeometry args={[0.34, 4.8, 0.34]} />
            <meshStandardMaterial
              color="#36383a"
              metalness={0.55}
              roughness={0.35}
            />
          </mesh>
          <mesh position={[0, 4.85, 0]}>
            <boxGeometry args={[0.65, 0.09, 0.65]} />
            <meshStandardMaterial color={accent} metalness={0.8} />
          </mesh>
        </group>
      ))}

      {/* Staggered independently animated displays */}
      {(products || []).slice(0, 4).map((product, index) => {
        const position = layouts[section]?.[index];
        if (!position) return null;

        return (
          <AnimatedCollectionDisplay
            key={product.id}
            product={product}
            position={position}
            index={index}
            onInspect={onInspect}
            inspectionOpen={inspectionOpen}
            accent={accent}
          />
        );
      })}

      <Html position={[0, 4.75, -4.7]} center>
        <div className="showroom-3d-signature-title">
          <span>ESSENZIAT · INTERACTIVE COLLECTION</span>
          <strong>{titles[section]}</strong>
        </div>
      </Html>
    </group>
  );
}

function LegacyBoutiqueScene({ products, onInspect, controlsRef, activeSection, inspectionOpen }) {
  const productItems = products.slice(0, 4);

  return (
    <>
      <color attach="background" args={['#171513']} />
      <fog attach="fog" args={['#171513', 20, 34]} />

      <ambientLight intensity={1.15} />
      <directionalLight position={[5, 10, 7]} intensity={2.3} castShadow />
      <pointLight position={[-5, 6, 0]} intensity={65} distance={14} color="#f0d3a2" />
      <pointLight position={[5, 5, -5]} intensity={45} distance={12} color="#e5c49b" />

      <group visible={!['luxury', 'footwear', 'accessories'].includes(activeSection)}>
      <RoomShell />

      <WallShelves
        position={[-7.6, 0, -8.5]}
        products={products.slice(0, 12)}
        onInspect={onInspect}
      />
      <WallShelves
        position={[7.6, 0, -8.5]}
        products={products.slice(12, 24)}
        onInspect={onInspect}
      />

      <ClothingRail position={[-5.4, 0, -3.5]} />
      <ClothingRail position={[5.4, 0, -3.5]} />

      <Mannequin position={[-2.6, 0, -2.4]} outfit="#303a43" />
      <Mannequin position={[2.6, 0, -2.4]} color="#b5a18a" outfit="#705b4b" />

      <DisplayTable position={[0, 0, -1.1]} />
      <LoungeChair position={[-7.2, 0, 3.4]} />
      <LoungeChair position={[7.2, 0, 3.4]} />

      {productItems.map((product, index) => (
        <ProductBillboard
          key={product.id}
          product={product}
          index={index}
          onInspect={onInspect}
          inspectionOpen={inspectionOpen}
        />
      ))}

      <mesh position={[0, 0.45, -7.7]}>
        <boxGeometry args={[4.4, 0.9, 0.35]} />
        <meshStandardMaterial color="#181615" />
      </mesh>

      <Html position={[0, 0.48, -7.48]} center>
        <div className="showroom-3d-brand">
          ESSENZIAT
          <small>THE PREMIUM BOUTIQUE</small>
        </div>
      </Html>
      </group>

      {['luxury', 'footwear', 'accessories'].includes(activeSection) && (
        <SignatureCollectionStage
          section={activeSection}
          products={products}
          onInspect={onInspect}
          inspectionOpen={inspectionOpen}
        />
      )}

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.075}
        enablePan={false}
        enableRotate
        enableZoom
        rotateSpeed={0.28}
        zoomSpeed={0.42}
        minDistance={11}
        maxDistance={18}
        minPolarAngle={0.92}
        maxPolarAngle={1.48}
        minAzimuthAngle={-0.78}
        maxAzimuthAngle={0.78}
        target={[0, 1.3, 0]}
      />
    </>
  );
}

function CameraMotion() {
  // Camera translation is deliberately disabled.
  // OrbitControls now owns all camera movement.
  return null;
}

function FloatingFrame({ position, rotation = [0, 0, 0], index = 0 }) {
  const ref = useRef(null);
  const [hovered, setHovered] = React.useState(false);

  useFrame(({ clock }) => {
    if (!ref.current) return;

    const t = clock.elapsedTime + index * 1.7;
    const targetY = hovered ? 0.35 : 0;

    ref.current.position.y =
      position[1] + Math.sin(t * 0.8) * 0.025 + targetY;

    ref.current.rotation.y =
      rotation[1] + Math.sin(t * 0.6) * 0.035 +
      (hovered ? 0.12 : 0);

    ref.current.rotation.x =
      rotation[0] + (hovered ? -0.08 : 0);
  });

  return (
    <group
      ref={ref}
      position={position}
      rotation={rotation}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      <mesh castShadow>
        <boxGeometry args={[1.65, 1.2, 0.12]} />
        <meshStandardMaterial
          color="#b08a59"
          metalness={0.75}
          roughness={0.25}
        />
      </mesh>

      <mesh position={[0, 0, 0.07]}>
        <boxGeometry args={[1.48, 1.03, 0.025]} />
        <meshStandardMaterial color="#211d19" roughness={0.7} />
      </mesh>

      <mesh position={[0, 0, 0.09]}>
        <planeGeometry args={[1.36, 0.91]} />
        <meshStandardMaterial
          color={index % 2 ? "#87715b" : "#b49b7b"}
          roughness={0.85}
          emissive="#33271b"
          emissiveIntensity={0.12}
        />
      </mesh>

      <mesh position={[0, 0, 0.11]}>
        <boxGeometry args={[0.045, 0.72, 0.012]} />
        <meshStandardMaterial color="#d5c3a5" />
      </mesh>
    </group>
  );
}

function BoutiqueScene({ products, onInspect, controlsRef, activeSection, inspectionOpen }) {
  const productItems = products.slice(0, 4);

  return (
    <>
      <color attach="background" args={['#171513']} />
      <fog attach="fog" args={['#171513', 20, 34]} />

      <ambientLight intensity={1.05} />
      <directionalLight position={[5, 10, 7]} intensity={2.5} castShadow />
      <pointLight position={[-5, 6, 0]} intensity={55} distance={14} color="#f0d3a2" />
      <pointLight position={[5, 5, -5]} intensity={42} distance={12} color="#e5c49b" />

      <group visible={!['luxury', 'footwear', 'accessories'].includes(activeSection)}>
        <RoomShell />

        <WallShelves
          position={[-7.6, 0, -8.5]}
          products={products.slice(0, 12)}
          onInspect={onInspect}
        />

        <WallShelves
          position={[7.6, 0, -8.5]}
          products={products.slice(12, 24)}
          onInspect={onInspect}
        />

        <ClothingRail position={[-5.4, 0, -3.5]} />
        <ClothingRail position={[5.4, 0, -3.5]} />

        <Mannequin position={[-2.6, 0, -2.4]} outfit="#303a43" />
        <Mannequin position={[2.6, 0, -2.4]} color="#b5a18a" outfit="#705b4b" />

        <DisplayTable position={[0, 0, -1.1]} />
        <LoungeChair position={[-7.2, 0, 3.4]} />
        <LoungeChair position={[7.2, 0, 3.4]} />

        {productItems.map((product, index) => (
          <ProductBillboard
            key={product.id}
            product={product}
            index={index}
            onInspect={onInspect}
            inspectionOpen={inspectionOpen}
          />
        ))}

        {/* INTERACTIVE FLOATING WALL ART */}
        <FloatingFrame position={[-4.7, 5.8, -9.35]} index={0} />
        <FloatingFrame position={[0, 5.8, -9.35]} index={1} />
        <FloatingFrame position={[4.7, 5.8, -9.35]} index={2} />

        <mesh position={[0, 0.45, -7.7]}>
          <boxGeometry args={[4.4, 0.9, 0.35]} />
          <meshStandardMaterial color="#181615" />
        </mesh>

        <Html position={[0, 0.48, -7.48]} center>
          <div className="showroom-3d-brand">
            ESSENZIAT
            <small>THE PREMIUM BOUTIQUE</small>
          </div>
        </Html>
      </group>

      {['luxury', 'footwear', 'accessories'].includes(activeSection) && (
        <SignatureCollectionStage
          section={activeSection}
          products={products}
          onInspect={onInspect}
          inspectionOpen={inspectionOpen}
        />
      )}

      <CameraMotion controlsRef={controlsRef} />

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.06}
        enablePan={false}
        enableRotate
        enableZoom
        rotateSpeed={0.18}
        zoomSpeed={0.22}
        minDistance={12}
        maxDistance={16.5}
        minPolarAngle={1.05}
        maxPolarAngle={1.40}
        minAzimuthAngle={-0.42}
        maxAzimuthAngle={0.42}
        target={[0, 1.3, 0]}
      />
    </>
  );
}

export { BoutiqueScene };
