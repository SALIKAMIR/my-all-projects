import { Router } from 'express';
import { requirePermission } from '../../middlewares/authorization.js';
import { authRouter } from './auth/index.js';
import { organizationsRouter } from './organizations/router.js';
import { branchesRouter } from './branches/router.js';
import { menusRouter } from './menus/index.js';
import { ordersRouter } from './orders/index.js';
import { kitchenRouter } from './kitchen/index.js';
import { inventoryRouter } from './inventory/index.js';
import { publicRouter } from './public/index.js';
import { subscriptionsRouter } from './subscriptions/index.js';
import { platformRouter } from './platform/index.js';
import { notificationsRouter } from './notifications/index.js';
import { approvalsRouter } from './approvals/index.js';
import { customersRouter } from './customers/index.js';
import { loyaltyRouter } from './loyalty/index.js';
import { reservationsRouter } from './reservations/index.js';
import { staffRouter } from './staff/index.js';
import { shiftsRouter } from './shifts/index.js';
import { expensesRouter } from './expenses/index.js';
import { reportsRouter } from './reports/index.js';
import { usersRouter } from './users/index.js';
import { deliveryRouter } from './delivery/index.js';
import { printingRouter } from './printing/router.js';
import { filesRouter } from './files/router.js';

// Dedicated New Modules
import { tablesRouter } from '../../modules/tables/index.js';
import { suppliersRouter } from '../../modules/suppliers/index.js';
import { purchasingRouter } from '../../modules/purchasing/index.js';
import { recipesRouter } from '../../modules/recipes/index.js';
import { taxesRouter } from '../../modules/taxes/index.js';
import { posRouter } from '../../modules/pos/index.js';

export function createV1Router(): Router {
  const router = Router();

  // Authentication (login/config are public; the rest require a session)
  router.use('/auth', authRouter());

  // Core Operations & POS
  router.use('/pos', requirePermission('pos.operate'), posRouter());
  router.use('/orders', requirePermission('orders.manage'), ordersRouter());
  router.use('/tables', requirePermission('tables.manage'), tablesRouter());
  router.use('/reservations', requirePermission('reservations.manage'), reservationsRouter());
  router.use('/kitchen', requirePermission('kitchen.operate'), kitchenRouter());
  router.use('/menus', requirePermission('menu.manage'), menusRouter());
  router.use('/recipes', requirePermission('menu.manage'), recipesRouter());

  // Inventory & Purchasing
  router.use('/inventory', requirePermission('inventory.manage'), inventoryRouter());
  router.use('/suppliers', requirePermission('purchasing.manage'), suppliersRouter());
  router.use('/purchasing', requirePermission('purchasing.manage'), purchasingRouter());

  // Finance & Business Management
  router.use('/taxes', requirePermission('finance.manage'), taxesRouter());
  router.use('/expenses', requirePermission('finance.manage'), expensesRouter());
  router.use('/customers', requirePermission('customers.manage'), customersRouter());
  router.use('/loyalty', requirePermission('customers.manage'), loyaltyRouter());
  router.use('/staff', requirePermission('staff.manage'), staffRouter());
  router.use('/shifts', requirePermission('shifts.manage'), shiftsRouter());
  router.use('/reports', requirePermission('reports.view'), reportsRouter());

  // Organization, Platform & Admin
  router.use('/organizations', requirePermission('settings.manage'), organizationsRouter());
  router.use('/branches', requirePermission('settings.manage'), branchesRouter());
  router.use('/subscriptions', requirePermission('settings.manage'), subscriptionsRouter());
  router.use('/platform', requirePermission('platform.manage'), platformRouter());
  router.use('/notifications', notificationsRouter());
  router.use('/approvals', requirePermission('approvals.manage'), approvalsRouter());
  router.use('/users', requirePermission('staff.manage'), usersRouter());
  router.use('/delivery', requirePermission('delivery.manage'), deliveryRouter());
  router.use('/printing', requirePermission('pos.operate'), printingRouter());
  router.use('/files', filesRouter());
  router.use('/public', publicRouter());

  return router;
}
