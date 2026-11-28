-- GrabNext D1 Performance & Scaling Migration (100% Idempotent)
-- Safe to run multiple times on existing production D1 (`my-ecommerce-db`).
-- Command:
--   npx wrangler d1 execute my-ecommerce-db --remote --file=migration-optimizations.sql

-- =============================================
-- 1. COMPOSITE & EXPRESSION INDEXES
-- =============================================

-- Users: expression index for case-insensitive email lookups (login, guest-register, password reset, recovery)
CREATE INDEX IF NOT EXISTS idx_users_lower_email ON users(LOWER(email));
CREATE INDEX IF NOT EXISTS idx_users_createdAt ON users(createdAt DESC);

-- Products: covering/composite indexes for storefront listing and slug lookup
CREATE INDEX IF NOT EXISTS idx_products_active_order ON products(isActive, displayOrder, createdAt DESC);
CREATE INDEX IF NOT EXISTS idx_products_slug ON products(slug);

-- Reviews: covering index for GROUP BY productId rating aggregation
CREATE INDEX IF NOT EXISTS idx_reviews_product_rating ON reviews(productId, rating);

-- Orders: pagination, status filtering, revenue aggregation, and paymentId lookup
CREATE INDEX IF NOT EXISTS idx_orders_createdAt ON orders(createdAt DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status_createdAt ON orders(status, createdAt DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status_amount ON orders(status, totalAmount);
CREATE INDEX IF NOT EXISTS idx_orders_paymentId ON orders(paymentId);

-- Pixels: ensure table exists, then index active + primary sort order
CREATE TABLE IF NOT EXISTS pixels (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  pixelId TEXT,
  scriptCode TEXT,
  placement TEXT DEFAULT 'head',
  triggerPage TEXT DEFAULT 'all',
  testEventCode TEXT,
  description TEXT,
  isActive INTEGER DEFAULT 1,
  isPrimary INTEGER DEFAULT 0,
  createdAt INTEGER,
  updatedAt INTEGER
);
CREATE INDEX IF NOT EXISTS idx_pixels_active_primary ON pixels(isActive, isPrimary DESC, createdAt ASC);

-- =============================================
-- 2. O(1) STATS SUMMARY TABLE + TRIGGERS
--    Eliminates full-table COUNT(*)/SUM(...) scans for admin dashboard & pagination
-- =============================================

CREATE TABLE IF NOT EXISTS stats_summary (
  id TEXT PRIMARY KEY,
  totalOrders INTEGER NOT NULL DEFAULT 0,
  totalRevenue REAL NOT NULL DEFAULT 0,
  pendingOrders INTEGER NOT NULL DEFAULT 0,
  completedOrders INTEGER NOT NULL DEFAULT 0,
  totalUsers INTEGER NOT NULL DEFAULT 0,
  adminUsers INTEGER NOT NULL DEFAULT 0,
  guestUsers INTEGER NOT NULL DEFAULT 0,
  registeredUsers INTEGER NOT NULL DEFAULT 0,
  activeProducts INTEGER NOT NULL DEFAULT 0,
  updatedAt INTEGER NOT NULL DEFAULT 0
);

-- Backfill current totals accurately from existing rows
INSERT OR REPLACE INTO stats_summary (
  id,
  totalOrders,
  totalRevenue,
  pendingOrders,
  completedOrders,
  totalUsers,
  adminUsers,
  guestUsers,
  registeredUsers,
  activeProducts,
  updatedAt
)
SELECT
  'global',
  COALESCE((SELECT COUNT(*) FROM orders), 0),
  COALESCE((SELECT SUM(CASE WHEN status IN ('paid', 'completed') THEN COALESCE(totalAmount, 0) ELSE 0 END) FROM orders), 0),
  COALESCE((SELECT SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) FROM orders), 0),
  COALESCE((SELECT SUM(CASE WHEN status IN ('paid', 'completed') THEN 1 ELSE 0 END) FROM orders), 0),
  COALESCE((SELECT COUNT(*) FROM users), 0),
  COALESCE((SELECT SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) FROM users), 0),
  COALESCE((SELECT SUM(CASE WHEN COALESCE(isGuest, 0) IN (1, '1') THEN 1 ELSE 0 END) FROM users), 0),
  COALESCE((SELECT SUM(CASE WHEN COALESCE(isGuest, 0) NOT IN (1, '1') THEN 1 ELSE 0 END) FROM users), 0),
  COALESCE((SELECT COUNT(*) FROM products WHERE isActive = 1), 0),
  CAST(strftime('%s', 'now') AS INTEGER) * 1000;

-- Orders triggers
CREATE TRIGGER IF NOT EXISTS trg_stats_orders_insert
AFTER INSERT ON orders
BEGIN
  UPDATE stats_summary SET
    totalOrders = totalOrders + 1,
    totalRevenue = totalRevenue + CASE WHEN NEW.status IN ('paid', 'completed') THEN COALESCE(NEW.totalAmount, 0) ELSE 0 END,
    pendingOrders = pendingOrders + CASE WHEN NEW.status = 'pending' THEN 1 ELSE 0 END,
    completedOrders = completedOrders + CASE WHEN NEW.status IN ('paid', 'completed') THEN 1 ELSE 0 END,
    updatedAt = CAST(strftime('%s', 'now') AS INTEGER) * 1000
  WHERE id = 'global';
END;

