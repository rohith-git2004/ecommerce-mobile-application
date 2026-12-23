-- ============================================================
-- 05_seed_data.sql
-- Complete seed data for MobileDB (User Auth, Shop, Admin Portal, ERP, AI, Legacy Views)
-- ============================================================
USE [MobileDB];
GO

SET NOCOUNT ON;

-- 1. User Accounts (Customer / Mobile App Login)
IF NOT EXISTS (SELECT 1 FROM dbo.TblHUserHead)
BEGIN
    INSERT INTO dbo.TblHUserHead (HUser_Code, HUser_Name, HUser_Email, HUser_Pasword_Enter, HUser_IsActive)
    VALUES
    ('DEMO',  'Demo Customer',    'demo@euroclouderp.com',  'Demo@123', 1),
    ('USER1', 'Ahmed Al Mansoor', 'ahmed@futaimtrade.ae',   'User@123', 1),
    ('USER2', 'Sara Khalid',      'sara@gulfhardware.ae',   'User@123', 1);
END
GO

-- 2. ERP Product Master, Part Numbers & Stock (Shop Module)
IF NOT EXISTS (SELECT 1 FROM dbo.TblHProdMaster)
BEGIN
    INSERT INTO dbo.TblHProdMaster (HProd_SysID, HProd_Code, HProd_Short_Name, HProd_Module_SysID, HProd_Module_Name)
    VALUES
    (1001, 'PRD-1001', 'Bosch GSB 18V-50 Cordless Hammer Drill',   1, 'Power Tools'),
    (1002, 'PRD-1002', 'Makita 9557HN Angle Grinder 4-1/2"',         1, 'Power Tools'),
    (1003, 'PRD-1003', 'SKF 6205-2RS1 Deep Groove Ball Bearing',     2, 'Bearings & Seals'),
    (1004, 'PRD-1004', 'Siemens 3RT2016-1BB41 Power Contactor 9A',   3, 'Electrical'),
    (1005, 'PRD-1005', 'Schneider iC60N 16A 2P Circuit Breaker',     3, 'Electrical'),
    (1006, 'PRD-1006', '3M SecureFit Safety Goggles Clear Anti-Fog', 4, 'Safety Gear'),
    (1007, 'PRD-1007', 'Fluke 117 Electricians True-RMS Multimeter', 3, 'Electrical'),
    (1008, 'PRD-1008', 'DeWalt DCD791P2 XR Brushless Drill Kit',     1, 'Power Tools');

    INSERT INTO dbo.TblHPartNo
        (Hpart_Prod_SysID, Hpart_Manuf_SysID, Hpart_Manuf_Code, Hpart_Manuf_Name, Hpart_Brand_SysID, Hpart_Brand_Code, Hpart_Brand_Name, Hpart_Part_No, Hpart_OEMPart_No, Hpart_Market_Selling_Rate, Hpart_DefPartYn_SysID)
    VALUES
    (1001, 10, 'MF-BOSCH', 'Bosch Industrial',  101, 'BR-BOSCH', 'BOSCH',     '06019H5100', 'GSB18V50',   645.00, 'Y'),
    (1002, 11, 'MF-MAK',   'Makita Corp',       102, 'BR-MAK',   'MAKITA',    '9557HN',     'MK-9557',    285.00, 'Y'),
    (1003, 12, 'MF-SKF',   'SKF Group',         103, 'BR-SKF',   'SKF',       '6205-2RS1',  'SKF-6205',    28.50, 'Y'),
    (1004, 13, 'MF-SIEM',  'Siemens AG',        104, 'BR-SIEM',  'SIEMENS',   '3RT20161BB', 'SIE-3RT20',  145.00, 'Y'),
    (1005, 14, 'MF-SCHN',  'Schneider Electric',105, 'BR-SCHN',  'SCHNEIDER', 'A9F74216',   'SCH-IC60N',   62.00, 'Y'),
    (1006, 15, 'MF-3M',    '3M Safety',         106, 'BR-3M',    '3M',        'SF401AF',    '3M-SF401',    35.00, 'Y'),
    (1007, 16, 'MF-FLUKE', 'Fluke Corp',        107, 'BR-FLUKE', 'FLUKE',     'FLUKE-117',  'FLK-117',    790.00, 'Y'),
    (1008, 17, 'MF-DEW',   'DeWalt Tools',      108, 'BR-DEW',   'DEWALT',    'DCD791P2',   'DW-791P2',   820.00, 'Y');

    INSERT INTO dbo.TblHStockPosting (Stp_Alld_Prod_SysID, Stp_Alld_WhOne_Code, Stp_Alld_Prod_InQty, Stp_Alld_Prod_OutQty)
    VALUES
    (1001, 'WH-MAIN', 40, 5), (1001, 'DXB WH', 25, 0),
    (1002, 'WH-MAIN', 60, 10),(1002, 'DXB WH', 30, 0),
    (1003, 'WH-MAIN', 250, 20),(1003, 'DXB WH', 150, 0),
    (1004, 'WH-MAIN', 45, 5), (1004, 'DXB WH', 20, 0),
    (1005, 'WH-MAIN', 120, 15),(1005, 'DXB WH', 80, 0),
    (1006, 'WH-MAIN', 200, 10),(1006, 'DXB WH', 100, 0),
    (1007, 'WH-MAIN', 18, 2), (1007, 'DXB WH', 10, 0),
    (1008, 'WH-MAIN', 22, 4), (1008, 'DXB WH', 12, 0);
