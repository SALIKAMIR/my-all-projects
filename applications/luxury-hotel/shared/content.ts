// Every string, price and seed record on the site lives here. Start editing here.

// ---------------------------------------------------------------------------
// Photography. Every image on the site is routed through IMAGES, so swapping in
// real photography is one edit per entry: change `src` (a file in
// public/images/ or any URL) and its `alt`. The placeholders were generated.

export const IMAGES = {
  hero: { src: '/images/hero.webp', alt: 'A guest in a heated infinity pool looking over a snowy alpine valley' },
  exterior: { src: '/images/exterior.webp', alt: 'The hotel of stone and timber on a snowy hillside at blue hour' },
  deluxe: { src: '/images/room-deluxe.webp', alt: 'A deluxe room in grey felt and oak with a balcony onto the valley' },
  panorama: { src: '/images/suite-panorama.webp', alt: 'A suite with floor-to-ceiling windows onto snowy peaks' },
  chalet: { src: '/images/suite-chalet.webp', alt: 'A timber-beamed loft with a stone fireplace and falling snow outside' },
  residence: { src: '/images/residence.webp', alt: 'A residence living room with a walnut dining table and wide windows' },
  bath: { src: '/images/bath.webp', alt: 'A freestanding stone bath beside a window onto snowy firs' },
  sauna: { src: '/images/sauna.webp', alt: 'A cedar sauna with a wide window onto a snowy forest' },
  spa: { src: '/images/spa.webp', alt: 'A long indoor pool carved into stone with a glass wall onto the mountains' },
  poolTerrace: { src: '/images/pool-terrace.webp', alt: 'A guest in a cream sweater at the edge of the terrace pool' },
  dining: { src: '/images/dining.webp', alt: 'Lumière dining room at dusk with candles and a view of the peaks' },
  dish: { src: '/images/dish.webp', alt: 'Seared alpine char with brown butter and wild herbs on a grey plate' },
  terrace: { src: '/images/terrace.webp', alt: 'A sunny terrace with wool blankets, loungers and hot chocolate' },
  ski: { src: '/images/ski.webp', alt: 'A lone skier carving fresh powder below wide snowy peaks' },
  hike: { src: '/images/hike.webp', alt: 'A summer trail through wildflowers toward a glacier valley' },
  meadow: { src: '/images/meadow.webp', alt: 'Gentian and edelweiss in an alpine meadow in early summer' },
  snowshoe: { src: '/images/snowshoe.webp', alt: 'Snowshoe tracks through a larch forest to a lit stone hut' },
} as const

export type ImageKey = keyof typeof IMAGES

// ---------------------------------------------------------------------------
// The hotel

export const SITE = {
  name: 'Aurelle Heights',
  wordmark: 'Aurelle',
  tagline: 'Alpine hotel and spa',
  altitude: '1,850 m',
  address: ['Chemin des Mélèzes 12', '1997 Montvelle', 'Valais, Switzerland'],
  phone: '+41 27 555 01 80',
  phoneHref: 'tel:+41275550180',
  email: 'stay@aurelleheights.ch',
  hours: 'Reception and concierge, day and night',
  season: 'Winter season 6 December – 12 April · Summer season 14 June – 28 September',
  checkIn: '15:00',
  checkOut: '11:00',
  cityTaxPerAdultNight: 4.5,
  socials: [
    { label: 'Instagram', href: 'https://instagram.com' },
    { label: 'Pinterest', href: 'https://pinterest.com' },
  ],
}

export const HERO = {
  titleLines: ['Above the Valley,', 'Aurelle Heights'],
  eyebrow: 'Montvelle · Valais · 1,850 m',
}

