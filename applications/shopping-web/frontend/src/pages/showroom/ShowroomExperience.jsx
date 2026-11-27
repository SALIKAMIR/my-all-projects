import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import './showroom.css';
import {
  ArrowLeft,
  ArrowUpRight,
  Sparkles,
  ShoppingBag,
  ChevronRight,
  ChevronLeft,
  Footprints,
  Watch,
  Shirt,
  Menu,
  X,
  Heart,
  Star,
  MoveUpRight,
  Gem,
  Lightbulb,
  Monitor,
  Camera,
  Sofa
} from 'lucide-react';
import Showroom3DExperience from './Showroom3DExperience.jsx';

const SHOWROOM_SECTIONS = [
  {
    id: 'fashion',
    number: '01',
    title: 'THE FASHION FLOOR',
    eyebrow: 'THE SIGNATURE COLLECTION',
    description: 'Explore the main fashion gallery, discover curated pieces and inspect the latest wardrobe selections.',
    image: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=2200&q=90',
    category: 'fashion',
    kind: 'main'
  },
  {
    id: 'arrivals',
    number: '02',
    title: 'NEW ARRIVALS',
    eyebrow: 'JUST LANDED',
    description: 'A constantly changing edit of new-season products and featured collection discoveries.',
    image: 'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=2000&q=90',
    category: 'all',
    kind: 'campaign'
  },
  {
    id: 'luxury',
    number: '03',
    title: 'THE LUXURY VAULT',
    eyebrow: 'THE PREMIUM SELECTION',
    description: 'Explore the highest-priced selections currently available in the PRORETAIL demo catalogue.',
    image: 'https://images.unsplash.com/photo-1511499767150-a48a237f0083?auto=format&fit=crop&w=2000&q=90',
    category: 'all',
    kind: 'luxury'
  },
  {
    id: 'footwear',
    number: '04',
    title: 'FOOTWEAR GALLERY',
    eyebrow: 'STEP INTO YOUR STYLE',
    description: 'Discover sneakers and footwear displayed in a dedicated boutique-inspired gallery.',
    image: 'https://images.unsplash.com/photo-1552346154-21d32810aba3?auto=format&fit=crop&w=2000&q=90',
    category: 'footwear',
    kind: 'gallery'
  },
  {
    id: 'accessories',
    number: '05',
    title: 'WATCHES & ACCESSORIES',
    eyebrow: 'THE FINISHING TOUCH',
    description: 'Explore watches, bags, sunglasses and accessories in a refined display environment.',
    image: 'https://images.unsplash.com/photo-1523170335258-f5ed11844a48?auto=format&fit=crop&w=2000&q=90',
    category: 'accessories',
    kind: 'gallery'
  },
  {
    id: 'lifestyle',
    number: '06',
    title: 'THE LIFESTYLE GALLERY',
    eyebrow: 'BEYOND FASHION',
    description: 'Explore electronics, home essentials and beauty products from the wider catalogue.',
    image: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=2000&q=90',
    category: 'lifestyle',
    kind: 'gallery'
  },
  {
    id: 'editorial',
    number: '07',
    title: 'THE EDITORIAL STUDIO',
    eyebrow: 'THE CAMPAIGN COLLECTION',
    description: 'A final campaign-inspired display featuring selected products from across the store.',
    image: 'https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=2000&q=90',
    category: 'all',
    kind: 'editorial'
  }
];

const PREVIEW_IMAGE =
  'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1800&q=90';

