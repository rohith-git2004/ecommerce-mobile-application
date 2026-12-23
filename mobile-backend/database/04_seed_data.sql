-- ============================================================
-- 04_seed_data.sql
-- Idempotent initial demo data for ERP_ADMIN_PORTAL
-- (Admin user is created separately via secure bootstrap)
-- ============================================================
USE [ERP_ADMIN_PORTAL];
GO

-- Categories
IF NOT EXISTS (SELECT 1 FROM dbo.Categories WHERE Slug = 'erp-software')
    INSERT INTO dbo.Categories (Name, Slug, Description) VALUES ('ERP Software', 'erp-software', 'Enterprise Resource Planning modules and suites');
IF NOT EXISTS (SELECT 1 FROM dbo.Categories WHERE Slug = 'hardware-pos')
    INSERT INTO dbo.Categories (Name, Slug, Description) VALUES ('POS & Hardware', 'hardware-pos', 'Barcode scanners, receipt printers, and terminals');
IF NOT EXISTS (SELECT 1 FROM dbo.Categories WHERE Slug = 'cloud-services')
    INSERT INTO dbo.Categories (Name, Slug, Description) VALUES ('Cloud & Support', 'cloud-services', 'Cloud hosting, backup, and annual maintenance plans');
IF NOT EXISTS (SELECT 1 FROM dbo.Categories WHERE Slug = 'electrical-supplies')
    INSERT INTO dbo.Categories (Name, Slug, Description) VALUES ('Electrical & Industrial', 'electrical-supplies', 'Industrial connectors, cables, and maintenance kits');
GO

-- Products
DECLARE @catErp INT = (SELECT TOP 1 CategoryId FROM dbo.Categories WHERE Slug = 'erp-software');
DECLARE @catPos INT = (SELECT TOP 1 CategoryId FROM dbo.Categories WHERE Slug = 'hardware-pos');
DECLARE @catCloud INT = (SELECT TOP 1 CategoryId FROM dbo.Categories WHERE Slug = 'cloud-services');
DECLARE @catElec INT = (SELECT TOP 1 CategoryId FROM dbo.Categories WHERE Slug = 'electrical-supplies');

IF NOT EXISTS (SELECT 1 FROM dbo.Products WHERE SKU = 'EC-ERP-001')
BEGIN
    INSERT INTO dbo.Products (CategoryId, Name, SKU, Description, SellingPrice, OriginalPrice, StockQuantity, Status)
    VALUES
    (@catErp,   'EuroCloud ERP Core License',     'EC-ERP-001', 'Complete multi-branch ERP suite with Finance, Inventory, and Sales.', 4500.00, 5200.00, 45, 'Active'),
    (@catErp,   'EuroCloud CRM & Sales Pack',     'EC-CRM-002', 'Customer relationship, quotation pipeline, and mobile sales tracking.', 1850.00, 2200.00, 60, 'Active'),
    (@catPos,   'Thermal Receipt Printer 80mm',   'EC-POS-101', 'High-speed USB + LAN thermal receipt printer with auto-cutter.', 420.00, 490.00, 28, 'Active'),
    (@catPos,   'Wireless 2D Barcode Scanner',    'EC-POS-102', 'Bluetooth & 2.4GHz handheld 2D/QR barcode scanner with dock.', 260.00, 310.00, 35, 'Active'),
    (@catCloud, 'Managed Cloud Server (Annual)',  'EC-CLD-201', 'Dedicated SQL Server & API cloud hosting with daily backups.', 2400.00, 2800.00, 100, 'Active'),
    (@catElec,  'Industrial 16A 3-Pin Connector', 'EC-ELC-301', 'Heavy-duty IP44 220V 16A male/female industrial connector set.', 35.00, 45.00, 180, 'Active');
END
GO

-- Customers (including mapped legacy ERP_SALES customers)
IF NOT EXISTS (SELECT 1 FROM dbo.Customers WHERE CustomerCode = 'CUST-1001')
BEGIN
    INSERT INTO dbo.Customers (CustomerCode, FullName, Email, Phone, LegacyCustomerName, Status)
    VALUES
    ('CUST-1001', 'ABC Trading',            'procurement@abctrading.ae',   '+971-50-412-8801', 'ABC Trading',            'Active'),
    ('CUST-1002', 'EuroCloud Trading',      'orders@eurocloudtrading.ae',  '+971-50-529-1140', 'EuroCloud Trading',      'Active'),
    ('CUST-1003', 'Jannat Al Noor Trading', 'accounts@jannatalnoor.ae',    '+971-52-774-2209', 'Jannat Al Noor Trading', 'Active'),
    ('CUST-1004', 'Al Noor Retail Group',   'ops@alnoorretail.ae',         '+971-55-881-3400', NULL,                     'Active');
