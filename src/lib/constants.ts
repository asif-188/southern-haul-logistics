export interface CreatorPermissions {
  canManageLeads: boolean;
  canManageShippers: boolean;
  canManageTruckers: boolean;
  canManageBrokers: boolean;
  canManageLoads: boolean;
  canManageTrips: boolean;
  canUploadDocuments: boolean;
  canCreateInvoices: boolean;
  canCreateBills: boolean;
  canRecordPayments: boolean;
  canDeleteRecords: boolean;
  canImportData: boolean;
  canExportData: boolean;
  canViewReports: boolean;
}

export const DEFAULT_CREATOR_PERMISSIONS: CreatorPermissions = {
  canManageLeads: true,
  canManageShippers: true,
  canManageTruckers: true,
  canManageBrokers: true,
  canManageLoads: true,
  canManageTrips: true,
  canUploadDocuments: true,
  canCreateInvoices: true,
  canCreateBills: true,
  canRecordPayments: false,
  canDeleteRecords: false,
  canImportData: true,
  canExportData: true,
  canViewReports: true,
};

export const ADMIN_PERMISSIONS: CreatorPermissions = {
  canManageLeads: true,
  canManageShippers: true,
  canManageTruckers: true,
  canManageBrokers: true,
  canManageLoads: true,
  canManageTrips: true,
  canUploadDocuments: true,
  canCreateInvoices: true,
  canCreateBills: true,
  canRecordPayments: true,
  canDeleteRecords: true,
  canImportData: true,
  canExportData: true,
  canViewReports: true,
};

export const INDIAN_STATES: { name: string; code: string }[] = [
  { name: "Andhra Pradesh", code: "37" },
  { name: "Arunachal Pradesh", code: "12" },
  { name: "Assam", code: "18" },
  { name: "Bihar", code: "10" },
  { name: "Chhattisgarh", code: "22" },
  { name: "Delhi", code: "07" },
  { name: "Goa", code: "30" },
  { name: "Gujarat", code: "24" },
  { name: "Haryana", code: "06" },
  { name: "Himachal Pradesh", code: "02" },
  { name: "Jammu & Kashmir", code: "01" },
  { name: "Jharkhand", code: "20" },
  { name: "Karnataka", code: "29" },
  { name: "Kerala", code: "32" },
  { name: "Madhya Pradesh", code: "23" },
  { name: "Maharashtra", code: "27" },
  { name: "Manipur", code: "14" },
  { name: "Meghalaya", code: "17" },
  { name: "Mizoram", code: "15" },
  { name: "Nagaland", code: "13" },
  { name: "Odisha", code: "21" },
  { name: "Punjab", code: "03" },
  { name: "Rajasthan", code: "08" },
  { name: "Sikkim", code: "11" },
  { name: "Tamil Nadu", code: "33" },
  { name: "Telangana", code: "36" },
  { name: "Tripura", code: "16" },
  { name: "Uttar Pradesh", code: "09" },
  { name: "Uttarakhand", code: "05" },
  { name: "West Bengal", code: "19" },
];

export const LEAD_STATUSES = [
  "New",
  "Contacted",
  "Follow-up",
  "Interested",
  "Negotiation",
  "Converted",
  "Lost",
] as const;

export const VEHICLE_STATUSES = [
  "Available",
  "Allocated",
  "On Trip",
  "Under Maintenance",
  "Inactive",
] as const;

export const VEHICLE_TYPES = [
  "32ft MXL Container",
  "32ft SXL Container",
  "20ft Container",
  "24ft Closed Body",
  "14 Tyre Taurus (35T)",
  "12 Tyre Taurus (25T)",
  "10 Tyre Truck (16T)",
  "6 Tyre Open Truck (9T)",
  "40ft Flatbed Trailer",
  "LCV 14ft / Eicher",
  "Tanker",
  "Tipper / Hyva",
] as const;

export const LOAD_STATUSES = [
  "New",
  "Pending Truck Allocation",
  "Truck Allocated",
  "In Transit",
  "Delivered",
  "Completed",
  "Cancelled",
] as const;

export const TRIP_STATUSES = [
  "Truck Pending",
  "Truck Allocated",
  "Loading Pending",
  "Loading Completed",
  "In Transit",
  "Reached Destination",
  "Unloading Pending",
  "Delivered",
  "Completed",
  "Cancelled",
] as const;

export const INVOICE_STATUSES = [
  "Unpaid",
  "Partially Paid",
  "Paid",
  "Cancelled",
] as const;

export const BILL_STATUSES = [
  "Unpaid",
  "Partially Paid",
  "Paid",
  "Cancelled",
] as const;

export const PAYMENT_MODES = [
  "NEFT/RTGS",
  "IMPS",
  "UPI",
  "Cheque",
  "Cash",
] as const;

export const ENTITY_DOCUMENT_TYPES: Record<string, string[]> = {
  SHIPPER: ["GST Certificate", "PAN Card", "Company Documents", "Other Supporting Documents"],
  TRUCK_OWNER: ["PAN Card", "GST Certificate", "TDS Certificate", "Other Documents"],
  VEHICLE: ["RC Copy", "Insurance Copy", "Fitness Certificate", "Permit", "Other Vehicle Documents"],
  DRIVER: ["Driving License", "PAN Card", "Other Documents"],
  BROKER: ["PAN Card", "GST Certificate", "Agreement / KYC", "Other Documents"],
  LOAD: ["Indent / Order Copy", "Packing List", "Other Documents"],
  TRIP: [
    "Loading Proof",
    "Lorry Receipt (LR)",
    "E-Way Bill",
    "Delivery Challan",
    "Proof of Delivery (POD)",
    "Weighbridge Slip",
    "Other Documents",
  ],
  INVOICE: ["Signed Invoice Copy", "Supporting Attachment"],
  BILL: ["Supporting Bill", "Owner / Broker Receipt", "Other Documents"],
};

export const ALLOWED_UPLOAD_EXTENSIONS = [".pdf", ".jpg", ".jpeg", ".png", ".xlsx", ".xls"];
export const ALLOWED_UPLOAD_MIMES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
];
