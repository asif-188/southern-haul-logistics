"use client";

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { amountToIndianWords } from "@/lib/calculations";

export function exportTableExcel(
  filename: string,
  columns: { key: string; label: string }[],
  rows: Record<string, unknown>[]
) {
  const formatted = rows.map((r) => {
    const obj: Record<string, unknown> = {};
    for (const col of columns) {
      obj[col.label] = r[col.key] ?? "";
    }
    return obj;
  });
  const ws = XLSX.utils.json_to_sheet(formatted);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Data");
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

export function exportTablePdf(
  title: string,
  subtitle: string,
  columns: { key: string; label: string }[],
  rows: Record<string, unknown>[],
  filename: string
) {
  const doc = new jsPDF({ orientation: columns.length > 6 ? "landscape" : "portrait" });
  doc.setFontSize(14);
  doc.text(title, 14, 15);
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text(`${subtitle} • Generated ${new Date().toLocaleString("en-IN")}`, 14, 21);

  autoTable(doc, {
    startY: 26,
    head: [columns.map((c) => c.label)],
    body: rows.map((r) => columns.map((c) => String(r[c.key] ?? "-"))),
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [120, 53, 15] },
  });

  doc.save(`${filename}.pdf`);
}

export interface InvoicePdfParams {
  invoice: Record<string, unknown>;
  shipper: Record<string, unknown> | null;
  company: Record<string, unknown> | null;
  trip?: Record<string, unknown> | null;
}

