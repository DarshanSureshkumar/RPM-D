/**
 * Dual-Database Sync Adapter: PostgreSQL 16 + Local db.json
 *
 * Keeps PostgreSQL 16 structured relational tables AND a JSONB state snapshot
 * continuously synchronized with every write made to backend/db.json.
 * If PostgreSQL is temporarily unreachable or unconfigured, backend/db.json
 * continues serving all 4 RPM applications without downtime.
 */

import pg from 'pg';

const { Pool, Client } = pg;

function getPgConfig() {
  return {
    host: process.env.POSTGRES_HOST || '127.0.0.1',
    port: Number(process.env.POSTGRES_PORT || 5432),
    database: process.env.POSTGRES_DB || 'rpm_dscheduling',
    user: process.env.POSTGRES_USER || 'postgres',
    password: process.env.POSTGRES_PASSWORD || '',
  };
}

let pool = null;
let status = {
  connected: false,
  host: '127.0.0.1',
  port: 5432,
  database: 'rpm_dscheduling',
  user: 'postgres',
  lastSyncedAt: null,
  error: null,
  tableCounts: {},
};

const DDL_SQL = `
CREATE TABLE IF NOT EXISTS rpm_state_snapshot (
  id SMALLINT PRIMARY KEY DEFAULT 1,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rpm_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  commission_pct NUMERIC(5,2) DEFAULT 12,
  active BOOLEAN DEFAULT TRUE,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rpm_customers (
  id TEXT PRIMARY KEY,
  code TEXT,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  locality TEXT,
  city TEXT,
  status TEXT,
  bookings_count INT DEFAULT 0,
  total_spent NUMERIC(12,2) DEFAULT 0,
  joined_at TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rpm_providers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  category TEXT,
  title TEXT,
  qualifications TEXT,
  experience_years INT DEFAULT 0,
  city TEXT,
  verification_status TEXT,
  account_status TEXT,
  rating NUMERIC(3,2) DEFAULT 5.0,
  total_earnings NUMERIC(12,2) DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rpm_expertise (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  category_id TEXT REFERENCES rpm_categories(id) ON DELETE SET NULL,
  category_name TEXT,
  display_order INT DEFAULT 0,
  status TEXT,
  customer_visible BOOLEAN DEFAULT TRUE,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rpm_services (
  id TEXT PRIMARY KEY,
  code TEXT,
  name TEXT NOT NULL,
  category TEXT,
  provider_id TEXT REFERENCES rpm_providers(id) ON DELETE SET NULL,
  provider_name TEXT,
  pricing_model TEXT,
  provider_price NUMERIC(12,2) DEFAULT 0,
  customer_price NUMERIC(12,2) DEFAULT 0,
  approval_status TEXT,
  published BOOLEAN DEFAULT FALSE,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rpm_bookings (
  id TEXT PRIMARY KEY,
  booking_id TEXT UNIQUE,
  customer_id TEXT REFERENCES rpm_customers(id) ON DELETE SET NULL,
  customer_name TEXT,
  customer_locality TEXT,
  provider_id TEXT REFERENCES rpm_providers(id) ON DELETE SET NULL,
  provider_name TEXT,
  service_id TEXT REFERENCES rpm_services(id) ON DELETE SET NULL,
  service_name TEXT,
  category TEXT,
  booking_model TEXT,
  delivery_mode TEXT,
  booking_date TEXT,
  booking_time TEXT,
  total_amount NUMERIC(12,2) DEFAULT 0,
  commission_amount NUMERIC(12,2) DEFAULT 0,
  expert_net NUMERIC(12,2) DEFAULT 0,
  payment_status TEXT,
  booking_status TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rpm_service_requests (
  id TEXT PRIMARY KEY,
  request_code TEXT,
  customer_id TEXT REFERENCES rpm_customers(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  city TEXT,
  locality TEXT,
  customer_name TEXT,
  status TEXT,
  created_at TEXT
);

CREATE TABLE IF NOT EXISTS rpm_provider_documents (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL REFERENCES rpm_providers(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT,
  size_bytes INT DEFAULT 0,
  sha256 TEXT,
  kind TEXT DEFAULT 'document',
  storage_path TEXT,
  secure_url TEXT,
  uploaded_at TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rpm_activity_logs (
  id TEXT PRIMARY KEY,
  timestamp TEXT,
  actor TEXT,
  role TEXT,
  action TEXT,
  related_record TEXT,
  previous_value TEXT,
  new_value TEXT,
  reason TEXT
);

-- Upgrade existing tables cleanly with foreign key columns & constraints
ALTER TABLE rpm_expertise ADD COLUMN IF NOT EXISTS category_id TEXT;
ALTER TABLE rpm_bookings ADD COLUMN IF NOT EXISTS customer_id TEXT;
ALTER TABLE rpm_service_requests ADD COLUMN IF NOT EXISTS customer_id TEXT;
ALTER TABLE rpm_providers ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE rpm_providers ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'PROVIDER';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_expertise_category') THEN
    ALTER TABLE rpm_expertise ADD CONSTRAINT fk_expertise_category FOREIGN KEY (category_id) REFERENCES rpm_categories(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_services_provider') THEN
    ALTER TABLE rpm_services ADD CONSTRAINT fk_services_provider FOREIGN KEY (provider_id) REFERENCES rpm_providers(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_bookings_customer') THEN
    ALTER TABLE rpm_bookings ADD CONSTRAINT fk_bookings_customer FOREIGN KEY (customer_id) REFERENCES rpm_customers(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_bookings_provider') THEN
    ALTER TABLE rpm_bookings ADD CONSTRAINT fk_bookings_provider FOREIGN KEY (provider_id) REFERENCES rpm_providers(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_bookings_service') THEN
    ALTER TABLE rpm_bookings ADD CONSTRAINT fk_bookings_service FOREIGN KEY (service_id) REFERENCES rpm_services(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_service_requests_customer') THEN
    ALTER TABLE rpm_service_requests ADD CONSTRAINT fk_service_requests_customer FOREIGN KEY (customer_id) REFERENCES rpm_customers(id) ON DELETE SET NULL;
  END IF;
END $$;
`;

