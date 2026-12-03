interface D1Result<T = unknown> {
  results: T[];
  success: boolean;
  meta: any;
  error?: string;
}

interface D1PreparedStatement {
  bind(...values: any[]): D1PreparedStatement;
  first<T = unknown>(colName?: string): Promise<T | null>;
  run<T = unknown>(): Promise<D1Result<T>>;
  all<T = unknown>(): Promise<D1Result<T>>;
  raw<T = unknown>(): Promise<T[]>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
  dump(): Promise<ArrayBuffer>;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
  exec(query: string): Promise<D1Result>;
}

interface CloudflareEnv {
  DB: D1Database;
  JWT_SECRET?: string;
  DB_API_SECRET?: string;
  BLOB_READ_WRITE_TOKEN?: string;
  CLOUDFLARE_ACCOUNT_ID?: string;
  CLOUDFLARE_D1_DB_ID?: string;
  CLOUDFLARE_D1_TOKEN?: string;
  NEXT_PUBLIC_ADMIN_EMAIL?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  OPENWA_BASE_URL?: string;
  OPENWA_API_KEY?: string;
  OPENWA_SESSION_ID?: string;
  WHATSAPP_DELIVERY_ENABLED?: string;
  WHATSAPP_NUMBER?: string;
  CRON_SECRET?: string;
  INTERNAL_API_SECRET?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  RAZORPAY_KEY_SECRET?: string;
  NEXT_PUBLIC_RAZORPAY_KEY_ID?: string;
  XPAY_API_KEY?: string;
  XPAY_API_SECRET?: string;
}

declare module 'backblaze-b2';