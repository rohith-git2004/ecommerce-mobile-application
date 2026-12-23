import { Injectable } from '@nestjs/common';
import { DbService } from '../../../common/db.service';
import { Cube, CubeService } from '../data/cube.service';
import { PURCHASE_TYPES, SALES_TYPES } from '../tables/voucher-types';

export interface AiKpi {
  label: string;
  value: string;
  trend?: string;
  tone?: 'ok' | 'warn' | 'bad' | 'info';
}

export interface AiTable {
  title?: string;
  columns: string[];
  rows: (string | number)[][];
}

export interface AiChart {
  type: 'bar' | 'hbar' | 'line' | 'doughnut' | 'pie';
  title: string;
  labels: string[];
  series: number[][];
  names: string[];
}

export interface AiResponse {
  answer: string;
  speechText: string;
  intent: string;
  kpis?: AiKpi[];
  table?: AiTable;
  chart?: AiChart;
  followUps?: string[];
  asOf?: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_NAMES: Record<string, string> = {
  jan: '01', january: '01', feb: '02', february: '02', mar: '03', march: '03',
  apr: '04', april: '04', may: '05', jun: '06', june: '06',
  jul: '07', july: '07', aug: '08', august: '08', sep: '09', sept: '09', september: '09',
  oct: '10', october: '10', nov: '11', november: '11', dec: '12', december: '12',
};

const fmtNum = (n: number) => Math.round(Number(n) || 0).toLocaleString('en-IN');
const fmtMonth = (ym: string) => {
  const m = /^(\d{4})-(\d{2})$/.exec(ym);
  return m ? `${MONTHS[+m[2] - 1] || m[2]} ${m[1]}` : ym;
};
const pct = (cur: number, prev: number) => {
  if (!prev) return cur > 0 ? '+100%' : '0%';
  const d = ((cur - prev) / Math.abs(prev)) * 100;
  return `${d >= 0 ? '+' : ''}${d.toFixed(1)}%`;
};

function salesExpr(col = 'Alld_VouType_Name') {
  if (SALES_TYPES.length) return `${col} IN (${SALES_TYPES.map((s) => `'${s.replace(/'/g, "''")}'`).join(',')})`;
  return `${col} LIKE '%sale%' AND ${col} NOT LIKE '%return%' AND ${col} NOT LIKE '%order%' AND ${col} NOT LIKE '%quot%'`;
}

function purchExpr(col = 'Alld_VouType_Name') {
  if (PURCHASE_TYPES.length) return `${col} IN (${PURCHASE_TYPES.map((s) => `'${s.replace(/'/g, "''")}'`).join(',')})`;
  return `${col} LIKE '%purchase%' AND ${col} NOT LIKE '%return%' AND ${col} NOT LIKE '%order%' AND ${col} NOT LIKE '%quot%'`;
}

@Injectable()
export class AiService {
  constructor(private db: DbService, private cube: CubeService) {}

  suggestions() {
    const tx = this.cube.peek('transactions');
    const out = this.cube.peek('outstanding');
    return {
      prompts: [
        'What are our total sales this month?',
        'Which customers have overdue payments?',
        'Show me our current stock position.',
        'Which suppliers do we need to pay this week?',
        'How is our business performing compared to last month?',
      ],
      dataReady: !!(tx || out),
      asOf: tx?.at ? new Date(tx.at).toISOString() : undefined,
    };
  }

  async ask(question: string): Promise<AiResponse> {
    const raw = (question || '').trim();
    if (!raw) {
      return this.helpResponse();
    }
    const q = raw.toLowerCase();

    let res: AiResponse;
    if (/^(hi|hello|hey|good morning|good afternoon|good evening|help)\b/.test(q) || /\bwhat can you do\b/.test(q)) {
      res = await this.helpResponse();
    } else if (/\b(overdue|receivable|a\/r|ar\b|debtor|collect|ageing|aging|customer.*pay|unpaid.*customer)\b/.test(q)) {
      res = await this.overdueCustomers(q);
    } else if (/\b(supplier|vendor|payable|a\/p|ap\b|need to pay|due this week|bills? to pay|owe)\b/.test(q)) {
      res = await this.supplierPayables(q);
    } else if (/\b(stock|inventory|warehouse|sku|reorder|low stock|on hand)\b/.test(q)) {
      res = await this.stockPosition(q);
    } else if (/\b(compar|perform|versus|\bvs\b|growth|trend|last month|mom|month over month|profit|margin|overview|business)\b/.test(q)) {
      res = await this.performanceComparison(q);
    } else if (/\b(sale|sales|revenue|turnover|sold|customer|product|item|salesperson|rep|region|company)\b/.test(q)) {
      res = await this.salesInsights(q);
    } else {
      res = (await this.entityLookup(raw)) || (await this.helpResponse(raw));
    }

    // Optional LLM narrative polish when an API key is configured in .env
    const llmText = await this.maybePolishWithLlm(raw, res);
    if (llmText) {
      res.answer = llmText;
      res.speechText = this.toSpeech(llmText);
    }
    return res;
  }