async function ensureDatabaseExists(cfg) {
  const adminClient = new Client({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    database: 'postgres',
    connectionTimeoutMillis: 3000,
  });
  await adminClient.connect();
  try {
    const check = await adminClient.query('SELECT 1 FROM pg_database WHERE datname = $1', [cfg.database]);
    if (check.rowCount === 0) {
      await adminClient.query(`CREATE DATABASE "${cfg.database.replace(/"/g, '')}"`);
    }
  } finally {
    await adminClient.end();
  }
}

export async function initPostgresDualSync(currentDb) {
  const cfg = getPgConfig();
  status.host = cfg.host;
  status.port = cfg.port;
  status.database = cfg.database;
  status.user = cfg.user;

  if (!cfg.password || cfg.password === 'change_me_local') {
    status = {
      ...status,
      connected: false,
      error: 'Set POSTGRES_USER=postgres and your POSTGRES_PASSWORD in .env to activate live PostgreSQL 16 dual-sync.',
    };
    return null;
  }

  try {
    await ensureDatabaseExists(cfg);
    pool = new Pool({
      host: cfg.host,
      port: cfg.port,
      user: cfg.user,
      password: cfg.password,
      database: cfg.database,
      max: 8,
      idleTimeoutMillis: 15000,
      connectionTimeoutMillis: 3000,
    });
    await pool.query(DDL_SQL);
    status.connected = true;
    status.error = null;

    // Check if PostgreSQL already has a snapshot; otherwise seed it from db.json
    const snap = await pool.query('SELECT payload FROM rpm_state_snapshot WHERE id = 1');
    if (snap.rowCount > 0 && snap.rows[0]?.payload) {
      console.log(`[PostgreSQL 16] Connected to ${cfg.database} on ${cfg.host}:${cfg.port} (dual-sync active with db.json)`);
      await syncDbToPostgres(currentDb);
      return snap.rows[0].payload;
    } else {
      await syncDbToPostgres(currentDb);
      console.log(`[PostgreSQL 16] Initialized & seeded ${cfg.database} on ${cfg.host}:${cfg.port} (dual-sync active with db.json)`);
      return null;
    }
  } catch (err) {
    status.connected = false;
    status.error = err?.message || String(err);
    console.warn(`[PostgreSQL 16] Fallback to db.json only (${status.error})`);
    return null;
  }
}

let syncChain = Promise.resolve();

