import { TableDef } from './table.types';

const D = 'InvAlloc_Allh_Due_Date';
const d = (key: string, label: string, col: string) => ({ key, label, column: `ISNULL(${col},'(none)')`, type: 'd' as const });
const AGE = `DATEDIFF(DAY, ${D}, GETDATE())`;

// Bill by bill balances for A/R and A/P ageing (table TblDInvAlloc)
export const OUTSTANDING: TableDef = {
  label: 'Outstanding Bills',
  table: 'dbo.TblDInvAlloc',
  dateColumn: D,
  fields: [
    {
      key: 'ageing', label: 'Ageing',
      column: `CASE WHEN ${D} IS NULL THEN 'No due date' WHEN ${AGE} <= 0 THEN 'Not due' WHEN ${AGE} <= 30 THEN '1-30 days' WHEN ${AGE} <= 60 THEN '31-60 days' WHEN ${AGE} <= 90 THEN '61-90 days' ELSE 'Over 90 days' END`,
      type: 'd',
      order: ['Not due', '1-30 days', '31-60 days', '61-90 days', 'Over 90 days', 'No due date'],
      orderBy: `MIN(CASE WHEN ${D} IS NULL THEN 9 WHEN ${AGE} <= 0 THEN 0 WHEN ${AGE} <= 30 THEN 1 WHEN ${AGE} <= 60 THEN 2 WHEN ${AGE} <= 90 THEN 3 ELSE 4 END)`,
    },
    d('account', 'Account', 'InvAlloc_Allh_Acc_Name'),
    d('company', 'Company', 'InvAlloc_Allh_SingleCo_Name'),
    d('vtype', 'Voucher Type', 'InvAlloc_Allh_VouType_Name'),
    { key: 'month', label: 'Due Month', column: `ISNULL(CONVERT(VARCHAR(7), ${D}, 120),'(none)')`, type: 'd', orderBy: `ISNULL(CONVERT(VARCHAR(7), ${D}, 120),'(none)')`, recent: true },
    { key: 'recv', label: 'Receivable', column: 'CASE WHEN InvAlloc_Net_Bal > 0 THEN InvAlloc_Net_Bal ELSE 0 END', type: 'm' },
    { key: 'pay', label: 'Payable', column: 'CASE WHEN InvAlloc_Net_Bal < 0 THEN -InvAlloc_Net_Bal ELSE 0 END', type: 'm' },
    { key: 'netbal', label: 'Net Balance', column: 'InvAlloc_Net_Bal', type: 'm' },
    { key: 'billamt', label: 'Bill Amount', column: 'InvAlloc_Total_BillAmt', type: 'm' },
    { key: 'allocated', label: 'Allocated', column: 'InvAlloc_Amt_Allocated', type: 'm' },
    { key: 'debit', label: 'Debit', column: 'InvAlloc_Allh_Debit_OrgCurr', type: 'm' },
    { key: 'credit', label: 'Credit', column: 'InvAlloc_Allh_Credit_OrgCurr', type: 'm' },
  ],
};