  private async helpResponse(unmatchedQuery?: string): Promise<AiResponse> {
    const tx = await this.safeCube('transactions');
    const out = await this.safeCube('outstanding');
    const txTotals = tx ? this.cube.totals(tx, 'transactions', ['sales', 'purchase', 'profit']) : null;
    const outTotals = out ? this.cube.totals(out, 'outstanding', ['recv', 'pay']) : null;

    const answer = unmatchedQuery
      ? `I could not match "${unmatchedQuery}" to a specific ERP report, but I can answer questions about sales, overdue customer payments, stock position, supplier payables, and monthly performance. Try one of the quick questions below.`
      : `Hello! I am your EuroCloud ERP AI Assistant. Ask me by text or voice about sales, overdue receivables, supplier payables, stock position, or monthly business performance.`;

    const kpis: AiKpi[] = [];
    if (txTotals) {
      kpis.push({ label: 'Total Sales', value: fmtNum(txTotals.sales), tone: 'ok' });
      kpis.push({ label: 'Net Profit', value: fmtNum(txTotals.profit), tone: txTotals.profit >= 0 ? 'ok' : 'bad' });
    }
    if (outTotals) {
      kpis.push({ label: 'Receivables', value: fmtNum(outTotals.recv), tone: 'info' });
      kpis.push({ label: 'Payables', value: fmtNum(outTotals.pay), tone: 'warn' });
    }

    return {
      answer,
      speechText: this.toSpeech(answer),
      intent: 'help',
      kpis: kpis.length ? kpis : undefined,
      followUps: this.suggestions().prompts,
      asOf: tx?.at ? new Date(tx.at).toISOString() : undefined,
    };
  }

  private async salesInsights(q: string): Promise<AiResponse> {
    const tx = await this.safeCube('transactions');
    if (!tx) return this.preparingData('sales');

    const monthly = this.cube.aggregate(tx, 'transactions', 'month', ['sales', 'purchase', 'profit', 'qty'], 24);
    const months = monthly?.labels || [];
    const salesArr = monthly?.series[0] || [];
    const purchArr = monthly?.series[1] || [];
    const profitArr = monthly?.series[2] || [];
    const qtyArr = monthly?.series[3] || [];

    const now = new Date();
    const curYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevYm = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

    const requestedYm = this.extractMonth(q, now.getFullYear());
    const asksThisMonth = /\b(this month|current month|mtd)\b/.test(q);
    const asksLastMonth = /\b(last month|previous month)\b/.test(q);
    const asksAllTime = /\b(all time|overall|total|this year|ytd)\b/.test(q) && !asksThisMonth && !asksLastMonth && !requestedYm;

    const latestIdx = months.length - 1;
    const latestYm = latestIdx >= 0 ? months[latestIdx] : curYm;

    let focusYm = requestedYm || (asksLastMonth ? prevYm : asksThisMonth ? curYm : latestYm);
    let idx = months.indexOf(focusYm);
    let note = '';

    // If current calendar month has no posted vouchers yet, surface the latest active month alongside it
    let activeIdx = idx;
    if (idx < 0 && asksThisMonth && latestIdx >= 0) {
      activeIdx = latestIdx;
      note = `No sales vouchers are posted yet for ${fmtMonth(curYm)}. The latest active month is ${fmtMonth(latestYm)}.`;
    } else if (idx < 0 && asksLastMonth && latestIdx >= 0) {
      activeIdx = latestIdx;
      note = `No vouchers are recorded for ${fmtMonth(prevYm)}. Showing the latest active month (${fmtMonth(latestYm)}) instead.`;
    } else if (asksThisMonth && idx >= 0 && salesArr[idx] === 0 && idx > 0) {
      // Current month exists in cube (e.g. non-sales vouchers) with 0 sales so far: surface previous closed month too
      const lastActive = [...salesArr.keys()].reverse().find((i) => i < idx && salesArr[i] > 0);
      if (lastActive != null) {
        note = `No sales are posted yet for ${fmtMonth(months[idx])}. The last active sales month (${fmtMonth(months[lastActive])}) recorded ${fmtNum(salesArr[lastActive])} in sales.`;
      }
    }

    const salesVal = activeIdx >= 0 ? salesArr[activeIdx] : 0;
    const purchVal = activeIdx >= 0 ? purchArr[activeIdx] : 0;
    const profitVal = activeIdx >= 0 ? profitArr[activeIdx] : 0;
    const qtyVal = activeIdx >= 0 ? qtyArr[activeIdx] : 0;
    const activeYm = activeIdx >= 0 ? months[activeIdx] : focusYm;
    const prevActiveIdx = activeIdx > 0 ? activeIdx - 1 : -1;
    const momChange = prevActiveIdx >= 0 ? pct(salesVal, salesArr[prevActiveIdx]) : undefined;

    // Dimension breakdown
    const dimKey = /\b(product|item)\b/.test(q) ? 'product'
      : /\b(salesperson|rep|staff)\b/.test(q) ? 'rep'
      : /\b(company|branch)\b/.test(q) ? 'company'
      : 'customer';
    const dimLabel = { customer: 'Customer', product: 'Product', rep: 'Salesperson', company: 'Company' }[dimKey];
    const topDim = this.cube.aggregate(tx, 'transactions', dimKey, ['sales', 'qty'], 8);
    const cleanRows: [string, string, string][] = [];
    if (topDim) {
      for (let i = 0; i < topDim.labels.length && cleanRows.length < 5; i++) {
        if (topDim.labels[i] !== '(none)' && topDim.series[0][i] > 0) {
          cleanRows.push([topDim.labels[i], fmtNum(topDim.series[0][i]), fmtNum(topDim.series[1][i])]);
        }
      }
    }

    const totals = this.cube.totals(tx, 'transactions', ['sales', 'purchase', 'profit', 'qty']);
    let answer: string;
    if (asksAllTime) {
      answer = `Total recorded sales across posted transactions are ${fmtNum(totals.sales)} (Purchases: ${fmtNum(totals.purchase)}, Profit: ${fmtNum(totals.profit)}). Latest active month ${fmtMonth(latestYm)} recorded ${fmtNum(salesArr[latestIdx] || 0)} in sales.`;
    } else if (idx < 0 && asksThisMonth) {
      answer = `${note} ${fmtMonth(activeYm)} recorded ${fmtNum(salesVal)} in sales across ${fmtNum(qtyVal)} units, with ${fmtNum(profitVal)} profit (total overall sales: ${fmtNum(totals.sales)}).`;
    } else {
      answer = `${note ? note + ' ' : ''}Sales for ${fmtMonth(activeYm)} are ${fmtNum(salesVal)}${momChange ? ` (${momChange} vs ${fmtMonth(months[prevActiveIdx])})` : ''}, with ${fmtNum(purchVal)} in purchases and ${fmtNum(profitVal)} profit.`;
    }

    const chartSlice = Math.max(0, months.length - 6);
    return {
      answer,
      speechText: this.toSpeech(answer),
      intent: 'sales_insights',
      kpis: [
        { label: asksAllTime ? 'Total Sales' : `Sales (${fmtMonth(activeYm)})`, value: fmtNum(asksAllTime ? totals.sales : salesVal), trend: momChange, tone: 'ok' },
        { label: asksAllTime ? 'Total Profit' : 'Month Profit', value: fmtNum(asksAllTime ? totals.profit : profitVal), tone: (asksAllTime ? totals.profit : profitVal) >= 0 ? 'ok' : 'bad' },
        { label: 'Units Sold / Moved', value: fmtNum(asksAllTime ? totals.qty : qtyVal), tone: 'info' },
        { label: 'All-Time Sales', value: fmtNum(totals.sales), tone: 'info' },
      ],
      table: cleanRows.length ? { title: `Top ${dimLabel}s by Sales`, columns: [dimLabel, 'Sales', 'Qty'], rows: cleanRows } : undefined,
      chart: months.length ? {
        type: 'bar',
        title: 'Monthly Sales vs Purchases',
        labels: months.slice(chartSlice),
        series: [salesArr.slice(chartSlice), purchArr.slice(chartSlice)],
        names: ['Sales', 'Purchases'],
      } : undefined,
      followUps: [
        'How is our business performing compared to last month?',
        'Show top products by sales',
        'Which customers have overdue payments?',
      ],
      asOf: new Date(tx.at).toISOString(),
    };
  }