function createInvoicePdfDoc(params: InvoicePdfParams) {
  const { invoice, shipper, company, trip } = params;
  const doc = new jsPDF();

  doc.setFillColor(120, 53, 15);
  doc.rect(0, 0, 210, 34, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.text(String(company?.companyName || "Logistics ERP"), 14, 12);
  doc.setFontSize(8.5);
  doc.text(
    `${String(company?.address || "")}, ${String(company?.city || "")}, ${String(
      company?.state || ""
    )} - ${String(company?.pinCode || "")}`,
    14,
    19
  );
  doc.text(
    `GSTIN: ${String(company?.gstNumber || "N/A")} | State: ${String(
      company?.state || ""
    )} (${String(company?.stateCode || "")}) | Phone: ${String(company?.phone || "")}`,
    14,
    25
  );

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(14);
  doc.text("TAX INVOICE", 14, 44);
  doc.setFontSize(9);
  doc.text(`Invoice No: ${String(invoice.invoiceNumber)}`, 132, 42);
  doc.text(`Invoice Date: ${String(invoice.invoiceDate)}`, 132, 47.5);
  doc.text(`Due Date: ${String(invoice.dueDate)}`, 132, 53);
  doc.text(`Status: ${String(invoice.status)}`, 132, 58.5);

  doc.setFontSize(9.5);
  doc.text("Bill To (Customer):", 14, 52);
  doc.setFontSize(8.5);
  doc.text(String(shipper?.companyName || invoice.shipperName || ""), 14, 57.5);
  const fullBillAddress = [
    shipper?.billingAddress,
    shipper?.state
      ? `${String(shipper.state)}${shipper?.stateCode ? ` (${String(shipper.stateCode)})` : ""}`
      : null,
    shipper?.pinCode ? `PIN: ${String(shipper.pinCode)}` : null,
  ]
    .filter(Boolean)
    .join(", ");
  const addrLines = doc.splitTextToSize(fullBillAddress || "-", 110);
  doc.text(addrLines, 14, 62.5);
  let cursorY = 62.5 + addrLines.length * 4.2;
  if (shipper?.contactPerson || shipper?.mobile) {
    doc.text(
      [
        shipper?.contactPerson ? `Contact: ${String(shipper.contactPerson)}` : null,
        shipper?.mobile ? `Mobile: ${String(shipper.mobile)}` : null,
      ]
        .filter(Boolean)
        .join(" | "),
      14,
      cursorY
    );
    cursorY += 4.8;
  }
  doc.text(
    `GSTIN: ${String(shipper?.gstNumber || "Unregistered / Not Provided")}`,
    14,
    cursorY
  );
  cursorY += 4.8;
  doc.text(
    `Place of Supply: ${String(invoice.placeOfSupplyState || "-")} (${String(
      invoice.placeOfSupplyCode || "-"
    )})`,
    14,
    cursorY
  );
  cursorY += 5.5;

  // Consignment & Trip Info
  const lrNo = String(invoice.lrNumber || trip?.lrNumber || "-");
  const tripNo = String(invoice.tripCode || trip?.tripCode || "-");
  doc.text(
    `Vehicle No: ${String(invoice.vehicleNumber || "-")} | LR No: ${lrNo} | Trip No: ${tripNo}`,
    14,
    cursorY
  );
  cursorY += 4.8;
  doc.text(
    `Loading: ${String(invoice.loadingLocation || "-")} -> Unloading: ${String(
      invoice.unloadingLocation || "-"
    )}`,
    14,
    cursorY
  );
  cursorY += 6;

  const material = String(
    invoice.materialDescription || trip?.materialDetails || invoice.serviceDescription || "-"
  );
  const hsnCode = String(invoice.hsnCode || "-");
  const hsnDesc = String(invoice.hsnDescription || "");
  const hsnCell = hsnDesc ? `${hsnCode}\n${hsnDesc}` : hsnCode;
  const rateStr = `${Number(invoice.rate || 0).toFixed(2)} (${String(
    invoice.rateType || "FLAT"
  )})`;

  autoTable(doc, {
    startY: Math.max(95, cursorY),
    head: [
      [
        "Service / Material Description",
        "HSN Code",
        "Qty / Weight",
        "Rate (INR)",
        "Taxable (INR)",
      ],
    ],
    body: [
      [
        `${String(invoice.serviceDescription || "")}${
          material && material !== invoice.serviceDescription ? `\nMaterial: ${material}` : ""
        }`,
        hsnCell,
        String(invoice.quantityWeight || "-"),
        rateStr,
        Number(invoice.taxableAmount || 0).toFixed(2),
      ],
    ],
    headStyles: { fillColor: [194, 65, 12] },
    styles: { fontSize: 8.5, cellPadding: 2.5 },
  });

  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  const gstRateNum = Number(invoice.gstRate || 0);

  const summaryRows: [string, string][] = [
    ["Freight Amount", `INR ${Number(invoice.freightAmount || 0).toFixed(2)}`],
    ["Additional Charges", `INR ${Number(invoice.additionalCharges || 0).toFixed(2)}`],
    ["Taxable Amount", `INR ${Number(invoice.taxableAmount || 0).toFixed(2)}`],
  ];
  if (gstRateNum === 0) {
    summaryRows.push(["GST (0.00% - Not Applicable)", "INR 0.00"]);
  } else if (invoice.taxTreatment === "INTRA_STATE") {
    const halfRate = (gstRateNum / 2).toFixed(2);
    summaryRows.push([`CGST (${halfRate}%)`, `INR ${Number(invoice.cgstAmount || 0).toFixed(2)}`]);
    summaryRows.push([`SGST (${halfRate}%)`, `INR ${Number(invoice.sgstAmount || 0).toFixed(2)}`]);
  } else {
    summaryRows.push([
      `IGST (${gstRateNum.toFixed(2)}%)`,
      `INR ${Number(invoice.igstAmount || 0).toFixed(2)}`,
    ]);
  }
  summaryRows.push(["Total Invoice Amount", `INR ${Number(invoice.totalAmount || 0).toFixed(2)}`]);
  summaryRows.push(["Amount Paid", `INR ${Number(invoice.paidAmount || 0).toFixed(2)}`]);
  summaryRows.push(["Balance Due", `INR ${Number(invoice.balanceAmount || 0).toFixed(2)}`]);

  autoTable(doc, {
    startY: finalY,
    margin: { left: 108 },
    body: summaryRows,
    theme: "grid",
    styles: { fontSize: 8.5, cellPadding: 2 },
  });

  const afterSummaryY =
    (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  doc.setFontSize(8.5);
  doc.text(`Amount in Words: ${amountToIndianWords(Number(invoice.totalAmount || 0))}`, 14, afterSummaryY, {
    maxWidth: 182,
  });

  const bankY = afterSummaryY + 10;
  doc.text("Bank Details & Payment Instructions:", 14, bankY);
  doc.text(
    `Bank: ${String(company?.bankName || "-")} | A/C: ${String(
      company?.bankAccountNumber || "-"
    )} | IFSC: ${String(company?.ifscCode || "-")} | Branch: ${String(
      company?.bankBranch || "-"
    )}`,
    14,
    bankY + 5
  );
  doc.text(
    `Payment Terms: ${String(shipper?.paymentTerms || "As agreed")} | Please quote Invoice No ${String(
      invoice.invoiceNumber
    )} during remittance.`,
    14,
    bankY + 10.5
  );

  return doc;
}

export function generateInvoicePdf(params: InvoicePdfParams) {
  const doc = createInvoicePdfDoc(params);
  doc.save(`${String(params.invoice.invoiceNumber)}.pdf`);
}

export function getInvoicePdfFile(params: InvoicePdfParams): {
  file: File;
  blob: Blob;
  filename: string;
} {
  const doc = createInvoicePdfDoc(params);
  const filename = `${String(params.invoice.invoiceNumber)}.pdf`;
  const blob = doc.output("blob");
  const file = new File([blob], filename, { type: "application/pdf" });
  return { file, blob, filename };
}

function createBillPdfDoc(params: {
  bill: Record<string, unknown>;
  payeeName: string;
  payeePan: string;
  company: Record<string, unknown> | null;
}) {
  const { bill, payeeName, payeePan, company } = params;
  const doc = new jsPDF();

  doc.setFillColor(120, 53, 15);
  doc.rect(0, 0, 210, 28, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.text(String(company?.companyName || "Logistics ERP"), 14, 13);
  doc.setFontSize(9);
  doc.text(`FREIGHT HIRE / PURCHASE BILL VOUCHER`, 14, 21);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.text(`Bill Number: ${String(bill.billNumber)}`, 14, 40);
  doc.setFontSize(9.5);
  doc.text(`Bill Date: ${String(bill.billDate)} | Due Date: ${String(bill.dueDate)}`, 14, 46);
  doc.text(
    `Payee (${String(bill.payeeType)}): ${payeeName} | PAN: ${payeePan || "-"}`,
    14,
    52
  );
  doc.text(
    `Vehicle: ${String(bill.vehicleNumber || "-")} | Driver: ${String(
      bill.driverName || "-"
    )} | Route: ${String(bill.loadingLocation || "-")} -> ${String(
      bill.unloadingLocation || "-"
    )}`,
    14,
    58
  );

  autoTable(doc, {
    startY: 66,
    head: [["Particulars", "Amount (INR)"]],
    body: [
      ["Truck Hire / Brokerage Base Amount", Number(bill.truckHireAmount || 0).toFixed(2)],
      ["Additional Charges", Number(bill.additionalCharges || 0).toFixed(2)],
      ["Deductions", `- ${Number(bill.deductions || 0).toFixed(2)}`],
      ["Gross Bill Amount", Number(bill.grossAmount || 0).toFixed(2)],
      [
        `TDS Deducted (${Number(bill.tdsRate || 0).toFixed(2)}%)`,
        `- ${Number(bill.tdsAmount || 0).toFixed(2)}`,
      ],
      ["Net Payable Amount", Number(bill.netPayable || 0).toFixed(2)],
      ["Paid Amount", Number(bill.paidAmount || 0).toFixed(2)],
      ["Balance Payable", Number(bill.balanceAmount || 0).toFixed(2)],
    ],
    headStyles: { fillColor: [120, 53, 15] },
    styles: { fontSize: 9.5 },
  });

  return doc;
}

export function generateBillPdf(params: {
  bill: Record<string, unknown>;
  payeeName: string;
  payeePan: string;
  company: Record<string, unknown> | null;
}) {
  const doc = createBillPdfDoc(params);
  doc.save(`${String(params.bill.billNumber)}.pdf`);
}

export function getBillPdfFile(params: {
  bill: Record<string, unknown>;
  payeeName: string;
  payeePan: string;
  company: Record<string, unknown> | null;
}): { file: File; blob: Blob; filename: string } {
  const doc = createBillPdfDoc(params);
  const filename = `${String(params.bill.billNumber)}.pdf`;
  const blob = doc.output("blob");
  const file = new File([blob], filename, { type: "application/pdf" });
  return { file, blob, filename };
}
