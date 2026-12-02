import { NextRequest, NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import {
  bills,
  brokers,
  drivers,
  invoices,
  loads,
  shippers,
  trips,
  truckOwners,
  vehicles,
} from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { calculateTripProfit, getExpiryStatus, round2, toNum } from "@/lib/calculations";

function matchDate(d: string | null | undefined, from: string | null, to: string | null) {
  if (!from && !to) return true;
  if (!d) return false;
  const iso = d.slice(0, 10);
  if (from && iso < from) return false;
  if (to && iso > to) return false;
  return true;
}

export async function GET(req: NextRequest) {
  try {
    await requirePermission("canViewReports");
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type") || "daily-sales";
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const search = (searchParams.get("search") || "").trim().toLowerCase();

    const db = await getDb();
    const [
      allInvoices,
      allBills,
      allLoads,
      allTrips,
      allShippers,
      allVehicles,
      allDrivers,
      allOwners,
      allBrokers,
    ] = await Promise.all([
      db.select().from(invoices).orderBy(desc(invoices.id)),
      db.select().from(bills).orderBy(desc(bills.id)),
      db.select().from(loads).orderBy(desc(loads.id)),
      db.select().from(trips).orderBy(desc(trips.id)),
      db.select().from(shippers),
      db.select().from(vehicles),
      db.select().from(drivers),
      db.select().from(truckOwners),
      db.select().from(brokers),
    ]);

    const shipperMap = new Map(allShippers.map((s) => [s.id, s]));
    const vehicleMap = new Map(allVehicles.map((v) => [v.id, v]));
    const driverMap = new Map(allDrivers.map((d) => [d.id, d]));
    const ownerMap = new Map(allOwners.map((o) => [o.id, o]));
    const brokerMap = new Map(allBrokers.map((b) => [b.id, b]));
    const loadMap = new Map(allLoads.map((l) => [l.id, l]));

    const activeInvoices = allInvoices.filter((i) => i.status !== "Cancelled");
    const activeBills = allBills.filter((b) => b.paymentStatus !== "Cancelled");
    const activeTrips = allTrips.filter((t) => t.status !== "Cancelled");

    let columns: { key: string; label: string }[] = [];
    let rows: Record<string, string | number>[] = [];

    switch (type) {
      case "daily-sales": {
        columns = [
          { key: "invoiceNumber", label: "Invoice #" },
          { key: "invoiceDate", label: "Date" },
          { key: "shipper", label: "Shipper" },
          { key: "taxable", label: "Taxable (INR)" },
          { key: "gst", label: "GST (INR)" },
          { key: "total", label: "Total (INR)" },
          { key: "status", label: "Status" },
        ];
        rows = activeInvoices
          .filter((i) => matchDate(i.invoiceDate, from, to))
          .map((i) => ({
            invoiceNumber: i.invoiceNumber,
            invoiceDate: i.invoiceDate,
            shipper: shipperMap.get(i.shipperId)?.companyName ?? "",
            taxable: toNum(i.taxableAmount),
            gst: round2(toNum(i.cgstAmount) + toNum(i.sgstAmount) + toNum(i.igstAmount)),
            total: toNum(i.totalAmount),
            status: i.status,
          }));
        break;
      }

      case "monthly-sales": {
        columns = [
          { key: "month", label: "Month" },
          { key: "invoiceCount", label: "Invoices" },
          { key: "taxable", label: "Taxable (INR)" },
          { key: "gst", label: "GST (INR)" },
          { key: "total", label: "Total Sales (INR)" },
          { key: "collected", label: "Collected (INR)" },
        ];
        const map = new Map<string, Record<string, string | number>>();
        for (const i of activeInvoices.filter((x) => matchDate(x.invoiceDate, from, to))) {
          const month = i.invoiceDate.slice(0, 7);
          const cur = map.get(month) ?? {
            month,
            invoiceCount: 0,
            taxable: 0,
            gst: 0,
            total: 0,
            collected: 0,
          };
          cur.invoiceCount = Number(cur.invoiceCount) + 1;
          cur.taxable = round2(Number(cur.taxable) + toNum(i.taxableAmount));
          cur.gst = round2(
            Number(cur.gst) + toNum(i.cgstAmount) + toNum(i.sgstAmount) + toNum(i.igstAmount)
          );
          cur.total = round2(Number(cur.total) + toNum(i.totalAmount));
          cur.collected = round2(Number(cur.collected) + toNum(i.paidAmount));
          map.set(month, cur);
        }
        rows = Array.from(map.values());
        break;
      }

      case "purchase": {
        columns = [
          { key: "billNumber", label: "Bill #" },
          { key: "billDate", label: "Date" },
          { key: "payeeType", label: "Type" },
          { key: "payee", label: "Owner / Broker" },
          { key: "gross", label: "Gross (INR)" },
          { key: "tds", label: "TDS (INR)" },
          { key: "netPayable", label: "Net Payable (INR)" },
          { key: "status", label: "Status" },
        ];
        rows = activeBills
          .filter((b) => matchDate(b.billDate, from, to))
          .map((b) => ({
            billNumber: b.billNumber,
            billDate: b.billDate,
            payeeType: b.payeeType,
            payee:
              b.payeeType === "BROKER"
                ? brokerMap.get(b.brokerId ?? 0)?.brokerName ?? ""
                : ownerMap.get(b.ownerId ?? 0)?.ownerName ?? "",
            gross: toNum(b.grossAmount),
            tds: toNum(b.tdsAmount),
            netPayable: toNum(b.netPayable),
            status: b.paymentStatus,
          }));
        break;
      }

      case "profit": {
        columns = [
          { key: "tripCode", label: "Trip #" },
          { key: "date", label: "Date" },
          { key: "shipper", label: "Shipper" },
          { key: "route", label: "Route" },
          { key: "freight", label: "Freight Rev (INR)" },
          { key: "truckHire", label: "Truck Hire (INR)" },
          { key: "commission", label: "Broker Comm (INR)" },
          { key: "expenses", label: "Expenses (INR)" },
          { key: "profit", label: "Gross Profit (INR)" },
        ];
        rows = activeTrips
          .filter((t) =>
            matchDate(t.loadingDate || t.createdAt.toISOString().slice(0, 10), from, to)
          )
          .map((t) => ({
            tripCode: t.tripCode,
            date: t.loadingDate || t.createdAt.toISOString().slice(0, 10),
            shipper: shipperMap.get(t.shipperId)?.companyName ?? "",
            route: `${t.loadingLocation} -> ${t.unloadingLocation}`,
            freight: toNum(t.freightAmount),
            truckHire: toNum(t.truckHireAmount),
            commission: toNum(t.brokerCommission),
            expenses: toNum(t.additionalExpenses),
            profit: calculateTripProfit({
              freightAmount: toNum(t.freightAmount),
              truckHireAmount: toNum(t.truckHireAmount),
              brokerCommission: toNum(t.brokerCommission),
              additionalExpenses: toNum(t.additionalExpenses),
            }),
          }));
        break;
      }

      case "outstanding-receivables": {
        columns = [
          { key: "invoiceNumber", label: "Invoice #" },
          { key: "invoiceDate", label: "Date" },
          { key: "dueDate", label: "Due Date" },
          { key: "shipper", label: "Shipper" },
          { key: "total", label: "Total (INR)" },
          { key: "paid", label: "Paid (INR)" },
          { key: "balance", label: "Balance Due (INR)" },
          { key: "status", label: "Status" },
        ];
        rows = activeInvoices
          .filter((i) => toNum(i.balanceAmount) > 0 && matchDate(i.invoiceDate, from, to))
          .map((i) => ({
            invoiceNumber: i.invoiceNumber,
            invoiceDate: i.invoiceDate,
            dueDate: i.dueDate,
            shipper: shipperMap.get(i.shipperId)?.companyName ?? "",
            total: toNum(i.totalAmount),
            paid: toNum(i.paidAmount),
            balance: toNum(i.balanceAmount),
            status: i.status,
          }));
        break;
      }

      case "outstanding-payables": {
        columns = [
          { key: "billNumber", label: "Bill #" },
          { key: "billDate", label: "Date" },
          { key: "dueDate", label: "Due Date" },
          { key: "payee", label: "Payee" },
          { key: "netPayable", label: "Net Payable (INR)" },
          { key: "paid", label: "Paid (INR)" },
          { key: "balance", label: "Balance Due (INR)" },
          { key: "status", label: "Status" },
        ];
        rows = activeBills
          .filter((b) => toNum(b.balanceAmount) > 0 && matchDate(b.billDate, from, to))
          .map((b) => ({
            billNumber: b.billNumber,
            billDate: b.billDate,
            dueDate: b.dueDate,
            payee:
              b.payeeType === "BROKER"
                ? brokerMap.get(b.brokerId ?? 0)?.brokerName ?? ""
                : ownerMap.get(b.ownerId ?? 0)?.ownerName ?? "",
            netPayable: toNum(b.netPayable),
            paid: toNum(b.paidAmount),
            balance: toNum(b.balanceAmount),
            status: b.paymentStatus,
          }));
        break;
      }

      case "load-register": {
        columns = [
          { key: "loadCode", label: "Load #" },
          { key: "loadDate", label: "Date" },
          { key: "shipper", label: "Shipper" },
          { key: "route", label: "Route" },
          { key: "material", label: "Material" },
          { key: "weight", label: "Weight (T)" },
          { key: "rateType", label: "Rate Type" },
          { key: "totalFreight", label: "Freight (INR)" },
          { key: "status", label: "Status" },
        ];
        rows = allLoads
          .filter((l) => matchDate(l.loadDate, from, to))
          .map((l) => ({
            loadCode: l.loadCode,
            loadDate: l.loadDate,
            shipper: l.shipperName,
            route: `${l.pickupLocation} -> ${l.deliveryLocation}`,
            material: l.materialDescription,
            weight: toNum(l.weightTons),
            rateType: l.rateType,
            totalFreight: toNum(l.totalFreight),
            status: l.status,
          }));
        break;
      }

      case "trip-register":
      case "completed-trips":
      case "pending-trips": {
        columns = [
          { key: "tripCode", label: "Trip #" },
          { key: "lrNumber", label: "LR No" },
          { key: "loadCode", label: "Load #" },
          { key: "date", label: "Loading Date" },
          { key: "shipper", label: "Shipper" },
          { key: "vehicle", label: "Vehicle #" },
          { key: "driver", label: "Driver" },
          { key: "route", label: "Route" },
          { key: "freight", label: "Freight (INR)" },
          { key: "status", label: "Status" },
        ];
        const filtered = allTrips.filter((t) => {
          if (!matchDate(t.loadingDate || t.createdAt.toISOString().slice(0, 10), from, to)) {
            return false;
          }
          if (type === "completed-trips") return t.status === "Completed";
          if (type === "pending-trips") return !["Completed", "Cancelled"].includes(t.status);
          return true;
        });
        rows = filtered.map((t) => ({
          tripCode: t.tripCode,
          lrNumber: t.lrNumber || "-",
          loadCode: loadMap.get(t.loadId)?.loadCode ?? "",
          date: t.loadingDate || t.createdAt.toISOString().slice(0, 10),
          shipper: shipperMap.get(t.shipperId)?.companyName ?? "",
          vehicle: vehicleMap.get(t.vehicleId)?.vehicleNumber ?? "",
          driver: driverMap.get(t.driverId)?.driverName ?? "",
          route: `${t.loadingLocation} -> ${t.unloadingLocation}`,
          freight: toNum(t.freightAmount),
          status: t.status,
        }));
        break;
      }

      case "vehicle-utilisation": {
        columns = [
          { key: "vehicleNumber", label: "Vehicle #" },
          { key: "vehicleType", label: "Type" },
          { key: "owner", label: "Owner" },
          { key: "status", label: "Current Status" },
          { key: "tripsCount", label: "Trips" },
          { key: "totalWeight", label: "Weight Moved (T)" },
          { key: "totalFreight", label: "Revenue (INR)" },
        ];
        rows = allVehicles.map((v) => {
          const vTrips = activeTrips.filter(
            (t) =>
              t.vehicleId === v.id &&
              matchDate(t.loadingDate || t.createdAt.toISOString().slice(0, 10), from, to)
          );
          return {
            vehicleNumber: v.vehicleNumber,
            vehicleType: v.vehicleType,
            owner: ownerMap.get(v.ownerId)?.ownerName ?? "",
            status: v.status,
            tripsCount: vTrips.length,
            totalWeight: round2(vTrips.reduce((s, t) => s + toNum(t.totalWeight), 0)),
            totalFreight: round2(vTrips.reduce((s, t) => s + toNum(t.freightAmount), 0)),
          };
        });
        break;
      }

      case "available-vehicles": {
        columns = [
          { key: "vehicleNumber", label: "Vehicle #" },
          { key: "vehicleType", label: "Type" },
          { key: "capacity", label: "Capacity" },
          { key: "owner", label: "Owner" },
          { key: "ownerMobile", label: "Owner Mobile" },
          { key: "status", label: "Status" },
        ];
        rows = allVehicles
          .filter((v) => v.status === "Available")
          .map((v) => {
            const o = ownerMap.get(v.ownerId);
            return {
              vehicleNumber: v.vehicleNumber,
              vehicleType: v.vehicleType,
              capacity: `${v.capacity} ${v.capacityUnit}`,
              owner: o?.ownerName ?? "",
              ownerMobile: o?.mobile ?? "",
              status: v.status,
            };
          });
        break;
      }

      case "shipper-wise-trips": {
        columns = [
          { key: "customerCode", label: "Shipper ID" },
          { key: "companyName", label: "Shipper" },
          { key: "tripsCount", label: "Trips" },
          { key: "weight", label: "Total Weight (T)" },
          { key: "freight", label: "Freight Revenue (INR)" },
        ];
        rows = allShippers.map((s) => {
          const sTrips = activeTrips.filter(
            (t) =>
              t.shipperId === s.id &&
              matchDate(t.loadingDate || t.createdAt.toISOString().slice(0, 10), from, to)
          );
          return {
            customerCode: s.customerCode,
            companyName: s.companyName,
            tripsCount: sTrips.length,
            weight: round2(sTrips.reduce((acc, t) => acc + toNum(t.totalWeight), 0)),
            freight: round2(sTrips.reduce((acc, t) => acc + toNum(t.freightAmount), 0)),
          };
        });
        break;
      }

      case "vehicle-wise-trips": {
        columns = [
          { key: "vehicleNumber", label: "Vehicle #" },
          { key: "vehicleType", label: "Type" },
          { key: "tripsCount", label: "Trips" },
          { key: "hire", label: "Truck Hire (INR)" },
          { key: "freight", label: "Freight Revenue (INR)" },
        ];
        rows = allVehicles.map((v) => {
          const vTrips = activeTrips.filter(
            (t) =>
              t.vehicleId === v.id &&
              matchDate(t.loadingDate || t.createdAt.toISOString().slice(0, 10), from, to)
          );
          return {
            vehicleNumber: v.vehicleNumber,
            vehicleType: v.vehicleType,
            tripsCount: vTrips.length,
            hire: round2(vTrips.reduce((acc, t) => acc + toNum(t.truckHireAmount), 0)),
            freight: round2(vTrips.reduce((acc, t) => acc + toNum(t.freightAmount), 0)),
          };
        });
        break;
      }

      case "driver-wise-trips": {
        columns = [
          { key: "driverCode", label: "Driver ID" },
          { key: "driverName", label: "Driver" },
          { key: "mobile", label: "Mobile" },
          { key: "licenseNumber", label: "License #" },
          { key: "tripsCount", label: "Trips" },
          { key: "completedCount", label: "Completed" },
        ];
        rows = allDrivers.map((d) => {
          const dTrips = activeTrips.filter(
            (t) =>
              t.driverId === d.id &&
              matchDate(t.loadingDate || t.createdAt.toISOString().slice(0, 10), from, to)
          );
          return {
            driverCode: d.driverCode,
            driverName: d.driverName,
            mobile: d.mobile,
            licenseNumber: d.licenseNumber,
            tripsCount: dTrips.length,
            completedCount: dTrips.filter((t) => t.status === "Completed").length,
          };
        });
        break;
      }

      case "broker-wise-trips": {
        columns = [
          { key: "brokerCode", label: "Broker ID" },
          { key: "brokerName", label: "Broker" },
          { key: "companyName", label: "Company" },
          { key: "tripsCount", label: "Assigned Trips" },
          { key: "commission", label: "Commission (INR)" },
        ];
        rows = allBrokers.map((b) => {
          const bTrips = activeTrips.filter(
            (t) =>
              t.brokerId === b.id &&
              matchDate(t.loadingDate || t.createdAt.toISOString().slice(0, 10), from, to)
          );
          return {
            brokerCode: b.brokerCode,
            brokerName: b.brokerName,
            companyName: b.companyName || "-",
            tripsCount: bTrips.length,
            commission: round2(bTrips.reduce((acc, t) => acc + toNum(t.brokerCommission), 0)),
          };
        });
        break;
      }

      case "rc-expiry": {
        columns = [
          { key: "vehicleNumber", label: "Vehicle #" },
          { key: "rcNumber", label: "RC Number" },
          { key: "owner", label: "Owner" },
          { key: "expiryDate", label: "RC Expiry Date" },
          { key: "status", label: "Alert Status" },
        ];
        rows = allVehicles.map((v) => ({
          vehicleNumber: v.vehicleNumber,
          rcNumber: v.rcNumber || "-",
          owner: ownerMap.get(v.ownerId)?.ownerName ?? "",
          expiryDate: v.rcExpiryDate || "Not Set",
          status: getExpiryStatus(v.rcExpiryDate).status,
        }));
        break;
      }

      case "insurance-expiry": {
        columns = [
          { key: "vehicleNumber", label: "Vehicle #" },
          { key: "owner", label: "Owner" },
          { key: "expiryDate", label: "Insurance Expiry" },
          { key: "status", label: "Alert Status" },
        ];
        rows = allVehicles.map((v) => ({
          vehicleNumber: v.vehicleNumber,
          owner: ownerMap.get(v.ownerId)?.ownerName ?? "",
          expiryDate: v.insuranceExpiryDate || "Not Set",
          status: getExpiryStatus(v.insuranceExpiryDate).status,
        }));
        break;
      }

      case "license-expiry": {
        columns = [
          { key: "driverCode", label: "Driver ID" },
          { key: "driverName", label: "Driver Name" },
          { key: "licenseNumber", label: "License #" },
          { key: "licenseType", label: "Type" },
          { key: "expiryDate", label: "Expiry Date" },
          { key: "status", label: "Alert Status" },
        ];
        rows = allDrivers.map((d) => ({
          driverCode: d.driverCode,
          driverName: d.driverName,
          licenseNumber: d.licenseNumber,
          licenseType: d.licenseType,
          expiryDate: d.licenseExpiryDate || "Not Set",
          status: getExpiryStatus(d.licenseExpiryDate).status,
        }));
        break;
      }

      case "eway-expiry": {
        columns = [
          { key: "tripCode", label: "Trip #" },
          { key: "vehicle", label: "Vehicle #" },
          { key: "ewayBillNumber", label: "E-Way Bill #" },
          { key: "expiryDate", label: "Expiry Date" },
          { key: "alert", label: "Alert Status" },
          { key: "tripStatus", label: "Trip Status" },
        ];
        rows = activeTrips.map((t) => ({
          tripCode: t.tripCode,
          vehicle: vehicleMap.get(t.vehicleId)?.vehicleNumber ?? "",
          ewayBillNumber: t.ewayBillNumber || "Missing",
          expiryDate: t.ewayBillExpiryDate || "Not Set",
          alert: getExpiryStatus(t.ewayBillExpiryDate, 2).status,
          tripStatus: t.status,
        }));
        break;
      }

      case "tds-report": {
        columns = [
          { key: "billNumber", label: "Bill #" },
          { key: "billDate", label: "Bill Date" },
          { key: "payeeType", label: "Payee Type" },
          { key: "payee", label: "Payee Name" },
          { key: "pan", label: "PAN" },
          { key: "gross", label: "Gross Amount (INR)" },
          { key: "tdsRate", label: "TDS %" },
          { key: "tdsAmount", label: "TDS Deducted (INR)" },
        ];
        rows = activeBills
          .filter((b) => matchDate(b.billDate, from, to))
          .map((b) => {
            const owner = b.ownerId ? ownerMap.get(b.ownerId) : null;
            const broker = b.brokerId ? brokerMap.get(b.brokerId) : null;
            return {
              billNumber: b.billNumber,
              billDate: b.billDate,
              payeeType: b.payeeType,
              payee: owner?.ownerName ?? broker?.brokerName ?? "",
              pan: owner?.panNumber || broker?.panNumber || "-",
              gross: toNum(b.grossAmount),
              tdsRate: toNum(b.tdsRate),
              tdsAmount: toNum(b.tdsAmount),
            };
          });
        break;
      }

      case "gst-invoice-report": {
        columns = [
          { key: "invoiceNumber", label: "Invoice #" },
          { key: "invoiceDate", label: "Date" },
          { key: "shipper", label: "Shipper" },
          { key: "shipperGst", label: "Shipper GSTIN" },
          { key: "placeOfSupply", label: "Place of Supply" },
          { key: "treatment", label: "Tax Type" },
          { key: "taxable", label: "Taxable (INR)" },
          { key: "cgst", label: "CGST" },
          { key: "sgst", label: "SGST" },
          { key: "igst", label: "IGST" },
          { key: "total", label: "Invoice Total" },
        ];
        rows = activeInvoices
          .filter((i) => matchDate(i.invoiceDate, from, to))
          .map((i) => {
            const s = shipperMap.get(i.shipperId);
            return {
              invoiceNumber: i.invoiceNumber,
              invoiceDate: i.invoiceDate,
              shipper: s?.companyName ?? "",
              shipperGst: s?.gstNumber || "Unregistered",
              placeOfSupply: `${i.placeOfSupplyState} (${i.placeOfSupplyCode})`,
              treatment: i.taxTreatment,
              taxable: toNum(i.taxableAmount),
              cgst: toNum(i.cgstAmount),
              sgst: toNum(i.sgstAmount),
              igst: toNum(i.igstAmount),
              total: toNum(i.totalAmount),
            };
          });
        break;
      }
    }

    if (search) {
      rows = rows.filter((row) =>
        Object.values(row).some((val) => String(val).toLowerCase().includes(search))
      );
    }

    return NextResponse.json({ type, columns, rows });
  } catch (err) {
    return handleApiError(err);
  }
}
