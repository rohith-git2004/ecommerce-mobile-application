import { BadRequestException, ForbiddenException, Injectable, NotFoundException, OnApplicationBootstrap } from '@nestjs/common';
import { DbService } from '../../common/db.service';

const TTL = () => +(process.env.CACHE_TTL || 300000);
const clean = (...v: any[]) => v.filter(Boolean).join('|').replace(/ /g, '').toLowerCase();

const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

interface Catalog { at: number; items: { row: any; module: number; text: string; parts: any[] }[]; brands: any[]; modules: any[]; manufacturers: any[]; }

// The whole product list is kept in memory. Searching does not touch the database.
@Injectable()
export class ShopService implements OnApplicationBootstrap {
  private data?: Catalog;
  private loading?: Promise<Catalog>;

  constructor(private db: DbService) {}

  // Load in the background when the server starts
  onApplicationBootstrap() { this.refresh().catch((e) => console.warn('Shop load failed: ' + e.message)); }

  // Called by AdminProductsController when a product or image changes
  invalidateCache() {
    this.data = undefined;
    this.loading = undefined;
  }

  // Old data is returned at once while a newer copy loads in the background
  private async catalog(): Promise<Catalog> {
    if (!this.data) return this.refresh();
    if (Date.now() - this.data.at > TTL()) this.refresh().catch(() => {});
    return this.data;
  }

  private refresh() {
    if (!this.loading) this.loading = this.build().finally(() => (this.loading = undefined));
    return this.loading;
  }

  // Four simple queries, joined here (ERP catalog + Admin Portal products)
  private async build(): Promise<Catalog> {
    const t0 = Date.now();
    const [products, parts, stock, adminProducts] = await Promise.all([
      this.db.query(`SELECT HProd_SysID AS id, HProd_Code AS code, HProd_Short_Name AS name,
        HProd_Module_SysID AS mid, HProd_Module_Name AS mname FROM TblHProdMaster WITH (NOLOCK)`),
      this.db.query(`SELECT Hpart_Prod_SysID AS pid, Hpart_Manuf_SysID AS mfid, Hpart_Manuf_Code AS manufCode, Hpart_Manuf_Name AS manufName,
        Hpart_Brand_SysID AS bid, Hpart_Brand_Code AS brandCode, Hpart_Brand_Name AS brandName,
        Hpart_Part_No AS productCode, Hpart_OEMPart_No AS oem, Hpart_Market_Selling_Rate AS price,
        Hpart_DefPartYn_SysID AS def FROM TblHPartNo WITH (NOLOCK)`),
      this.db.query(`SELECT Stp_Alld_Prod_SysID AS pid, Stp_Alld_WhOne_Code AS wh,
        SUM(ISNULL(Stp_Alld_Prod_InQty,0) - ISNULL(Stp_Alld_Prod_OutQty,0)) AS qty
        FROM TblHStockPosting WITH (NOLOCK) WHERE Stp_Alld_WhOne_Code IN ('WH-MAIN','DXB WH')
        GROUP BY Stp_Alld_Prod_SysID, Stp_Alld_WhOne_Code`),
      this.db.query(`
        SELECT p.ProductId AS id, p.Name AS name, p.SKU AS sku, p.CategoryId AS categoryId,
               c.Name AS categoryName, c.Slug AS categorySlug,
               p.BrandId AS brandId, b.Name AS brandName, b.Code AS brandCode,
               p.ManufacturerId AS manufacturerId, m.Name AS manufName, m.Code AS manufCode,
               CAST(p.SellingPrice AS FLOAT) AS price, p.StockQuantity AS stockQty,
               (SELECT TOP 1 pi.ImagePath FROM dbo.ProductImages pi WHERE pi.ProductId = p.ProductId ORDER BY pi.IsPrimary DESC, pi.SortOrder ASC, pi.ImageId ASC) AS imageUrl
        FROM dbo.Products p WITH (NOLOCK)
        LEFT JOIN dbo.Categories c WITH (NOLOCK) ON c.CategoryId = p.CategoryId
        LEFT JOIN dbo.Brands b WITH (NOLOCK) ON b.BrandId = p.BrandId
        LEFT JOIN dbo.Manufacturers m WITH (NOLOCK) ON m.ManufacturerId = p.ManufacturerId
        WHERE p.Status = 'Active'
      `).catch(() => []),
    ]);

    const byProduct = new Map<number, any[]>();
    const brands = new Map<number, string>();
    const modules = new Map<number, string>();
    const makers = new Map<number, string>();
    // priced and default parts first
    const rank = (p: any) => (p.price > 0 ? 0 : 2) + (p.def === 'Y' ? 0 : 1);
    for (const p of parts.sort((a, b) => rank(a) - rank(b))) {
      p.text = clean(p.manufCode, p.manufName, p.brandCode, p.brandName, p.productCode, p.oem);
      const list = byProduct.get(+p.pid);
      if (list) list.push(p); else byProduct.set(+p.pid, [p]);
      if (+p.mfid > 0 && p.manufName && p.manufName !== 'N/A') makers.set(+p.mfid, p.manufName);
      if (+p.bid > 0 && p.brandName && p.brandName !== 'N/A') brands.set(+p.bid, p.brandName);
    }
    const qty = new Map<string, number>(stock.map((s) => [`${+s.pid}|${s.wh}`, +s.qty]));
    const imageByName = new Map<string, string>();
    for (const ap of adminProducts) {
      if (ap.imageUrl && ap.name) imageByName.set(clean(ap.name), ap.imageUrl);
    }

    // 0 = price and stock, 1 = price only, 2 = the rest
    const order = (i: { row: any; parts: any[] }) =>
      !(i.parts[0]?.price > 0) ? 2 : i.row.mainQty + i.row.dxbQty > 0 ? 0 : 1;
    // skip blank records that have no code and no name
    const erpItems = products.filter((p) => clean(p.code, p.name)).map((p) => {
      const id = +p.id;
      if (+p.mid > 0 && p.mname) modules.set(+p.mid, p.mname);
      return {
        row: {
          id, mainCode: p.code, name: p.name || '',
          mainQty: qty.get(`${id}|WH-MAIN`) || 0, dxbQty: qty.get(`${id}|DXB WH`) || 0,
          imageUrl: imageByName.get(clean(p.name)) || null,
        },
        module: +p.mid,
        text: clean(id, p.code, p.name),
        parts: byProduct.get(id) || [],
      };
    });

    const erpNames = new Set(erpItems.map((i) => clean(i.row.name)));
    const adminItems = adminProducts
      .filter((ap) => clean(ap.sku, ap.name) && !erpNames.has(clean(ap.name)))
      .map((ap) => {
        const modId = 1000 + +(ap.categoryId || 0);
        const modName = ap.categoryName || 'Store';
        if (modName) modules.set(modId, modName);

        const bid = ap.brandId ? 2000 + +ap.brandId : 0;
        const brandName = ap.brandName || modName;
        const brandCode = ap.brandCode || ap.categorySlug || null;
        if (bid && ap.brandName) brands.set(bid, ap.brandName);

        const mfid = ap.manufacturerId ? 2000 + +ap.manufacturerId : 0;
        const manufName = ap.manufName || 'EuroCloud Store';
        const manufCode = ap.manufCode || 'STORE';
        if (mfid && ap.manufName) makers.set(mfid, ap.manufName);

        const id = 1000000 + +ap.id;
        return {
          row: {
            id, mainCode: ap.sku, name: ap.name || '',
            mainQty: +(ap.stockQty || 0), dxbQty: 0,
            imageUrl: ap.imageUrl || null,
          },
          module: modId,
          text: clean(id, ap.sku, ap.name, modName, brandName, brandCode, manufName, manufCode),
          parts: [{
            pid: id, mfid, manufCode, manufName,
            bid, brandCode, brandName,
            productCode: ap.sku, oem: ap.sku, price: +(ap.price || 0), def: 'Y',
            text: clean(ap.sku, ap.name, modName, brandName, brandCode, manufName, manufCode),
          }],
        };
      });

    const items = [...adminItems, ...erpItems].sort((a, b) => order(a) - order(b) || a.row.name.localeCompare(b.row.name) || a.row.id - b.row.id);

    const list = (m: Map<number, string>) => [...m].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
    console.log(`Shop: ${items.length} products loaded in ${Date.now() - t0} ms`);
    this.data = { at: Date.now(), items, brands: list(brands), modules: list(modules), manufacturers: list(makers) };
    return this.data;
  }

