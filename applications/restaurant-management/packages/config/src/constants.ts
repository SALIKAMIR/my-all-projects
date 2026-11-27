/**
 * ESSENZIAT shared constants.
 */

// API versioning
export const API_PREFIX = '/api/v1';

// Tenants / organizations
export const TENANT_ID_NAMESPACE = 'tz';
export const ORGANIZATION_ID_NAMESPACE = 'org';
export const BRANCH_ID_NAMESPACE = 'br';
export const USER_ID_NAMESPACE = 'us';
export const INVOICE_NUMBER_NAMESPACE = 'INV';

// Pagination defaults
export const DEFAULT_PAGE_SIZE = 25;
export const MAX_PAGE_SIZE = 500;

// India defaults
export const DEFAULT_CURRENCY = 'INR';
export const DEFAULT_CURRENCY_SYMBOL = '₹';
export const DEFAULT_TIMEZONE = 'Asia/Kolkata';
export const INDIAN_PHONE_REGEX = /^[6-9]\d{9}$/;

// Platform defaults
export const DEFAULT_TRIAL_DAYS = 7;
export const DEFAULT_MAX_BRANCHES = 5;
export const DEFAULT_MAX_STAFF = 50;
export const DEFAULT_MAX_ORDERS_PER_DAY = 5000;
export const DEFAULT_STORAGE_MB = 512;

// Order types
export const ORDER_TYPE_DINE_IN = 'dine_in';
export const ORDER_TYPE_TAKEAWAY = 'takeaway';
export const ORDER_TYPE_DELIVERY = 'delivery';
export const ORDER_TYPE_PICKUP = 'pickup';
export const ORDER_TYPE_Counter = 'counter';
export const ORDER_TYPE_ONLINE = 'online';
export const ORDER_TYPE_PHONE = 'phone';
export const ORDER_TYPE_INTEGRATION = 'integration';

// Order statuses
export const ORDER_STATUS_PENDING = 'pending';
export const ORDER_STATUS_CONFIRMED = 'confirmed';
export const ORDER_STATUS_PREPARING = 'preparing';
export const ORDER_STATUS_READY = 'ready';
export const ORDER_STATUS_OUT_FOR_DELIVERY = 'out_for_delivery';
export const ORDER_STATUS_DELIVERED = 'delivered';
export const ORDER_STATUS_COMPLETED = 'completed';
export const ORDER_STATUS_CANCELLED = 'cancelled';
export const ORDER_STATUS_REFUNDED = 'refunded';
export const ORDER_STATUS_VOIDED = 'voided';

// Payment statuses
export const PAYMENT_STATUS_PENDING = 'pending';
export const PAYMENT_STATUS_AUTHORIZED = 'authorized';
export const PAYMENT_STATUS_CAPTURED = 'captured';
export const PAYMENT_STATUS_FAILED = 'failed';
export const PAYMENT_STATUS_REFUNDED = 'refunded';
export const PAYMENT_STATUS_PARTIAL_REFUNDED = 'partial_refunded';

// Payment methods
export const PAYMENT_METHOD_CASH = 'cash';
export const PAYMENT_METHOD_UPI = 'upi';
export const PAYMENT_METHOD_CARD = 'card';
export const PAYMENT_METHOD_ONLINE = 'online';
export const PAYMENT_METHOD_WALLET = 'wallet';
export const PAYMENT_METHOD_SPLIT = 'split';

// Table statuses
export const TABLE_STATUS_AVAILABLE = 'available';
export const TABLE_STATUS_OCCUPIED = 'occupied';
export const TABLE_STATUS_RESERVED = 'reserved';
export const TABLE_STATUS_CLEANING = 'cleaning';
export const TABLE_STATUS_UNAVAILABLE = 'unavailable';

// Reservation statuses
export const RESERVATION_STATUS_PENDING = 'pending';
export const RESERVATION_STATUS_CONFIRMED = 'confirmed';
export const RESERVATION_STATUS_SEATED = 'seated';
export const RESERVATION_STATUS_COMPLETED = 'completed';
export const RESERVATION_STATUS_NO_SHOW = 'no_show';
export const RESERVATION_STATUS_CANCELLED = 'cancelled';

// Kitchen ticket statuses
export const KITCHEN_TICKET_STATUS_PENDING = 'pending';
export const KITCHEN_TICKET_STATUS_IN_PROGRESS = 'in_progress';
export const KITCHEN_TICKET_STATUS_READY = 'ready';
export const KITCHEN_TICKET_STATUS_COMPLETED = 'completed';
export const KITCHEN_TICKET_STATUS_CANCELLED = 'cancelled';

// Stock transaction types
export const STOCK_TXN_STOCK_IN = 'stock_in';
export const STOCK_TXN_STOCK_OUT = 'stock_out';
export const STOCK_TXN_ADJUSTMENT = 'adjustment';
export const STOCK_TXN_TRANSFER = 'transfer';
export const STOCK_TXN_WASTAGE = 'wastage';
export const STOCK_TXN_DAMAGE = 'damage';
export const STOCK_TXN_COUNT_ADJUSTMENT = 'count_adjustment';

