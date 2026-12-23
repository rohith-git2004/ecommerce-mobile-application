import { BadRequestException, Body, ConflictException, Controller, Delete, Get, NotFoundException, Optional, Param, Post, Put, UseGuards } from '@nestjs/common';
import { AdminDbService } from '../common/admin-db.service';
import { AdminJwtGuard } from '../common/admin-jwt.guard';
import { ShopService } from '../../user/shop/shop.service';

function slugify(input: string): string {
  return String(input || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'cat-' + Date.now();
}

@UseGuards(AdminJwtGuard)
@Controller('api/admin/masters')
export class AdminMastersController {
  constructor(private db: AdminDbService, @Optional() private shopService?: ShopService) {}

  // ---------------- BRANDS ----------------
  @Get('brands')
  async listBrands() {
    const res = await this.db.query(
      `SELECT BrandId AS brandId, Name AS name, Code AS code, Description AS description,
              IsActive AS isActive, CreatedAt AS createdAt
       FROM dbo.Brands ORDER BY Name ASC`,
    );
    return res.recordset;
  }

  @Post('brands')
  async createBrand(@Body() body: any) {
    const name = String(body?.name || '').trim();
    const code = String(body?.code || '').trim().toUpperCase();
    const description = String(body?.description || '').trim() || null;
    const isActive = body?.isActive === false ? 0 : 1;
    if (!name || !code) throw new BadRequestException('Brand name and code are required.');

    const dup = await this.db.query('SELECT BrandId FROM dbo.Brands WHERE Name = @name OR Code = @code', { name, code });
    if (dup.recordset.length) throw new ConflictException('A brand with this name or code already exists.');

    const ins = await this.db.query(
      `INSERT INTO dbo.Brands (Name, Code, Description, IsActive)
       OUTPUT INSERTED.BrandId AS brandId
       VALUES (@name, @code, @description, @isActive)`,
      { name, code, description, isActive },
    );
    this.shopService?.invalidateCache();
    return { brandId: ins.recordset[0].brandId, message: 'Brand created successfully.' };
  }

  @Put('brands/:id')
  async updateBrand(@Param('id') idRaw: string, @Body() body: any) {
    const id = +idRaw;
    const name = String(body?.name || '').trim();
    const code = String(body?.code || '').trim().toUpperCase();
    const description = String(body?.description || '').trim() || null;
    const isActive = body?.isActive === false ? 0 : 1;
    if (!name || !code) throw new BadRequestException('Brand name and code are required.');

    const dup = await this.db.query('SELECT BrandId FROM dbo.Brands WHERE (Name = @name OR Code = @code) AND BrandId <> @id', { id, name, code });
    if (dup.recordset.length) throw new ConflictException('Another brand already uses this name or code.');

    const upd = await this.db.query(
      `UPDATE dbo.Brands SET Name = @name, Code = @code, Description = @description, IsActive = @isActive WHERE BrandId = @id`,
      { id, name, code, description, isActive },
    );
    if (!upd.rowsAffected[0]) throw new NotFoundException('Brand not found.');
    this.shopService?.invalidateCache();
    return { message: 'Brand updated successfully.' };
  }

  @Delete('brands/:id')
  async deleteBrand(@Param('id') idRaw: string) {
    const id = +idRaw;
    const used = await this.db.query('SELECT TOP 1 ProductId FROM dbo.Products WHERE BrandId = @id', { id });
    if (used.recordset.length) {
      await this.db.query('UPDATE dbo.Brands SET IsActive = 0 WHERE BrandId = @id', { id });
      this.shopService?.invalidateCache();
      return { softDeleted: true, message: 'Brand is used by products, so it was marked Inactive.' };
    }
    const del = await this.db.query('DELETE FROM dbo.Brands WHERE BrandId = @id', { id });
    if (!del.rowsAffected[0]) throw new NotFoundException('Brand not found.');
    this.shopService?.invalidateCache();
    return { message: 'Brand deleted successfully.' };
  }

  // ---------------- MANUFACTURERS ----------------
  @Get('manufacturers')
  async listManufacturers() {
    const res = await this.db.query(
      `SELECT ManufacturerId AS manufacturerId, Name AS name, Code AS code, Country AS country,
              Description AS description, IsActive AS isActive, CreatedAt AS createdAt
       FROM dbo.Manufacturers ORDER BY Name ASC`,
    );
    return res.recordset;
  }

  @Post('manufacturers')
  async createManufacturer(@Body() body: any) {
    const name = String(body?.name || '').trim();
    const code = String(body?.code || '').trim().toUpperCase();
    const country = String(body?.country || '').trim() || null;
    const description = String(body?.description || '').trim() || null;
    const isActive = body?.isActive === false ? 0 : 1;
    if (!name || !code) throw new BadRequestException('Manufacturer name and code are required.');

    const dup = await this.db.query('SELECT ManufacturerId FROM dbo.Manufacturers WHERE Name = @name OR Code = @code', { name, code });
    if (dup.recordset.length) throw new ConflictException('A manufacturer with this name or code already exists.');

    const ins = await this.db.query(
      `INSERT INTO dbo.Manufacturers (Name, Code, Country, Description, IsActive)
       OUTPUT INSERTED.ManufacturerId AS manufacturerId
       VALUES (@name, @code, @country, @description, @isActive)`,
      { name, code, country, description, isActive },
    );
    this.shopService?.invalidateCache();
    return { manufacturerId: ins.recordset[0].manufacturerId, message: 'Manufacturer created successfully.' };
  }

  @Put('manufacturers/:id')
  async updateManufacturer(@Param('id') idRaw: string, @Body() body: any) {
    const id = +idRaw;
    const name = String(body?.name || '').trim();
    const code = String(body?.code || '').trim().toUpperCase();
    const country = String(body?.country || '').trim() || null;
    const description = String(body?.description || '').trim() || null;
    const isActive = body?.isActive === false ? 0 : 1;
    if (!name || !code) throw new BadRequestException('Manufacturer name and code are required.');

    const dup = await this.db.query('SELECT ManufacturerId FROM dbo.Manufacturers WHERE (Name = @name OR Code = @code) AND ManufacturerId <> @id', { id, name, code });
    if (dup.recordset.length) throw new ConflictException('Another manufacturer already uses this name or code.');

    const upd = await this.db.query(
      `UPDATE dbo.Manufacturers SET Name = @name, Code = @code, Country = @country, Description = @description, IsActive = @isActive WHERE ManufacturerId = @id`,
      { id, name, code, country, description, isActive },
    );
    if (!upd.rowsAffected[0]) throw new NotFoundException('Manufacturer not found.');
    this.shopService?.invalidateCache();
    return { message: 'Manufacturer updated successfully.' };
  }

  @Delete('manufacturers/:id')
  async deleteManufacturer(@Param('id') idRaw: string) {
    const id = +idRaw;
    const used = await this.db.query('SELECT TOP 1 ProductId FROM dbo.Products WHERE ManufacturerId = @id', { id });
    if (used.recordset.length) {
      await this.db.query('UPDATE dbo.Manufacturers SET IsActive = 0 WHERE ManufacturerId = @id', { id });
      this.shopService?.invalidateCache();
      return { softDeleted: true, message: 'Manufacturer is used by products, so it was marked Inactive.' };
    }
    const del = await this.db.query('DELETE FROM dbo.Manufacturers WHERE ManufacturerId = @id', { id });
    if (!del.rowsAffected[0]) throw new NotFoundException('Manufacturer not found.');
    this.shopService?.invalidateCache();
    return { message: 'Manufacturer deleted successfully.' };
  }

  // ---------------- CATEGORIES ----------------
  @Get('categories')
  async listCategories() {
    const res = await this.db.query(
      `SELECT CategoryId AS categoryId, Name AS name, Slug AS slug, Description AS description,
              IsActive AS isActive, CreatedAt AS createdAt
       FROM dbo.Categories ORDER BY Name ASC`,
    );
    return res.recordset;
  }

  @Post('categories')
  async createCategory(@Body() body: any) {
    const name = String(body?.name || '').trim();
    const slug = slugify(body?.slug || name);
    const description = String(body?.description || '').trim() || null;
    const isActive = body?.isActive === false ? 0 : 1;
    if (!name) throw new BadRequestException('Category name is required.');

    const dup = await this.db.query('SELECT CategoryId FROM dbo.Categories WHERE Name = @name OR Slug = @slug', { name, slug });
    if (dup.recordset.length) throw new ConflictException('A category with this name or slug already exists.');

    const ins = await this.db.query(
      `INSERT INTO dbo.Categories (Name, Slug, Description, IsActive)
       OUTPUT INSERTED.CategoryId AS categoryId
       VALUES (@name, @slug, @description, @isActive)`,
      { name, slug, description, isActive },
    );
    this.shopService?.invalidateCache();
    return { categoryId: ins.recordset[0].categoryId, message: 'Category created successfully.' };
  }

  @Put('categories/:id')
  async updateCategory(@Param('id') idRaw: string, @Body() body: any) {
    const id = +idRaw;
    const name = String(body?.name || '').trim();
    const slug = slugify(body?.slug || name);
    const description = String(body?.description || '').trim() || null;
    const isActive = body?.isActive === false ? 0 : 1;
    if (!name) throw new BadRequestException('Category name is required.');

    const dup = await this.db.query('SELECT CategoryId FROM dbo.Categories WHERE (Name = @name OR Slug = @slug) AND CategoryId <> @id', { id, name, slug });
    if (dup.recordset.length) throw new ConflictException('Another category already uses this name or slug.');

    const upd = await this.db.query(
      `UPDATE dbo.Categories SET Name = @name, Slug = @slug, Description = @description, IsActive = @isActive WHERE CategoryId = @id`,
      { id, name, slug, description, isActive },
    );
    if (!upd.rowsAffected[0]) throw new NotFoundException('Category not found.');
    this.shopService?.invalidateCache();
    return { message: 'Category updated successfully.' };
  }

  @Delete('categories/:id')
  async deleteCategory(@Param('id') idRaw: string) {
    const id = +idRaw;
    const used = await this.db.query('SELECT TOP 1 ProductId FROM dbo.Products WHERE CategoryId = @id', { id });
    if (used.recordset.length) {
      await this.db.query('UPDATE dbo.Categories SET IsActive = 0 WHERE CategoryId = @id', { id });
      this.shopService?.invalidateCache();
      return { softDeleted: true, message: 'Category has products, so it was marked Inactive.' };
    }
    const del = await this.db.query('DELETE FROM dbo.Categories WHERE CategoryId = @id', { id });
    if (!del.rowsAffected[0]) throw new NotFoundException('Category not found.');
    this.shopService?.invalidateCache();
    return { message: 'Category deleted successfully.' };
  }

  // ---------------- CURRENCIES ----------------
  @Get('currencies')
  async listCurrencies() {
    const res = await this.db.query(
      `SELECT CurrencyId AS currencyId, Code AS code, Name AS name, Symbol AS symbol,
              CAST(ExchangeRate AS FLOAT) AS exchangeRate, IsDefault AS isDefault, IsActive AS isActive, CreatedAt AS createdAt
       FROM dbo.Currencies ORDER BY IsDefault DESC, Code ASC`,
    );
    return res.recordset;
  }

  @Post('currencies')
  async createCurrency(@Body() body: any) {
    const code = String(body?.code || '').trim().toUpperCase();
    const name = String(body?.name || '').trim();
    const symbol = String(body?.symbol || code).trim();
    const exchangeRate = Number(body?.exchangeRate ?? 1);
    const isDefault = body?.isDefault === true ? 1 : 0;
    const isActive = body?.isActive === false ? 0 : 1;
    if (!code || !name || !symbol || Number.isNaN(exchangeRate) || exchangeRate <= 0) {
      throw new BadRequestException('Valid currency code, name, symbol, and positive exchange rate are required.');
    }

    const dup = await this.db.query('SELECT CurrencyId FROM dbo.Currencies WHERE Code = @code', { code });
    if (dup.recordset.length) throw new ConflictException(`Currency "${code}" already exists.`);

    const currencyId = await this.db.withTransaction(async (tx) => {
      if (isDefault) await tx.request().query('UPDATE dbo.Currencies SET IsDefault = 0');
      const ins = await tx.request()
        .input('code', code).input('name', name).input('symbol', symbol)
        .input('exchangeRate', exchangeRate).input('isDefault', isDefault).input('isActive', isActive)
        .query(`
          INSERT INTO dbo.Currencies (Code, Name, Symbol, ExchangeRate, IsDefault, IsActive)
          OUTPUT INSERTED.CurrencyId AS currencyId
          VALUES (@code, @name, @symbol, @exchangeRate, @isDefault, @isActive)
        `);
      if (isDefault) {
        await tx.request().input('code', code)
          .query(`UPDATE dbo.ApplicationSettings SET SettingValue = @code, UpdatedAt = SYSUTCDATETIME() WHERE SettingKey = 'Currency'`);
      }
      return ins.recordset[0].currencyId;
    });
    return { currencyId, message: 'Currency created successfully.' };
  }

  @Put('currencies/:id')
  async updateCurrency(@Param('id') idRaw: string, @Body() body: any) {
    const id = +idRaw;
    const code = String(body?.code || '').trim().toUpperCase();
    const name = String(body?.name || '').trim();
    const symbol = String(body?.symbol || code).trim();
    const exchangeRate = Number(body?.exchangeRate ?? 1);
    const isDefault = body?.isDefault === true ? 1 : 0;
    const isActive = body?.isActive === false ? 0 : 1;
    if (!code || !name || !symbol || Number.isNaN(exchangeRate) || exchangeRate <= 0) {
      throw new BadRequestException('Valid currency code, name, symbol, and positive exchange rate are required.');
    }

    const dup = await this.db.query('SELECT CurrencyId FROM dbo.Currencies WHERE Code = @code AND CurrencyId <> @id', { id, code });
    if (dup.recordset.length) throw new ConflictException(`Another currency already uses code "${code}".`);

    await this.db.withTransaction(async (tx) => {
      if (isDefault) await tx.request().query('UPDATE dbo.Currencies SET IsDefault = 0');
      const upd = await tx.request()
        .input('id', id).input('code', code).input('name', name).input('symbol', symbol)
        .input('exchangeRate', exchangeRate).input('isDefault', isDefault).input('isActive', isActive)
        .query(`
          UPDATE dbo.Currencies
          SET Code = @code, Name = @name, Symbol = @symbol, ExchangeRate = @exchangeRate, IsDefault = @isDefault, IsActive = @isActive
          WHERE CurrencyId = @id
        `);
      if (!upd.rowsAffected[0]) throw new NotFoundException('Currency not found.');
      if (isDefault) {
        await tx.request().input('code', code)
          .query(`UPDATE dbo.ApplicationSettings SET SettingValue = @code, UpdatedAt = SYSUTCDATETIME() WHERE SettingKey = 'Currency'`);
      }
    });
    return { message: 'Currency updated successfully.' };
  }

  @Delete('currencies/:id')
  async deleteCurrency(@Param('id') idRaw: string) {
    const id = +idRaw;
    const cur = await this.db.query('SELECT IsDefault FROM dbo.Currencies WHERE CurrencyId = @id', { id });
    if (!cur.recordset.length) throw new NotFoundException('Currency not found.');
    if (cur.recordset[0].IsDefault) throw new BadRequestException('Cannot delete the default currency.');
    await this.db.query('DELETE FROM dbo.Currencies WHERE CurrencyId = @id', { id });
    return { message: 'Currency deleted successfully.' };
  }

  // ---------------- TAX PERIODS ----------------
  @Get('tax-periods')
  async listTaxPeriods() {
    const res = await this.db.query(
      `SELECT TaxPeriodId AS taxPeriodId, PeriodName AS periodName,
              CAST(TaxPercentage AS FLOAT) AS taxPercentage,
              CONVERT(VARCHAR(10), StartDate, 120) AS startDate,
              CONVERT(VARCHAR(10), EndDate, 120) AS endDate,
              IsDefault AS isDefault, IsActive AS isActive, CreatedAt AS createdAt
       FROM dbo.TaxPeriods ORDER BY IsDefault DESC, TaxPeriodId DESC`,
    );
    return res.recordset;
  }

  @Post('tax-periods')
  async createTaxPeriod(@Body() body: any) {
    const periodName = String(body?.periodName || '').trim();
    const taxPercentage = Number(body?.taxPercentage ?? 0);
    const startDate = body?.startDate ? String(body.startDate).slice(0, 10) : null;
    const endDate = body?.endDate ? String(body.endDate).slice(0, 10) : null;
    const isDefault = body?.isDefault === true ? 1 : 0;
    const isActive = body?.isActive === false ? 0 : 1;

    if (!periodName) throw new BadRequestException('Tax period name is required.');
    if (Number.isNaN(taxPercentage) || taxPercentage < 0 || taxPercentage > 100) {
      throw new BadRequestException('Tax percentage must be between 0 and 100.');
    }

    const dup = await this.db.query('SELECT TaxPeriodId FROM dbo.TaxPeriods WHERE PeriodName = @periodName', { periodName });
    if (dup.recordset.length) throw new ConflictException(`Tax period "${periodName}" already exists.`);

    const taxPeriodId = await this.db.withTransaction(async (tx) => {
      if (isDefault) await tx.request().query('UPDATE dbo.TaxPeriods SET IsDefault = 0');
      const ins = await tx.request()
        .input('periodName', periodName).input('taxPercentage', taxPercentage)
        .input('startDate', startDate).input('endDate', endDate)
        .input('isDefault', isDefault).input('isActive', isActive)
        .query(`
          INSERT INTO dbo.TaxPeriods (PeriodName, TaxPercentage, StartDate, EndDate, IsDefault, IsActive)
          OUTPUT INSERTED.TaxPeriodId AS taxPeriodId
          VALUES (@periodName, @taxPercentage, @startDate, @endDate, @isDefault, @isActive)
        `);
      return ins.recordset[0].taxPeriodId;
    });

    return { taxPeriodId, message: 'Tax period created successfully.' };
  }

  @Put('tax-periods/:id')
  async updateTaxPeriod(@Param('id') idRaw: string, @Body() body: any) {
    const id = +idRaw;
    const periodName = String(body?.periodName || '').trim();
    const taxPercentage = Number(body?.taxPercentage ?? 0);
    const startDate = body?.startDate ? String(body.startDate).slice(0, 10) : null;
    const endDate = body?.endDate ? String(body.endDate).slice(0, 10) : null;
    const isDefault = body?.isDefault === true ? 1 : 0;
    const isActive = body?.isActive === false ? 0 : 1;

    if (!periodName) throw new BadRequestException('Tax period name is required.');
    if (Number.isNaN(taxPercentage) || taxPercentage < 0 || taxPercentage > 100) {
      throw new BadRequestException('Tax percentage must be between 0 and 100.');
    }

    const dup = await this.db.query(
      'SELECT TaxPeriodId FROM dbo.TaxPeriods WHERE PeriodName = @periodName AND TaxPeriodId <> @id',
      { id, periodName },
    );
    if (dup.recordset.length) throw new ConflictException(`Another tax period already uses "${periodName}".`);

    await this.db.withTransaction(async (tx) => {
      if (isDefault) await tx.request().query('UPDATE dbo.TaxPeriods SET IsDefault = 0');
      const upd = await tx.request()
        .input('id', id).input('periodName', periodName).input('taxPercentage', taxPercentage)
        .input('startDate', startDate).input('endDate', endDate)
        .input('isDefault', isDefault).input('isActive', isActive)
        .query(`
          UPDATE dbo.TaxPeriods
          SET PeriodName = @periodName, TaxPercentage = @taxPercentage, StartDate = @startDate,
              EndDate = @endDate, IsDefault = @isDefault, IsActive = @isActive
          WHERE TaxPeriodId = @id
        `);
      if (!upd.rowsAffected[0]) throw new NotFoundException('Tax period not found.');
    });

    return { message: 'Tax period updated successfully.' };
  }

  @Delete('tax-periods/:id')
  async deleteTaxPeriod(@Param('id') idRaw: string) {
    const id = +idRaw;
    const used = await this.db.query('SELECT TOP 1 ProductId FROM dbo.Products WHERE TaxPeriodId = @id', { id });
    if (used.recordset.length) {
      await this.db.query('UPDATE dbo.TaxPeriods SET IsActive = 0 WHERE TaxPeriodId = @id', { id });
      return { softDeleted: true, message: 'Tax period is assigned to products, so it was marked Inactive.' };
    }
    const del = await this.db.query('DELETE FROM dbo.TaxPeriods WHERE TaxPeriodId = @id', { id });
    if (!del.rowsAffected[0]) throw new NotFoundException('Tax period not found.');
    return { message: 'Tax period deleted successfully.' };
  }
}
