import React, { useEffect, useMemo, useRef, useState } from 'react';
import ShowroomPage from './pages/showroom/ShowroomExperience.jsx';
import {
  ShieldCheck,
  Truck,
  Search,
  ShoppingCart,
  Star,
  ArrowRight,
  Check,
  ChevronRight,
  X,
  Heart,
  SlidersHorizontal,
  Plus,
  Minus,
  ShoppingBag,
  ChevronLeft,
} from 'lucide-react';


// ============================================================================
// 1. LOCAL DEMO CATALOGUE GENERATOR
// NOTE: These are generated demo records, not verified products or reviews.
// ============================================================================
const CATEGORIES = [
  { id: 'men', name: 'Men', icon: '👔' },
  { id: 'women', name: 'Women', icon: '👗' },
  { id: 'electronics', name: 'Electronics & Audio', icon: '💻' },
  { id: 'footwear', name: 'Footwear & Sneakers', icon: '👟' },
  { id: 'watches', name: 'Watches & Wearables', icon: '⌚' },
  { id: 'home', name: 'Home & Kitchen', icon: '🏠' },
  { id: 'beauty', name: 'Grooming & Beauty', icon: '✨' },
];

const NAV_CATEGORIES = [
  { id: 'all', name: 'All' },
  { id: 'men', name: 'Men' },
  { id: 'women', name: 'Women' },
  { id: 'electronics', name: 'Electronics' },
  { id: 'footwear', name: 'Footwear' },
  { id: 'watches', name: 'Watches' },
  { id: 'home', name: 'Home' },
  { id: 'beauty', name: 'Beauty' },
];

const PRIVATE_LABELS = {
  men: ['Vello Men', 'Urban Thread', 'Nomad Streetwear', 'Moda Studio', 'Kratos Male', 'Apex Male'],
  women: ['Knit & Co', 'Aura Women', 'Loom & Weave', 'Moda Studio', 'Zenith Chic', 'Verve Studio'],
  electronics: ['Kratos Audio', 'Zonic Tech', 'Aura Sound', 'Hyperion Labs', 'Voltix Electronics', 'Nexo Gear'],
  fashion: ['Vello Apparel', 'Knit & Co', 'Urban Thread', 'Nomad Streetwear', 'Moda Studio', 'Loom & Weave'],
  footwear: ['Zonic Footwear', 'Stride X', 'Apex Walk', 'Terra Tread', 'Velocity Steps', 'Krypton Sport'],
  watches: ['Chronos Prime', 'Titanium Edge', 'Vanguard Time', 'Horizon Watch Co', 'Aether Horology'],
  home: ['Casa Living', 'Homestead Essentials', 'PureNest', 'Aria Kitchenware', 'Verde Decor'],
  accessories: ['Nomad Gear', 'Urban Craft', 'Aero Packs', 'Velvet & Hide', 'Titanium Studio'],
  beauty: ['Botanica Pure', 'Aura Glow', 'Derma Essence', 'Zenith Grooming', 'Verve Cosmetics'],
};

const IMAGE_POOLS = {
  men: [
    'https://images.unsplash.com/photo-1516257984-b1b4d707412e?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1521223890158-f9f7c3d5d504?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1490578474895-699cd4e2cf59?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=600&q=80',
  ],
  women: [
    'https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1562157873-818bc0726f68?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1434389677669-e08b4cac3105?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=600&q=80',
  ],
  electronics: [
    'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1583394838336-acd977736f90?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1526738549149-8e07eca6c147?auto=format&fit=crop&w=600&q=80',
  ],
  fashion: [
    'https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1521223890158-f9f7c3d5d504?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1562157873-818bc0726f68?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1434389677669-e08b4cac3105?auto=format&fit=crop&w=600&q=80',
  ],
  footwear: [
    'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1608231387042-66d1773070a5?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1584735935682-2f2b69dff9d2?auto=format&fit=crop&w=600&q=80',
  ],
  watches: [
    'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1539185441755-769473a23570?auto=format&fit=crop&w=600&q=80',
  ],
  home: [
    'https://images.unsplash.com/photo-1583847268964-b28dc8f51f92?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1507652313519-d4e9174996dd?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=600&q=80',
  ],
  accessories: [
    'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1622560480605-d83c853bc5c3?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1572635196237-14b3f281503f?auto=format&fit=crop&w=600&q=80',
  ],
  beauty: [
    'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1598440947619-2c35fc9aa908?auto=format&fit=crop&w=600&q=80',
  ],
};

const CATEGORY_PRICE_TIERS = {
  men: [199, 299, 399, 499, 599, 699, 799, 999, 1299, 1499],
  women: [199, 299, 399, 499, 599, 699, 799, 999, 1299, 1499],
  electronics: [499, 699, 999, 1299, 1499, 1999, 2499, 2999],
  fashion: [150, 199, 249, 299, 399, 499, 599, 699, 799, 999, 1299, 1499],
  footwear: [399, 499, 699, 899, 999, 1299, 1499, 1799, 1999, 2499],
  watches: [299, 399, 599, 799, 999, 1299, 1499, 1999],
  home: [150, 199, 299, 399, 499, 699, 899, 999, 1299, 1499],
  accessories: [99, 149, 199, 299, 399, 499, 699, 899, 999],
  beauty: [99, 149, 199, 249, 299, 399, 499, 699, 899, 999],
};

const DISCOUNT_TIERS = [10, 15, 20, 25, 30];

const generate1000Products = () => {
  const products = [];
  let idCounter = 1001;

  CATEGORIES.forEach((cat) => {
    const brands = PRIVATE_LABELS[cat.id];
    const pool = IMAGE_POOLS[cat.id] || IMAGE_POOLS.electronics;

    // 143 demo products per category = 1,001 products across seven categories.
    for (let i = 1; i <= 143; i += 1) {
      const brand = brands[i % brands.length];
      const priceTiers = CATEGORY_PRICE_TIERS[cat.id] || CATEGORY_PRICE_TIERS.fashion;
      const basePrice = priceTiers[(i - 1) % priceTiers.length];
      const targetDiscount = DISCOUNT_TIERS[(i - 1) % DISCOUNT_TIERS.length];
      const mrp = Math.ceil((basePrice / (1 - targetDiscount / 100)) / 10) * 10;
      const discountPct = Math.round(((mrp - basePrice) / mrp) * 100);
      const image = pool[i % pool.length];

      products.push({
        id: idCounter++,
        name: `${brand} ${cat.name.split(' ')[0]} Model ${i}`,
        category: cat.id,
        categoryName: cat.name,
        brand,
        price: basePrice,
        mrp,
        discountPct: discountPct > 0 ? discountPct : 15,
        rating: (Math.random() * 1.4 + 3.6).toFixed(1),
        reviewsCount: Math.floor(Math.random() * 850) + 12,
        image,
        secondaryImage: pool[(i + 1) % pool.length],
        inStock: true,
        isBestseller: i % 7 === 0,
        description: `${brand} ${cat.name.toLowerCase()} product for everyday use.`,
        specs: [
          `Brand: ${brand}`,
          'Package Contents: 1 Unit',
        ],
      });
    }
  });

  return products;
};

const ALL_PRODUCTS = generate1000Products();

// Presentation-only options. Existing product records are untouched.
const DEMO_COLORS = [
  'Midnight Black',
  'Cloud White',
  'Navy Blue',
  'Stone Grey',
  'Olive Green',
  'Burgundy',
];

const getProductColors = (product) => {
  const offset = Number(product?.id || 0) % DEMO_COLORS.length;
  return [
    ...DEMO_COLORS.slice(offset),
    ...DEMO_COLORS.slice(0, offset),
  ];
};

const getProductSizes = (product) => {
  if (product?.category === 'fashion') {
    return ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
  }

  if (product?.category === 'footwear') {
    return ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11'];
  }

  if (product?.category === 'watches') {
    return ['38 mm', '40 mm', '42 mm', '44 mm'];
  }

  return ['Standard'];
};

const getProductOffer = (product) => {
  const seed = Number(product?.id || 1);

  const cardPct = [5, 7, 10][seed % 3];
  const paytmPct = [5, 8, 10][(seed + 1) % 3];

  const cap =
    product?.price >= 5000 ? 1000 :
    product?.price >= 2000 ? 500 : 250;

  return { cardPct, paytmPct, cap };
};


// PRORETAIL SEARCH INDEX: searchable catalogue fields
const getSearchableProductText = (product) => {
  const specificationValues = product?.specifications &&
    typeof product.specifications === 'object'
    ? Object.entries(product.specifications).flatMap(([key, value]) => [
        key,
        value
      ])
    : [];

  const keywordValues = Array.isArray(product?.keywords)
    ? product.keywords
    : [];

  return [
    product?.name,
    product?.brand,
    product?.categoryName,
    product?.description,
    product?.shortDescription,
    product?.sku,
    product?.id,
    ...keywordValues,
    ...specificationValues
  ]
    .filter((value) => value !== undefined && value !== null)
    .map((value) => String(value))
    .join(' ')
    .toLowerCase();
};

const cartLineKey = (item) =>
  `${item.id}::${item.selectedColor || 'Standard'}::${item.selectedSize || 'Standard'}`;

const getDeliveryEstimate = () => '3–7 days';

const getProductOverview = (product) => {
  const descriptions = {
    electronics:
      'A practical everyday technology pick with a clean, versatile design. Review the listed package details and choose the finish that best suits your setup.',

    fashion:
      'A versatile wardrobe piece designed to pair easily with everyday outfits. Check the available size and colour selections before adding it to your cart.',

    footwear:
      'An everyday footwear style with a versatile look for casual use. Select your preferred size and colour before adding it to your cart.',

    watches:
      'A timepiece-inspired accessory with a versatile design. Select a display size and colour option to preview your preferred combination.',

    home:
      'A home and lifestyle item intended to complement everyday spaces. Review the displayed details and choose the finish that suits your setting.',

    accessories:
      'A versatile accessory designed to complement daily use and personal style. Select a colour and standard fit option where available.',

    beauty:
      'A personal-care and beauty category selection. Review the product listing and package information before choosing it.',
  };

  return descriptions[product?.category] ||
    'A versatile everyday product. Review the displayed product information and available options before adding it to your cart.';
};

