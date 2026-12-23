// How the app finds "Sales" and "Purchases" among the voucher types (column Alld_VouType_Name).
//
// Default (lists empty): a voucher type counts as Sales when its name contains "sale", and as
// Purchases when it contains "purchase", but names containing "return", "order" or "quot" are left out.
//
// To use exact names instead, fill the lists, for example:
//   export const SALES_TYPES = ['Sales Invoice'];
// To see the real names: log in and open  /api/data/transactions/values/vtype
export const SALES_TYPES: string[] = [];
export const PURCHASE_TYPES: string[] = [];

const q = (a: string[]) => a.map((x) => `'${x.replace(/'/g, "''")}'`).join(',');

// SQL for "the amount, only on rows of these voucher types"
export function onlyTypes(typeCol: string, amountCol: string, types: string[], word: string): string {
  const test = types.length
    ? `${typeCol} IN (${q(types)})`
    : `${typeCol} LIKE '%${word}%' AND ${typeCol} NOT LIKE '%return%' AND ${typeCol} NOT LIKE '%order%' AND ${typeCol} NOT LIKE '%quot%'`;
  return `CASE WHEN ${test} THEN ISNULL(${amountCol},0) ELSE 0 END`;
}
