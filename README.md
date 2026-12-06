# Commerce Management System

A full-stack, strictly typed **Commerce Management System** built with **React Router v7**, **TypeScript**, **Tailwind CSS v4**, **shadcn/ui**, **Zod v4**, **React Hook Form**, **MySQL (`mysql2`)**, **Drizzle ORM**, **bcrypt**, and **Vitest**.

---

## Core Modules

- **Authentication & Cookie Sessions**: Custom server-side login/logout using React Router v7 HTTP-only signed cookie sessions (`SameSite=Lax`, `Secure` in production) and `bcrypt` password hashing.
- **Role-Based Access Control (RBAC)**: Granular server-enforced permissions (`dashboard:view`, `products:read`, `products:write`, `products:delete`, `inventory:read`, `inventory:adjust`, `sales:read`, `sales:create`, `sales:discount`, `users:read`, `users:manage`, `roles:manage`, `reports:view`).
- **Executive Dashboard**: Total revenue, total sales, total active products, inventory units/valuation, low-stock alerts, 7-day sales trend, and recent transactions.
- **Product Management**: Full CRUD, category creation, search by name/SKU/description, filter by category and stock status, and image preview.
- **Inventory Management**: Live stock monitoring, transactional stock adjustments (`IN`, `OUT`, `ADJUSTMENT`), low-stock alert cards, and immutable movement audit logs.
- **Sales & POS Management**: Atomic transactional checkout (`db.transaction`) that verifies stock, computes authoritative totals on the server, enforces discount permissions, deducts inventory, logs `SALE` movements, and issues printable receipts (`/sales/:id`).
- **User & Role Management**: User CRUD, role assignment, and interactive role-permission matrix.
- **Reports & Analytics**: Daily, weekly, and monthly sales reports, product profitability performance, inventory cost vs. retail valuation, and revenue summaries.
- **About Commerce**: Business identity, description, tax ID, contact channels, and operating location.

---

## Tech Stack

- **Framework**: React Router v7 (Full-Stack SSR) + React 19 + TypeScript (Strict)
- **UI**: shadcn/ui (Radix UI primitives) + Tailwind CSS v4 + Lucide React Icons + Light/Dark mode
- **Forms & Validation**: Zod v4 + React Hook Form (`@hookform/resolvers`)
- **Database**: MySQL 8.0 + `mysql2` + Drizzle ORM
- **Auth**: Custom Auth + HTTP-only Cookie Sessions + `bcrypt`
- **Testing**: Vitest

---

## Installation & Setup

### 1. Install Dependencies

```bash
cd commerce-system
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and set your MySQL password and session secret:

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

### 3. Create MySQL Database & Push Schema

Create the MySQL database first:

```sql
CREATE DATABASE IF NOT EXISTS commerce_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Push the Drizzle schema to MySQL and seed starter roles, permissions, users, categories, and products:

```bash
npm run db:push
npm run db:seed
```

### Seeded Demo Accounts

| Role | Email | Password |
|---|---|---|
| **ADMIN** | `admin@commerce.local` | `Admin@1234` |
| **MANAGER** | `manager@commerce.local` | `Manager@1234` |
| **CASHIER** | `cashier@commerce.local` | `Cashier@1234` |

---

## Development, Testing & Production Commands

```bash
# Start development server
npm run dev

# Run React Router typegen & strict TypeScript typecheck
npm run typecheck

# Run Vitest backend test suite
npm test

# Build for production
npm run build

# Start production server
npm start
```