END
GO

-- 3. Admin Portal Categories, Products & Product Images
IF NOT EXISTS (SELECT 1 FROM dbo.Categories)
BEGIN
    INSERT INTO dbo.Categories (Name, Slug, Description, IsActive)
    VALUES
    ('Power Tools',       'power-tools',       'Cordless drills, grinders, and heavy-duty tools', 1),
    ('Bearings & Seals',  'bearings-seals',    'Industrial ball bearings, roller bearings, and seals', 1),
    ('Electrical',        'electrical',        'Contactors, circuit breakers, and test instruments', 1),
    ('Safety Gear',       'safety-gear',       'PPE, safety glasses, helmets, and gloves', 1);
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Products)
BEGIN
    DECLARE @cTools INT = (SELECT CategoryId FROM dbo.Categories WHERE Slug = 'power-tools');
    DECLARE @cBear  INT = (SELECT CategoryId FROM dbo.Categories WHERE Slug = 'bearings-seals');
    DECLARE @cElec  INT = (SELECT CategoryId FROM dbo.Categories WHERE Slug = 'electrical');
    DECLARE @cSafe  INT = (SELECT CategoryId FROM dbo.Categories WHERE Slug = 'safety-gear');

    INSERT INTO dbo.Products (CategoryId, Name, SKU, Description, SellingPrice, OriginalPrice, StockQuantity, Status)
    VALUES
    (@cTools, 'Bosch GSB 18V-50 Cordless Hammer Drill',   'SKU-1001', 'Brushless 18V cordless impact drill with 2x 2.0Ah batteries and charger.', 645.00, 720.00, 60, 'Active'),
    (@cTools, 'Makita 9557HN Angle Grinder 4-1/2"',         'SKU-1002', '840W compact angle grinder with labyrinth construction.', 285.00, 320.00, 80, 'Active'),
    (@cBear,  'SKF 6205-2RS1 Deep Groove Ball Bearing',     'SKU-1003', '25x52x15mm sealed deep groove ball bearing for industrial motors.', 28.50, 35.00, 380, 'Active'),
    (@cElec,  'Siemens 3RT2016-1BB41 Power Contactor 9A',   'SKU-1004', '3-pole, 4 kW / 400 V, 24 V DC coil industrial contactor.', 145.00, 165.00, 60, 'Active'),
    (@cElec,  'Schneider iC60N 16A 2P Circuit Breaker',     'SKU-1005', 'Acti9 iC60N 2-pole 16A C-curve miniature circuit breaker.', 62.00, 70.00, 185, 'Active'),
    (@cSafe,  '3M SecureFit Safety Goggles Clear Anti-Fog', 'SKU-1006', 'Lightweight safety eyewear with Scotchgard anti-fog coating.', 35.00, 42.00, 290, 'Active');

    INSERT INTO dbo.ProductImages (ProductId, ImagePath, OriginalFileName, MimeType, FileSizeBytes, IsPrimary, SortOrder)
    SELECT ProductId,
           '/uploads/products/sample-' + CAST(ROW_NUMBER() OVER (ORDER BY ProductId) AS VARCHAR(10)) + '.png',
           'sample-' + CAST(ROW_NUMBER() OVER (ORDER BY ProductId) AS VARCHAR(10)) + '.png',
           'image/png',
           70,
           1,
           0
    FROM dbo.Products;
