import React, { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";

import { IndustrialAtelier } from "../rooms/Room03IndustrialAtelier.jsx";
import { MediterraneanHouse } from "../rooms/Room04MediterraneanHouse.jsx";
import { FutureGallery } from "../rooms/Room05FutureGallery.jsx";

const CAMERA_PROFILES = {
  0: {
    position: [-2.825, 5.0, 2.175],
    target: [-2.825, 5.0, -2.825],
    fov: 58,
    minDistance: 5,
    maxDistance: 8.5,
    minPolarAngle: 1.45,
    maxPolarAngle: 1.69,
    minAzimuthAngle: -Math.PI,
    maxAzimuthAngle: Math.PI,
    rotateSpeed: 0.35,
    zoomSpeed: 0.3,
    dampingFactor: 0.09
  },
  1: {
    position: [0, 13, 38],
    target: [0, 7, -1],
    fov: 50,
    minDistance: 21,
    maxDistance: 47,
    minPolarAngle: 0.55,
    maxPolarAngle: 1.45,
    minAzimuthAngle: -1.15,
    maxAzimuthAngle: 1.15,
    rotateSpeed: 0.32,
    zoomSpeed: 0.3,
    dampingFactor: 0.075
  },
  2: {
    position: [-11, 13, 38],
    target: [0, 6.5, -1],
    fov: 50,
    minDistance: 21,
    maxDistance: 47,
    minPolarAngle: 0.55,
    maxPolarAngle: 1.45,
    minAzimuthAngle: -1.2,
    maxAzimuthAngle: 1.2,
    rotateSpeed: 0.38,
    zoomSpeed: 0.35,
    dampingFactor: 0.08
  }
};

function RoomCamera({ profile }) {
  const { camera } = useThree();

  useEffect(() => {
    camera.position.set(...profile.position);
    camera.fov = profile.fov;
    camera.lookAt(...profile.target);
    camera.updateProjectionMatrix();
  }, [camera, profile]);

  return null;
}

export function ConceptRoomScene({ variant = 0, products = [], onInspect }) {
  const profile = CAMERA_PROFILES[variant] || CAMERA_PROFILES[0];

  const backgrounds = [
    "#343b3c",
    "#c9c0ad",
    "#101820"
  ];

  const background = backgrounds[variant] || backgrounds[0];

  return (
    <>
      <color attach="background" args={[background]} />
      <fog attach="fog" args={[background, variant === 0 ? 25 : 45, variant === 0 ? 48 : 105]} />

      <RoomCamera profile={profile} />

      {variant === 0 && (
        <IndustrialAtelier products={products} onInspect={onInspect} />
      )}

      {variant === 1 && (
        <MediterraneanHouse products={products} onInspect={onInspect} />
      )}

      {variant === 2 && (
        <FutureGallery products={products} onInspect={onInspect} />
      )}

      <OrbitControls
        key={`concept-room-controls-${variant}`}
        makeDefault
        enableDamping
        dampingFactor={profile.dampingFactor}
        enablePan={false}
        enableZoom
        minDistance={profile.minDistance}
        maxDistance={profile.maxDistance}
        minPolarAngle={profile.minPolarAngle}
        maxPolarAngle={profile.maxPolarAngle}
        minAzimuthAngle={profile.minAzimuthAngle}
        maxAzimuthAngle={profile.maxAzimuthAngle}
        rotateSpeed={profile.rotateSpeed}
        zoomSpeed={profile.zoomSpeed}
        target={profile.target}
      />
    </>
  );
}