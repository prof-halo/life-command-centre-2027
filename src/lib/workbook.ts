// Reads the personal financial tracker workbook (.xlsm/.xlsx) and maps it to
// the app's finance records. Used by the in-app "Update from workbook" import.
// Everything here is history: nothing becomes a verified opening balance.
import ExcelJS from "exceljs";

export type WbTxn = {
  external_ref: string; txn_date: string; kind: "income" | "expense" | "savings" | "investment" | "debt_service" | "transfer";
  flow: "in" | "out"; category: string; amount: number; description: string | null; account: string | null;
  payment_method: string | null; scope: "personal" | "business" | "transfer"; business: string | null;
  source_type: string; source_category: string | null;
};
export type WbDebt = { external_ref: string; lender: string; description: string; principal: number | null; interest_rate: number | null;
  monthly_payment: number | null; start_date: string | null; end_date: string | null; is_active: boolean; outstanding: number | null };
export type WbAsset = { external_ref: string; name: string; kind: string; value: number; cost: number | null; valued_on: string };
export type WbAccount = { external_ref: string; name: string; kind: "bank" | "mobile_money" | "cash" | "savings" };
export type Workbook = { transactions: WbTxn[]; skipped: number; debts: WbDebt[]; assets: WbAsset[]; accounts: WbAccount[]; latest: string | null };

// Expense "Budget Category" -> app category.
const EXPENSE_CAT: Record<string, string> = {
  "Food and Groceries": "Food & groceries",
  "Housing and Utilities": "Utilities",
  "Transportation": "Transport & fuel",
  "Communication and Internet": "Airtime & data",
  "Healthcare": "Healthcare",
  "Family and Household Support": "Household support",
  "Gifts and Donations": "Gifts & donations",
  "Education and Professional Development": "Professional & academic",
  "Entertainment and Recreation": "Personal & leisure",
  "Personal Care": "Personal care",
  "Bank and Transaction Charges": "Bank & transaction charges",
  "Loan Interest and Fees": "Loan interest & fees",
  "Business Expenses Paid Personally": "Business expenses paid personally",
  "Miscellaneous": "Other expenses",
};
const INCOME_CAT: Record<string, string> = {
  "Net salary": "Salary",
  "Consulting income": "Consultancy",
  "Other personal income": "Other income",
  "Interest and dividends": "Interest & dividends",
  "Business transfers to personal": "Business transfer to me",
};
// Workbook transaction type -> [kind, flow, category or null (use sub-mapping)].
const TYPE: Record<string, [WbTxn["kind"], WbTxn["flow"], string | null]> = {
  "Expense": ["expense", "out", null],
  "Income": ["income", "in", null],
  "Interest or Dividend Income": ["income", "in", "Interest & dividends"],
  "Refund": ["income", "in", "Refunds"],
  "Business Transfer In": ["income", "in", "Business transfer to me"],
  "Debt Repayment": ["debt_service", "out", "Loan repayment"],
  "Investment Contribution": ["investment", "out", "Investment contribution"],
  "Investment Withdrawal": ["transfer", "in", "Investment withdrawal"],
  "Loan Received": ["transfer", "in", "Loan received"],
  "Loan Advanced": ["transfer", "out", "Loan advanced"],
  "Loan Repayment Received": ["transfer", "in", "Loan repayment received"],
  "Transfer to Business": ["transfer", "out", "Transfer to business"],
  "Transfer": ["transfer", "out", "Account transfer"],
  "Unclassified": ["transfer", "out", "Unclassified"],
};
export const CATEGORY_KIND: Record<string, WbTxn["kind"]> = {
  ...Object.fromEntries(Object.values(EXPENSE_CAT).map((c) => [c, "expense"])),
  ...Object.fromEntries(Object.values(INCOME_CAT).map((c) => [c, "income"])),
  ...Object.fromEntries(Object.values(TYPE).filter(([, , c]) => c).map(([k, , c]) => [c!, k])),
};

const val = (c: ExcelJS.Cell | undefined): unknown => {
  const v = c?.value as unknown;
  if (v && typeof v === "object") {
    if ("result" in (v as object)) return (v as { result: unknown }).result;
    if ("richText" in (v as object)) return (v as { richText: { text: string }[] }).richText.map((t) => t.text).join("");
    if ("text" in (v as object)) return (v as { text: unknown }).text;
  }
  return v;
};
const str = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v).trim() || null);
const num = (v: unknown) => { if (v === null || v === undefined || v === "") return null; const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/[, ]/g, "")); return Number.isFinite(n) ? n : null; };
const date = (v: unknown) => {
  if (v instanceof Date && !isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  if (typeof v === "number") return new Date(Date.UTC(1899, 11, 30) + v * 86400000).toISOString().slice(0, 10);
  const s = str(v); return s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
};

/** Locate the header row (containing `first`) and return rows as objects keyed by header text. */
function table(ws: ExcelJS.Worksheet | undefined, first: string, maxScan = 15) {
  if (!ws) return [] as Record<string, unknown>[];
  let headerRow = 0; const cols: [number, string][] = [];
  for (let r = 1; r <= maxScan && !headerRow; r++) {
    const row = ws.getRow(r);
    row.eachCell((c, i) => { if (str(val(c)) === first) headerRow = r; void i; });
    if (headerRow) row.eachCell((c, i) => { const h = str(val(c)); if (h) cols.push([i, h]); });
  }
  if (!headerRow) return [];
  const out: Record<string, unknown>[] = [];
  for (let r = headerRow + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r); const o: Record<string, unknown> = {};
    for (const [i, h] of cols) o[h] = val(row.getCell(i));
    out.push(o);
  }
  return out;
}