CREATE TRIGGER IF NOT EXISTS trg_stats_orders_update
AFTER UPDATE OF status, totalAmount ON orders
BEGIN
  UPDATE stats_summary SET
    totalRevenue = totalRevenue
      - CASE WHEN OLD.status IN ('paid', 'completed') THEN COALESCE(OLD.totalAmount, 0) ELSE 0 END
      + CASE WHEN NEW.status IN ('paid', 'completed') THEN COALESCE(NEW.totalAmount, 0) ELSE 0 END,
    pendingOrders = MAX(0, pendingOrders
      - CASE WHEN OLD.status = 'pending' THEN 1 ELSE 0 END
      + CASE WHEN NEW.status = 'pending' THEN 1 ELSE 0 END),
    completedOrders = MAX(0, completedOrders
      - CASE WHEN OLD.status IN ('paid', 'completed') THEN 1 ELSE 0 END
      + CASE WHEN NEW.status IN ('paid', 'completed') THEN 1 ELSE 0 END),
    updatedAt = CAST(strftime('%s', 'now') AS INTEGER) * 1000
  WHERE id = 'global';
END;

CREATE TRIGGER IF NOT EXISTS trg_stats_orders_delete
AFTER DELETE ON orders
BEGIN
  UPDATE stats_summary SET
    totalOrders = MAX(0, totalOrders - 1),
    totalRevenue = MAX(0, totalRevenue - CASE WHEN OLD.status IN ('paid', 'completed') THEN COALESCE(OLD.totalAmount, 0) ELSE 0 END),
    pendingOrders = MAX(0, pendingOrders - CASE WHEN OLD.status = 'pending' THEN 1 ELSE 0 END),
    completedOrders = MAX(0, completedOrders - CASE WHEN OLD.status IN ('paid', 'completed') THEN 1 ELSE 0 END),
    updatedAt = CAST(strftime('%s', 'now') AS INTEGER) * 1000
  WHERE id = 'global';
END;

-- Users triggers
CREATE TRIGGER IF NOT EXISTS trg_stats_users_insert
AFTER INSERT ON users
BEGIN
  UPDATE stats_summary SET
    totalUsers = totalUsers + 1,
    adminUsers = adminUsers + CASE WHEN NEW.role = 'admin' THEN 1 ELSE 0 END,
    guestUsers = guestUsers + CASE WHEN COALESCE(NEW.isGuest, 0) IN (1, '1') THEN 1 ELSE 0 END,
    registeredUsers = registeredUsers + CASE WHEN COALESCE(NEW.isGuest, 0) NOT IN (1, '1') THEN 1 ELSE 0 END,
    updatedAt = CAST(strftime('%s', 'now') AS INTEGER) * 1000
  WHERE id = 'global';
END;

CREATE TRIGGER IF NOT EXISTS trg_stats_users_update
AFTER UPDATE OF role, isGuest ON users
BEGIN
  UPDATE stats_summary SET
    adminUsers = MAX(0, adminUsers
      - CASE WHEN OLD.role = 'admin' THEN 1 ELSE 0 END
      + CASE WHEN NEW.role = 'admin' THEN 1 ELSE 0 END),
    guestUsers = MAX(0, guestUsers
      - CASE WHEN COALESCE(OLD.isGuest, 0) IN (1, '1') THEN 1 ELSE 0 END
      + CASE WHEN COALESCE(NEW.isGuest, 0) IN (1, '1') THEN 1 ELSE 0 END),
    registeredUsers = MAX(0, registeredUsers
      - CASE WHEN COALESCE(OLD.isGuest, 0) NOT IN (1, '1') THEN 1 ELSE 0 END
      + CASE WHEN COALESCE(NEW.isGuest, 0) NOT IN (1, '1') THEN 1 ELSE 0 END),
    updatedAt = CAST(strftime('%s', 'now') AS INTEGER) * 1000
  WHERE id = 'global';
END;

CREATE TRIGGER IF NOT EXISTS trg_stats_users_delete
AFTER DELETE ON users
BEGIN
  UPDATE stats_summary SET
    totalUsers = MAX(0, totalUsers - 1),
    adminUsers = MAX(0, adminUsers - CASE WHEN OLD.role = 'admin' THEN 1 ELSE 0 END),
    guestUsers = MAX(0, guestUsers - CASE WHEN COALESCE(OLD.isGuest, 0) IN (1, '1') THEN 1 ELSE 0 END),
    registeredUsers = MAX(0, registeredUsers - CASE WHEN COALESCE(OLD.isGuest, 0) NOT IN (1, '1') THEN 1 ELSE 0 END),
    updatedAt = CAST(strftime('%s', 'now') AS INTEGER) * 1000
  WHERE id = 'global';
END;

-- Products triggers
CREATE TRIGGER IF NOT EXISTS trg_stats_products_insert
AFTER INSERT ON products
BEGIN
  UPDATE stats_summary SET
    activeProducts = activeProducts + CASE WHEN COALESCE(NEW.isActive, 0) = 1 THEN 1 ELSE 0 END,
    updatedAt = CAST(strftime('%s', 'now') AS INTEGER) * 1000
  WHERE id = 'global';
END;

CREATE TRIGGER IF NOT EXISTS trg_stats_products_update
AFTER UPDATE OF isActive ON products
BEGIN
  UPDATE stats_summary SET
    activeProducts = MAX(0, activeProducts
      - CASE WHEN COALESCE(OLD.isActive, 0) = 1 THEN 1 ELSE 0 END
      + CASE WHEN COALESCE(NEW.isActive, 0) = 1 THEN 1 ELSE 0 END),
    updatedAt = CAST(strftime('%s', 'now') AS INTEGER) * 1000
  WHERE id = 'global';
END;

CREATE TRIGGER IF NOT EXISTS trg_stats_products_delete
AFTER DELETE ON products
BEGIN
  UPDATE stats_summary SET
    activeProducts = MAX(0, activeProducts - CASE WHEN COALESCE(OLD.isActive, 0) = 1 THEN 1 ELSE 0 END),
    updatedAt = CAST(strftime('%s', 'now') AS INTEGER) * 1000
  WHERE id = 'global';
END;