// File storage
export const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024; // 10MB
export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
];

// Roles
export const PLATFORM_SUPER_ADMIN = 'platform_super_admin';
export const PLATFORM_SUPPORT_OPERATOR = 'platform_support_operator';
export const ORGANIZATION_OWNER = 'organization_owner';
export const CORPORATE_ADMINISTRATOR = 'corporate_administrator';
export const BRAND_ADMINISTRATOR = 'brand_administrator';
export const FRANCHISE_ADMINISTRATOR = 'franchise_administrator';
export const RESTAURANT_OWNER = 'restaurant_owner';
export const RESTAURANT_MANAGER = 'restaurant_manager';
export const OUTLET_MANAGER = 'outlet_manager';
export const OPERATIONS_MANAGER = 'operations_manager';
export const SHIFT_MANAGER = 'shift_manager';
export const CASHIER = 'cashier';
export const RECEPTIONIST_HOST = 'receptionist_host';
export const WAITER = 'waiter';
export const CHEF = 'chef';
export const KITCHEN_MANAGER = 'kitchen_manager';
export const KITCHEN_STAFF = 'kitchen_staff';
export const INVENTORY_MANAGER = 'inventory_manager';
export const PROCUREMENT_MANAGER = 'procurement_manager';
export const ACCOUNTANT = 'accountant';
export const FINANCE_MANAGER = 'finance_manager';
export const MARKETING_MANAGER = 'marketing_manager';
export const CUSTOMER_SUPPORT_OPERATOR = 'customer_support_operator';

// Permission actions
export const ACTION_VIEW = 'view';
export const ACTION_CREATE = 'create';
export const ACTION_EDIT = 'edit';
export const ACTION_DELETE = 'delete';
export const ACTION_APPROVE = 'approve';
export const ACTION_EXPORT = 'export';
export const ACTION_REFUND = 'refund';
export const ACTION_APPLY_DISCOUNT = 'apply_discount';
export const ACTION_ACCESS_FINANCIAL = 'access_financial';
export const ACTION_MANAGE_USERS = 'manage_users';
export const ACTION_MANAGE_SETTINGS = 'manage_settings';
export const ACTION_MANAGE_INTEGRATIONS = 'manage_integrations';

// Audit log action categories
export const AUDIT_ACTION_LOGIN = 'login';
export const AUDIT_ACTION_LOGOUT = 'logout';
export const AUDIT_ACTION_SESSION_REVOKE = 'session_revoke';
export const AUDIT_ACTION_USER_CREATE = 'user_create';
export const AUDIT_ACTION_USER_UPDATE = 'user_update';
export const AUDIT_ACTION_USER_DEACTIVATE = 'user_deactivate';
export const AUDIT_ACTION_ROLE_ASSIGN = 'role_assign';
export const AUDIT_ACTION_PERMISSION_CHANGE = 'permission_change';
export const AUDIT_ACTION_TENANT_SUSPEND = 'tenant_suspend';
export const AUDIT_ACTION_TENANT_REACTIVATE = 'tenant_reactivate';
export const AUDIT_ACTION_EXPORT = 'export';
export const AUDIT_ACTION_SUPPORT_ACCESS = 'support_access';

// Error codes
export const ERR_CODE_INVALID_INPUT = 'INVALID_INPUT';
export const ERR_CODE_UNAUTHORIZED = 'UNAUTHORIZED';
export const ERR_CODE_FORBIDDEN = 'FORBIDDEN';
export const ERR_CODE_NOT_FOUND = 'NOT_FOUND';
export const ERR_CODE_CONFLICT = 'CONFLICT';
export const ERR_CODE_TENANT_ISOLATION = 'TENANT_ISOLATION';
export const ERR_CODE_VALIDATION = 'VALIDATION';
export const ERR_CODE_IDEMPOTENCY = 'IDEMPOTENCY';
export const ERR_CODE_PAYMENT = 'PAYMENT';
export const ERR_CODE_OUT_OF_SCOPE = 'OUT_OF_SCOPE';
export const ERR_CODE_RATE_LIMITED = 'RATE_LIMITED';
export const ERR_CODE_INTERNAL = 'INTERNAL';

// Retry / queue defaults
export const DEFAULT_RETRY_ATTEMPTS = 3;
export const DEFAULT_RETRY_DELAY_MS = 5000;
export const QUEUE_NORMALIZE_LOCK_MS = 10000;

// Session / token defaults
export const SESSION_COOKIE_SECURE = false; // set true in production HTTPS
export const SESSION_COOKIE_SAME_SITE = 'lax';
export const DEFAULT_SESSION_MAX_AGE_SECONDS = 86400 * 7; // 7 days
export const DEFAUKT_REFRESH_MAX_AGE_SECONDS = 86400 * 30; // 30 days

// Webhook
export const WEBHOOK_MAX_RETRIES = 5;
export const WEBHOOK_BASE_DELAY_MS = 60000;

// Notifications
export const NOTIFICATION_QUEUE_NAMES = {
  EMAIL: 'notifications:email',
  SMS: 'notifications:sms',
  WHATSAPP: 'notifications:whatsapp',
  INTERNAL: 'notifications:internal',
};
