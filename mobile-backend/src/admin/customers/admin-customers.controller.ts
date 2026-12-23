import { BadRequestException, Body, ConflictException, Controller, Get, NotFoundException, Param, Post, Query, UseGuards } from '@nestjs/common';
import { AdminDbService } from '../common/admin-db.service';
import { AdminJwtGuard } from '../common/admin-jwt.guard';

@UseGuards(AdminJwtGuard)
@Controller('api/admin/customers')
export class AdminCustomersController {
  constructor(private db: AdminDbService) {}

  @Get()
  async list(@Query() q: Record<string, any>) {
    const search = String(q.search || '').trim();
    const status = String(q.status || '').trim();
    const page = Math.max(1, +(q.page || 1));
    const pageSize = Math.min(100, Math.max(1, +(q.pageSize || 10)));
    const offset = (page - 1) * pageSize;

    const filters: string[] = [];
    const params: Record<string, any> = { offset, pageSize };
    if (search) {
      filters.push('(c.FullName LIKE @search OR c.Email LIKE @search OR c.Phone LIKE @search OR c.CustomerCode LIKE @search)');
      params.search = `%${search}%`;
    }
    if (status) { filters.push('c.Status = @status'); params.status = status; }
    const whereSql = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

    const [countRes, rowsRes] = await Promise.all([
      this.db.query(`SELECT COUNT(*) AS total FROM dbo.Customers c ${whereSql}`, params),
      this.db.query(
        `SELECT c.CustomerId AS customerId, c.CustomerCode AS customerCode, c.FullName AS fullName,
                c.Email AS email, c.Phone AS phone, c.LegacyCustomerName AS legacyCustomerName,
                c.Status AS status, c.CreatedAt AS createdAt, COUNT(o.OrderId) AS totalOrders,
                CAST(ISNULL(SUM(CASE WHEN o.OrderStatus <> 'Cancelled' THEN o.GrandTotal ELSE 0 END), 0) AS FLOAT) AS totalPurchases,
                MAX(o.OrderDate) AS lastOrderDate
         FROM dbo.Customers c LEFT JOIN dbo.Orders o ON o.CustomerId = c.CustomerId
         ${whereSql}
         GROUP BY c.CustomerId, c.CustomerCode, c.FullName, c.Email, c.Phone, c.LegacyCustomerName, c.Status, c.CreatedAt
         ORDER BY c.CustomerId DESC OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`,
        params,
      ),
    ]);

    const total = countRes.recordset[0]?.total || 0;
    return { items: rowsRes.recordset, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
  }

  @Post()
  async create(@Body() body: any) {
    const { fullName, email, phone, legacyCustomerName, status = 'Active' } = body || {};
    if (!String(fullName || '').trim() || !String(email || '').trim()) {
      throw new BadRequestException('Customer name and email are required.');
    }
    const normEmail = String(email).trim().toLowerCase();
    const dup = await this.db.query('SELECT CustomerId FROM dbo.Customers WHERE LOWER(Email) = @email', { email: normEmail });
    if (dup.recordset.length) throw new ConflictException(`Customer with email "${normEmail}" already exists.`);

    const code = `CUST-${Date.now().toString().slice(-6)}`;
    const ins = await this.db.query(
      `INSERT INTO dbo.Customers (CustomerCode, FullName, Email, Phone, LegacyCustomerName, Status)
       OUTPUT INSERTED.CustomerId VALUES (@code, @name, @email, @phone, @legacy, @status)`,
      {
        code,
        name: String(fullName).trim(),
        email: normEmail,
        phone: String(phone || '').trim() || null,
        legacy: String(legacyCustomerName || '').trim() || null,
        status,
      },
    );
    return { customerId: ins.recordset[0].CustomerId, customerCode: code, message: 'Customer created successfully.' };
  }

  @Get(':id')
  async detail(@Param('id') idRaw: string) {
    const id = +idRaw;
    const [custRes, addrRes, statsRes] = await Promise.all([
      this.db.query(
        `SELECT CustomerId AS customerId, CustomerCode AS customerCode, FullName AS fullName,
                Email AS email, Phone AS phone, LegacyCustomerName AS legacyCustomerName,
                Status AS status, CreatedAt AS createdAt
         FROM dbo.Customers WHERE CustomerId = @id`,
        { id },
      ),
      this.db.query(
        `SELECT AddressId AS addressId, AddressType AS addressType, RecipientName AS recipientName,
                Phone AS phone, Line1 AS line1, Line2 AS line2, City AS city,
                State AS state, PostalCode AS postalCode, Country AS country, IsDefault AS isDefault
         FROM dbo.CustomerAddresses WHERE CustomerId = @id ORDER BY IsDefault DESC, AddressId ASC`,
        { id },
      ),
      this.db.query(
        `SELECT COUNT(DISTINCT o.OrderId) AS totalOrders,
                CAST(ISNULL(SUM(CASE WHEN o.OrderStatus <> 'Cancelled' THEN o.GrandTotal ELSE 0 END), 0) AS FLOAT) AS totalPurchasedAmount,
                CAST(ISNULL(SUM(CASE WHEN o.OrderStatus <> 'Cancelled' AND p.PaymentStatus = 'Pending' THEN p.AmountDue - p.AmountPaid ELSE 0 END), 0) AS FLOAT) AS outstandingAmount,
                MAX(o.OrderDate) AS lastOrderDate
         FROM dbo.Orders o LEFT JOIN dbo.Payments p ON p.OrderId = o.OrderId WHERE o.CustomerId = @id`,
        { id },
      ),
    ]);

    const customer = custRes.recordset[0];
    if (!customer) throw new NotFoundException('Customer not found.');

    let legacyData = null;
    if (customer.legacyCustomerName) {
      const legRes = await this.db.query(
        `SELECT CustomerName, LegacyVoucherCount, LegacyTotalQty,
                CAST(LegacyTotalSales AS FLOAT) AS LegacyTotalSales,
                CAST(LegacyReceivable AS FLOAT) AS LegacyReceivable, LegacyLastVoucherDate
         FROM dbo.vw_LegacyCustomers WHERE CustomerName = @name`,
        { name: customer.legacyCustomerName },
      );
      legacyData = legRes.recordset[0] || null;
    }

    return {
      ...customer,
      stats: statsRes.recordset[0] || { totalOrders: 0, totalPurchasedAmount: 0, outstandingAmount: 0, lastOrderDate: null },
      billingAddress: addrRes.recordset.find((a: any) => a.addressType === 'Billing') || null,
      shippingAddress: addrRes.recordset.find((a: any) => a.addressType === 'Shipping') || null,
      addresses: addrRes.recordset,
      legacyErpSummary: legacyData,
    };
  }

  @Get(':id/orders')
  async orders(@Param('id') idRaw: string) {
    const res = await this.db.query(
      `SELECT OrderId AS orderId, OrderNumber AS orderNumber, OrderDate AS orderDate,
              CAST(GrandTotal AS FLOAT) AS grandTotal, PaymentMethod AS paymentMethod,
              PaymentStatus AS paymentStatus, OrderStatus AS orderStatus
       FROM dbo.Orders WHERE CustomerId = @id ORDER BY OrderDate DESC`,
      { id: +idRaw },
    );
    return res.recordset;
  }

  @Get(':id/payments')
  async payments(@Param('id') idRaw: string) {
    const res = await this.db.query(
      `SELECT pt.TransactionId AS transactionId, pt.TransactionCode AS transactionCode,
              o.OrderNumber AS orderNumber, pt.PaymentMethod AS paymentMethod,
              pt.TransactionType AS transactionType, CAST(pt.Amount AS FLOAT) AS amount,
              pt.Status AS status, pt.TransactionDate AS transactionDate, pt.Notes AS notes
       FROM dbo.PaymentTransactions pt INNER JOIN dbo.Orders o ON o.OrderId = pt.OrderId
       WHERE o.CustomerId = @id ORDER BY pt.TransactionDate DESC`,
      { id: +idRaw },
    );
    return res.recordset;
  }
}
