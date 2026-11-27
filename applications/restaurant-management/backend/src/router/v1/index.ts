import { Router } from 'express';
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

  // Core Operations & POS
  router.use('/pos', posRouter());
  router.use('/orders', ordersRouter());
  router.use('/tables', tablesRouter());
  router.use('/reservations', reservationsRouter());
  router.use('/kitchen', kitchenRouter());
  router.use('/menus', menusRouter());
  router.use('/recipes', recipesRouter());

  // Inventory & Purchasing
  router.use('/inventory', inventoryRouter());
  router.use('/suppliers', suppliersRouter());
  router.use('/purchasing', purchasingRouter());

  // Finance & Business Management
  router.use('/taxes', taxesRouter());
  router.use('/expenses', expensesRouter());
  router.use('/customers', customersRouter());
  router.use('/loyalty', loyaltyRouter());
  router.use('/staff', staffRouter());
  router.use('/shifts', shiftsRouter());
  router.use('/reports', reportsRouter());

  // Organization, Platform & Admin
  router.use('/organizations', organizationsRouter());
  router.use('/branches', branchesRouter());
  router.use('/subscriptions', subscriptionsRouter());
  router.use('/platform', platformRouter());
  router.use('/notifications', notificationsRouter());
  router.use('/approvals', approvalsRouter());
  router.use('/users', usersRouter());
  router.use('/delivery', deliveryRouter());
  router.use('/printing', printingRouter());
  router.use('/files', filesRouter());
  router.use('/public', publicRouter());

  return router;
}
