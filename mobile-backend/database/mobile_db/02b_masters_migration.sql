-- ============================================================
-- 02b_masters_migration.sql
-- Adds Brands, Manufacturers, Currencies tables and links Products
-- ============================================================
USE [MobileDB];
GO

IF OBJECT_ID('dbo.Brands', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Brands (
        BrandId INT IDENTITY(1,1) PRIMARY KEY,
        Name NVARCHAR(120) NOT NULL,
        Code NVARCHAR(50) NOT NULL,
        Description NVARCHAR(500) NULL,
        IsActive BIT NOT NULL CONSTRAINT DF_Brands_IsActive DEFAULT (1),
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Brands_CreatedAt DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT UQ_Brands_Name UNIQUE (Name),
        CONSTRAINT UQ_Brands_Code UNIQUE (Code)
    );
END
GO

IF OBJECT_ID('dbo.Manufacturers', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Manufacturers (
        ManufacturerId INT IDENTITY(1,1) PRIMARY KEY,
        Name NVARCHAR(120) NOT NULL,
        Code NVARCHAR(50) NOT NULL,
        Country NVARCHAR(100) NULL,
        Description NVARCHAR(500) NULL,
        IsActive BIT NOT NULL CONSTRAINT DF_Manufacturers_IsActive DEFAULT (1),
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Manufacturers_CreatedAt DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT UQ_Manufacturers_Name UNIQUE (Name),
        CONSTRAINT UQ_Manufacturers_Code UNIQUE (Code)
    );
END
GO

IF OBJECT_ID('dbo.Currencies', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Currencies (
        CurrencyId INT IDENTITY(1,1) PRIMARY KEY,
        Code NVARCHAR(10) NOT NULL,
        Name NVARCHAR(80) NOT NULL,
        Symbol NVARCHAR(12) NOT NULL,
        ExchangeRate DECIMAL(18,6) NOT NULL CONSTRAINT DF_Currencies_Rate DEFAULT (1),
        IsDefault BIT NOT NULL CONSTRAINT DF_Currencies_Default DEFAULT (0),
        IsActive BIT NOT NULL CONSTRAINT DF_Currencies_IsActive DEFAULT (1),
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Currencies_CreatedAt DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT UQ_Currencies_Code UNIQUE (Code)
    );
END
GO

IF COL_LENGTH('dbo.Products', 'BrandId') IS NULL
BEGIN
    ALTER TABLE dbo.Products ADD BrandId INT NULL;
    ALTER TABLE dbo.Products ADD CONSTRAINT FK_Products_Brands FOREIGN KEY (BrandId) REFERENCES dbo.Brands(BrandId);
    CREATE INDEX IX_Products_BrandId ON dbo.Products(BrandId);
END
GO

IF COL_LENGTH('dbo.Products', 'ManufacturerId') IS NULL
BEGIN
    ALTER TABLE dbo.Products ADD ManufacturerId INT NULL;
    ALTER TABLE dbo.Products ADD CONSTRAINT FK_Products_Manufacturers FOREIGN KEY (ManufacturerId) REFERENCES dbo.Manufacturers(ManufacturerId);
    CREATE INDEX IX_Products_ManufacturerId ON dbo.Products(ManufacturerId);
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Brands)
BEGIN
    INSERT INTO dbo.Brands (Name, Code, Description, IsActive) VALUES
    ('BOSCH',     'BR-BOSCH', 'Bosch Power Tools & Industrial', 1),
    ('MAKITA',    'BR-MAK',   'Makita Industrial Power Tools', 1),
    ('SKF',       'BR-SKF',   'SKF Bearings and Seals', 1),
    ('SIEMENS',   'BR-SIEM',  'Siemens Automation & Electrical', 1),
    ('SCHNEIDER', 'BR-SCHN',  'Schneider Electric Switchgear', 1),
    ('3M',        'BR-3M',    '3M Personal Safety Equipment', 1);
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Manufacturers)
BEGIN
    INSERT INTO dbo.Manufacturers (Name, Code, Country, Description, IsActive) VALUES
    ('Bosch Industrial',   'MF-BOSCH', 'Germany', 'Robert Bosch GmbH', 1),
    ('Makita Corp',        'MF-MAK',   'Japan',   'Makita Corporation', 1),
    ('SKF Group',          'MF-SKF',   'Sweden',  'AB SKF Industrial', 1),
    ('Siemens AG',         'MF-SIEM',  'Germany', 'Siemens Industrial Automation', 1),
    ('Schneider Electric', 'MF-SCHN',  'France',  'Schneider Electric SE', 1),
    ('3M Safety',          'MF-3M',    'USA',     '3M Personal Safety Division', 1);
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.Currencies)
BEGIN
    INSERT INTO dbo.Currencies (Code, Name, Symbol, ExchangeRate, IsDefault, IsActive) VALUES
    ('AED', 'UAE Dirham',   'AED', 1.000000, 1, 1),
    ('USD', 'US Dollar',    '$',   0.272294, 0, 1),
    ('EUR', 'Euro',         '€',   0.251000, 0, 1),
    ('SAR', 'Saudi Riyal',  'SAR', 1.021000, 0, 1);
END
GO

-- Link seeded products to their Brands and Manufacturers if unset
UPDATE p SET BrandId = b.BrandId, ManufacturerId = m.ManufacturerId
FROM dbo.Products p
LEFT JOIN dbo.Brands b ON (
    (p.SKU = 'SKU-1001' AND b.Code = 'BR-BOSCH') OR
    (p.SKU = 'SKU-1002' AND b.Code = 'BR-MAK') OR
    (p.SKU = 'SKU-1003' AND b.Code = 'BR-SKF') OR
    (p.SKU = 'SKU-1004' AND b.Code = 'BR-SIEM') OR
    (p.SKU = 'SKU-1005' AND b.Code = 'BR-SCHN') OR
    (p.SKU = 'SKU-1006' AND b.Code = 'BR-3M')
)
LEFT JOIN dbo.Manufacturers m ON (
    (p.SKU = 'SKU-1001' AND m.Code = 'MF-BOSCH') OR
    (p.SKU = 'SKU-1002' AND m.Code = 'MF-MAK') OR
    (p.SKU = 'SKU-1003' AND m.Code = 'MF-SKF') OR
    (p.SKU = 'SKU-1004' AND m.Code = 'MF-SIEM') OR
    (p.SKU = 'SKU-1005' AND m.Code = 'MF-SCHN') OR
    (p.SKU = 'SKU-1006' AND m.Code = 'MF-3M')
)
WHERE p.BrandId IS NULL OR p.ManufacturerId IS NULL;
GO
