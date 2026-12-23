import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AdminDbService } from '../common/admin-db.service';
import { AdminJwtGuard } from '../common/admin-jwt.guard';
import { buildDateWhere } from '../common/admin-date.util';

@UseGuards(AdminJwtGuard)
@Controller('api/admin/dashboard')
export class AdminDashboardController {
  constructor(private db: AdminDbService) {}

  @Get()
  async summary(@Query() q: Record<string, any>) {
    const oWhere = buildDateWhere('o.OrderDate', q, 'ord');
    const tWhere = buildDateWhere('pt.TransactionDate', q, 'tx');

    const [orderStatsRes, catalogRes, paymentStatsRes, breakdownRes, recentTxRes, latestCustomersRes, legacySummaryRes] =
      await Promise.all([
        this.db.query(
          `SELECT COUNT(*) AS totalOrders,
                  SUM(CASE WHEN o.OrderStatus = 'Pending' THEN 1 ELSE 0 END) AS pendingOrders,
                  SUM(CASE WHEN o.OrderStatus = 'Processing' THEN 1 ELSE 0 END) AS processingOrders,
                  SUM(CASE WHEN o.OrderStatus = 'Completed' THEN 1 ELSE 0 END) AS completedOrders,
                  SUM(CASE WHEN o.OrderStatus = 'Cancelled' THEN 1 ELSE 0 END) AS cancelledOrders,
                  CAST(ISNULL(SUM(CASE WHEN o.OrderStatus <> 'Cancelled' THEN o.GrandTotal ELSE 0 END), 0) AS FLOAT) AS totalRevenue
           FROM dbo.Orders o WHERE 1=1 ${oWhere.sql}`,
          oWhere.params,
        ),
        this.db.query(`SELECT (SELECT COUNT(*) FROM dbo.Customers) AS totalCustomers, (SELECT COUNT(*) FROM dbo.Products) AS totalProducts`),
        this.db.query(
          `SELECT CAST(ISNULL(SUM(p.AmountPaid - p.RefundAmount), 0) AS FLOAT) AS totalPaymentsReceived,
                  CAST(ISNULL(SUM(CASE WHEN p.PaymentStatus = 'Pending' THEN p.AmountDue - p.AmountPaid ELSE 0 END), 0) AS FLOAT) AS pendingPayments,
                  CAST(ISNULL(SUM(CASE WHEN p.PaymentMethod = 'COD' THEN p.AmountPaid ELSE 0 END), 0) AS FLOAT) AS codPayments,
                  CAST(ISNULL(SUM(CASE WHEN p.PaymentMethod = 'Online' THEN p.AmountPaid - p.RefundAmount ELSE 0 END), 0) AS FLOAT) AS onlinePayments
           FROM dbo.Payments p INNER JOIN dbo.Orders o ON o.OrderId = p.OrderId WHERE 1=1 ${oWhere.sql}`,
          oWhere.params,
        ),
        this.db.query(
          `SELECT p.PaymentMethod AS method, COUNT(*) AS count,
                  CAST(ISNULL(SUM(p.AmountDue), 0) AS FLOAT) AS totalAmount,
                  CAST(ISNULL(SUM(p.AmountPaid), 0) AS FLOAT) AS paidAmount
           FROM dbo.Payments p INNER JOIN dbo.Orders o ON o.OrderId = p.OrderId WHERE 1=1 ${oWhere.sql}
           GROUP BY p.PaymentMethod`,
          oWhere.params,
        ),
        this.db.query(
          `SELECT TOP (6) pt.TransactionId AS transactionId, pt.TransactionCode AS transactionCode,
                  o.OrderNumber AS orderNumber, c.FullName AS customerName,
                  pt.PaymentMethod AS paymentMethod, pt.TransactionType AS transactionType,
                  CAST(pt.Amount AS FLOAT) AS amount, pt.Status AS status, pt.TransactionDate AS transactionDate
           FROM dbo.PaymentTransactions pt
           INNER JOIN dbo.Orders o ON o.OrderId = pt.OrderId
           INNER JOIN dbo.Customers c ON c.CustomerId = o.CustomerId
           WHERE 1=1 ${tWhere.sql} ORDER BY pt.TransactionDate DESC`,
          tWhere.params,
        ),
        this.db.query(`
          SELECT TOP (6) c.CustomerId AS customerId, c.CustomerCode AS customerCode, c.FullName AS fullName,
                 c.Email AS email, c.Phone AS phone, c.Status AS status, c.CreatedAt AS createdAt,
                 COUNT(o.OrderId) AS totalOrders,
                 CAST(ISNULL(SUM(o.GrandTotal), 0) AS FLOAT) AS totalPurchases
          FROM dbo.Customers c LEFT JOIN dbo.Orders o ON o.CustomerId = c.CustomerId AND o.OrderStatus <> 'Cancelled'
          GROUP BY c.CustomerId, c.CustomerCode, c.FullName, c.Email, c.Phone, c.Status, c.CreatedAt
          ORDER BY c.CreatedAt DESC
        `),
        this.db.query(`
          SELECT COUNT(*) AS voucherCount,
                 CAST(ISNULL(SUM(SalesAmount), 0) AS FLOAT) AS totalSales,
                 CAST(ISNULL(SUM(Profit), 0) AS FLOAT) AS totalProfit
          FROM dbo.vw_LegacySalesData
        `),
      ]);

    const os = orderStatsRes.recordset[0] || {};
    const cat = catalogRes.recordset[0] || {};
    const ps = paymentStatsRes.recordset[0] || {};

    return {
      stats: {
        totalOrders: os.totalOrders || 0,
        pendingOrders: os.pendingOrders || 0,
        processingOrders: os.processingOrders || 0,
        completedOrders: os.completedOrders || 0,
        cancelledOrders: os.cancelledOrders || 0,
        totalRevenue: os.totalRevenue || 0,
        totalCustomers: cat.totalCustomers || 0,
        totalProducts: cat.totalProducts || 0,
        totalPaymentsReceived: ps.totalPaymentsReceived || 0,
        pendingPayments: ps.pendingPayments || 0,
        codPayments: ps.codPayments || 0,
        onlinePayments: ps.onlinePayments || 0,
      },
      paymentBreakdown: breakdownRes.recordset,
      recentTransactions: recentTxRes.recordset,
      latestCustomers: latestCustomersRes.recordset,
      legacyErpSummary: legacySummaryRes.recordset[0] || { voucherCount: 0, totalSales: 0, totalProfit: 0 },
    };
  }

