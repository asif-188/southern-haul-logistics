export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function toNum(val: string | number | null | undefined): number {
  if (val === null || val === undefined || val === "") return 0;
  const n = typeof val === "number" ? val : Number(val);
  return Number.isFinite(n) ? n : 0;
}

export function calculateLoadFreight(params: {
  rateType: "FLAT" | "PER_TON";
  flatRate: number;
  ratePerTon: number;
  weightTons: number;
  additionalCharges?: number;
  deductions?: number;
}): number {
  const base =
    params.rateType === "PER_TON"
      ? round2(params.ratePerTon * params.weightTons)
      : round2(params.flatRate);
  const total = base + (params.additionalCharges ?? 0) - (params.deductions ?? 0);
  return round2(Math.max(0, total));
}

export function calculateGstBreakdown(params: {
  taxableAmount: number;
  gstRate: number;
  companyStateCode: string;
  placeOfSupplyCode: string;
}): {
  taxTreatment: "INTRA_STATE" | "INTER_STATE";
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalAmount: number;
} {
  const taxable = round2(Math.max(0, params.taxableAmount));
  const rate = Math.max(0, params.gstRate);
  const isIntra =
    params.companyStateCode.trim() !== "" &&
    params.companyStateCode.trim() === params.placeOfSupplyCode.trim();

  if (isIntra) {
    const halfTax = round2((taxable * (rate / 2)) / 100);
    return {
      taxTreatment: "INTRA_STATE",
      cgstAmount: halfTax,
      sgstAmount: halfTax,
      igstAmount: 0,
      totalAmount: round2(taxable + halfTax * 2),
    };
  }

  const igst = round2((taxable * rate) / 100);
  return {
    taxTreatment: "INTER_STATE",
    cgstAmount: 0,
    sgstAmount: 0,
    igstAmount: igst,
    totalAmount: round2(taxable + igst),
  };
}

export function calculateBillAmounts(params: {
  truckHireAmount: number;
  additionalCharges: number;
  deductions: number;
  tdsApplicable: boolean;
  tdsRate: number;
}): {
  grossAmount: number;
  tdsAmount: number;
  netPayable: number;
} {
  const gross = round2(
    Math.max(0, params.truckHireAmount + params.additionalCharges - params.deductions)
  );
  const tds = params.tdsApplicable ? round2((gross * Math.max(0, params.tdsRate)) / 100) : 0;
  return {
    grossAmount: gross,
    tdsAmount: tds,
    netPayable: round2(Math.max(0, gross - tds)),
  };
}

export function calculateTripProfit(params: {
  freightAmount: number;
  truckHireAmount: number;
  brokerCommission: number;
  additionalExpenses: number;
}): number {
  return round2(
    params.freightAmount -
      params.truckHireAmount -
      params.brokerCommission -
      params.additionalExpenses
  );
}

export type ExpiryAlertStatus = "EXPIRED" | "EXPIRING_SOON" | "VALID" | "NOT_SET";

export function getExpiryStatus(dateStr: string | null | undefined, warningDays = 30): {
  status: ExpiryAlertStatus;
  daysRemaining: number | null;
} {
  if (!dateStr) return { status: "NOT_SET", daysRemaining: null };
  const target = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(target.getTime())) return { status: "NOT_SET", daysRemaining: null };

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.floor((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) return { status: "EXPIRED", daysRemaining: diffDays };
  if (diffDays <= warningDays) return { status: "EXPIRING_SOON", daysRemaining: diffDays };
  return { status: "VALID", daysRemaining: diffDays };
}

export function formatINR(amount: number | string | null | undefined): string {
  const num = toNum(amount);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(num);
}

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoDigitsToWords(n: number): string {
  if (n === 0) return "";
  if (n < 20) return ONES[n];
  return `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`;
}

function intToIndianWords(num: number): string {
  if (num === 0) return "Zero";
  const parts: string[] = [];
  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const hundred = Math.floor((num % 1000) / 100);
  const rest = num % 100;

  if (crore > 0) parts.push(`${intToIndianWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (hundred > 0) parts.push(`${ONES[hundred]} Hundred`);
  if (rest > 0) parts.push(twoDigitsToWords(rest));
  return parts.join(" ");
}

export function amountToIndianWords(amount: number | string | null | undefined): string {
  const val = round2(Math.max(0, toNum(amount)));
  const rupees = Math.floor(val);
  const paise = Math.round((val - rupees) * 100);
  const rupeeText = `Rupees ${intToIndianWords(rupees)}`;
  if (paise > 0) {
    return `${rupeeText} and ${twoDigitsToWords(paise)} Paise Only`;
  }
  return `${rupeeText} Only`;
}