export function syncDbToPostgres(db) {
  if (!pool || !status.connected) return Promise.resolve();

  const snapshot = JSON.parse(JSON.stringify(db));
  syncChain = syncChain
    .then(async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(
          `INSERT INTO rpm_state_snapshot (id, payload, updated_at)
           VALUES (1, $1::jsonb, NOW())
           ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
          [JSON.stringify(snapshot)]
        );

        const categoryIds = new Set();
        for (const cat of snapshot.categories || []) {
          categoryIds.add(String(cat.id));
          await client.query(
            `INSERT INTO rpm_categories (id, name, description, commission_pct, active, updated_at)
             VALUES ($1,$2,$3,$4,$5,NOW())
             ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, description=EXCLUDED.description, commission_pct=EXCLUDED.commission_pct, active=EXCLUDED.active, updated_at=NOW()`,
            [String(cat.id), cat.name || 'Category', cat.description || '', Number(cat.commissionPct) || 12, cat.active !== false]
          );
        }

        const customerIds = new Set();
        const customerByName = new Map();
        for (const c of snapshot.customers || []) {
          customerIds.add(String(c.id));
          if (c.name) customerByName.set(String(c.name).toLowerCase(), String(c.id));
          await client.query(
            `INSERT INTO rpm_customers (id, code, name, email, phone, locality, city, status, bookings_count, total_spent, joined_at, updated_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW())
             ON CONFLICT (id) DO UPDATE SET
               name=EXCLUDED.name, email=EXCLUDED.email, phone=EXCLUDED.phone,
               locality=EXCLUDED.locality, status=EXCLUDED.status,
               bookings_count=EXCLUDED.bookings_count, total_spent=EXCLUDED.total_spent, updated_at=NOW()`,
            [
              String(c.id),
              c.code || null,
              c.name || 'Customer',
              c.email || null,
              c.phone || null,
              c.locality || null,
              c.city || 'Chennai',
              c.status || 'Active',
              Number(c.bookingsCount) || 0,
              Number(c.totalSpent) || 0,
              c.joinedAt || null,
            ]
          );
        }

        const providerIds = new Set();
        for (const p of snapshot.providers || []) {
          providerIds.add(String(p.id));
          await client.query(
            `INSERT INTO rpm_providers (id, name, email, phone, category, title, qualifications, experience_years, city, verification_status, account_status, rating, total_earnings, password_hash, role, updated_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,NOW())
             ON CONFLICT (id) DO UPDATE SET
               name=EXCLUDED.name, email=EXCLUDED.email, category=EXCLUDED.category, verification_status=EXCLUDED.verification_status,
               account_status=EXCLUDED.account_status, rating=EXCLUDED.rating, total_earnings=EXCLUDED.total_earnings,
               password_hash=COALESCE(EXCLUDED.password_hash, rpm_providers.password_hash),
               role=COALESCE(EXCLUDED.role, rpm_providers.role),
               updated_at=NOW()`,
            [
              String(p.id),
              p.name || 'Expert',
              p.email || null,
              p.phone || null,
              p.category || null,
              p.title || null,
              p.qualifications || null,
              Number(p.experienceYears) || 0,
              p.city || 'Chennai',
              p.verificationStatus || 'Pending',
              p.accountStatus || 'Pending',
              Number(p.rating) || 5.0,
              Number(p.totalEarnings) || 0,
              p.passwordHash || null,
              p.role || 'PROVIDER',
            ]
          );

          for (const d of p.verificationDocuments || []) {
            if (!d?.id) continue;
            await client.query(
              `INSERT INTO rpm_provider_documents (id, provider_id, label, file_name, mime_type, size_bytes, sha256, kind, storage_path, secure_url, uploaded_at, updated_at)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW())
               ON CONFLICT (id) DO UPDATE SET
                 label=EXCLUDED.label, file_name=EXCLUDED.file_name, mime_type=EXCLUDED.mime_type,
                 size_bytes=EXCLUDED.size_bytes, sha256=EXCLUDED.sha256, storage_path=EXCLUDED.storage_path,
                 secure_url=EXCLUDED.secure_url, updated_at=NOW()`,
              [
                String(d.id),
                String(p.id),
                d.label || 'Document',
                d.fileName || 'document',
                d.mimeType || null,
                Number(d.sizeBytes) || 0,
                d.sha256 || null,
                d.kind || 'document',
                d.storagePath || null,
                d.secureUrl || null,
                d.uploadedAt || null,
              ]
            );
          }
        }

        for (const e of snapshot.expertiseAreas || snapshot.expertise || []) {
          const validCatId = e.categoryId && categoryIds.has(String(e.categoryId)) ? String(e.categoryId) : null;
          await client.query(
            `INSERT INTO rpm_expertise (id, name, description, category_id, category_name, display_order, status, customer_visible, updated_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW())
             ON CONFLICT (id) DO UPDATE SET
               name=EXCLUDED.name, description=EXCLUDED.description, category_id=EXCLUDED.category_id, category_name=EXCLUDED.category_name,
               display_order=EXCLUDED.display_order, status=EXCLUDED.status, customer_visible=EXCLUDED.customer_visible, updated_at=NOW()`,
            [
              String(e.id),
              e.name || 'Expertise',
              e.description || '',
              validCatId,
              e.categoryName || '',
              Number(e.displayOrder) || 0,
              e.status || 'Active',
              e.customerVisible !== false,
            ]
          );
        }

        const serviceIds = new Set();
        for (const s of snapshot.services || []) {
          serviceIds.add(String(s.id));
          const validProvId = s.providerId && providerIds.has(String(s.providerId)) ? String(s.providerId) : null;
          await client.query(
            `INSERT INTO rpm_services (id, code, name, category, provider_id, provider_name, pricing_model, provider_price, customer_price, approval_status, published, updated_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW())
             ON CONFLICT (id) DO UPDATE SET
               name=EXCLUDED.name, provider_id=EXCLUDED.provider_id, provider_price=EXCLUDED.provider_price, customer_price=EXCLUDED.customer_price,
               approval_status=EXCLUDED.approval_status, published=EXCLUDED.published, updated_at=NOW()`,
            [
              String(s.id),
              s.code || null,
              s.name || 'Service',
              s.category || null,
              validProvId,
              s.providerName || null,
              s.pricingModel || 'Fixed Price',
              Number(s.providerPrice) || 0,
              Number(s.customerPrice) || 0,
              s.approvalStatus || 'Pending',
              Boolean(s.published),
            ]
          );
        }

        for (const b of snapshot.bookings || []) {
          const validCustId =
            (b.customerId && customerIds.has(String(b.customerId)) && String(b.customerId)) ||
            (b.customerName && customerByName.get(String(b.customerName).toLowerCase())) ||
            null;
          const validProvId = b.providerId && providerIds.has(String(b.providerId)) ? String(b.providerId) : null;
          const validSrvId = b.serviceId && serviceIds.has(String(b.serviceId)) ? String(b.serviceId) : null;
          await client.query(
            `INSERT INTO rpm_bookings (id, booking_id, customer_id, customer_name, customer_locality, provider_id, provider_name, service_id, service_name, category, booking_model, delivery_mode, booking_date, booking_time, total_amount, commission_amount, expert_net, payment_status, booking_status, updated_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,NOW())
             ON CONFLICT (id) DO UPDATE SET
               customer_id=EXCLUDED.customer_id, provider_id=EXCLUDED.provider_id, service_id=EXCLUDED.service_id,
               booking_date=EXCLUDED.booking_date, booking_time=EXCLUDED.booking_time,
               total_amount=EXCLUDED.total_amount, payment_status=EXCLUDED.payment_status,
               booking_status=EXCLUDED.booking_status, updated_at=NOW()`,
            [
              String(b.id),
              b.bookingId || String(b.id),
              validCustId,
              b.customerName || null,
              b.customerLocality || null,
              validProvId,
              b.providerName || null,
              validSrvId,
              b.serviceName || null,
              b.category || null,
              b.bookingModel || null,
              b.deliveryMode || null,
              b.date || null,
              b.time || null,
              Number(b.totalAmount) || 0,
              Number(b.commissionAmount) || 0,
              Number(b.expertNet) || 0,
              b.paymentStatus || 'Pending',
              b.bookingStatus || 'Requested',
            ]
          );
        }

        for (const r of snapshot.serviceRequests || []) {
          const validCustId =
            (r.customerId && customerIds.has(String(r.customerId)) && String(r.customerId)) ||
            (r.customerName && customerByName.get(String(r.customerName).toLowerCase())) ||
            null;
          await client.query(
            `INSERT INTO rpm_service_requests (id, request_code, customer_id, title, description, city, locality, customer_name, status, created_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
             ON CONFLICT (id) DO UPDATE SET customer_id=EXCLUDED.customer_id, status=EXCLUDED.status`,
            [
              String(r.id),
              r.requestCode || null,
              validCustId,
              r.title || '',
              r.description || '',
              r.city || 'Chennai',
              r.locality || '',
              r.customerName || '',
              r.status || 'Under Admin Review',
              r.createdAt || '',
            ]
          );
        }

        for (const l of (snapshot.activityLogs || []).slice(0, 100)) {
          await client.query(
            `INSERT INTO rpm_activity_logs (id, timestamp, actor, role, action, related_record, previous_value, new_value, reason)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
             ON CONFLICT (id) DO NOTHING`,
            [
              String(l.id),
              l.timestamp || '',
              l.actor || '',
              l.role || '',
              l.action || '',
              l.relatedRecord || '',
              l.previousValue || '',
              l.newValue || '',
              l.reason || '',
            ]
          );
        }

        await client.query('COMMIT');
        status.lastSyncedAt = new Date().toISOString();
        status.tableCounts = {
          customers: (snapshot.customers || []).length,
          providers: (snapshot.providers || []).length,
          expertise: (snapshot.expertiseAreas || snapshot.expertise || []).length,
          services: (snapshot.services || []).length,
          bookings: (snapshot.bookings || []).length,
          serviceRequests: (snapshot.serviceRequests || []).length,
          activityLogs: (snapshot.activityLogs || []).length,
        };
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        status.error = err?.message || String(err);
      } finally {
        client.release();
      }
    })
    .catch(() => {});

  return syncChain;
}

export function getPgStatus() {
  return { ...status };
}