export const NAV = {
  menu: 'Menu',
  contacts: 'Contacts',
  booking: 'Booking',
  links: [
    { to: '/', label: 'Home', image: 'hero' as ImageKey },
    { to: '/rooms', label: 'Rooms & Suites', image: 'panorama' as ImageKey },
    { to: '/dining', label: 'Dining', image: 'dining' as ImageKey },
    { to: '/spa', label: 'Stone Spa', image: 'spa' as ImageKey },
    { to: '/experiences', label: 'Experiences', image: 'ski' as ImageKey },
    { to: '/offers', label: 'Offers', image: 'poolTerrace' as ImageKey },
    { to: '/stays', label: 'My Stays', image: 'terrace' as ImageKey },
    { to: '/contact', label: 'Contact', image: 'exterior' as ImageKey },
  ],
}

// ---------------------------------------------------------------------------
// Booking bar and booking flow

export type RoomType = 'room' | 'suite' | 'loft' | 'residence'

export const ROOM_TYPES: { value: RoomType | 'any'; label: string }[] = [
  { value: 'any', label: 'Any room type' },
  { value: 'room', label: 'Room' },
  { value: 'suite', label: 'Suite' },
  { value: 'loft', label: 'Chalet loft' },
  { value: 'residence', label: 'Residence' },
]

export const BOOKING_BAR = {
  date: 'Date',
  datePlaceholder: 'Add date',
  type: 'Type',
  guests: 'Guests',
  guestsPlaceholder: 'Number of guests',
  submit: 'Booking',
}

export const RATES = [
  {
    id: 'flexible' as const,
    name: 'Flexible',
    detail: 'Breakfast for two, free cancellation until 7 days before arrival.',
    factor: 1,
  },
  {
    id: 'advance' as const,
    name: 'Advance saver',
    detail: 'Breakfast included, 12% less, paid at booking and not refundable.',
    factor: 0.88,
  },
]

export const ARRIVAL_TIMES = ['Before 15:00 (early check-in on request)', '15:00 – 18:00', '18:00 – 21:00', 'After 21:00']

// ---------------------------------------------------------------------------
// Rooms

export type Room = {
  slug: string
  name: string
  type: RoomType
  size: number
  maxGuests: number
  bed: string
  view: string
  price: number
  images: ImageKey[]
  short: string
  description: string[]
  amenities: string[]
}