export default function App() {
  // PRORETAIL_GLOBAL_MAGNETIC_INTERACTION_V2
  useEffect(() => {
    const root = document.getElementById('root');
    if (!root) return;

    const getButton = (target) => {
      if (!(target instanceof Element)) return null;
      return target.closest('button');
    };

    const handlePointerMove = (event) => {
      const button = getButton(event.target);

      if (!button || !root.contains(button)) return;
      if (button.closest('.showroom-root')) return;
      if (button.disabled) return;

      // Cart drawer buttons and full-screen backdrop must remain fixed.
      if (button.closest('.proretail-cart-layer')) return;

      // Orbit cards already have their own magnetic movement.
      if (button.classList.contains('category-orbit-card')) return;

      const rect = button.getBoundingClientRect();
      const offsetX = event.clientX - (rect.left + rect.width / 2);
      const offsetY = event.clientY - (rect.top + rect.height / 2);

      const maxX = Math.max(-22, Math.min(22, offsetX * 0.32));
      const maxY = Math.max(-20, Math.min(20, offsetY * 0.32));

      button.classList.add('magnetic-live');
      button.style.translate = `${maxX}px ${maxY}px`;
    };

    const handlePointerOut = (event) => {
      const button = getButton(event.target);

      if (!button || !root.contains(button)) return;
      if (button.closest('.showroom-root')) return;
      if (button.classList.contains('category-orbit-card')) return;

      if (event.relatedTarget instanceof Node && button.contains(event.relatedTarget)) {
        return;
      }

      button.style.translate = '0px 0px';
    };

    root.addEventListener('pointermove', handlePointerMove, { passive: true });
    root.addEventListener('pointerout', handlePointerOut, { passive: true });

    return () => {
      root.removeEventListener('pointermove', handlePointerMove);
      root.removeEventListener('pointerout', handlePointerOut);
    };
  }, []);
  // Navigation & page state
  const [currentPage, setCurrentPage] = useState('home');


  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedProductId, setSelectedProductId] = useState(null);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);

  // Filters, sorting & pagination
  const [maxPrice, setMaxPrice] = useState(3000);
  const [minRating, setMinRating] = useState(0);
  const [sortBy, setSortBy] = useState('featured');
  const [currentPageNum, setCurrentPageNum] = useState(1);
  const pageSize = 24;

  // Cart & wishlist state
  // PRORETAIL_FULL_CART_V1
  const [cart, setCart] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('proretail-cart-v1') || '[]');
    } catch {
      return [];
    }
  });

  const [savedForLater, setSavedForLater] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('proretail-saved-v1') || '[]');
    } catch {
      return [];
    }
  });

  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState(1);
  const [wishlist, setWishlist] = useState([]);

  const [selectedColor, setSelectedColor] = useState('Midnight Black');
  const [selectedSize, setSelectedSize] = useState('Standard');

  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [trackingOrder, setTrackingOrder] = useState(null);

  // Persist cart and saved items locally across refreshes.
  useEffect(() => {
    try {
      localStorage.setItem('proretail-cart-v1', JSON.stringify(cart));
      localStorage.setItem('proretail-saved-v1', JSON.stringify(savedForLater));
    } catch (error) {
      console.warn('Could not persist cart data:', error);
    }
  }, [cart, savedForLater]);

  // Toast notification
  const [toastMessage, setToastMessage] = useState(null);
  const showToast = (message) => {
    setToastMessage(message);
    window.setTimeout(() => setToastMessage(null), 3000);
  };

  const toggleWishlist = (id) => {
    setWishlist((items) => (
      items.includes(id) ? items.filter((itemId) => itemId !== id) : [...items, id]
    ));
  };

  // Live search recommendations
  const searchRecommendations = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const query = searchQuery.toLowerCase();
    return ALL_PRODUCTS.filter((product) =>
      getSearchableProductText(product).includes(query)
    ).slice(0, 6);
  }, [searchQuery]);

  const handleSearchSubmit = (event) => {
    event?.preventDefault();
    if (searchQuery.trim()) {
      setCurrentPage('search');
      setCurrentPageNum(1);
      setIsSearchFocused(false);
    }
  };

  // Filtered & sorted products
  const filteredProducts = useMemo(() => ALL_PRODUCTS.filter((product) => {
    if (currentPage === 'search' && searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      const matches = getSearchableProductText(product).includes(query);
      if (!matches) return false;
    }
    if (selectedCategory !== 'all' && product.category !== selectedCategory) return false;
    if (product.price > maxPrice) return false;
    if (Number.parseFloat(product.rating) < minRating) return false;
    return true;
  }).sort((a, b) => {
    if (sortBy === 'lowToHigh') return a.price - b.price;
    if (sortBy === 'highToLow') return b.price - a.price;
    if (sortBy === 'rating') return Number.parseFloat(b.rating) - Number.parseFloat(a.rating);
    if (sortBy === 'popular') return b.reviewsCount - a.reviewsCount;
    return a.id - b.id;
  }), [currentPage, searchQuery, selectedCategory, maxPrice, minRating, sortBy]);

  const paginatedProducts = useMemo(() => {
    const start = (currentPageNum - 1) * pageSize;
    return filteredProducts.slice(start, start + pageSize);
  }, [filteredProducts, currentPageNum]);

  const totalPages = Math.ceil(filteredProducts.length / pageSize);

  const selectedProduct = useMemo(
    () => ALL_PRODUCTS.find((product) => product.id === selectedProductId) || ALL_PRODUCTS[0],
    [selectedProductId],
  );

  // Cart handlers
  const addToCart = (product, quantity = 1, options = {}) => {
    const availableSizes = getProductSizes(product);

    const line = {
      ...product,
      selectedColor: options.color || 'Standard',
      selectedSize: availableSizes.includes(options.size)
        ? options.size
        : availableSizes[0],
      quantity: Math.min(10, Math.max(1, Number(quantity) || 1)),
    };

    setCart((items) => {
      const existing = items.find(
        (item) => cartLineKey(item) === cartLineKey(line)
      );

      if (existing) {
        return items.map((item) => (
          cartLineKey(item) === cartLineKey(line)
            ? { ...item, quantity: Math.min(10, item.quantity + line.quantity) }
            : item
        ));
      }

      return [...items, line];
    });

    showToast(`Added ${product.name} to Cart`);
  };

  const updateQty = (lineKey, delta) => {
    setCart((items) => items.map((item) => {
      if (cartLineKey(item) === lineKey) {
        const nextQuantity = Math.min(10, Math.max(1, item.quantity + delta));
        return { ...item, quantity: nextQuantity };
      }
      return item;
    }));
  };

  const removeFromCart = (lineKey) => {
    setCart((items) => items.filter((item) => cartLineKey(item) !== lineKey));
    showToast('Item removed from cart');
  };

  // Move an item from cart to saved-for-later.
  const saveForLater = (lineKey) => {
    const item = cart.find((entry) => cartLineKey(entry) === lineKey);
    if (!item) return;

    setSavedForLater((items) => {
      const existing = items.find((entry) => cartLineKey(entry) === lineKey);
      if (existing) {
        return items.map((entry) =>
          cartLineKey(entry) === lineKey
            ? { ...entry, quantity: Math.min(10, entry.quantity + item.quantity) }
            : entry
        );
      }
      return [...items, item];
    });

    setCart((items) => items.filter((entry) => cartLineKey(entry) !== lineKey));
    showToast('Item saved for later');
  };

  // Restore a saved item to the cart.
  const restoreSavedItem = (lineKey) => {
    const item = savedForLater.find((entry) => cartLineKey(entry) === lineKey);
    if (!item) return;

    setCart((items) => {
      const existing = items.find((entry) => cartLineKey(entry) === lineKey);
      if (existing) {
        return items.map((entry) =>
          cartLineKey(entry) === lineKey
            ? { ...entry, quantity: Math.min(10, entry.quantity + item.quantity) }
            : entry
        );
      }
      return [...items, { ...item, quantity: Math.min(10, item.quantity) }];
    });

    setSavedForLater((items) => items.filter((entry) => cartLineKey(entry) !== lineKey));
    showToast('Item moved to cart');
  };

  const applyCartCoupon = () => {
    const code = couponCode.trim().toUpperCase();

    if (code === 'SAVE10' || code === 'WELCOME5') {
      setAppliedCoupon(code);
      showToast(`${code} applied successfully`);
    } else {
      setAppliedCoupon('');
      showToast('Invalid coupon code');
    }
  };

  const clearCartCoupon = () => {
    setAppliedCoupon('');
    setCouponCode('');
  };
  const cartTotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [cart],
  );
  const cartMrpTotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.mrp * item.quantity, 0),
    [cart],
  );
  const cartQuantity = cart.reduce((sum, item) => sum + item.quantity, 0);

  const paymentSavings = cart.reduce((sum, item) => {
    const offer = getProductOffer(item);

    const percentage =
      paymentMethod === 'card'
        ? offer.cardPct
        : offer.paytmPct;

    return sum +
      Math.min(item.price * percentage / 100, offer.cap) * item.quantity;
  }, 0);

  const productDiscount = Math.max(0, cartMrpTotal - cartTotal);

  const couponDiscount = appliedCoupon === 'SAVE10'
    ? Math.min(Math.round(cartTotal * 0.10), 500)
    : appliedCoupon === 'WELCOME5'
      ? Math.min(Math.round(cartTotal * 0.05), 250)
      : 0;

  const deliveryCharge = cartTotal === 0 || cartTotal >= 999 ? 0 : 49;

  const totalPayable = Math.max(
    0,
    cartTotal - couponDiscount - Math.round(paymentSavings) + deliveryCharge
  );

  const openProductDetail = (id) => {
    setSelectedProductId(id);
    setCurrentPage('product');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openShop = (category = 'all') => {
    setSelectedCategory(category);
    setCurrentPage('shop');
    setCurrentPageNum(1);
  };

  const renderProductCard = (product) => (
    <ProductCard
      key={product.id}
      product={product}
      onOpenDetail={openProductDetail}
      onAddToCart={addToCart}
      onToggleWishlist={toggleWishlist}
      isWishlisted={wishlist.includes(product.id)}
    />
  );

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 font-sans flex flex-col">
      {/* Toast notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-gray-900 text-white px-5 py-3 rounded-lg shadow-xl text-sm font-medium flex items-center gap-2 border border-gray-700">
          <Check className="w-4 h-4 text-green-400" />
          {toastMessage}
        </div>
      )}

      {/* Header navbar */}
      <header className="sticky top-3.5 sm:top-4 z-50 w-full max-w-7xl mx-auto px-4 transition-all">
        <div className="ecom-navbar-card w-full bg-white/95 backdrop-blur-md rounded-3xl border border-gray-200/90 shadow-md transition-all overflow-hidden">
          <div className="px-5 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between gap-4">
            {/* Brand Logo & Name */}
            <button
              type="button"
              onClick={() => { setCurrentPage('home'); setSelectedCategory('all'); }}
              className="cursor-pointer flex items-center gap-2.5 text-left flex-shrink-0 hover:opacity-90 transition-opacity"
              aria-label="Go to ECOM home"
            >
              <div className="ecom-header-mark"><span>E</span></div>
              <span className="text-lg font-black tracking-wider text-gray-950">ECOM</span>
            </button>

            {/* Categories Navigation Bar */}
            <nav className="hidden md:flex items-center gap-1 lg:gap-1.5 overflow-x-auto scrollbar-none py-0.5">
              {NAV_CATEGORIES.map((cat) => (
                <button
                  type="button"
                  key={cat.id}
                  onClick={() => openShop(cat.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    selectedCategory === cat.id && currentPage === 'shop'
                      ? 'bg-gray-900 text-white shadow-sm font-bold'
                      : 'text-gray-700 hover:text-gray-950 hover:bg-gray-100'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </nav>

            {/* Right: Search (circular, small, beside cart) + Wishlist + Cart */}
            <div className="flex items-center gap-2.5 sm:gap-3 flex-shrink-0">
              {/* Search Input - Circular and compact */}
              <div className="relative">
                <form onSubmit={handleSearchSubmit} className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3.5 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search products..."
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    onFocus={() => setIsSearchFocused(true)}
                    onBlur={() => window.setTimeout(() => setIsSearchFocused(false), 200)}
                    className="w-32 sm:w-44 md:w-52 lg:w-60 pl-9 pr-3.5 py-2 bg-gray-100 hover:bg-gray-200/70 focus:bg-white border border-gray-300 rounded-full text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent transition-all"
                  />
                </form>

                {isSearchFocused && searchRecommendations.length > 0 && (
                  <div className="absolute top-full right-0 mt-2 w-72 sm:w-80 bg-white border border-gray-200 rounded-xl shadow-xl z-50 overflow-hidden">
                    <div className="p-2 bg-gray-50 text-[11px] font-semibold text-gray-500 border-b">Suggestions</div>
                    {searchRecommendations.map((product) => (
                      <button
                        type="button"
                        key={product.id}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => { openProductDetail(product.id); setIsSearchFocused(false); }}
                        className="w-full text-left p-2.5 hover:bg-blue-50 cursor-pointer flex items-center justify-between border-b last:border-none"
                      >
                        <div className="flex items-center gap-2.5">
                          <img src={product.image} alt={product.name} className="w-8 h-8 object-cover rounded border" />
                          <div>
                            <div className="text-xs font-bold text-gray-800 truncate max-w-[170px]">{product.name}</div>
                            <div className="text-[10px] text-gray-500">{product.categoryName} • <span className="font-semibold text-gray-900">₹{product.price}</span></div>
                          </div>
                        </div>
                        <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Wishlist Button */}
              <button
                type="button"
                aria-label="Show wishlist count"
                className="relative p-2 text-gray-700 hover:text-blue-600 hover:bg-gray-100 rounded-full transition-colors cursor-pointer"
                onClick={() => showToast(`${wishlist.length} items in wishlist`)}
              >
                <Heart className="w-5 h-5" />
                {wishlist.length > 0 && (
                  <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center">
                    {wishlist.length}
                  </span>
                )}
              </button>

              {/* Cart Button */}
              <button
                type="button"
                aria-label={`Open full cart, ${cartQuantity} items`}
                className="relative p-2 text-gray-700 hover:text-blue-600 hover:bg-gray-100 rounded-full transition-colors cursor-pointer"
                onClick={() => {
                  setIsCartOpen(false);
                  setCurrentPage('cart');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                <ShoppingCart className="w-5 h-5" />
                {cartQuantity > 0 && (
                  <span className="absolute -top-1 -right-1 bg-blue-600 text-white text-[10px] font-bold min-w-4 h-4 px-1 rounded-full flex items-center justify-center">
                    {cartQuantity > 99 ? '99+' : cartQuantity}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Integrated Trust & Reassurance Bar (Merged cleanly inside the navbar card) */}
          <div className="hidden sm:flex items-center justify-between px-6 py-2.5 bg-gray-50/70 border-t border-gray-100/90 text-xs text-gray-600 font-medium">
            <div className="flex items-center gap-2">
              <Truck className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
              <span><strong>Free Express Delivery</strong> on orders over ₹999</span>
            </div>
            <div className="w-px h-3.5 bg-gray-200" />
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
              <span><strong>100% Verified Quality</strong> from certified brands</span>
            </div>
            <div className="w-px h-3.5 bg-gray-200" />
            <div className="flex items-center gap-2">
              <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500 flex-shrink-0" />
              <span><strong>4.9/5 Rating</strong> · 12,500+ happy buyers</span>
            </div>
          </div>

          {/* Mobile category pills */}
          <div className="md:hidden flex items-center gap-1.5 overflow-x-auto px-4 py-2 border-t border-gray-100 scrollbar-none">
            {NAV_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => openShop(cat.id)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                  selectedCategory === cat.id && currentPage === 'shop'
                    ? 'bg-gray-900 text-white'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 pt-6 sm:pt-8 pb-10" >
        {/* Home page */}
        {currentPage === 'home' && (
          <div className="home-showcase">

            {/* CATEGORY ORBIT HERO SECTION */}
            <section className="category-orbit-section">
              <div className="category-orbit-glow category-orbit-glow-pink" />
              <div className="category-orbit-glow category-orbit-glow-cyan" />

              <div className="category-orbit-scroll-hint">
                <span className="category-orbit-scroll-dot" />
                SCROLL NEAR A CARD TO ROTATE · CLICK TO EXPLORE
              </div>

              <CategoryOrbit
                categories={CATEGORIES}
                onSelect={openShop}
              />

              {/* QUICK JUMP CATEGORIES (Hick's Law: 1-click convenience) */}
              <div className="category-orbit-quick-strip">
                <span className="category-orbit-quick-label">QUICK ACCESS:</span>
                <div className="category-orbit-quick-pills">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => openShop(cat.id)}
                      className="category-orbit-quick-btn"
                    >
                      <span>{cat.icon}</span>
                      <span>{cat.name}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => openShop('all')}
                    className="category-orbit-quick-btn is-all"
                  >
                    <span>⚡</span>
                    <span>All Products</span>
                  </button>
                </div>
              </div>

              <div className="category-orbit-footer">
                <span>ECOM COLLECTIONS</span>
                <span>01 — 07</span>
              </div>
            </section>

            {/* STORYTELLING FLOW BRIDGE 01 -> 02 */}
            <div className="home-section-bridge">
              <div className="home-bridge-line" />
              <div className="home-bridge-badge">
                <span className="home-bridge-pulse" />
                <span>CHAPTER 02 · CURATED BESTSELLERS VAULT</span>
              </div>
              <div className="home-bridge-line" />
            </div>

            {/* TOP SELLING VAULT (Second card placed beneath Top 1) */}
            <TopSellingVault products={ALL_PRODUCTS} onAddToCart={addToCart} />

            {/* STORYTELLING FLOW BRIDGE 02 -> 03 */}
            <div className="home-section-bridge">
              <div className="home-bridge-line" />
              <div className="home-bridge-badge">
                <span className="home-bridge-pulse" />
                <span>CHAPTER 03 · LIMITED SEASONAL DROPS</span>
              </div>
              <div className="home-bridge-line" />
            </div>

            {/* PRORETAIL_CAMPAIGN_POSTERS_V1 */}
            <SaleCampaignPosters
              products={ALL_PRODUCTS}
              onShop={openShop}
            />

          </div>
        )}
        {/* Shop catalogue or search results */}
        {(currentPage === 'shop' || currentPage === 'search') && (
          <div className="flex flex-col md:flex-row gap-6">
            {/* Sidebar filters */}
            <aside className="w-full md:w-64 bg-white border border-gray-200 rounded-xl p-5 h-fit space-y-6">
              <div className="flex items-center justify-between pb-3 border-b border-gray-200">
                <div className="flex items-center gap-2 font-bold text-sm text-gray-800">
                  <SlidersHorizontal className="w-4 h-4 text-blue-600" />
                  <span>Filters</span>
                </div>
                <button type="button" onClick={() => { setSelectedCategory('all'); setMaxPrice(3000); setMinRating(0); setCurrentPageNum(1); }} className="text-xs text-blue-600 hover:underline">Reset</button>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Category</label>
                <div className="space-y-1">
                  <button type="button" onClick={() => { setSelectedCategory('all'); setCurrentPageNum(1); }} className={`w-full text-left text-xs px-2.5 py-1.5 rounded-md font-medium ${selectedCategory === 'all' ? 'bg-blue-50 text-blue-700 font-bold' : 'text-gray-600 hover:bg-gray-100'}`}>All Categories</button>
                  {CATEGORIES.map((category) => (
                    <button type="button" key={category.id} onClick={() => { setSelectedCategory(category.id); setCurrentPageNum(1); }} className={`w-full text-left text-xs px-2.5 py-1.5 rounded-md font-medium flex justify-between ${selectedCategory === category.id ? 'bg-blue-50 text-blue-700 font-bold' : 'text-gray-600 hover:bg-gray-100'}`}>
                      <span>{category.name}</span>
                      <span className="text-gray-400">143</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-bold text-gray-700 mb-2">
                  <span>Max Price:</span>
                  <span className="text-blue-600 font-black">₹{maxPrice}</span>
                </div>
                <input type="range" min="100" max="3000" step="100" value={maxPrice} onChange={(event) => { setMaxPrice(Number(event.target.value)); setCurrentPageNum(1); }} className="w-full accent-blue-600 cursor-pointer" />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Minimum Rating</label>
                <div className="space-y-1">
                  {[4, 3, 2].map((stars) => (
                    <button type="button" key={stars} onClick={() => { setMinRating(minRating === stars ? 0 : stars); setCurrentPageNum(1); }} className={`w-full text-left text-xs px-2.5 py-1.5 rounded-md font-medium flex items-center gap-1.5 ${minRating === stars ? 'bg-blue-50 text-blue-700 font-bold' : 'text-gray-600 hover:bg-gray-100'}`}>
                      <Star className="w-3.5 h-3.5 fill-yellow-400 text-yellow-400" />
                      <span>{stars} Stars & Above</span>
                    </button>
                  ))}
                </div>
              </div>
            </aside>

            {/* Catalogue grid */}
            <section className="flex-1 space-y-4">
              <div className="bg-white border border-gray-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-lg font-bold text-gray-900">
                    {currentPage === 'search' ? `Search Results for "${searchQuery}"` : selectedCategory === 'all' ? 'All Products Catalog' : CATEGORIES.find((category) => category.id === selectedCategory)?.name}
                  </h1>
                  <span className="text-xs text-gray-500">Showing {filteredProducts.length} items (Page {currentPageNum} of {totalPages || 1})</span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-gray-500">Sort By:</span>
                  <select value={sortBy} onChange={(event) => { setSortBy(event.target.value); setCurrentPageNum(1); }} className="bg-gray-50 border border-gray-300 rounded-md text-xs font-semibold text-gray-700 px-3 py-1.5">
                    <option value="featured">Featured Picks</option>
                    <option value="lowToHigh">Price: Low to High</option>
                    <option value="highToLow">Price: High to Low</option>
                    <option value="rating">Highest Rated</option>
                    <option value="popular">Most Popular</option>
                  </select>
                </div>
              </div>

              {paginatedProducts.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {paginatedProducts.map(renderProductCard)}
                </div>
              ) : (
                <div className="bg-white border rounded-xl p-12 text-center text-gray-500">
                  <h3 className="text-base font-bold text-gray-800">No matching products found</h3>
                  <p className="text-xs text-gray-500 mt-1">Try adjusting your price range or category filter.</p>
                </div>
              )}

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex justify-center items-center gap-2 pt-4">
                  <button type="button" onClick={() => setCurrentPageNum((page) => Math.max(page - 1, 1))} disabled={currentPageNum === 1} className="px-3 py-1.5 bg-white border rounded text-xs font-bold disabled:opacity-40" aria-label="Previous page">
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-semibold text-gray-700">Page {currentPageNum} of {totalPages}</span>
                  <button type="button" onClick={() => setCurrentPageNum((page) => Math.min(page + 1, totalPages))} disabled={currentPageNum === totalPages} className="px-3 py-1.5 bg-white border rounded text-xs font-bold disabled:opacity-40" aria-label="Next page">
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </section>
          </div>
        )}

        {/* Product detail page */}
        {currentPage === 'product' && selectedProduct && (
          <div className="bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 space-y-8">
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <button type="button" onClick={() => setCurrentPage('home')} className="hover:underline">Home</button>
              <ChevronRight className="w-3.5 h-3.5" />
              <button type="button" onClick={() => { setCurrentPage('shop'); setSelectedCategory(selectedProduct.category); }} className="hover:underline">{selectedProduct.categoryName}</button>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="font-semibold text-gray-800 line-clamp-1">{selectedProduct.name}</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="border border-gray-200 rounded-xl overflow-hidden bg-gray-50 h-96 flex items-center justify-center">
                <img
                  src={selectedProduct.image}
                  alt={selectedProduct.name}
                  className="h-full w-full object-cover"
                  data-proretail-primary-image="true"
                  onLoad={(event) => {
                    event.currentTarget.dataset.loaded = "true";
                  }}
                  onError={(event) => {
                    const image = event.currentTarget;
                    image.onerror = null;
                    image.dataset.loaded = "true";
                    image.src = "data:image/svg+xml;charset=UTF-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='400'%3E%3Crect width='400' height='400' fill='%23eef2f7'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%2364748b' font-size='20'%3EImage unavailable%3C/text%3E%3C/svg%3E";
                  }}
                />
              </div>

              <div className="space-y-5">
                <div>
                  <span className="text-xs font-bold text-blue-600 uppercase tracking-widest">{selectedProduct.brand}</span>
                  <h1 className="text-2xl font-black text-gray-900 mt-1">{selectedProduct.name}</h1>
                  <div className="flex items-center gap-3 mt-2">
                    <div className="flex items-center gap-1 bg-green-600 text-white text-xs font-bold px-2 py-0.5 rounded">
                      <span>{selectedProduct.rating}</span>
                      <Star className="w-3 h-3 fill-white" />
                    </div>
                    <span className="text-xs text-gray-500 font-medium">({selectedProduct.reviewsCount} Reviews)</span>
                  </div>
                </div>

                <div className="proretail-detail-price bg-gray-50 p-4 rounded-xl border border-gray-200">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span className="text-xs font-bold text-gray-500 uppercase tracking-wide">Special Price</span>
                    <span className="text-xs font-black text-green-700 bg-green-100 px-2 py-1 rounded">{selectedProduct.discountPct}% OFF</span>
                  </div>
                  <div className="inline-flex items-center bg-green-50 border border-green-200 rounded-xl px-4 py-2">
                    <span className="text-3xl font-black text-green-700">₹{selectedProduct.price}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="text-sm text-gray-400 line-through font-semibold">₹{selectedProduct.mrp}</span>
                    <span className="text-sm font-bold text-green-700">Save ₹{selectedProduct.mrp - selectedProduct.price}</span>
                  </div>
                </div>


                {selectedProduct.stock !== undefined && selectedProduct.stock !== null && (
                  <div className="proretail-stock-status">
                    <span className={selectedProduct.stock > 0 ? "in-stock" : "out-of-stock"}>
                      {selectedProduct.stock > 0
                        ? `In stock · ${selectedProduct.stock} available`
                        : "Currently out of stock"}
                    </span>
                  </div>
                )}

                <p className="text-xs text-gray-600 leading-relaxed">{selectedProduct.description}</p>

                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-bold text-gray-900 uppercase">Product overview</h4>
                  </div>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    {getProductOverview(selectedProduct)}
                  </p>
                </div>

                <div className="border-t border-b border-gray-200 py-4 space-y-2">
                  <h4 className="text-xs font-bold text-gray-900 uppercase">Specifications</h4>
                  <ul className="grid grid-cols-2 gap-2 text-xs text-gray-600">
                    {selectedProduct.specs.map((specification, index) => (
                      <li key={index} className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-blue-600" /><span>{specification}</span></li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-3 border-b border-gray-200 pb-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-gray-900 uppercase">Choose options</h4>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-2">
                      Colour
                    </label>

                    <div className="flex flex-wrap gap-2">
                      {getProductColors(selectedProduct).map((color) => (
                        <button
                          type="button"
                          key={color}
                          onClick={() => setSelectedColor(color)}
                          className={`px-3 py-1.5 rounded-md border text-xs ${
                            selectedColor === color
                              ? 'border-blue-600 bg-blue-50 text-blue-700'
                              : 'border-gray-200 text-gray-600'
                          }`}
                        >
                          {color}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-2">
                      Size / Fit
                    </label>

                    <select
                      value={
                        getProductSizes(selectedProduct).includes(selectedSize)
                          ? selectedSize
                          : getProductSizes(selectedProduct)[0]
                      }
                      onChange={(event) => setSelectedSize(event.target.value)}
                      className="w-full sm:w-48 border border-gray-300 rounded-lg px-3 py-2 text-xs bg-white"
                    >
                      {getProductSizes(selectedProduct).map((size) => (
                        <option key={size} value={size}>{size}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="proretail-detail-offers rounded-xl border border-blue-100 bg-blue-50/60 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-gray-800">Bank & Payment Offers</h4>
                    <span className="text-[10px] text-emerald-600 font-semibold">Available</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-white border border-gray-100 p-2">
                      <div className="font-bold text-gray-800">Credit card</div>
                      <div className="text-blue-700 font-black mt-1">
                        {getProductOffer(selectedProduct).cardPct}% off
                      </div>
                      <div className="text-[10px] text-gray-500">
                        Instant savings · up to ₹{getProductOffer(selectedProduct).cap}
                      </div>
                    </div>

                    <div className="rounded-lg bg-white border border-gray-100 p-2">
                      <div className="font-bold text-gray-800">Paytm / UPI</div>
                      <div className="text-blue-700 font-black mt-1">
                        {getProductOffer(selectedProduct).paytmPct}% off
                      </div>
                      <div className="text-[10px] text-gray-500">
                        Instant savings · up to ₹{getProductOffer(selectedProduct).cap}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-gray-900 uppercase">Delivery & returns</h4>
                  </div>

                  <p className="text-xs text-gray-600">
                    Estimated delivery: {getDeliveryEstimate()} from order placement with express dispatch.
                  </p>

                  <p className="text-xs text-gray-600">
                    Hassle-free 7-day returns on eligible unused items with original tags and packaging intact.
                  </p>
                </div>

                <div className="border-t border-gray-200 pt-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-gray-900 uppercase">Customer feedback</h4>
                    <span className="text-[10px] text-emerald-600 font-semibold">Verified Buyers</span>
                  </div>

                  {[
                    { name: 'Aarav M.', comment: 'Exceptional build quality and finish. Delivered earlier than expected!' },
                    { name: 'Pooja S.', comment: 'Exactly as described. Great styling and premium feel for everyday use.' },
                    { name: 'Kavita R.', comment: 'Superb packaging and customer support. Definitely worth the price.' },
                  ].map((review, index) => (
                    <div key={index} className="rounded-lg bg-gray-50 p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-gray-800">
                          {review.name}
                        </span>
                        <span className="text-[10px] text-emerald-600 font-medium">✓ Verified Purchase</span>
                      </div>
                      <p className="text-xs text-gray-600 mt-1">{review.comment}</p>
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-4 pt-2">
                  <button type="button" onClick={() => addToCart(selectedProduct, 1, { color: selectedColor, size: selectedSize })} className="magnetic-target flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold py-3.5 rounded-xl shadow-md flex items-center justify-center gap-2 text-sm">
                    <ShoppingCart className="w-5 h-5" />
                    <span>Add to Shopping Cart</span>
                  </button>
                  <button type="button" onClick={() => { addToCart(selectedProduct, 1, { color: selectedColor, size: selectedSize }); setIsCartOpen(true); }} className="magnetic-target flex-1 bg-gray-900 hover:bg-black text-white font-bold py-3.5 rounded-xl text-sm">
                    Buy Now Instant
                  </button>
                </div>
              </div>
            </div>

              <section className="proretail-recommendations">
                <div className="proretail-recommendation-heading">
                  <div>
                    <span className="proretail-recommendation-eyebrow">DISCOVER MORE</span>
                    <h2>You may also like</h2>
                    <p>Explore more products from our collection.</p>
                  </div>
                </div>

                {(() => {
                  const recommendations = ALL_PRODUCTS
                    .filter((item) =>
                      item.id !== selectedProduct.id &&
                      item.category === selectedProduct.category
                    )
                    .slice(0, 8);

                  return recommendations.length > 0 ? (
                    <div className="proretail-recommendation-grid">
                      {recommendations.map((item) => (
                        <button
                          type="button"
                          key={item.id}
                          className="proretail-recommendation-card"
                          onClick={() => openProductDetail(item.id)}
                          aria-label={`View ${item.name}`}
                        >
                          <div className="proretail-recommendation-image">
                            <img
                              src={item.image}
                              alt={item.name}
                              loading="lazy"
                              onError={(event) => {
                                const image = event.currentTarget;
                                image.onerror = null;
                                image.src = "data:image/svg+xml;charset=UTF-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='400'%3E%3Crect width='400' height='400' fill='%23eef2f7'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%2364748b' font-size='20'%3EImage unavailable%3C/text%3E%3C/svg%3E";
                              }}
                            />
                          </div>

                          <div className="proretail-recommendation-info">
                            <span className="proretail-recommendation-brand">
                              {item.brand}
                            </span>
                            <span className="proretail-recommendation-name">
                              {item.name}
                            </span>
                            <div className="proretail-recommendation-price">
                              ₹{Number(item.price || 0).toLocaleString("en-IN")}
                              {item.mrp > item.price && (
                                <>
                                  <del>₹{Number(item.mrp).toLocaleString("en-IN")}</del>
                                  <span>{item.discountPct}% OFF</span>
                                </>
                              )}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="proretail-recommendation-empty">
                      More products coming soon.
                    </p>
                  );
                })()}
              </section>
          </div>
        )}

      {/* PRORETAIL_FULL_CART_V1 — Dedicated shopping cart page */}
      {currentPage === 'cart' && (
        <section className="max-w-7xl mx-auto px-4 py-8 min-h-[65vh]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-7">
            <div>
              <p className="text-xs font-bold tracking-[0.2em] text-blue-600"><span className="essenziat-rgb-text">ECOM</span> CHECKOUT</p>
              <h1 className="text-2xl md:text-3xl font-black text-gray-900 mt-1">
                Shopping Cart ({cartQuantity} items)
              </h1>
              <p className="text-sm text-gray-500 mt-1">Review your products and order total.</p>
            </div>
            <button
              type="button"
              onClick={() => openShop('all')}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-gray-300 text-sm font-bold hover:bg-gray-50"
            >
              <ArrowRight className="w-4 h-4 rotate-180" />
              Continue Shopping
            </button>
          </div>

          {cart.length === 0 ? (
            <div className="bg-white border rounded-2xl p-10 md:p-16 text-center">
              <ShoppingCart className="w-16 h-16 mx-auto text-gray-300 mb-4" />
              <h2 className="text-xl font-black text-gray-900">Your cart is empty</h2>
              <p className="text-sm text-gray-500 mt-2">Add products to see them here.</p>
              <button
                type="button"
                onClick={() => openShop('all')}
                className="mt-6 bg-blue-600 text-white px-6 py-3 rounded-lg font-bold text-sm hover:bg-blue-700"
              >
                Explore Products
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
              <div className="space-y-4">
                {cart.map((item) => {
                  const lineKey = cartLineKey(item);
                  const unitPrice = Number.isFinite(Number(item.price)) ? Number(item.price) : 0;
                  const unitMrp = Number.isFinite(Number(item.mrp)) ? Number(item.mrp) : unitPrice;
                  const itemQuantity = Math.max(1, Number(item.quantity) || 1);
                  const unitSaving = Math.max(0, unitMrp - unitPrice);
                  const savingPercent = unitMrp > 0
                    ? Math.round((unitSaving / unitMrp) * 100)
                    : 0;

                  return (
                    <article
                      key={lineKey}
                      className="bg-white border border-gray-200 rounded-xl p-4 flex flex-col sm:flex-row gap-4"
                    >
                      <button
                        type="button"
                        onClick={() => openProductDetail(item.id)}
                        className="w-full sm:w-32 h-36 sm:h-32 shrink-0 bg-gray-50 rounded-lg overflow-hidden"
                        aria-label={`View ${item.name}`}
                      >
                        <img
                          src={item.image}
                          alt={item.name}
                          className="w-full h-full object-contain"
                        />
                      </button>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-[11px] font-bold tracking-wider text-gray-400 uppercase">
                              {item.brand}
                            </p>
                            <h2 className="font-bold text-gray-900 mt-1">{item.name}</h2>
                            <p className="text-xs text-gray-500 mt-1">
                              Colour: {item.selectedColor} · Size: {item.selectedSize}
                            </p>
                          </div>
                          <span className="text-xs font-bold text-green-700 bg-green-50 px-2 py-1 rounded">
                            {savingPercent}% OFF
                          </span>
                        </div>

                        <div className="flex flex-wrap items-baseline gap-2 mt-3">
                          <span className="text-lg font-black text-gray-900">
                            ₹{unitPrice.toLocaleString('en-IN')}
                          </span>
                          <span className="text-sm text-gray-400 line-through">
                            ₹{unitMrp.toLocaleString('en-IN')}
                          </span>
                          <span className="text-xs font-semibold text-green-700">
                            Save ₹{unitSaving.toLocaleString('en-IN')} per item
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
                          <div className="flex items-center border rounded-lg overflow-hidden">
                            <button
                              type="button"
                              disabled={item.quantity <= 1}
                              onClick={() => updateQty(lineKey, -1)}
                              className="px-3 py-2 hover:bg-gray-100 disabled:opacity-30"
                              aria-label={`Decrease ${item.name} quantity`}
                            >
                              <Minus className="w-4 h-4" />
                            </button>
                            <span className="px-3 text-sm font-bold tabular-nums">
                              {itemQuantity}
                            </span>
                            <button
                              type="button"
                              disabled={item.quantity >= 10}
                              onClick={() => updateQty(lineKey, 1)}
                              className="px-3 py-2 hover:bg-gray-100 disabled:opacity-30"
                              aria-label={`Increase ${item.name} quantity`}
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="text-right">
                            <p className="text-[10px] text-gray-400">Item total</p>
                            <p className="font-black text-gray-900">
                              ₹{(unitPrice * itemQuantity).toLocaleString('en-IN')}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-4 mt-3 pt-3 border-t">
                          <button
                            type="button"
                            onClick={() => saveForLater(lineKey)}
                            className="text-xs font-semibold text-blue-600 hover:underline"
                          >
                            Save for later
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFromCart(lineKey)}
                            className="text-xs font-semibold text-red-600 hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}

                <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 flex items-center gap-3">
                  <Truck className="w-6 h-6 text-blue-600 shrink-0" />
                  <div>
                    <p className="text-sm font-bold text-gray-900">
                      {cartTotal >= 999
                        ? 'Free delivery benefit unlocked'
                        : `Add ₹${(999 - cartTotal).toLocaleString('en-IN')} more for free delivery`}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      Complimentary express delivery applies automatically at ₹999+.
                    </p>
                  </div>
                </div>
              </div>

              <aside className="bg-white border border-gray-200 rounded-xl p-5 lg:sticky lg:top-24">
                <h2 className="text-lg font-black text-gray-900">Price Details</h2>
                <p className="text-xs text-gray-400 mt-1">
                  {cartQuantity} item(s) in your order
                </p>

                <div className="mt-5 space-y-3 text-sm">
                  <div className="flex justify-between gap-3 text-gray-600">
                    <span>Total MRP</span>
                    <span>₹{cartMrpTotal.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between gap-3 text-gray-600">
                    <span>Selling price</span>
                    <span>₹{cartTotal.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between gap-3 text-green-700">
                    <span>Product discount</span>
                    <span>-₹{productDiscount.toLocaleString('en-IN')}</span>
                  </div>

                  <div className="border-t pt-4">
                    <p className="font-bold text-gray-900 text-sm mb-3">Apply coupon</p>
                    <div className="flex gap-2">
                      <input
                        value={couponCode}
                        onChange={(event) => setCouponCode(event.target.value.toUpperCase())}
                        placeholder="Enter coupon code"
                        aria-label="Coupon code"
                        className="min-w-0 flex-1 border rounded-lg px-3 py-2 text-xs uppercase"
                      />
                      <button
                        type="button"
                        onClick={applyCartCoupon}
                        className="bg-gray-900 text-white px-4 rounded-lg text-xs font-bold"
                      >
                        Apply
                      </button>
                    </div>

                    {appliedCoupon ? (
                      <div className="flex items-center justify-between mt-2 text-xs text-green-700">
                        <span>{appliedCoupon} applied</span>
                        <button type="button" onClick={clearCartCoupon} className="underline">
                          Remove
                        </button>
                      </div>
                    ) : (
                      <p className="text-[10px] text-gray-500 mt-2">
                        Use code <strong className="text-blue-600">SAVE10</strong> or <strong className="text-blue-600">WELCOME5</strong> at checkout.
                      </p>
                    )}
                  </div>

                  {couponDiscount > 0 && (
                    <div className="flex justify-between gap-3 text-green-700">
                      <span>Coupon discount</span>
                      <span>-₹{couponDiscount.toLocaleString('en-IN')}</span>
                    </div>
                  )}

                  <div className="border-t pt-4">
                    <p className="font-bold text-gray-900 text-sm mb-2">
                      Available Payment Offers
                    </p>
                    <div className="flex justify-between gap-3 text-xs text-gray-600">
                      <span>Estimated {paymentMethod === 'card' ? 'card' : 'UPI'} savings</span>
                      <span className="text-green-700 font-semibold">
                        -₹{Math.round(paymentSavings).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <p className="text-[10px] text-gray-500 mt-2">
                      Instant discount automatically applied based on payment mode.
                    </p>
                  </div>

                  <div className="flex justify-between gap-3 text-gray-600">
                    <span>Delivery charge</span>
                    <span>
                      {deliveryCharge === 0
                        ? <span className="text-green-700 font-semibold">FREE</span>
                        : `₹${deliveryCharge}`}
                    </span>
                  </div>

                  <div className="border-t pt-4 flex justify-between gap-3 items-center">
                    <span className="font-black text-gray-900">Total payable</span>
                    <span className="text-xl font-black text-blue-600">
                      ₹{Math.round(totalPayable).toLocaleString('en-IN')}
                    </span>
                  </div>

                  <p className="text-xs text-green-700 font-semibold">
                    You save ₹{(productDiscount + couponDiscount + Math.round(paymentSavings)).toLocaleString('en-IN')} in total
                  </p>

                  <button
                    type="button"
                    disabled={cart.length === 0}
                    onClick={() => {
                      setIsCartOpen(false);
                      setIsCheckoutOpen(true);
                    }}
                    className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold py-3.5 rounded-lg text-sm flex items-center justify-center gap-2"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    Proceed to Checkout
                  </button>

                  <p className="text-[10px] text-center text-gray-500 flex items-center justify-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>100% Secure Checkout Guarantee</span>
                  </p>
                </div>
              </aside>
            </div>
          )}

          {savedForLater.length > 0 && (
            <section className="mt-10">
              <h2 className="text-xl font-black text-gray-900 mb-4">
                Saved for Later ({savedForLater.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {savedForLater.map((item) => {
                  const lineKey = cartLineKey(item);
                  return (
                    <article key={lineKey} className="bg-white border rounded-xl p-3 flex gap-3">
                      <img
                        src={item.image}
                        alt={item.name}
                        className="w-20 h-20 object-contain bg-gray-50 rounded-lg"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] text-gray-400 font-bold">{item.brand}</p>
                        <p className="text-sm font-bold text-gray-900 line-clamp-2">{item.name}</p>
                        <p className="text-sm font-black mt-1">₹{item.price}</p>
                        <button
                          type="button"
                          onClick={() => restoreSavedItem(lineKey)}
                          className="text-xs text-blue-600 font-bold mt-2 hover:underline"
                        >
                          Move to cart
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}
        </section>
      )}
      </main>

      {/* Cart slide drawer */}
      {true && (
        <div
          className={`proretail-cart-layer ${isCartOpen ? "is-expanded" : ""}`}
          role={isCartOpen ? "dialog" : undefined}
          aria-modal={isCartOpen ? "true" : undefined}
          aria-label="Shopping cart"
          aria-hidden={!isCartOpen}
        >
          {isCartOpen && (
            <button
              type="button"
              className="proretail-cart-backdrop"
              onClick={() => setIsCartOpen(false)}
              aria-label="Close cart overlay"
            />
          )}
          <div className="proretail-holo-panel">
            <div
              className="proretail-holo-head"
              onClick={() => setIsCartOpen(true)}
              role="button"
              tabIndex={0}
              aria-expanded={isCartOpen}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setIsCartOpen(true);
                }
              }}
            >
              <div className="flex items-center gap-2 font-bold text-gray-900 text-xs">
                <ShoppingBag className="w-4 h-4 text-blue-600" />
                <span>Cart ({cartQuantity})</span>
              </div>
              {isCartOpen && (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    setIsCartOpen(false);
                  }}
                  className="proretail-holo-close"
                  aria-label="Collapse cart"
                  title="Collapse cart"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="proretail-holo-body">
              {cart.length > 0 ? (
                cart.map((item) => (
                  <div key={cartLineKey(item)} className="flex gap-3 border-b border-gray-100 pb-3">
                    <img src={item.image} alt={item.name} className="w-16 h-16 object-cover rounded border" />
                    <div className="flex-1">
                      <div className="text-xs font-bold text-gray-800 line-clamp-1">{item.name}</div>
                      <div className="text-[10px] text-gray-500 mt-1">{item.selectedColor} · {item.selectedSize}</div><div className="text-[10px] text-gray-500 font-semibold">{item.brand}</div>
                      <div className="text-xs text-blue-600 font-bold mt-1">₹{Number(item.price || 0).toLocaleString('en-IN')} each</div>
                      <div className="text-xs text-gray-800 font-bold mt-0.5">Item total: ₹{(Number(item.price || 0) * Math.max(1, Number(item.quantity) || 1)).toLocaleString('en-IN')}</div>
                      <div className="flex items-center justify-between mt-2">
                        <div className="flex items-center border rounded">
                          <button type="button" onClick={() => updateQty(cartLineKey(item), -1)} className="p-1" aria-label={`Decrease ${item.name} quantity`}><Minus className="w-3 h-3" /></button>
                          <span className="px-2 text-xs font-bold">{item.quantity}</span>
                          <button type="button" onClick={() => updateQty(cartLineKey(item), 1)} className="p-1" aria-label={`Increase ${item.name} quantity`}><Plus className="w-3 h-3" /></button>
                        </div>
                        <button type="button" onClick={() => removeFromCart(cartLineKey(item))} className="text-[11px] text-red-500 font-medium hover:underline">Remove</button>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-12 text-gray-400 space-y-2">
                  <ShoppingCart className="w-12 h-12 mx-auto text-gray-300" />
                  <p className="text-sm font-semibold">Your Cart is empty</p>
                </div>
              )}
            </div>

            {cart.length > 0 && (
              <div className="proretail-holo-footer">
                <div className="flex justify-between items-center gap-3">
                  <div>
                    <p className="text-sm font-bold text-gray-500">
                      Cart Total
                    </p>
                    <p className="text-[11px] text-gray-500 mt-1">
                      {cartQuantity} items · All quantities included
                    </p>
                  </div>

                  <span className="text-xl font-black text-gray-900">
                    ₹{cartTotal.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Checkout modal — demonstration only; no payment gateway or order backend */}
      {isCheckoutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Checkout">
          <div className="bg-white max-w-lg w-full rounded-2xl shadow-2xl overflow-hidden">
            <div className="p-4 bg-gray-900 text-white flex justify-between items-center">
              <div className="flex items-center gap-2"><span className="font-bold text-sm">Checkout (Step {checkoutStep} of 2)</span></div>
              <button type="button" onClick={() => setIsCheckoutOpen(false)} className="text-gray-400 hover:text-white" aria-label="Close checkout"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6">
              {checkoutStep === 1 ? (
                <div className="space-y-4">
                  <h3 className="font-bold text-sm text-gray-800">1. Delivery Address</h3>
                  <input type="text" placeholder="Full Name" aria-label="Full name" className="w-full text-xs p-2.5 border rounded-md" defaultValue="Rahul Sharma" />
                  <input type="text" placeholder="Street Address" aria-label="Street address" className="w-full text-xs p-2.5 border rounded-md" defaultValue="House 42, Sector 18" />
                  <div className="grid grid-cols-2 gap-2">
                    <input type="text" placeholder="City" aria-label="City" className="text-xs p-2.5 border rounded-md" defaultValue="New Delhi" />
                    <input type="text" placeholder="PIN Code" aria-label="PIN code" className="text-xs p-2.5 border rounded-md" defaultValue="110001" />
                  </div>
                  <button type="button" onClick={() => setCheckoutStep(2)} className="w-full bg-blue-600 text-white font-bold py-2.5 rounded-md text-xs mt-2">Continue to Payment</button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-2"><h3 className="font-bold text-sm text-gray-800">2. Payment Method</h3></div>
                  <div className="space-y-2 text-xs">
                    <label className={`flex items-center justify-between gap-2 border p-3 rounded-md cursor-pointer ${paymentMethod === 'upi' ? 'border-blue-500 bg-blue-50' : ''}`}>
                      <span className="flex items-center gap-2">
                        <input type="radio" name="pay" checked={paymentMethod === 'upi'} onChange={() => setPaymentMethod('upi')} />
                        UPI / Paytm
                      </span>
                      <span className="text-blue-700 font-bold">
                        {cart.length ? Math.max(...cart.map((item) => getProductOffer(item).paytmPct)) : 0}% offer*
                      </span>
                    </label>

                    <label className={`flex items-center justify-between gap-2 border p-3 rounded-md cursor-pointer ${paymentMethod === 'card' ? 'border-blue-500 bg-blue-50' : ''}`}>
                      <span className="flex items-center gap-2">
                        <input type="radio" name="pay" checked={paymentMethod === 'card'} onChange={() => setPaymentMethod('card')} />
                        Credit / Debit Card
                      </span>
                      <span className="text-blue-700 font-bold">
                        {cart.length ? Math.max(...cart.map((item) => getProductOffer(item).cardPct)) : 0}% offer*
                      </span>
                    </label>

                    <label className={`flex items-center gap-2 border p-3 rounded-md cursor-pointer ${paymentMethod === 'cod' ? 'border-blue-500 bg-blue-50' : ''}`}>
                      <input type="radio" name="pay" checked={paymentMethod === 'cod'} onChange={() => setPaymentMethod('cod')} />
                      Cash on Delivery
                    </label>
                  </div>

                  <div className="border-t pt-3 space-y-2 text-xs">
                    <div className="flex justify-between text-gray-500">
                      <span>Cart total</span>
                      <span>₹{cartTotal.toFixed(2)}</span>
                    </div>

                    {paymentMethod !== 'cod' && (
                      <div className="flex justify-between text-green-700">
                        <span>Payment offer savings*</span>
                        <span>-₹{paymentSavings.toFixed(2)}</span>
                      </div>
                    )}

                    <div className="flex justify-between items-center font-bold">
                      <span>Estimated total</span>
                      <span>₹{(cartTotal - (paymentMethod === 'cod' ? 0 : paymentSavings)).toFixed(2)}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const orderId = `ECOM-${Date.now().toString().slice(-8)}`;

                        setTrackingOrder({
                          id: orderId,
                          items: cart.map((item) => ({
                            name: item.name,
                            quantity: item.quantity,
                            color: item.selectedColor,
                            size: item.selectedSize,
                          })),
                          total: cartTotal - (paymentMethod === 'cod' ? 0 : paymentSavings),
                          placedAt: new Date().toLocaleString(),
                          payment: paymentMethod,
                        });

                        setCart([]);
                        setIsCheckoutOpen(false);
                        setCheckoutStep(1);
                        setIsCartOpen(false);
                        showToast('Order confirmed successfully');
                      }}
                      className="magnetic-target w-full bg-green-600 hover:bg-green-700 text-white px-5 py-2.5 rounded-md font-bold transition-colors"
                    >
                      Place Order
                    </button>

                    <p className="text-[10px] text-gray-400">
                      *Payment discount applied instantly at order placement.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {trackingOrder && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Order tracking"
        >
          <div className="bg-white max-w-md w-full rounded-2xl shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-gray-900">Order tracking</h3>
                <p className="text-[10px] text-gray-500 mt-1">
                  Order ID · {trackingOrder.id}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setTrackingOrder(null)}
                aria-label="Close tracking"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            <div className="rounded-lg bg-gray-50 p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-gray-500">Created</span>
                <span className="font-semibold">{trackingOrder.placedAt}</span>
              </div>

              <div className="flex justify-between mt-2">
                <span className="text-gray-500">Estimated delivery</span>
                <span className="font-semibold">{getDeliveryEstimate()}</span>
              </div>

              <div className="flex justify-between mt-2">
                <span className="text-gray-500">Order value</span>
                <span className="font-semibold">₹{trackingOrder.total.toFixed(2)}</span>
              </div>
            </div>

            <div className="space-y-3">
              {[
                ['Order Confirmed', 'Your order has been verified and sent to our fulfillment center.'],
                ['Packing & Quality Check', 'Items are being inspected and packed with protective care.'],
                ['Dispatched via Express Courier', 'Handed over to delivery partner for express shipping.'],
                ['Out for Delivery', 'Expected delivery at your doorstep soon.'],
              ].map(([title, detail], index) => (
                <div key={title} className="flex gap-3">
                  <div className={`w-2.5 h-2.5 rounded-full mt-1.5 ${index === 0 ? 'bg-blue-600' : 'bg-gray-300'}`} />
                  <div>
                    <div className="text-xs font-semibold text-gray-800">{title}</div>
                    <p className="text-[10px] text-gray-500">{detail}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setTrackingOrder(null)}
                className="px-4 py-2 rounded-lg bg-gray-900 text-white text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="bg-gray-900 text-gray-400 text-xs py-8 px-4 border-t border-gray-800 mt-auto">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-4">
          <div><span className="font-black text-white">ECOM LTD</span> © 2026. All rights reserved.</div>
          <div className="flex flex-wrap gap-6"><span>Privacy Policy</span><span>Terms of Service</span><span>Returns & Refunds: 7-day easy returns on eligible items</span><span>Standard Delivery: 3–5 business days</span></div>
        </div>
      </footer>
    </div>
  );
}


// ============================================================================
// PRORETAIL_CATEGORY_ORBIT_V1
// Local wheel-controlled circular category navigation.
// ============================================================================

const CATEGORY_VISUALS = {
  men: {
    image: 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=900&q=85',
    label: "MEN'S APPAREL",
  },
  women: {
    image: 'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1100&q=90',
    label: "WOMEN'S APPAREL",
  },
  electronics: {
    image: 'https://images.unsplash.com/photo-1498049794561-7780e7231661?auto=format&fit=crop&w=900&q=85',
    label: 'TECH & AUDIO',
  },
  fashion: {
    image: 'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1100&q=90',
    label: 'MODERN APPAREL',
  },
  footwear: {
    image: 'https://images.unsplash.com/photo-1549298916-b41d501d3772?auto=format&fit=crop&w=1100&q=90',
    label: 'STEP FORWARD',
  },
  watches: {
    image: 'https://images.unsplash.com/photo-1523170335258-f5ed11844a49?auto=format&fit=crop&w=900&q=85',
    label: 'TIME & STYLE',
  },
  home: {
    image: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=900&q=85',
    label: 'LIVING SPACES',
  },
  accessories: {
    image: 'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=900&q=85',
    label: 'DAILY ESSENTIALS',
  },
  beauty: {
    image: 'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=900&q=85',
    label: 'CARE & GROOMING',
  },
};


/* PRORETAIL_CAMPAIGN_POSTERS_V1 */
function SaleCampaignPosters({ products, onShop }) {
  const [deadline, setDeadline] = useState(null);
  const [currentTime, setCurrentTime] = useState(Date.now());

  useEffect(() => {
    const storageKey = 'proretail-demo-campaign-deadline-v1';
    const storedDeadline = Number(localStorage.getItem(storageKey));

    let campaignDeadline = storedDeadline;

    if (!storedDeadline || !Number.isFinite(storedDeadline)) {
      campaignDeadline = Date.now() + (24 * 24 * 60 * 60 * 1000);
      localStorage.setItem(storageKey, String(campaignDeadline));
    }

    setDeadline(campaignDeadline);

    const interval = window.setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);

    return () => window.clearInterval(interval);
  }, []);

  const remaining = deadline
    ? Math.max(0, deadline - currentTime)
    : 24 * 24 * 60 * 60 * 1000;

  const days = Math.floor(remaining / (1000 * 60 * 60 * 24));
  const hours = Math.floor((remaining / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((remaining / (1000 * 60)) % 60);
  const seconds = Math.floor((remaining / 1000) % 60);

  const countdown = {
    days: String(days).padStart(2, '0'),
    hours: String(hours).padStart(2, '0'),
    minutes: String(minutes).padStart(2, '0'),
    seconds: String(seconds).padStart(2, '0'),
  };

  const campaigns = [
    {
      id: 'tech',
      tone: 'emerald',
      eyebrow: 'THE BIG UPGRADE EVENT',
      title: 'UPGRADE YOUR',
      titleAccent: 'EVERYDAY.',
      discount: 'UP TO 70% OFF',
      description: 'Smart technology. Powerful devices. Better everyday experiences.',
      category: 'electronics',
      categories: ['electronics', 'watches', 'accessories'],
      button: 'EXPLORE TECH DEALS',
      number: '01',
    },
    {
      id: 'style',
      tone: 'blue',
      eyebrow: 'THE STYLE FESTIVAL',
      title: 'MAKE EVERY',
      titleAccent: 'LOOK COUNT.',
      discount: 'UP TO 60% OFF',
      description: 'Fresh fashion, standout footwear and accessories for every day.',
      category: 'fashion',
      categories: ['fashion', 'footwear', 'accessories'],
      button: 'EXPLORE STYLE DEALS',
      number: '02',
    },
    {
      id: 'living',
      tone: 'amber',
      eyebrow: 'THE EVERYDAY SAVINGS EVENT',
      title: 'REFRESH YOUR',
      titleAccent: 'EVERYDAY.',
      discount: 'UP TO 50% OFF',
      description: 'Discover useful essentials and thoughtful upgrades for daily living.',
      category: 'home',
      categories: ['home', 'beauty', 'accessories'],
      button: 'EXPLORE MORE DEALS',
      number: '03',
    },
  ];

  return (
    <section className="proretail-campaign-list" aria-label="Featured sale campaigns">
      {campaigns.map((campaign) => {
        const campaignProducts = products
          .filter((product) => campaign.categories.includes(product.category))
          .slice(0, 3);

        return (
          <article
            key={campaign.id}
            className={`sale-poster sale-poster--${campaign.tone}`}
          >
            <div className="sale-poster-background-glow" />

            <div className="sale-poster-copy">
              <div className="sale-poster-topline">
                <span>{campaign.eyebrow}</span>
                <span>EVENT {campaign.number}</span>
              </div>

              <div className="sale-poster-heading">
                <h2>
                  {campaign.title}
                  <span>{campaign.titleAccent}</span>
                </h2>

                <div className="sale-poster-discount">
                  {campaign.discount}
                </div>
              </div>

              <p className="sale-poster-description">
                {campaign.description}
              </p>

              <div className="sale-poster-countdown">
                <span className="sale-poster-countdown-label">
                  LIMITED TIME OFFER ENDS IN
                </span>

                <div className="sale-poster-countdown-units">
                  <div>
                    <strong>{countdown.days}</strong>
                    <span>DAYS</span>
                  </div>
                  <b>:</b>
                  <div>
                    <strong>{countdown.hours}</strong>
                    <span>HRS</span>
                  </div>
                  <b>:</b>
                  <div>
                    <strong>{countdown.minutes}</strong>
                    <span>MIN</span>
                  </div>
                  <b>:</b>
                  <div>
                    <strong>{countdown.seconds}</strong>
                    <span>SEC</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="sale-poster-button magnetic-target"
                onClick={() => onShop(campaign.category)}
              >
                {campaign.button}
                <span aria-hidden="true">↗</span>
              </button>

              <span className="sale-poster-demo-note">
                SPECIAL CAMPAIGN · LIMITED TIME OFFERS
              </span>
            </div>

            <div className="sale-poster-art" aria-hidden="true">
              <div className="sale-poster-art-orbit sale-poster-art-orbit-one" />
              <div className="sale-poster-art-orbit sale-poster-art-orbit-two" />

              {campaignProducts.map((product, index) => (
                <div
                  className={`sale-poster-product sale-poster-product-${index + 1}`}
                  key={product.id}
                >
                  <img
                    src={product.image}
                    alt=""
                    loading="lazy"
                    draggable="false"
                  />
                </div>
              ))}

              <div className="sale-poster-art-stamp">
                <span>SALE</span>
                <strong>{campaign.number}</strong>
              </div>
            </div>
          </article>
        );
      })}
    </section>
  );
}
/* PRORETAIL_TOP_SELLING_VAULT_V1 */

function TopSellingVault({ products, onAddToCart }) {
  const featuredProducts = useMemo(() => {
    const priority = [
      "footwear",
      "fashion",
      "electronics",
      "watches",
      "accessories",
    ];

    return priority
      .map((category) =>
        products.find(
          (item) => item.category === category && item.isBestseller
        ) ||
        products.find((item) => item.category === category)
      )
      .filter(Boolean)
      .slice(0, 5);
  }, [products]);

  const [isOpen, setIsOpen] = useState(false);
  const [phase, setPhase] = useState("idle");
  const [activeIndex, setActiveIndex] = useState(0);
  const [showInfo, setShowInfo] = useState(false);
  const [imageClear, setImageClear] = useState(false);
  const [showArrows, setShowArrows] = useState(false);
  const [direction, setDirection] = useState("next");
  const [motionKey, setMotionKey] = useState(0);
  const [switchActive, setSwitchActive] = useState(false);
  const [toast, setToast] = useState(false);

  // PRORETAIL_NEON_VAULT_LAUNCH_V1
  const [vaultGlowTheme, setVaultGlowTheme] = useState("cyan");

  // React state controls navigation locking and shutdown stages.
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [shutdownStep, setShutdownStep] = useState("idle");
  const [roomClosing, setRoomClosing] = useState(false);

  const canvasRef = useRef(null);
  const bulbRef = useRef(null);
  const shadeRef = useRef(null);
  const timerRefs = useRef([]);
  const angleRef = useRef(0);
  const velocityRef = useRef(0);
  const brightnessRef = useRef(0);
  const fogRef = useRef(0);
  const lockedRef = useRef(false);

  const product = featuredProducts[activeIndex];

  const formattedPrice = product
    ? new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0,
      }).format(product.price)
    : "";

  const schedule = (callback, delay) => {
    const timer = window.setTimeout(() => {
      timerRefs.current = timerRefs.current.filter(
        (item) => item !== timer
      );
      callback();
    }, delay);

    timerRefs.current.push(timer);
    return timer;
  };

  const clearTimers = () => {
    timerRefs.current.forEach(window.clearTimeout);
    timerRefs.current = [];
  };

  // SINGLE SPOTLIGHT ENGINE
  useEffect(() => {
    if (!isOpen || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");

    let frame;
    let width = 0;
    let height = 0;
    let particles = [];
    let lastTime = 0;

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.25);

      width = window.innerWidth;
      height = window.innerHeight;

      canvas.width = width * ratio;
      canvas.height = height * ratio;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

      particles = Array.from({ length: 8 }, () => ({
        x: Math.random() * width,
        y: height * (0.35 + Math.random() * 0.55),
        speed: 0.12 + Math.random() * 0.2,
        size: 0.6 + Math.random() * 1.1,
        opacity: 0.08 + Math.random() * 0.15,
      }));
    };

    const render = (time) => {
      frame = requestAnimationFrame(render);

      if (time - lastTime < 33) return;
      lastTime = time;

      ctx.clearRect(0, 0, width, height);

      const brightness = brightnessRef.current;
      if (brightness <= 0.001) return;

      const rect = shadeRef.current?.getBoundingClientRect();
      if (!rect) return;

      const lampX = rect.left + rect.width / 2;
      const lampY = rect.bottom - 1;

      ctx.save();

      const coneGradient = ctx.createLinearGradient(
        lampX, lampY, lampX, height
      );

      coneGradient.addColorStop(
        0, `rgba(255,239,195,${0.24 * brightness})`
      );
      coneGradient.addColorStop(
        0.38, `rgba(255,214,145,${0.12 * brightness})`
      );
      coneGradient.addColorStop(
        1, `rgba(255,190,110,${0.015 * brightness})`
      );

      const beamSpread = width * 0.27;

      ctx.beginPath();
      ctx.moveTo(lampX - 5, lampY);
      ctx.lineTo(lampX - beamSpread, height);
      ctx.lineTo(lampX + beamSpread, height);
      ctx.lineTo(lampX + 5, lampY);
      ctx.closePath();

      ctx.fillStyle = coneGradient;
      ctx.fill();

      const spotX = width / 2;
      const spotY = height * 0.76;

      const hotspot = ctx.createRadialGradient(
        spotX, spotY, 5,
        spotX, spotY, Math.min(width, height) * 0.29
      );

      hotspot.addColorStop(
        0, `rgba(255,224,175,${0.13 * brightness})`
      );
      hotspot.addColorStop(
        0.38, `rgba(255,200,130,${0.045 * brightness})`
      );
      hotspot.addColorStop(1, "rgba(0,0,0,0)");

      ctx.fillStyle = hotspot;
      ctx.fillRect(0, 0, width, height);

      particles.forEach((particle) => {
        particle.y -= particle.speed;

        if (particle.y < height * 0.2) {
          particle.y = height * 0.9;
          particle.x = spotX + (Math.random() - 0.5) * beamSpread;
        }

        if (Math.abs(particle.x - lampX) > beamSpread * 0.75) return;

        ctx.fillStyle =
          `rgba(255,225,175,${particle.opacity * brightness})`;

        ctx.beginPath();
        ctx.arc(
          particle.x,
          particle.y,
          particle.size,
          0,
          Math.PI * 2
        );
        ctx.fill();
      });

      ctx.restore();
    };

    resize();
    window.addEventListener("resize", resize);
    frame = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, [isOpen]);

  // INTERACTIVE LAMP PHYSICS
  useEffect(() => {
    if (!isOpen || !bulbRef.current) return;

    const bulb = bulbRef.current;

    let dragging = false;
    let lastX = 0;
    let lastTime = 0;
    let frame;

    const maxAngle = Math.PI / 2;

    const renderLamp = () => {
      bulb.style.transform =
        `translateX(-50%) rotate(${angleRef.current}rad)`;
    };

    const onDown = (event) => {
      if (phase === "resetting") return;

      dragging = true;
      lastX = event.clientX;
      lastTime = performance.now();
      velocityRef.current = 0;

      bulb.setPointerCapture?.(event.pointerId);
      event.preventDefault();
    };

    const onMove = (event) => {
      if (!dragging) return;

      const now = performance.now();
      const delta = event.clientX - lastX;
      const elapsed = Math.max(8, now - lastTime);

      lastX = event.clientX;
      lastTime = now;

      angleRef.current = Math.max(
        -maxAngle,
        Math.min(maxAngle, angleRef.current - delta / 420)
      );

      velocityRef.current = Math.max(
        -0.035,
        Math.min(0.035, (-delta / elapsed) * 0.018)
      );

      renderLamp();
    };

    const onUp = () => {
      dragging = false;
    };

    const physics = () => {
      if (!dragging) {
        const gravity = -0.0019 * Math.sin(angleRef.current);

        velocityRef.current += gravity;
        velocityRef.current *= 0.992;
        angleRef.current += velocityRef.current;

        if (angleRef.current > maxAngle) {
          angleRef.current = maxAngle;
          velocityRef.current *= -0.42;
        }

        if (angleRef.current < -maxAngle) {
          angleRef.current = -maxAngle;
          velocityRef.current *= -0.42;
        }

        renderLamp();
      }

      frame = requestAnimationFrame(physics);
    };

    bulb.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);

    physics();

    return () => {
      cancelAnimationFrame(frame);
      bulb.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [isOpen, phase]);

  // INITIAL ENTRY SEQUENCE
  const startSequence = () => {
    if (phase !== "idle") return;

    lockedRef.current = true;
    setIsTransitioning(false);
    setShutdownStep("idle");
    setRoomClosing(false);

    brightnessRef.current = 0;
    fogRef.current = 0;

    setPhase("opening");

    schedule(() => {
      brightnessRef.current = 0.25;
    }, 250);

    schedule(() => {
      brightnessRef.current = 0.65;
    }, 850);

    schedule(() => {
      brightnessRef.current = 1;
    }, 1550);

    schedule(() => {
      setPhase("stage");
    }, 1700);

    // Separate detail panel enters after the card arrives.
    schedule(() => {
      setShowInfo(true);
    }, 3300);

    // Product image reveals only after the detail panel starts appearing.
    schedule(() => {
      setImageClear(true);
    }, 4100);

    schedule(() => {
      setPhase("ready");
      setSwitchActive(false);
      setShowArrows(true);
      lockedRef.current = false;
    }, 5100);
  };

  // TOP 1 TO TOP 5 NAVIGATION
  const changeProduct = (step) => {
    if (
      phase !== "ready" ||
      isTransitioning ||
      lockedRef.current ||
      !featuredProducts.length
    ) {
      return;
    }

    const nextIndex = activeIndex + step;

    if (nextIndex < 0 || nextIndex >= featuredProducts.length) {
      return;
    }

    lockedRef.current = true;
    setIsTransitioning(true);
    clearTimers();

    setDirection(step > 0 ? "next" : "previous");

    // Detail panel retracts first.
    setShowInfo(false);
    setImageClear(false);

    // Remount card for a fresh directional entrance.
    setMotionKey((key) => key + 1);

    // New product enters after the previous panel has retracted.
    schedule(() => {
      setActiveIndex(nextIndex);
    }, 180);

    // New details rise independently from the bottom.
    schedule(() => {
      setShowInfo(true);
    }, 1550);

    // Image reveal follows the panel entrance.
    schedule(() => {
      setImageClear(true);
    }, 2050);

    // Navigation unlocks only after the entire transition.
    schedule(() => {
      lockedRef.current = false;
      setIsTransitioning(false);
    }, 2450);
  };

  // SEQUENCED SHUTDOWN
  const resetVault = () => {
    if (
      phase !== "ready" ||
      lockedRef.current ||
      isTransitioning
    ) {
      return;
    }

    lockedRef.current = true;
    clearTimers();

    setSwitchActive(true);
    setShowArrows(false);
    setPhase("resetting");
    setShutdownStep("panel");
    setRoomClosing(false);

    // Step 1: detail panel retracts.
    setShowInfo(false);
    setImageClear(false);

    // Step 2: card retracts only after the panel has moved down.
    schedule(() => {
      setShutdownStep("card");
    }, 1050);

    // Step 3: spotlight gradually dims.
    schedule(() => {
      brightnessRef.current = 0.72;
    }, 1900);

    schedule(() => {
      brightnessRef.current = 0.42;
    }, 2350);

    schedule(() => {
      brightnessRef.current = 0.16;
    }, 2750);

    schedule(() => {
      brightnessRef.current = 0;
      fogRef.current = 0;
    }, 3150);

    // Step 4: only now does the entire room shrink away.
    schedule(() => {
      setRoomClosing(true);
    }, 3300);

    schedule(() => {
      setIsOpen(false);
    }, 5250);

    // Restore the initial state after the closing animation.
    schedule(() => {
      setActiveIndex(0);
      setMotionKey(0);
      setPhase("idle");
      setSwitchActive(false);
      setShowInfo(false);
      setImageClear(false);
      setShowArrows(false);
      setIsTransitioning(false);
      setShutdownStep("idle");
      setRoomClosing(false);

      angleRef.current = 0;
      velocityRef.current = 0;
      brightnessRef.current = 0;
      fogRef.current = 0;

      lockedRef.current = false;
    }, 5350);
  };

  // CART CONNECTION
  const handleAcquire = () => {
    if (!product || phase !== "ready" || isTransitioning) return;

    if (typeof onAddToCart === "function") {
      onAddToCart(product, 1);
    }

    setToast(true);

    schedule(() => {
      setToast(false);
    }, 2200);
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  if (!featuredProducts.length) return null;

  const stageVisible =
    phase === "stage" ||
    phase === "ready" ||
    phase === "resetting";

  return (
    <>
      <section
  className="vault-neon-launch"
  data-glow={vaultGlowTheme}
>
  <div className="vault-launch-grid" aria-hidden="true" />
  <div className="vault-launch-orb vault-launch-orb-one" aria-hidden="true" />
  <div className="vault-launch-orb vault-launch-orb-two" aria-hidden="true" />
  <div className="vault-launch-orb vault-launch-orb-three" aria-hidden="true" />

  {/* LEFT: COMPACT PROMOTIONAL COPY */}
  <div className="vault-launch-copy">
    <span className="vault-launch-eyebrow">
      ECOM / EXCLUSIVE EXPERIENCE
    </span>

    <h2>
      MOST SELLING
      <span>PRODUCTS.</span>
    </h2>

    <p className="vault-launch-description">
      Five standout picks. One premium discovery.
    </p>

    <div className="vault-launch-proof">
      <span className="vault-launch-live-dot" />
      CURATED TOP FIVE COLLECTION
    </div>
  </div>

  {/* CENTER: DIRECTIONAL ARROW */}
  <div className="vault-launch-direction" aria-hidden="true">
    <span className="vault-launch-direction-line" />
    <span className="vault-launch-direction-arrow">➜</span>
  </div>

  {/* RIGHT: GLASS FRAME + MAGNETIC BLACK CARD */}
  <div className="vault-launch-card-area">
    <div className="vault-launch-glass-frame">

      <div className="vault-launch-card-glow" />

      <button
        type="button"
        className="vault-launch-core-card"
        onClick={(event) => {
          if (phase !== "idle") return;

          // Capture the exact black card center before opening.
          const rect = event.currentTarget.getBoundingClientRect();

          const originX = rect.left + rect.width / 2;
          const originY = rect.top + rect.height / 2;

          document.documentElement.style.setProperty(
            "--vault-origin-x",
            `${originX}px`
          );

          document.documentElement.style.setProperty(
            "--vault-origin-y",
            `${originY}px`
          );

          setIsOpen(true);
          startSequence();
        }}
        onPointerMove={(event) => {
          const card = event.currentTarget;
          const rect = card.getBoundingClientRect();

          const x = (event.clientX - rect.left) / rect.width;
          const y = (event.clientY - rect.top) / rect.height;

          const rotateY = (x - 0.5) * 15;
          const rotateX = (0.5 - y) * 15;

          card.style.setProperty("--card-rotate-x", `${rotateX}deg`);
          card.style.setProperty("--card-rotate-y", `${rotateY}deg`);
        }}
        onPointerLeave={(event) => {
          event.currentTarget.style.setProperty("--card-rotate-x", "0deg");
          event.currentTarget.style.setProperty("--card-rotate-y", "0deg");
        }}
        aria-label="Open featured products"
      >
        <span className="vault-launch-card-corner vault-corner-tl" />
        <span className="vault-launch-card-corner vault-corner-tr" />
        <span className="vault-launch-card-corner vault-corner-bl" />
        <span className="vault-launch-card-corner vault-corner-br" />
        <div className="vault-launch-card-icon">
          <span>⚡</span>
        </div>
        <span className="vault-launch-card-kicker">CURATED COLLECTION</span>
        <strong>TOP 5</strong>
        <div className="vault-launch-card-divider" />
        <div className="vault-launch-card-action">
          EXPLORE VAULT <span aria-hidden="true">➜</span>
        </div>
        <span className="vault-launch-card-index">01 / 05</span>
      </button>

      <div className="vault-launch-frame-caption">
        <span>MAGNETIC INTERFACE</span>
        <span>01 — 05</span>
      </div>
    </div>

    {/* GLOW THEME SELECTOR */}
    <div className="vault-launch-themes">
      <span className="vault-launch-theme-label">GLOW MODE</span>

      <button
        type="button"
        className={`vault-theme-option theme-cyan ${vaultGlowTheme === "cyan" ? "is-active" : ""}`}
        onClick={() => setVaultGlowTheme("cyan")}
        aria-label="Cyan glow theme"
        aria-pressed={vaultGlowTheme === "cyan"}
      />

      <button
        type="button"
        className={`vault-theme-option theme-purple ${vaultGlowTheme === "purple" ? "is-active" : ""}`}
        onClick={() => setVaultGlowTheme("purple")}
        aria-label="Purple glow theme"
        aria-pressed={vaultGlowTheme === "purple"}
      />

      <button
        type="button"
        className={`vault-theme-option theme-emerald ${vaultGlowTheme === "emerald" ? "is-active" : ""}`}
        onClick={() => setVaultGlowTheme("emerald")}
        aria-label="Emerald glow theme"
        aria-pressed={vaultGlowTheme === "emerald"}
      />

      <button
        type="button"
        className={`vault-theme-option theme-sunset ${vaultGlowTheme === "sunset" ? "is-active" : ""}`}
        onClick={() => setVaultGlowTheme("sunset")}
        aria-label="Sunset glow theme"
        aria-pressed={vaultGlowTheme === "sunset"}
      />
    </div>
  </div>
</section>

      {isOpen && (
        <div
          className={`vault-overlay ${
            roomClosing ? "is-closing" : "is-entering"
          }`}
        >
          <canvas
            ref={canvasRef}
            className="vault-room-canvas"
          />

          {/* CEILING LAMP */}
          <div
            ref={bulbRef}
            className="vault-bulb-container vault-ceiling-lamp"
            title="Drag to swing the lamp"
            aria-label="Interactive swinging ceiling lamp"
          >
            <div className="vault-lamp-cable" />
            <div className="vault-lamp-mount" />
            <div className="vault-lamp-neck" />

            <div ref={shadeRef} className="vault-lamp-shade">
              <div className="vault-lamp-shade-inner" />

              <div className="vault-lamp-light-source">
                <div
                  className={`vault-bulb-glass ${
                    phase !== "opening" && phase !== "idle"
                      ? "is-lit"
                      : ""
                  }`}
                >
                  <span />
                </div>
              </div>
            </div>

            <div className="vault-lamp-beam" />
          </div>

          {/* PRODUCT CARD - IMAGE ONLY, NO PRICE OR DESCRIPTION */}
          {stageVisible && (
            <div
              key={motionKey}
              className={`vault-stage-card ${
                phase === "resetting" && shutdownStep === "card"
                  ? "vault-card-closing"
                  : motionKey === 0 && activeIndex === 0
                    ? "vault-enter-initial"
                    : direction === "next"
                      ? "vault-enter-next"
                      : "vault-enter-previous"
              }`}
            >
              <div className="vault-card-topline">
                <span>TOP {activeIndex + 1}</span>
                <span>ECOM VAULT</span>
              </div>

              <div className="vault-product-image-area">
                <img
                  src={product.image}
                  alt={product.name}
                  draggable="false"
                  className={`vault-product-image ${
                    imageClear ? "is-clear" : ""
                  }`}
                />
              </div>
            </div>
          )}

          {/* INDEPENDENT PRODUCT DETAIL PANEL */}
          {stageVisible && (
            <div
              className={`vault-detail-panel ${
                showInfo ? "is-visible" : ""
              } ${
                phase === "resetting" ? "is-closing" : ""
              }`}
              key={`detail-${product.id}`}
            >
              <div className="vault-product-info">
                <div className="vault-demo-tag">SELECTED PRODUCT</div>

                <h3>{product.name}</h3>

                <p>
                  {product.brand} · {product.categoryName}
                </p>

                <div className="vault-product-description">
                  {product.description}
                </div>

                <div className="vault-product-price-row">
                  <strong>{formattedPrice}</strong>

                  <button
                    type="button"
                    onClick={handleAcquire}
                    disabled={
                      phase !== "ready" ||
                      isTransitioning
                    }
                  >
                    ADD TO CART
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TOP 1 - TOP 5 NAVIGATION */}
          <div
            className={`vault-navigation ${
              showArrows ? "is-visible" : ""
            }`}
          >
            <button
              type="button"
              className="vault-arrow vault-arrow-left"
              onClick={() => changeProduct(-1)}
              aria-label="Previous product"
              disabled={
                !showArrows ||
                isTransitioning ||
                activeIndex === 0
              }
            >
              ‹
            </button>

            <button
              type="button"
              className="vault-arrow vault-arrow-right"
              onClick={() => changeProduct(1)}
              aria-label="Next product"
              disabled={
                !showArrows ||
                isTransitioning ||
                activeIndex === featuredProducts.length - 1
              }
            >
              ›
            </button>
          </div>

          {/* POWER SWITCH */}
          {phase === "ready" && (
            <div className="vault-reset-control">
              <span>POWER DOWN</span>

              <button
                type="button"
                className={`vault-red-switch ${
                  switchActive ? "is-active" : ""
                }`}
                onClick={resetVault}
                disabled={isTransitioning}
                aria-label="Switch off cinematic vault"
              >
                <span />
              </button>

              <small>SHUT DOWN</small>
            </div>
          )}

          {toast && (
            <div className="vault-toast">
              PRODUCT ADDED TO YOUR CART
            </div>
          )}
        </div>
      )}
    </>
  );
}

/* PRORETAIL_TOP_SELLING_VAULT_V1_END */

function CategoryOrbit({ categories, onSelect }) {
  const [rotation, setRotation] = useState(0);
  const stageRef = useRef(null);

  useEffect(() => {
    const stage = stageRef.current;

    if (!stage || categories.length === 0) return;

    const handleWheel = (event) => {
      const cards = stage.querySelectorAll('.category-orbit-card');

      const hitPadding = 26;
      let pointerNearCard = false;

      for (const card of cards) {
        const rect = card.getBoundingClientRect();

        const insideExpandedBounds =
          event.clientX >= rect.left - hitPadding &&
          event.clientX <= rect.right + hitPadding &&
          event.clientY >= rect.top - hitPadding &&
          event.clientY <= rect.bottom + hitPadding;

        if (insideExpandedBounds) {
          pointerNearCard = true;
          break;
        }
      }

      // Cards se bahar normal website scrolling unchanged rahegi.
      if (!pointerNearCard) return;

      // Card ke upar ya 26px ke surrounding area mein
      // wheel input sirf orbit ko control karega.
      if (event.cancelable) {
        event.preventDefault();
      }

      let delta = event.deltaY;

      if (event.deltaMode === 1) {
        delta *= 16;
      } else if (event.deltaMode === 2) {
        delta *= stage.clientHeight;
      }

      // Continuous rotation: no cooldown, no step snapping.
      setRotation((current) => current + delta * 0.18);
    };

    stage.addEventListener('wheel', handleWheel, {
      passive: false
    });

    return () => {
      stage.removeEventListener('wheel', handleWheel);
    };
  }, [categories.length]);

  const handleMagneticMove = (event) => {
    const element = event.currentTarget;
    const rect = element.getBoundingClientRect();

    const x = event.clientX - (rect.left + rect.width / 2);
    const y = event.clientY - (rect.top + rect.height / 2);

    const magneticX = Math.max(-28, Math.min(28, x * 0.22));
    const magneticY = Math.max(-25, Math.min(25, y * 0.22));

    element.style.setProperty('--magnetic-x', `${magneticX}px`);
    element.style.setProperty('--magnetic-y', `${magneticY}px`);
  };

  const resetMagnetic = (event) => {
    event.currentTarget.style.setProperty('--magnetic-x', '0px');
    event.currentTarget.style.setProperty('--magnetic-y', '0px');
  };

  const count = categories.length;
  const step = 360 / count;

  const normalizedRotation = ((rotation % 360) + 360) % 360;

  const activeIndex = count
    ? Math.round(normalizedRotation / step) % count
    : 0;

  const activeCategory = categories[activeIndex];

  return (
    <div className="category-orbit-stage" ref={stageRef}>
      <div className="category-orbit-ring category-orbit-ring-outer" />
      <div className="category-orbit-ring category-orbit-ring-inner" />

      <div className="category-orbit-center">
        <span className="category-orbit-center-title">
          CATEGORIES
        </span>
      </div>

      {categories.map((category, index) => {
        const angle = index * step - rotation;
        const radians = (angle * Math.PI) / 180;

        const radius = 230;
        const x = Math.sin(radians) * radius;
        const y = -Math.cos(radians) * radius;

        const rawDistance = Math.abs(index - activeIndex);
        const distance = Math.min(rawDistance, count - rawDistance);
        const focused = index === activeIndex;

        const visual = CATEGORY_VISUALS[category.id];

        return (
          <button
            type="button"
            key={category.id}
            onClick={() => onSelect(category.id)}
            onPointerMove={handleMagneticMove}
            onPointerLeave={resetMagnetic}
            aria-label={`Shop ${category.name}`}
            aria-current={focused ? 'true' : undefined}
            className={`category-orbit-card ${
              focused ? 'is-focused' : 'is-unfocused'
            }`}
            style={{
              left: '50%',
              top: '50%',
              transform: `translate3d(
                calc(-50% + ${x}px + var(--magnetic-x, 0px)),
                calc(-50% + ${y}px + var(--magnetic-y, 0px)),
                0
              ) scale(${focused ? 1 : 0.83})`,
              zIndex: focused ? 20 : 10 - distance,
              opacity: focused
                ? 1
                : Math.max(0.30, 0.68 - distance * 0.10),
              filter: focused
                ? 'grayscale(0) blur(0)'
                : `grayscale(1) blur(${Math.min(distance, 3) * 1.2}px)`,
            }}
          >
            <span
              className="category-orbit-image"
              style={{
                backgroundImage: `url(${visual.image})`,
              }}
            />

            <span className="category-orbit-image-shade" />

            <span className="category-orbit-card-top">
              <span>{visual.label}</span>
              <span>{String(index + 1).padStart(2, '0')}</span>
            </span>

            <span className="category-orbit-card-content">
              <span className="category-orbit-category-icon">
                {category.icon}
              </span>

              {focused && (
                <>
                  <span className="category-orbit-category-name">
                    {category.name}
                  </span>

                  <span className="category-orbit-explore">
                    EXPLORE COLLECTION <span>↗</span>
                  </span>
                </>
              )}
            </span>

            <span className="category-orbit-card-border" />
          </button>
        );
      })}

      <div className="category-orbit-active-indicator">
        <span className="category-orbit-active-dot" />
        {String(activeIndex + 1).padStart(2, '0')}
        {' / '}
        {String(count).padStart(2, '0')}

        <span className="category-orbit-active-name">
          {activeCategory?.name}
        </span>
      </div>
    </div>
  );
}
function ProductCard({ product, onOpenDetail, onAddToCart, onToggleWishlist, isWishlisted }) {
  const [isPriceOpen, setIsPriceOpen] = useState(false);

  const handleCardMouseMove = (event) => {
    const card = event.currentTarget;

    // Keep card completely straight while price indicator is hovered.
    if (card.dataset.priceHover === 'true') {
      card.style.setProperty('--tilt-x', '0deg');
      card.style.setProperty('--tilt-y', '0deg');
      card.style.boxShadow = '';
      return;
    }

    const rect = card.getBoundingClientRect();

    const pointerX = (event.clientX - rect.left) / rect.width;
    const pointerY = (event.clientY - rect.top) / rect.height;

    const rotateY = (pointerX - 0.5) * 44;
    const rotateX = (0.5 - pointerY) * 36;

    card.style.setProperty('--tilt-x', `${rotateY}deg`);
    card.style.setProperty('--tilt-y', `${rotateX}deg`);

    const shadowX = (pointerX - 0.5) * 38;
    const shadowY = (pointerY - 0.5) * 30;

    card.style.boxShadow =
      `${shadowX}px ${shadowY + 22}px 48px rgba(15, 23, 42, 0.25),
       0 12px 24px rgba(15, 23, 42, 0.12)`;
  };

  const handlePriceMouseEnter = (event) => {
    const card = event.currentTarget.closest('.product-tilt-card');

    if (card) {
      card.dataset.priceHover = 'true';
      card.style.setProperty('--tilt-x', '0deg');
      card.style.setProperty('--tilt-y', '0deg');
      card.style.boxShadow = '';
    }

    setIsPriceOpen(true);
  };

  const handlePriceMouseLeave = (event) => {
    const card = event.currentTarget.closest('.product-tilt-card');

    if (card) {
      delete card.dataset.priceHover;
    }

    setIsPriceOpen(false);
  };

  const handleCardMouseLeave = (event) => {
    const card = event.currentTarget;

    delete card.dataset.priceHover;
    card.style.setProperty('--tilt-x', '0deg');
    card.style.setProperty('--tilt-y', '0deg');
    card.style.boxShadow = '';

    setIsPriceOpen(false);
  };

  return (
    <article
      onMouseMove={handleCardMouseMove}
      onMouseLeave={handleCardMouseLeave}
      className={`product-tilt-card ${product.id % 4 === 0 ? "product-card-dark" : "bg-white border border-gray-200"} rounded-2xl overflow-hidden flex flex-col group`}
      style={{
        transform: 'perspective(850px) rotateX(var(--tilt-y, 0deg)) rotateY(var(--tilt-x, 0deg)) scale(1.015)',
        transformStyle: 'preserve-3d',
        transition: 'transform 100ms ease-out, box-shadow 100ms ease-out, border-color 180ms ease',
        willChange: 'transform',
      }}
    >
      <div
        className={`relative h-56 overflow-hidden cursor-pointer ${product.id % 4 === 0 ? "bg-[#10191d]" : "bg-gray-50"}`}
        onClick={() => onOpenDetail(product.id)}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onOpenDetail(product.id);
          }
        }}
        aria-label={`View ${product.name}`}
        style={{ transform: 'translateZ(18px)' }}
      >
        <div className="product-crossfade-stage">
          <img
            src={product.image}
            alt={product.name}
            loading="lazy"
            className="product-crossfade-primary"
            draggable="false"
           data-proretail-primary-image="true"
    onLoad={(event) => {
      event.currentTarget.dataset.loaded = "true";
    }}
    onError={(event) => {
      const image = event.currentTarget;
      image.onerror = null;
      image.dataset.loaded = "true";
      image.src = "data:image/svg+xml;charset=UTF-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='400'%3E%3Crect width='400' height='400' fill='%23eef2f7'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%2364748b' font-size='20'%3EImage unavailable%3C/text%3E%3C/svg%3E";
    }}
  />

          
        </div>

        <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-black/10 via-transparent to-white/10 opacity-60" />

        {/* Glowing dot and hover-only price panel */}
        <div
          className="absolute top-4 right-4 z-30"
          onMouseEnter={handlePriceMouseEnter}
          onMouseLeave={handlePriceMouseLeave}
          onClick={(event) => event.stopPropagation()}
        >
          <span
            className="block w-5 h-5 rounded-full cursor-default bg-cyan-400 border-2 border-white/90 shadow-[0_0_10px_rgba(34,211,238,1),0_0_22px_rgba(34,211,238,0.8),0_0_35px_rgba(34,211,238,0.35)] animate-pulse"
            aria-label="Hover to reveal price"
          />

          <div
            className={`absolute top-5 right-0 w-48 rounded-xl border border-white/60 bg-white/95 backdrop-blur-xl shadow-2xl p-3 transition-all duration-200 ${
              isPriceOpen
                ? 'opacity-100 visible translate-y-0'
                : 'opacity-0 invisible -translate-y-1 pointer-events-none'
            }`}
          >
            <div className="text-[9px] uppercase tracking-wider font-bold text-gray-400">
              Selling Price
            </div>

            <div className="flex items-center justify-between gap-2 mt-1">
              <span className="text-xl font-black text-gray-900">
                ₹{product.price.toLocaleString('en-IN')}
              </span>

              <span className="text-[10px] font-extrabold text-green-700 bg-green-50 border border-green-200 rounded-full px-2 py-1 whitespace-nowrap">
                {product.discountPct}% OFF
              </span>
            </div>

            <div className="mt-1 text-[11px] text-gray-400">
              MRP: <span className="line-through">₹{product.mrp.toLocaleString('en-IN')}</span>
            </div>
          </div>
        </div>
      </div>

      <div
        className="px-4 pt-3 pb-4 flex flex-col"
        style={{ transform: 'translateZ(25px)' }}
      >
        <button
          type="button"
          onClick={() => onOpenDetail(product.id)}
          className={`text-sm font-semibold text-center leading-snug line-clamp-2 min-h-10 transition-colors ${product.id % 4 === 0 ? "text-gray-100 hover:text-emerald-300" : "text-gray-900 hover:text-blue-700"}`}
          title={product.name}
        >
          {product.name}
        </button>
      </div>
    </article>
  );
}










