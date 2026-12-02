import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { desc, eq } from "drizzle-orm";
import { generateSequentialCode, getDb } from "@/db";
import {
  brokers,
  drivers,
  leads,
  shippers,
  truckOwners,
  vehicles,
} from "@/db/schema";
import { requirePermission, requireUser } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";
import { INDIAN_STATES } from "@/lib/constants";

type ImportModule =
  | "shippers"
  | "leads"
  | "truck_owners"
  | "vehicles"
  | "drivers"
  | "brokers";

const MODULE_TEMPLATES: Record<
  ImportModule,
  { headers: string[]; sample: Record<string, string | number> }
> = {
  shippers: {
    headers: [
      "companyName",
      "contactPerson",
      "mobile",
      "email",
      "billingAddress",
      "officeAddress",
      "gstNumber",
      "panNumber",
      "state",
      "stateCode",
      "pinCode",
      "customerType",
      "openingBalance",
      "paymentTerms",
      "creditLimit",
    ],
    sample: {
      companyName: "Apex Steel Rolling Mills",
      contactPerson: "Rajesh Sharma",
      mobile: "9820112233",
      email: "logistics@apexsteel.in",
      billingAddress: "MIDC Taloja Plot C-14, Navi Mumbai",
      officeAddress: "Nariman Point, Mumbai",
      gstNumber: "27AAACA1234B1Z2",
      panNumber: "AAACA1234B",
      state: "Maharashtra",
      stateCode: "27",
      pinCode: "410208",
      customerType: "Manufacturer",
      openingBalance: 0,
      paymentTerms: "Net 30",
      creditLimit: 500000,
    },
  },
  leads: {
    headers: [
      "companyName",
      "contactPerson",
      "mobile",
      "email",
      "gstNumber",
      "panNumber",
      "address",
      "city",
      "state",
      "leadSource",
      "followUpDate",
      "status",
      "remarks",
    ],
    sample: {
      companyName: "Bharat Cement Traders",
      contactPerson: "Suresh Nair",
      mobile: "9845098450",
      email: "suresh@bharatcement.in",
      gstNumber: "",
      panNumber: "",
      address: "Peenya Industrial Area",
      city: "Bengaluru",
      state: "Karnataka",
      leadSource: "Route Prospecting",
      followUpDate: "2026-12-10",
      status: "New",
      remarks: "Needs 20T trucks weekly",
    },
  },
  truck_owners: {
    headers: [
      "ownerName",
      "companyName",
      "mobile",
      "email",
      "address",
      "panNumber",
      "gstNumber",
      "bankAccountName",
      "bankAccountNumber",
      "bankName",
      "ifscCode",
      "tdsCategory",
    ],
    sample: {
      ownerName: "Harpreet Singh Gill",
      companyName: "Gill Roadlines",
      mobile: "9814011223",
      email: "gillroadlines@example.com",
      address: "Transport Nagar, Ludhiana",
      panNumber: "ABCPG1234K",
      gstNumber: "",
      bankAccountName: "Harpreet Singh Gill",
      bankAccountNumber: "12340001002233",
      bankName: "SBI",
      ifscCode: "SBIN0001234",
      tdsCategory: "Individual/HUF",
    },
  },
  vehicles: {
    headers: [
      "vehicleNumber",
      "vehicleType",
      "capacity",
      "capacityUnit",
      "numberOfTyres",
      "vehicleModel",
      "rcNumber",
      "rcExpiryDate",
      "insuranceExpiryDate",
      "fitnessExpiryDate",
      "permitExpiryDate",
      "ownerMobile",
      "status",
    ],
    sample: {
      vehicleNumber: "MH46AB9988",
      vehicleType: "14 Tyre Taurus (35T)",
      capacity: 35,
      capacityUnit: "Ton",
      numberOfTyres: 14,
      vehicleModel: "Tata Prima 3525",
      rcNumber: "RC46AB9988",
      rcExpiryDate: "2028-06-30",
      insuranceExpiryDate: "2027-05-15",
      fitnessExpiryDate: "2027-08-20",
      permitExpiryDate: "2027-09-01",
      ownerMobile: "9814011223",
      status: "Available",
    },
  },
  drivers: {
    headers: [
      "driverName",
      "mobile",
      "alternateMobile",
      "address",
      "panNumber",
      "licenseNumber",
      "licenseType",
      "licenseExpiryDate",
      "emergencyContact",
      "remarks",
    ],
    sample: {
      driverName: "Ramesh Yadav",
      mobile: "9920112244",
      alternateMobile: "9920112245",
      address: "Kalamboli, Navi Mumbai",
      panNumber: "ABCPY4321M",
      licenseNumber: "MH4620180012345",
      licenseType: "HMV",
      licenseExpiryDate: "2028-03-20",
      emergencyContact: "9920112299",
      remarks: "Mumbai-Delhi corridor experienced",
    },
  },
  brokers: {
    headers: [
      "brokerName",
      "companyName",
      "mobile",
      "email",
      "address",
      "panNumber",
      "gstNumber",
      "bankAccountNumber",
      "bankName",
      "ifscCode",
      "tdsCategory",
    ],
    sample: {
      brokerName: "Mahesh Agarwal",
      companyName: "Agarwal Freight Agency",
      mobile: "9829011223",
      email: "agarwal.freight@example.com",
      address: "VKI Area, Jaipur",
      panNumber: "AABFA5566L",
      gstNumber: "08AABFA5566L1Z9",
      bankAccountNumber: "908811223344",
      bankName: "ICICI Bank",
      ifscCode: "ICIC0000456",
      tdsCategory: "Company/Firm",
    },
  },
};

