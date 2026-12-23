-- ============================================================
-- 02d_profile_checkout_settings_migration.sql
-- Adds DeliveryAddress on ShopOrder, Phone on TblHUserHead, and complete ApplicationSettings
-- ============================================================
USE [MobileDB];
GO

IF COL_LENGTH('dbo.TblHUserHead', 'HUser_Phone') IS NULL
BEGIN
    ALTER TABLE dbo.TblHUserHead ADD HUser_Phone NVARCHAR(40) NULL;
END
GO

IF COL_LENGTH('dbo.ShopOrder', 'DeliveryAddress') IS NULL
BEGIN
    ALTER TABLE dbo.ShopOrder ADD DeliveryAddress NVARCHAR(MAX) NULL;
END
GO

-- Ensure essential ApplicationSettings exist for Admin Settings
MERGE dbo.ApplicationSettings AS tgt
USING (VALUES
    ('StoreName',             'EuroCloud Industrial Store',       'Store',    'Public storefront & invoice display name'),
    ('SupportEmail',          'support@euroclouderp.com',         'Store',    'Customer support contact email'),
    ('SupportPhone',          '+971-4-555-0199',                  'Store',    'Customer support phone / WhatsApp'),
    ('StoreAddress',          'Al Quoz Industrial Area 3, Dubai', 'Store',    'Warehouse & headquarters address'),
    ('Currency',              'AED',                              'Finance',  'Default store currency code'),
    ('VatRate',               '5',                                'Finance',  'Default VAT percentage (%)'),
    ('DeliveryCharge',        '20',                               'Shipping', 'Standard delivery charge (AED)'),
    ('FreeDeliveryThreshold', '500',                              'Shipping', 'Order subtotal for free delivery (AED)'),
    ('LowStockThreshold',     '15',                               'Inventory','Low stock warning threshold'),
    ('OrderExpiryMinutes',    '15',                               'Orders',   'Pending payment expiry window (minutes)'),
    ('AllowCod',              'true',                             'Payments', 'Enable Cash on Delivery at checkout'),
    ('AllowOnlinePayment',    'true',                             'Payments', 'Enable Online / Card payment at checkout')
) AS src(SettingKey, SettingValue, Category, Description)
ON tgt.SettingKey = src.SettingKey
WHEN NOT MATCHED THEN
    INSERT (SettingKey, SettingValue, Category, Description)
    VALUES (src.SettingKey, src.SettingValue, src.Category, src.Description)
WHEN MATCHED AND (tgt.Category = 'General' OR tgt.Category IS NULL) THEN
    UPDATE SET Category = src.Category, Description = COALESCE(tgt.Description, src.Description);
GO
