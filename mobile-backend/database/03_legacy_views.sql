-- ============================================================
-- 03_legacy_views.sql
-- Read-only views in ERP_ADMIN_PORTAL pointing to ERP_SALES
-- Keeps ERP_SALES untouched and clearly separated from new portal orders
-- ============================================================
USE [ERP_ADMIN_PORTAL];
GO

CREATE OR ALTER VIEW dbo.vw_LegacySalesData AS
SELECT
    Id,
    VoucherNo,
    VoucherDate,
    MonthNo,
    MonthName,
    Customer,
    Product,
    Region,
    Salesperson,
    Qty,
    SalesAmount,
    PurchaseAmount,
    Profit,
    Receivable,
    PayableAmount
FROM [ERP_SALES].dbo.SalesData;
GO

CREATE OR ALTER VIEW dbo.vw_LegacySalesOrders AS
SELECT
    OrderId,
    VoucherNumber,
    VoucherType,
    RoutePlan,
    OrderDate,
    Customer,
    Balance,
    Overdue,
    LastPayment,
    DeliveryDate,
    Notes,
    Status,
    Authorized,
    IsDraft,
    CreatedAt,
    UpdatedAt
FROM [ERP_SALES].dbo.SalesOrders;
GO

CREATE OR ALTER VIEW dbo.vw_LegacyMonthlySales AS
SELECT
    YEAR(VoucherDate) AS SalesYear,
    MONTH(VoucherDate) AS SalesMonth,
    FORMAT(VoucherDate, 'yyyy-MM') AS YearMonth,
    MIN(MonthName) AS MonthLabel,
    COUNT(*) AS VoucherCount,
    SUM(Qty) AS TotalQty,
    SUM(SalesAmount) AS TotalSales,
    SUM(PurchaseAmount) AS TotalPurchases,
    SUM(Profit) AS TotalProfit
FROM [ERP_SALES].dbo.SalesData
GROUP BY YEAR(VoucherDate), MONTH(VoucherDate), FORMAT(VoucherDate, 'yyyy-MM');
GO

CREATE OR ALTER VIEW dbo.vw_LegacyCustomers AS
SELECT
    Customer AS CustomerName,
    COUNT(*) AS LegacyVoucherCount,
    SUM(Qty) AS LegacyTotalQty,
    SUM(SalesAmount) AS LegacyTotalSales,
    SUM(Receivable) AS LegacyReceivable,
    MAX(VoucherDate) AS LegacyLastVoucherDate
FROM [ERP_SALES].dbo.SalesData
WHERE Customer IS NOT NULL AND LTRIM(RTRIM(Customer)) <> ''
GROUP BY Customer;
GO

CREATE OR ALTER VIEW dbo.vw_LegacyProductSummary AS
SELECT
    Product AS ProductName,
    COUNT(*) AS VoucherCount,
    SUM(Qty) AS TotalQty,
    SUM(SalesAmount) AS TotalSales,
    SUM(Profit) AS TotalProfit
FROM [ERP_SALES].dbo.SalesData
WHERE Product IS NOT NULL AND LTRIM(RTRIM(Product)) <> ''
GROUP BY Product;
GO