  private async performanceComparison(q: string): Promise<AiResponse> {
    const tx = await this.safeCube('transactions');
    if (!tx) return this.preparingData('performance');

    const monthly = this.cube.aggregate(tx, 'transactions', 'month', ['sales', 'purchase', 'profit', 'qty'], 12);
    const out = this.cube.peek('outstanding');
    const outTotals = out ? this.cube.totals(out, 'outstanding', ['recv', 'pay']) : null;

    if (!monthly || monthly.labels.length < 2) {
      return this.salesInsights(q);
    }

    // Prefer comparing the latest two months that actually have sales/purchase activity
    let iCur = monthly.labels.length - 1;
    let skippedEmptyCurrent = false;
    if (iCur >= 2 && (monthly.series[0][iCur] || 0) === 0 && (monthly.series[1][iCur] || 0) === 0) {
      skippedEmptyCurrent = true;
      iCur -= 1;
    }
    const iPrev = iCur - 1;
    const curLabel = fmtMonth(monthly.labels[iCur]);
    const prevLabel = fmtMonth(monthly.labels[iPrev]);

    const curSales = monthly.series[0][iCur] || 0;
    const prevSales = monthly.series[0][iPrev] || 0;
    const curPurch = monthly.series[1][iCur] || 0;
    const prevPurch = monthly.series[1][iPrev] || 0;
    const curProfit = monthly.series[2][iCur] || 0;
    const prevProfit = monthly.series[2][iPrev] || 0;

    const salesPct = pct(curSales, prevSales);
    const purchPct = pct(curPurch, prevPurch);
    const profitPct = pct(curProfit, prevProfit);
    const curMargin = curSales > 0 ? ((curProfit / curSales) * 100).toFixed(1) : '0.0';
    const prevMargin = prevSales > 0 ? ((prevProfit / prevSales) * 100).toFixed(1) : '0.0';

    const direction = curSales >= prevSales ? 'up' : 'down';
    const emptyNote = skippedEmptyCurrent ? ` (${fmtMonth(monthly.labels[monthly.labels.length - 1])} has no posted sales or purchases yet.)` : '';
    const answer = `Comparing the two latest active months (${curLabel} vs ${prevLabel}): Sales are ${direction} ${salesPct} at ${fmtNum(curSales)} (vs ${fmtNum(prevSales)}), purchases moved ${purchPct} to ${fmtNum(curPurch)}, and profit is ${fmtNum(curProfit)} (${profitPct}, margin ${curMargin}% vs ${prevMargin}%).${emptyNote}`;

    const sliceStart = Math.max(0, monthly.labels.length - 6);
    return {
      answer,
      speechText: this.toSpeech(answer),
      intent: 'performance_comparison',
      kpis: [
        { label: `Sales (${curLabel})`, value: fmtNum(curSales), trend: salesPct, tone: curSales >= prevSales ? 'ok' : 'warn' },
        { label: `Purchases (${curLabel})`, value: fmtNum(curPurch), trend: purchPct, tone: 'info' },
        { label: `Profit (${curLabel})`, value: fmtNum(curProfit), trend: profitPct, tone: curProfit >= prevProfit ? 'ok' : 'bad' },
        { label: 'Gross Margin', value: `${curMargin}%`, trend: `Prev ${prevMargin}%`, tone: +curMargin >= +prevMargin ? 'ok' : 'warn' },
      ],
      table: {
        title: `Performance Comparison (${curLabel} vs ${prevLabel})`,
        columns: ['Metric', curLabel, prevLabel, 'Change'],
        rows: [
          ['Sales', fmtNum(curSales), fmtNum(prevSales), salesPct],
          ['Purchases', fmtNum(curPurch), fmtNum(prevPurch), purchPct],
          ['Profit', fmtNum(curProfit), fmtNum(prevProfit), profitPct],
          ...(outTotals ? [['Open Receivables / Payables', fmtNum(outTotals.recv), fmtNum(outTotals.pay), 'Live balance']] : []),
        ],
      },
      chart: {
        type: 'bar',
        title: 'Monthly Performance Trend',
        labels: monthly.labels.slice(sliceStart),
        series: [monthly.series[0].slice(sliceStart), monthly.series[1].slice(sliceStart), monthly.series[2].slice(sliceStart)],
        names: ['Sales', 'Purchases', 'Profit'],
      },
      followUps: [
        'What are our total sales this month?',
        'Which customers have overdue payments?',
        'Show me our current stock position.',
      ],
      asOf: new Date(tx.at).toISOString(),
    };
  }