END
GO

-- Customer Addresses
DECLARE @c1 INT = (SELECT CustomerId FROM dbo.Customers WHERE CustomerCode = 'CUST-1001');
DECLARE @c2 INT = (SELECT CustomerId FROM dbo.Customers WHERE CustomerCode = 'CUST-1002');
DECLARE @c3 INT = (SELECT CustomerId FROM dbo.Customers WHERE CustomerCode = 'CUST-1003');
DECLARE @c4 INT = (SELECT CustomerId FROM dbo.Customers WHERE CustomerCode = 'CUST-1004');

IF NOT EXISTS (SELECT 1 FROM dbo.CustomerAddresses WHERE CustomerId = @c1)
BEGIN
    INSERT INTO dbo.CustomerAddresses (CustomerId, AddressType, RecipientName, Phone, Line1, City, State, PostalCode, Country, IsDefault)
    VALUES
    (@c1, 'Billing',  'ABC Trading HQ',         '+971-50-412-8801', 'Office 402, Business Bay Tower', 'Dubai',   'Dubai',   '12345', 'UAE', 1),
    (@c1, 'Shipping', 'ABC Trading Warehouse',  '+971-50-412-8801', 'Plot 19, Al Quoz Industrial 3',  'Dubai',   'Dubai',   '12345', 'UAE', 1),
    (@c2, 'Billing',  'EuroCloud Trading',      '+971-50-529-1140', 'Suite 12, Deira Creek Plaza',    'Dubai',   'Dubai',   '22100', 'UAE', 1),
    (@c2, 'Shipping', 'EuroCloud Trading',      '+971-50-529-1140', 'Suite 12, Deira Creek Plaza',    'Dubai',   'Dubai',   '22100', 'UAE', 1),
    (@c3, 'Billing',  'Jannat Al Noor Trading', '+971-52-774-2209', 'Building 8, Industrial Area 6',  'Sharjah', 'Sharjah', '33120', 'UAE', 1),
    (@c3, 'Shipping', 'Jannat Al Noor Trading', '+971-52-774-2209', 'Building 8, Industrial Area 6',  'Sharjah', 'Sharjah', '33120', 'UAE', 1),
    (@c4, 'Billing',  'Al Noor Retail Group',   '+971-55-881-3400', 'Hamdan Street, Tower B',         'Abu Dhabi','Abu Dhabi','44510','UAE', 1),
    (@c4, 'Shipping', 'Al Noor Retail Group',   '+971-55-881-3400', 'Mussafah M-14 Store',            'Abu Dhabi','Abu Dhabi','44510','UAE', 1);
END
GO

