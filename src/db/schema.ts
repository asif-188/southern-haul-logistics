import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  numeric,
  timestamp,
  jsonb,
  date,
} from "drizzle-orm/pg-core";
import type { CreatorPermissions } from "@/lib/constants";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  username: text("username").default(""),
  email: text("email").notNull().unique(),
  phone: text("phone").default(""),
  designation: text("designation").default(""),
  companyName: text("company_name").default(""),
  address: text("address").default(""),
  landmark: text("landmark").default(""),
  passwordHash: text("password_hash").notNull(),
  loginPasswordEnc: text("login_password_enc").default(""),
  role: text("role").notNull().default("CREATOR"), // 'ADMIN' | 'CREATOR'
  isActive: boolean("is_active").notNull().default(true),
  permissions: jsonb("permissions").$type<CreatorPermissions>().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const companySettings = pgTable("company_settings", {
  id: integer("id").primaryKey().default(1),
  companyName: text("company_name").notNull().default("Southern Haul Logistics"),
  legalName: text("legal_name").notNull().default("Southern Haul Logistics"),
  tagline: text("tagline").notNull().default("We Level Up Your Delivery"),
  address: text("address")
    .notNull()
    .default("Plot No : 1016, North Sipcot Road, TNHB, Pappankuppam, Gummidipoondi"),
  landmark: text("landmark").notNull().default("Opposite To Aachi Masala Company"),
  city: text("city").notNull().default("Chennai"),
  state: text("state").notNull().default("Tamil Nadu"),
  stateCode: text("state_code").notNull().default("33"),
  pinCode: text("pin_code").notNull().default("601201"),
  gstNumber: text("gst_number").notNull().default(""),
  panNumber: text("pan_number").notNull().default(""),
  phone: text("phone").notNull().default("9940414444, 9176169001"),
  email: text("email").notNull().default("operationsshlogistics@gmail.com"),
  bankName: text("bank_name").notNull().default("HDFC Bank"),
  bankAccountNumber: text("bank_account_number").notNull().default("50200012345678"),
  ifscCode: text("ifsc_code").notNull().default("HDFC0000123"),
  bankBranch: text("bank_branch").notNull().default("Mumbai Main"),
  invoicePrefix: text("invoice_prefix").notNull().default("INV-"),
  invoiceNextNumber: integer("invoice_next_number").notNull().default(1),
  billPrefix: text("bill_prefix").notNull().default("BILL-"),
  billNextNumber: integer("bill_next_number").notNull().default(1),
  defaultGstRate: numeric("default_gst_rate", { precision: 5, scale: 2 }).notNull().default("12.00"),
  defaultTdsRateIndividual: numeric("default_tds_rate_individual", { precision: 5, scale: 2 })
    .notNull()
    .default("1.00"),
  defaultTdsRateCompany: numeric("default_tds_rate_company", { precision: 5, scale: 2 })
    .notNull()
    .default("2.00"),
  defaultPaymentTermsDays: integer("default_payment_terms_days").notNull().default(30),
  contactPerson: text("contact_person").notNull().default("Bharathi"),
  contactDesignation: text("contact_designation").notNull().default("Operation Manager"),
  whatsappNumber: text("whatsapp_number").notNull().default("919940414444"),
  googleMapsUrl: text("google_maps_url")
    .notNull()
    .default(
      "https://www.google.com/maps/search/?api=1&query=Plot+No+1016+North+Sipcot+Road+TNHB+Pappankuppam+Gummidipoondi+Chennai+601201"
    ),
  websiteHeroHeadline: text("website_hero_headline")
    .notNull()
    .default("We Level Up Your Delivery."),
  websiteHeroSubheadline: text("website_hero_subheadline")
    .notNull()
    .default(
      "Reliable Full Truck Load, Part Load, Industrial & Dedicated Fleet road transport across India from Gummidipoondi, Chennai — with live shipment tracking and verified POD."
    ),
  websiteAboutText: text("website_about_text")
    .notNull()
    .default(
      "Southern Haul Logistics is a Chennai-based road transport and freight management partner delivering industrial, commercial, and dedicated fleet cargo across India. Located at North Sipcot Road, Gummidipoondi (Opposite to Aachi Masala Company), our operations team ensures on-time dispatch, transparent shipment milestones, and prompt Proof of Delivery."
    ),
  websiteWhyChooseText: text("website_why_choose_text")
    .notNull()
    .default(
      "Real-time ERP-synced LR & Trip tracking\nDirect fleet & verified partner truck network\nDedicated Operation Manager support\nSafe handling for industrial & commercial freight\nAuthorized digital POD access on delivery"
    ),
  updatedById: integer("updated_by_id").references(() => users.id),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const shippers = pgTable("shippers", {
  id: serial("id").primaryKey(),
  customerCode: text("customer_code").notNull().unique(),
  companyName: text("company_name").notNull(),
  contactPerson: text("contact_person").notNull(),
  mobile: text("mobile").notNull(),
  email: text("email").default(""),
  billingAddress: text("billing_address").notNull(),
  officeAddress: text("office_address").default(""),
  gstNumber: text("gst_number").default(""),
  panNumber: text("pan_number").default(""),
  state: text("state").notNull(),
  stateCode: text("state_code").notNull(),
  pinCode: text("pin_code").default(""),
  customerType: text("customer_type").notNull().default("Corporate"),
  openingBalance: numeric("opening_balance", { precision: 14, scale: 2 }).notNull().default("0.00"),
  paymentTerms: text("payment_terms").notNull().default("Net 30"),
  creditLimit: numeric("credit_limit", { precision: 14, scale: 2 }).notNull().default("0.00"),
  remarks: text("remarks").default(""),
  sourceLeadId: integer("source_lead_id"),
  createdById: integer("created_by_id").references(() => users.id),
  updatedById: integer("updated_by_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const leads = pgTable("leads", {
  id: serial("id").primaryKey(),
  leadCode: text("lead_code").notNull().unique(),
  companyName: text("company_name").notNull(),
  contactPerson: text("contact_person").notNull(),
  mobile: text("mobile").notNull(),
  email: text("email").default(""),
  gstNumber: text("gst_number").default(""),
  panNumber: text("pan_number").default(""),
  address: text("address").default(""),
  city: text("city").default(""),
  state: text("state").default(""),
  leadSource: text("lead_source").notNull().default("Route Prospecting"),
  assignedCreatorId: integer("assigned_creator_id").references(() => users.id),
  followUpDate: date("follow_up_date"),
  status: text("status").notNull().default("New"),
  remarks: text("remarks").default(""),
  convertedShipperId: integer("converted_shipper_id").references(() => shippers.id),
  convertedAt: timestamp("converted_at"),
  createdById: integer("created_by_id").references(() => users.id),
  updatedById: integer("updated_by_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const truckOwners = pgTable("truck_owners", {
  id: serial("id").primaryKey(),
  ownerCode: text("owner_code").notNull().unique(),
  ownerName: text("owner_name").notNull(),
  companyName: text("company_name").default(""),
  mobile: text("mobile").notNull(),
  email: text("email").default(""),
  address: text("address").default(""),
  panNumber: text("pan_number").default(""),
  gstNumber: text("gst_number").default(""),
  bankAccountName: text("bank_account_name").default(""),
  bankAccountNumber: text("bank_account_number").default(""),
  bankName: text("bank_name").default(""),
  ifscCode: text("ifsc_code").default(""),
  paymentDetails: text("payment_details").default(""),
  tdsCategory: text("tds_category").notNull().default("Individual/HUF"), // Individual/HUF | Company/Firm | Exempt
  createdById: integer("created_by_id").references(() => users.id),
  updatedById: integer("updated_by_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const vehicles = pgTable("vehicles", {
  id: serial("id").primaryKey(),
  vehicleNumber: text("vehicle_number").notNull().unique(),
  vehicleType: text("vehicle_type").notNull(),
  capacity: numeric("capacity", { precision: 10, scale: 2 }).notNull(),
  capacityUnit: text("capacity_unit").notNull().default("Ton"),
  numberOfTyres: integer("number_of_tyres").default(10),
  vehicleModel: text("vehicle_model").default(""),
  rcNumber: text("rc_number").default(""),
  rcExpiryDate: date("rc_expiry_date"),
  insuranceExpiryDate: date("insurance_expiry_date"),
  fitnessExpiryDate: date("fitness_expiry_date"),
  permitExpiryDate: date("permit_expiry_date"),
  status: text("status").notNull().default("Available"), // Available | Allocated | On Trip | Under Maintenance | Inactive
  ownerId: integer("owner_id")
    .notNull()
    .references(() => truckOwners.id),
  remarks: text("remarks").default(""),
  createdById: integer("created_by_id").references(() => users.id),
  updatedById: integer("updated_by_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const drivers = pgTable("drivers", {
  id: serial("id").primaryKey(),
  driverCode: text("driver_code").notNull().unique(),
  driverName: text("driver_name").notNull(),
  mobile: text("mobile").notNull(),
  alternateMobile: text("alternate_mobile").default(""),
  address: text("address").default(""),
  panNumber: text("pan_number").default(""),
  licenseNumber: text("license_number").notNull().unique(),
  licenseType: text("license_type").notNull().default("HMV"),
  licenseExpiryDate: date("license_expiry_date"),
  assignedVehicleId: integer("assigned_vehicle_id").references(() => vehicles.id),
  emergencyContact: text("emergency_contact").default(""),
  remarks: text("remarks").default(""),
  createdById: integer("created_by_id").references(() => users.id),
  updatedById: integer("updated_by_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const brokers = pgTable("brokers", {
  id: serial("id").primaryKey(),
  brokerCode: text("broker_code").notNull().unique(),
  brokerName: text("broker_name").notNull(),
  companyName: text("company_name").default(""),
  mobile: text("mobile").notNull(),
  email: text("email").default(""),
  address: text("address").default(""),
  panNumber: text("pan_number").default(""),
  gstNumber: text("gst_number").default(""),
  bankAccountNumber: text("bank_account_number").default(""),
  bankName: text("bank_name").default(""),
  ifscCode: text("ifsc_code").default(""),
  bankDetails: text("bank_details").default(""),
  tdsCategory: text("tds_category").notNull().default("Company/Firm"),
  remarks: text("remarks").default(""),
  createdById: integer("created_by_id").references(() => users.id),
  updatedById: integer("updated_by_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const loads = pgTable("loads", {
  id: serial("id").primaryKey(),
  loadCode: text("load_code").notNull().unique(),
  loadDate: date("load_date").notNull(),
  shipperId: integer("shipper_id")
    .notNull()
    .references(() => shippers.id),
  shipperName: text("shipper_name").notNull(),
  shipperGst: text("shipper_gst").default(""),
  pickupLocation: text("pickup_location").notNull(),
  loadingAddress: text("loading_address").notNull(),
  deliveryLocation: text("delivery_location").notNull(),
  unloadingAddress: text("unloading_address").notNull(),
  materialDescription: text("material_description").notNull(),
  quantity: text("quantity").default(""),
  weightTons: numeric("weight_tons", { precision: 10, scale: 2 }).notNull().default("0.00"),
  numberOfPackages: integer("number_of_packages"),
  expectedLoadingDate: date("expected_loading_date"),
  expectedDeliveryDate: date("expected_delivery_date"),
  rateType: text("rate_type").notNull(), // 'FLAT' | 'PER_TON'
  flatRate: numeric("flat_rate", { precision: 14, scale: 2 }).notNull().default("0.00"),
  ratePerTon: numeric("rate_per_ton", { precision: 14, scale: 2 }).notNull().default("0.00"),
  additionalCharges: numeric("additional_charges", { precision: 14, scale: 2 }).notNull().default("0.00"),
  deductions: numeric("deductions", { precision: 14, scale: 2 }).notNull().default("0.00"),
  totalFreight: numeric("total_freight", { precision: 14, scale: 2 }).notNull().default("0.00"),
  specialInstructions: text("special_instructions").default(""),
  referenceNumber: text("reference_number").default(""),
  remarks: text("remarks").default(""),
  status: text("status").notNull().default("Pending Truck Allocation"),
  createdById: integer("created_by_id").references(() => users.id),
  updatedById: integer("updated_by_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const trips = pgTable("trips", {
  id: serial("id").primaryKey(),
  tripCode: text("trip_code").notNull().unique(),
  publicTrackingCode: text("public_tracking_code").default(""),
  podPublicEnabled: boolean("pod_public_enabled").notNull().default(true),
  podApproved: boolean("pod_approved").notNull().default(false),
  podApprovedDate: date("pod_approved_date"),
  lrNumber: text("lr_number").default(""),
  loadId: integer("load_id")
    .notNull()
    .references(() => loads.id),
  shipperId: integer("shipper_id")
    .notNull()
    .references(() => shippers.id),
  allocationSource: text("allocation_source").notNull().default("DIRECT"), // 'DIRECT' | 'BROKER'
  vehicleId: integer("vehicle_id")
    .notNull()
    .references(() => vehicles.id),
  ownerId: integer("owner_id")
    .notNull()
    .references(() => truckOwners.id),
  driverId: integer("driver_id")
    .notNull()
    .references(() => drivers.id),
  brokerId: integer("broker_id").references(() => brokers.id),
  loadingLocation: text("loading_location").notNull(),
  unloadingLocation: text("unloading_location").notNull(),
  loadingDate: date("loading_date"),
  unloadingDate: date("unloading_date"),
  expectedDeliveryDate: date("expected_delivery_date"),
  actualDeliveryDate: date("actual_delivery_date"),
  materialDetails: text("material_details").notNull(),
  totalWeight: numeric("total_weight", { precision: 10, scale: 2 }).notNull().default("0.00"),
  unloadingWeight: numeric("unloading_weight", { precision: 10, scale: 2 }).notNull().default("0.00"),
  packageCount: integer("package_count"),
  unitRate: numeric("unit_rate", { precision: 14, scale: 2 }).notNull().default("0.00"),
  shipperRate: numeric("shipper_rate", { precision: 14, scale: 2 }).notNull().default("0.00"),
  freightAmount: numeric("freight_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
  truckHireAmount: numeric("truck_hire_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
  billAmount: numeric("bill_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
  advanceAmount: numeric("advance_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
  paidAdvanceDate: date("paid_advance_date"),
  tdsDeduction: numeric("tds_deduction", { precision: 14, scale: 2 }).notNull().default("0.00"),
  deductionAmount: numeric("deduction_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
  balanceAmt: numeric("balance_amt", { precision: 14, scale: 2 }).notNull().default("0.00"),
  paidPodAmount: numeric("paid_pod_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
  podDate: date("pod_date"),
  finalBalance: numeric("final_balance", { precision: 14, scale: 2 }).notNull().default("0.00"),
  brokerCommission: numeric("broker_commission", { precision: 14, scale: 2 }).notNull().default("0.00"),
  additionalExpenses: numeric("additional_expenses", { precision: 14, scale: 2 }).notNull().default("0.00"),
  status: text("status").notNull().default("Truck Allocated"),
  remarks: text("remarks").default(""),
  // Vehicle GST Tracker fields
  ewayBillNumber: text("eway_bill_number").default(""),
  ewayBillExpiryDate: date("eway_bill_expiry_date"),
  ownerGstVerified: boolean("owner_gst_verified").notNull().default(false),
  gstComplianceVerified: boolean("gst_compliance_verified").notNull().default(false),
  gstComplianceRemarks: text("gst_compliance_remarks").default(""),
  createdById: integer("created_by_id").references(() => users.id),
  updatedById: integer("updated_by_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const invoices = pgTable("invoices", {
  id: serial("id").primaryKey(),
  invoiceNumber: text("invoice_number").notNull().unique(),
  invoiceDate: date("invoice_date").notNull(),
  dueDate: date("due_date").notNull(),
  shipperId: integer("shipper_id")
    .notNull()
    .references(() => shippers.id),
  loadId: integer("load_id").references(() => loads.id),
  tripId: integer("trip_id").references(() => trips.id),
  lrNumber: text("lr_number").default(""),
  vehicleNumber: text("vehicle_number").default(""),
  loadingLocation: text("loading_location").default(""),
  unloadingLocation: text("unloading_location").default(""),
  materialDescription: text("material_description").default(""),
  hsnCode: text("hsn_code").default(""),
  hsnDescription: text("hsn_description").default(""),
  serviceDescription: text("service_description").notNull(),
  quantityWeight: text("quantity_weight").default(""),
  rateType: text("rate_type").notNull().default("FLAT"),
  rate: numeric("rate", { precision: 14, scale: 2 }).notNull().default("0.00"),
  freightAmount: numeric("freight_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
  additionalCharges: numeric("additional_charges", { precision: 14, scale: 2 }).notNull().default("0.00"),
  taxableAmount: numeric("taxable_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
  gstRate: numeric("gst_rate", { precision: 5, scale: 2 }).notNull().default("12.00"),
  taxTreatment: text("tax_treatment").notNull().default("INTRA_STATE"), // 'INTRA_STATE' | 'INTER_STATE'
  placeOfSupplyState: text("place_of_supply_state").notNull(),
  placeOfSupplyCode: text("place_of_supply_code").notNull(),
  cgstAmount: numeric("cgst_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
  sgstAmount: numeric("sgst_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
  igstAmount: numeric("igst_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
  totalAmount: numeric("total_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
  paidAmount: numeric("paid_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
  balanceAmount: numeric("balance_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
  status: text("status").notNull().default("Unpaid"), // Unpaid | Partially Paid | Paid | Cancelled
  remarks: text("remarks").default(""),
  createdById: integer("created_by_id").references(() => users.id),
  updatedById: integer("updated_by_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const invoicePayments = pgTable("invoice_payments", {
  id: serial("id").primaryKey(),
  paymentCode: text("payment_code").notNull().unique(),
  invoiceId: integer("invoice_id")
    .notNull()
    .references(() => invoices.id),
  shipperId: integer("shipper_id")
    .notNull()
    .references(() => shippers.id),
  paymentDate: date("payment_date").notNull(),
  amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
  paymentMode: text("payment_mode").notNull().default("NEFT/RTGS"),
  referenceNumber: text("reference_number").default(""),
  remarks: text("remarks").default(""),
  createdById: integer("created_by_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const bills = pgTable("bills", {
  id: serial("id").primaryKey(),
  billNumber: text("bill_number").notNull().unique(),
  billDate: date("bill_date").notNull(),
  dueDate: date("due_date").notNull(),
  payeeType: text("payee_type").notNull().default("OWNER"), // 'OWNER' | 'BROKER'
  ownerId: integer("owner_id").references(() => truckOwners.id),
  brokerId: integer("broker_id").references(() => brokers.id),
  tripId: integer("trip_id").references(() => trips.id),
  vehicleNumber: text("vehicle_number").default(""),
  driverName: text("driver_name").default(""),
  loadingLocation: text("loading_location").default(""),
  unloadingLocation: text("unloading_location").default(""),
  truckHireAmount: numeric("truck_hire_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
  additionalCharges: numeric("additional_charges", { precision: 14, scale: 2 }).notNull().default("0.00"),
  deductions: numeric("deductions", { precision: 14, scale: 2 }).notNull().default("0.00"),
  grossAmount: numeric("gross_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
  tdsApplicable: boolean("tds_applicable").notNull().default(true),
  tdsRate: numeric("tds_rate", { precision: 5, scale: 2 }).notNull().default("0.00"),
  tdsAmount: numeric("tds_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
  netPayable: numeric("net_payable", { precision: 14, scale: 2 }).notNull().default("0.00"),
  paidAmount: numeric("paid_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
  balanceAmount: numeric("balance_amount", { precision: 14, scale: 2 }).notNull().default("0.00"),
  paymentStatus: text("payment_status").notNull().default("Unpaid"), // Unpaid | Partially Paid | Paid | Cancelled
  remarks: text("remarks").default(""),
  createdById: integer("created_by_id").references(() => users.id),
  updatedById: integer("updated_by_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const billPayments = pgTable("bill_payments", {
  id: serial("id").primaryKey(),
  paymentCode: text("payment_code").notNull().unique(),
  billId: integer("bill_id")
    .notNull()
    .references(() => bills.id),
  paymentDate: date("payment_date").notNull(),
  amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
  paymentMode: text("payment_mode").notNull().default("NEFT/RTGS"),
  referenceNumber: text("reference_number").default(""),
  remarks: text("remarks").default(""),
  createdById: integer("created_by_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const documents = pgTable("documents", {
  id: serial("id").primaryKey(),
  entityType: text("entity_type").notNull(),
  entityId: integer("entity_id").notNull(),
  documentType: text("document_type").notNull(),
  fileName: text("file_name").notNull(),
  mimeType: text("mime_type").notNull(),
  fileSize: integer("file_size").notNull(),
  storageProvider: text("storage_provider").notNull().default("LOCAL_VAULT"), // 'SUPABASE' | 'LOCAL_VAULT'
  storagePath: text("storage_path").notNull(),
  uploadedById: integer("uploaded_by_id").references(() => users.id),
  uploadedAt: timestamp("uploaded_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const auditLogs = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id),
  userName: text("user_name").notNull(),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: integer("entity_id"),
  entityCode: text("entity_code").default(""),
  summary: text("summary").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