const ACCOUNT_KIND: Record<string, WbAccount["kind"]> = { "Bank current": "bank", "Mobile money": "mobile_money", "Cash": "cash", "Savings": "savings" };

export async function readWorkbook(data: ArrayBuffer | Buffer): Promise<Workbook> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data as ArrayBuffer);

  const transactions: WbTxn[] = []; let skipped = 0; let latest: string | null = null;
  for (const r of table(wb.getWorksheet("PF Ledger"), "Transaction ID")) {
    const ref = str(r["Transaction ID"]);
    if (!ref || !/^[A-Z]{3}-\d+$/.test(ref)) continue;
    const d = date(r["Transaction Date"]); const amount = num(r["Amount"]); const type = str(r["Transaction Type"]) ?? "Unclassified";
    const map = TYPE[type];
    if (!d || !amount || amount <= 0 || !map) { skipped++; continue; }
    const [kind, flow, fixed] = map;
    const category = fixed
      ?? (kind === "expense" ? EXPENSE_CAT[str(r["Budget Category"]) ?? ""] ?? "Other expenses"
        : INCOME_CAT[str(r["Income Source"]) ?? ""] ?? "Other income");
    const scopeRaw = (str(r["Financial Scope"]) ?? "Personal").toLowerCase();
    const acct = str(r["Account"]);
    transactions.push({
      external_ref: ref, txn_date: d, kind, flow, category, amount: Math.round(amount * 100) / 100,
      description: str(r["Description"]), account: acct && acct !== "Other / unspecified" ? acct : null,
      payment_method: str(r["Payment Method"]), scope: (["personal", "business", "transfer"].includes(scopeRaw) ? scopeRaw : "personal") as WbTxn["scope"],
      business: str(r["Business Name"]), source_type: type,
      source_category: str(r["Category"]),
    });
    if (!latest || d > latest) latest = d;
  }

  const debts: WbDebt[] = table(wb.getWorksheet("PF Debts"), "Debt ID")
    .filter((r) => /^D-\d+$/.test(str(r["Debt ID"]) ?? "") && str(r["Lender"]))
    .map((r) => {
      const outstanding = num(r["Current Outstanding Balance"]);
      const status = str(Object.entries(r).find(([k]) => /^status/i.test(k))?.[1]) ?? "";
      return {
        external_ref: str(r["Debt ID"])!, lender: str(r["Lender"])!, description: str(r["Debt Type"]) ?? "",
        principal: num(r["Original Principal"]), interest_rate: num(r["Annual Interest Rate"]) !== null ? num(r["Annual Interest Rate"])! * 100 : null,
        monthly_payment: num(r["Monthly Instalment"]), start_date: date(r["Start Date"]), end_date: date(r["Expected End Date"]),
        is_active: !/settled/i.test(status) && (outstanding ?? 0) > 1, outstanding,
      };
    });

  const assets: WbAsset[] = table(wb.getWorksheet("PF Investments"), "Investment ID")
    .filter((r) => /^INV-\d+$/.test(str(r["Investment ID"]) ?? "") && num(r["Current Market Value"]) !== null)
    .map((r) => ({
      external_ref: str(r["Investment ID"])!, name: str(r["Investment Name"]) ?? str(r["Investment ID"])!,
      kind: [str(r["Asset Class"]), str(r["Provider or Institution"])].filter(Boolean).join(" · "),
      value: Math.round(num(r["Current Market Value"])! * 100) / 100, cost: num(r["Purchase Cost"]),
      valued_on: date(Object.entries(r).find(([k]) => /last valuation/i.test(k))?.[1]) ?? latest ?? new Date().toISOString().slice(0, 10),
    }));

  const accounts: WbAccount[] = table(wb.getWorksheet("PF Savings"), "Account")
    .filter((r) => str(r["Account"]) && ACCOUNT_KIND[str(r["Account Type"]) ?? ""])
    .map((r) => ({ external_ref: `ACC:${str(r["Account"])}`, name: str(r["Account"])!, kind: ACCOUNT_KIND[str(r["Account Type"])!] }));

  return { transactions, skipped, debts, assets, accounts, latest };
}
