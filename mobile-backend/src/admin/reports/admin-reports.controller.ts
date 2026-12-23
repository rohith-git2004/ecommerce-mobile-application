import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AdminDbService } from '../common/admin-db.service';
import { AdminJwtGuard } from '../common/admin-jwt.guard';
import { buildDateWhere } from '../common/admin-date.util';

function periodExpr(col: string, period: string) {
  if (period === 'daily') return `FORMAT(${col}, 'yyyy-MM-dd')`;
  if (period === 'weekly') return `CONCAT(YEAR(${col}), '-W', RIGHT('0' + CAST(DATEPART(ISO_WEEK, ${col}) AS VARCHAR(2)), 2))`;
  if (period === 'yearly') return `CAST(YEAR(${col}) AS VARCHAR(4))`;
  return `FORMAT(${col}, 'yyyy-MM')`;
}

@UseGuards(AdminJwtGuard)
@Controller('api/admin/reports')
export class AdminReportsController {
  constructor(private db: AdminDbService) {}

  @Get('sales')
  async sales(@Query() q: Record<string, any>) {
    const period = String(q.period || 'monthly').toLowerCase();
    const pWhere = buildDateWhere('o.OrderDate', q, 'ps');
    const lWhere = buildDateWhere('VoucherDate', q, 'ls');
    const pGroup = periodExpr('o.OrderDate', period);
    const lGroup = periodExpr('VoucherDate', period);

    const [portalSeries, portalTotals, legacySeries, legacyTotals] = await Promise.all([
      this.db.query(
        `SELECT ${pGroup} AS periodLabel, COUNT(*) AS ordersCount,
                CAST(ISNULL(SUM(GrandTotal), 0) AS FLOAT) AS totalSales
         FROM dbo.Orders o WHERE o.OrderStatus <> 'Cancelled' ${pWhere.sql}
         GROUP BY ${pGroup} ORDER BY periodLabel ASC`,
        pWhere.params,
      ),
      this.db.query(
        `SELECT COUNT(*) AS ordersCount, CAST(ISNULL(SUM(GrandTotal), 0) AS FLOAT) AS totalSales
         FROM dbo.Orders o WHERE o.OrderStatus <> 'Cancelled' ${pWhere.sql}`,
        pWhere.params,
      ),
      this.db.query(
        `SELECT ${lGroup} AS periodLabel, COUNT(*) AS voucherCount, SUM(Qty) AS totalQty,
                CAST(ISNULL(SUM(SalesAmount), 0) AS FLOAT) AS totalSales,
                CAST(ISNULL(SUM(Profit), 0) AS FLOAT) AS totalProfit
         FROM dbo.vw_LegacySalesData WHERE 1=1 ${lWhere.sql}
         GROUP BY ${lGroup} ORDER BY periodLabel ASC`,
        lWhere.params,
      ),
      this.db.query(
        `SELECT COUNT(*) AS voucherCount, SUM(Qty) AS totalQty,
                CAST(ISNULL(SUM(SalesAmount), 0) AS FLOAT) AS totalSales,
                CAST(ISNULL(SUM(Profit), 0) AS FLOAT) AS totalProfit
         FROM dbo.vw_LegacySalesData WHERE 1=1 ${lWhere.sql}`,
        lWhere.params,
      ),
    ]);

    return {
      period,
      adminPortal: { summary: portalTotals.recordset[0] || { ordersCount: 0, totalSales: 0 }, series: portalSeries.recordset },
      legacyErp: { source: 'ERP_SALES.dbo.SalesData (Read-Only Historical)', summary: legacyTotals.recordset[0] || {}, series: legacySeries.recordset },
    };
  }

  @Get('orders')
  async orders(@Query() q: Record<string, any>) {
    const oWhere = buildDateWhere('o.OrderDate', q, 'ro');
    const [summaryRes, customerSummaryRes] = await Promise.all([
      this.db.query(
        `SELECT COUNT(*) AS totalOrders,
                SUM(CASE WHEN o.OrderStatus = 'Completed' THEN 1 ELSE 0 END) AS completedOrders,
                SUM(CASE WHEN o.OrderStatus = 'Pending' THEN 1 ELSE 0 END) AS pendingOrders,
                SUM(CASE WHEN o.OrderStatus = 'Processing' THEN 1 ELSE 0 END) AS processingOrders,
                SUM(CASE WHEN o.OrderStatus = 'Cancelled' THEN 1 ELSE 0 END) AS cancelledOrders,
                CAST(ISNULL(SUM(CASE WHEN o.OrderStatus <> 'Cancelled' THEN o.GrandTotal ELSE 0 END), 0) AS FLOAT) AS netOrderValue
         FROM dbo.Orders o WHERE 1=1 ${oWhere.sql}`,
        oWhere.params,
      ),
      this.db.query(
        `SELECT c.CustomerId AS customerId, c.FullName AS customerName, c.Email AS email,
                COUNT(o.OrderId) AS totalOrders,
                CAST(ISNULL(SUM(CASE WHEN o.OrderStatus <> 'Cancelled' THEN o.GrandTotal ELSE 0 END), 0) AS FLOAT) AS totalPurchases,
                MAX(o.OrderDate) AS lastOrderDate
         FROM dbo.Customers c LEFT JOIN dbo.Orders o ON o.CustomerId = c.CustomerId ${oWhere.sql}
         GROUP BY c.CustomerId, c.FullName, c.Email ORDER BY totalPurchases DESC`,
        oWhere.params,
      ),
    ]);
    return { summary: summaryRes.recordset[0] || {}, customerSummaries: customerSummaryRes.recordset };
  }