  async products(q: string | undefined, brand: number, mod: number, offset: number, maker = 0, code?: string, stock?: string) {
    const wanted = clean(String(code || '').slice(0, 50));
    const text = clean(String(q || '').slice(0, 50));
    const found: { row: any; part: any }[] = [];
    for (const i of (await this.catalog()).items) {
      if (mod && i.module !== mod) continue;
      const has = Math.floor(i.row.mainQty) + Math.floor(i.row.dxbQty) > 0;
      if ((stock === 'in' && !has) || (stock === 'out' && has)) continue;
      const parts = i.parts.filter((p) => (!brand || +p.bid === brand) && (!maker || +p.mfid === maker));
      if ((brand || maker) && !parts.length) continue;
      // product code search: part no, OEM no, main code or system code
      const coded = wanted ? parts.find((p) => clean(p.productCode, p.oem).includes(wanted)) : undefined;
      if (wanted && !coded && !clean(i.row.id, i.row.mainCode).includes(wanted)) continue;
      const hit = text ? parts.find((p) => p.text.includes(text)) : undefined;
      if (text && !hit && !i.text.includes(text)) continue;
      found.push({ row: i.row, part: coded || hit || parts[0] || {} });
    }
    return found.slice(offset, offset + 60).map(({ row, part }) => ({
      ...row,
      manufCode: part.manufCode, manufName: part.manufName,
      brandCode: part.brandCode, brandName: part.brandName,
      productCode: part.productCode, price: +(part.price || 0),
      total: found.length,
    }));
  }

