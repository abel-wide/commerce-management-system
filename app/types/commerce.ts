/**
 * Core domain types shared cleanly across server services, loaders, actions, and UI components.
 */

export const PERMISSION_CODES = [
  "dashboard:view",
  "products:read",
  "products:write",
  "products:delete",
  "inventory:read",
  "inventory:adjust",
  "sales:read",
  "sales:create",
  "sales:discount",
  "users:read",
  "users:manage",
  "roles:manage",
  "reports:view",
] as const;

export type PermissionCode = (typeof PERMISSION_CODES)[number];

export type PaymentMethod = "CASH" | "CARD" | "TRANSFER" | "MOBILE";

export type OrderChannel = "POS" | "ONLINE";

export type OrderStatus = "COMPLETED" | "PENDING" | "PROCESSING" | "SHIPPED";

export type InventoryMovementType = "IN" | "OUT" | "ADJUSTMENT" | "SALE";

export interface AuthenticatedUser {
  id: number;
  name: string;
  email: string;
  isActive: boolean;
  roles: string[];
  permissions: PermissionCode[];
}

export interface CategoryDTO {
  id: number;
  name: string;
  description: string | null;
  productCount: number;
  createdAt: string;
}

export interface ProductDTO {
  id: number;
  sku: string;
  name: string;
  description: string | null;
  categoryId: number;
  categoryName: string;
  purchasePrice: number;
  sellingPrice: number;
  quantity: number;
  lowStockThreshold: number;
  imageUrl: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryMovementDTO {
  id: number;
  productId: number;
  productName: string;
  productSku: string;
  userId: number;
  userName: string;
  saleId: number | null;
  movementType: InventoryMovementType;
  quantityChange: number;
  previousQuantity: number;
  newQuantity: number;
  reason: string;
  createdAt: string;
}

export interface SaleItemDTO {
  id: number;
  saleId: number;
  productId: number;
  productNameSnapshot: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface SaleDTO {
  id: number;
  receiptNumber: string;
  cashierId: number;
  cashierName: string;
  customerId: number | null;
  customerName: string;
  orderChannel: OrderChannel;
  orderStatus: OrderStatus;
  shippingAddress: string | null;
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  notes: string | null;
  createdAt: string;
  items?: SaleItemDTO[];
}

export interface RoleSummaryDTO {
  id: number;
  name: string;
  description: string | null;
  permissions: PermissionCode[];
}

export interface PermissionDTO {
  id: number;
  code: PermissionCode;
  module: string;
  description: string | null;
}

export interface UserDTO {
  id: number;
  name: string;
  email: string;
  isActive: boolean;
  roles: RoleSummaryDTO[];
  createdAt: string;
}

export interface CustomerSummaryDTO {
  id: number;
  name: string;
  email: string;
  isActive: boolean;
  ordersCount: number;
  totalSpent: number;
  lastOrderAt: string | null;
  createdAt: string;
}

export interface DashboardMetrics {
  totalProducts: number;
  totalSales: number;
  totalRevenue: number;
  totalInventoryUnits: number;
  totalInventoryValue: number;
  lowStockCount: number;
  inStockCount: number;
  outOfStockCount: number;
  lowStockProducts: ProductDTO[];
  recentSales: SaleDTO[];
  dailySalesTrend: Array<{
    date: string;
    salesCount: number;
    revenue: number;
  }>;
  monthlyRevenueTrend: Array<{
    month: string;
    salesCount: number;
    revenue: number;
  }>;
  topSellingProducts: Array<{
    productId: number;
    name: string;
    sku: string;
    unitsSold: number;
    revenue: number;
  }>;
}

export interface SalesPeriodRow {
  period: string;
  salesCount: number;
  subtotal: number;
  discountAmount: number;
  revenue: number;
}

export interface ProductPerformanceRow {
  productId: number;
  sku: string;
  name: string;
  categoryName: string;
  unitsSold: number;
  revenue: number;
  estimatedCost: number;
  estimatedProfit: number;
  currentStock: number;
}

export interface InventoryReportSummary {
  totalSkus: number;
  totalUnits: number;
  totalCostValuation: number;
  totalRetailValuation: number;
  lowStockCount: number;
  outOfStockCount: number;
  items: ProductDTO[];
}

export interface BusinessProfile {
  name: string;
  tagline: string;
  description: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  operatingHours: string;
  taxId: string;
  currency: string;
}
