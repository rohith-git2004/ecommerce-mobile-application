-- ============================================================
-- 02c_tax_periods_migration.sql
-- Adds TaxPeriods table and TaxPeriodId / TaxPercentage on Products
-- ============================================================
USE [MobileDB];
GO

IF OBJECT_ID('dbo.TaxPeriods', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.TaxPeriods (
        TaxPeriodId   INT IDENTITY(1,1) PRIMARY KEY,
        PeriodName    NVARCHAR(120) NOT NULL,
        TaxPercentage DECIMAL(5,2)  NOT NULL CONSTRAINT DF_TaxPeriods_Pct DEFAULT (0),
        StartDate     DATE NULL,
        EndDate       DATE NULL,
        IsDefault     BIT NOT NULL CONSTRAINT DF_TaxPeriods_Default DEFAULT (0),
        IsActive      BIT NOT NULL CONSTRAINT DF_TaxPeriods_Active DEFAULT (1),
        CreatedAt     DATETIME2 NOT NULL CONSTRAINT DF_TaxPeriods_CreatedAt DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT UQ_TaxPeriods_Name UNIQUE (PeriodName),
        CONSTRAINT CK_TaxPeriods_Pct CHECK (TaxPercentage >= 0 AND TaxPercentage <= 100)
    );
END
GO

IF COL_LENGTH('dbo.Products', 'TaxPeriodId') IS NULL
BEGIN
    ALTER TABLE dbo.Products ADD TaxPeriodId INT NULL;
    ALTER TABLE dbo.Products ADD CONSTRAINT FK_Products_TaxPeriods FOREIGN KEY (TaxPeriodId) REFERENCES dbo.TaxPeriods(TaxPeriodId);
END
GO

IF COL_LENGTH('dbo.Products', 'TaxPercentage') IS NULL
BEGIN
    ALTER TABLE dbo.Products ADD TaxPercentage DECIMAL(5,2) NOT NULL CONSTRAINT DF_Products_TaxPct DEFAULT (5.00);
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.TaxPeriods)
BEGIN
    INSERT INTO dbo.TaxPeriods (PeriodName, TaxPercentage, StartDate, EndDate, IsDefault, IsActive) VALUES
    ('Standard VAT 2026 (5%)', 5.00,  '2026-01-01', '2026-12-31', 1, 1),
    ('Zero Rated (0%)',        0.00,  '2026-01-01', '2026-12-31', 0, 1),
    ('Exempt (0%)',            0.00,  '2026-01-01', '2026-12-31', 0, 1);
END
GO

UPDATE p
SET TaxPeriodId = tp.TaxPeriodId,
    TaxPercentage = tp.TaxPercentage
FROM dbo.Products p
CROSS APPLY (SELECT TOP 1 TaxPeriodId, TaxPercentage FROM dbo.TaxPeriods WHERE IsDefault = 1) tp
WHERE p.TaxPeriodId IS NULL;
GO