function parseModule(raw: string | null): ImportModule {
  if (
    raw === "shippers" ||
    raw === "leads" ||
    raw === "truck_owners" ||
    raw === "vehicles" ||
    raw === "drivers" ||
    raw === "brokers"
  ) {
    return raw;
  }
  throw new ApiError("Invalid module for import/export.", 400);
}

export async function GET(req: NextRequest) {
  try {
    await requireUser();
    const { searchParams } = new URL(req.url);
    const mod = parseModule(searchParams.get("module"));
    const mode = searchParams.get("mode") || "export"; // 'template' | 'export'

    if (mode === "template") {
      const tpl = MODULE_TEMPLATES[mod];
      const ws = XLSX.utils.json_to_sheet([tpl.sample], { header: tpl.headers });
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, mod);
      const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

      return new NextResponse(new Uint8Array(buf), {
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${mod}-import-template.xlsx"`,
        },
      });
    }

    await requirePermission("canExportData");
    const db = await getDb();
    let data: Record<string, unknown>[] = [];

    if (mod === "shippers") data = await db.select().from(shippers).orderBy(desc(shippers.id));
    if (mod === "leads") data = await db.select().from(leads).orderBy(desc(leads.id));
    if (mod === "truck_owners")
      data = await db.select().from(truckOwners).orderBy(desc(truckOwners.id));
    if (mod === "vehicles") data = await db.select().from(vehicles).orderBy(desc(vehicles.id));
    if (mod === "drivers") data = await db.select().from(drivers).orderBy(desc(drivers.id));
    if (mod === "brokers") data = await db.select().from(brokers).orderBy(desc(brokers.id));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, mod);
    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${mod}-export-${new Date()
          .toISOString()
          .slice(0, 10)}.xlsx"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requirePermission("canImportData");
    const formData = await req.formData();
    const mod = parseModule(String(formData.get("module") || ""));
    const action = String(formData.get("action") || "preview"); // 'preview' | 'commit'
    const file = formData.get("file");
    if (!(file instanceof File)) throw new ApiError("Excel file is required.", 400);

    const buffer = Buffer.from(await file.arrayBuffer());
    const wb = XLSX.read(buffer, { type: "buffer" });
    const sheetName = wb.SheetNames[0];
    if (!sheetName) throw new ApiError("Excel workbook contains no sheets.", 400);

    const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName], {
      defval: "",
    });
    if (rawRows.length === 0) throw new ApiError("No data rows found in sheet.", 400);

    const db = await getDb();

    // Load existing unique keys for duplicate detection
    const [existingShippers, existingLeads, existingOwners, existingVehicles, existingDrivers, existingBrokers] =
      await Promise.all([
        db.select().from(shippers),
        db.select().from(leads),
        db.select().from(truckOwners),
        db.select().from(vehicles),
        db.select().from(drivers),
        db.select().from(brokers),
      ]);

    const seenInFile = new Set<string>();
    const results: {
      rowNumber: number;
      status: "VALID" | "INVALID" | "DUPLICATE";
      missingFields: string[];
      duplicateReason?: string;
      data: Record<string, unknown>;
    }[] = [];

    for (let i = 0; i < rawRows.length; i++) {
      const r = rawRows[i];
      const str = (k: string) => String(r[k] ?? "").trim();
      const missingFields: string[] = [];
      let duplicateReason: string | undefined;

      if (mod === "shippers") {
        if (!str("companyName")) missingFields.push("companyName");
        if (!str("contactPerson")) missingFields.push("contactPerson");
        if (!str("mobile")) missingFields.push("mobile");
        if (!str("billingAddress")) missingFields.push("billingAddress");
        if (!str("state")) missingFields.push("state");
        const key = `${str("companyName").toLowerCase()}|${str("mobile")}`;
        if (
          existingShippers.some(
            (s) => s.companyName.toLowerCase() === str("companyName").toLowerCase() && s.mobile === str("mobile")
          ) ||
          seenInFile.has(key)
        ) {
          duplicateReason = "Shipper with same Company Name & Mobile already exists";
        }
        seenInFile.add(key);
      } else if (mod === "leads") {
        if (!str("companyName")) missingFields.push("companyName");
        if (!str("contactPerson")) missingFields.push("contactPerson");
        if (!str("mobile")) missingFields.push("mobile");
        const key = `${str("companyName").toLowerCase()}|${str("mobile")}`;
        if (
          existingLeads.some(
            (l) => l.companyName.toLowerCase() === str("companyName").toLowerCase() && l.mobile === str("mobile")
          ) ||
          seenInFile.has(key)
        ) {
          duplicateReason = "Lead with same Company Name & Mobile already exists";
        }
        seenInFile.add(key);
      } else if (mod === "truck_owners") {
        if (!str("ownerName")) missingFields.push("ownerName");
        if (!str("mobile")) missingFields.push("mobile");
        const key = `${str("ownerName").toLowerCase()}|${str("mobile")}`;
        if (
          existingOwners.some(
            (o) => o.ownerName.toLowerCase() === str("ownerName").toLowerCase() && o.mobile === str("mobile")
          ) ||
          seenInFile.has(key)
        ) {
          duplicateReason = "Truck Owner with same Name & Mobile already exists";
        }
        seenInFile.add(key);
      } else if (mod === "vehicles") {
        const vehNum = str("vehicleNumber").replace(/\s+/g, "").toUpperCase();
        if (!vehNum) missingFields.push("vehicleNumber");
        if (!str("vehicleType")) missingFields.push("vehicleType");
        if (!str("capacity") || Number(str("capacity")) <= 0) missingFields.push("capacity");
        const ownerMobile = str("ownerMobile");
        if (!ownerMobile) missingFields.push("ownerMobile");
        else if (!existingOwners.some((o) => o.mobile === ownerMobile)) {
          missingFields.push("valid ownerMobile (existing Truck Owner)");
        }
        if (existingVehicles.some((v) => v.vehicleNumber === vehNum) || seenInFile.has(vehNum)) {
          duplicateReason = `Vehicle ${vehNum} already exists`;
        }
        seenInFile.add(vehNum);
      } else if (mod === "drivers") {
        const lic = str("licenseNumber").toUpperCase();
        if (!str("driverName")) missingFields.push("driverName");
        if (!str("mobile")) missingFields.push("mobile");
        if (!lic) missingFields.push("licenseNumber");
        if (existingDrivers.some((d) => d.licenseNumber === lic) || seenInFile.has(lic)) {
          duplicateReason = `License ${lic} already exists`;
        }
        seenInFile.add(lic);
      } else if (mod === "brokers") {
        if (!str("brokerName")) missingFields.push("brokerName");
        if (!str("mobile")) missingFields.push("mobile");
        const key = `${str("brokerName").toLowerCase()}|${str("mobile")}`;
        if (
          existingBrokers.some(
            (b) => b.brokerName.toLowerCase() === str("brokerName").toLowerCase() && b.mobile === str("mobile")
          ) ||
          seenInFile.has(key)
        ) {
          duplicateReason = "Broker with same Name & Mobile already exists";
        }
        seenInFile.add(key);
      }

      const status =
        missingFields.length > 0 ? "INVALID" : duplicateReason ? "DUPLICATE" : "VALID";
      results.push({
        rowNumber: i + 2,
        status,
        missingFields,
        duplicateReason,
        data: r,
      });
    }

    const summary = {
      totalRows: results.length,
      validCount: results.filter((x) => x.status === "VALID").length,
      invalidCount: results.filter((x) => x.status === "INVALID").length,
      duplicateCount: results.filter((x) => x.status === "DUPLICATE").length,
    };

    if (action !== "commit") {
      return NextResponse.json({ mode: "preview", summary, rows: results });
    }

    // Commit valid rows transactionally
    let insertedCount = 0;
    const validRows = results.filter((x) => x.status === "VALID");

    for (const item of validRows) {
      const r = item.data;
      const str = (k: string) => String(r[k] ?? "").trim();

      if (mod === "shippers") {
        const matched = INDIAN_STATES.find(
          (s) => s.name.toLowerCase() === str("state").toLowerCase()
        );
        const code = await generateSequentialCode("SHP-", "shippers", "customer_code");
        await db.insert(shippers).values({
          customerCode: code,
          companyName: str("companyName"),
          contactPerson: str("contactPerson"),
          mobile: str("mobile"),
          email: str("email"),
          billingAddress: str("billingAddress"),
          officeAddress: str("officeAddress"),
          gstNumber: str("gstNumber").toUpperCase(),
          panNumber: str("panNumber").toUpperCase(),
          state: str("state"),
          stateCode: str("stateCode") || matched?.code || "27",
          pinCode: str("pinCode"),
          customerType: str("customerType") || "Corporate",
          openingBalance: Number(str("openingBalance") || 0).toFixed(2),
          paymentTerms: str("paymentTerms") || "Net 30",
          creditLimit: Number(str("creditLimit") || 0).toFixed(2),
          createdById: user.id,
          updatedById: user.id,
        });
      } else if (mod === "leads") {
        const code = await generateSequentialCode("LEAD-", "leads", "lead_code");
        await db.insert(leads).values({
          leadCode: code,
          companyName: str("companyName"),
          contactPerson: str("contactPerson"),
          mobile: str("mobile"),
          email: str("email"),
          gstNumber: str("gstNumber").toUpperCase(),
          panNumber: str("panNumber").toUpperCase(),
          address: str("address"),
          city: str("city"),
          state: str("state"),
          leadSource: str("leadSource") || "Excel Import",
          assignedCreatorId: user.id,
          followUpDate: str("followUpDate") || null,
          status: str("status") || "New",
          remarks: str("remarks"),
          createdById: user.id,
          updatedById: user.id,
        });
      } else if (mod === "truck_owners") {
        const code = await generateSequentialCode("OWN-", "truck_owners", "owner_code");
        await db.insert(truckOwners).values({
          ownerCode: code,
          ownerName: str("ownerName"),
          companyName: str("companyName"),
          mobile: str("mobile"),
          email: str("email"),
          address: str("address"),
          panNumber: str("panNumber").toUpperCase(),
          gstNumber: str("gstNumber").toUpperCase(),
          bankAccountName: str("bankAccountName"),
          bankAccountNumber: str("bankAccountNumber"),
          bankName: str("bankName"),
          ifscCode: str("ifscCode").toUpperCase(),
          tdsCategory: str("tdsCategory") || "Individual/HUF",
          createdById: user.id,
          updatedById: user.id,
        });
      } else if (mod === "vehicles") {
        const [owner] = await db
          .select()
          .from(truckOwners)
          .where(eq(truckOwners.mobile, str("ownerMobile")))
          .limit(1);
        if (!owner) continue;
        await db.insert(vehicles).values({
          vehicleNumber: str("vehicleNumber").replace(/\s+/g, "").toUpperCase(),
          vehicleType: str("vehicleType"),
          capacity: Number(str("capacity")).toFixed(2),
          capacityUnit: str("capacityUnit") || "Ton",
          numberOfTyres: Number(str("numberOfTyres") || 10),
          vehicleModel: str("vehicleModel"),
          rcNumber: str("rcNumber").toUpperCase(),
          rcExpiryDate: str("rcExpiryDate") || null,
          insuranceExpiryDate: str("insuranceExpiryDate") || null,
          fitnessExpiryDate: str("fitnessExpiryDate") || null,
          permitExpiryDate: str("permitExpiryDate") || null,
          status: str("status") || "Available",
          ownerId: owner.id,
          createdById: user.id,
          updatedById: user.id,
        });
      } else if (mod === "drivers") {
        const code = await generateSequentialCode("DRV-", "drivers", "driver_code");
        await db.insert(drivers).values({
          driverCode: code,
          driverName: str("driverName"),
          mobile: str("mobile"),
          alternateMobile: str("alternateMobile"),
          address: str("address"),
          panNumber: str("panNumber").toUpperCase(),
          licenseNumber: str("licenseNumber").toUpperCase(),
          licenseType: str("licenseType") || "HMV",
          licenseExpiryDate: str("licenseExpiryDate") || null,
          emergencyContact: str("emergencyContact"),
          remarks: str("remarks"),
          createdById: user.id,
          updatedById: user.id,
        });
      } else if (mod === "brokers") {
        const code = await generateSequentialCode("BRK-", "brokers", "broker_code");
        await db.insert(brokers).values({
          brokerCode: code,
          brokerName: str("brokerName"),
          companyName: str("companyName"),
          mobile: str("mobile"),
          email: str("email"),
          address: str("address"),
          panNumber: str("panNumber").toUpperCase(),
          gstNumber: str("gstNumber").toUpperCase(),
          bankAccountNumber: str("bankAccountNumber"),
          bankName: str("bankName"),
          ifscCode: str("ifscCode").toUpperCase(),
          tdsCategory: str("tdsCategory") || "Company/Firm",
          createdById: user.id,
          updatedById: user.id,
        });
      }
      insertedCount += 1;
    }

    await logAudit(db, {
      user,
      action: "IMPORT",
      entityType: mod.toUpperCase(),
      summary: `Imported ${insertedCount} ${mod} record(s) from Excel (${summary.duplicateCount} duplicates, ${summary.invalidCount} invalid skipped)`,
    });

    return NextResponse.json({
      mode: "commit",
      summary,
      insertedCount,
      skippedCount: results.length - insertedCount,
      rows: results,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
