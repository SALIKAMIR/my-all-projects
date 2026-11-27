export type Role =
  | 'OWNER'
  | 'ADMIN'
  | 'EVENT_MANAGER'
  | 'VENUE_MANAGER'
  | 'FINANCE_MANAGER'
  | 'OPERATIONS_STAFF'
  | 'VIEWER';

export type EventStatus =
  | 'INQUIRY'
  | 'PLANNING'
  | 'QUOTATION_SENT'
  | 'CONFIRMED'
  | 'IN_PREPARATION'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';

export type BookingStatus = 'INQUIRY' | 'TENTATIVE' | 'PENDING_APPROVAL' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';
export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'COMPLETED';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type VenueStatus = 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE' | 'ARCHIVED';
export type InvoiceStatus = 'DRAFT' | 'SENT' | 'PARTIAL' | 'PAID' | 'OVERDUE' | 'VOID';

export type Organization = {
  id: string;
  name: string;
  slug: string;
  legalName?: string | null;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
  addressLine?: string | null;
  city?: string | null;
  country?: string | null;
  logoUrl?: string | null;
  currency: string;
  currencySymbol: string;
  taxRate: string | number;
  taxLabel: string;
  timezone: string;
  dateFormat: string;
  fiscalYearStart: number;
};

export type User = {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  jobTitle?: string | null;
  avatarUrl?: string | null;
  createdAt?: string;
  lastLoginAt?: string | null;
};

export type Session = {
  authenticated: boolean;
  csrfToken?: string;
  user?: User;
  organizations?: { id: string; name: string; slug: string; role: Role }[];
  activeOrganizationId?: string;
  role?: Role;
  permissions?: string[];
  organization?: Organization | null;
};

export type Paginated<T> = {
  items: T[];
  total: number;
  page?: number;
  pageSize?: number;
};

export type Venue = {
  id: string;
  name: string;
  venueType: string;
  description?: string | null;
  addressLine?: string | null;
  city?: string | null;
  country?: string | null;
  capacity: number;
  indoorOutdoor: string;
  pricePerDay: string | number;
  status: VenueStatus;
  maintenanceNote?: string | null;
  contactName?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  imageUrl?: string | null;
  facilities: string[];
  amenities: string[];
  notes?: string | null;
  createdAt: string;
  _count?: { bookings: number; events: number };
};

export type Client = {
  id: string;
  name: string;
  company?: string | null;
  email?: string | null;
  phone?: string | null;
  category: string;
  addressLine?: string | null;
  city?: string | null;
  country?: string | null;
  website?: string | null;
  notes?: string | null;
  createdAt: string;
  totalBusiness?: number;
  invoiced?: number;
  _count?: { events: number; bookings: number };
  events?: { title: string; startAt: string }[];
};

export type EventRecord = {
  id: string;
  code: string;
  title: string;
  description?: string | null;
  category: string;
  status: EventStatus;
  priority: Priority;
  startAt: string;
  endAt: string;
  setupAt?: string | null;
  expectedGuests: number;
  budget: string | number;
  venueId?: string | null;
  clientId?: string | null;
  managerId?: string | null;
  packageId?: string | null;
  notes?: string | null;
  createdAt: string;
  venue?: Venue | null;
  client?: Client | null;
  manager?: { id: string; name: string } | null;
  _count?: { tasks: number; bookings: number };
  tasks?: Task[];
  bookings?: Booking[];
  timeline?: TimelineItem[];
  staff?: StaffAssignment[];
  vendors?: VendorAssignment[];
  documents?: DocumentRecord[];
  payments?: Payment[];
  expenses?: Expense[];
  invoices?: Invoice[];
  package?: { id: string; name: string; items: unknown[] } | null;
};

export type Booking = {
  id: string;
  reference: string;
  venueId: string;
  clientId: string;
  eventId?: string | null;
  startAt: string;
  endAt: string;
  guestCount: number;
  amount: string | number;
  advancePaid: string | number;
  status: BookingStatus;
  notes?: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  confirmedAt?: string | null;
  venue?: { id: string; name: string; capacity: number } | null;
  client?: { id: string; name: string; company?: string | null } | null;
  event?: { id: string; title: string; code?: string } | null;
  payments?: Payment[];
  createdAt: string;
};