export const ROOMS: Room[] = [
  {
    slug: 'deluxe-valley-room',
    name: 'Deluxe Valley Room',
    type: 'room',
    size: 38,
    maxGuests: 2,
    bed: 'King or twin',
    view: 'Valley, balcony',
    price: 640,
    images: ['deluxe', 'bath', 'terrace'],
    short: 'Grey felt, warm oak and a balcony that opens straight onto the valley.',
    description: [
      'Our deluxe rooms face south over the Montvelle valley. Mornings come in pale and slow; the balcony door is the first thing most guests open.',
      'Felt-panelled walls keep the room hushed, the oak floor is warmed from below, and the writing desk sits where the light is best.',
    ],
    amenities: ['South-facing balcony', 'Heated oak floors', 'Rain shower', 'Espresso machine and loose-leaf tea', 'Smart TV', 'Bathrobes and slippers'],
  },
  {
    slug: 'panorama-suite',
    name: 'Panorama Suite',
    type: 'suite',
    size: 62,
    maxGuests: 3,
    bed: 'King, sofa bed',
    view: 'Peaks, corner glazing',
    price: 1180,
    images: ['panorama', 'bath', 'deluxe'],
    short: 'A corner of glass from floor to ceiling, with the whole range in the window.',
    description: [
      'The Panorama Suites sit on the corners of the top two floors. Two walls are glass, so the peaks are part of the room from the bed, the bath and the reading chair.',
      'A separate sitting room can sleep a third guest, and the stone bath is set so you can watch the weather come over the ridge.',
    ],
    amenities: ['Corner floor-to-ceiling glazing', 'Freestanding stone bath', 'Separate sitting room', 'Hi-fi sound system', 'Evening turndown', 'Daily fruit and pastries'],
  },
  {
    slug: 'spa-suite',
    name: 'Spa Suite',
    type: 'suite',
    size: 70,
    maxGuests: 2,
    bed: 'King',
    view: 'Forest, private sauna',
    price: 1390,
    images: ['bath', 'sauna', 'spa'],
    short: 'Your own cedar sauna and stone bath, a staircase from the Stone Spa.',
    description: [
      'Built for slow mornings and early nights, the Spa Suites have a private cedar sauna, a travertine bathroom and a lift straight down to the Stone Spa.',
      'Each stay includes one 60-minute treatment per guest and an in-suite breakfast whenever you want it.',
    ],
    amenities: ['Private cedar sauna', 'Travertine bathroom with stone bath', 'One treatment per guest', 'Direct spa access', 'In-suite breakfast', 'Yoga mats and blocks'],
  },
  {
    slug: 'chalet-loft',
    name: 'Chalet Loft',
    type: 'loft',
    size: 84,
    maxGuests: 4,
    bed: 'King, twin mezzanine',
    view: 'Slopes, fireplace',
    price: 1650,
    images: ['chalet', 'terrace', 'bath'],
    short: 'Old timber beams, a stone fireplace and a mezzanine for the children.',
    description: [
      'The lofts fill the old farmhouse wing, under beams that held up the roof long before the hotel. A fire is laid every afternoon.',
      'The mezzanine has two single beds and its own window onto the slopes, so the loft works as well for a family as for two.',
    ],
    amenities: ['Wood-burning fireplace', 'Mezzanine with twin beds', 'Ski-in boot room', 'Dining table for four', 'Sheepskin rugs', 'Private terrace'],
  },
  {
    slug: 'heights-residence',
    name: 'Heights Residence',
    type: 'residence',
    size: 145,
    maxGuests: 6,
    bed: 'Two kings, twin room',
    view: 'Valley and peaks',
    price: 2900,
    images: ['residence', 'panorama', 'chalet'],
    short: 'Three bedrooms, a travertine kitchen and a dedicated host, like a home of your own.',
    description: [
      'Our residences have three bedrooms, a long walnut table for dinners in, and a travertine kitchen that a chef can stock or cook in for you.',
      'A residence host looks after everything from ski passes to the children’s supper, and all hotel services come with it.',
    ],
    amenities: ['Three bedrooms, three bathrooms', 'Travertine kitchen', 'Dedicated residence host', 'Private chef on request', 'Boot room and ski valet', 'Two parking spaces'],
  },
]

// Nights that cannot be sold (fully booked). The booking form and the Worker
// both read this, so the sold-out state shows before a guest submits.
export const SOLD_OUT: { room: string; from: string; to: string }[] = [
  { room: 'heights-residence', from: '12-24', to: '01-01' },
  { room: 'panorama-suite', from: '12-27', to: '12-31' },
  { room: 'chalet-loft', from: '02-12', to: '02-15' },
]

// ---------------------------------------------------------------------------
// Offers

export type Offer = {
  code: string
  name: string
  image: ImageKey
  summary: string
  perks: string[]
  minNights: number
  /** Fraction off the room total (0.15 = 15%). */
  discount: number
  /** Every nth night free (0 = no free nights). */
  freeEvery: number
  season: string
}

export const OFFERS: Offer[] = [
  {
    code: 'STAYLONGER',
    name: 'Stay Longer',
    image: 'terrace',
    summary: 'Every fourth night is on us, all season long.',
    perks: ['Every fourth night free', 'Breakfast daily', 'Late check-out at 14:00'],
    minNights: 4,
    discount: 0,
    freeEvery: 4,
    season: 'All year',
  },
  {
    code: 'SNOWSPA',
    name: 'Snow & Spa',
    image: 'poolTerrace',
    summary: 'Mornings on the mountain, afternoons in the Stone Spa.',
    perks: ['CHF 200 spa credit per stay', 'Ski pass for two', '10% off the room'],
    minNights: 3,
    discount: 0.1,
    freeEvery: 0,
    season: 'Winter',
  },
  {
    code: 'CHEFSTABLE',
    name: 'The Chef’s Table',
    image: 'dish',
    summary: 'A seat at the pass in Lumière and a night with the cellar.',
    perks: ['Seven-course tasting menu for two', 'Wine pairing', 'Cellar tour'],
    minNights: 2,
    discount: 0.05,
    freeEvery: 0,
    season: 'Wednesday to Sunday',
  },
  {
    code: 'EARLYSUMMER',
    name: 'Early Summer',
    image: 'hike',
    summary: 'Wildflowers, cold lakes and 15% off when you book early.',
    perks: ['15% off the room', 'Guided meadow walk', 'Picnic for two'],
    minNights: 2,
    discount: 0.15,
    freeEvery: 0,
    season: 'June and July',
  },
]