  // Bill made on the server: prices come from the database, never from the app
  async quote(lines: { id: number; qty: number; productCode?: string }[]) {
    if (!Array.isArray(lines) || !lines.length || lines.length > 100) throw new BadRequestException('Cart is empty or too large');
    const items = (await this.catalog()).items;
    const used = new Set<number>();
    const out = lines.map((l) => {
      const i = items.find((x) => x.row.id === +l.id);
      const part = i?.parts.find((p) => p.productCode === l.productCode && p.price > 0) || i?.parts.find((p) => p.price > 0);
      const qty = Math.floor(+l.qty);
      if (!i || !part || used.has(i.row.id) || !(qty > 0)) throw new BadRequestException('An item in the cart is not available');
      used.add(i.row.id);
      if (qty > Math.floor(i.row.mainQty) + Math.floor(i.row.dxbQty)) throw new BadRequestException('Not enough stock: ' + i.row.name);
      return { id: i.row.id, name: i.row.name, qty, price: +part.price, amount: round(qty * part.price) };
    });
    const vatRate = +(process.env.SHOP_VAT_RATE || 5);
    const subtotal = round(out.reduce((s, x) => s + x.amount, 0));
    const vat = round((subtotal * vatRate) / 100);
    return { lines: out, subtotal, vatRate, vat, total: round(subtotal + vat) };
  }

  async createOrder(userId: number, lines: any[], deliveryAddress?: any) {
    const b = await this.quote(lines);
    const addrJson = deliveryAddress ? JSON.stringify(deliveryAddress) : null;
    const r = await this.db.query(
      `INSERT INTO dbo.ShopOrder (UserId, Items, SubTotal, Vat, Total, Status, ExpiresAt, DeliveryAddress)
       OUTPUT INSERTED.Id AS id
       VALUES (@u, @items, @sub, @vat, @total, 'PENDING', DATEADD(MINUTE, 5, GETDATE()), @addr)`,
      { u: userId, items: JSON.stringify(b.lines), sub: b.subtotal, vat: b.vat, total: b.total, addr: addrJson });
    return this.order(userId, r[0].id);
  }

  private readonly orderSql = `SELECT Id AS id, CONVERT(VARCHAR(16), CreatedAt, 120) AS created, Items AS items,
       CAST(SubTotal AS FLOAT) AS subtotal, CAST(Vat AS FLOAT) AS vat, CAST(Total AS FLOAT) AS total,
       CASE WHEN Status = 'PENDING' AND ExpiresAt <= GETDATE() THEN 'EXPIRED' ELSE Status END AS status,
       DATEDIFF(SECOND, GETDATE(), ExpiresAt) AS secondsLeft, DeliveryAddress AS deliveryAddress FROM dbo.ShopOrder`;
  private read = (r: any) => ({
    ...r,
    items: JSON.parse(r.items),
    deliveryAddress: r.deliveryAddress ? (() => { try { return JSON.parse(r.deliveryAddress); } catch { return null; } })() : null,
  });

  async orders(userId: number) {
    return (await this.db.query(`${this.orderSql.replace('SELECT', 'SELECT TOP (100)')} WHERE UserId = @u ORDER BY Id DESC`, { u: userId })).map(this.read);
  }

  async order(userId: number, id: number) {
    const r = (await this.db.query(`${this.orderSql} WHERE Id = @id AND UserId = @u`, { id, u: userId }))[0];
    if (!r) throw new NotFoundException('Order not found');
    return this.read(r);
  }

  // Pretend payment for testing only. A real gateway must confirm payments on the server.
  async testPay(userId: number, id: number) {
    if (process.env.SHOP_TEST_PAY !== '1') throw new ForbiddenException('Online payment is not set up yet');
    await this.db.query(
      `UPDATE dbo.ShopOrder SET Status = 'CONFIRMED' WHERE Id = @id AND UserId = @u AND Status = 'PENDING' AND ExpiresAt > GETDATE()`,
      { id, u: userId });
    return this.order(userId, id);
  }

  // Full details of one product with all its part lines
  async one(id: number) {
    const i = (await this.catalog()).items.find((x) => x.row.id === id);
    if (!i) throw new NotFoundException('Product not found');
    const parts = i.parts.map((p) => ({
      productCode: p.productCode, oem: p.oem, price: +(p.price || 0), brandCode: p.brandCode, brandName: p.brandName,
      manufCode: p.manufCode, manufName: p.manufName,
    }));
    let images: string[] = i.row.imageUrl ? [i.row.imageUrl] : [];
    if (id > 1000000) {
      const rows = await this.db.query(
        `SELECT ImagePath FROM dbo.ProductImages WITH (NOLOCK) WHERE ProductId = @pid ORDER BY IsPrimary DESC, SortOrder ASC, ImageId ASC`,
        { pid: id - 1000000 },
      ).catch(() => []);
      if (rows.length) images = rows.map((r: any) => r.ImagePath);
    }
    return { ...i.row, images, parts };
  }

  async brands() { return (await this.catalog()).brands; }
  async manufacturers() { return (await this.catalog()).manufacturers; }
  async modules() { return (await this.catalog()).modules; }
}
