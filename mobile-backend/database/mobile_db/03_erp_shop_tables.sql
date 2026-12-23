-- ============================================================
-- 03_erp_shop_tables.sql
-- User Auth, Shop Catalog/Orders, ERP Transactions, Outstanding & Legacy Sales tables in MobileDB
-- ============================================================
USE [MobileDB];
GO

-- 1. User Accounts (User Login /api/auth/login)
IF OBJECT_ID('dbo.TblHUserHead', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.TblHUserHead (
        HUser_SysID         INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        HUser_Code          NVARCHAR(50)  NOT NULL UNIQUE,
        HUser_Name          NVARCHAR(150) NOT NULL,
        HUser_Email         NVARCHAR(180) NULL,
        HUser_Pasword_Enter NVARCHAR(255) NOT NULL,
        HUser_IsActive      BIT NOT NULL CONSTRAINT DF_TblHUserHead_Active DEFAULT 1,
        CreatedAt           DATETIME2 NOT NULL CONSTRAINT DF_TblHUserHead_Created DEFAULT SYSUTCDATETIME()
    );
END
GO

-- 1b. User Registration 2-Step Verification Codes
IF OBJECT_ID('dbo.UserVerificationCodes', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.UserVerificationCodes (
        Id           INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        Email        NVARCHAR(180) NOT NULL,
        FullName     NVARCHAR(150) NOT NULL,
        PasswordHash NVARCHAR(255) NOT NULL,
        OtpCode      NVARCHAR(12)  NOT NULL,
        ExpiresAt    DATETIME2     NOT NULL,
        Verified     BIT           NOT NULL CONSTRAINT DF_UserOtp_Verified DEFAULT 0,
        CreatedAt    DATETIME2     NOT NULL CONSTRAINT DF_UserOtp_Created DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_UserVerificationCodes_Email ON dbo.UserVerificationCodes(Email, CreatedAt DESC);
END
GO

-- 2. ERP Product Master (Shop /api/shop/products)
IF OBJECT_ID('dbo.TblHProdMaster', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.TblHProdMaster (
        HProd_SysID       INT NOT NULL PRIMARY KEY,
        HProd_Code        NVARCHAR(80)  NOT NULL,
        HProd_Short_Name  NVARCHAR(250) NOT NULL,
        HProd_Module_SysID INT NOT NULL CONSTRAINT DF_TblHProdMaster_Mod DEFAULT 0,
        HProd_Module_Name NVARCHAR(120) NULL
    );
END
GO

-- 3. ERP Part Numbers / Brands / Manufacturers / Pricing
IF OBJECT_ID('dbo.TblHPartNo', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.TblHPartNo (
        Hpart_SysID               INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        Hpart_Prod_SysID          INT NOT NULL,
        Hpart_Manuf_SysID         INT NOT NULL CONSTRAINT DF_TblHPartNo_Mf DEFAULT 0,
        Hpart_Manuf_Code          NVARCHAR(50) NULL,
        Hpart_Manuf_Name          NVARCHAR(150) NULL,
        Hpart_Brand_SysID         INT NOT NULL CONSTRAINT DF_TblHPartNo_Br DEFAULT 0,
        Hpart_Brand_Code          NVARCHAR(50) NULL,
        Hpart_Brand_Name          NVARCHAR(150) NULL,
        Hpart_Part_No             NVARCHAR(100) NOT NULL,
        Hpart_OEMPart_No          NVARCHAR(100) NULL,
        Hpart_Market_Selling_Rate DECIMAL(18,2) NOT NULL CONSTRAINT DF_TblHPartNo_Rate DEFAULT 0,
        Hpart_DefPartYn_SysID     CHAR(1) NOT NULL CONSTRAINT DF_TblHPartNo_Def DEFAULT 'Y'
    );
    CREATE INDEX IX_TblHPartNo_Prod ON dbo.TblHPartNo(Hpart_Prod_SysID);
END
GO

-- 4. ERP Stock Posting (WH-MAIN & DXB WH)
IF OBJECT_ID('dbo.TblHStockPosting', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.TblHStockPosting (
        Stp_SysID            INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        Stp_Alld_Prod_SysID  INT NOT NULL,
        Stp_Alld_WhOne_Code  NVARCHAR(50) NOT NULL,
        Stp_Alld_Prod_InQty  DECIMAL(18,2) NOT NULL CONSTRAINT DF_Stp_In DEFAULT 0,
        Stp_Alld_Prod_OutQty DECIMAL(18,2) NOT NULL CONSTRAINT DF_Stp_Out DEFAULT 0,
        Stp_Vou_Date         DATETIME2 NOT NULL CONSTRAINT DF_Stp_Date DEFAULT GETDATE()
    );
    CREATE INDEX IX_TblHStockPosting_ProdWh ON dbo.TblHStockPosting(Stp_Alld_Prod_SysID, Stp_Alld_WhOne_Code);
END
GO

-- 5. Customer Shop Orders (/api/shop/orders)
IF OBJECT_ID('dbo.ShopOrder', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ShopOrder (
        Id        INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        UserId    INT NOT NULL,
        Items     NVARCHAR(MAX) NOT NULL,
        SubTotal  DECIMAL(18,2) NOT NULL,
        Vat       DECIMAL(18,2) NOT NULL,
        Total     DECIMAL(18,2) NOT NULL,
        Status    NVARCHAR(30)  NOT NULL CONSTRAINT DF_ShopOrder_Status DEFAULT 'PENDING',
        CreatedAt DATETIME2     NOT NULL CONSTRAINT DF_ShopOrder_Created DEFAULT GETDATE(),
        ExpiresAt DATETIME2     NOT NULL
    );
    CREATE INDEX IX_ShopOrder_UserId ON dbo.ShopOrder(UserId);
END
GO

-- 6. ERP Transaction Detail (Dashboard KPIs, Chart Builder, AI Assistant)
IF OBJECT_ID('dbo.TblTransDetail', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.TblTransDetail (
        Alld_SysID           INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        Alld_Vou_No          NVARCHAR(50)  NOT NULL,
        Alld_Vou_Date        DATETIME2     NOT NULL,
        Alld_VouType_Name    NVARCHAR(80)  NOT NULL,
        Alld_CusVen_Name     NVARCHAR(180) NULL,
        Alld_ProdShort_Name  NVARCHAR(200) NULL,
        Alld_SalesOffice_Name NVARCHAR(100) NULL,
        Alld_Sman_Name       NVARCHAR(120) NULL,
        Alld_SingleCo_Name   NVARCHAR(120) NULL,
        Alld_Div_Name        NVARCHAR(100) NULL,
        Alld_Dept_Name       NVARCHAR(100) NULL,
        Alld_WhOne_Name      NVARCHAR(100) NULL,
        Alld_CostCent_Name   NVARCHAR(100) NULL,
        Alld_Curr_Name       NVARCHAR(20)  NULL,
        Alld_Prod_Qty        DECIMAL(18,2) NOT NULL CONSTRAINT DF_Td_Qty DEFAULT 0,
        Alld_Gross_OrgCurr   DECIMAL(18,2) NOT NULL CONSTRAINT DF_Td_Gross DEFAULT 0,
        Alld_Discount_OrgCurr DECIMAL(18,2) NOT NULL CONSTRAINT DF_Td_Disc DEFAULT 0,
        Alld_Net_OrgCurr     DECIMAL(18,2) NOT NULL CONSTRAINT DF_Td_Net DEFAULT 0,
        Alld_Debit_OrgCurr   DECIMAL(18,2) NOT NULL CONSTRAINT DF_Td_Dr DEFAULT 0,
        Alld_Credit_OrgCurr  DECIMAL(18,2) NOT NULL CONSTRAINT DF_Td_Cr DEFAULT 0
    );
    CREATE INDEX IX_TblTransDetail_Date ON dbo.TblTransDetail(Alld_Vou_Date);
    CREATE INDEX IX_TblTransDetail_VouType ON dbo.TblTransDetail(Alld_VouType_Name);
END
GO

-- 7. ERP Outstanding Bills (A/R & A/P Ageing, Overdue Invoices, Supplier Payables)
IF OBJECT_ID('dbo.TblDInvAlloc', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.TblDInvAlloc (
        InvAlloc_SysID               INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        InvAlloc_Allh_Vou_No         NVARCHAR(50)  NOT NULL,
        InvAlloc_Allh_Due_Date       DATETIME2     NULL,
        InvAlloc_Allh_Acc_Name       NVARCHAR(180) NULL,
        InvAlloc_Allh_SingleCo_Name  NVARCHAR(120) NULL,
        InvAlloc_Allh_VouType_Name   NVARCHAR(80)  NULL,
        InvAlloc_Total_BillAmt       DECIMAL(18,2) NOT NULL CONSTRAINT DF_Inv_Bill DEFAULT 0,
        InvAlloc_Amt_Allocated       DECIMAL(18,2) NOT NULL CONSTRAINT DF_Inv_Alloc DEFAULT 0,
        InvAlloc_Net_Bal             DECIMAL(18,2) NOT NULL CONSTRAINT DF_Inv_Bal DEFAULT 0,
        InvAlloc_Allh_Debit_OrgCurr  DECIMAL(18,2) NOT NULL CONSTRAINT DF_Inv_Dr DEFAULT 0,
        InvAlloc_Allh_Credit_OrgCurr DECIMAL(18,2) NOT NULL CONSTRAINT DF_Inv_Cr DEFAULT 0
    );
    CREATE INDEX IX_TblDInvAlloc_DueDate ON dbo.TblDInvAlloc(InvAlloc_Allh_Due_Date);
END
GO

-- 8. Legacy Sales Summary Tables (Self-contained for Admin Reports & Views)
IF OBJECT_ID('dbo.SalesData', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.SalesData (
        Id             INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        VoucherNo      NVARCHAR(50)  NOT NULL,
        VoucherDate    DATETIME2     NOT NULL,
        MonthNo        INT           NOT NULL,
        MonthName      NVARCHAR(20)  NOT NULL,
        Customer       NVARCHAR(180) NULL,
        Product        NVARCHAR(200) NULL,
        Region         NVARCHAR(100) NULL,
        Salesperson    NVARCHAR(120) NULL,
        Qty            DECIMAL(18,2) NOT NULL CONSTRAINT DF_SD_Qty DEFAULT 0,
        SalesAmount    DECIMAL(18,2) NOT NULL CONSTRAINT DF_SD_Sales DEFAULT 0,
        PurchaseAmount DECIMAL(18,2) NOT NULL CONSTRAINT DF_SD_Purch DEFAULT 0,
        Profit         DECIMAL(18,2) NOT NULL CONSTRAINT DF_SD_Profit DEFAULT 0,
        Receivable     DECIMAL(18,2) NOT NULL CONSTRAINT DF_SD_Recv DEFAULT 0,
        PayableAmount  DECIMAL(18,2) NOT NULL CONSTRAINT DF_SD_Pay DEFAULT 0
    );
END
GO

IF OBJECT_ID('dbo.SalesOrders', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.SalesOrders (
        OrderId       INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        VoucherNumber NVARCHAR(50)  NOT NULL,
        VoucherType   NVARCHAR(50)  NOT NULL,
        RoutePlan     NVARCHAR(100) NULL,
        OrderDate     DATETIME2     NOT NULL,
        Customer      NVARCHAR(180) NOT NULL,
        Balance       DECIMAL(18,2) NOT NULL CONSTRAINT DF_SO_Bal DEFAULT 0,
        Overdue       DECIMAL(18,2) NOT NULL CONSTRAINT DF_SO_Over DEFAULT 0,
        LastPayment   DECIMAL(18,2) NOT NULL CONSTRAINT DF_SO_Last DEFAULT 0,
        DeliveryDate  DATETIME2     NULL,
        Notes         NVARCHAR(500) NULL,
        Status        NVARCHAR(40)  NOT NULL CONSTRAINT DF_SO_Status DEFAULT 'Confirmed',
        Authorized    BIT           NOT NULL CONSTRAINT DF_SO_Auth DEFAULT 1,
        IsDraft       BIT           NOT NULL CONSTRAINT DF_SO_Draft DEFAULT 0,
        CreatedAt     DATETIME2     NOT NULL CONSTRAINT DF_SO_Created DEFAULT GETDATE(),
        UpdatedAt     DATETIME2     NOT NULL CONSTRAINT DF_SO_Updated DEFAULT GETDATE()
    );
END
GO
