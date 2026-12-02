import { getExpiryStatus, toNum } from "./calculations";

export interface SystemAlert {
  id: string;
  severity: "HIGH" | "MEDIUM";
  category: string;
  message: string;
  href: string;
}

export function computeSystemAlerts(params: {
  today: string;
  drivers: { driverName: string; licenseNumber: string; licenseExpiryDate: string | null }[];
  vehicles: {
    id: number;
    vehicleNumber: string;
    insuranceExpiryDate: string | null;
    rcExpiryDate: string | null;
    fitnessExpiryDate: string | null;
    permitExpiryDate: string | null;
  }[];
  trips: {
    id: number;
    tripCode: string;
    vehicleId: number;
    status: string;
    ewayBillExpiryDate: string | null;
  }[];
  invoices: {
    id: number;
    invoiceNumber: string;
    shipperId: number;
    dueDate: string;
    balanceAmount: string;
    status: string;
  }[];
  bills: {
    id: number;
    billNumber: string;
    payeeType: string;
    dueDate: string;
    balanceAmount: string;
    paymentStatus: string;
  }[];
  leads?: {
    id: number;
    leadCode: string;
    companyName: string;
    followUpDate: string | null;
    status: string;
  }[];
  shipperMap: Map<number, string>;
  vehicleMap: Map<number, string>;
}): SystemAlert[] {
  const { today, drivers, vehicles, trips, invoices, bills, leads = [], shipperMap, vehicleMap } =
    params;

  const alerts: SystemAlert[] = [];

  for (const d of drivers) {
    const alert = getExpiryStatus(d.licenseExpiryDate, 30);
    if (alert.status === "EXPIRED" || alert.status === "EXPIRING_SOON") {
      alerts.push({
        id: `drv-${d.licenseNumber}`,
        severity: alert.status === "EXPIRED" ? "HIGH" : "MEDIUM",
        category: "Driver License",
        message: `${d.driverName} (${d.licenseNumber}) license ${
          alert.status === "EXPIRED" ? "expired" : `expires in ${alert.daysRemaining}d`
        }`,
        href: "/trucker/drivers",
      });
    }
  }

  for (const v of vehicles) {
    const checks = [
      { label: "Insurance", date: v.insuranceExpiryDate },
      { label: "RC", date: v.rcExpiryDate },
      { label: "Fitness", date: v.fitnessExpiryDate },
      { label: "Permit", date: v.permitExpiryDate },
    ];
    for (const c of checks) {
      const alert = getExpiryStatus(c.date, 30);
      if (alert.status === "EXPIRED" || alert.status === "EXPIRING_SOON") {
        alerts.push({
          id: `veh-${v.id}-${c.label}`,
          severity: alert.status === "EXPIRED" ? "HIGH" : "MEDIUM",
          category: "Fleet Compliance",
          message: `${v.vehicleNumber} ${c.label} ${
            alert.status === "EXPIRED" ? "expired" : `expires in ${alert.daysRemaining}d`
          }`,
          href: "/trucker/fleet",
        });
      }
    }
  }

  for (const t of trips.filter((x) => !["Completed", "Cancelled"].includes(x.status))) {
    const eway = getExpiryStatus(t.ewayBillExpiryDate, 2);
    if (eway.status === "EXPIRED" || eway.status === "EXPIRING_SOON") {
      alerts.push({
        id: `eway-${t.id}`,
        severity: "HIGH",
        category: "E-Way Bill",
        message: `Trip ${t.tripCode} (${vehicleMap.get(t.vehicleId) ?? ""}) E-Way Bill ${
          eway.status === "EXPIRED" ? "expired" : `expires in ${eway.daysRemaining}d`
        }`,
        href: "/trips",
      });
    }
  }

  for (const inv of invoices.filter((i) => i.status !== "Cancelled" && toNum(i.balanceAmount) > 0)) {
    if (inv.dueDate < today) {
      alerts.push({
        id: `inv-${inv.id}`,
        severity: "HIGH",
        category: "Overdue Invoice",
        message: `${inv.invoiceNumber} (${shipperMap.get(inv.shipperId) ?? "Shipper"}) overdue since ${inv.dueDate}`,
        href: "/invoices",
      });
    }
  }

  for (const bl of bills.filter((b) => b.paymentStatus !== "Cancelled" && toNum(b.balanceAmount) > 0)) {
    if (bl.dueDate < today) {
      alerts.push({
        id: `bill-${bl.id}`,
        severity: "HIGH",
        category: "Overdue Bill",
        message: `${bl.billNumber} (${bl.payeeType === "BROKER" ? "Broker" : "Truck Owner"}) due since ${bl.dueDate}`,
        href: "/bills",
      });
    }
  }

  for (const ld of leads.filter(
    (l) => !["Converted", "Lost"].includes(l.status) && Boolean(l.followUpDate)
  )) {
    if (ld.followUpDate && ld.followUpDate <= today) {
      alerts.push({
        id: `lead-${ld.id}`,
        severity: ld.followUpDate < today ? "HIGH" : "MEDIUM",
        category: "Lead Follow-up",
        message: `${ld.leadCode} (${ld.companyName}) follow-up ${
          ld.followUpDate < today ? `overdue (${ld.followUpDate})` : "due today"
        }`,
        href: "/leads",
      });
    }
  }

  // Sort HIGH alerts first
  return alerts.sort((a, b) => {
    if (a.severity === b.severity) return 0;
    return a.severity === "HIGH" ? -1 : 1;
  });
}
