import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, gte, ilike, lte, ne, or } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import {
  companySettings,
  invoices,
  loads,
  shippers,
  trips,
  vehicles,
} from "@/db/schema";
import { requirePermission, requireUser } from "@/lib/auth";
import { addDaysIsoDate, ApiError, handleApiError, todayIsoDate } from "@/lib/api-helpers";
import { logAudit } from "@/lib/audit";
import { calculateGstBreakdown, round2, toNum } from "@/lib/calculations";

const createInvoiceSchema = z.object({
  invoiceDate: z.string().default(todayIsoDate()),
  dueDate: z.string().optional(),
  shipperId: z.coerce.number().int().positive(),
  loadId: z.coerce.number().int().nullable().optional(),
  tripId: z.coerce.number().int().nullable().optional(),
  lrNumber: z.string().optional().default(""),
  vehicleNumber: z.string().optional().default(""),
  loadingLocation: z.string().optional().default(""),
  unloadingLocation: z.string().optional().default(""),
  materialDescription: z.string().optional().default(""),
  hsnCode: z.string().optional().default(""),
  hsnDescription: z.string().optional().default(""),
  serviceDescription: z.string().min(2),
  quantityWeight: z.string().optional().default(""),
  rateType: z.enum(["FLAT", "PER_TON"]).default("FLAT"),
  rate: z.coerce.number().min(0).default(0),
  freightAmount: z.coerce.number().min(0),
  additionalCharges: z.coerce.number().min(0).default(0),
  gstApplicable: z.boolean().optional(),
  gstRate: z.coerce.number().min(0).max(28).optional(),
  placeOfSupplyState: z.string().optional(),
  placeOfSupplyCode: z.string().optional(),
  remarks: z.string().optional().default(""),
});

