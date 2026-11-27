import React, { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, Image as DreiImage, OrbitControls, RoundedBox } from '@react-three/drei';

import { BoutiqueScene } from "./showroom-upgrade/rooms/Room01SignatureBoutique.jsx";
import { ElectronicsScene } from "./showroom-upgrade/rooms/Room02ArchitecturalGallery.jsx";
import { ConceptRoomScene } from "./showroom-upgrade/shared/ConceptRoomScene.jsx";


























/* PRORETAIL_SIGNATURE_STAGE_V42 */

/* Independently animated product display for each collection item. */




/* END PRORETAIL_SIGNATURE_STAGE_V42 */



/* =========================================================
   PRORETAIL SHOWROOM EXPANSION
   FIVE ARCHITECTURALLY DISTINCT ENVIRONMENTS
 */






/* =========================================================
   SECOND ROOM: ARCHITECTURAL CONCRETE GALLERY
   No smartphone, headphone or smartwatch models.
 */

/* PRORETAIL_ROOM_REBUILD_V2 */

/* =========================================================
   SHARED 3D IMAGE CARD
   Products are photographs/textures, never 3D product models.
 */



/* Pick actual catalogue products for each environment. */


/* =========================================================
   ART DECO ARCHITECTURAL COMPONENTS
 */







/* =========================================================
   ROOM 03 — INDUSTRIAL STREETWEAR ATELIER
 */





/* =========================================================
   ROOM 04 — MEDITERRANEAN LIFESTYLE HOUSE
 */







/* =========================================================
   ROOM 05 — FUTURISTIC TECHNOLOGY GALLERY
 */





/* =========================================================
   ROOM SELECTOR + CONTROLLED CAMERA
 */