// ---------------------------------------------------------------------------
// Dining

export type Venue = {
  id: string
  name: string
  kind: string
  image: ImageKey
  detail: ImageKey
  description: string
  hours: string
  /** Days the venue is closed (0 = Sunday). */
  closedDays: number[]
  times: string[]
  note: string
}

export const VENUES: Venue[] = [
  {
    id: 'lumiere',
    name: 'Lumière',
    kind: 'Tasting menu · twelve tables',
    image: 'dining',
    detail: 'dish',
    description:
      'Twelve tables facing the peaks at dusk. Chef Élodie Marchetti cooks the valley: char from the lake, lamb from the high pastures, cheese from the alp above the hotel, and a cellar of 900 Swiss and French wines.',
    hours: 'Wednesday to Sunday, 19:00 – 22:00',
    closedDays: [1, 2],
    times: ['19:00', '19:30', '20:00', '20:30', '21:00'],
    note: 'Seven courses CHF 195 · wine pairing CHF 120',
  },
  {
    id: 'terrace',
    name: 'The Terrace',
    kind: 'Alpine kitchen and bar',
    image: 'terrace',
    detail: 'exterior',
    description:
      'Breakfast in the sun, a long lunch after skiing, fondue by the fire in the evening. Blankets on every chair and the best hot chocolate in the canton, we are told.',
    hours: 'Daily, 07:00 – 22:30',
    closedDays: [],
    times: ['12:00', '12:30', '13:00', '13:30', '18:30', '19:00', '19:30', '20:00'],
    note: 'Lunch from CHF 38 · fondue CHF 46 per guest',
  },
]

// ---------------------------------------------------------------------------
// Spa

export type Treatment = { id: string; name: string; category: string; minutes: number; price: number; description: string }

export const SPA = {
  intro:
    'The Stone Spa is cut into the hillside below the hotel: a 25-metre pool lit from beneath, a salt steam room, three saunas and a glass wall onto the mountain. Hotel guests use it every day from 07:00 to 21:00.',
  facilities: [
    { label: '25 m indoor pool', value: '30 °C' },
    { label: 'Outdoor infinity pool', value: '34 °C' },
    { label: 'Saunas and steam', value: '3 + 1' },
    { label: 'Treatment rooms', value: '8' },
  ],
  categories: ['All', 'Massage', 'Facial', 'Ritual', 'Movement'],
  times: ['09:00', '10:30', '12:00', '14:00', '15:30', '17:00', '18:30'],
}