  @Get('monthly-sales')
  async monthlySales(@Query() q: Record<string, any>) {
    const oWhere = buildDateWhere('o.OrderDate', q, 'ms');
    const [portalRes, legacyRes] = await Promise.all([
      this.db.query(
        `SELECT FORMAT(o.OrderDate, 'yyyy-MM') AS month,
                CAST(ISNULL(SUM(CASE WHEN o.OrderStatus <> 'Cancelled' THEN o.GrandTotal ELSE 0 END), 0) AS FLOAT) AS revenue
         FROM dbo.Orders o WHERE 1=1 ${oWhere.sql}
         GROUP BY FORMAT(o.OrderDate, 'yyyy-MM') ORDER BY month ASC`,
        oWhere.params,
      ),
      this.db.query(`SELECT YearMonth AS month, CAST(TotalSales AS FLOAT) AS legacySales FROM dbo.vw_LegacyMonthlySales ORDER BY YearMonth ASC`),
    ]);
    return { portalMonthly: portalRes.recordset, legacyMonthly: legacyRes.recordset };
  }

  @Get('monthly-orders')
  async monthlyOrders(@Query() q: Record<string, any>) {
    const oWhere = buildDateWhere('o.OrderDate', q, 'mo');
    const res = await this.db.query(
      `SELECT FORMAT(o.OrderDate, 'yyyy-MM') AS month, COUNT(*) AS totalOrders,
              SUM(CASE WHEN o.OrderStatus = 'Completed' THEN 1 ELSE 0 END) AS completedOrders,
              SUM(CASE WHEN o.OrderStatus = 'Cancelled' THEN 1 ELSE 0 END) AS cancelledOrders
       FROM dbo.Orders o WHERE 1=1 ${oWhere.sql}
       GROUP BY FORMAT(o.OrderDate, 'yyyy-MM') ORDER BY month ASC`,
      oWhere.params,
    );
    return res.recordset;
  }

  @Get('recent-orders')
  async recentOrders(@Query() q: Record<string, any>) {
    const oWhere = buildDateWhere('o.OrderDate', q, 'ro');
    const res = await this.db.query(
      `SELECT TOP (8) o.OrderId AS orderId, o.OrderNumber AS orderNumber, o.OrderDate AS orderDate,
              c.FullName AS customerName, CAST(o.GrandTotal AS FLOAT) AS grandTotal,
              o.PaymentMethod AS paymentMethod, o.PaymentStatus AS paymentStatus, o.OrderStatus AS orderStatus
       FROM dbo.Orders o INNER JOIN dbo.Customers c ON c.CustomerId = o.CustomerId
       WHERE 1=1 ${oWhere.sql} ORDER BY o.OrderDate DESC`,
      oWhere.params,
    );
    return res.recordset;
  }

  @Get('top-products')
  async topProducts(@Query() q: Record<string, any>) {
    const oWhere = buildDateWhere('o.OrderDate', q, 'tp');
    const [portalTop, legacyTop] = await Promise.all([
      this.db.query(
        `SELECT TOP (6) p.ProductId AS productId, p.Name AS name, p.SKU AS sku,
                SUM(oi.Quantity) AS unitsSold, CAST(SUM(oi.LineTotal) AS FLOAT) AS revenue
         FROM dbo.OrderItems oi
         INNER JOIN dbo.Orders o ON o.OrderId = oi.OrderId
         INNER JOIN dbo.Products p ON p.ProductId = oi.ProductId
         WHERE o.OrderStatus <> 'Cancelled' ${oWhere.sql}
         GROUP BY p.ProductId, p.Name, p.SKU ORDER BY SUM(oi.LineTotal) DESC`,
        oWhere.params,
      ),
      this.db.query(`SELECT TOP (6) ProductName AS name, TotalQty AS unitsSold, CAST(TotalSales AS FLOAT) AS revenue FROM dbo.vw_LegacyProductSummary ORDER BY TotalSales DESC`),
    ]);
    return { portalTopProducts: portalTop.recordset, legacyTopProducts: legacyTop.recordset };
  }
}
