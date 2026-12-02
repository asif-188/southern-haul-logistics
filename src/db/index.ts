import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";
import * as schema from "./schema";
import { ADMIN_PERMISSIONS } from "@/lib/constants";

export type AppDatabase = NodePgDatabase<typeof schema>;

type GlobalDbState = {
  db?: AppDatabase;
  pgClient?: Pool | PGlite;
  initPromise?: Promise<void>;
  storageMode?: string;
};

const g = globalThis as unknown as { __freightflowDb?: GlobalDbState };
if (!g.__freightflowDb) {
  g.__freightflowDb = {};
}

const INIT_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT DEFAULT '',
  email TEXT NOT NULL UNIQUE,
  phone TEXT DEFAULT '',
  password_hash TEXT NOT NULL,
  login_password_enc TEXT DEFAULT '',
  role TEXT NOT NULL DEFAULT 'CREATOR' CHECK (role IN ('ADMIN', 'CREATOR')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  permissions JSONB NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS username TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS designation TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS company_name TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS address TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS landmark TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS login_password_enc TEXT DEFAULT '';
CREATE UNIQUE INDEX IF NOT EXISTS users_username_unique_idx ON users (LOWER(username)) WHERE username IS NOT NULL AND username <> '';

CREATE UNIQUE INDEX IF NOT EXISTS users_single_admin_idx ON users (role) WHERE role = 'ADMIN';

CREATE TABLE IF NOT EXISTS company_settings (
  id INTEGER PRIMARY KEY DEFAULT 1,
  company_name TEXT NOT NULL DEFAULT 'Southern Haul Logistics',
  legal_name TEXT NOT NULL DEFAULT 'Southern Haul Logistics',
  tagline TEXT NOT NULL DEFAULT 'We Level Up Your Delivery',
  address TEXT NOT NULL DEFAULT 'Plot No : 1016, North Sipcot Road, TNHB, Pappankuppam, Gummidipoondi',
  landmark TEXT NOT NULL DEFAULT 'Opposite To Aachi Masala Company',
  city TEXT NOT NULL DEFAULT 'Chennai',
  state TEXT NOT NULL DEFAULT 'Tamil Nadu',
  state_code TEXT NOT NULL DEFAULT '33',
  pin_code TEXT NOT NULL DEFAULT '601201',
  gst_number TEXT NOT NULL DEFAULT '',
  pan_number TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '9940414444, 9176169001',
  email TEXT NOT NULL DEFAULT 'operationsshlogistics@gmail.com',
  bank_name TEXT NOT NULL DEFAULT 'HDFC Bank',
  bank_account_number TEXT NOT NULL DEFAULT '50200012345678',
  ifsc_code TEXT NOT NULL DEFAULT 'HDFC0000123',
  bank_branch TEXT NOT NULL DEFAULT 'Mumbai Main',
  invoice_prefix TEXT NOT NULL DEFAULT 'INV-',
  invoice_next_number INTEGER NOT NULL DEFAULT 1,
  bill_prefix TEXT NOT NULL DEFAULT 'BILL-',
  bill_next_number INTEGER NOT NULL DEFAULT 1,
  default_gst_rate NUMERIC(5,2) NOT NULL DEFAULT 12.00,
  default_tds_rate_individual NUMERIC(5,2) NOT NULL DEFAULT 1.00,
  default_tds_rate_company NUMERIC(5,2) NOT NULL DEFAULT 2.00,
  default_payment_terms_days INTEGER NOT NULL DEFAULT 30,
  updated_by_id INTEGER REFERENCES users(id),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS tagline TEXT NOT NULL DEFAULT 'We Level Up Your Delivery';
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS landmark TEXT NOT NULL DEFAULT 'Opposite To Aachi Masala Company';
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS contact_person TEXT NOT NULL DEFAULT 'Bharathi';
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS contact_designation TEXT NOT NULL DEFAULT 'Operation Manager';
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS whatsapp_number TEXT NOT NULL DEFAULT '919940414444';
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS google_maps_url TEXT NOT NULL DEFAULT 'https://www.google.com/maps/search/?api=1&query=Plot+No+1016+North+Sipcot+Road+TNHB+Pappankuppam+Gummidipoondi+Chennai+601201';
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS website_hero_headline TEXT NOT NULL DEFAULT 'We Level Up Your Delivery.';
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS website_hero_subheadline TEXT NOT NULL DEFAULT 'Reliable Full Truck Load, Part Load, Industrial & Dedicated Fleet road transport across India from Gummidipoondi, Chennai — with live shipment tracking and verified POD.';
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS website_about_text TEXT NOT NULL DEFAULT 'Southern Haul Logistics is a Chennai-based road transport and freight management partner delivering industrial, commercial, and dedicated fleet cargo across India. Located at North Sipcot Road, Gummidipoondi (Opposite to Aachi Masala Company), our operations team ensures on-time dispatch, transparent shipment milestones, and prompt Proof of Delivery.';
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS website_why_choose_text TEXT NOT NULL DEFAULT E'Real-time ERP-synced LR & Trip tracking\nDirect fleet & verified partner truck network\nDedicated Operation Manager support\nSafe handling for industrial & commercial freight\nAuthorized digital POD access on delivery';

CREATE TABLE IF NOT EXISTS shippers (
  id SERIAL PRIMARY KEY,
  customer_code TEXT NOT NULL UNIQUE,
  company_name TEXT NOT NULL,
  contact_person TEXT NOT NULL,
  mobile TEXT NOT NULL,
  email TEXT DEFAULT '',
  billing_address TEXT NOT NULL,
  office_address TEXT DEFAULT '',
  gst_number TEXT DEFAULT '',
  pan_number TEXT DEFAULT '',
  state TEXT NOT NULL,
  state_code TEXT NOT NULL,
  pin_code TEXT DEFAULT '',
  customer_type TEXT NOT NULL DEFAULT 'Corporate',
  opening_balance NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  payment_terms TEXT NOT NULL DEFAULT 'Net 30',
  credit_limit NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  remarks TEXT DEFAULT '',
  source_lead_id INTEGER,
  created_by_id INTEGER REFERENCES users(id),
  updated_by_id INTEGER REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS leads (
  id SERIAL PRIMARY KEY,
  lead_code TEXT NOT NULL UNIQUE,
  company_name TEXT NOT NULL,
  contact_person TEXT NOT NULL,
  mobile TEXT NOT NULL,
  email TEXT DEFAULT '',
  gst_number TEXT DEFAULT '',
  pan_number TEXT DEFAULT '',
  address TEXT DEFAULT '',
  city TEXT DEFAULT '',
  state TEXT DEFAULT '',
  lead_source TEXT NOT NULL DEFAULT 'Route Prospecting',
  assigned_creator_id INTEGER REFERENCES users(id),
  follow_up_date DATE,
  status TEXT NOT NULL DEFAULT 'New',
  remarks TEXT DEFAULT '',
  converted_shipper_id INTEGER REFERENCES shippers(id),
  converted_at TIMESTAMP,
  created_by_id INTEGER REFERENCES users(id),
  updated_by_id INTEGER REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS truck_owners (
  id SERIAL PRIMARY KEY,
  owner_code TEXT NOT NULL UNIQUE,
  owner_name TEXT NOT NULL,
  company_name TEXT DEFAULT '',
  mobile TEXT NOT NULL,
  email TEXT DEFAULT '',
  address TEXT DEFAULT '',
  pan_number TEXT DEFAULT '',
  gst_number TEXT DEFAULT '',
  bank_account_name TEXT DEFAULT '',
  bank_account_number TEXT DEFAULT '',
  bank_name TEXT DEFAULT '',
  ifsc_code TEXT DEFAULT '',
  payment_details TEXT DEFAULT '',
  tds_category TEXT NOT NULL DEFAULT 'Individual/HUF',
  created_by_id INTEGER REFERENCES users(id),
  updated_by_id INTEGER REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vehicles (
  id SERIAL PRIMARY KEY,
  vehicle_number TEXT NOT NULL UNIQUE,
  vehicle_type TEXT NOT NULL,
  capacity NUMERIC(10,2) NOT NULL,
  capacity_unit TEXT NOT NULL DEFAULT 'Ton',
  number_of_tyres INTEGER DEFAULT 10,
  vehicle_model TEXT DEFAULT '',
  rc_number TEXT DEFAULT '',
  rc_expiry_date DATE,
  insurance_expiry_date DATE,
  fitness_expiry_date DATE,
  permit_expiry_date DATE,
  status TEXT NOT NULL DEFAULT 'Available',
  owner_id INTEGER NOT NULL REFERENCES truck_owners(id),
  remarks TEXT DEFAULT '',
  created_by_id INTEGER REFERENCES users(id),
  updated_by_id INTEGER REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS drivers (
  id SERIAL PRIMARY KEY,
  driver_code TEXT NOT NULL UNIQUE,
  driver_name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  alternate_mobile TEXT DEFAULT '',
  address TEXT DEFAULT '',
  pan_number TEXT DEFAULT '',
  license_number TEXT NOT NULL UNIQUE,
  license_type TEXT NOT NULL DEFAULT 'HMV',
  license_expiry_date DATE,
  assigned_vehicle_id INTEGER REFERENCES vehicles(id),
  emergency_contact TEXT DEFAULT '',
  remarks TEXT DEFAULT '',
  created_by_id INTEGER REFERENCES users(id),
  updated_by_id INTEGER REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS brokers (
  id SERIAL PRIMARY KEY,
  broker_code TEXT NOT NULL UNIQUE,
  broker_name TEXT NOT NULL,
  company_name TEXT DEFAULT '',
  mobile TEXT NOT NULL,
  email TEXT DEFAULT '',
  address TEXT DEFAULT '',
  pan_number TEXT DEFAULT '',
  gst_number TEXT DEFAULT '',
  bank_account_number TEXT DEFAULT '',
  bank_name TEXT DEFAULT '',
  ifsc_code TEXT DEFAULT '',
  bank_details TEXT DEFAULT '',
  tds_category TEXT NOT NULL DEFAULT 'Company/Firm',
  remarks TEXT DEFAULT '',
  created_by_id INTEGER REFERENCES users(id),
  updated_by_id INTEGER REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS loads (
  id SERIAL PRIMARY KEY,
  load_code TEXT NOT NULL UNIQUE,
  load_date DATE NOT NULL,
  shipper_id INTEGER NOT NULL REFERENCES shippers(id),
  shipper_name TEXT NOT NULL,
  shipper_gst TEXT DEFAULT '',
  pickup_location TEXT NOT NULL,
  loading_address TEXT NOT NULL,
  delivery_location TEXT NOT NULL,
  unloading_address TEXT NOT NULL,
  material_description TEXT NOT NULL,
  quantity TEXT DEFAULT '',
  weight_tons NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  number_of_packages INTEGER,
  expected_loading_date DATE,
  expected_delivery_date DATE,
  rate_type TEXT NOT NULL CHECK (rate_type IN ('FLAT', 'PER_TON')),
  flat_rate NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  rate_per_ton NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  additional_charges NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  deductions NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  total_freight NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  special_instructions TEXT DEFAULT '',
  reference_number TEXT DEFAULT '',
  remarks TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Pending Truck Allocation',
  created_by_id INTEGER REFERENCES users(id),
  updated_by_id INTEGER REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trips (
  id SERIAL PRIMARY KEY,
  trip_code TEXT NOT NULL UNIQUE,
  lr_number TEXT DEFAULT '',
  load_id INTEGER NOT NULL REFERENCES loads(id),
  shipper_id INTEGER NOT NULL REFERENCES shippers(id),
  allocation_source TEXT NOT NULL DEFAULT 'DIRECT' CHECK (allocation_source IN ('DIRECT', 'BROKER')),
  vehicle_id INTEGER NOT NULL REFERENCES vehicles(id),
  owner_id INTEGER NOT NULL REFERENCES truck_owners(id),
  driver_id INTEGER NOT NULL REFERENCES drivers(id),
  broker_id INTEGER REFERENCES brokers(id),
  loading_location TEXT NOT NULL,
  unloading_location TEXT NOT NULL,
  loading_date DATE,
  unloading_date DATE,
  expected_delivery_date DATE,
  actual_delivery_date DATE,
  material_details TEXT NOT NULL,
  total_weight NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  unloading_weight NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  package_count INTEGER,
  unit_rate NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  shipper_rate NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  freight_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  truck_hire_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  bill_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  advance_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  paid_advance_date DATE,
  tds_deduction NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  deduction_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  balance_amt NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  paid_pod_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  pod_date DATE,
  final_balance NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  broker_commission NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  additional_expenses NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  status TEXT NOT NULL DEFAULT 'Truck Allocated',
  remarks TEXT DEFAULT '',
  eway_bill_number TEXT DEFAULT '',
  eway_bill_expiry_date DATE,
  owner_gst_verified BOOLEAN NOT NULL DEFAULT FALSE,
  gst_compliance_verified BOOLEAN NOT NULL DEFAULT FALSE,
  gst_compliance_remarks TEXT DEFAULT '',
  created_by_id INTEGER REFERENCES users(id),
  updated_by_id INTEGER REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

ALTER TABLE trips ADD COLUMN IF NOT EXISTS public_tracking_code TEXT DEFAULT '';
ALTER TABLE trips ADD COLUMN IF NOT EXISTS pod_public_enabled BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS pod_approved BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS pod_approved_date DATE;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS lr_number TEXT DEFAULT '';
ALTER TABLE trips ADD COLUMN IF NOT EXISTS unloading_weight NUMERIC(10,2) NOT NULL DEFAULT 0.00;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS package_count INTEGER;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS unit_rate NUMERIC(14,2) NOT NULL DEFAULT 0.00;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS shipper_rate NUMERIC(14,2) NOT NULL DEFAULT 0.00;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS bill_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS advance_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS paid_advance_date DATE;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS tds_deduction NUMERIC(14,2) NOT NULL DEFAULT 0.00;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS deduction_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS balance_amt NUMERIC(14,2) NOT NULL DEFAULT 0.00;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS paid_pod_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS pod_date DATE;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS final_balance NUMERIC(14,2) NOT NULL DEFAULT 0.00;
CREATE UNIQUE INDEX IF NOT EXISTS trips_lr_number_idx ON trips (lr_number) WHERE lr_number IS NOT NULL AND lr_number <> '';

CREATE TABLE IF NOT EXISTS invoices (
  id SERIAL PRIMARY KEY,
  invoice_number TEXT NOT NULL UNIQUE,
  invoice_date DATE NOT NULL,
  due_date DATE NOT NULL,
  shipper_id INTEGER NOT NULL REFERENCES shippers(id),
  load_id INTEGER REFERENCES loads(id),
  trip_id INTEGER REFERENCES trips(id),
  vehicle_number TEXT DEFAULT '',
  loading_location TEXT DEFAULT '',
  unloading_location TEXT DEFAULT '',
  service_description TEXT NOT NULL,
  quantity_weight TEXT DEFAULT '',
  rate_type TEXT NOT NULL DEFAULT 'FLAT',
  rate NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  freight_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  additional_charges NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  taxable_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  gst_rate NUMERIC(5,2) NOT NULL DEFAULT 12.00,
  tax_treatment TEXT NOT NULL DEFAULT 'INTRA_STATE' CHECK (tax_treatment IN ('INTRA_STATE', 'INTER_STATE')),
  place_of_supply_state TEXT NOT NULL,
  place_of_supply_code TEXT NOT NULL,
  cgst_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  sgst_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  igst_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  paid_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  balance_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  status TEXT NOT NULL DEFAULT 'Unpaid',
  remarks TEXT DEFAULT '',
  created_by_id INTEGER REFERENCES users(id),
  updated_by_id INTEGER REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS invoices_active_trip_idx ON invoices (trip_id) WHERE trip_id IS NOT NULL AND status <> 'Cancelled';

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS lr_number TEXT DEFAULT '';
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS material_description TEXT DEFAULT '';
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS hsn_code TEXT DEFAULT '';
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS hsn_description TEXT DEFAULT '';

CREATE TABLE IF NOT EXISTS invoice_payments (
  id SERIAL PRIMARY KEY,
  payment_code TEXT NOT NULL UNIQUE,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id),
  shipper_id INTEGER NOT NULL REFERENCES shippers(id),
  payment_date DATE NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  payment_mode TEXT NOT NULL DEFAULT 'NEFT/RTGS',
  reference_number TEXT DEFAULT '',
  remarks TEXT DEFAULT '',
  created_by_id INTEGER REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bills (
  id SERIAL PRIMARY KEY,
  bill_number TEXT NOT NULL UNIQUE,
  bill_date DATE NOT NULL,
  due_date DATE NOT NULL,
  payee_type TEXT NOT NULL DEFAULT 'OWNER' CHECK (payee_type IN ('OWNER', 'BROKER')),
  owner_id INTEGER REFERENCES truck_owners(id),
  broker_id INTEGER REFERENCES brokers(id),
  trip_id INTEGER REFERENCES trips(id),
  vehicle_number TEXT DEFAULT '',
  driver_name TEXT DEFAULT '',
  loading_location TEXT DEFAULT '',
  unloading_location TEXT DEFAULT '',
  truck_hire_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  additional_charges NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  deductions NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  gross_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  tds_applicable BOOLEAN NOT NULL DEFAULT TRUE,
  tds_rate NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  tds_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  net_payable NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  paid_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  balance_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  payment_status TEXT NOT NULL DEFAULT 'Unpaid',
  remarks TEXT DEFAULT '',
  created_by_id INTEGER REFERENCES users(id),
  updated_by_id INTEGER REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS bills_active_trip_payee_idx ON bills (trip_id, payee_type) WHERE trip_id IS NOT NULL AND payment_status <> 'Cancelled';

CREATE TABLE IF NOT EXISTS bill_payments (
  id SERIAL PRIMARY KEY,
  payment_code TEXT NOT NULL UNIQUE,
  bill_id INTEGER NOT NULL REFERENCES bills(id),
  payment_date DATE NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  payment_mode TEXT NOT NULL DEFAULT 'NEFT/RTGS',
  reference_number TEXT DEFAULT '',
  remarks TEXT DEFAULT '',
  created_by_id INTEGER REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS documents (
  id SERIAL PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id INTEGER NOT NULL,
  document_type TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  storage_provider TEXT NOT NULL DEFAULT 'LOCAL_VAULT',
  storage_path TEXT NOT NULL,
  uploaded_by_id INTEGER REFERENCES users(id),
  uploaded_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id),
  user_name TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id INTEGER,
  entity_code TEXT DEFAULT '',
  summary TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
`;

function resolveDatabaseUrl(): string {
  return (
    process.env.DATABASE_URL?.trim() ||
    process.env.POSTGRES_URL?.trim() ||
    process.env.POSTGRES_PRISMA_URL?.trim() ||
    process.env.DATABASE_URL_UNPOOLED?.trim() ||
    process.env.SUPABASE_DB_URL?.trim() ||
    ""
  );
}

function isServerlessReadOnly(): boolean {
  return Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.AWS_LAMBDA_FUNCTION_NAME
  );
}

function isPathInsideTmp(targetPath: string): boolean {
  const tmpRoot = path.resolve(os.tmpdir());
  const resolved = path.resolve(targetPath);
  return (
    resolved === tmpRoot ||
    resolved.startsWith(tmpRoot + path.sep) ||
    resolved.startsWith("/tmp/")
  );
}

function resolvePgliteDir(): { dataDir: string; isTempFallback: boolean } {
  const tmpDir = path.join(os.tmpdir(), "freightflow-pgdata");
  const explicitDir = process.env.PGLITE_DATA_DIR?.trim();
  if (explicitDir) {
    const abs = path.resolve(process.cwd(), explicitDir);
    if (!isServerlessReadOnly() || isPathInsideTmp(abs)) {
      try {
        fs.mkdirSync(abs, { recursive: true });
        return { dataDir: abs, isTempFallback: isPathInsideTmp(abs) };
      } catch {
        // Read-only filesystem fallback
      }
    }
    fs.mkdirSync(tmpDir, { recursive: true });
    return { dataDir: tmpDir, isTempFallback: true };
  }

  if (isServerlessReadOnly()) {
    fs.mkdirSync(tmpDir, { recursive: true });
    return { dataDir: tmpDir, isTempFallback: true };
  }

  const localDir = path.resolve(process.cwd(), ".data/pgdata");
  try {
    fs.mkdirSync(localDir, { recursive: true });
    return { dataDir: localDir, isTempFallback: false };
  } catch {
    fs.mkdirSync(tmpDir, { recursive: true });
    return { dataDir: tmpDir, isTempFallback: true };
  }
}

async function initializeSchemaAndAdmin() {
  const state = g.__freightflowDb!;
  const databaseUrl = resolveDatabaseUrl();

  if (databaseUrl) {
    const isLocalHost =
      databaseUrl.includes("localhost") || databaseUrl.includes("127.0.0.1");
    const disableSsl = databaseUrl.includes("sslmode=disable");
    const pool = new Pool({
      connectionString: databaseUrl,
      ssl: !isLocalHost && !disableSsl ? { rejectUnauthorized: false } : undefined,
    });
    state.pgClient = pool;
    state.db = drizzlePg(pool, { schema });
    state.storageMode = "POSTGRES_URL";
    await pool.query(INIT_SQL);
  } else {
    const { dataDir, isTempFallback } = resolvePgliteDir();
    const pglite = new PGlite(dataDir);
    await pglite.waitReady;
    state.pgClient = pglite;
    state.db = drizzlePglite(pglite, { schema }) as unknown as AppDatabase;
    state.storageMode = isTempFallback
      ? "PGLITE_TMP (Set DATABASE_URL in Vercel Env for permanent DB)"
      : "PGLITE_LOCAL";
    await pglite.exec(INIT_SQL);
  }

  // Bootstrap singleton Admin & Company Settings only if empty
  const existingUsers = await state.db!.select().from(schema.users).limit(1);
  if (existingUsers.length === 0) {
    const adminPasswordHash = await bcrypt.hash("Admin@123", 10);
    const [admin] = await state.db!
      .insert(schema.users)
      .values({
        name: "Bharathi",
        username: "bharathi",
        email: "operationsshlogistics@gmail.com",
        phone: "9940414444, 9176169001",
        designation: "Operation Manager",
        companyName: "Southern Haul Logistics",
        address: "Plot No : 1016, North Sipcot Road, TNHB, Pappankuppam, Gummidipoondi, Chennai-601201",
        landmark: "Opposite To Aachi Masala Company",
        passwordHash: adminPasswordHash,
        role: "ADMIN",
        isActive: true,
        permissions: ADMIN_PERMISSIONS,
      })
      .returning();

    await state.db!
      .insert(schema.companySettings)
      .values({
        id: 1,
        updatedById: admin.id,
      })
      .onConflictDoNothing();
  } else {
    // Safely upgrade starter placeholder Admin/Company defaults to Southern Haul Logistics profile if untouched
    await state.db!
      .update(schema.users)
      .set({
        name: "Bharathi",
        username: "bharathi",
        email: "operationsshlogistics@gmail.com",
        phone: "9940414444, 9176169001",
        designation: "Operation Manager",
        companyName: "Southern Haul Logistics",
        address: "Plot No : 1016, North Sipcot Road, TNHB, Pappankuppam, Gummidipoondi, Chennai-601201",
        landmark: "Opposite To Aachi Masala Company",
        updatedAt: new Date(),
      })
      .where(and(eq(schema.users.role, "ADMIN"), eq(schema.users.name, "System Administrator")));

    await state.db!
      .insert(schema.companySettings)
      .values({ id: 1 })
      .onConflictDoNothing();

    await state.db!
      .update(schema.companySettings)
      .set({
        companyName: "Southern Haul Logistics",
        legalName: "Southern Haul Logistics",
        tagline: "We Level Up Your Delivery",
        address: "Plot No : 1016, North Sipcot Road, TNHB, Pappankuppam, Gummidipoondi",
        landmark: "Opposite To Aachi Masala Company",
        city: "Chennai",
        state: "Tamil Nadu",
        stateCode: "33",
        pinCode: "601201",
        phone: "9940414444, 9176169001",
        email: "operationsshlogistics@gmail.com",
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(schema.companySettings.id, 1),
          eq(schema.companySettings.companyName, "FreightFlow Logistics Pvt. Ltd.")
        )
      );
  }

  // Ensure every existing trip has a unique public tracking reference
  const { sql: sqlTag } = await import("drizzle-orm");
  await state.db!.execute(
    sqlTag`UPDATE trips SET public_tracking_code = 'SHL-' || trip_code WHERE public_tracking_code IS NULL OR public_tracking_code = ''`
  );
}

export async function getDb(): Promise<AppDatabase> {
  const state = g.__freightflowDb!;
  if (!state.initPromise) {
    state.initPromise = initializeSchemaAndAdmin().catch((err) => {
      state.initPromise = undefined;
      throw err;
    });
  }
  await state.initPromise;
  return state.db!;
}

export function getDbMode(): string {
  if (g.__freightflowDb?.storageMode) return g.__freightflowDb.storageMode;
  if (resolveDatabaseUrl()) return "POSTGRES_URL";
  return isServerlessReadOnly()
    ? "PGLITE_TMP (Set DATABASE_URL in Vercel Env for permanent DB)"
    : "PGLITE_LOCAL";
}

export async function generateSequentialCode(
  prefix: string,
  tableName:
    | "leads"
    | "shippers"
    | "truck_owners"
    | "drivers"
    | "brokers"
    | "loads"
    | "trips"
    | "invoice_payments"
    | "bill_payments",
  codeColumn: string,
  executor?: { execute: AppDatabase["execute"] }
): Promise<string> {
  const runner = executor ?? (await getDb());
  const { sql } = await import("drizzle-orm");
  const result = await runner.execute(
    sql.raw(`SELECT COALESCE(MAX(id), 0) AS max_id FROM ${tableName}`)
  );
  const rows = (result as unknown as { rows?: Array<{ max_id?: number | string }> }).rows ?? [];
  const nextNum = Number(rows[0]?.max_id ?? 0) + 1;
  return `${prefix}${String(nextNum).padStart(4, "0")}`;
}