  private async overdueCustomers(q: string): Promise<AiResponse> {
    const out = await this.safeCube('outstanding');
    const ageing = out ? this.cube.aggregate(out, 'outstanding', 'ageing', ['recv'], 10) : null;
    const totalRecv = out ? this.cube.totals(out, 'outstanding', ['recv']).recv || 0 : 0;

    let overdueTotal = 0;
    let over90Total = 0;
    if (ageing) {
      ageing.labels.forEach((lbl, i) => {
        const val = ageing.series[0][i] || 0;
        if (['1-30 days', '31-60 days', '61-90 days', 'Over 90 days'].includes(lbl)) overdueTotal += val;
        if (lbl === 'Over 90 days') over90Total += val;
      });
      if (totalRecv > 0 && overdueTotal > totalRecv) overdueTotal = totalRecv;
    }

    // Try live SQL for exact customer-level overdue receivables
    let customerRows: [string, string, string, string][] = [];
    let liveCount = 0;
    if (this.db.pool?.connected) {
      try {
        const minDays = /\b90\b/.test(q) ? 90 : /\b60\b/.test(q) ? 60 : /\b30\b/.test(q) ? 30 : 0;
        const rows = await this.db.report(
          `SELECT TOP (12)
             ISNULL(InvAlloc_Allh_Acc_Name, '(none)') AS customer,
             CAST(SUM(InvAlloc_Net_Bal) AS FLOAT) AS overdueAmt,
             COUNT(*) AS bills,
             MAX(DATEDIFF(DAY, InvAlloc_Allh_Due_Date, GETDATE())) AS maxDays
           FROM dbo.TblDInvAlloc
           WHERE InvAlloc_Net_Bal > 0
             AND InvAlloc_Allh_Due_Date IS NOT NULL
             AND DATEDIFF(DAY, InvAlloc_Allh_Due_Date, GETDATE()) > @minDays
           GROUP BY ISNULL(InvAlloc_Allh_Acc_Name, '(none)')
           ORDER BY SUM(InvAlloc_Net_Bal) DESC`,
          { minDays },
        );
        const countRes = await this.db.report(
          `SELECT COUNT(DISTINCT ISNULL(InvAlloc_Allh_Acc_Name, '(none)')) AS cnt,
                  CAST(ISNULL(SUM(InvAlloc_Net_Bal), 0) AS FLOAT) AS total
           FROM dbo.TblDInvAlloc
           WHERE InvAlloc_Net_Bal > 0
             AND InvAlloc_Allh_Due_Date IS NOT NULL
             AND DATEDIFF(DAY, InvAlloc_Allh_Due_Date, GETDATE()) > @minDays`,
          { minDays },
        );
        liveCount = countRes[0]?.cnt || rows.length;
        if (countRes[0]?.total != null) overdueTotal = countRes[0].total;
        customerRows = rows.map((r) => [r.customer, fmtNum(r.overdueAmt), `${r.bills}`, `${r.maxDays}d`]);
      } catch {}
    }

    // Fallback to cube top accounts if SQL isn't connected
    if (!customerRows.length && out) {
      const topAcc = this.cube.aggregate(out, 'outstanding', 'account', ['recv'], 10);
      if (topAcc) {
        for (let i = 0; i < topAcc.labels.length && customerRows.length < 8; i++) {
          if (topAcc.labels[i] !== '(none)' && topAcc.series[0][i] > 0) {
            customerRows.push([topAcc.labels[i], fmtNum(topAcc.series[0][i]), 'Open', 'Receivable']);
          }
        }
      }
    }

    if (!customerRows.length && !ageing) return this.preparingData('receivables');

    const topName = customerRows[0]?.[0];
    const topAmt = customerRows[0]?.[1];
    const answer = liveCount > 0
      ? `There are ${liveCount} customers with overdue payments totaling ${fmtNum(overdueTotal)}${over90Total ? ` (${fmtNum(over90Total)} is over 90 days overdue)` : ''}. The highest overdue balance is ${topName} at ${topAmt}.`
      : `Total overdue receivables across ageing buckets are ${fmtNum(overdueTotal)} out of ${fmtNum(totalRecv)} total open receivables${over90Total ? ` (${fmtNum(over90Total)} over 90 days)` : ''}.${topName ? ` Largest open receivable account: ${topName} (${topAmt}).` : ''}`;

    return {
      answer,
      speechText: this.toSpeech(answer),
      intent: 'overdue_customers',
      kpis: [
        { label: 'Overdue Receivables', value: fmtNum(overdueTotal), tone: overdueTotal > 0 ? 'bad' : 'ok' },
        { label: 'Over 90 Days', value: fmtNum(over90Total), tone: over90Total > 0 ? 'warn' : 'ok' },
        { label: 'Total Open A/R', value: fmtNum(totalRecv), tone: 'info' },
        ...(liveCount ? [{ label: 'Overdue Customers', value: fmtNum(liveCount), tone: 'warn' as const }] : []),
      ],
      table: customerRows.length ? {
        title: liveCount ? 'Top Overdue Customers' : 'Top Receivable Accounts',
        columns: ['Customer', 'Amount', 'Bills', 'Max Overdue'],
        rows: customerRows,
      } : undefined,
      chart: ageing ? {
        type: 'doughnut',
        title: 'Receivables by Ageing Bucket',
        labels: ageing.labels,
        series: ageing.series,
        names: ['Receivable'],
      } : undefined,
      followUps: [
        'Which suppliers do we need to pay this week?',
        'How is our business performing compared to last month?',
        'What are our total sales this month?',
      ],
      asOf: out?.at ? new Date(out.at).toISOString() : undefined,
    };
  }