-- Sample Orders, OrderItems, Payments, Transactions, StatusHistory
DECLARE @oc1 INT = (SELECT CustomerId FROM dbo.Customers WHERE CustomerCode = 'CUST-1001');
DECLARE @oc2 INT = (SELECT CustomerId FROM dbo.Customers WHERE CustomerCode = 'CUST-1002');
DECLARE @oc3 INT = (SELECT CustomerId FROM dbo.Customers WHERE CustomerCode = 'CUST-1003');
DECLARE @oc4 INT = (SELECT CustomerId FROM dbo.Customers WHERE CustomerCode = 'CUST-1004');
IF NOT EXISTS (SELECT 1 FROM dbo.Orders WHERE OrderNumber = 'ORD-2026-0001')
BEGIN
    DECLARE @p1 INT = (SELECT ProductId FROM dbo.Products WHERE SKU = 'EC-ERP-001');
    DECLARE @p2 INT = (SELECT ProductId FROM dbo.Products WHERE SKU = 'EC-CRM-002');
    DECLARE @p3 INT = (SELECT ProductId FROM dbo.Products WHERE SKU = 'EC-POS-101');
    DECLARE @p4 INT = (SELECT ProductId FROM dbo.Products WHERE SKU = 'EC-POS-102');
    DECLARE @p5 INT = (SELECT ProductId FROM dbo.Products WHERE SKU = 'EC-CLD-201');

    -- Order 1: Completed, Online Paid
    INSERT INTO dbo.Orders (OrderNumber, CustomerId, OrderDate, SubTotal, DiscountAmount, TaxAmount, DeliveryCharges, GrandTotal, PaymentMethod, PaymentStatus, OrderStatus, ShippingAddressJson, BillingAddressJson, Notes)
    VALUES ('ORD-2026-0001', @oc1, DATEADD(DAY, -25, SYSUTCDATETIME()), 6350.00, 150.00, 310.00, 50.00, 6560.00, 'Online', 'Paid', 'Completed',
            '{"recipientName":"ABC Trading Warehouse","line1":"Plot 19, Al Quoz Industrial 3","city":"Dubai","country":"UAE"}',
            '{"recipientName":"ABC Trading HQ","line1":"Office 402, Business Bay Tower","city":"Dubai","country":"UAE"}',
            'Priority enterprise onboarding');
    DECLARE @o1 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.OrderItems (OrderId, ProductId, ProductName, SKU, Quantity, UnitPrice, LineTotal) VALUES
    (@o1, @p1, 'EuroCloud ERP Core License', 'EC-ERP-001', 1, 4500.00, 4500.00),
    (@o1, @p2, 'EuroCloud CRM & Sales Pack', 'EC-CRM-002', 1, 1850.00, 1850.00);
    INSERT INTO dbo.Payments (OrderId, PaymentMethod, AmountDue, AmountPaid, PaymentStatus, RefundStatus)
    VALUES (@o1, 'Online', 6560.00, 6560.00, 'Paid', 'None');
    DECLARE @pay1 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.PaymentTransactions (PaymentId, OrderId, TransactionCode, PaymentMethod, GatewayName, GatewayReference, GatewayVerified, TransactionType, Amount, Status, TransactionDate, Notes)
    VALUES (@pay1, @o1, 'TXN-ONL-10001', 'Online', 'Stripe', 'pi_demo_3Qx001', 1, 'Payment', 6560.00, 'Paid', DATEADD(DAY, -25, SYSUTCDATETIME()), 'Verified gateway capture');
    INSERT INTO dbo.OrderStatusHistory (OrderId, PreviousStatus, NewStatus, Notes, ChangedAt) VALUES
    (@o1, NULL, 'Pending', 'Order placed', DATEADD(DAY, -25, SYSUTCDATETIME())),
    (@o1, 'Pending', 'Confirmed', 'Payment verified', DATEADD(DAY, -24, SYSUTCDATETIME())),
    (@o1, 'Confirmed', 'Completed', 'Delivered and activated', DATEADD(DAY, -22, SYSUTCDATETIME()));

    -- Order 2: Processing, COD Pending Collection
    INSERT INTO dbo.Orders (OrderNumber, CustomerId, OrderDate, SubTotal, DiscountAmount, TaxAmount, DeliveryCharges, GrandTotal, PaymentMethod, PaymentStatus, OrderStatus, ShippingAddressJson, BillingAddressJson, Notes)
    VALUES ('ORD-2026-0002', @oc2, DATEADD(DAY, -6, SYSUTCDATETIME()), 1100.00, 0.00, 55.00, 30.00, 1185.00, 'COD', 'Pending', 'Processing',
            '{"recipientName":"EuroCloud Trading","line1":"Suite 12, Deira Creek Plaza","city":"Dubai","country":"UAE"}',
            '{"recipientName":"EuroCloud Trading","line1":"Suite 12, Deira Creek Plaza","city":"Dubai","country":"UAE"}',
            'Deliver before 5 PM');
    DECLARE @o2 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.OrderItems (OrderId, ProductId, ProductName, SKU, Quantity, UnitPrice, LineTotal) VALUES
    (@o2, @p3, 'Thermal Receipt Printer 80mm', 'EC-POS-101', 2, 420.00, 840.00),
    (@o2, @p4, 'Wireless 2D Barcode Scanner', 'EC-POS-102', 1, 260.00, 260.00);
    INSERT INTO dbo.Payments (OrderId, PaymentMethod, AmountDue, AmountPaid, PaymentStatus, RefundStatus, CodCollectionStatus)
    VALUES (@o2, 'COD', 1185.00, 0.00, 'Pending', 'None', 'Pending');
    INSERT INTO dbo.OrderStatusHistory (OrderId, PreviousStatus, NewStatus, Notes, ChangedAt) VALUES
    (@o2, NULL, 'Pending', 'COD order placed', DATEADD(DAY, -6, SYSUTCDATETIME())),
    (@o2, 'Pending', 'Processing', 'Packing POS hardware', DATEADD(DAY, -5, SYSUTCDATETIME()));

    -- Order 3: Completed, COD Collected
    INSERT INTO dbo.Orders (OrderNumber, CustomerId, OrderDate, SubTotal, DiscountAmount, TaxAmount, DeliveryCharges, GrandTotal, PaymentMethod, PaymentStatus, OrderStatus, ShippingAddressJson, BillingAddressJson)
    VALUES ('ORD-2026-0003', @oc3, DATEADD(DAY, -12, SYSUTCDATETIME()), 2400.00, 0.00, 120.00, 0.00, 2520.00, 'COD', 'Paid', 'Completed',
            '{"recipientName":"Jannat Al Noor Trading","line1":"Building 8, Industrial Area 6","city":"Sharjah","country":"UAE"}',
            '{"recipientName":"Jannat Al Noor Trading","line1":"Building 8, Industrial Area 6","city":"Sharjah","country":"UAE"}');
    DECLARE @o3 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.OrderItems (OrderId, ProductId, ProductName, SKU, Quantity, UnitPrice, LineTotal) VALUES
    (@o3, @p5, 'Managed Cloud Server (Annual)', 'EC-CLD-201', 1, 2400.00, 2400.00);
    INSERT INTO dbo.Payments (OrderId, PaymentMethod, AmountDue, AmountPaid, PaymentStatus, RefundStatus, CodCollectionStatus, CollectedBy, CollectionDate)
    VALUES (@o3, 'COD', 2520.00, 2520.00, 'Paid', 'None', 'Collected', 'Courier Driver #4', DATEADD(DAY, -10, SYSUTCDATETIME()));
    DECLARE @pay3 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.PaymentTransactions (PaymentId, OrderId, TransactionCode, PaymentMethod, GatewayName, GatewayReference, GatewayVerified, TransactionType, Amount, Status, TransactionDate, Notes)
    VALUES (@pay3, @o3, 'TXN-COD-10003', 'COD', 'CashOnDelivery', 'COD-RCPT-1003', 1, 'Collection', 2520.00, 'Paid', DATEADD(DAY, -10, SYSUTCDATETIME()), 'Cash collected on delivery');
    INSERT INTO dbo.OrderStatusHistory (OrderId, PreviousStatus, NewStatus, Notes, ChangedAt) VALUES
    (@o3, NULL, 'Pending', 'Order placed', DATEADD(DAY, -12, SYSUTCDATETIME())),
    (@o3, 'Pending', 'Completed', 'Delivered and COD collected', DATEADD(DAY, -10, SYSUTCDATETIME()));

    -- Order 4: Pending, Online Pending
    INSERT INTO dbo.Orders (OrderNumber, CustomerId, OrderDate, SubTotal, DiscountAmount, TaxAmount, DeliveryCharges, GrandTotal, PaymentMethod, PaymentStatus, OrderStatus, ShippingAddressJson, BillingAddressJson)
    VALUES ('ORD-2026-0004', @oc4, DATEADD(DAY, -1, SYSUTCDATETIME()), 420.00, 0.00, 21.00, 25.00, 466.00, 'Online', 'Pending', 'Pending',
            '{"recipientName":"Al Noor Retail Group","line1":"Mussafah M-14 Store","city":"Abu Dhabi","country":"UAE"}',
            '{"recipientName":"Al Noor Retail Group","line1":"Hamdan Street, Tower B","city":"Abu Dhabi","country":"UAE"}');
    DECLARE @o4 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.OrderItems (OrderId, ProductId, ProductName, SKU, Quantity, UnitPrice, LineTotal) VALUES
    (@o4, @p3, 'Thermal Receipt Printer 80mm', 'EC-POS-101', 1, 420.00, 420.00);
    INSERT INTO dbo.Payments (OrderId, PaymentMethod, AmountDue, AmountPaid, PaymentStatus, RefundStatus)
    VALUES (@o4, 'Online', 466.00, 0.00, 'Pending', 'None');
    INSERT INTO dbo.PaymentTransactions (PaymentId, OrderId, TransactionCode, PaymentMethod, GatewayName, GatewayReference, GatewayVerified, TransactionType, Amount, Status, TransactionDate, Notes)
    VALUES (SCOPE_IDENTITY(), @o4, 'TXN-ONL-10004', 'Online', 'Stripe', 'pi_pending_004', 0, 'Payment', 466.00, 'Pending', DATEADD(DAY, -1, SYSUTCDATETIME()), 'Awaiting gateway webhook confirmation');
    INSERT INTO dbo.OrderStatusHistory (OrderId, PreviousStatus, NewStatus, Notes, ChangedAt) VALUES
    (@o4, NULL, 'Pending', 'Order awaiting online payment verification', DATEADD(DAY, -1, SYSUTCDATETIME()));

    -- Order 5: Cancelled, Online Refunded
    INSERT INTO dbo.Orders (OrderNumber, CustomerId, OrderDate, SubTotal, DiscountAmount, TaxAmount, DeliveryCharges, GrandTotal, PaymentMethod, PaymentStatus, OrderStatus, ShippingAddressJson, BillingAddressJson)
    VALUES ('ORD-2026-0005', @oc1, DATEADD(DAY, -18, SYSUTCDATETIME()), 260.00, 0.00, 13.00, 20.00, 293.00, 'Online', 'Refunded', 'Cancelled',
            '{"recipientName":"ABC Trading Warehouse","line1":"Plot 19, Al Quoz Industrial 3","city":"Dubai","country":"UAE"}',
            '{"recipientName":"ABC Trading HQ","line1":"Office 402, Business Bay Tower","city":"Dubai","country":"UAE"}');
    DECLARE @o5 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.OrderItems (OrderId, ProductId, ProductName, SKU, Quantity, UnitPrice, LineTotal) VALUES
    (@o5, @p4, 'Wireless 2D Barcode Scanner', 'EC-POS-102', 1, 260.00, 260.00);
    INSERT INTO dbo.Payments (OrderId, PaymentMethod, AmountDue, AmountPaid, RefundAmount, PaymentStatus, RefundStatus)
    VALUES (@o5, 'Online', 293.00, 293.00, 293.00, 'Refunded', 'Refunded');
    DECLARE @pay5 INT = SCOPE_IDENTITY();
    INSERT INTO dbo.PaymentTransactions (PaymentId, OrderId, TransactionCode, PaymentMethod, GatewayName, GatewayReference, GatewayVerified, TransactionType, Amount, Status, TransactionDate, Notes) VALUES
    (@pay5, @o5, 'TXN-ONL-10005', 'Online', 'Stripe', 'pi_demo_3Qx005', 1, 'Payment', 293.00, 'Paid', DATEADD(DAY, -18, SYSUTCDATETIME()), 'Initial online capture'),
    (@pay5, @o5, 'TXN-REF-10005', 'Online', 'Stripe', 're_demo_3Qx005', 1, 'Refund', 293.00, 'Refunded', DATEADD(DAY, -17, SYSUTCDATETIME()), 'Full refund on cancellation');
    INSERT INTO dbo.OrderStatusHistory (OrderId, PreviousStatus, NewStatus, Notes, ChangedAt) VALUES
    (@o5, NULL, 'Pending', 'Order placed', DATEADD(DAY, -18, SYSUTCDATETIME())),
    (@o5, 'Pending', 'Cancelled', 'Customer cancelled before dispatch', DATEADD(DAY, -17, SYSUTCDATETIME()));