export function ShowroomPreview({ onEnter }) {
  return (
    <section className="showroom-preview" aria-labelledby="showroom-preview-title">
      <div className="showroom-preview-topline">
        <span>ESSENZIAT DIGITAL EXPERIENCE</span>
        <span>01 / VIRTUAL BOUTIQUE</span>
      </div>

      <div className="showroom-preview-layout">
        <div className="showroom-preview-copy">
          <span className="showroom-eyebrow">DISCOVER A DIFFERENT WAY TO SHOP</span>
          <h2 id="showroom-preview-title">
            EXPLORE OUR
            <span> PREMIUM COLLECTION.</span>
          </h2>
          <p>
            Step inside a multi-zone shopping destination.
            Explore fashion, footwear, accessories and lifestyle products.
          </p>
          <button type="button" className="showroom-entry-cta" onClick={onEnter}>
            <span>ENTER THE SHOWROOM</span>
            <ArrowUpRight size={19} />
          </button>
          <div className="showroom-preview-stats">
            <div><strong>07</strong><span>SHOWROOM ZONES</span></div>
            <div><strong>01</strong><span>SHOPPING DESTINATION</span></div>
          </div>
        </div>

        <div className="showroom-preview-visual">
          <div className="showroom-preview-frame">
            <img src={PREVIEW_IMAGE} alt="Premium boutique interior" loading="lazy" />
            <div className="showroom-preview-image-shade" />
            <div className="showroom-image-label">
              <span>ESSENZIAT DIGITAL</span>
              <span>THE COLLECTION FLOOR</span>
            </div>
          </div>
          <div className="showroom-floating-note">
            <ShoppingBag size={18} />
            <div>
              <strong>DISCOVER MORE</strong>
              <span>Seven distinct shopping zones</span>
            </div>
          </div>
          <div className="showroom-preview-index">
            <span>01</span><span className="showroom-index-line" /><span>SHOWROOM</span>
          </div>
        </div>
      </div>

      <div className="showroom-preview-bottom">
        <span>ESSENZIAT DIGITAL</span>
        <span>YOUR NEXT DISCOVERY STARTS HERE</span>
      </div>
    </section>
  );
}