  private async supplierPayables(q: string): Promise<AiResponse> {
    const out = await this.safeCube('outstanding');
    const totalPay = out ? this.cube.totals(out, 'outstanding', ['pay']).pay || 0 : 0;
    const ageing = out ? this.cube.aggregate(out, 'outstanding', 'ageing', ['pay'], 10) : null;

    let dueWeekTotal = 0;
    let dueWeekCount = 0;
    let overduePayTotal = 0;
    let rowsOut: [string, string, string, string][] = [];

    if (this.db.pool?.connected) {
      try {
        const days = /\bmonth\b/.test(q) ? 30 : 7;
        const weekRows = await this.db.report(
          `SELECT TOP (12)
             ISNULL(InvAlloc_Allh_Acc_Name, '(none)') AS supplier,
             CAST(SUM(-InvAlloc_Net_Bal) AS FLOAT) AS amt,
             COUNT(*) AS bills,
             CONVERT(VARCHAR(10), MIN(InvAlloc_Allh_Due_Date), 120) AS nextDue
           FROM dbo.TblDInvAlloc
           WHERE InvAlloc_Net_Bal < 0
             AND InvAlloc_Allh_Due_Date IS NOT NULL
             AND DATEDIFF(DAY, GETDATE(), InvAlloc_Allh_Due_Date) BETWEEN 0 AND @days
           GROUP BY ISNULL(InvAlloc_Allh_Acc_Name, '(none)')
           ORDER BY SUM(-InvAlloc_Net_Bal) DESC`,
          { days },
        );
        const summary = await this.db.report(
          `SELECT
             CAST(ISNULL(SUM(CASE WHEN DATEDIFF(DAY, GETDATE(), InvAlloc_Allh_Due_Date) BETWEEN 0 AND @days THEN -InvAlloc_Net_Bal ELSE 0 END), 0) AS FLOAT) AS dueSoon,
             COUNT(DISTINCT CASE WHEN DATEDIFF(DAY, GETDATE(), InvAlloc_Allh_Due_Date) BETWEEN 0 AND @days THEN ISNULL(InvAlloc_Allh_Acc_Name, '(none)') END) AS dueCnt,
             CAST(ISNULL(SUM(CASE WHEN DATEDIFF(DAY, InvAlloc_Allh_Due_Date, GETDATE()) > 0 THEN -InvAlloc_Net_Bal ELSE 0 END), 0) AS FLOAT) AS overdue
           FROM dbo.TblDInvAlloc
           WHERE InvAlloc_Net_Bal < 0 AND InvAlloc_Allh_Due_Date IS NOT NULL`,
          { days },
        );
        dueWeekTotal = summary[0]?.dueSoon || 0;
        dueWeekCount = summary[0]?.dueCnt || 0;
        overduePayTotal = summary[0]?.overdue || 0;

        if (weekRows.length) {
          rowsOut = weekRows.map((r) => [r.supplier, fmtNum(r.amt), `${r.bills}`, r.nextDue || 'Due']);
        } else {
          // If nothing falls strictly in next 7 days, show urgent overdue supplier bills
          const overdueRows = await this.db.report(
            `SELECT TOP (10)
               ISNULL(InvAlloc_Allh_Acc_Name, '(none)') AS supplier,
               CAST(SUM(-InvAlloc_Net_Bal) AS FLOAT) AS amt,
               COUNT(*) AS bills,
               MAX(DATEDIFF(DAY, InvAlloc_Allh_Due_Date, GETDATE())) AS daysOverdue
             FROM dbo.TblDInvAlloc
             WHERE InvAlloc_Net_Bal < 0
               AND InvAlloc_Allh_Due_Date IS NOT NULL
               AND DATEDIFF(DAY, InvAlloc_Allh_Due_Date, GETDATE()) > 0
             GROUP BY ISNULL(InvAlloc_Allh_Acc_Name, '(none)')
             ORDER BY SUM(-InvAlloc_Net_Bal) DESC`,
          );
          rowsOut = overdueRows.map((r) => [r.supplier, fmtNum(r.amt), `${r.bills}`, `${r.daysOverdue}d overdue`]);
        }
      } catch {}
    }

    if (!rowsOut.length && out) {
      const topPay = this.cube.aggregate(out, 'outstanding', 'account', ['pay'], 10);
      if (topPay) {
        for (let i = 0; i < topPay.labels.length && rowsOut.length < 8; i++) {
          if (topPay.labels[i] !== '(none)' && topPay.series[0][i] > 0) {
            rowsOut.push([topPay.labels[i], fmtNum(topPay.series[0][i]), 'Open', 'Payable']);
          }
        }
      }
      if (ageing) {
        ageing.labels.forEach((lbl, i) => {
          if (['1-30 days', '31-60 days', '61-90 days', 'Over 90 days'].includes(lbl)) {
            overduePayTotal += ageing.series[0][i] || 0;
          }
        });
      }
    }

    if (!rowsOut.length && !out) return this.preparingData('payables');

    const answer = dueWeekCount > 0
      ? `${dueWeekCount} suppliers are due for payment this week, totaling ${fmtNum(dueWeekTotal)} (plus ${fmtNum(overduePayTotal)} already overdue out of ${fmtNum(totalPay)} total payables). Top supplier due: ${rowsOut[0][0]} (${rowsOut[0][1]}).`
      : `No supplier bills have due dates falling specifically in the next 7 days. However, ${fmtNum(overduePayTotal)} in supplier payables is already overdue out of ${fmtNum(totalPay)} total open payables.${rowsOut[0] ? ` Largest pending supplier: ${rowsOut[0][0]} (${rowsOut[0][1]}).` : ''}`;

    return {
      answer,
      speechText: this.toSpeech(answer),
      intent: 'supplier_payables',
      kpis: [
        { label: 'Due This Week', value: fmtNum(dueWeekTotal), tone: dueWeekTotal > 0 ? 'warn' : 'ok' },
        { label: 'Already Overdue', value: fmtNum(overduePayTotal), tone: overduePayTotal > 0 ? 'bad' : 'ok' },
        { label: 'Total Payables', value: fmtNum(totalPay), tone: 'info' },
        ...(dueWeekCount ? [{ label: 'Suppliers Due', value: fmtNum(dueWeekCount), tone: 'warn' as const }] : []),
      ],
      table: rowsOut.length ? {
        title: dueWeekCount > 0 ? 'Suppliers Due This Week' : 'Priority Supplier Payables',
        columns: ['Supplier', 'Amount', 'Bills', 'Due Status'],
        rows: rowsOut,
      } : undefined,
      chart: ageing ? {
        type: 'doughnut',
        title: 'Payables by Ageing Bucket',
        labels: ageing.labels,
        series: ageing.series,
        names: ['Payable'],
      } : undefined,
      followUps: [
        'Which customers have overdue payments?',
        'Show me our current stock position.',
        'What are our total sales this month?',
      ],
      asOf: out?.at ? new Date(out.at).toISOString() : undefined,
    };
  }

