import { BadRequestException, Body, ConflictException, Controller, Delete, Get, NotFoundException, Optional, Param, Post, Put, Query, Req, UploadedFiles, UseGuards, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { existsSync, unlinkSync } from 'fs';
import { basename, join } from 'path';
import { AdminDbService } from '../common/admin-db.service';
import { AdminJwtGuard } from '../common/admin-jwt.guard';
import { PRODUCT_UPLOAD_ROOT, productUploadOptions } from '../common/admin-upload.config';
import { ShopService } from '../../user/shop/shop.service';

function deleteDiskImage(imagePath?: string) {
  if (!imagePath) return;
  const full = join(PRODUCT_UPLOAD_ROOT, basename(imagePath));
  try { if (existsSync(full)) unlinkSync(full); } catch {}
}

function validateProductBody(body: any) {
  const { categoryId, name, sku, sellingPrice, originalPrice, stockQuantity } = body || {};
  if (!categoryId || !String(name || '').trim() || !String(sku || '').trim()) {
    throw new BadRequestException('Product name, SKU, and category are required.');
  }
  const sell = Number(sellingPrice);
  const orig = Number(originalPrice ?? sellingPrice);
  const stock = Math.floor(Number(stockQuantity ?? 0));
  const taxPct = Number(body?.taxPercentage ?? 5);
  if (Number.isNaN(sell) || sell < 0 || Number.isNaN(orig) || orig < 0 || Number.isNaN(stock) || stock < 0) {
    throw new BadRequestException('Prices and stock must be valid non-negative numbers.');
  }
  if (Number.isNaN(taxPct) || taxPct < 0 || taxPct > 100) {
    throw new BadRequestException('Tax percentage must be between 0 and 100.');
  }
  return {
    categoryId: +categoryId,
    brandId: body.brandId ? +body.brandId : null,
    manufacturerId: body.manufacturerId ? +body.manufacturerId : null,
    taxPeriodId: body.taxPeriodId ? +body.taxPeriodId : null,
    taxPercentage: taxPct,
    name: String(name).trim(),
    sku: String(sku).trim(),
    description: String(body.description || '').trim() || null,
    sell,
    orig,
    stock,
    status: body.status || 'Active',
  };
}

@UseGuards(AdminJwtGuard)
@Controller('api/admin/products')
export class AdminProductsController {
  constructor(private db: AdminDbService, @Optional() private shopService?: ShopService) {}

  @Get('categories/list')
  async categories() {
    const res = await this.db.query(
      `SELECT CategoryId AS categoryId, Name AS name, Slug AS slug, Description AS description
       FROM dbo.Categories WHERE IsActive = 1 ORDER BY Name ASC`,
    );
    return res.recordset;
  }

  @Get()
  async list(@Query() q: Record<string, any>) {
    const search = String(q.search || '').trim();
    const categoryId = q.categoryId ? +q.categoryId : null;
    const status = String(q.status || '').trim();
    const sortBy = String(q.sortBy || 'createdAt');
    const sortDir = String(q.sortDir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
    const page = Math.max(1, +(q.page || 1));
    const pageSize = Math.min(100, Math.max(1, +(q.pageSize || 10)));
    const offset = (page - 1) * pageSize;

    const sortMap: Record<string, string> = {
      name: 'p.Name', sku: 'p.SKU', sellingPrice: 'p.SellingPrice',
      stockQuantity: 'p.StockQuantity', status: 'p.Status', createdAt: 'p.CreatedAt',
    };
    const orderCol = sortMap[sortBy] || 'p.CreatedAt';

    const filters: string[] = [];
    const params: Record<string, any> = { offset, pageSize };
    if (search) { filters.push('(p.Name LIKE @search OR p.SKU LIKE @search OR c.Name LIKE @search)'); params.search = `%${search}%`; }
    if (categoryId) { filters.push('p.CategoryId = @categoryId'); params.categoryId = categoryId; }
    if (status) { filters.push('p.Status = @status'); params.status = status; }
    const whereSql = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

    const [countRes, rowsRes] = await Promise.all([
      this.db.query(`SELECT COUNT(*) AS total FROM dbo.Products p INNER JOIN dbo.Categories c ON c.CategoryId = p.CategoryId ${whereSql}`, params),
      this.db.query(
        `SELECT p.ProductId AS productId, p.CategoryId AS categoryId, c.Name AS categoryName,
                p.BrandId AS brandId, b.Name AS brandName, b.Code AS brandCode,
                p.ManufacturerId AS manufacturerId, m.Name AS manufacturerName, m.Code AS manufacturerCode,
                p.TaxPeriodId AS taxPeriodId, tp.PeriodName AS taxPeriodName, CAST(p.TaxPercentage AS FLOAT) AS taxPercentage,
                p.Name AS name, p.SKU AS sku, p.Description AS description,
                CAST(p.SellingPrice AS FLOAT) AS sellingPrice, CAST(p.OriginalPrice AS FLOAT) AS originalPrice,
                p.StockQuantity AS stockQuantity, p.Status AS status, p.CreatedAt AS createdAt, p.UpdatedAt AS updatedAt,
                (SELECT TOP 1 pi.ImagePath FROM dbo.ProductImages pi WHERE pi.ProductId = p.ProductId ORDER BY pi.IsPrimary DESC, pi.SortOrder ASC, pi.ImageId ASC) AS primaryImage
         FROM dbo.Products p
         INNER JOIN dbo.Categories c ON c.CategoryId = p.CategoryId
         LEFT JOIN dbo.Brands b ON b.BrandId = p.BrandId
         LEFT JOIN dbo.Manufacturers m ON m.ManufacturerId = p.ManufacturerId
         LEFT JOIN dbo.TaxPeriods tp ON tp.TaxPeriodId = p.TaxPeriodId
         ${whereSql} ORDER BY ${orderCol} ${sortDir}
         OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`,
        params,
      ),
    ]);

    const total = countRes.recordset[0]?.total || 0;
    return { items: rowsRes.recordset, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
  }

  @Get(':id')
  async detail(@Param('id') idRaw: string) {
    const id = +idRaw;
    const [prodRes, imgRes] = await Promise.all([
      this.db.query(
        `SELECT p.ProductId AS productId, p.CategoryId AS categoryId, c.Name AS categoryName,
                p.BrandId AS brandId, b.Name AS brandName, b.Code AS brandCode,
                p.ManufacturerId AS manufacturerId, m.Name AS manufacturerName, m.Code AS manufacturerCode,
                p.TaxPeriodId AS taxPeriodId, tp.PeriodName AS taxPeriodName, CAST(p.TaxPercentage AS FLOAT) AS taxPercentage,
                p.Name AS name, p.SKU AS sku, p.Description AS description,
                CAST(p.SellingPrice AS FLOAT) AS sellingPrice, CAST(p.OriginalPrice AS FLOAT) AS originalPrice,
                p.StockQuantity AS stockQuantity, p.Status AS status, p.CreatedAt AS createdAt, p.UpdatedAt AS updatedAt
         FROM dbo.Products p
         INNER JOIN dbo.Categories c ON c.CategoryId = p.CategoryId
         LEFT JOIN dbo.Brands b ON b.BrandId = p.BrandId
         LEFT JOIN dbo.Manufacturers m ON m.ManufacturerId = p.ManufacturerId
         LEFT JOIN dbo.TaxPeriods tp ON tp.TaxPeriodId = p.TaxPeriodId
         WHERE p.ProductId = @id`,
        { id },
      ),
      this.db.query(
        `SELECT ImageId AS imageId, ProductId AS productId, ImagePath AS imagePath, OriginalFileName AS originalFileName,
                MimeType AS mimeType, FileSizeBytes AS fileSizeBytes, IsPrimary AS isPrimary, SortOrder AS sortOrder
         FROM dbo.ProductImages WHERE ProductId = @id ORDER BY IsPrimary DESC, SortOrder ASC, ImageId ASC`,
        { id },
      ),
    ]);
    const product = prodRes.recordset[0];
    if (!product) throw new NotFoundException('Product not found.');
    return { ...product, images: imgRes.recordset };
  }

  @Post()
  async create(@Body() body: any, @Req() req: any) {
    const data = validateProductBody(body);
    const dup = await this.db.query('SELECT ProductId FROM dbo.Products WHERE SKU = @sku', { sku: data.sku });
    if (dup.recordset.length) throw new ConflictException(`A product with SKU "${data.sku}" already exists.`);

    const productId = await this.db.withTransaction(async (tx) => {
      const ins = await tx.request()
        .input('categoryId', data.categoryId).input('brandId', data.brandId).input('manufacturerId', data.manufacturerId)
        .input('taxPeriodId', data.taxPeriodId).input('taxPercentage', data.taxPercentage)
        .input('name', data.name).input('sku', data.sku)
        .input('description', data.description).input('sellingPrice', data.sell)
        .input('originalPrice', data.orig).input('stockQuantity', data.stock).input('status', data.status)
        .query(`
          INSERT INTO dbo.Products (CategoryId, BrandId, ManufacturerId, TaxPeriodId, TaxPercentage, Name, SKU, Description, SellingPrice, OriginalPrice, StockQuantity, Status)
          OUTPUT INSERTED.ProductId
          VALUES (@categoryId, @brandId, @manufacturerId, @taxPeriodId, @taxPercentage, @name, @sku, @description, @sellingPrice, @originalPrice, @stockQuantity, @status)
        `);
      const newId = ins.recordset[0].ProductId;
      if (data.stock > 0) {
        await tx.request().input('productId', newId).input('qty', data.stock).input('adminId', req.admin.id).query(`
          INSERT INTO dbo.InventoryTransactions (ProductId, ChangeType, QuantityChange, PreviousStock, NewStock, Notes, CreatedByAdminId)
          VALUES (@productId, 'InitialStock', @qty, 0, @qty, 'Initial stock on product creation', @adminId)
        `);
      }
      return newId;
    });

    this.shopService?.invalidateCache();
    return { productId, message: 'Product created successfully.' };
  }

  @Put(':id')
  async update(@Param('id') idRaw: string, @Body() body: any, @Req() req: any) {
    const id = +idRaw;
    const data = validateProductBody(body);
    const dup = await this.db.query('SELECT ProductId FROM dbo.Products WHERE SKU = @sku AND ProductId <> @id', { sku: data.sku, id });
    if (dup.recordset.length) throw new ConflictException(`Another product already uses SKU "${data.sku}".`);

    await this.db.withTransaction(async (tx) => {
      const cur = await tx.request().input('id', id).query('SELECT StockQuantity FROM dbo.Products WHERE ProductId = @id');
      if (!cur.recordset.length) throw new NotFoundException('Product not found.');
      const prevStock = cur.recordset[0].StockQuantity;

      await tx.request()
        .input('id', id).input('categoryId', data.categoryId).input('brandId', data.brandId).input('manufacturerId', data.manufacturerId)
        .input('taxPeriodId', data.taxPeriodId).input('taxPercentage', data.taxPercentage)
        .input('name', data.name).input('sku', data.sku)
        .input('description', data.description).input('sellingPrice', data.sell)
        .input('originalPrice', data.orig).input('stockQuantity', data.stock).input('status', data.status)
        .query(`
          UPDATE dbo.Products
          SET CategoryId = @categoryId, BrandId = @brandId, ManufacturerId = @manufacturerId,
              TaxPeriodId = @taxPeriodId, TaxPercentage = @taxPercentage,
              Name = @name, SKU = @sku, Description = @description,
              SellingPrice = @sellingPrice, OriginalPrice = @originalPrice,
              StockQuantity = @stockQuantity, Status = @status, UpdatedAt = SYSUTCDATETIME()
          WHERE ProductId = @id
        `);

      if (prevStock !== data.stock) {
        await tx.request()
          .input('productId', id).input('diff', data.stock - prevStock).input('prev', prevStock)
          .input('next', data.stock).input('adminId', req.admin.id)
          .query(`
            INSERT INTO dbo.InventoryTransactions (ProductId, ChangeType, QuantityChange, PreviousStock, NewStock, Notes, CreatedByAdminId)
            VALUES (@productId, 'AdminAdjustment', @diff, @prev, @next, 'Stock updated in Admin Portal', @adminId)
          `);
      }
    });

    this.shopService?.invalidateCache();
    return { message: 'Product updated successfully.' };
  }

  @Delete(':id')
  async remove(@Param('id') idRaw: string) {
    const id = +idRaw;
    const used = await this.db.query('SELECT TOP 1 OrderItemId FROM dbo.OrderItems WHERE ProductId = @id', { id });
    if (used.recordset.length) {
      await this.db.query(`UPDATE dbo.Products SET Status = 'Inactive', UpdatedAt = SYSUTCDATETIME() WHERE ProductId = @id`, { id });
      this.shopService?.invalidateCache();
      return { softDeleted: true, message: 'Product has existing order history, so it was marked Inactive instead of permanent deletion.' };
    }
    const imgs = await this.db.query('SELECT ImagePath FROM dbo.ProductImages WHERE ProductId = @id', { id });
    const del = await this.db.query('DELETE FROM dbo.Products WHERE ProductId = @id', { id });
    if (!del.rowsAffected[0]) throw new NotFoundException('Product not found.');
    imgs.recordset.forEach((img: any) => deleteDiskImage(img.ImagePath));
    this.shopService?.invalidateCache();
    return { message: 'Product deleted successfully.' };
  }

  @Post(':id/images')
  @UseInterceptors(FilesInterceptor('images', 8, productUploadOptions))
  async uploadImages(@Param('id') idRaw: string, @UploadedFiles() files: any[], @Query('replace') replaceQ?: string, @Body('replace') replaceB?: string) {
    const id = +idRaw;
    if (!files?.length) throw new BadRequestException('Please select at least one image file.');

    const prod = await this.db.query('SELECT ProductId FROM dbo.Products WHERE ProductId = @id', { id });
    if (!prod.recordset.length) {
      files.forEach((f) => deleteDiskImage(f.filename));
      throw new NotFoundException('Product not found.');
    }

    const replaceAll = replaceQ === 'true' || replaceB === 'true';
    const existingImgs = await this.db.query('SELECT ImageId, ImagePath, IsPrimary FROM dbo.ProductImages WHERE ProductId = @id', { id });

    await this.db.withTransaction(async (tx) => {
      if (replaceAll && existingImgs.recordset.length) {
        await tx.request().input('id', id).query('DELETE FROM dbo.ProductImages WHERE ProductId = @id');
      }
      const hasPrimary = !replaceAll && existingImgs.recordset.some((x: any) => x.IsPrimary);
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        await tx.request()
          .input('productId', id).input('imagePath', `/uploads/products/${f.filename}`)
          .input('orig', f.originalname || f.filename).input('mime', f.mimetype || 'image/jpeg')
          .input('size', f.size || 0).input('isPrimary', !hasPrimary && i === 0 ? 1 : 0)
          .input('sortOrder', (replaceAll ? 0 : existingImgs.recordset.length) + i)
          .query(`
            INSERT INTO dbo.ProductImages (ProductId, ImagePath, OriginalFileName, MimeType, FileSizeBytes, IsPrimary, SortOrder)
            VALUES (@productId, @imagePath, @orig, @mime, @size, @isPrimary, @sortOrder)
          `);
      }
    });

    if (replaceAll) existingImgs.recordset.forEach((img: any) => deleteDiskImage(img.ImagePath));
    const updated = await this.db.query(
      `SELECT ImageId AS imageId, ProductId AS productId, ImagePath AS imagePath, OriginalFileName AS originalFileName, IsPrimary AS isPrimary
       FROM dbo.ProductImages WHERE ProductId = @id ORDER BY IsPrimary DESC, SortOrder ASC, ImageId ASC`,
      { id },
    );
    this.shopService?.invalidateCache();
    return { images: updated.recordset, message: 'Images uploaded successfully.' };
  }

  @Put(':id/images/:imageId/primary')
  async setPrimary(@Param('id') idRaw: string, @Param('imageId') imageIdRaw: string) {
    const id = +idRaw;
    const imageId = +imageIdRaw;
    await this.db.withTransaction(async (tx) => {
      await tx.request().input('id', id).query('UPDATE dbo.ProductImages SET IsPrimary = 0 WHERE ProductId = @id');
      await tx.request().input('id', id).input('imageId', imageId).query('UPDATE dbo.ProductImages SET IsPrimary = 1 WHERE ProductId = @id AND ImageId = @imageId');
    });
    this.shopService?.invalidateCache();
    return { message: 'Primary image updated.' };
  }

  @Delete(':id/images/:imageId')
  async deleteImage(@Param('id') idRaw: string, @Param('imageId') imageIdRaw: string) {
    const id = +idRaw;
    const imageId = +imageIdRaw;
    const found = await this.db.query('SELECT ImagePath, IsPrimary FROM dbo.ProductImages WHERE ProductId = @id AND ImageId = @imageId', { id, imageId });
    if (!found.recordset.length) throw new NotFoundException('Image not found.');

    await this.db.query('DELETE FROM dbo.ProductImages WHERE ProductId = @id AND ImageId = @imageId', { id, imageId });
    deleteDiskImage(found.recordset[0].ImagePath);

    if (found.recordset[0].IsPrimary) {
      await this.db.query(
        `UPDATE dbo.ProductImages SET IsPrimary = 1
         WHERE ImageId = (SELECT TOP 1 ImageId FROM dbo.ProductImages WHERE ProductId = @id ORDER BY SortOrder ASC, ImageId ASC)`,
        { id },
      );
    }
    this.shopService?.invalidateCache();
    return { message: 'Image deleted.' };
  }
}