export default function Showroom3DExperience({
  sections = [],
  activeSection,
  products = [],
  allProducts = [],
  onSectionChange,
  onInspect,
  inspectionOpen = false
}) {
  const controlsRef = useRef(null);

  const currentSection = useMemo(
    () => sections.find(section => section.id === activeSection) || sections[0],
    [sections, activeSection]
  );

  const roomProducts = useMemo(() => {
    let list = Array.isArray(allProducts) && allProducts.length
      ? [...allProducts]
      : [...products];

    if (activeSection === 'fashion') {
      list = list.filter(p => p.category === 'fashion');
    } else if (activeSection === 'arrivals') {
      list.sort((a, b) => Number(b.id) - Number(a.id));
    } else if (activeSection === 'luxury') {
      list.sort((a, b) => Number(b.price) - Number(a.price));
    } else if (activeSection === 'footwear') {
      list = list.filter(p => p.category === 'footwear');
    } else if (activeSection === 'accessories') {
      list = list.filter(p => ['accessories', 'watches'].includes(p.category));
    } else if (activeSection === 'lifestyle') {
      list = list.filter(p => ['electronics', 'home', 'beauty'].includes(p.category));
    } else if (activeSection === 'editorial') {
      list = list.filter(p => p.isBestseller);
    }

    return list.slice(0, 24);
  }, [allProducts, products, activeSection]);

  const rooms = [
    {
      id: 'industrial',
      number: '03',
      title: 'THE INDUSTRIAL ATELIER',
      subtitle: 'RAW MATERIALS · REFINED DESIGN',
      description: 'A contemporary industrial fashion environment with steel detailing, sculptural furniture and warm architectural lighting.',
      variant: 0
    },
    {
      id: 'mediterranean',
      number: '04',
      title: 'THE BOTANICAL GRAND CONSERVATORY',
      subtitle: 'GLASS VAULT · BOTANICAL LUXURY',
      description: 'A monumental luxury botanical conservatory with a glass vault, indoor trees, elevated oak galleries, natural stone and a central garden.',
      variant: 1
    },
    {
      id: 'future',
      number: '05',
      title: 'THE OBSIDIAN TECHNOLOGY MUSEUM',
      subtitle: 'DARK STONE · TITANIUM · MONUMENTAL FORM',
      description: 'A monumental technology museum with an obsidian exhibition hall, geometric canopy, titanium galleries, suspended bridges and a central monolith.',
      variant: 2
    }
  ];

  return (
    <div className="showroom-3d-experience-v2 showroom-five-worlds">

      {/* ROOM 01 */}
      <section className="showroom-3d-stage">
        <div className="showroom-3d-heading">
          <div>
            <span>ESSENZIAT DIGITAL ENVIRONMENT · 01 / INTERACTIVE 3D</span>
            <h2>STEP INSIDE THE <em>BOUTIQUE.</em></h2>
            <p>Explore the signature boutique with interactive camera movement and detailed displays.</p>
          </div>
          <div className="showroom-3d-live"><span /> REAL-TIME 3D</div>
        </div>

        <div className="showroom-3d-zone-selector">
          {sections.map(section => (
            <button
              key={section.id}
              type="button"
              className={activeSection === section.id ? 'is-active' : ''}
              onClick={() => onSectionChange?.(section.id)}
            >
              <span>{section.number}</span>
              {section.title}
            </button>
          ))}
        </div>

        <div className="showroom-3d-viewport">
          <Canvas
            dpr={[0.8, 1.25]}
            camera={{ position: [8.8, 6.2, 12.2], fov: 42, near: 0.1, far: 100 }}
            shadows
            gl={{ antialias: true, alpha: false, powerPreference: 'default' }}
          >
            <BoutiqueScene
              products={roomProducts}
              onInspect={onInspect}
              controlsRef={controlsRef}
              activeSection={activeSection}
              inspectionOpen={inspectionOpen}
            />
          </Canvas>

          <div className="showroom-3d-controls">
            <button type="button" onClick={() => controlsRef.current?.reset()}>
              RESET CAMERA
            </button>
          </div>

          <div className="showroom-3d-viewport-label">
            <span>01 — SIGNATURE BOUTIQUE</span>
            <span>DRAG TO ROTATE · SCROLL TO ZOOM</span>
          </div>

          {currentSection && (
            <div className="showroom-3d-current-zone">
              <span>SELECTED COLLECTION</span>
              <strong>{currentSection.title}</strong>
              <small>{currentSection.eyebrow}</small>
            </div>
          )}
        </div>

        <div className="showroom-3d-footer">
          <span>SIGNATURE ARCHITECTURE</span>
          <span>INTERACTIVE CAMERA</span>
          <span>{roomProducts.length} PRODUCTS IN 3D COLLECTION</span>
        </div>
      </section>

      {/* ROOM 02 — REPLACES THREE FLOATING ELECTRONICS MODELS */}
      <section className="showroom-electronics-ad showroom-world">
        <div className="showroom-electronics-heading">
          <div>
            <span>ESSENZIAT · ENVIRONMENT 02</span>
            <h2>THE ARCHITECTURAL <em>GALLERY.</em></h2>
            <p>A complete architectural space built with layered geometry, curved partitions and sculptural displays.</p>
          </div>
          <span className="showroom-electronics-tag">ARCHITECTURAL EXPERIENCE</span>
        </div>

        <div className="showroom-electronics-canvas showroom-world-canvas">
          <Canvas
            dpr={[0.8, 1.2]}
            camera={{ position: [10, 7.5, 13], fov: 39 }}
            shadows
            gl={{ antialias: true, alpha: false, powerPreference: 'default' }}
          >
            <ElectronicsScene products={allProducts.length ? allProducts : products} onInspect={onInspect} />
          </Canvas>

          <div className="showroom-electronics-canvas-caption">
            <span>02 — ARCHITECTURE</span>
            <span>CURVED PARTITIONS</span>
            <span>SCULPTURAL DISPLAYS</span>
          </div>
        </div>
      </section>

      {/* ROOMS 03, 04, 05 */}
      {rooms.map(room => (
        <section className="showroom-world showroom-world-extra" key={room.id}>
          <div className="showroom-world-heading">
            <div>
              <span>ESSENZIAT · ENVIRONMENT {room.number}</span>
              <h2>{room.title}</h2>
              <p>{room.description}</p>
            </div>
            <span className="showroom-world-subtitle">{room.subtitle}</span>
          </div>

          <div className="showroom-world-canvas">
            <Canvas
              dpr={[0.8, 1.2]}
              camera={{ position: [10, 7.5, 13], fov: 39 }}
              shadows
              gl={{ antialias: true, alpha: false, powerPreference: 'default' }}
            >
              <ConceptRoomScene variant={room.variant} products={allProducts.length ? allProducts : products} onInspect={onInspect} />
            </Canvas>

            <div className="showroom-world-number">{room.number} / 05</div>
            <div className="showroom-world-caption">
              <span>{room.title}</span>
              <span>DRAG TO EXPLORE</span>
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}
