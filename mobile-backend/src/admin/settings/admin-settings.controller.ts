import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { AdminDbService } from '../common/admin-db.service';
import { AdminJwtGuard } from '../common/admin-jwt.guard';

@UseGuards(AdminJwtGuard)
@Controller('api/admin/settings')
export class AdminSettingsController {
  constructor(private db: AdminDbService) {}

  @Get()
  async getAll() {
    const res = await this.db.query(
      `SELECT SettingKey AS settingKey, SettingValue AS settingValue, Category AS category, Description AS description, UpdatedAt AS updatedAt
       FROM dbo.ApplicationSettings ORDER BY Category, SettingKey`,
    );
    return res.recordset;
  }

  @Put()
  async save(@Body() body: { settings?: Array<{ settingKey: string; settingValue: string; category?: string; description?: string }> }) {
    for (const s of Array.isArray(body?.settings) ? body.settings : []) {
      if (!s.settingKey) continue;
      await this.db.query(
        `IF EXISTS (SELECT 1 FROM dbo.ApplicationSettings WHERE SettingKey = @key)
           UPDATE dbo.ApplicationSettings SET SettingValue = @val, UpdatedAt = SYSUTCDATETIME() WHERE SettingKey = @key
         ELSE
           INSERT INTO dbo.ApplicationSettings (SettingKey, SettingValue, Category, Description)
           VALUES (@key, @val, @cat, @desc)`,
        {
          key: String(s.settingKey),
          val: String(s.settingValue ?? ''),
          cat: String(s.category || 'General'),
          desc: s.description ? String(s.description) : null,
        },
      );
    }
    return { message: 'Settings updated successfully.' };
  }
}