END
GO

-- ApplicationSettings
IF NOT EXISTS (SELECT 1 FROM dbo.ApplicationSettings WHERE SettingKey = 'store_name')
    INSERT INTO dbo.ApplicationSettings (SettingKey, SettingValue, Category, Description) VALUES ('store_name', 'EuroCloud E-Commerce', 'General', 'Display name of the e-commerce store');
IF NOT EXISTS (SELECT 1 FROM dbo.ApplicationSettings WHERE SettingKey = 'currency_code')
    INSERT INTO dbo.ApplicationSettings (SettingKey, SettingValue, Category, Description) VALUES ('currency_code', 'AED', 'General', 'Default currency code');
IF NOT EXISTS (SELECT 1 FROM dbo.ApplicationSettings WHERE SettingKey = 'tax_rate_percent')
    INSERT INTO dbo.ApplicationSettings (SettingKey, SettingValue, Category, Description) VALUES ('tax_rate_percent', '5', 'Tax', 'Default VAT percentage');
IF NOT EXISTS (SELECT 1 FROM dbo.ApplicationSettings WHERE SettingKey = 'default_delivery_charge')
    INSERT INTO dbo.ApplicationSettings (SettingKey, SettingValue, Category, Description) VALUES ('default_delivery_charge', '25', 'Shipping', 'Standard delivery fee');
IF NOT EXISTS (SELECT 1 FROM dbo.ApplicationSettings WHERE SettingKey = 'payment_gateway_provider')
    INSERT INTO dbo.ApplicationSettings (SettingKey, SettingValue, Category, Description) VALUES ('payment_gateway_provider', 'Not Configured (Stripe/Telr/PayTabs Webhook Ready)', 'Payments', 'Configured online payment gateway provider');
GO
