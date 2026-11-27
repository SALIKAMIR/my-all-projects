# PRORETAIL SHOWROOM UPGRADE GUIDE

## Architecture

The main entry point remains:

`src/pages/showroom/Showroom3DExperience.jsx`

It owns the five-room presentation, room layout, Canvas instances,
camera configuration, current section state, and room navigation.

The page-level controller remains:

`src/pages/showroom/ShowroomExperience.jsx`

It continues to own product inspection, page sections, cart and wishlist
integration. It has not been moved into the 3D room modules.

The existing stylesheet remains:

`src/pages/showroom/showroom.css`

It is not modified by this migration.

## Room modules

### Room 1 - Signature Boutique

File: `rooms/Room01SignatureBoutique.jsx`

Exports: `BoutiqueScene`

Contains:
- GOLD and DARK constants
- Metal and RoomShell
- ShelfProduct and WallShelves
- FabricGarment and ClothingRail
- Mannequin, LoungeChair and DisplayTable
- ProductBillboard
- AnimatedCollectionDisplay
- SignatureCollectionStage
- LegacyBoutiqueScene
- CameraMotion and FloatingFrame
- BoutiqueScene

Important: Room 1 has seven selectable collection zones. They remain
inside the existing Room 1 / BoutiqueScene implementation. They are
not seven independent rooms.

### Room 2 - Architectural Gallery

File: `rooms/Room02ArchitecturalGallery.jsx`

Exports: `ElectronicsScene`

Contains:
- ArtDecoArch
- ArtDecoPendant
- ArtDecoGallery
- ElectronicsScene

### Room 3 - Industrial Atelier

File: `rooms/Room03IndustrialAtelier.jsx`

Exports: `IndustrialAtelier`

Contains:
- IndustrialFan
- IndustrialAtelier

### Room 4 - Mediterranean House

File: `rooms/Room04MediterraneanHouse.jsx`

Exports: `MediterraneanHouse`

Contains:
- MediterraneanArch
- MediterraneanPlant
- MediterraneanHouse

### Room 5 - Future Gallery

File: `rooms/Room05FutureGallery.jsx`

Exports: `FutureGallery`

Contains:
- AnimatedNeonRing
- FutureGallery

## Shared modules

### Showroom3DShared.jsx

Exports:
- ProductImageCard
- pickRoomProducts

This is the shared product-image card and room product-selection utility.
Room 2 through Room 5 import these shared implementations. Do not copy
these components into individual room files.

### ConceptRoomScene.jsx

Exports:
- ConceptRoomScene

Selects the existing Room 3, Room 4 and Room 5 scene implementation
using the existing variant value.

## Main controller flow

Showroom3DExperience.jsx imports:
- BoutiqueScene from Room 1
- ElectronicsScene from Room 2
- ConceptRoomScene from shared

The existing page controller passes:
- sections
- activeSection
- products
- allProducts
- onSectionChange
- onInspect
- inspectionOpen

The room components continue to receive their existing product and
inspection props.

## Camera, lighting and animation

Camera positions, field of view, near/far clipping values, Canvas
configuration, lighting, OrbitControls, animation hooks, scene geometry
and transitions remain in the original component implementations.

For future camera changes, inspect the Canvas declarations in
Showroom3DExperience.jsx and the OrbitControls in the relevant room file.

For room-specific animation changes, inspect:
- Room 1: AnimatedCollectionDisplay, FloatingFrame, CameraMotion
- Room 2: ArtDecoPendant
- Room 3: IndustrialFan
- Room 5: AnimatedNeonRing

Do not change animation timing or camera settings unless the requested
upgrade explicitly requires it.

## Product catalogue and images

The main page controller continues to provide products and allProducts.
Room modules consume those existing props.

ProductImageCard is shared in Showroom3DShared.jsx.
pickRoomProducts is the shared room product-filtering helper.

Do not create a second catalogue or duplicate product image logic.

## Future upgrade locations

| Upgrade area | File |
|---|---|
| Main room layout and Canvas | Showroom3DExperience.jsx |
| Room 1 boutique | rooms/Room01SignatureBoutique.jsx |
| Room 2 architecture | rooms/Room02ArchitecturalGallery.jsx |
| Room 3 industrial design | rooms/Room03IndustrialAtelier.jsx |
| Room 4 Mediterranean design | rooms/Room04MediterraneanHouse.jsx |
| Room 5 futuristic design | rooms/Room05FutureGallery.jsx |
| Shared product cards | shared/Showroom3DShared.jsx |
| Room 3-5 variant selector | shared/ConceptRoomScene.jsx |
| Page, cart, wishlist, inspection | ../ShowroomExperience.jsx |
| Styles | ../showroom.css |

## Preservation rules

- Keep Room 1's seven zones together.
- Keep one implementation of shared components.
- Keep cart and wishlist owned by the main application.
- Keep the page-level controller separate from 3D room modules.
- Preserve the existing room designs and product content.
- Avoid unrelated CSS or page changes.

## Migration verification

The migration script parses every generated JSX module and runs
the project's production build before accepting the change.