END
GO

-- 4. Admin Portal Customers & Addresses
IF NOT EXISTS (SELECT 1 FROM dbo.Customers)
BEGIN
    INSERT INTO dbo.Customers (CustomerCode, FullName, Email, Phone, LegacyCustomerName, Status)
    VALUES
    ('CUST-1001', 'Ahmed Al Mansoor', 'ahmed@futaimtrade.ae',   '+971-50-1234501', 'Al Futtaim Trading',        'Active'),
    ('CUST-1002', 'Sara Khalid',      'sara@gulfhardware.ae',   '+971-50-1234502', 'Gulf Hardware Co',          'Active'),
    ('CUST-1003', 'Rajesh Nair',      'rajesh@emiratessteel.ae','+971-55-9876543', 'Emirates Steel LLC',        'Active'),
    ('CUST-1004', 'Omar Hassan',      'omar@dubaisupply.ae',    '+971-52-4567890', 'Dubai Industrial Supplies', 'Active');

    INSERT INTO dbo.CustomerAddresses (CustomerId, AddressType, RecipientName, Phone, Line1, City, State, PostalCode, Country, IsDefault)
    SELECT CustomerId, 'Shipping', FullName, Phone, 'Warehouse 12, Al Quoz Industrial Area 3', 'Dubai', 'Dubai', '00000', 'UAE', 1
    FROM dbo.Customers;
END
GO

