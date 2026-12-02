import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { generateSequentialCode, getDb } from "@/db";
import { drivers, loads, shippers, trips, truckOwners, vehicles } from "@/db/schema";
import { requirePermission, requireUser } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";
import { round2 } from "@/lib/calculations";

const TRIP_IMPORT_HEADERS = [
  "S.No",
  "Date",
  "LR No",
  "Truck No",
  "Driver No",
  "Transport Name",
  "Shipper Name",
  "From",
  "To",
  "Material",
  "Loading Weight",
  "Unloading Weight",
  "Package No",
  "Rate",
  "Shipper Rate",
  "Trucker Rate",
  "Bill Amt",
  "Advance",
  "Paid Advance Date",
  "TDS Deduction",
  "Deduction",
  "Balance Amt",
  "Paid POD Amt",
  "POD Date",
  "Balance",
] as const;

type HeaderName = (typeof TRIP_IMPORT_HEADERS)[number];

function parseExcelDate(val: unknown): { ok: boolean; iso: string | null } {
  if (val === null || val === undefined || String(val).trim() === "") {
    return { ok: true, iso: null };
  }
  if (typeof val === "number" && Number.isFinite(val)) {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (!parsed || !parsed.y || !parsed.m || !parsed.d) return { ok: false, iso: null };
    const yyyy = String(parsed.y).padStart(4, "0");
    const mm = String(parsed.m).padStart(2, "0");
    const dd = String(parsed.d).padStart(2, "0");
    return { ok: true, iso: `${yyyy}-${mm}-${dd}` };
  }
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return { ok: true, iso: val.toISOString().slice(0, 10) };
  }
  const s = String(val).trim();
  // YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const d = new Date(`${s}T00:00:00Z`);
    return Number.isNaN(d.getTime()) ? { ok: false, iso: null } : { ok: true, iso: s };
  }
  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    if (month < 1 || month > 12 || day < 1 || day > 31) return { ok: false, iso: null };
    const iso = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const d = new Date(`${iso}T00:00:00Z`);
    return Number.isNaN(d.getTime()) ? { ok: false, iso: null } : { ok: true, iso };
  }
  const fallback = new Date(s);
  if (!Number.isNaN(fallback.getTime())) {
    return { ok: true, iso: fallback.toISOString().slice(0, 10) };
  }
  return { ok: false, iso: null };
}

function parseOptionalNumber(val: unknown): { ok: boolean; num: number; provided: boolean } {
  if (val === null || val === undefined || String(val).trim() === "") {
    return { ok: true, num: 0, provided: false };
  }
  const cleaned = String(val).replace(/,/g, "").trim();
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n < 0) {
    return { ok: false, num: 0, provided: true };
  }
  return { ok: true, num: round2(n), provided: true };
}

