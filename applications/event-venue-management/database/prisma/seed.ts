/**
 * Demo data seed for ESSENZIAT Event & Venue Management OS.
 *
 * Everything below is written to PostgreSQL as real, editable records belonging to a
 * demo organization. It is sample content for exploring the product, clearly separated
 * from a fresh registration: new organizations start completely empty.
 *
 * Demo login: demo@essenziat.dev / DemoPass1234
 * The demo workspace is development-only convenience: production never seeds it,
 * even when a copied .env still contains SEED_DEMO_DATA=true.
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const now = new Date();
const day = 86_400_000;
const at = (offsetDays: number, hour = 18) => {
  const d = new Date(now.getTime() + offsetDays * day);
  d.setHours(hour, 0, 0, 0);
  return d;
};
const monthStart = (offset: number) => new Date(now.getFullYear(), now.getMonth() + offset, 1);

const isProduction = process.env.NODE_ENV === 'production';
const seedDemoData = !isProduction && process.env.SEED_DEMO_DATA !== 'false';

async function main() {
  if (!seedDemoData) {
    console.info('[seed] Demo workspace is disabled for this environment — nothing to do.');
    return;
  }
  const existing = await prisma.organization.findUnique({ where: { slug: 'northwind-events' } });
  if (existing) {
    console.info('[seed] Demo organization already exists — nothing to do.');
    return;
  }

  const passwordHash = await bcrypt.hash('DemoPass1234', 11);

  const org = await prisma.organization.create({
    data: {
      name: 'Northwind Events',
      slug: 'northwind-events',
      legalName: 'Northwind Events Group Ltd.',
      email: 'studio@northwind.events',
      phone: '+1 415 555 0142',
      website: 'https://northwind.events',
      addressLine: '18 Harbour Street, Suite 400',
      city: 'San Francisco',
      country: 'United States',
      currency: 'USD',
      currencySymbol: '$',
      taxRate: 8.5,
      taxLabel: 'Sales Tax',
      timezone: 'America/Los_Angeles',
      dateFormat: 'MMM d, yyyy',
    },
  });

  const people = [
    { name: 'Amara Osei', email: 'demo@essenziat.dev', jobTitle: 'Founder & Managing Director', role: 'OWNER' as const },
    { name: 'Jonah Reyes', email: 'jonah@northwind.events', jobTitle: 'Operations Director', role: 'ADMIN' as const },
    { name: 'Priya Nair', email: 'priya@northwind.events', jobTitle: 'Senior Event Manager', role: 'EVENT_MANAGER' as const },
    { name: 'Marcus Bell', email: 'marcus@northwind.events', jobTitle: 'Venue Manager', role: 'VENUE_MANAGER' as const },
    { name: 'Lena Fischer', email: 'lena@northwind.events', jobTitle: 'Finance Manager', role: 'FINANCE_MANAGER' as const },
    { name: 'Tomas Silva', email: 'tomas@northwind.events', jobTitle: 'Production Lead', role: 'OPERATIONS_STAFF' as const },
  ];

  const users: Record<string, { id: string }> = {};
  for (const person of people) {
    const user = await prisma.user.create({
      data: {
        name: person.name,
        email: person.email,
        jobTitle: person.jobTitle,
        passwordHash,
        lastLoginAt: new Date(now.getTime() - Math.random() * 5 * day),
        memberships: { create: { orgId: org.id, role: person.role } },
      },
    });
    users[person.name] = user;
  }
  const venues = await Promise.all(
    [
      {
        name: 'The Grand Atrium',
        venueType: 'BALLROOM' as const,
        city: 'San Francisco',
        addressLine: '120 Market Street',
        capacity: 420,
        indoorOutdoor: 'INDOOR',
        pricePerDay: 9500,
        description: 'A double-height ballroom with restored brass detailing, ideal for galas and award ceremonies.',
        facilities: ['Stage', 'Green room', 'Loading dock', 'Full kitchen'],
        amenities: ['Valet parking', 'Coat check', 'AV system', 'Accessible access'],
        contactName: 'Elena Marsh',
        contactEmail: 'events@grandatrium.com',
        contactPhone: '+1 415 555 0110',
      },
      {
        name: 'Skyline Terrace',
        venueType: 'ROOFTOP' as const,
        city: 'San Francisco',
        addressLine: '40 Embarcadero, Level 21',
        capacity: 180,
        indoorOutdoor: 'OUTDOOR',
        pricePerDay: 6400,
        description: 'Open-air terrace with bay views, retractable canopy and a private bar.',
        facilities: ['Bar', 'Heaters', 'Retractable canopy'],
        amenities: ['Sound restrictions after 22:00', 'Elevator access'],
        contactName: 'Nate Corbin',
        contactEmail: 'bookings@skylineterrace.com',
      },
      {
        name: 'Garden Pavilion',
        venueType: 'OUTDOOR_GARDEN' as const,
        city: 'Sausalito',
        addressLine: '9 Willow Lane',
        capacity: 260,
        indoorOutdoor: 'MIXED',
        pricePerDay: 5200,
        description: 'A walled garden with a glasshouse for ceremonies and long-table dinners.',
        facilities: ['Glasshouse', 'Ceremony lawn', 'Bridal suite'],
        amenities: ['Marquee option', 'Shuttle pickup point', 'Pet friendly'],
        contactName: 'Rosa Delgado',
        contactEmail: 'hello@gardenpavilion.co',
      },
      {
        name: 'Eastside Conference Centre',
        venueType: 'CONFERENCE_HALL' as const,
        city: 'Oakland',
        addressLine: '500 Broadway',
        capacity: 320,
        indoorOutdoor: 'INDOOR',
        pricePerDay: 4100,
        description: 'Modular conference floor with four breakout rooms and broadcast-ready AV.',
        facilities: ['Breakout rooms', 'Broadcast booth', 'Registration desk'],
        amenities: ['Fibre internet', 'On-site parking', 'Step-free access'],
        contactName: 'Dina Park',
        contactEmail: 'venue@eastsidecc.com',
      },
      {
        name: 'The Foundry Loft',
        venueType: 'WAREHOUSE' as const,
        city: 'Berkeley',
        addressLine: '77 Ashby Avenue',
        capacity: 150,
        indoorOutdoor: 'INDOOR',
        pricePerDay: 2900,
        description: 'Raw industrial loft with skylights, used for product launches and press previews.',
        facilities: ['Freight lift', 'Blackout blinds', 'Power grid'],
        amenities: ['Street parking', 'Noise curfew 23:00'],
        status: 'MAINTENANCE' as const,
        maintenanceNote: 'Sprung floor repair scheduled until the end of the month.',
      },
      {
        name: 'Hôtel Lumière Ballroom',
        venueType: 'HOTEL' as const,
        city: 'San Francisco',
        addressLine: '210 Sutter Street',
        capacity: 220,
        indoorOutdoor: 'INDOOR',
        pricePerDay: 7800,
        description: 'Classic hotel ballroom with adjacent foyer and in-house catering.',
        facilities: ['Foyer', 'In-house catering', 'Cloakroom'],
        amenities: ['Guest room block', 'Wheelchair access', 'AV included'],
        contactName: 'Claire Dubois',
        contactEmail: 'events@hotellumiere.com',
      },
    ].map((venue) => prisma.venue.create({ data: { ...venue, orgId: org.id, status: venue.status ?? 'ACTIVE' } })),
  );

  const clients = await Promise.all(
    [
      { name: 'Halcyon Group', company: 'Halcyon Group', category: 'CORPORATE' as const, email: 'events@halcyongroup.com', phone: '+1 415 555 0134', city: 'San Francisco', notes: 'Annual partner summit plus quarterly leadership dinners.' },
      { name: 'Meridian Capital', company: 'Meridian Capital Partners', category: 'CORPORATE' as const, email: 'ops@meridiancap.com', phone: '+1 415 555 0171', city: 'San Francisco', notes: 'Requires NDA for all vendor contracts.' },
      { name: 'Aster & Co. Weddings', company: 'Aster & Co.', category: 'WEDDING' as const, email: 'plan@asterandco.com', city: 'Sausalito', notes: 'Planner-led; sends final counts 10 days before.' },
      { name: 'Northgate Museum', company: 'Northgate Museum Foundation', category: 'PUBLIC_SECTOR' as const, email: 'programs@northgatemuseum.org', phone: '+1 510 555 0198', city: 'Oakland', notes: 'Purchase orders required for invoicing.' },
      { name: 'Lumen Foundation', company: 'Lumen Foundation', category: 'NON_PROFIT' as const, email: 'events@lumenfoundation.org', city: 'Berkeley', notes: 'Charity gala committee of six.' },
      { name: 'Brightline Labs', company: 'Brightline Labs Inc.', category: 'CORPORATE' as const, email: 'brand@brightlinelabs.io', city: 'San Francisco', notes: 'Launch events with press embargo.' },
      { name: 'Sable & Stone', company: 'Sable & Stone', category: 'PRIVATE' as const, email: 'hello@sableandstone.com', city: 'San Francisco' },
      { name: 'Verve Media', company: 'Verve Media Group', category: 'CORPORATE' as const, email: 'production@vervemedia.tv', city: 'Los Angeles' },
    ].map((client) => prisma.client.create({ data: { ...client, orgId: org.id } })),
  );

  const vendors = await Promise.all(
    [
      { name: 'Copper & Thyme', category: 'CATERING' as const, contactName: 'Iris Chen', email: 'events@copperthyme.com', phone: '+1 415 555 0121', pricingNotes: '90–140 per guest, family style.', rating: 5, services: ['Plated dinner', 'Canapés', 'Bar service'] },
      { name: 'Field Notes Studio', category: 'PHOTOGRAPHY' as const, contactName: 'Owen Bailey', email: 'studio@fieldnotes.photo', rating: 5, pricingNotes: 'Day rate 2,400 with second shooter.', services: ['Editorial coverage', 'Portraits'] },
      { name: 'Northlight AV', category: 'LIGHTING' as const, contactName: 'Sana Iqbal', email: 'hire@northlightav.com', rating: 4, pricingNotes: 'Lighting design plus crew.', services: ['Lighting design', 'Rigging'] },
      { name: 'True Tone Sound', category: 'SOUND' as const, contactName: 'Felix Grant', email: 'bookings@truetone.co', rating: 4, services: ['PA system', 'Wireless mics'] },
      { name: 'Atelier Fleur', category: 'FLORIST' as const, contactName: 'Margot Roux', email: 'studio@atelierfleur.com', rating: 5, services: ['Installations', 'Table florals'] },
      { name: 'Sentinel Event Security', category: 'SECURITY' as const, contactName: 'Ray Holt', email: 'ops@sentinelevents.com', rating: 4, services: ['Access control', 'Crowd management'] },
      { name: 'Mainstage Entertainment', category: 'ENTERTAINMENT' as const, contactName: 'Bea Long', email: 'book@mainstage.fm', rating: 3, services: ['Live band', 'DJ'] },
      { name: 'Glide Transit', category: 'TRANSPORTATION' as const, contactName: 'Hugo Reed', email: 'charter@glidetransit.com', rating: 4, services: ['Shuttle fleet', 'VIP transfers'], status: 'INACTIVE' as const },
    ].map((vendor) => prisma.vendor.create({ data: { ...vendor, orgId: org.id, status: vendor.status ?? 'ACTIVE' } })),
  );

  const services = await Promise.all(
    [
      { name: 'Full-service event management', category: 'Planning', unitPrice: 12000, unit: 'event', taxRate: 8.5 },
      { name: 'Day-of coordination', category: 'Planning', unitPrice: 3500, unit: 'day', taxRate: 8.5 },
      { name: 'Venue styling & florals', category: 'Design', unitPrice: 4200, unit: 'event', taxRate: 8.5 },
      { name: 'Stage & lighting design', category: 'Production', unitPrice: 3800, unit: 'event', taxRate: 8.5 },
      { name: 'Sound engineering', category: 'Production', unitPrice: 1600, unit: 'day', taxRate: 8.5 },
      { name: 'Photography coverage', category: 'Content', unitPrice: 2400, unit: 'day', taxRate: 8.5 },
      { name: 'Guest registration desk', category: 'Guest services', unitPrice: 850, unit: 'desk', taxRate: 8.5 },
      { name: 'Shuttle coordination', category: 'Logistics', unitPrice: 1200, unit: 'route', taxRate: 8.5 },
    ].map((service) => prisma.service.create({ data: { ...service, orgId: org.id } })),
  );

  const pkg = await prisma.package.create({
    data: {
      orgId: org.id,
      name: 'Signature Gala',
      description: 'Full production gala: planning, styling, stage, sound and photography.',
      price: 24500,
      taxRate: 8.5,
      items: {
        create: [
          { label: 'Event management', quantity: 1, unitPrice: 12000, serviceId: services[0].id },
          { label: 'Venue styling', quantity: 1, unitPrice: 4200, serviceId: services[2].id },
          { label: 'Stage & lighting', quantity: 1, unitPrice: 3800, serviceId: services[3].id },
          { label: 'Photography', quantity: 2, unitPrice: 2400, serviceId: services[5].id },
        ],
      },
    },
  });
  await prisma.package.create({
    data: {
      orgId: org.id,
      name: 'Conference Essential',
      description: 'Conference day coordination, AV and registration support.',
      price: 8900,
      taxRate: 8.5,
      items: {
        create: [
          { label: 'Day-of coordination', quantity: 1, unitPrice: 3500, serviceId: services[1].id },
          { label: 'Sound engineering', quantity: 1, unitPrice: 1600, serviceId: services[4].id },
          { label: 'Registration desk', quantity: 2, unitPrice: 850, serviceId: services[6].id },
        ],
      },
    },
  });

  type EventSeed = {
    title: string;
    category: string;
    status: 'INQUIRY' | 'PLANNING' | 'QUOTATION_SENT' | 'CONFIRMED' | 'IN_PREPARATION' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
    priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    startOffset: number;
    venue: number | null;
    client: number;
    manager: string;
    guests: number;
    budget: number;
    description: string;
  };

  const eventSeeds: EventSeed[] = [
    { title: 'Halcyon Partner Summit', category: 'Conference', status: 'IN_PROGRESS', priority: 'HIGH', startOffset: 0, venue: 3, client: 0, manager: 'Priya Nair', guests: 280, budget: 62000, description: 'Two-day partner summit with keynote, breakout sessions and an evening reception.' },
    { title: 'Lumen Charity Gala', category: 'Gala', status: 'IN_PREPARATION', priority: 'CRITICAL', startOffset: 9, venue: 0, client: 4, manager: 'Priya Nair', guests: 380, budget: 118000, description: 'Black-tie fundraising gala with live auction and seated dinner for 380 guests.' },
    { title: 'Brightline Product Reveal', category: 'Launch', status: 'CONFIRMED', priority: 'HIGH', startOffset: 18, venue: 4, client: 5, manager: 'Jonah Reyes', guests: 140, budget: 47000, description: 'Press and analyst reveal with demo stations and a short film premiere.' },
    { title: 'Aster & Co. Autumn Wedding', category: 'Wedding', status: 'CONFIRMED', priority: 'MEDIUM', startOffset: 32, venue: 2, client: 2, manager: 'Priya Nair', guests: 210, budget: 88000, description: 'Garden ceremony followed by a long-table dinner in the glasshouse.' },
    { title: 'Meridian Leadership Dinner', category: 'Dinner', status: 'PLANNING', priority: 'MEDIUM', startOffset: 12, venue: 5, client: 1, manager: 'Marcus Bell', guests: 60, budget: 24000, description: 'Private leadership dinner with a moderated fireside conversation.' },
    { title: 'Northgate Winter Programme', category: 'Cultural', status: 'QUOTATION_SENT', priority: 'MEDIUM', startOffset: 46, venue: 3, client: 3, manager: 'Priya Nair', guests: 300, budget: 39000, description: 'Public lecture series opening night with a reception in the foyer.' },
    { title: 'Verve Media Upfront', category: 'Launch', status: 'INQUIRY', priority: 'LOW', startOffset: 61, venue: null, client: 7, manager: 'Jonah Reyes', guests: 160, budget: 52000, description: 'Annual programming upfront for advertising partners.' },
    { title: 'Sable & Stone Anniversary', category: 'Private', status: 'CONFIRMED', priority: 'MEDIUM', startOffset: 25, venue: 1, client: 6, manager: 'Marcus Bell', guests: 120, budget: 36000, description: 'Rooftop anniversary celebration with dinner and a live quartet.' },
    { title: 'Halcyon Q3 Leadership Offsite', category: 'Corporate', status: 'COMPLETED', priority: 'MEDIUM', startOffset: -22, venue: 3, client: 0, manager: 'Priya Nair', guests: 90, budget: 28000, description: 'Strategy offsite with facilitated workshops.' },
    { title: 'Lumen Spring Benefit', category: 'Gala', status: 'COMPLETED', priority: 'HIGH', startOffset: -64, venue: 0, client: 4, manager: 'Priya Nair', guests: 320, budget: 96000, description: 'Spring benefit dinner with a performance and paddle raise.' },
    { title: 'Brightline Analyst Briefing', category: 'Corporate', status: 'COMPLETED', priority: 'LOW', startOffset: -95, venue: 5, client: 5, manager: 'Jonah Reyes', guests: 45, budget: 15000, description: 'Half-day analyst briefing with product deep dives.' },
    { title: 'Meridian Summer Reception', category: 'Reception', status: 'COMPLETED', priority: 'MEDIUM', startOffset: -130, venue: 1, client: 1, manager: 'Marcus Bell', guests: 150, budget: 41000, description: 'Summer cocktail reception on the terrace.' },
    { title: 'Northgate Archive Opening', category: 'Cultural', status: 'CANCELLED', priority: 'LOW', startOffset: 40, venue: 3, client: 3, manager: 'Priya Nair', guests: 200, budget: 22000, description: 'Opening event postponed by the client.' },
  ];

  const createdEvents = [] as { id: string; seed: EventSeed; start: Date; end: Date }[];
  for (const [index, seed] of eventSeeds.entries()) {
    const start = at(seed.startOffset, seed.startOffset === 0 ? 9 : 18);
    const end = new Date(start.getTime() + 5 * 3600 * 1000);
    const event = await prisma.event.create({
      data: {
        orgId: org.id,
        code: `EVT-${now.getFullYear()}-${String(index + 1).padStart(4, '0')}`,
        title: seed.title,
        description: seed.description,
        category: seed.category,
        status: seed.status,
        priority: seed.priority,
        startAt: start,
        endAt: end,
        setupAt: new Date(start.getTime() - 6 * 3600 * 1000),
        expectedGuests: seed.guests,
        budget: seed.budget,
        venueId: seed.venue == null ? null : venues[seed.venue].id,
        clientId: clients[seed.client].id,
        managerId: users[seed.manager].id,
        packageId: seed.category === 'Gala' ? pkg.id : null,
      },
    });
    createdEvents.push({ id: event.id, seed, start, end });
  }

  // Bookings: one per event with a venue, on distinct dates per venue to respect the
  // database-level no-overlap constraint for confirmed bookings.
  const bookingStatusByEvent: Record<string, 'CONFIRMED' | 'COMPLETED' | 'TENTATIVE' | 'INQUIRY'> = {};
  let bookingIndex = 1;
  for (const entry of createdEvents) {
    if (entry.seed.venue == null) continue;
    const venue = venues[entry.seed.venue];
    const amount = Math.round(entry.seed.budget * 0.55);
    const status =
      entry.seed.status === 'COMPLETED'
        ? 'COMPLETED'
        : entry.seed.status === 'CONFIRMED' || entry.seed.status === 'IN_PREPARATION' || entry.seed.status === 'IN_PROGRESS'
          ? 'CONFIRMED'
          : entry.seed.status === 'PLANNING'
            ? 'TENTATIVE'
            : 'INQUIRY';
    bookingStatusByEvent[entry.id] = status;
    if (status === 'INQUIRY') continue;

    const booking = await prisma.booking.create({
      data: {
        orgId: org.id,
        reference: `BKG-${now.getFullYear()}-${String(bookingIndex).padStart(4, '0')}`,
        venueId: venue.id,
        clientId: clients[entry.seed.client].id,
        eventId: entry.id,
        startAt: entry.start,
        endAt: entry.end,
        guestCount: entry.seed.guests,
        amount,
        status,
        confirmedAt: status === 'CONFIRMED' || status === 'COMPLETED' ? new Date(entry.start.getTime() - 12 * day) : null,
        notes: status === 'TENTATIVE' ? 'Awaiting venue deposit confirmation.' : null,
      },
    });
    bookingIndex += 1;

    if (status === 'CONFIRMED' || status === 'COMPLETED') {
      const advance = Math.round(amount * 0.4);
      await prisma.payment.create({
        data: {
          orgId: org.id,
          bookingId: booking.id,
          eventId: entry.id,
          amount: advance,
          method: bookingIndex % 3 === 0 ? 'CARD' : 'BANK_TRANSFER',
          paidAt: new Date(Math.max(monthStart(-2).getTime(), entry.start.getTime() - 20 * day)),
          reference: `TRF-${1000 + bookingIndex}`,
          note: 'Booking deposit (manual record)',
          recordedById: users['Lena Fischer'].id,
        },
      });
      await prisma.booking.update({ where: { id: booking.id }, data: { advancePaid: advance } });
    }
  }

  // Vendor assignments and operational expenses for the next events.
  const opsEvents = createdEvents.filter((e) => ['CONFIRMED', 'IN_PREPARATION', 'IN_PROGRESS', 'COMPLETED'].includes(e.seed.status));
  for (const [index, entry] of opsEvents.entries()) {
    const vendor = vendors[index % 5];
    await prisma.vendorAssignment.create({
      data: {
        eventId: entry.id,
        vendorId: vendor.id,
        service: vendor.services[0] ?? 'Event services',
        amount: Math.round(entry.seed.budget * 0.18),
        status: entry.seed.status === 'COMPLETED' ? 'SETTLED' : 'ASSIGNED',
        notes: 'Contract signed; invoice due on delivery.',
      },
    });
    await prisma.expense.create({
      data: {
        orgId: org.id,
        eventId: entry.id,
        vendorId: vendor.id,
        venueId: entry.seed.venue == null ? null : venues[entry.seed.venue].id,
        category: 'VENDOR',
        description: `${vendor.name} — ${vendor.services[0] ?? 'services'}`,
        amount: Math.round(entry.seed.budget * 0.18),
        incurredAt: new Date(entry.start.getTime() - 10 * day),
        method: 'BANK_TRANSFER',
        reference: `VINV-${2400 + index}`,
      },
    });
    await prisma.expense.create({
      data: {
        orgId: org.id,
        eventId: entry.id,
        category: 'LOGISTICS',
        description: 'Production crew and transport',
        amount: Math.round(entry.seed.budget * 0.07),
        incurredAt: new Date(entry.start.getTime() - 3 * day),
        method: 'CARD',
      },
    });
    await prisma.staffAssignment.create({
      data: {
        eventId: entry.id,
        userId: users['Tomas Silva'].id,
        role: 'Production lead',
        notes: 'Owns load-in, rigging and run of show.',
      },
    });
    await prisma.staffAssignment.create({
      data: {
        eventId: entry.id,
        userId: users['Marcus Bell'].id,
        role: 'Venue liaison',
      },
    });
  }

  // Invoices with a mix of paid, partial and outstanding balances.
  const invoiceSeeds = [
    { event: 1, client: 4, items: [{ description: 'Gala production management', quantity: 1, unitPrice: 42000 }, { description: 'Venue styling & florals', quantity: 1, unitPrice: 16000 }, { description: 'Photography coverage', quantity: 2, unitPrice: 2400 }], payRatio: 0.5, dueOffset: 14 },
    { event: 2, client: 5, items: [{ description: 'Launch production package', quantity: 1, unitPrice: 24000 }, { description: 'Stage & lighting design', quantity: 1, unitPrice: 8000 }], payRatio: 1, dueOffset: 8 },
    { event: 3, client: 2, items: [{ description: 'Wedding coordination', quantity: 1, unitPrice: 18000 }, { description: 'Garden styling', quantity: 1, unitPrice: 9500 }], payRatio: 0.35, dueOffset: 25 },
    { event: 0, client: 0, items: [{ description: 'Summit management fee', quantity: 1, unitPrice: 32000 }, { description: 'AV and production', quantity: 1, unitPrice: 11500 }], payRatio: 0.6, dueOffset: -4 },
    { event: 8, client: 0, items: [{ description: 'Offsite facilitation', quantity: 1, unitPrice: 14500 }], payRatio: 1, dueOffset: -30 },
  ];

  for (const [index, seed] of invoiceSeeds.entries()) {
    const entry = createdEvents[seed.event];
    const subtotal = seed.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
    const taxRate = 8.5;
    const taxAmount = Math.round(subtotal * taxRate) / 100;
    const total = subtotal + taxAmount;
    const invoice = await prisma.invoice.create({
      data: {
        orgId: org.id,
        number: `INV-${now.getFullYear()}-${String(index + 1).padStart(4, '0')}`,
        clientId: clients[seed.client].id,
        eventId: entry.id,
        issueDate: new Date(entry.start.getTime() - 18 * day),
        dueDate: at(seed.dueOffset),
        subtotal,
        taxRate,
        taxAmount,
        total,
        status: 'SENT',
        notes: 'Payment by bank transfer. Reference the invoice number.',
        items: { create: seed.items.map((item) => ({ ...item, amount: item.quantity * item.unitPrice })) },
      },
    });
    const paidAmount = Math.round(total * seed.payRatio);
    if (paidAmount > 0) {
      await prisma.payment.create({
        data: {
          orgId: org.id,
          invoiceId: invoice.id,
          eventId: entry.id,
          amount: paidAmount,
          method: index % 2 === 0 ? 'BANK_TRANSFER' : 'CARD',
          paidAt: new Date(entry.start.getTime() - (10 - index) * day),
          reference: `INVPAY-${800 + index}`,
          note: 'Invoice payment (manual record)',
          recordedById: users['Lena Fischer'].id,
        },
      });
    }
    await prisma.invoice.update({
      where: { id: invoice.id },
      data: { status: paidAmount >= total ? 'PAID' : paidAmount > 0 ? 'PARTIAL' : 'SENT' },
    });
  }

  // Tasks across events and internal operations.
  const taskSeeds = [
    { title: 'Confirm final guest count with Lumen committee', event: 1, assignee: 'Priya Nair', status: 'IN_PROGRESS', priority: 'CRITICAL', dueOffset: 2 },
    { title: 'Lock gala floor plan and seating chart', event: 1, assignee: 'Marcus Bell', status: 'REVIEW', priority: 'HIGH', dueOffset: 3 },
    { title: 'Approve auctioneer contract', event: 1, assignee: 'Lena Fischer', status: 'TODO', priority: 'HIGH', dueOffset: 1 },
    { title: 'Brief press list for Brightline reveal', event: 2, assignee: 'Jonah Reyes', status: 'IN_PROGRESS', priority: 'HIGH', dueOffset: 5 },
    { title: 'Order demo station power drops', event: 2, assignee: 'Tomas Silva', status: 'TODO', priority: 'MEDIUM', dueOffset: 7 },
    { title: 'Send wedding timeline v2 to planner', event: 3, assignee: 'Priya Nair', status: 'TODO', priority: 'MEDIUM', dueOffset: 4 },
    { title: 'Confirm shuttle route timing', event: 3, assignee: 'Tomas Silva', status: 'COMPLETED', priority: 'LOW', dueOffset: -2 },
    { title: 'Finalise Summit run of show', event: 0, assignee: 'Priya Nair', status: 'COMPLETED', priority: 'HIGH', dueOffset: -1 },
    { title: 'Collect AV sign-off from client', event: 0, assignee: 'Tomas Silva', status: 'IN_PROGRESS', priority: 'MEDIUM', dueOffset: 0 },
    { title: 'Prepare rooftop wet-weather plan', event: 7, assignee: 'Marcus Bell', status: 'TODO', priority: 'HIGH', dueOffset: 6 },
    { title: 'Issue progress invoices for October', event: null, assignee: 'Lena Fischer', status: 'IN_PROGRESS', priority: 'MEDIUM', dueOffset: 3 },
    { title: 'Renew business insurance', event: null, assignee: 'Amara Osei', status: 'TODO', priority: 'MEDIUM', dueOffset: 20 },
    { title: 'Archive completed event files', event: 9, assignee: 'Jonah Reyes', status: 'COMPLETED', priority: 'LOW', dueOffset: -6 },
    { title: 'Review vendor performance — Mainstage', event: null, assignee: 'Priya Nair', status: 'REVIEW', priority: 'LOW', dueOffset: 9 },
    { title: 'Update package pricing for next season', event: null, assignee: 'Amara Osei', status: 'TODO', priority: 'LOW', dueOffset: 28 },
    { title: 'Confirm Northgate purchase order', event: 5, assignee: 'Lena Fischer', status: 'TODO', priority: 'HIGH', dueOffset: 12 },
  ];

  for (const seed of taskSeeds) {
    await prisma.task.create({
      data: {
        orgId: org.id,
        title: seed.title,
        eventId: seed.event == null ? null : createdEvents[seed.event].id,
        assigneeId: users[seed.assignee].id,
        createdById: users['Priya Nair'].id,
        status: seed.status as never,
        priority: seed.priority as never,
        dueAt: at(seed.dueOffset, 17),
        completedAt: seed.status === 'COMPLETED' ? at(seed.dueOffset, 12) : null,
      },
    });
  }

  // Event-day timelines for the next three events.
  for (const eventIdx of [0, 1, 2]) {
    const entry = createdEvents[eventIdx];
    const blocks = [
      { title: 'Load-in and rigging', kind: 'SETUP' as const, offset: -7 },
      { title: 'Vendor walkthrough', kind: 'MEETING' as const, offset: -4 },
      { title: 'Doors open', kind: 'EVENT' as const, offset: -0.5 },
      { title: 'Main programme', kind: 'EVENT' as const, offset: 1 },
      { title: 'Load-out', kind: 'TEARDOWN' as const, offset: 6 },
    ];
    for (const block of blocks) {
      const startAt = new Date(entry.start.getTime() + block.offset * 3600 * 1000);
      await prisma.scheduleItem.create({
        data: {
          orgId: org.id,
          eventId: entry.id,
          title: block.title,
          kind: block.kind,
          startAt,
          endAt: new Date(startAt.getTime() + 2 * 3600 * 1000),
          location: entry.seed.venue == null ? 'TBC' : venues[entry.seed.venue].name,
        },
      });
    }
  }

  await prisma.clientFollowUp.createMany({
    data: [
      { clientId: clients[1].id, note: 'Check in on Q1 leadership dinner budget approval', dueAt: at(4, 10) },
      { clientId: clients[7].id, note: 'Send revised proposal for the upfront', dueAt: at(6, 10) },
      { clientId: clients[3].id, note: 'Chase purchase order for winter programme', dueAt: at(2, 9) },
    ],
  });

  await prisma.notification.createMany({
    data: [
      { orgId: org.id, userId: users['Amara Osei'].id, type: 'PAYMENT', title: 'Invoice INV-2026-0003 is partially paid', body: 'A $9,700 payment was recorded against the Aster & Co. wedding invoice.', createdAt: new Date(now.getTime() - 2 * 3600 * 1000) },
      { orgId: org.id, userId: users['Amara Osei'].id, type: 'BOOKING', title: 'Rooftop booking confirmed', body: 'Sable & Stone anniversary — Skyline Terrace.', entityType: 'booking', createdAt: new Date(now.getTime() - 26 * 3600 * 1000) },
      { orgId: org.id, userId: users['Amara Osei'].id, type: 'TASK', title: '3 tasks are due this week', body: 'Gala preparation checklist needs attention.', createdAt: new Date(now.getTime() - 3 * day) },
      { orgId: org.id, userId: users['Amara Osei'].id, type: 'EVENT', title: 'Lumen Charity Gala moved to In Preparation', body: 'Priya Nair updated the event status.', readAt: new Date(now.getTime() - 2 * day), createdAt: new Date(now.getTime() - 4 * day) },
    ],
  });

  await prisma.activityLog.createMany({
    data: [
      { orgId: org.id, userId: users['Priya Nair'].id, action: 'event.status.changed', entityType: 'event', entityId: createdEvents[1].id, summary: 'Event EVT-2026-0002 moved to IN_PREPARATION', createdAt: new Date(now.getTime() - 3 * 3600 * 1000) },
      { orgId: org.id, userId: users['Lena Fischer'].id, action: 'payment.recorded', entityType: 'payment', summary: 'Recorded payment of 9,700.00 (BANK_TRANSFER)', createdAt: new Date(now.getTime() - 5 * 3600 * 1000) },
      { orgId: org.id, userId: users['Marcus Bell'].id, action: 'booking.created', entityType: 'booking', summary: 'Created booking BKG-2026-0008 for Skyline Terrace', createdAt: new Date(now.getTime() - 26 * 3600 * 1000) },
      { orgId: org.id, userId: users['Jonah Reyes'].id, action: 'task.created', entityType: 'task', summary: 'Created task "Brief press list for Brightline reveal"', createdAt: new Date(now.getTime() - 2 * day) },
      { orgId: org.id, userId: users['Tomas Silva'].id, action: 'event.staff.assigned', entityType: 'event', summary: 'Assigned Tomas Silva as Production lead', createdAt: new Date(now.getTime() - 3 * day) },
    ],
  });

  console.info('[seed] Demo workspace created.');
  if (!isProduction) console.info('[seed] Sign in with demo@essenziat.dev / DemoPass1234');
}

main()
  .catch((error) => {
    console.error('[seed] failed', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
