# Commerce Management System

A full-stack, strictly typed **Commerce Management System** featuring both a **Customer Website (Storefront)** and an **Admin Dashboard**, built with **React Router v7**, **TypeScript**, **Tailwind CSS v4**, **shadcn/ui**, **Zod v4**, **React Hook Form**, **MySQL (`mysql2`)**, **Drizzle ORM**, **bcrypt**, and **Vitest**.

---

## System Architecture

### A. Customer Website (Storefront)
- **Home Page (`/`)**: Hero showcase banner, service trust strip, Flash Deals, category quick links, and Hot Deals / Featured Products grid.
- **Products Catalog (`/shop`)**: Search by name/SKU, filter by category, sort by price/newest, and instant Add to Cart.
- **Product Details (`/shop/:id`)**: High-res photo, SKU & stock badge, quantity picker, Buy Now, and related recommendations.
- **Shopping Cart (`/cart`)**: Persistent cart with quantity controls, item removal, and subtotal calculation.
- **Checkout (`/checkout`)**: Atomic server-side transactional checkout (`db.transaction`) that validates stock, computes authoritative prices, deducts inventory, and issues an order receipt.
- **Customer Auth & Order History (`/register`, `/login`, `/orders`, `/orders/:id`)**: Secure customer registration/login with `bcrypt` + HTTP-only cookie sessions and printable order receipts.

### B. Admin Dashboard (`/admin`)
- **Executive Dashboard (`/admin`)**: KPI cards (`Total Revenue`, `Total Orders`, `Low Stock Items`, `Active Products`), Revenue Performance Bar Chart, Inventory Health Donut Chart, Needs Attention low-stock list, Top Selling Products, and Recent Orders.
- **Product & Category Management (`/admin/products`)**: Full CRUD, search/filter, pricing validation, and category management.
- **Inventory Management (`/admin/inventory`)**: Stock monitoring, transactional adjustments (`IN`, `OUT`, `ADJUSTMENT`), low-stock alerts, and immutable movement audit logs.
- **Orders & POS Management (`/admin/sales`, `/admin/sales/:id`)**: In-store POS checkout with RBAC discount enforcement, online order fulfillment status updates, and printable receipts.
- **Customer Management (`/admin/customers`)**: Registered storefront shoppers, order count, and lifetime spend.
- **Staff & RBAC Management (`/admin/users`)**: User CRUD, role assignment, and interactive role-permission matrix.
- **Reports & Analytics (`/admin/reports`)**: Daily, weekly, and monthly sales reports, product profitability, and inventory valuation.
- **About Commerce (`/admin/about`)**: Business profile, contact information, tax ID, and operating location.

---

## Installation & Setup

### 1. Install Dependencies
```bash
cd commerce-system
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and fill in your MySQL password:

```env
NODE_ENV=development
APP_URL=http://localhost:5173
SESSION_SECRET=change-this-to-a-long-random-32-char-secret-key

DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password_here
DB_NAME=commerce_db
```

### 3. Push Schema & Seed Database
```sql
CREATE DATABASE IF NOT EXISTS commerce_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

```bash
npm run db:push
npm run db:seed
```

### Seeded Demo Accounts

| Role | Email | Password | Portal |
|---|---|---|---|
| **ADMIN** | `admin@commerce.local` | `Admin@1234` | `/admin` |
| **MANAGER** | `manager@commerce.local` | `Manager@1234` | `/admin` |
| **CASHIER** | `cashier@commerce.local` | `Cashier@1234` | `/admin` |
| **CUSTOMER** | `customer@commerce.local` | `Customer@1234` | `/` |

---

## Commands

```bash
npm run dev         # Start development server (http://localhost:5173)
npm run typecheck   # React Router typegen + strict TypeScript check
npm test            # Run Vitest backend test suite
npm run build       # Build client + SSR production bundles
npm start           # Run production server
```