export const TREATMENTS: Treatment[] = [
  { id: 'alpine-deep-tissue', name: 'Alpine deep tissue', category: 'Massage', minutes: 60, price: 190, description: 'Slow, firm work on legs and back after a day on the mountain, with arnica balm.' },
  { id: 'hot-stone', name: 'Warm river stones', category: 'Massage', minutes: 90, price: 260, description: 'Basalt stones from the Rhône, warmed and used with long strokes to loosen the whole body.' },
  { id: 'pine-ritual', name: 'Pine forest ritual', category: 'Ritual', minutes: 120, price: 340, description: 'A larch-salt scrub, a hay bath and a full-body massage with pine oil.' },
  { id: 'glacier-facial', name: 'Glacier water facial', category: 'Facial', minutes: 75, price: 230, description: 'A cleansing, cooling facial with glacial clay and an alpine-rose serum.' },
  { id: 'altitude-facial', name: 'Altitude recovery facial', category: 'Facial', minutes: 50, price: 170, description: 'For skin that has met the wind and sun: rich masks and a long scalp massage.' },
  { id: 'couples-ritual', name: 'Fireside ritual for two', category: 'Ritual', minutes: 120, price: 580, description: 'Side-by-side massage in the fireplace suite, then a private hour in the salt steam room.' },
  { id: 'sunrise-yoga', name: 'Sunrise yoga', category: 'Movement', minutes: 60, price: 45, description: 'A small class on the heated terrace as the light reaches the far ridge.' },
  { id: 'breath-cold', name: 'Breath and cold plunge', category: 'Movement', minutes: 45, price: 60, description: 'Guided breathing, a sauna and the snow pool, with a coach beside you the whole way.' },
]

// ---------------------------------------------------------------------------
// Experiences

export type Season = 'winter' | 'summer'

export type Experience = {
  id: string
  name: string
  season: Season | 'all'
  image: ImageKey
  duration: string
  price: string
  description: string
}

export const EXPERIENCES: Experience[] = [
  { id: 'private-ski-guide', name: 'Private ski guiding', season: 'winter', image: 'ski', duration: 'Full day', price: 'CHF 690 per group', description: 'A mountain guide for you alone: first lifts, off-piste bowls and lunch at a hut only skiers reach.' },
  { id: 'snowshoe-hut', name: 'Snowshoes to the hut', season: 'winter', image: 'snowshoe', duration: '4 hours', price: 'CHF 95 per guest', description: 'Through the larch forest by lantern to a stone hut for raclette, then sledges back down.' },
  { id: 'heli-transfer', name: 'Helicopter over the glaciers', season: 'all', image: 'exterior', duration: '45 minutes', price: 'CHF 1,450 per flight', description: 'Up past the Montvelle glacier and around the four-thousanders, landing back on the hotel lawn.' },
  { id: 'glacier-hike', name: 'Glacier valley hike', season: 'summer', image: 'hike', duration: '6 hours', price: 'CHF 120 per guest', description: 'A guided walk along the old mule track to the glacier tongue, with a picnic from the kitchen.' },
  { id: 'meadow-walk', name: 'Alpine flower walk', season: 'summer', image: 'meadow', duration: '3 hours', price: 'CHF 60 per guest', description: 'With our botanist: gentian, edelweiss and the plants the spa uses in its oils.' },
  { id: 'cellar-evening', name: 'An evening in the cellar', season: 'all', image: 'dining', duration: '2 hours', price: 'CHF 160 per guest', description: 'Six Valais wines from the glacier-fed slopes, poured by our sommelier among 900 bottles.' },
  { id: 'lake-swim', name: 'Cold lake swim and sauna', season: 'summer', image: 'sauna', duration: '2 hours', price: 'CHF 75 per guest', description: 'A short walk to the Lac de Montvelle, a swim in water from the snow, and a wood-fired sauna on the shore.' },
  { id: 'cooking-class', name: 'Cook with the chef', season: 'all', image: 'dish', duration: '3 hours', price: 'CHF 210 per guest', description: 'Morning at the market in Sion, afternoon at the pass in Lumière, dinner on what you made.' },
]

// ---------------------------------------------------------------------------
// Home page copy

export const INTRO = {
  eyebrow: 'The hotel',
  title: 'Forty-two rooms, one valley, and nothing between you and the mountains.',
  body: [
    'Aurelle Heights stands above the village of Montvelle, where the road ends and the larch forest begins. The house was a farm and then a sanatorium; now it is a small hotel of stone, timber and very large windows.',
    'We keep it quiet on purpose. No conference rooms, no piped music, a ski room that warms your boots overnight, and a concierge who knows which slope is in the sun at four.',
  ],
  stats: [
    { value: '1,850', label: 'metres above the sea' },
    { value: '42', label: 'rooms, suites and residences' },
    { value: '2', label: 'restaurants and a cellar' },
    { value: '24 km', label: 'of slopes from the door' },
  ],
}

