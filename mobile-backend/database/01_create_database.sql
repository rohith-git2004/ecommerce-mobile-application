-- ============================================================
-- 01_create_database.sql
-- Creates the independent ERP_ADMIN_PORTAL database
-- Does NOT modify or disturb ERP_SALES
-- ============================================================
IF NOT EXISTS (SELECT 1 FROM sys.databases WHERE name = N'ERP_ADMIN_PORTAL')
BEGIN
    CREATE DATABASE [ERP_ADMIN_PORTAL];
END
GO
