import { executeQuery } from '@/lib/db'

async function safeAddColumn(table: string, column: string, type: string) {
  try {
    await executeQuery(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`)
    console.log(`[Init DB] Successfully added column ${column} to table ${table}`)
  } catch (e: any) {
    console.log(`[Init DB] Column ${column} in ${table} checked: ${e.message}`)
  }
}

export async function runMigrations() {
  await executeQuery(`
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      description TEXT,
      imageUrl TEXT,
      productCount INTEGER DEFAULT 0,
      isActive INTEGER DEFAULT 1,
      createdAt INTEGER,
      updatedAt INTEGER
    );
  `)

  await executeQuery(`
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      price REAL NOT NULL,
      originalPrice REAL,
      category TEXT NOT NULL,
      tags TEXT,
      imageUrl TEXT,
      downloadUrl TEXT,
      isActive INTEGER DEFAULT 1,
      salesCount INTEGER DEFAULT 0,
      pageCode TEXT,
      pageType TEXT DEFAULT 'shop',
      createdBy TEXT,
      createdAt INTEGER,
      updatedAt INTEGER
    );
  `)

  await executeQuery(`
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      userEmail TEXT,
      userName TEXT,
      userPhone TEXT,
      items TEXT NOT NULL,
      totalAmount REAL NOT NULL,
      status TEXT DEFAULT 'pending',
      paymentId TEXT,
      createdAt INTEGER,
      updatedAt INTEGER
    );
  `)

  await executeQuery(`
    CREATE TABLE IF NOT EXISTS users (
      uid TEXT PRIMARY KEY,
      email TEXT UNIQUE,
      passwordHash TEXT,
      displayName TEXT,
      role TEXT DEFAULT 'user',
      phone TEXT,
      address TEXT,
      city TEXT,
      state TEXT,
      country TEXT,
      isGuest INTEGER DEFAULT 0,
      createdAt INTEGER,
      updatedAt INTEGER
    );
  `)

  await executeQuery(`
    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      productId TEXT NOT NULL,
      userId TEXT,
      userName TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
      comment TEXT,
      createdAt INTEGER,
      FOREIGN KEY (productId) REFERENCES products(id) ON DELETE CASCADE
    );
  `)

  await safeAddColumn('users', 'phone', 'TEXT')
  await safeAddColumn('users', 'address', 'TEXT')
  await safeAddColumn('users', 'city', 'TEXT')
  await safeAddColumn('users', 'state', 'TEXT')
  await safeAddColumn('users', 'country', 'TEXT')
  await safeAddColumn('users', 'isGuest', 'INTEGER DEFAULT 0')

  await safeAddColumn('products', 'originalPrice', 'REAL')
  await safeAddColumn('products', 'pageType', "TEXT DEFAULT 'shop'")
  await safeAddColumn('products', 'displayOrder', 'INTEGER DEFAULT 0')
  await safeAddColumn('products', 'videoUrl', 'TEXT')
  await safeAddColumn('products', 'proofImages', 'TEXT')
  await safeAddColumn('products', 'enableDiscountPopup', 'INTEGER DEFAULT 0')
  await safeAddColumn('products', 'discountPopupType', "TEXT DEFAULT 'percentage'")
  await safeAddColumn('products', 'discountPopupPercent', 'INTEGER DEFAULT 50')
  await safeAddColumn('products', 'discountPopupAmount', 'REAL DEFAULT 0')
  await safeAddColumn('products', 'discountPopupCoupon', "TEXT DEFAULT 'SAVE50'")
  await safeAddColumn('products', 'discountPopupTimerMinutes', 'INTEGER DEFAULT 10')
  await safeAddColumn('products', 'discountPopupDelaySeconds', 'INTEGER DEFAULT 30')
  await safeAddColumn('products', 'discountPopupHeadline', 'TEXT')
  await safeAddColumn('products', 'metaPixelId', 'TEXT')
  await safeAddColumn('products', 'setupNote', 'TEXT')

  await executeQuery(`
    CREATE TABLE IF NOT EXISTS product_slug_redirects (
      oldSlug TEXT PRIMARY KEY,
      productId TEXT NOT NULL,
      createdAt INTEGER
    );
  `).catch(() => {})

  await safeAddColumn('orders', 'userEmail', 'TEXT')
  await safeAddColumn('orders', 'userName', 'TEXT')
  await safeAddColumn('orders', 'userPhone', 'TEXT')
  await safeAddColumn('orders', 'couponCode', 'TEXT')
  await safeAddColumn('orders', 'discountAmount', 'REAL DEFAULT 0')
  await safeAddColumn('orders', 'whatsappStatus', "TEXT DEFAULT 'pending'")
  await safeAddColumn('orders', 'whatsappSentAt', 'INTEGER')
  await safeAddColumn('orders', 'whatsappMessageId', 'TEXT')
  await safeAddColumn('orders', 'whatsappError', 'TEXT')
  await safeAddColumn('orders', 'whatsappReminderSentAt', 'INTEGER')

  await executeQuery(`
    CREATE TABLE IF NOT EXISTS coupons (
      code TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      value REAL NOT NULL,
      isActive INTEGER DEFAULT 1,
      createdAt INTEGER,
      updatedAt INTEGER
    );
  `)

  await executeQuery(`
    CREATE TABLE IF NOT EXISTS password_resets (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      token TEXT NOT NULL UNIQUE,
      expiresAt INTEGER NOT NULL,
      used INTEGER DEFAULT 0,
      createdAt INTEGER NOT NULL
    );
  `).catch(() => {})

  await executeQuery(`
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
  `).catch(() => {})

  // Performance indexes (idempotent)
  const indexStatements = [
    'CREATE INDEX IF NOT EXISTS idx_users_lower_email ON users(LOWER(email))',
    'CREATE INDEX IF NOT EXISTS idx_users_createdAt ON users(createdAt DESC)',
    'CREATE INDEX IF NOT EXISTS idx_products_active_order ON products(isActive, displayOrder, createdAt DESC)',
    'CREATE INDEX IF NOT EXISTS idx_products_slug ON products(slug)',
    'CREATE INDEX IF NOT EXISTS idx_reviews_product_rating ON reviews(productId, rating)',
    'CREATE INDEX IF NOT EXISTS idx_orders_createdAt ON orders(createdAt DESC)',
    'CREATE INDEX IF NOT EXISTS idx_orders_status_createdAt ON orders(status, createdAt DESC)',
    'CREATE INDEX IF NOT EXISTS idx_orders_status_amount ON orders(status, totalAmount)',
    'CREATE INDEX IF NOT EXISTS idx_orders_paymentId ON orders(paymentId)',
    'CREATE INDEX IF NOT EXISTS idx_orders_whatsappStatus ON orders(whatsappStatus)',
    'CREATE INDEX IF NOT EXISTS idx_orders_status_reminder ON orders(status, whatsappReminderSentAt, createdAt)',
    'CREATE INDEX IF NOT EXISTS idx_pixels_active_primary ON pixels(isActive, isPrimary DESC, createdAt ASC)',
  ]
  for (const idxSql of indexStatements) {
    await executeQuery(idxSql).catch(() => {})
  }

  // O(1) stats summary table + triggers for scalable admin dashboard & pagination
  await executeQuery(`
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
  `).catch(() => {})

  await executeQuery(`
    INSERT OR REPLACE INTO stats_summary (
      id, totalOrders, totalRevenue, pendingOrders, completedOrders,
      totalUsers, adminUsers, guestUsers, registeredUsers, activeProducts, updatedAt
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
  `).catch(() => {})

  const triggerStatements = [
    `CREATE TRIGGER IF NOT EXISTS trg_stats_orders_insert AFTER INSERT ON orders BEGIN
      UPDATE stats_summary SET
        totalOrders = totalOrders + 1,
        totalRevenue = totalRevenue + CASE WHEN NEW.status IN ('paid', 'completed') THEN COALESCE(NEW.totalAmount, 0) ELSE 0 END,
        pendingOrders = pendingOrders + CASE WHEN NEW.status = 'pending' THEN 1 ELSE 0 END,
        completedOrders = completedOrders + CASE WHEN NEW.status IN ('paid', 'completed') THEN 1 ELSE 0 END,
        updatedAt = CAST(strftime('%s', 'now') AS INTEGER) * 1000
      WHERE id = 'global';
    END;`,
    `CREATE TRIGGER IF NOT EXISTS trg_stats_orders_update AFTER UPDATE OF status, totalAmount ON orders BEGIN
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
    END;`,
    `CREATE TRIGGER IF NOT EXISTS trg_stats_orders_delete AFTER DELETE ON orders BEGIN
      UPDATE stats_summary SET
        totalOrders = MAX(0, totalOrders - 1),
        totalRevenue = MAX(0, totalRevenue - CASE WHEN OLD.status IN ('paid', 'completed') THEN COALESCE(OLD.totalAmount, 0) ELSE 0 END),
        pendingOrders = MAX(0, pendingOrders - CASE WHEN OLD.status = 'pending' THEN 1 ELSE 0 END),
        completedOrders = MAX(0, completedOrders - CASE WHEN OLD.status IN ('paid', 'completed') THEN 1 ELSE 0 END),
        updatedAt = CAST(strftime('%s', 'now') AS INTEGER) * 1000
      WHERE id = 'global';
    END;`,
    `CREATE TRIGGER IF NOT EXISTS trg_stats_users_insert AFTER INSERT ON users BEGIN
      UPDATE stats_summary SET
        totalUsers = totalUsers + 1,
        adminUsers = adminUsers + CASE WHEN NEW.role = 'admin' THEN 1 ELSE 0 END,
        guestUsers = guestUsers + CASE WHEN COALESCE(NEW.isGuest, 0) IN (1, '1') THEN 1 ELSE 0 END,
        registeredUsers = registeredUsers + CASE WHEN COALESCE(NEW.isGuest, 0) NOT IN (1, '1') THEN 1 ELSE 0 END,
        updatedAt = CAST(strftime('%s', 'now') AS INTEGER) * 1000
      WHERE id = 'global';
    END;`,
    `CREATE TRIGGER IF NOT EXISTS trg_stats_users_update AFTER UPDATE OF role, isGuest ON users BEGIN
      UPDATE stats_summary SET
        adminUsers = MAX(0, adminUsers - CASE WHEN OLD.role = 'admin' THEN 1 ELSE 0 END + CASE WHEN NEW.role = 'admin' THEN 1 ELSE 0 END),
        guestUsers = MAX(0, guestUsers - CASE WHEN COALESCE(OLD.isGuest, 0) IN (1, '1') THEN 1 ELSE 0 END + CASE WHEN COALESCE(NEW.isGuest, 0) IN (1, '1') THEN 1 ELSE 0 END),
        registeredUsers = MAX(0, registeredUsers - CASE WHEN COALESCE(OLD.isGuest, 0) NOT IN (1, '1') THEN 1 ELSE 0 END + CASE WHEN COALESCE(NEW.isGuest, 0) NOT IN (1, '1') THEN 1 ELSE 0 END),
        updatedAt = CAST(strftime('%s', 'now') AS INTEGER) * 1000
      WHERE id = 'global';
    END;`,
    `CREATE TRIGGER IF NOT EXISTS trg_stats_users_delete AFTER DELETE ON users BEGIN
      UPDATE stats_summary SET
        totalUsers = MAX(0, totalUsers - 1),
        adminUsers = MAX(0, adminUsers - CASE WHEN OLD.role = 'admin' THEN 1 ELSE 0 END),
        guestUsers = MAX(0, guestUsers - CASE WHEN COALESCE(OLD.isGuest, 0) IN (1, '1') THEN 1 ELSE 0 END),
        registeredUsers = MAX(0, registeredUsers - CASE WHEN COALESCE(OLD.isGuest, 0) NOT IN (1, '1') THEN 1 ELSE 0 END),
        updatedAt = CAST(strftime('%s', 'now') AS INTEGER) * 1000
      WHERE id = 'global';
    END;`,
    `CREATE TRIGGER IF NOT EXISTS trg_stats_products_insert AFTER INSERT ON products BEGIN
      UPDATE stats_summary SET
        activeProducts = activeProducts + CASE WHEN COALESCE(NEW.isActive, 0) = 1 THEN 1 ELSE 0 END,
        updatedAt = CAST(strftime('%s', 'now') AS INTEGER) * 1000
      WHERE id = 'global';
    END;`,
    `CREATE TRIGGER IF NOT EXISTS trg_stats_products_update AFTER UPDATE OF isActive ON products BEGIN
      UPDATE stats_summary SET
        activeProducts = MAX(0, activeProducts - CASE WHEN COALESCE(OLD.isActive, 0) = 1 THEN 1 ELSE 0 END + CASE WHEN COALESCE(NEW.isActive, 0) = 1 THEN 1 ELSE 0 END),
        updatedAt = CAST(strftime('%s', 'now') AS INTEGER) * 1000
      WHERE id = 'global';
    END;`,
    `CREATE TRIGGER IF NOT EXISTS trg_stats_products_delete AFTER DELETE ON products BEGIN
      UPDATE stats_summary SET
        activeProducts = MAX(0, activeProducts - CASE WHEN COALESCE(OLD.isActive, 0) = 1 THEN 1 ELSE 0 END),
        updatedAt = CAST(strftime('%s', 'now') AS INTEGER) * 1000
      WHERE id = 'global';
    END;`,
  ]
  for (const trgSql of triggerStatements) {
    await executeQuery(trgSql).catch(() => {})
  }
}