  private async stockPosition(q: string): Promise<AiResponse> {
    const tx = await this.safeCube('transactions');
    const inCond = `(${purchExpr('Alld_VouType_Name')} OR Alld_VouType_Name LIKE '%opening%' OR Alld_VouType_Name LIKE '%stock receipt%' OR (Alld_VouType_Name LIKE '%sale%' AND Alld_VouType_Name LIKE '%return%'))`;
    const outCond = `(${salesExpr('Alld_VouType_Name')} OR Alld_VouType_Name LIKE '%stock issue%' OR (Alld_VouType_Name LIKE '%purchase%' AND Alld_VouType_Name LIKE '%return%'))`;

    let totalIn = 0;
    let totalOut = 0;
    let skuCount = 0;
    let stockRows: [string, string, string, string][] = [];
    let chartLabels: string[] = [];
    let chartVals: number[] = [];

    if (this.db.pool?.connected) {
      try {
        const byWarehouse = /\bwarehouse\b/.test(q);
        const groupCol = byWarehouse ? `ISNULL(Alld_WhOne_Name, '(none)')` : `ISNULL(Alld_ProdShort_Name, '(none)')`;
        const rows = await this.db.report(
          `SELECT TOP (12)
             ${groupCol} AS item,
             CAST(ISNULL(SUM(CASE WHEN ${inCond} THEN ISNULL(Alld_Prod_Qty, 0) ELSE 0 END), 0) AS FLOAT) AS inQty,
             CAST(ISNULL(SUM(CASE WHEN ${outCond} THEN ISNULL(Alld_Prod_Qty, 0) ELSE 0 END), 0) AS FLOAT) AS outQty,
             CAST(ISNULL(SUM(CASE WHEN ${inCond} THEN ISNULL(Alld_Prod_Qty, 0) WHEN ${outCond} THEN -ISNULL(Alld_Prod_Qty, 0) ELSE 0 END), 0) AS FLOAT) AS netQty
           FROM dbo.TblTransDetail
           WHERE ${groupCol} <> '(none)'
           GROUP BY ${groupCol}
           HAVING SUM(CASE WHEN ${inCond} THEN ISNULL(Alld_Prod_Qty, 0) ELSE 0 END) > 0
               OR SUM(CASE WHEN ${outCond} THEN ISNULL(Alld_Prod_Qty, 0) ELSE 0 END) > 0
           ORDER BY netQty DESC`,
        );
        const totals = await this.db.report(
          `SELECT
             COUNT(DISTINCT CASE WHEN ISNULL(Alld_ProdShort_Name, '(none)') <> '(none)' THEN Alld_ProdShort_Name END) AS skus,
             CAST(ISNULL(SUM(CASE WHEN ${inCond} THEN ISNULL(Alld_Prod_Qty, 0) ELSE 0 END), 0) AS FLOAT) AS inQty,
             CAST(ISNULL(SUM(CASE WHEN ${outCond} THEN ISNULL(Alld_Prod_Qty, 0) ELSE 0 END), 0) AS FLOAT) AS outQty
           FROM dbo.TblTransDetail`,
        );
        totalIn = totals[0]?.inQty || 0;
        totalOut = totals[0]?.outQty || 0;
        skuCount = totals[0]?.skus || rows.length;
        stockRows = rows.map((r) => [r.item, fmtNum(r.inQty), fmtNum(r.outQty), fmtNum(r.netQty)]);
        chartLabels = rows.slice(0, 6).map((r) => r.item);
        chartVals = rows.slice(0, 6).map((r) => Math.round(r.netQty));
      } catch {}
    }

    // Fallback using cube voucher types + product movement if SQL is unavailable
    if (!stockRows.length && tx) {
      const vtypes = tx.dims['vtype'] || [];
      const qtyIdx = tx.measures.indexOf('qty');
      if (qtyIdx >= 0) {
        for (const r of vtypes) {
          const name = String(r.l || '').toLowerCase();
          const qv = r.v[qtyIdx] || 0;
          if (!qv) continue;
          if ((name.includes('purchase') && !name.includes('order') && !name.includes('return')) || name.includes('opening') || name.includes('stock receipt') || (name.includes('sale') && name.includes('return'))) {
            totalIn += qv;
          } else if ((name.includes('sale') && !name.includes('order') && !name.includes('return') && !name.includes('quot')) || name.includes('stock issue') || (name.includes('purchase') && name.includes('return'))) {
            totalOut += qv;
          }
        }
      }
      const prods = this.cube.aggregate(tx, 'transactions', 'product', ['qty', 'sales', 'purchase'], 10);
      skuCount = (tx.dims['product'] || []).filter((r) => r.l && r.l !== '(none)').length;
      if (prods) {
        for (let i = 0; i < prods.labels.length && stockRows.length < 8; i++) {
          if (prods.labels[i] !== '(none)') {
            stockRows.push([prods.labels[i], fmtNum(prods.series[0][i]), fmtNum(prods.series[1][i]), fmtNum(prods.series[2][i])]);
            if (chartLabels.length < 6) {
              chartLabels.push(prods.labels[i]);
              chartVals.push(prods.series[0][i]);
            }
          }
        }
      }
    }

    if (!stockRows.length && !tx) return this.preparingData('stock');

    const netStock = totalIn - totalOut;
    const isSqlLive = this.db.pool?.connected && stockRows.length > 0;
    const topItemNote = stockRows[0]
      ? isSqlLive
        ? ` Highest stock item: ${stockRows[0][0]} (${stockRows[0][3]} units).`
        : ` Most active product: ${stockRows[0][0]} (${stockRows[0][1]} units moved).`
      : '';
    const answer = `Current net stock position across ${fmtNum(skuCount)} active products is ${fmtNum(netStock)} units (${fmtNum(totalIn)} inward from opening & purchases minus ${fmtNum(totalOut)} outward from sales & stock issues).${topItemNote}`;

    return {
      answer,
      speechText: this.toSpeech(answer),
      intent: 'stock_position',
      kpis: [
        { label: 'Net Stock Units', value: fmtNum(netStock), tone: netStock > 0 ? 'ok' : 'warn' },
        { label: 'Total Inward Qty', value: fmtNum(totalIn), tone: 'info' },
        { label: 'Total Outward Qty', value: fmtNum(totalOut), tone: 'info' },
        { label: 'Active Products', value: fmtNum(skuCount), tone: 'ok' },
      ],
      table: stockRows.length ? {
        title: isSqlLive ? 'Top Stock Items (Net Position)' : 'Top Moving Products',
        columns: isSqlLive ? ['Item / Warehouse', 'Inward', 'Outward', 'Net Stock'] : ['Product', 'Total Qty', 'Sales Value', 'Purchase Value'],
        rows: stockRows,
      } : undefined,
      chart: chartLabels.length ? {
        type: 'hbar',
        title: isSqlLive ? 'Top Items by Net Stock Qty' : 'Top Products by Quantity',
        labels: chartLabels,
        series: [chartVals],
        names: [isSqlLive ? 'Net Stock' : 'Quantity'],
      } : undefined,
      followUps: [
        'What are our total sales this month?',
        'Which suppliers do we need to pay this week?',
        'How is our business performing compared to last month?',
      ],
      asOf: tx?.at ? new Date(tx.at).toISOString() : undefined,
    };
  }

