-- ============================================================
-- 02_create_tables.sql
-- Operational tables inside ERP_ADMIN_PORTAL
-- ============================================================
USE [ERP_ADMIN_PORTAL];
GO

-- 1. AdminUsers
IF OBJECT_ID('dbo.AdminUsers', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.AdminUsers (
        AdminUserId INT IDENTITY(1,1) PRIMARY KEY,
        FullName NVARCHAR(120) NOT NULL,
        Email NVARCHAR(180) NOT NULL,
        PasswordHash NVARCHAR(255) NOT NULL,
        Role NVARCHAR(40) NOT NULL CONSTRAINT DF_AdminUsers_Role DEFAULT ('SuperAdmin'),
        IsActive BIT NOT NULL CONSTRAINT DF_AdminUsers_IsActive DEFAULT (1),
        LastLoginAt DATETIME2 NULL,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_AdminUsers_CreatedAt DEFAULT (SYSUTCDATETIME()),
        UpdatedAt DATETIME2 NOT NULL CONSTRAINT DF_AdminUsers_UpdatedAt DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT UQ_AdminUsers_Email UNIQUE (Email)
    );
END
GO

-- 2. Categories
IF OBJECT_ID('dbo.Categories', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Categories (
        CategoryId INT IDENTITY(1,1) PRIMARY KEY,
        Name NVARCHAR(120) NOT NULL,
        Slug NVARCHAR(140) NOT NULL,
        Description NVARCHAR(500) NULL,
        IsActive BIT NOT NULL CONSTRAINT DF_Categories_IsActive DEFAULT (1),
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Categories_CreatedAt DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT UQ_Categories_Name UNIQUE (Name),
        CONSTRAINT UQ_Categories_Slug UNIQUE (Slug)
    );
END
GO

-- 3. Products
IF OBJECT_ID('dbo.Products', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Products (
        ProductId INT IDENTITY(1,1) PRIMARY KEY,
        CategoryId INT NOT NULL,
        Name NVARCHAR(200) NOT NULL,
        SKU NVARCHAR(80) NOT NULL,
        Description NVARCHAR(MAX) NULL,
        SellingPrice DECIMAL(18,2) NOT NULL,
        OriginalPrice DECIMAL(18,2) NOT NULL,
        StockQuantity INT NOT NULL CONSTRAINT DF_Products_Stock DEFAULT (0),
        Status NVARCHAR(30) NOT NULL CONSTRAINT DF_Products_Status DEFAULT ('Active'),
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Products_CreatedAt DEFAULT (SYSUTCDATETIME()),
        UpdatedAt DATETIME2 NOT NULL CONSTRAINT DF_Products_UpdatedAt DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_Products_Categories FOREIGN KEY (CategoryId) REFERENCES dbo.Categories(CategoryId),
        CONSTRAINT UQ_Products_SKU UNIQUE (SKU),
        CONSTRAINT CK_Products_Status CHECK (Status IN ('Active', 'Inactive', 'Draft', 'OutOfStock')),
        CONSTRAINT CK_Products_Prices CHECK (SellingPrice >= 0 AND OriginalPrice >= 0 AND StockQuantity >= 0)
    );
    CREATE INDEX IX_Products_CategoryId ON dbo.Products(CategoryId);
    CREATE INDEX IX_Products_Status ON dbo.Products(Status);
    CREATE INDEX IX_Products_CreatedAt ON dbo.Products(CreatedAt DESC);
END
GO

-- 4. ProductImages
IF OBJECT_ID('dbo.ProductImages', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ProductImages (
        ImageId INT IDENTITY(1,1) PRIMARY KEY,
        ProductId INT NOT NULL,
        ImagePath NVARCHAR(500) NOT NULL,
        OriginalFileName NVARCHAR(255) NULL,
        MimeType NVARCHAR(80) NULL,
        FileSizeBytes BIGINT NULL,
        IsPrimary BIT NOT NULL CONSTRAINT DF_ProductImages_IsPrimary DEFAULT (0),
        SortOrder INT NOT NULL CONSTRAINT DF_ProductImages_SortOrder DEFAULT (0),
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_ProductImages_CreatedAt DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_ProductImages_Products FOREIGN KEY (ProductId) REFERENCES dbo.Products(ProductId) ON DELETE CASCADE
    );
    CREATE INDEX IX_ProductImages_ProductId ON dbo.ProductImages(ProductId);
END
GO

-- 5. Customers
IF OBJECT_ID('dbo.Customers', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Customers (
        CustomerId INT IDENTITY(1,1) PRIMARY KEY,
        CustomerCode NVARCHAR(60) NOT NULL,
        FullName NVARCHAR(160) NOT NULL,
        Email NVARCHAR(180) NOT NULL,
        Phone NVARCHAR(40) NULL,
        LegacyCustomerName NVARCHAR(200) NULL,
        Status NVARCHAR(30) NOT NULL CONSTRAINT DF_Customers_Status DEFAULT ('Active'),
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Customers_CreatedAt DEFAULT (SYSUTCDATETIME()),
        UpdatedAt DATETIME2 NOT NULL CONSTRAINT DF_Customers_UpdatedAt DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT UQ_Customers_CustomerCode UNIQUE (CustomerCode),
        CONSTRAINT UQ_Customers_Email UNIQUE (Email),
        CONSTRAINT CK_Customers_Status CHECK (Status IN ('Active', 'Inactive', 'Blocked'))
    );
    CREATE INDEX IX_Customers_FullName ON dbo.Customers(FullName);
    CREATE INDEX IX_Customers_LegacyName ON dbo.Customers(LegacyCustomerName);
END
GO

-- 6. CustomerAddresses
IF OBJECT_ID('dbo.CustomerAddresses', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.CustomerAddresses (
        AddressId INT IDENTITY(1,1) PRIMARY KEY,
        CustomerId INT NOT NULL,
        AddressType NVARCHAR(20) NOT NULL CONSTRAINT DF_CustomerAddresses_Type DEFAULT ('Shipping'),
        RecipientName NVARCHAR(160) NOT NULL,
        Phone NVARCHAR(40) NULL,
        Line1 NVARCHAR(250) NOT NULL,
        Line2 NVARCHAR(250) NULL,
        City NVARCHAR(100) NOT NULL,
        State NVARCHAR(100) NULL,
        PostalCode NVARCHAR(30) NULL,
        Country NVARCHAR(100) NOT NULL CONSTRAINT DF_CustomerAddresses_Country DEFAULT ('UAE'),
        IsDefault BIT NOT NULL CONSTRAINT DF_CustomerAddresses_Default DEFAULT (0),
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_CustomerAddresses_CreatedAt DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_CustomerAddresses_Customers FOREIGN KEY (CustomerId) REFERENCES dbo.Customers(CustomerId) ON DELETE CASCADE,
        CONSTRAINT CK_CustomerAddresses_Type CHECK (AddressType IN ('Billing', 'Shipping'))
    );
    CREATE INDEX IX_CustomerAddresses_CustomerId ON dbo.CustomerAddresses(CustomerId);
END
GO

-- 7. Orders
IF OBJECT_ID('dbo.Orders', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Orders (
        OrderId INT IDENTITY(1,1) PRIMARY KEY,
        OrderNumber NVARCHAR(50) NOT NULL,
        CustomerId INT NOT NULL,
        OrderDate DATETIME2 NOT NULL CONSTRAINT DF_Orders_OrderDate DEFAULT (SYSUTCDATETIME()),
        SubTotal DECIMAL(18,2) NOT NULL CONSTRAINT DF_Orders_SubTotal DEFAULT (0),
        DiscountAmount DECIMAL(18,2) NOT NULL CONSTRAINT DF_Orders_Discount DEFAULT (0),
        TaxAmount DECIMAL(18,2) NOT NULL CONSTRAINT DF_Orders_Tax DEFAULT (0),
        DeliveryCharges DECIMAL(18,2) NOT NULL CONSTRAINT DF_Orders_Delivery DEFAULT (0),
        GrandTotal DECIMAL(18,2) NOT NULL CONSTRAINT DF_Orders_GrandTotal DEFAULT (0),
        PaymentMethod NVARCHAR(30) NOT NULL,
        PaymentStatus NVARCHAR(30) NOT NULL CONSTRAINT DF_Orders_PayStatus DEFAULT ('Pending'),
        OrderStatus NVARCHAR(30) NOT NULL CONSTRAINT DF_Orders_Status DEFAULT ('Pending'),
        BillingAddressJson NVARCHAR(MAX) NULL,
        ShippingAddressJson NVARCHAR(MAX) NULL,
        Notes NVARCHAR(1000) NULL,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Orders_CreatedAt DEFAULT (SYSUTCDATETIME()),
        UpdatedAt DATETIME2 NOT NULL CONSTRAINT DF_Orders_UpdatedAt DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_Orders_Customers FOREIGN KEY (CustomerId) REFERENCES dbo.Customers(CustomerId),
        CONSTRAINT UQ_Orders_OrderNumber UNIQUE (OrderNumber),
        CONSTRAINT CK_Orders_PaymentMethod CHECK (PaymentMethod IN ('COD', 'Online')),
        CONSTRAINT CK_Orders_PaymentStatus CHECK (PaymentStatus IN ('Pending', 'Paid', 'Failed', 'Partially Refunded', 'Refunded')),
        CONSTRAINT CK_Orders_OrderStatus CHECK (OrderStatus IN ('Pending', 'Confirmed', 'Processing', 'Shipped', 'Completed', 'Cancelled'))
    );
    CREATE INDEX IX_Orders_CustomerId ON dbo.Orders(CustomerId);
    CREATE INDEX IX_Orders_OrderDate ON dbo.Orders(OrderDate DESC);
    CREATE INDEX IX_Orders_OrderStatus ON dbo.Orders(OrderStatus);
END
GO

-- 8. OrderItems
IF OBJECT_ID('dbo.OrderItems', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.OrderItems (
        OrderItemId INT IDENTITY(1,1) PRIMARY KEY,
        OrderId INT NOT NULL,
        ProductId INT NOT NULL,
        ProductName NVARCHAR(200) NOT NULL,
        SKU NVARCHAR(80) NOT NULL,
        Quantity INT NOT NULL,
        UnitPrice DECIMAL(18,2) NOT NULL,
        LineTotal DECIMAL(18,2) NOT NULL,
        CONSTRAINT FK_OrderItems_Orders FOREIGN KEY (OrderId) REFERENCES dbo.Orders(OrderId) ON DELETE CASCADE,
        CONSTRAINT FK_OrderItems_Products FOREIGN KEY (ProductId) REFERENCES dbo.Products(ProductId),
        CONSTRAINT CK_OrderItems_Qty CHECK (Quantity > 0)
    );
    CREATE INDEX IX_OrderItems_OrderId ON dbo.OrderItems(OrderId);
    CREATE INDEX IX_OrderItems_ProductId ON dbo.OrderItems(ProductId);
END
GO

-- 9. Payments
IF OBJECT_ID('dbo.Payments', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Payments (
        PaymentId INT IDENTITY(1,1) PRIMARY KEY,
        OrderId INT NOT NULL,
        PaymentMethod NVARCHAR(30) NOT NULL,
        AmountDue DECIMAL(18,2) NOT NULL,
        AmountPaid DECIMAL(18,2) NOT NULL CONSTRAINT DF_Payments_AmountPaid DEFAULT (0),
        RefundAmount DECIMAL(18,2) NOT NULL CONSTRAINT DF_Payments_RefundAmount DEFAULT (0),
        PaymentStatus NVARCHAR(30) NOT NULL CONSTRAINT DF_Payments_Status DEFAULT ('Pending'),
        RefundStatus NVARCHAR(30) NOT NULL CONSTRAINT DF_Payments_RefundStatus DEFAULT ('None'),
        CodCollectionStatus NVARCHAR(30) NULL,
        CollectedBy NVARCHAR(120) NULL,
        CollectionDate DATETIME2 NULL,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Payments_CreatedAt DEFAULT (SYSUTCDATETIME()),
        UpdatedAt DATETIME2 NOT NULL CONSTRAINT DF_Payments_UpdatedAt DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_Payments_Orders FOREIGN KEY (OrderId) REFERENCES dbo.Orders(OrderId) ON DELETE CASCADE,
        CONSTRAINT UQ_Payments_OrderId UNIQUE (OrderId),
        CONSTRAINT CK_Payments_Method CHECK (PaymentMethod IN ('COD', 'Online')),
        CONSTRAINT CK_Payments_Status CHECK (PaymentStatus IN ('Pending', 'Paid', 'Failed', 'Partially Refunded', 'Refunded'))
    );
    CREATE INDEX IX_Payments_Status ON dbo.Payments(PaymentStatus);
    CREATE INDEX IX_Payments_Method ON dbo.Payments(PaymentMethod);
END
GO

-- 10. PaymentTransactions
IF OBJECT_ID('dbo.PaymentTransactions', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.PaymentTransactions (
        TransactionId INT IDENTITY(1,1) PRIMARY KEY,
        PaymentId INT NOT NULL,
        OrderId INT NOT NULL,
        TransactionCode NVARCHAR(120) NOT NULL,
        PaymentMethod NVARCHAR(30) NOT NULL,
        GatewayName NVARCHAR(80) NULL,
        GatewayReference NVARCHAR(160) NULL,
        GatewayVerified BIT NOT NULL CONSTRAINT DF_PaymentTransactions_Verified DEFAULT (0),
        TransactionType NVARCHAR(30) NOT NULL CONSTRAINT DF_PaymentTransactions_Type DEFAULT ('Payment'),
        Amount DECIMAL(18,2) NOT NULL,
        Status NVARCHAR(30) NOT NULL,
        TransactionDate DATETIME2 NOT NULL CONSTRAINT DF_PaymentTransactions_Date DEFAULT (SYSUTCDATETIME()),
        Notes NVARCHAR(500) NULL,
        CreatedByAdminId INT NULL,
        CONSTRAINT FK_PaymentTransactions_Payments FOREIGN KEY (PaymentId) REFERENCES dbo.Payments(PaymentId),
        CONSTRAINT FK_PaymentTransactions_Orders FOREIGN KEY (OrderId) REFERENCES dbo.Orders(OrderId),
        CONSTRAINT FK_PaymentTransactions_Admin FOREIGN KEY (CreatedByAdminId) REFERENCES dbo.AdminUsers(AdminUserId),
        CONSTRAINT UQ_PaymentTransactions_Code UNIQUE (TransactionCode),
        CONSTRAINT CK_PaymentTransactions_Status CHECK (Status IN ('Pending', 'Paid', 'Failed', 'Partially Refunded', 'Refunded'))
    );
    CREATE INDEX IX_PaymentTransactions_PaymentId ON dbo.PaymentTransactions(PaymentId);
    CREATE INDEX IX_PaymentTransactions_OrderId ON dbo.PaymentTransactions(OrderId);
    CREATE INDEX IX_PaymentTransactions_Date ON dbo.PaymentTransactions(TransactionDate DESC);
END
GO

-- 11. OrderStatusHistory
IF OBJECT_ID('dbo.OrderStatusHistory', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.OrderStatusHistory (
        HistoryId INT IDENTITY(1,1) PRIMARY KEY,
        OrderId INT NOT NULL,
        PreviousStatus NVARCHAR(30) NULL,
        NewStatus NVARCHAR(30) NOT NULL,
        Notes NVARCHAR(500) NULL,
        ChangedByAdminId INT NULL,
        ChangedAt DATETIME2 NOT NULL CONSTRAINT DF_OrderStatusHistory_ChangedAt DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_OrderStatusHistory_Orders FOREIGN KEY (OrderId) REFERENCES dbo.Orders(OrderId) ON DELETE CASCADE,
        CONSTRAINT FK_OrderStatusHistory_Admin FOREIGN KEY (ChangedByAdminId) REFERENCES dbo.AdminUsers(AdminUserId)
    );
    CREATE INDEX IX_OrderStatusHistory_OrderId ON dbo.OrderStatusHistory(OrderId, ChangedAt DESC);
END
GO

-- 12. InventoryTransactions
IF OBJECT_ID('dbo.InventoryTransactions', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.InventoryTransactions (
        InventoryTxId INT IDENTITY(1,1) PRIMARY KEY,
        ProductId INT NOT NULL,
        OrderId INT NULL,
        ChangeType NVARCHAR(30) NOT NULL,
        QuantityChange INT NOT NULL,
        PreviousStock INT NOT NULL,
        NewStock INT NOT NULL,
        Notes NVARCHAR(300) NULL,
        CreatedByAdminId INT NULL,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_InventoryTransactions_CreatedAt DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_InventoryTransactions_Products FOREIGN KEY (ProductId) REFERENCES dbo.Products(ProductId) ON DELETE CASCADE,
        CONSTRAINT FK_InventoryTransactions_Orders FOREIGN KEY (OrderId) REFERENCES dbo.Orders(OrderId),
        CONSTRAINT FK_InventoryTransactions_Admin FOREIGN KEY (CreatedByAdminId) REFERENCES dbo.AdminUsers(AdminUserId)
    );
    CREATE INDEX IX_InventoryTransactions_ProductId ON dbo.InventoryTransactions(ProductId, CreatedAt DESC);
END
GO

-- 13. ApplicationSettings
IF OBJECT_ID('dbo.ApplicationSettings', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ApplicationSettings (
        SettingKey NVARCHAR(100) PRIMARY KEY,
        SettingValue NVARCHAR(MAX) NOT NULL,
        Category NVARCHAR(60) NOT NULL CONSTRAINT DF_ApplicationSettings_Category DEFAULT ('General'),
        Description NVARCHAR(300) NULL,
        UpdatedAt DATETIME2 NOT NULL CONSTRAINT DF_ApplicationSettings_UpdatedAt DEFAULT (SYSUTCDATETIME())
    );
END
GO