export const TESTIMONIALS = [
  { quote: 'The quietest week of our year. We woke to the peaks, skied until lunch and spent the afternoons in the stone pool. We are already booked for February.', name: 'Clara and Matteo', place: 'Milan', stay: 'Panorama Suite, February' },
  { quote: 'They remembered our son’s cocoa order on the second morning. That is the whole hotel in one sentence.', name: 'The Okafor family', place: 'London', stay: 'Chalet Loft, December' },
  { quote: 'Lumière is worth the trip on its own. The char, the cheese trolley, the view at dusk — perfect.', name: 'Henrik L.', place: 'Copenhagen', stay: 'Deluxe Valley Room, March' },
]


// ---------------------------------------------------------------------------
// Contact and FAQ

export const CONTACT = {
  subjects: ['A reservation', 'An existing booking', 'Dining', 'Spa and wellness', 'Weddings and private hire', 'Something else'],
  arrival: [
    { title: 'By train', body: 'Swiss trains run to Sion every half hour. Our driver meets every train; the last 25 minutes are by road.' },
    { title: 'By car', body: 'Take the A9 to Sion and follow signs for Montvelle. Valet parking and charging points are free for guests.' },
    { title: 'By air', body: 'Geneva is 2 hours 15 minutes away. We arrange private transfers or a helicopter to the hotel lawn.' },
  ],
}

export const FAQ = [
  { q: 'What time are check-in and check-out?', a: 'Rooms are ready from 15:00 and we ask for them back by 11:00. The spa, the boot room and a changing room are yours all day either side.' },
  { q: 'Is breakfast included?', a: 'Yes, on every flexible and advance rate. It is served on the Terrace from 07:00 to 11:00, or in your room whenever you like.' },
  { q: 'Can I cancel or change my booking?', a: 'Flexible rates can be cancelled free of charge until seven days before arrival. Advance saver rates are paid at booking and cannot be refunded, but we will always try to move the dates.' },
  { q: 'Do you welcome children and dogs?', a: 'Children of every age are welcome, with cots, a kids’ club in winter and early suppers. Well-behaved dogs stay free in the Chalet Lofts and Deluxe rooms.' },
  { q: 'Can I ski to and from the hotel?', a: 'The blue run to the Montvelle gondola starts at our boot room. In the afternoon you can ski back to the door when the snow is good.' },
]

export const FOOTER = {
  newsletterTitle: 'Letters from the valley',
  newsletterBody: 'Four letters a year: the season ahead, the menu and the first dates to open.',
  legal: '© 2026 Aurelle Heights. Every image on this site is a placeholder.',
}

export const STAYS = {
  title: 'My stays',
  intro: 'Bookings, tables and treatments you have made on this device, and the experiences you have saved for your trip.',
  emptyTitle: 'No stays yet',
  emptyBody: 'When you book a room, a table or a treatment it will appear here, with your reference.',
}

export const TASTING_MENU = [
  { course: 'Snow', dish: 'Raw milk from the alp, frozen over larch smoke' },
  { course: 'Lake', dish: 'Arctic char, brown butter, wild sorrel' },
  { course: 'Garden', dish: 'Celeriac baked in hay, black truffle, hazelnut' },
  { course: 'Pasture', dish: 'Saddle of high-pasture lamb, ramsons, juniper' },
  { course: 'Alp', dish: 'The cheese trolley: twelve cheeses from the canton' },
  { course: 'Forest', dish: 'Pine, yoghurt and arolla stone-pine honey' },
]

export const BOOKING_PAGE = {
  steps: ['Dates and guests', 'Room and rate', 'Your details'],
  confirmTitle: 'Your stay is booked',
  confirmBody: 'A confirmation is on its way to your inbox. We will write a week before you arrive to plan transfers, tables and treatments.',
}