export async function GET(req: NextRequest) {
  try {
    await requireUser();
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search")?.trim();
    const status = searchParams.get("status")?.trim();
    const from = searchParams.get("from")?.trim();
    const to = searchParams.get("to")?.trim();

    const db = await getDb();
    const conditions = [];
    if (status && status !== "ALL") conditions.push(eq(invoices.status, status));
    if (from) conditions.push(gte(invoices.invoiceDate, from));
    if (to) conditions.push(lte(invoices.invoiceDate, to));
    if (search) {
      const q = `%${search}%`;
      conditions.push(
        or(
          ilike(invoices.invoiceNumber, q),
          ilike(shippers.companyName, q),
          ilike(invoices.vehicleNumber, q),
          ilike(invoices.loadingLocation, q),
          ilike(invoices.unloadingLocation, q)
        )
      );
    }

    const rows = await db
      .select({
        id: invoices.id,
        invoiceNumber: invoices.invoiceNumber,
        invoiceDate: invoices.invoiceDate,
        dueDate: invoices.dueDate,
        shipperId: invoices.shipperId,
        shipperName: shippers.companyName,
        shipperMobile: shippers.mobile,
        shipperGst: shippers.gstNumber,
        shipperBillingAddress: shippers.billingAddress,
        loadId: invoices.loadId,
        loadCode: loads.loadCode,
        tripId: invoices.tripId,
        tripCode: trips.tripCode,
        lrNumber: invoices.lrNumber,
        tripLrNumber: trips.lrNumber,
        vehicleNumber: invoices.vehicleNumber,
        loadingLocation: invoices.loadingLocation,
        unloadingLocation: invoices.unloadingLocation,
        materialDescription: invoices.materialDescription,
        hsnCode: invoices.hsnCode,
        hsnDescription: invoices.hsnDescription,
        serviceDescription: invoices.serviceDescription,
        quantityWeight: invoices.quantityWeight,
        rateType: invoices.rateType,
        rate: invoices.rate,
        freightAmount: invoices.freightAmount,
        additionalCharges: invoices.additionalCharges,
        taxableAmount: invoices.taxableAmount,
        gstRate: invoices.gstRate,
        taxTreatment: invoices.taxTreatment,
        placeOfSupplyState: invoices.placeOfSupplyState,
        placeOfSupplyCode: invoices.placeOfSupplyCode,
        cgstAmount: invoices.cgstAmount,
        sgstAmount: invoices.sgstAmount,
        igstAmount: invoices.igstAmount,
        totalAmount: invoices.totalAmount,
        paidAmount: invoices.paidAmount,
        balanceAmount: invoices.balanceAmount,
        status: invoices.status,
        remarks: invoices.remarks,
        createdAt: invoices.createdAt,
      })
      .from(invoices)
      .leftJoin(shippers, eq(invoices.shipperId, shippers.id))
      .leftJoin(loads, eq(invoices.loadId, loads.id))
      .leftJoin(trips, eq(invoices.tripId, trips.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(invoices.id));

    return NextResponse.json({ invoices: rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requirePermission("canCreateInvoices");
    const body = createInvoiceSchema.parse(await req.json());
    const db = await getDb();

    const created = await db.transaction(async (tx) => {
      const [settings] = await tx
        .select()
        .from(companySettings)
        .where(eq(companySettings.id, 1))
        .limit(1);
      if (!settings) throw new ApiError("Company settings missing.", 500);

      const [shipper] = await tx
        .select()
        .from(shippers)
        .where(eq(shippers.id, body.shipperId))
        .limit(1);
      if (!shipper) throw new ApiError("Shipper not found.", 404);

      if (body.tripId) {
        const [dup] = await tx
          .select({ id: invoices.id, invoiceNumber: invoices.invoiceNumber })
          .from(invoices)
          .where(and(eq(invoices.tripId, body.tripId), ne(invoices.status, "Cancelled")))
          .limit(1);
        if (dup) {
          throw new ApiError(
            `An active invoice (${dup.invoiceNumber}) already exists for this Trip.`,
            409
          );
        }
      }

      let resolvedVehicleNo = body.vehicleNumber;
      let resolvedLoadId = body.loadId ?? null;
      let resolvedLrNumber = body.lrNumber;
      let resolvedMaterial = body.materialDescription;
      let resolvedRateType = body.rateType;
      let resolvedRate = body.rate;

      if (body.tripId) {
        const [trip] = await tx.select().from(trips).where(eq(trips.id, body.tripId)).limit(1);
        if (trip) {
          resolvedLoadId = resolvedLoadId ?? trip.loadId;
          if (!resolvedLrNumber && trip.lrNumber) resolvedLrNumber = trip.lrNumber;
          if (!resolvedMaterial && trip.materialDetails) resolvedMaterial = trip.materialDetails;
          if (!resolvedVehicleNo) {
            const [veh] = await tx
              .select()
              .from(vehicles)
              .where(eq(vehicles.id, trip.vehicleId))
              .limit(1);
            if (veh) resolvedVehicleNo = veh.vehicleNumber;
          }
          if (resolvedLoadId && resolvedRate === 0) {
            const [load] = await tx
              .select()
              .from(loads)
              .where(eq(loads.id, resolvedLoadId))
              .limit(1);
            if (load) {
              resolvedRateType = load.rateType === "PER_TON" ? "PER_TON" : "FLAT";
              resolvedRate =
                resolvedRateType === "PER_TON"
                  ? toNum(load.ratePerTon)
                  : toNum(load.flatRate || load.totalFreight);
            }
          }
        }
      }

      const posState = body.placeOfSupplyState?.trim() || shipper.state || settings.state;
      const posCode = body.placeOfSupplyCode?.trim() || shipper.stateCode || settings.stateCode;
      // Apply GST only when explicitly applicable and entered; default to 0%
      const gstRate =
        body.gstApplicable === false ? 0 : body.gstRate !== undefined ? body.gstRate : 0;
      const taxableAmount = round2(body.freightAmount + body.additionalCharges);

      const gst = calculateGstBreakdown({
        taxableAmount,
        gstRate,
        companyStateCode: settings.stateCode,
        placeOfSupplyCode: posCode,
      });

      const seq = settings.invoiceNextNumber;
      const invoiceNumber = `${settings.invoicePrefix}${String(seq).padStart(4, "0")}`;

      await tx
        .update(companySettings)
        .set({ invoiceNextNumber: seq + 1, updatedAt: new Date() })
        .where(eq(companySettings.id, 1));

      const dueDate =
        body.dueDate?.trim() ||
        addDaysIsoDate(body.invoiceDate, settings.defaultPaymentTermsDays);

      const [inv] = await tx
        .insert(invoices)
        .values({
          invoiceNumber,
          invoiceDate: body.invoiceDate,
          dueDate,
          shipperId: shipper.id,
          loadId: resolvedLoadId,
          tripId: body.tripId ?? null,
          lrNumber: resolvedLrNumber.trim().toUpperCase(),
          vehicleNumber: resolvedVehicleNo.trim().toUpperCase(),
          loadingLocation: body.loadingLocation.trim(),
          unloadingLocation: body.unloadingLocation.trim(),
          materialDescription: resolvedMaterial.trim(),
          hsnCode: body.hsnCode.trim().toUpperCase(),
          hsnDescription: body.hsnDescription.trim(),
          serviceDescription: body.serviceDescription.trim(),
          quantityWeight: body.quantityWeight.trim(),
          rateType: resolvedRateType,
          rate: resolvedRate.toFixed(2),
          freightAmount: body.freightAmount.toFixed(2),
          additionalCharges: body.additionalCharges.toFixed(2),
          taxableAmount: taxableAmount.toFixed(2),
          gstRate: gstRate.toFixed(2),
          taxTreatment: gst.taxTreatment,
          placeOfSupplyState: posState,
          placeOfSupplyCode: posCode,
          cgstAmount: gst.cgstAmount.toFixed(2),
          sgstAmount: gst.sgstAmount.toFixed(2),
          igstAmount: gst.igstAmount.toFixed(2),
          totalAmount: gst.totalAmount.toFixed(2),
          paidAmount: "0.00",
          balanceAmount: gst.totalAmount.toFixed(2),
          status: "Unpaid",
          remarks: body.remarks.trim(),
          createdById: user.id,
          updatedById: user.id,
        })
        .returning();

      return inv;
    });

    await logAudit(db, {
      user,
      action: "CREATE",
      entityType: "INVOICE",
      entityId: created.id,
      entityCode: created.invoiceNumber,
      summary: `Generated Invoice ${created.invoiceNumber} for INR ${created.totalAmount}`,
    });

    return NextResponse.json({ invoice: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