  private async entityLookup(raw: string): Promise<AiResponse | null> {
    const q = raw.toLowerCase();
    const tx = await this.safeCube('transactions');
    const out = await this.safeCube('outstanding');

    const searchDim = (cube: Cube | null, dim: string) => {
      if (!cube) return [];
      return (cube.dims[dim] || [])
        .filter((r) => r.l && r.l !== '(none)' && (q.includes(String(r.l).toLowerCase()) || String(r.l).toLowerCase().split(/\s+/).some((w) => w.length > 3 && q.includes(w))))
        .slice(0, 5);
    };

    const custMatches = searchDim(tx, 'customer');
    const prodMatches = searchDim(tx, 'product');
    const repMatches = searchDim(tx, 'rep');
    const accMatches = searchDim(out, 'account');

    if (!custMatches.length && !prodMatches.length && !repMatches.length && !accMatches.length) {
      return null;
    }

    const rows: [string, string, string][] = [];
    const sIdx = tx ? tx.measures.indexOf('sales') : -1;
    const pIdx = tx ? tx.measures.indexOf('purchase') : -1;
    const qIdx = tx ? tx.measures.indexOf('qty') : -1;
    const rIdx = out ? out.measures.indexOf('recv') : -1;
    const payIdx = out ? out.measures.indexOf('pay') : -1;

    custMatches.forEach((m) => rows.push(['Customer', String(m.l), `Sales: ${fmtNum(m.v[sIdx] || 0)}`]));
    prodMatches.forEach((m) => rows.push(['Product', String(m.l), `Sales: ${fmtNum(m.v[sIdx] || 0)}, Qty: ${fmtNum(m.v[qIdx] || 0)}, Purch: ${fmtNum(m.v[pIdx] || 0)}`]));
    repMatches.forEach((m) => rows.push(['Salesperson', String(m.l), `Sales: ${fmtNum(m.v[sIdx] || 0)}`]));
    accMatches.forEach((m) => rows.push(['Account Balance', String(m.l), `Recv: ${fmtNum(m.v[rIdx] || 0)}, Pay: ${fmtNum(m.v[payIdx] || 0)}`]));

    const first = rows[0];
    const answer = `Found ${rows.length} matching ERP record${rows.length > 1 ? 's' : ''}: ${first[0]} "${first[1]}" (${first[2]}).`;
    return {
      answer,
      speechText: this.toSpeech(answer),
      intent: 'entity_lookup',
      table: { title: 'Matching ERP Records', columns: ['Type', 'Name', 'Summary'], rows },
      followUps: this.suggestions().prompts.slice(0, 3),
    };
  }