export type Vendor = {
  id: string;
  name: string;
  category: string;
  contactName?: string | null;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
  addressLine?: string | null;
  city?: string | null;
  pricingNotes?: string | null;
  rating: number;
  status: string;
  services: string[];
  notes?: string | null;
  totalSpend?: number;
  _count?: { assignments: number };
};

export type Service = {
  id: string;
  name: string;
  category: string;
  description?: string | null;
  unitPrice: string | number;
  unit: string;
  taxRate: string | number;
  active: boolean;
};

export type PackageItem = {
  id?: string;
  label: string;
  quantity: number;
  unitPrice: string | number;
  serviceId?: string | null;
  service?: { id: string; name: string } | null;
};

export type Package = {
  id: string;
  name: string;
  description?: string | null;
  price: string | number;
  taxRate: string | number;
  active: boolean;
  items: PackageItem[];
  _count?: { events: number };
};

export type Task = {
  id: string;
  title: string;
  description?: string | null;
  status: TaskStatus;
  priority: Priority;
  dueAt?: string | null;
  eventId?: string | null;
  assigneeId?: string | null;
  assignee?: { id: string; name: string } | null;
  event?: { id: string; code?: string; title: string } | null;
  comments?: TaskComment[];
  _count?: { comments: number };
  completedAt?: string | null;
  createdAt: string;
};

export type TaskComment = {
  id: string;
  body: string;
  createdAt: string;
  user: { id: string; name: string };
};

export type Payment = {
  id: string;
  amount: string | number;
  method: string;
  paidAt: string;
  reference?: string | null;
  note?: string | null;
  eventId?: string | null;
  bookingId?: string | null;
  invoiceId?: string | null;
  event?: { id: string; code: string; title: string } | null;
  booking?: { id: string; reference: string; client?: { name: string } | null } | null;
  invoice?: { id: string; number: string; client?: { name: string } | null } | null;
};

export type Expense = {
  id: string;
  description: string;
  category: string;
  amount: string | number;
  incurredAt: string;
  method: string;
  reference?: string | null;
  eventId?: string | null;
  vendorId?: string | null;
  venueId?: string | null;
  event?: { id: string; code: string; title: string } | null;
  vendor?: { id: string; name: string } | null;
  venue?: { id: string; name: string } | null;
};

export type Invoice = {
  id: string;
  number: string;
  clientId: string;
  eventId?: string | null;
  issueDate: string;
  dueDate: string;
  subtotal: string | number;
  taxRate: string | number;
  taxAmount: string | number;
  total: string | number;
  status: string;
  notes?: string | null;
  paid?: number;
  balance?: number;
  client?: Client | null;
  event?: { id: string; code: string; title: string } | null;
  items?: { id: string; description: string; quantity: string | number; unitPrice: string | number; amount: string | number }[];
  payments?: Payment[];
};

export type DocumentRecord = {
  id: string;
  name: string;
  originalName: string;
  mimeType: string;
  size: number;
  category: string;
  entityType: string;
  entityId?: string | null;
  createdAt: string;
  uploadedBy?: { id: string; name: string } | null;
};

export type TimelineItem = {
  id: string;
  eventId?: string | null;
  title: string;
  kind: string;
  startAt: string;
  endAt?: string | null;
  location?: string | null;
  notes?: string | null;
};

export type StaffAssignment = {
  id: string;
  role: string;
  notes?: string | null;
  userId: string;
  user: { id: string; name: string; email?: string; jobTitle?: string | null };
};

export type VendorAssignment = {
  id: string;
  vendorId: string;
  service?: string | null;
  amount: string | number;
  status: string;
  vendor: { id: string; name: string; category: string };
};

export type TeamMember = {
  id: string;
  userId: string;
  role: Role;
  status: string;
  openTasks: number;
  activeEvents: number;
  createdAt: string;
  user: User;
};

export type NotificationRecord = {
  id: string;
  type: string;
  title: string;
  body?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  readAt?: string | null;
  createdAt: string;
};

export type ActivityRecord = {
  id: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  createdAt: string;
  user?: { id?: string; name: string; email?: string } | null;
};