  @Get('payments')
  async payments(@Query() q: Record<string, any>) {
    const oWhere = buildDateWhere('o.OrderDate', q, 'rp');
    const [codRes, onlineRes, outstandingRes] = await Promise.all([
      this.db.query(
        `SELECT COUNT(*) AS totalCodOrders,
                CAST(ISNULL(SUM(CASE WHEN p.CodCollectionStatus = 'Collected' THEN p.AmountPaid ELSE 0 END), 0) AS FLOAT) AS codCollected,
                CAST(ISNULL(SUM(CASE WHEN ISNULL(p.CodCollectionStatus, 'Pending') <> 'Collected' THEN p.AmountDue - p.AmountPaid ELSE 0 END), 0) AS FLOAT) AS codPending
         FROM dbo.Payments p INNER JOIN dbo.Orders o ON o.OrderId = p.OrderId WHERE p.PaymentMethod = 'COD' ${oWhere.sql}`,
        oWhere.params,
      ),
      this.db.query(
        `SELECT COUNT(*) AS totalOnlineOrders,
                CAST(ISNULL(SUM(CASE WHEN p.PaymentStatus = 'Paid' THEN p.AmountPaid ELSE 0 END), 0) AS FLOAT) AS onlineCollected,
                CAST(ISNULL(SUM(p.RefundAmount), 0) AS FLOAT) AS onlineRefunded,
                CAST(ISNULL(SUM(CASE WHEN p.PaymentStatus = 'Pending' THEN p.AmountDue ELSE 0 END), 0) AS FLOAT) AS onlinePending
         FROM dbo.Payments p INNER JOIN dbo.Orders o ON o.OrderId = p.OrderId WHERE p.PaymentMethod = 'Online' ${oWhere.sql}`,
        oWhere.params,
      ),
      this.db.query(
        `SELECT o.OrderNumber AS orderNumber, o.OrderDate AS orderDate, c.FullName AS customerName,
                p.PaymentMethod AS paymentMethod, p.PaymentStatus AS paymentStatus,
                CAST(p.AmountDue - p.AmountPaid AS FLOAT) AS outstandingAmount
         FROM dbo.Payments p INNER JOIN dbo.Orders o ON o.OrderId = p.OrderId INNER JOIN dbo.Customers c ON c.CustomerId = o.CustomerId
         WHERE p.PaymentStatus = 'Pending' AND (p.AmountDue - p.AmountPaid) > 0 ${oWhere.sql} ORDER BY o.OrderDate DESC`,
        oWhere.params,
      ),
    ]);
    return { cod: codRes.recordset[0] || {}, online: onlineRes.recordset[0] || {}, outstandingList: outstandingRes.recordset };
  }

  @Get('products')
  async products(@Query() q: Record<string, any>) {
    const oWhere = buildDateWhere('o.OrderDate', q, 'rprod');
    const [portalProducts, legacyProducts] = await Promise.all([
      this.db.query(
        `SELECT p.ProductId AS productId, p.Name AS name, p.SKU AS sku, c.Name AS categoryName,
                p.StockQuantity AS stockQuantity, p.Status AS status,
                ISNULL(SUM(CASE WHEN o.OrderStatus <> 'Cancelled' THEN oi.Quantity ELSE 0 END), 0) AS unitsSold,
                CAST(ISNULL(SUM(CASE WHEN o.OrderStatus <> 'Cancelled' THEN oi.LineTotal ELSE 0 END), 0) AS FLOAT) AS revenue
         FROM dbo.Products p INNER JOIN dbo.Categories c ON c.CategoryId = p.CategoryId
         LEFT JOIN dbo.OrderItems oi ON oi.ProductId = p.ProductId
         LEFT JOIN dbo.Orders o ON o.OrderId = oi.OrderId ${oWhere.sql}
         GROUP BY p.ProductId, p.Name, p.SKU, c.Name, p.StockQuantity, p.Status ORDER BY revenue DESC, unitsSold DESC`,
        oWhere.params,
      ),
      this.db.query(
        `SELECT TOP (20) ProductName AS name, VoucherCount AS voucherCount, TotalQty AS unitsSold,
                CAST(TotalSales AS FLOAT) AS revenue, CAST(TotalProfit AS FLOAT) AS profit
         FROM dbo.vw_LegacyProductSummary ORDER BY TotalSales DESC`,
      ),
    ]);
    return { portalProducts: portalProducts.recordset, legacyProducts: legacyProducts.recordset };
  }
}