  private extractMonth(q: string, defaultYear: number): string | null {
    const iso = /\b(20\d{2})-(0[1-9]|1[0-2])\b/.exec(q);
    if (iso) return `${iso[1]}-${iso[2]}`;
    for (const [word, mm] of Object.entries(MONTH_NAMES)) {
      if (new RegExp(`\\b${word}\\b`, 'i').test(q)) {
        const yr = /\b(20\d{2})\b/.exec(q)?.[1] || String(defaultYear);
        return `${yr}-${mm}`;
      }
    }
    return null;
  }

  private async safeCube(name: string): Promise<Cube | null> {
    try {
      return this.cube.peek(name) || (await this.cube.ready(name));
    } catch {
      return this.cube.peek(name) || null;
    }
  }

  private preparingData(topic: string): AiResponse {
    const answer = `Your ERP ${topic} data is currently initializing from the database. Please try again in a few seconds.`;
    return { answer, speechText: answer, intent: 'preparing', followUps: this.suggestions().prompts.slice(0, 3) };
  }

  private toSpeech(text: string): string {
    return text.replace(/[*_`#🔹🤖]/g, '').replace(/\s+/g, ' ').trim();
  }

  private async maybePolishWithLlm(question: string, res: AiResponse): Promise<string | null> {
    const geminiKey = process.env.GEMINI_API_KEY;
    const openaiKey = process.env.OPENAI_API_KEY;
    if (!geminiKey && !openaiKey) return null;

    const context = JSON.stringify({
      intent: res.intent,
      kpis: res.kpis,
      table: res.table,
      baselineAnswer: res.answer,
    });
    const prompt = `You are the EuroCloud ERP AI Assistant. Answer concisely in 2-3 clear sentences suitable for both reading and voice playback. Use ONLY the verified numbers in the JSON context below—never invent or alter figures.\n\nUser Question: ${question}\nERP Data Context: ${context}`;

    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      try {
        if (geminiKey) {
          const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
            signal: ctrl.signal,
          });
          if (r.ok) {
            const j: any = await r.json();
            const txt = j?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
            if (txt) return txt;
          }
        } else if (openaiKey) {
          const r = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openaiKey}` },
            body: JSON.stringify({ model: process.env.OPENAI_MODEL || 'gpt-4o-mini', messages: [{ role: 'user', content: prompt }], max_tokens: 220 }),
            signal: ctrl.signal,
          });
          if (r.ok) {
            const j: any = await r.json();
            const txt = j?.choices?.[0]?.message?.content?.trim();
            if (txt) return txt;
          }
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {}
    return null;
  }
}