-- 5. Admin Portal Orders, OrderItems, Payments & Transactions
IF NOT EXISTS (SELECT 1 FROM dbo.Orders)
BEGIN
    DECLARE @cust1 INT = (SELECT TOP 1 CustomerId FROM dbo.Customers WHERE Email = 'ahmed@futaimtrade.ae');
    DECLARE @cust2 INT = (SELECT TOP 1 CustomerId FROM dbo.Customers WHERE Email = 'sara@gulfhardware.ae');
    DECLARE @cust3 INT = (SELECT TOP 1 CustomerId FROM dbo.Customers WHERE Email = 'rajesh@emiratessteel.ae');
    DECLARE @cust4 INT = (SELECT TOP 1 CustomerId FROM dbo.Customers WHERE Email = 'omar@dubaisupply.ae');

    DECLARE @p1 INT = (SELECT TOP 1 ProductId FROM dbo.Products WHERE SKU = 'SKU-1001');
    DECLARE @p2 INT = (SELECT TOP 1 ProductId FROM dbo.Products WHERE SKU = 'SKU-1002');
    DECLARE @p4 INT = (SELECT TOP 1 ProductId FROM dbo.Products WHERE SKU = 'SKU-1004');
    DECLARE @p5 INT = (SELECT TOP 1 ProductId FROM dbo.Products WHERE SKU = 'SKU-1005');

    INSERT INTO dbo.Orders (OrderNumber, CustomerId, OrderDate, OrderStatus, PaymentMethod, PaymentStatus, SubTotal, DiscountAmount, TaxAmount, DeliveryCharges, GrandTotal, ShippingAddressJson, BillingAddressJson, Notes)
    VALUES
    ('ORD-2026-0001', @cust1, DATEADD(DAY, -12, GETDATE()), 'Completed',  'Online', 'Paid',    1290.00, 0,  64.50, 25.00, 1379.50, '{"line1":"Al Quoz Ind 3","city":"Dubai","country":"UAE"}', '{"line1":"Al Quoz Ind 3","city":"Dubai","country":"UAE"}', 'Delivered on time'),
    ('ORD-2026-0002', @cust2, DATEADD(DAY, -8,  GETDATE()), 'Completed',  'COD',    'Paid',     570.00, 0,  28.50, 20.00,  618.50, '{"line1":"Jebel Ali Free Zone","city":"Dubai","country":"UAE"}', '{"line1":"Jebel Ali Free Zone","city":"Dubai","country":"UAE"}', 'COD collected by driver'),
    ('ORD-2026-0003', @cust3, DATEADD(DAY, -4,  GETDATE()), 'Processing', 'COD',    'Pending',  725.00, 0,  36.25, 25.00,  786.25, '{"line1":"Mussafah M-14","city":"Abu Dhabi","country":"UAE"}', '{"line1":"Mussafah M-14","city":"Abu Dhabi","country":"UAE"}', 'Awaiting dispatch'),
    ('ORD-2026-0004', @cust4, DATEADD(DAY, -2,  GETDATE()), 'Pending',    'Online', 'Pending',  620.00, 0,  31.00, 20.00,  671.00, '{"line1":"DIP Phase 2","city":"Dubai","country":"UAE"}', '{"line1":"DIP Phase 2","city":"Dubai","country":"UAE"}', 'Payment link sent'),
    ('ORD-2026-0005', @cust1, DATEADD(DAY, -1,  GETDATE()), 'Shipped',    'COD',    'Pending',  285.00, 0,  14.25, 15.00,  314.25, '{"line1":"Al Quoz Ind 3","city":"Dubai","country":"UAE"}', '{"line1":"Al Quoz Ind 3","city":"Dubai","country":"UAE"}', 'Out for delivery');

    INSERT INTO dbo.OrderItems (OrderId, ProductId, ProductName, SKU, Quantity, UnitPrice, LineTotal)
    SELECT o.OrderId, @p1, 'Bosch GSB 18V-50 Cordless Hammer Drill', 'SKU-1001', 2, 645.00, 1290.00 FROM dbo.Orders o WHERE o.OrderNumber = 'ORD-2026-0001'
    UNION ALL
    SELECT o.OrderId, @p2, 'Makita 9557HN Angle Grinder 4-1/2"', 'SKU-1002', 2, 285.00, 570.00 FROM dbo.Orders o WHERE o.OrderNumber = 'ORD-2026-0002'
    UNION ALL
    SELECT o.OrderId, @p4, 'Siemens 3RT2016-1BB41 Power Contactor 9A', 'SKU-1004', 5, 145.00, 725.00 FROM dbo.Orders o WHERE o.OrderNumber = 'ORD-2026-0003'
    UNION ALL
    SELECT o.OrderId, @p5, 'Schneider iC60N 16A 2P Circuit Breaker', 'SKU-1005', 10, 62.00, 620.00 FROM dbo.Orders o WHERE o.OrderNumber = 'ORD-2026-0004'
    UNION ALL
    SELECT o.OrderId, @p2, 'Makita 9557HN Angle Grinder 4-1/2"', 'SKU-1002', 1, 285.00, 285.00 FROM dbo.Orders o WHERE o.OrderNumber = 'ORD-2026-0005';

    INSERT INTO dbo.Payments (OrderId, PaymentMethod, AmountDue, AmountPaid, RefundAmount, PaymentStatus, RefundStatus, CodCollectionStatus, CollectedBy, CollectionDate)
    SELECT OrderId,
           PaymentMethod,
           GrandTotal,
           CASE WHEN PaymentStatus = 'Paid' THEN GrandTotal ELSE 0 END,
           0,
           PaymentStatus,
           'None',
           CASE WHEN PaymentMethod = 'COD' THEN (CASE WHEN PaymentStatus = 'Paid' THEN 'Collected' ELSE 'Pending' END) ELSE NULL END,
           CASE WHEN PaymentMethod = 'COD' AND PaymentStatus = 'Paid' THEN 'Driver Rashid' ELSE NULL END,
           CASE WHEN PaymentStatus = 'Paid' THEN DATEADD(DAY, 1, OrderDate) ELSE NULL END
    FROM dbo.Orders;

    INSERT INTO dbo.PaymentTransactions (PaymentId, OrderId, TransactionCode, PaymentMethod, GatewayName, GatewayReference, GatewayVerified, TransactionType, Amount, Status, Notes)
    SELECT p.PaymentId,
           p.OrderId,
           'TXN-' + o.OrderNumber,
           p.PaymentMethod,
           CASE WHEN p.PaymentMethod = 'Online' THEN 'Stripe' ELSE NULL END,
           CASE WHEN p.PaymentStatus = 'Paid' THEN 'REF-' + o.OrderNumber ELSE NULL END,
           CASE WHEN p.PaymentMethod = 'Online' AND p.PaymentStatus = 'Paid' THEN 1 ELSE 0 END,
           'Payment',
           p.AmountDue,
           p.PaymentStatus,
           'Initial payment record'
    FROM dbo.Payments p
    JOIN dbo.Orders o ON o.OrderId = p.OrderId;

    INSERT INTO dbo.OrderStatusHistory (OrderId, PreviousStatus, NewStatus, Notes)
    SELECT OrderId, NULL, OrderStatus, 'Order seeded' FROM dbo.Orders;