export async function GET(req: NextRequest) {
  try {
    await requireUser();
    const { searchParams } = new URL(req.url);
    const mode = searchParams.get("mode") || "template";
    if (mode !== "template") {
      throw new ApiError("Invalid mode. Use mode=template.", 400);
    }

    const sampleRow = [
      1,
      "2026-12-01",
      "LR-1001",
      "MH12AB1234",
      "9820011223",
      "Gill Roadlines",
      "Apex Steel Mills",
      "Mumbai",
      "Pune",
      "TMT Steel Coils",
      20,
      19.95,
      150,
      1800,
      36000,
      28000,
      36000,
      15000,
      "2026-12-01",
      280,
      200,
      12520,
      12520,
      "2026-12-02",
      0,
    ];

    const ws = XLSX.utils.aoa_to_sheet([[...TRIP_IMPORT_HEADERS], sampleRow]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Trips Import");
    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="trip-import-template.xlsx"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requirePermission("canManageTrips");
    const formData = await req.formData();
    const action = String(formData.get("action") || "preview"); // 'preview' | 'commit'
    const file = formData.get("file");

    if (!(file instanceof File)) {
      throw new ApiError("Please upload an Excel file (.xlsx or .xls).", 400);
    }
    const ext = path.extname(file.name).toLowerCase();
    if (ext !== ".xlsx" && ext !== ".xls") {
      throw new ApiError("Only .xlsx and .xls Excel files are supported.", 400);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const wb = XLSX.read(buffer, { type: "buffer" });
    const firstSheetName = wb.SheetNames[0];
    if (!firstSheetName) {
      throw new ApiError("The uploaded Excel workbook contains no sheets.", 400);
    }

    const aoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[firstSheetName], {
      header: 1,
      defval: "",
    });
    if (aoa.length < 2) {
      throw new ApiError("Excel file must contain the header row and at least one trip row.", 400);
    }

    const rawHeaders = aoa[0].map((h) => String(h ?? "").trim());
    const headerErrors: string[] = [];
    if (rawHeaders.length < TRIP_IMPORT_HEADERS.length) {
      headerErrors.push(
        `Expected ${TRIP_IMPORT_HEADERS.length} columns in exact order, found ${rawHeaders.length}.`
      );
    }
    for (let idx = 0; idx < TRIP_IMPORT_HEADERS.length; idx++) {
      const expected = TRIP_IMPORT_HEADERS[idx];
      const actual = rawHeaders[idx] ?? "(missing)";
      if (actual !== expected) {
        headerErrors.push(`Column ${idx + 1}: expected "${expected}", found "${actual}"`);
      }
    }
    if (headerErrors.length > 0) {
      throw new ApiError(
        `Invalid Excel headers or column order. ${headerErrors.slice(0, 5).join("; ")}`,
        400
      );
    }

    const db = await getDb();
    const existingTrips = await db.select({ lrNumber: trips.lrNumber }).from(trips);
    const existingLrSet = new Set(
      existingTrips
        .map((t) => (t.lrNumber || "").trim().toUpperCase())
        .filter((lr) => lr.length > 0)
    );
    const seenLrInFile = new Set<string>();

    const numericColumns: HeaderName[] = [
      "Loading Weight",
      "Unloading Weight",
      "Package No",
      "Rate",
      "Shipper Rate",
      "Trucker Rate",
      "Bill Amt",
      "Advance",
      "TDS Deduction",
      "Deduction",
      "Balance Amt",
      "Paid POD Amt",
      "Balance",
    ];

    const parsedRows: {
      rowNumber: number;
      status: "VALID" | "INVALID" | "DUPLICATE";
      errors: string[];
      invalidFields: string[];
      raw: Record<HeaderName, string>;
      mapped: {
        sNo: string;
        date: string | null;
        lrNo: string;
        truckNo: string;
        driverNo: string;
        transportName: string;
        shipperName: string;
        from: string;
        to: string;
        material: string;
        loadingWeight: number;
        unloadingWeight: number;
        packageNo: number | null;
        rate: number;
        shipperRate: number;
        truckerRate: number;
        billAmt: number;
        advance: number;
        paidAdvanceDate: string | null;
        tdsDeduction: number;
        deduction: number;
        balanceAmt: number;
        paidPodAmt: number;
        podDate: string | null;
        balance: number;
      };
    }[] = [];

    for (let r = 1; r < aoa.length; r++) {
      const rowArr = aoa[r];
      // Skip completely empty trailing rows
      const hasAnyValue = rowArr.some((cell) => String(cell ?? "").trim() !== "");
      if (!hasAnyValue) continue;

      const rawObj = {} as Record<HeaderName, string>;
      for (let c = 0; c < TRIP_IMPORT_HEADERS.length; c++) {
        rawObj[TRIP_IMPORT_HEADERS[c]] = String(rowArr[c] ?? "").trim();
      }

      const errors: string[] = [];
      const invalidFields: string[] = [];

      const dateParsed = parseExcelDate(rowArr[1]);
      if (!rawObj["Date"]) {
        errors.push("Date is required");
        invalidFields.push("Date");
      } else if (!dateParsed.ok || !dateParsed.iso) {
        errors.push("Invalid Date format");
        invalidFields.push("Date");
      }

      const lrNo = rawObj["LR No"].toUpperCase();
      if (!lrNo) {
        errors.push("LR No is required");
        invalidFields.push("LR No");
      }

      const truckNo = rawObj["Truck No"].replace(/\s+/g, "").toUpperCase();
      if (!truckNo) {
        errors.push("Truck No is required");
        invalidFields.push("Truck No");
      }

      if (!rawObj["Shipper Name"]) {
        errors.push("Shipper Name is required");
        invalidFields.push("Shipper Name");
      }
      if (!rawObj["From"]) {
        errors.push("From location is required");
        invalidFields.push("From");
      }
      if (!rawObj["To"]) {
        errors.push("To location is required");
        invalidFields.push("To");
      }
      if (!rawObj["Material"]) {
        errors.push("Material is required");
        invalidFields.push("Material");
      }

      const paidAdvDateParsed = parseExcelDate(rowArr[18]);
      if (rawObj["Paid Advance Date"] && !paidAdvDateParsed.ok) {
        errors.push("Invalid Paid Advance Date");
        invalidFields.push("Paid Advance Date");
      }

      const podDateParsed = parseExcelDate(rowArr[23]);
      if (rawObj["POD Date"] && !podDateParsed.ok) {
        errors.push("Invalid POD Date");
        invalidFields.push("POD Date");
      }

      const nums: Record<string, { ok: boolean; num: number; provided: boolean }> = {};
      for (const col of numericColumns) {
        const colIdx = TRIP_IMPORT_HEADERS.indexOf(col);
        const res = parseOptionalNumber(rowArr[colIdx]);
        nums[col] = res;
        if (!res.ok) {
          errors.push(`Invalid number in "${col}"`);
          invalidFields.push(col);
        }
      }

      let isDuplicate = false;
      if (lrNo) {
        if (existingLrSet.has(lrNo)) {
          isDuplicate = true;
          errors.push(`Duplicate LR No "${lrNo}" already exists in database`);
          invalidFields.push("LR No");
        } else if (seenLrInFile.has(lrNo)) {
          isDuplicate = true;
          errors.push(`Duplicate LR No "${lrNo}" appears multiple times in Excel file`);
          invalidFields.push("LR No");
        }
        seenLrInFile.add(lrNo);
      }

      const status: "VALID" | "INVALID" | "DUPLICATE" = isDuplicate
        ? "DUPLICATE"
        : errors.length > 0
        ? "INVALID"
        : "VALID";

      parsedRows.push({
        rowNumber: r + 1,
        status,
        errors,
        invalidFields: Array.from(new Set(invalidFields)),
        raw: rawObj,
        mapped: {
          sNo: rawObj["S.No"],
          date: dateParsed.iso,
          lrNo,
          truckNo,
          driverNo: rawObj["Driver No"],
          transportName: rawObj["Transport Name"],
          shipperName: rawObj["Shipper Name"],
          from: rawObj["From"],
          to: rawObj["To"],
          material: rawObj["Material"],
          loadingWeight: nums["Loading Weight"].num,
          unloadingWeight: nums["Unloading Weight"].num,
          packageNo: nums["Package No"].provided ? Math.round(nums["Package No"].num) : null,
          rate: nums["Rate"].num,
          shipperRate: nums["Shipper Rate"].num,
          truckerRate: nums["Trucker Rate"].num,
          billAmt: nums["Bill Amt"].num,
          advance: nums["Advance"].num,
          paidAdvanceDate: paidAdvDateParsed.iso,
          tdsDeduction: nums["TDS Deduction"].num,
          deduction: nums["Deduction"].num,
          balanceAmt: nums["Balance Amt"].num,
          paidPodAmt: nums["Paid POD Amt"].num,
          podDate: podDateParsed.iso,
          balance: nums["Balance"].num,
        },
      });
    }

    if (parsedRows.length === 0) {
      throw new ApiError("No trip data rows found below the header row.", 400);
    }

    const invalidCount = parsedRows.filter((x) => x.status === "INVALID").length;
    const duplicateCount = parsedRows.filter((x) => x.status === "DUPLICATE").length;
    const validRows = parsedRows.filter((x) => x.status === "VALID");

    if (action !== "commit") {
      return NextResponse.json({
        mode: "preview",
        headers: TRIP_IMPORT_HEADERS,
        summary: {
          totalRows: parsedRows.length,
          validCount: validRows.length,
          invalidCount,
          duplicateCount,
        },
        rows: parsedRows,
      });
    }

    // Bulk commit inside transaction
    let successCount = 0;
    const failedRows: { rowNumber: number; lrNo: string; reason: string }[] = [];

    for (const r of parsedRows) {
      if (r.status !== "VALID") {
        failedRows.push({
          rowNumber: r.rowNumber,
          lrNo: r.mapped.lrNo,
          reason: r.errors.join("; "),
        });
      }
    }

    await db.transaction(async (tx) => {
      const [allShippers, allOwners, allVehicles, allDrivers] = await Promise.all([
        tx.select().from(shippers),
        tx.select().from(truckOwners),
        tx.select().from(vehicles),
        tx.select().from(drivers),
      ]);

      const shipperCache = new Map(
        allShippers.map((s) => [s.companyName.trim().toLowerCase(), s])
      );
      const ownerCache = new Map(
        allOwners.map((o) => [
          (o.companyName || o.ownerName).trim().toLowerCase(),
          o,
        ])
      );
      const ownerNameCache = new Map(
        allOwners.map((o) => [o.ownerName.trim().toLowerCase(), o])
      );
      const vehicleCache = new Map(
        allVehicles.map((v) => [v.vehicleNumber.replace(/\s+/g, "").toUpperCase(), v])
      );
      const driverByMobile = new Map(allDrivers.map((d) => [d.mobile.trim(), d]));
      const driverByName = new Map(
        allDrivers.map((d) => [d.driverName.trim().toLowerCase(), d])
      );

      for (const item of validRows) {
        const m = item.mapped;
        const tripDate = m.date || new Date().toISOString().slice(0, 10);

        // 1. Resolve or create Shipper
        let shipper = shipperCache.get(m.shipperName.trim().toLowerCase());
        if (!shipper) {
          const customerCode = await generateSequentialCode("SHP-", "shippers", "customer_code", tx);
          const [createdShipper] = await tx
            .insert(shippers)
            .values({
              customerCode,
              companyName: m.shipperName.trim(),
              contactPerson: m.shipperName.trim(),
              mobile: "0000000000",
              billingAddress: m.from,
              state: "Maharashtra",
              stateCode: "27",
              createdById: user.id,
              updatedById: user.id,
            })
            .returning();
          shipper = createdShipper;
          shipperCache.set(m.shipperName.trim().toLowerCase(), shipper);
        }

        // 2. Resolve or create Truck Owner (Transport Name)
        const transportLabel = m.transportName || "Direct Transport";
        const transportKey = transportLabel.trim().toLowerCase();
        let owner = ownerCache.get(transportKey) || ownerNameCache.get(transportKey);
        if (!owner) {
          const ownerCode = await generateSequentialCode("OWN-", "truck_owners", "owner_code", tx);
          const [createdOwner] = await tx
            .insert(truckOwners)
            .values({
              ownerCode,
              ownerName: transportLabel.trim(),
              companyName: transportLabel.trim(),
              mobile: "0000000000",
              createdById: user.id,
              updatedById: user.id,
            })
            .returning();
          owner = createdOwner;
          ownerCache.set(transportKey, owner);
          ownerNameCache.set(transportKey, owner);
        }

        // 3. Resolve or create Vehicle (Truck No)
        let vehicle = vehicleCache.get(m.truckNo);
        if (!vehicle) {
          const [createdVehicle] = await tx
            .insert(vehicles)
            .values({
              vehicleNumber: m.truckNo,
              vehicleType: "Truck (Imported)",
              capacity: Math.max(1, m.loadingWeight || 20).toFixed(2),
              ownerId: owner.id,
              status: "Available",
              createdById: user.id,
              updatedById: user.id,
            })
            .returning();
          vehicle = createdVehicle;
          vehicleCache.set(m.truckNo, vehicle);
        }

        // 4. Resolve or create Driver (Driver No)
        const driverInput = m.driverNo || `Driver-${m.truckNo}`;
        let driver =
          driverByMobile.get(driverInput) || driverByName.get(driverInput.toLowerCase());
        if (!driver) {
          const driverCode = await generateSequentialCode("DRV-", "drivers", "driver_code", tx);
          const isPhone = /^\+?\d[\d\s-]{6,}$/.test(driverInput);
          const [createdDriver] = await tx
            .insert(drivers)
            .values({
              driverCode,
              driverName: isPhone ? `Driver (${driverInput})` : driverInput,
              mobile: isPhone ? driverInput : "0000000000",
              licenseNumber: `IMP-${driverCode}`,
              assignedVehicleId: vehicle.id,
              createdById: user.id,
              updatedById: user.id,
            })
            .returning();
          driver = createdDriver;
          driverByMobile.set(driverInput, driver);
          driverByName.set(driver.driverName.trim().toLowerCase(), driver);
        }

        // Determine freight & status from imported Excel amounts/dates
        const freightTotal =
          m.billAmt > 0
            ? m.billAmt
            : m.shipperRate > 0
            ? m.shipperRate
            : m.loadingWeight > 0 && m.rate > 0
            ? round2(m.loadingWeight * m.rate)
            : m.rate;

        const isCompleted = Boolean(m.podDate) && (m.balance <= 0 || m.paidPodAmt > 0);
        const tripStatus = isCompleted
          ? "Completed"
          : m.podDate
          ? "Delivered"
          : "In Transit";
        const loadStatus = isCompleted ? "Completed" : m.podDate ? "Delivered" : "In Transit";

        // 5. Create linked Load
        const loadCode = await generateSequentialCode("LD-", "loads", "load_code", tx);
        const [createdLoad] = await tx
          .insert(loads)
          .values({
            loadCode,
            loadDate: tripDate,
            shipperId: shipper.id,
            shipperName: shipper.companyName,
            shipperGst: shipper.gstNumber || "",
            pickupLocation: m.from,
            loadingAddress: m.from,
            deliveryLocation: m.to,
            unloadingAddress: m.to,
            materialDescription: m.material,
            weightTons: m.loadingWeight.toFixed(2),
            numberOfPackages: m.packageNo,
            expectedLoadingDate: tripDate,
            rateType: m.rate > 0 && m.loadingWeight > 0 ? "PER_TON" : "FLAT",
            flatRate: freightTotal.toFixed(2),
            ratePerTon: m.rate.toFixed(2),
            totalFreight: freightTotal.toFixed(2),
            referenceNumber: m.lrNo,
            status: loadStatus,
            createdById: user.id,
            updatedById: user.id,
          })
          .returning();

        // 6. Create Trip
        const tripCode = await generateSequentialCode("TRP-", "trips", "trip_code", tx);
        await tx.insert(trips).values({
          tripCode,
          publicTrackingCode: `SHL-${tripCode}`,
          podPublicEnabled: true,
          lrNumber: m.lrNo,
          loadId: createdLoad.id,
          shipperId: shipper.id,
          allocationSource: "DIRECT",
          vehicleId: vehicle.id,
          ownerId: owner.id,
          driverId: driver.id,
          loadingLocation: m.from,
          unloadingLocation: m.to,
          loadingDate: tripDate,
          unloadingDate: m.podDate,
          actualDeliveryDate: m.podDate,
          materialDetails: m.material,
          totalWeight: m.loadingWeight.toFixed(2),
          unloadingWeight: m.unloadingWeight.toFixed(2),
          packageCount: m.packageNo,
          unitRate: m.rate.toFixed(2),
          shipperRate: m.shipperRate.toFixed(2),
          freightAmount: freightTotal.toFixed(2),
          truckHireAmount: m.truckerRate.toFixed(2),
          billAmount: m.billAmt.toFixed(2),
          advanceAmount: m.advance.toFixed(2),
          paidAdvanceDate: m.paidAdvanceDate,
          tdsDeduction: m.tdsDeduction.toFixed(2),
          deductionAmount: m.deduction.toFixed(2),
          balanceAmt: m.balanceAmt.toFixed(2),
          paidPodAmount: m.paidPodAmt.toFixed(2),
          podDate: m.podDate,
          finalBalance: m.balance.toFixed(2),
          additionalExpenses: m.deduction.toFixed(2),
          status: tripStatus,
          remarks: m.sNo ? `Excel S.No: ${m.sNo}` : "Imported from Excel",
          createdById: user.id,
          updatedById: user.id,
        });

        successCount += 1;
      }
    });

    await logAudit(db, {
      user,
      action: "IMPORT",
      entityType: "TRIP",
      summary: `Bulk imported ${successCount} trip(s) from Excel (${failedRows.length} failed/skipped)`,
    });

    return NextResponse.json({
      mode: "commit",
      headers: TRIP_IMPORT_HEADERS,
      summary: {
        totalRows: parsedRows.length,
        successCount,
        failedCount: failedRows.length,
        duplicateCount,
        invalidCount,
      },
      rows: parsedRows,
      failedRows,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
