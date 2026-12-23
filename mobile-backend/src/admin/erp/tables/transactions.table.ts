import { TableDef } from './table.types';
import { PURCHASE_TYPES, SALES_TYPES, onlyTypes } from './voucher-types';

const D = 'Alld_Vou_Date';
const SALES = onlyTypes('Alld_VouType_Name', 'Alld_Net_OrgCurr', SALES_TYPES, 'sale');
const PURCH = onlyTypes('Alld_VouType_Name', 'Alld_Net_OrgCurr', PURCHASE_TYPES, 'purchase');
const d = (key: string, label: string, col: string) => ({ key, label, column: `ISNULL(${col},'(none)')`, type: 'd' as const });
const h = (key: string, label: string, col: string) => ({ ...d(key, label, col), hide: true }); // hidden in Chart Builder

// Voucher lines: sales, purchase, receipts, payments ... (table TblTransDetail)
// Amount columns ending _OrgCurr are in the company (base) currency.
export const TRANSACTIONS: TableDef = {
  label: 'Transactions',
  table: 'dbo.TblTransDetail',
  dateColumn: D,
  fields: [
    { key: 'month', label: 'Month', column: `CONVERT(VARCHAR(7), ${D}, 120)`, type: 'd', orderBy: `CONVERT(VARCHAR(7), ${D}, 120)`, recent: true },
    { key: 'year', label: 'Year', column: `CONVERT(VARCHAR(4), ${D}, 120)`, type: 'd', orderBy: `CONVERT(VARCHAR(4), ${D}, 120)`, recent: true },
    d('customer', 'Customer', 'Alld_CusVen_Name'),
    d('product', 'Product', 'Alld_ProdShort_Name'),
    d('region', 'Region', 'Alld_SalesOffice_Name'),
    d('rep', 'Salesperson', 'Alld_Sman_Name'),
    d('vtype', 'Voucher Type', 'Alld_VouType_Name'),
    d('company', 'Company', 'Alld_SingleCo_Name'),
    h('division', 'Division', 'Alld_Div_Name'),
    h('dept', 'Department', 'Alld_Dept_Name'),
    h('warehouse', 'Warehouse', 'Alld_WhOne_Name'),
    h('costcent', 'Cost Centre', 'Alld_CostCent_Name'),
    h('currency', 'Currency', 'Alld_Curr_Name'),
    { key: 'sales', label: 'Sales Amount', column: SALES, type: 'm' },
    { key: 'qty', label: 'Quantity', column: 'Alld_Prod_Qty', type: 'm' },
    { key: 'purchase', label: 'Purchase Amount', column: PURCH, type: 'm' },
    { key: 'profit', label: 'Profit', column: `(${SALES}) - (${PURCH})`, type: 'm', minus: ['sales', 'purchase'] },
    { key: 'net', label: 'Net Amount', column: 'Alld_Net_OrgCurr', type: 'm', hide: true },
    { key: 'gross', label: 'Gross Amount', column: 'Alld_Gross_OrgCurr', type: 'm', hide: true },
    { key: 'discount', label: 'Discount', column: 'Alld_Discount_OrgCurr', type: 'm' },
    { key: 'debit', label: 'Debit', column: 'Alld_Debit_OrgCurr', type: 'm', hide: true },
    { key: 'credit', label: 'Credit', column: 'Alld_Credit_OrgCurr', type: 'm', hide: true },
  ],
};
