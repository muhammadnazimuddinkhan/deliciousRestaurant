import type { PrismaClient } from "@prisma/client";
import { ROLES, resolveSession, requireRole, destroySession, type Role } from "../lib/auth";
import * as menu from "../services/menu.service";
import * as inv from "../services/inventory.service";
import * as ord from "../services/order.service";
import * as pay from "../services/payment.service";
import * as drawerSvc from "../services/drawer.service";
import * as rep from "../services/report.service";
import * as users from "../services/user.service";
import * as auditSvc from "../services/audit.service";
import * as backupSvc from "../services/backup.service";
import * as settingsSvc from "../services/settings.service";

export interface RpcActor {
  userId: number;
  username: string;
  role: Role;
}
export interface RpcCtx {
  prisma: PrismaClient;
  dataDir: string;
}

interface Def {
  roles: Role[] | null;
  description: string;
  handler: (ctx: RpcCtx, payload: any, actor: RpcActor | null) => Promise<unknown>;
}

const ALL: Role[] = [...ROLES];
const MGR_ADMIN: Role[] = ["ADMIN", "MANAGER"];
const CASHIER_PLUS: Role[] = ["ADMIN", "MANAGER", "CASHIER"];

export const registry: Record<string, Def> = {
  "auth.status": {
    roles: null,
    description: "Returns whether setup is needed and current session",
    handler: async (ctx, _p, actor) => ({
      needsSetup: (await users.userCount(ctx.prisma)) === 0,
      me: actor,
    }),
  },
  "auth.setupFirstAdmin": {
    roles: null,
    description: "Create the first administrator when no users exist",
    handler: async (ctx, p) =>
      users.registerFirstAdmin(ctx.prisma, String(p.username), String(p.password)),
  },
  "auth.login": {
    roles: null,
    description: "Authenticate and receive a session token",
    handler: async (ctx, p) => users.login(ctx.prisma, String(p.username), String(p.password)),
  },
  "auth.logout": {
    roles: null,
    description: "Destroy the current session token",
    handler: async (_ctx, p) => {
      destroySession(p?.token);
      return { ok: true };
    },
  },
  "menu.category.create": {
    roles: MGR_ADMIN,
    description: "Create category",
    handler: (c, p) => menu.createCategory(c.prisma, p),
  },
  "menu.category.update": {
    roles: MGR_ADMIN,
    description: "Update category",
    handler: (c, p) => menu.updateCategory(c.prisma, Number(p.id), p),
  },
  "menu.list": {
    roles: ALL,
    description: "List categories with active items",
    handler: (c) => menu.listCategories(c.prisma),
  },
  "menu.item.create": {
    roles: MGR_ADMIN,
    description: "Create menu item",
    handler: (c, p) => menu.createMenuItem(c.prisma, p),
  },
  "menu.item.update": {
    roles: MGR_ADMIN,
    description: "Update menu item",
    handler: (c, p) => menu.updateMenuItem(c.prisma, Number(p.id), p),
  },
  "menu.item.availability": {
    roles: MGR_ADMIN,
    description: "Toggle availability",
    handler: (c, p) => menu.setAvailability(c.prisma, Number(p.id), Boolean(p.isAvailable)),
  },
  "menu.item.deactivate": {
    roles: MGR_ADMIN,
    description: "Deactivate or delete item",
    handler: (c, p) => menu.deactivateMenuItem(c.prisma, Number(p.id)),
  },

  "inventory.item.create": {
    roles: ["ADMIN", "MANAGER", "INVENTORY"],
    description: "Create inventory item",
    handler: (c, p) => inv.createInventoryItem(c.prisma, p),
  },
  "inventory.list": {
    roles: ALL,
    description: "List inventory items",
    handler: (c) => inv.listInventory(c.prisma),
  },
  "inventory.adjust": {
    roles: ["ADMIN", "MANAGER", "INVENTORY"],
    description: "Adjust stock with ledger entry",
    handler: (c, p, a) => inv.adjustStock(c.prisma, { ...p, userId: a?.userId }),
  },
  "inventory.history": {
    roles: ["ADMIN", "MANAGER", "INVENTORY"],
    description: "Movement history",
    handler: (c, p) =>
      inv.movementHistory(c.prisma, Number(p.inventoryItemId), p.limit ? Number(p.limit) : 50),
  },
  "inventory.lowStock": {
    roles: ALL,
    description: "Items at or below threshold",
    handler: (c) => inv.lowStockItems(c.prisma),
  },
  "inventory.recipe.link": {
    roles: MGR_ADMIN,
    description: "Link ingredient to menu item",
    handler: (c, p) =>
      inv.linkRecipe(
        c.prisma,
        Number(p.menuItemId),
        Number(p.inventoryItemId),
        Number(p.quantityPerUnit),
      ),
  },

  "order.create": {
    roles: CASHIER_PLUS,
    description: "Start draft order",
    handler: (c) => ord.createOrder(c.prisma),
  },
  "order.get": {
    roles: ALL,
    description: "Fetch order with items and payments",
    handler: (c, p) => ord.getOrder(c.prisma, Number(p.orderId)),
  },
  "order.addItem": {
    roles: CASHIER_PLUS,
    description: "Add menu item line",
    handler: (c, p, a) =>
      ord.addItem(c.prisma, Number(p.orderId), Number(p.menuItemId), Number(p.quantity), {
        userId: a?.userId,
        expectedUpdatedAt: p.expectedUpdatedAt as string | undefined,
      }),
  },
  "order.removeItem": {
    roles: CASHIER_PLUS,
    description: "Remove line from draft",
    handler: (c, p, a) =>
      ord.removeItem(c.prisma, Number(p.orderId), Number(p.orderItemId), {
        userId: a?.userId,
        expectedUpdatedAt: p.expectedUpdatedAt as string | undefined,
      }),
  },
  "order.setDiscountTax": {
    roles: CASHIER_PLUS,
    description: "Apply discount/tax (discount manager-only)",
    handler: (c, p, a) =>
      ord.setDiscountAndTax(c.prisma, Number(p.orderId), p, { userId: a!.userId, role: a!.role }),
  },
  "order.confirm": {
    roles: CASHIER_PLUS,
    description: "Confirm order into kitchen queue",
    handler: (c, p) => ord.confirmOrder(c.prisma, Number(p.orderId)),
  },
  "order.cancel": {
    roles: CASHIER_PLUS,
    description: "Cancel unpaid order",
    handler: (c, p, a) => ord.cancelOrder(c.prisma, Number(p.orderId), { userId: a!.userId }),
  },
  "kitchen.board": {
    roles: ALL,
    description: "Active kitchen queue",
    handler: (c) => ord.kitchenBoard(c.prisma),
  },
  "kitchen.advance": {
    roles: ["ADMIN", "MANAGER", "KITCHEN"],
    description: "Advance kitchen status",
    handler: (c, p) => ord.advanceKitchen(c.prisma, Number(p.orderId), p.to),
  },
  "order.listDay": {
    roles: ALL,
    description: "All of today's orders with items and payments",
    handler: (c) => ord.listTodayOrders(c.prisma),
  },
  "order.setCustomerInfo": {
    roles: CASHIER_PLUS,
    description: "Set or clear customer/table labels on an editable order",
    handler: (c, p, a) =>
      ord.setCustomerInfo(
        c.prisma,
        Number(p.orderId),
        { customerName: p.customerName, tableLabel: p.tableLabel },
        { userId: a!.userId, expectedUpdatedAt: p.expectedUpdatedAt as string | undefined },
      ),
  },
  "order.setQuantity": {
    roles: CASHIER_PLUS,
    description: "Change a line item quantity on an editable order",
    handler: (c, p, a) =>
      ord.setQuantity(c.prisma, Number(p.orderId), Number(p.orderItemId), Number(p.quantity), {
        userId: a?.userId,
        expectedUpdatedAt: p.expectedUpdatedAt as string | undefined,
      }),
  },

  "payment.pay": {
    roles: CASHIER_PLUS,
    description: "Take payment(s)",
    handler: (c, p, a) =>
      pay.payOrder(c.prisma, Number(p.orderId), p.tenders, { userId: a!.userId }),
  },
  "payment.refund": {
    roles: MGR_ADMIN,
    description: "Refund paid order",
    handler: (c, p, a) =>
      pay.refundOrder(c.prisma, Number(p.orderId), String(p.reason), {
        userId: a!.userId,
        role: a!.role,
      }),
  },

  "drawer.open": {
    roles: CASHIER_PLUS,
    description: "Open drawer session",
    handler: (c, p, a) => drawerSvc.openDrawer(c.prisma, Number(p.openingFloatCents), a!.userId),
  },
  "drawer.current": {
    roles: ALL,
    description: "Open session with expected cash",
    handler: (c) => drawerSvc.currentDrawer(c.prisma),
  },
  "drawer.close": {
    roles: MGR_ADMIN,
    description: "Close with counted cash",
    handler: (c, p, a) =>
      drawerSvc.closeDrawer(c.prisma, Number(p.countedCashCents), a!.userId, a!.role),
  },
  "drawer.history": {
    roles: MGR_ADMIN,
    description: "Session history",
    handler: (c) => drawerSvc.drawerHistory(c.prisma),
  },

  "report.salesSummary": {
    roles: MGR_ADMIN,
    description: "Sales totals in range",
    handler: (c, p) => rep.salesSummary(c.prisma, p ?? {}),
  },
  "report.topItems": {
    roles: MGR_ADMIN,
    description: "Top sellers",
    handler: (c, p) => rep.topItems(c.prisma, p ?? {}),
  },
  "report.categorySales": {
    roles: MGR_ADMIN,
    description: "Revenue by category",
    handler: (c, p) => rep.categorySales(c.prisma, p ?? {}),
  },
  "report.paymentMix": {
    roles: MGR_ADMIN,
    description: "Payment methods vs status",
    handler: (c, p) => rep.paymentMix(c.prisma, p ?? {}),
  },
  "report.refundsCancellations": {
    roles: MGR_ADMIN,
    description: "Cancelled/refund stats",
    handler: (c, p) => rep.cancellationsAndRefunds(c.prisma, p ?? {}),
  },
  "report.recentOrders": {
    roles: MGR_ADMIN,
    description: "Newest orders (read-only listing for dashboard)",
    handler: (c, p) => rep.recentOrders(c.prisma, Number(p?.limit) || 10),
  },

  "settings.getProfile": {
    roles: ALL,
    description: "Restaurant profile for receipts and branding",
    handler: (c) => settingsSvc.getRestaurantProfile(c.prisma),
  },
  "settings.updateRestaurantProfile": {
    roles: MGR_ADMIN,
    description: "Update restaurant identity shown on receipts",
    handler: (c, p) => settingsSvc.updateRestaurantProfile(c.prisma, p),
  },

  "user.create": {
    roles: ["ADMIN"],
    description: "Create staff user",
    handler: (c, p, a) => users.createUser(c.prisma, { userId: a!.userId }, p),
  },
  "user.list": {
    roles: ["ADMIN"],
    description: "List users",
    handler: (c) => users.listUsers(c.prisma),
  },
  "user.setActive": {
    roles: ["ADMIN"],
    description: "Enable/disable user",
    handler: (c, p, a) =>
      users.setActive(c.prisma, { userId: a!.userId }, Number(p.userId), Boolean(p.isActive)),
  },

  "audit.list": {
    roles: ["ADMIN"],
    description: "Recent audit events",
    handler: (c, p) => auditSvc.listAudit(c.prisma, p?.limit ? Number(p.limit) : 100),
  },

  "system.backup": {
    roles: MGR_ADMIN,
    description: "Snapshot database via VACUUM INTO",
    handler: (c) => backupSvc.createBackup(c.prisma, c.dataDir),
  },
  "system.backups": {
    roles: MGR_ADMIN,
    description: "List backups",
    handler: async (c) => backupSvc.listBackups(c.dataDir),
  },
};

export function manifest() {
  return Object.entries(registry).map(([name, d]) => ({
    name,
    roles: d.roles ?? "public",
    description: d.description,
  }));
}

export class RpcError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function dispatch(
  ctx: RpcCtx,
  name: string,
  payload: Record<string, unknown> = {},
  token?: string,
): Promise<unknown> {
  const def = registry[name];
  if (!def) throw new RpcError(404, `Unknown operation: ${name}`);
  const actor = resolveSession(token ?? (payload?.token as string | undefined) ?? undefined);
  if (def.roles !== null) requireRole(actor, def.roles);
  return def.handler(ctx, payload ?? {}, actor);
}