END
GO

-- 6. Application Settings
IF NOT EXISTS (SELECT 1 FROM dbo.ApplicationSettings)
BEGIN
    INSERT INTO dbo.ApplicationSettings (SettingKey, SettingValue, Description)
    VALUES
    ('StoreName', 'EuroCloud Industrial Store', 'Display name for storefront and admin portal'),
    ('Currency', 'AED', 'Default transaction currency'),
    ('VatRate', '5', 'Default VAT percentage'),
    ('LowStockThreshold', '15', 'Alert threshold for low stock items');
END
GO

-- 7. ERP Transactions (Dashboard, Chart Builder, AI Assistant)
IF NOT EXISTS (SELECT 1 FROM dbo.TblTransDetail)
BEGIN
    INSERT INTO dbo.TblTransDetail
        (Alld_Vou_No, Alld_Vou_Date, Alld_VouType_Name, Alld_CusVen_Name, Alld_ProdShort_Name, Alld_SalesOffice_Name, Alld_Sman_Name, Alld_SingleCo_Name, Alld_Div_Name, Alld_Dept_Name, Alld_WhOne_Name, Alld_CostCent_Name, Alld_Curr_Name, Alld_Prod_Qty, Alld_Gross_OrgCurr, Alld_Discount_OrgCurr, Alld_Net_OrgCurr, Alld_Debit_OrgCurr, Alld_Credit_OrgCurr)
    VALUES
    -- Current Month Sales & Purchases
    ('SI-2601', DATEADD(DAY, -2, GETDATE()), 'Sales Invoice',    'Al Futtaim Trading',        'Bosch GSB 18V-50 Cordless Hammer Drill',   'Dubai',     'Ahmed Ali',   'EuroCloud LLC', 'Trading', 'Tools',      'WH-MAIN', 'CC-DXB', 'AED', 12, 7740,  0, 7740,  7740, 0),
    ('SI-2602', DATEADD(DAY, -4, GETDATE()), 'Sales Invoice',    'Emirates Steel LLC',        'Siemens 3RT2016-1BB41 Power Contactor 9A',   'Abu Dhabi', 'Sara Khan',   'EuroCloud LLC', 'Trading', 'Electrical', 'WH-MAIN', 'CC-AUH', 'AED', 40, 5800,  0, 5800,  5800, 0),
    ('SI-2603', DATEADD(DAY, -5, GETDATE()), 'Sales Invoice',    'Gulf Hardware Co',          'Makita 9557HN Angle Grinder 4-1/2"',         'Sharjah',   'John Mathew', 'EuroCloud LLC', 'Trading', 'Tools',      'DXB WH',  'CC-SHJ', 'AED', 25, 7125,  0, 7125,  7125, 0),
    ('PI-2601', DATEADD(DAY, -6, GETDATE()), 'Purchase Invoice', 'Bosch Middle East FZE',     'Bosch GSB 18V-50 Cordless Hammer Drill',   'Dubai',     'Procurement', 'EuroCloud LLC', 'Trading', 'Tools',      'WH-MAIN', 'CC-DXB', 'AED', 20, 9600,  0, 9600,  0, 9600),
    ('PI-2602', DATEADD(DAY, -7, GETDATE()), 'Purchase Invoice', 'Siemens Industrial FZCO',   'Siemens 3RT2016-1BB41 Power Contactor 9A',   'Abu Dhabi', 'Procurement', 'EuroCloud LLC', 'Trading', 'Electrical', 'WH-MAIN', 'CC-AUH', 'AED', 50, 5000,  0, 5000,  0, 5000),
    -- Last Month Sales & Purchases
    ('SI-2511', DATEADD(MONTH, -1, DATEADD(DAY, -3, GETDATE())), 'Sales Invoice', 'Dubai Industrial Supplies', 'Fluke 117 Electricians True-RMS Multimeter', 'Dubai', 'Ahmed Ali', 'EuroCloud LLC', 'Trading', 'Electrical', 'WH-MAIN', 'CC-DXB', 'AED', 10, 7900, 0, 7900, 7900, 0),
    ('SI-2512', DATEADD(MONTH, -1, DATEADD(DAY, -8, GETDATE())), 'Sales Invoice', 'Al Futtaim Trading',        'DeWalt DCD791P2 XR Brushless Drill Kit',     'Dubai', 'Sara Khan', 'EuroCloud LLC', 'Trading', 'Tools',      'DXB WH',  'CC-DXB', 'AED', 15, 12300,0, 12300,12300,0),
    ('SI-2513', DATEADD(MONTH, -1, DATEADD(DAY, -12,GETDATE())), 'Sales Invoice', 'Gulf Hardware Co',          'SKF 6205-2RS1 Deep Groove Ball Bearing',     'Sharjah','John Mathew','EuroCloud LLC','Trading', 'Bearings',   'WH-MAIN', 'CC-SHJ', 'AED', 200,5700, 0, 5700, 5700, 0),
    ('PI-2511', DATEADD(MONTH, -1, DATEADD(DAY, -10,GETDATE())), 'Purchase Invoice', 'DeWalt Gulf',            'DeWalt DCD791P2 XR Brushless Drill Kit',     'Dubai', 'Procurement', 'EuroCloud LLC', 'Trading', 'Tools',      'DXB WH',  'CC-DXB', 'AED', 20, 11800,0, 11800,0, 11800),
    -- 2 Months Ago
    ('SI-2401', DATEADD(MONTH, -2, DATEADD(DAY, -5, GETDATE())), 'Sales Invoice', 'Emirates Steel LLC',        'Schneider iC60N 16A 2P Circuit Breaker',     'Abu Dhabi','Ahmed Ali','EuroCloud LLC', 'Trading', 'Electrical', 'WH-MAIN', 'CC-AUH', 'AED', 120,7440, 0, 7440, 7440, 0),
    ('SI-2402', DATEADD(MONTH, -2, DATEADD(DAY, -14,GETDATE())), 'Sales Invoice', 'Dubai Industrial Supplies', '3M SecureFit Safety Goggles Clear Anti-Fog', 'Dubai', 'Sara Khan', 'EuroCloud LLC', 'Trading', 'Safety',     'WH-MAIN', 'CC-DXB', 'AED', 180,6300, 0, 6300, 6300, 0),
    ('PI-2401', DATEADD(MONTH, -2, DATEADD(DAY, -16,GETDATE())), 'Purchase Invoice', 'Schneider Electric ME',  'Schneider iC60N 16A 2P Circuit Breaker',     'Abu Dhabi','Procurement','EuroCloud LLC','Trading', 'Electrical', 'WH-MAIN', 'CC-AUH', 'AED', 150,6750, 0, 6750, 0, 6750),
    -- 3 Months Ago
    ('SI-2301', DATEADD(MONTH, -3, DATEADD(DAY, -6, GETDATE())), 'Sales Invoice', 'Al Futtaim Trading',        'Bosch GSB 18V-50 Cordless Hammer Drill',   'Dubai', 'John Mathew','EuroCloud LLC', 'Trading', 'Tools',      'WH-MAIN', 'CC-DXB', 'AED', 18, 11610,0, 11610,11610,0),
    ('PI-2301', DATEADD(MONTH, -3, DATEADD(DAY, -9, GETDATE())), 'Purchase Invoice', 'Bosch Middle East FZE', 'Bosch GSB 18V-50 Cordless Hammer Drill',   'Dubai', 'Procurement','EuroCloud LLC', 'Trading', 'Tools',      'WH-MAIN', 'CC-DXB', 'AED', 25, 8500, 0, 8500, 0, 8500);
