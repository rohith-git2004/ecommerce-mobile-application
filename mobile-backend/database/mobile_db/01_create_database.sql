-- ============================================================
-- 01_create_database.sql
-- Creates the fresh unified MobileDB database for the full project
-- ============================================================
IF NOT EXISTS (SELECT 1 FROM sys.databases WHERE name = N'MobileDB')
BEGIN
    CREATE DATABASE [MobileDB];
END
GO