export default function ShowroomPage({
  onExit,
  products = [],
  onAddToCart,
  onToggleWishlist,
  wishlist = []
}) {
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [selectedSize, setSelectedSize] = useState('Standard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [active3DSection, setActive3DSection] = useState('fashion');

  const getSectionProducts = (section) => {
    let list = [];

    if (section.id === 'fashion') {
      list = products.filter(p => p.category === 'fashion');
    } else if (section.id === 'arrivals') {
      list = [...products].sort((a, b) => b.id - a.id);
    } else if (section.id === 'luxury') {
      list = [...products].sort((a, b) => Number(b.price) - Number(a.price));
    } else if (section.id === 'footwear') {
      list = products.filter(p => p.category === 'footwear');
    } else if (section.id === 'accessories') {
      list = products.filter(p => ['accessories', 'watches'].includes(p.category));
    } else if (section.id === 'lifestyle') {
      list = products.filter(p => ['electronics', 'home', 'beauty'].includes(p.category));
    } else {
      list = [...products].filter(p => p.isBestseller).sort((a, b) => b.id - a.id);
    }

    return list.slice(0, section.id === 'luxury' ? 6 : 4);
  };

  const getSizes = (product) => {
    if (!product) return ['Standard'];
    if (product.category === 'fashion') return ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
    if (product.category === 'footwear') return ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11'];
    if (product.category === 'watches') return ['38 mm', '40 mm', '42 mm', '44 mm'];
    return ['Standard'];
  };

  const openInspection = (product) => {
    setSelectedProduct(product);
    setSelectedSize(getSizes(product)[0]);
  };

  const closeInspection = () => setSelectedProduct(null);

  const addSelectedProduct = () => {
    if (!selectedProduct || typeof onAddToCart !== 'function') return;

    onAddToCart(selectedProduct, 1, {
      size: selectedSize,
      color: 'Standard'
    });
  };

  const isWishlisted = selectedProduct
    ? wishlist.includes(selectedProduct.id)
    : false;

  const luxuryProducts = useMemo(
    () => [...products].sort((a, b) => Number(b.price) - Number(a.price)).slice(0, 6),
    [products]
  );
  const active3DSectionData =
    SHOWROOM_SECTIONS.find(section => section.id === active3DSection) ||
    SHOWROOM_SECTIONS[0];

  const active3DProducts = getSectionProducts(active3DSectionData);

  return (
    <div className="showroom-root showroom-batch4">

      <header className="showroom-navigation showroom-v4-navigation">
        <button type="button" className="showroom-back-button" onClick={onExit}>
          <ArrowLeft size={17} />
          <span>BACK TO STORE</span>
        </button>

        <div className="showroom-navigation-brand">
          <span>ESSENZIAT</span>
          <small>THE PREMIUM BOUTIQUE</small>
        </div>

        <div className="showroom-navigation-status">
          <span className="showroom-status-dot" />
          SEVEN INTERACTIVE COLLECTIONS
        </div>

        <button
          type="button"
          className="showroom-mobile-menu-button"
          onClick={() => setMobileMenuOpen(v => !v)}
          aria-label="Toggle showroom navigation"
        >
          {mobileMenuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
      </header>

      <main className="showroom-v4-page">

        <nav className={`showroom-v4-index ${mobileMenuOpen ? 'is-open' : ''}`} aria-label="Showroom sections">
          {SHOWROOM_SECTIONS.filter(section => !['luxury', 'footwear', 'accessories'].includes(section.id)).map(section => (
            <a key={section.id} href={`#zone-${section.id}`} onClick={() => setMobileMenuOpen(false)}>
              <span>{section.number}</span>
              {section.title}
            </a>
          ))}
        </nav>

        {/* PRORETAIL_3D_INTEGRATION_V1 */}
        <Showroom3DExperience
          sections={SHOWROOM_SECTIONS}
          activeSection={active3DSection}
          products={active3DProducts}
          allProducts={products}
          onSectionChange={setActive3DSection}
          onInspect={openInspection}
          inspectionOpen={Boolean(selectedProduct)}
        />

        {/* 01 — MAIN FASHION FLOOR */}
        <section className="showroom-v4-main-zone" id="zone-fashion">
          <div className="showroom-v4-main-photo">
            <img
              src={SHOWROOM_SECTIONS[0].image}
              alt="Premium fashion boutique"
              fetchPriority="high"
            />
            <div className="showroom-v4-main-shade" />
          </div>

          <div className="showroom-v4-main-copy">
            <span>ESSENZIAT · 01 / THE SIGNATURE COLLECTION</span>
            <h1>THE ART OF<br /><em>EVERYDAY STYLE.</em></h1>
            <p>Explore the main fashion floor and discover selected pieces from the collection.</p>
            <a href="#zone-arrivals">EXPLORE THE BOUTIQUE <ArrowUpRight size={16} /></a>
          </div>

          <div className="showroom-v4-hanger-wall">
            <div className="showroom-v4-hanger-title">THE COLLECTION RAIL</div>
            <div className="showroom-v4-hanger-row">
              {getSectionProducts(SHOWROOM_SECTIONS[0]).slice(0, 4).map((product, index) => (
                <button
                  type="button"
                  className={`showroom-v4-hanger hanger-${index + 1}`}
                  key={product.id}
                  onClick={() => openInspection(product)}
                  title={`Inspect ${product.name}`}
                >
                  <span className="hanger-hook" />
                  <img src={product.image} alt={product.name} loading="lazy" />
                </button>
              ))}
            </div>
          </div>

          <div className="showroom-v4-mannequin">
            <div className="mannequin-light" />
            <div className="mannequin-head" />
            <div className="mannequin-body" />
            <div className="mannequin-leg mannequin-leg-left" />
            <div className="mannequin-leg mannequin-leg-right" />
            <div className="mannequin-plinth">ESSENZIAT</div>
          </div>

          <div className="showroom-v4-main-caption">
            <span>01 — THE FASHION FLOOR</span>
            <strong>CURATED FOR YOUR EVERYDAY</strong>
          </div>
        </section>

        {/* SIX ADDITIONAL PERMANENT ZONES */}
        {SHOWROOM_SECTIONS.slice(1).filter(section => !['luxury', 'footwear', 'accessories'].includes(section.id)).map((section, index) => {
          const items = getSectionProducts(section);
          const isLuxury = section.id === 'luxury';
          const isCampaign = section.kind === 'campaign' || section.kind === 'editorial';

          return (
            <section
              className={`showroom-v4-zone showroom-v4-${section.id}`}
              id={`zone-${section.id}`}
              key={section.id}
            >
              <div className="showroom-v4-zone-heading">
                <div>
                  <span>{section.number} / {section.eyebrow}</span>
                  <h2>{section.title}</h2>
                  <p>{section.description}</p>
                </div>
                <span className="showroom-v4-zone-index">{section.number} — 07</span>
              </div>

              {isCampaign && (
                <div className="showroom-v4-campaign">
                  <img src={section.image} alt={`${section.title} editorial campaign`} loading="lazy" />
                  <div className="showroom-v4-campaign-overlay" />
                  <div className="showroom-v4-campaign-copy">
                    <span>{section.eyebrow}</span>
                    <h3>{section.id === 'arrivals' ? 'THE NEXT<br/>CHAPTER.' : 'MAKE ROOM<br/>FOR DISCOVERY.'}</h3>
                    <p>Explore selected pieces from the PRORETAIL collection.</p>
                    {items[0] && (
                      <button type="button" onClick={() => openInspection(items[0])}>
                        DISCOVER THE EDIT <ArrowUpRight size={16} />
                      </button>
                    )}
                  </div>
                  <div className="showroom-v4-campaign-stamp">ESSENZIAT<br/>DIGITAL</div>
                </div>
              )}

              {isLuxury && (
                <div className="showroom-v4-vault">
                  <div className="showroom-v4-vault-lights">
                    <span /><span /><span />
                  </div>
                  <div className="showroom-v4-vault-copy">
                    <span>THE HIGH VALUE EDIT</span>
                    <h3>SELECTED<br/><em>STATEMENTS.</em></h3>
                    <p>Highest-priced items in the current demo catalogue.</p>
                    <span className="showroom-v4-vault-count">{luxuryProducts.length} FEATURED PIECES</span>
                  </div>

                  <div className="showroom-v4-vault-stage">
                    {luxuryProducts.slice(0, 3).map((product, i) => (
                      <button
                        type="button"
                        key={product.id}
                        className={`showroom-v4-vault-item vault-item-${i + 1}`}
                        onClick={() => openInspection(product)}
                        aria-label={`Inspect ${product.name}`}
                      >
                        <span className="vault-glass" />
                        <span className="vault-pedestal" />
                        <img src={product.image} alt={product.name} loading="lazy" />
                        <span className="vault-product-caption">
                          {product.brand}
                          <strong>₹{Number(product.price).toLocaleString('en-IN')}</strong>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {!isCampaign && !isLuxury && (
                <div className="showroom-v4-gallery-visual">
                  <img src={section.image} alt={`${section.title} display`} loading="lazy" />
                  <div className="showroom-v4-gallery-overlay">
                    <span>{section.number} / ESSENZIAT DISPLAY</span>
                    <strong>{section.id === 'footwear' ? 'THE SHOE WALL' : section.id === 'accessories' ? 'THE ACCESSORY CASE' : 'THE LIFESTYLE EDIT'}</strong>
                  </div>
                  <div className="showroom-v4-gallery-light" />
                </div>
              )}

              <div className="showroom-v4-products-heading">
                <div>
                  <span>CURATED PRODUCT SELECTION</span>
                  <h3>{isLuxury ? 'THE FEATURED VAULT' : isCampaign ? 'DISCOVER THE CAMPAIGN' : 'EXPLORE THE DISPLAY'}</h3>
                </div>
                <span>{items.length} PRODUCTS</span>
              </div>

              {items.length > 0 ? (
                <div className={`showroom-v4-product-grid ${isLuxury ? 'is-luxury-grid' : ''}`}>
                  {items.map((product, i) => (
                    <article className="showroom-v4-product-card" key={product.id}>
                      <button
                        type="button"
                        className="showroom-v4-product-image"
                        onClick={() => openInspection(product)}
                        aria-label={`Inspect ${product.name}`}
                      >
                        <img src={product.image} alt={product.name} loading="lazy" />
                        <span className="showroom-v4-product-index">{String(i + 1).padStart(2, '0')}</span>
                        <span className="showroom-v4-product-open">VIEW PIECE <ArrowUpRight size={14} /></span>
                      </button>
                      <div className="showroom-v4-product-info">
                        <span>{product.brand}</span>
                        <h4>{product.name}</h4>
                        <strong>₹{Number(product.price).toLocaleString('en-IN')}</strong>
                        <button type="button" onClick={() => openInspection(product)}>
                          INSPECT PRODUCT <MoveUpRight size={14} />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="showroom-v4-empty">
                  No products are currently available in this display.
                </div>
              )}
            </section>
          );
        })}

        <section className="showroom-v4-closing">
          <span>ESSENZIAT DIGITAL · THE PREMIUM BOUTIQUE</span>
          <h2>YOUR NEXT<br/><em>DISCOVERY AWAITS.</em></h2>
          <a href="#zone-fashion">BACK TO THE COLLECTION <ChevronLeft size={16} /></a>
        </section>

      </main>

      <footer className="showroom-b3-footer showroom-v4-footer">
        <span>ESSENZIAT</span>
        <span>THE PREMIUM DIGITAL BOUTIQUE</span>
        <button type="button" onClick={onExit}>RETURN TO STORE ↗</button>
      </footer>

      {/* Existing PRORETAIL cart and wishlist integration */}
      {selectedProduct && createPortal((
        <div
          className="showroom-v4-inspection-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeInspection();
          }}
        >
          <section
            className="showroom-v4-inspection"
            role="dialog"
            aria-modal="true"
            aria-label="Product inspection"
          >
            <div className="showroom-v4-inspection-top">
              <div>
                <span>ESSENZIAT · PRODUCT INSPECTION</span>
                <h2>THE DETAIL MATTERS.</h2>
              </div>
              <button type="button" onClick={closeInspection} aria-label="Close inspection">
                <X size={23} />
              </button>
            </div>

            <div className="showroom-v4-inspection-content">
              <div className="showroom-v4-inspection-image">
                <img src={selectedProduct.image} alt={selectedProduct.name} />
                <span>SELECTED PIECE · {selectedProduct.brand}</span>
              </div>

              <div className="showroom-v4-inspection-info">
                <span>{selectedProduct.categoryName} · {selectedProduct.brand}</span>
                <h3>{selectedProduct.name}</h3>
                <div className="showroom-v4-price">
                  ₹{Number(selectedProduct.price).toLocaleString('en-IN')}
                  {selectedProduct.mrp > selectedProduct.price && (
                    <del>₹{Number(selectedProduct.mrp).toLocaleString('en-IN')}</del>
                  )}
                </div>

                <div className="showroom-v4-rating">
                  <Star size={15} fill="currentColor" />
                  {selectedProduct.rating} / 5
                  <small>DEMO CATALOGUE RATING</small>
                </div>

                <p>{selectedProduct.description}</p>

                <label className="showroom-v4-size-label">SELECT SIZE / OPTION</label>
                <div className="showroom-v4-size-options">
                  {getSizes(selectedProduct).map(size => (
                    <button
                      type="button"
                      key={size}
                      className={selectedSize === size ? 'is-selected' : ''}
                      onClick={() => setSelectedSize(size)}
                    >
                      {size}
                    </button>
                  ))}
                </div>

                <div className="showroom-v4-inspection-actions">
                  <button type="button" onClick={addSelectedProduct} disabled={!onAddToCart}>
                    <ShoppingBag size={17} /> ADD TO CART
                  </button>
                  <button
                    type="button"
                    className={isWishlisted ? 'is-saved' : ''}
                    onClick={() => onToggleWishlist?.(selectedProduct.id)}
                  >
                    <Heart size={17} fill={isWishlisted ? 'currentColor' : 'none'} />
                    {isWishlisted ? 'SAVED' : 'SAVE'}
                  </button>
                </div>

                <div className="showroom-v4-delivery">
                  ✓ DEMO STORE · STANDARD DELIVERY ESTIMATE 3–7 DAYS
                </div>
              </div>
            </div>
          </section>
        </div>
      ), document.body)}
    </div>
  );
}