END
GO

-- 8. ERP Outstanding Bills (Overdue Customers & Supplier Payables)
IF NOT EXISTS (SELECT 1 FROM dbo.TblDInvAlloc)
BEGIN
    INSERT INTO dbo.TblDInvAlloc
        (InvAlloc_Allh_Vou_No, InvAlloc_Allh_Due_Date, InvAlloc_Allh_Acc_Name, InvAlloc_Allh_SingleCo_Name, InvAlloc_Allh_VouType_Name, InvAlloc_Total_BillAmt, InvAlloc_Amt_Allocated, InvAlloc_Net_Bal, InvAlloc_Allh_Debit_OrgCurr, InvAlloc_Allh_Credit_OrgCurr)
    VALUES
    -- Customer Receivables (positive InvAlloc_Net_Bal)
    ('SI-2511', DATEADD(DAY, -42, GETDATE()), 'Dubai Industrial Supplies', 'EuroCloud LLC', 'Sales Invoice', 7900.00, 2000.00, 5900.00, 7900.00, 2000.00),
    ('SI-2401', DATEADD(DAY, -75, GETDATE()), 'Emirates Steel LLC',        'EuroCloud LLC', 'Sales Invoice', 7440.00,    0.00, 7440.00, 7440.00,    0.00),
    ('SI-2601', DATEADD(DAY,  15, GETDATE()), 'Al Futtaim Trading',        'EuroCloud LLC', 'Sales Invoice', 7740.00,    0.00, 7740.00, 7740.00,    0.00),
    ('SI-2513', DATEADD(DAY, -18, GETDATE()), 'Gulf Hardware Co',          'EuroCloud LLC', 'Sales Invoice', 5700.00, 1700.00, 4000.00, 5700.00, 1700.00),
    -- Supplier Payables (negative InvAlloc_Net_Bal)
    ('PI-2601', DATEADD(DAY,   3, GETDATE()), 'Bosch Middle East FZE',     'EuroCloud LLC', 'Purchase Invoice', 9600.00, 0.00, -9600.00, 0.00, 9600.00),
    ('PI-2602', DATEADD(DAY,   6, GETDATE()), 'Siemens Industrial FZCO',   'EuroCloud LLC', 'Purchase Invoice', 5000.00, 0.00, -5000.00, 0.00, 5000.00),
    ('PI-2511', DATEADD(DAY, -12, GETDATE()), 'DeWalt Gulf',               'EuroCloud LLC', 'Purchase Invoice',11800.00, 5000.00,-6800.00,5000.00,11800.00);
END
GO

-- 9. Legacy SalesData & SalesOrders (for vw_Legacy* views)
IF NOT EXISTS (SELECT 1 FROM dbo.SalesData)
BEGIN
    INSERT INTO dbo.SalesData (VoucherNo, VoucherDate, MonthNo, MonthName, Customer, Product, Region, Salesperson, Qty, SalesAmount, PurchaseAmount, Profit, Receivable, PayableAmount)
    SELECT
        Alld_Vou_No,
        Alld_Vou_Date,
        MONTH(Alld_Vou_Date),
        DATENAME(MONTH, Alld_Vou_Date),
        Alld_CusVen_Name,
        Alld_ProdShort_Name,
        Alld_SalesOffice_Name,
        Alld_Sman_Name,
        Alld_Prod_Qty,
        CASE WHEN Alld_VouType_Name LIKE '%Sales%' THEN Alld_Net_OrgCurr ELSE 0 END,
        CASE WHEN Alld_VouType_Name LIKE '%Purchase%' THEN Alld_Net_OrgCurr ELSE 0 END,
        CASE WHEN Alld_VouType_Name LIKE '%Sales%' THEN Alld_Net_OrgCurr * 0.25 ELSE 0 END,
        CASE WHEN Alld_VouType_Name LIKE '%Sales%' THEN Alld_Net_OrgCurr * 0.30 ELSE 0 END,
        CASE WHEN Alld_VouType_Name LIKE '%Purchase%' THEN Alld_Net_OrgCurr * 0.40 ELSE 0 END
    FROM dbo.TblTransDetail;
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.SalesOrders)
BEGIN
    INSERT INTO dbo.SalesOrders (VoucherNumber, VoucherType, RoutePlan, OrderDate, Customer, Balance, Overdue, LastPayment, DeliveryDate, Notes, Status)
    VALUES
    ('SO-1001', 'Sales Order', 'Dubai Central', DATEADD(DAY, -20, GETDATE()), 'Al Futtaim Trading', 7740, 0, 5000, DATEADD(DAY, -15, GETDATE()), 'Delivered', 'Completed'),
    ('SO-1002', 'Sales Order', 'Abu Dhabi',     DATEADD(DAY, -14, GETDATE()), 'Emirates Steel LLC', 7440, 7440, 0, DATEADD(DAY, -10, GETDATE()), 'Payment pending', 'Confirmed'),
    ('SO-1003', 'Sales Order', 'Sharjah',       DATEADD(DAY,  -6, GETDATE()), 'Gulf Hardware Co',   4000, 4000, 1700, DATEADD(DAY, -2, GETDATE()), 'Partial payment received', 'Confirmed');
END
GO
