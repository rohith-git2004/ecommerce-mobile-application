import { BadRequestException, Body, ConflictException, Controller, Get, NotFoundException, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { AdminDbService } from '../common/admin-db.service';
import { AdminJwtGuard } from '../common/admin-jwt.guard';

@UseGuards(AdminJwtGuard)
@Controller('api/admin/payments')
export class AdminPaymentsController {
  constructor(private db: AdminDbService) {}

  @Get('summary')
  async summary() {
    const [summaryRes, codRes, onlineRes] = await Promise.all([
      this.db.query(`
        SELECT COUNT(*) AS totalPayments,
               CAST(ISNULL(SUM(AmountDue), 0) AS FLOAT) AS totalDue,
               CAST(ISNULL(SUM(AmountPaid), 0) AS FLOAT) AS totalPaid,
               CAST(ISNULL(SUM(RefundAmount), 0) AS FLOAT) AS totalRefunded,
               CAST(ISNULL(SUM(CASE WHEN PaymentStatus = 'Pending' THEN AmountDue - AmountPaid ELSE 0 END), 0) AS FLOAT) AS pendingAmount
        FROM dbo.Payments
      `),
      this.db.query(`
        SELECT COUNT(*) AS codCount,
               SUM(CASE WHEN CodCollectionStatus = 'Collected' THEN 1 ELSE 0 END) AS collectedCount,
               SUM(CASE WHEN ISNULL(CodCollectionStatus, 'Pending') <> 'Collected' THEN 1 ELSE 0 END) AS pendingCount,
               CAST(ISNULL(SUM(CASE WHEN CodCollectionStatus = 'Collected' THEN AmountPaid ELSE 0 END), 0) AS FLOAT) AS collectedAmount,
               CAST(ISNULL(SUM(CASE WHEN ISNULL(CodCollectionStatus, 'Pending') <> 'Collected' THEN AmountDue - AmountPaid ELSE 0 END), 0) AS FLOAT) AS uncollectedAmount
        FROM dbo.Payments WHERE PaymentMethod = 'COD'
      `),
      this.db.query(`
        SELECT COUNT(*) AS onlineCount,
               CAST(ISNULL(SUM(CASE WHEN PaymentStatus = 'Paid' THEN AmountPaid ELSE 0 END), 0) AS FLOAT) AS paidAmount,
               CAST(ISNULL(SUM(CASE WHEN PaymentStatus = 'Pending' THEN AmountDue ELSE 0 END), 0) AS FLOAT) AS pendingAmount,
               CAST(ISNULL(SUM(RefundAmount), 0) AS FLOAT) AS refundedAmount
        FROM dbo.Payments WHERE PaymentMethod = 'Online'
      `),
    ]);

    return {
      overall: summaryRes.recordset[0] || {},
      cod: codRes.recordset[0] || {},
      online: onlineRes.recordset[0] || {},
      gatewayConfigured: !!(process.env.PAYMENT_GATEWAY_PROVIDER && process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET),
      gatewayProvider: process.env.PAYMENT_GATEWAY_PROVIDER || 'Not Configured (Gateway Credentials Required)',
    };
  }

  @Get()
  async list(@Query() q: Record<string, any>) {
    const method = String(q.method || '').trim();
    const status = String(q.status || '').trim();
    const search = String(q.search || '').trim();
    const page = Math.max(1, +(q.page || 1));
    const pageSize = Math.min(100, Math.max(1, +(q.pageSize || 10)));
    const offset = (page - 1) * pageSize;

    const filters: string[] = [];
    const params: Record<string, any> = { offset, pageSize };
    if (method) { filters.push('p.PaymentMethod = @method'); params.method = method; }
    if (status) { filters.push('p.PaymentStatus = @status'); params.status = status; }
    if (search) { filters.push('(o.OrderNumber LIKE @search OR c.FullName LIKE @search)'); params.search = `%${search}%`; }
    const whereSql = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

    const [countRes, rowsRes] = await Promise.all([
      this.db.query(`SELECT COUNT(*) AS total FROM dbo.Payments p INNER JOIN dbo.Orders o ON o.OrderId = p.OrderId INNER JOIN dbo.Customers c ON c.CustomerId = o.CustomerId ${whereSql}`, params),
      this.db.query(
        `SELECT p.PaymentId AS paymentId, p.OrderId AS orderId, o.OrderNumber AS orderNumber, o.OrderDate AS orderDate,
                o.OrderStatus AS orderStatus, c.CustomerId AS customerId, c.FullName AS customerName,
                p.PaymentMethod AS paymentMethod, CAST(p.AmountDue AS FLOAT) AS amountDue,
                CAST(p.AmountPaid AS FLOAT) AS amountPaid, CAST(p.RefundAmount AS FLOAT) AS refundAmount,
                p.PaymentStatus AS paymentStatus, p.RefundStatus AS refundStatus,
                p.CodCollectionStatus AS codCollectionStatus, p.CollectedBy AS collectedBy, p.CollectionDate AS collectionDate,
                (SELECT TOP 1 pt.TransactionCode FROM dbo.PaymentTransactions pt WHERE pt.PaymentId = p.PaymentId ORDER BY pt.TransactionDate DESC) AS latestTransactionCode,
                (SELECT TOP 1 pt.GatewayName FROM dbo.PaymentTransactions pt WHERE pt.PaymentId = p.PaymentId ORDER BY pt.TransactionDate DESC) AS gatewayName,
                (SELECT TOP 1 pt.GatewayReference FROM dbo.PaymentTransactions pt WHERE pt.PaymentId = p.PaymentId ORDER BY pt.TransactionDate DESC) AS gatewayReference,
                (SELECT TOP 1 pt.GatewayVerified FROM dbo.PaymentTransactions pt WHERE pt.PaymentId = p.PaymentId ORDER BY pt.TransactionDate DESC) AS gatewayVerified
         FROM dbo.Payments p INNER JOIN dbo.Orders o ON o.OrderId = p.OrderId INNER JOIN dbo.Customers c ON c.CustomerId = o.CustomerId
         ${whereSql} ORDER BY p.CreatedAt DESC OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`,
        params,
      ),
    ]);

    const total = countRes.recordset[0]?.total || 0;
    return { items: rowsRes.recordset, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
  }

  @Get(':id')
  async detail(@Param('id') idRaw: string) {
    const id = +idRaw;
    const [payRes, txRes] = await Promise.all([
      this.db.query(
        `SELECT p.PaymentId AS paymentId, p.OrderId AS orderId, o.OrderNumber AS orderNumber, o.OrderDate AS orderDate,
                c.CustomerId AS customerId, c.FullName AS customerName, c.Email AS customerEmail,
                p.PaymentMethod AS paymentMethod, CAST(p.AmountDue AS FLOAT) AS amountDue,
                CAST(p.AmountPaid AS FLOAT) AS amountPaid, CAST(p.RefundAmount AS FLOAT) AS refundAmount,
                p.PaymentStatus AS paymentStatus, p.RefundStatus AS refundStatus,
                p.CodCollectionStatus AS codCollectionStatus, p.CollectedBy AS collectedBy, p.CollectionDate AS collectionDate
         FROM dbo.Payments p INNER JOIN dbo.Orders o ON o.OrderId = p.OrderId INNER JOIN dbo.Customers c ON c.CustomerId = o.CustomerId
         WHERE p.PaymentId = @id`,
        { id },
      ),
      this.db.query(
        `SELECT TransactionId AS transactionId, TransactionCode AS transactionCode, PaymentMethod AS paymentMethod,
                GatewayName AS gatewayName, GatewayReference AS gatewayReference, GatewayVerified AS gatewayVerified,
                TransactionType AS transactionType, CAST(Amount AS FLOAT) AS amount,
                Status AS status, TransactionDate AS transactionDate, Notes AS notes
         FROM dbo.PaymentTransactions WHERE PaymentId = @id ORDER BY TransactionDate DESC`,
        { id },
      ),
    ]);
    if (!payRes.recordset.length) throw new NotFoundException('Payment record not found.');
    return { ...payRes.recordset[0], transactions: txRes.recordset };
  }

  @Put(':id/collection')
  async recordCod(@Param('id') idRaw: string, @Body() body: any, @Req() req: any) {
    const id = +idRaw;
    const amountCollected = Number(body?.amountCollected);
    const collectedBy = String(body?.collectedBy || req.admin.fullName).trim();
    const collectionDate = body?.collectionDate ? new Date(body.collectionDate) : new Date();
    const referenceNo = String(body?.referenceNo || '').trim();
    const notes = String(body?.notes || '').trim();
    if (Number.isNaN(amountCollected) || amountCollected <= 0) throw new BadRequestException('Collected amount must be greater than 0.');

    await this.db.withTransaction(async (tx) => {
      const pRes = await tx.request().input('id', id).query('SELECT * FROM dbo.Payments WITH (UPDLOCK) WHERE PaymentId = @id');
      const p = pRes.recordset[0];
      if (!p) throw new NotFoundException('Payment record not found.');
      if (p.PaymentMethod !== 'COD') throw new BadRequestException('COD collection can only be recorded for Cash on Delivery orders.');
      if (p.PaymentStatus === 'Paid' || p.CodCollectionStatus === 'Collected') {
        throw new ConflictException('Duplicate collection prevented: this COD payment is already collected.');
      }

      const newPaid = Number((Number(p.AmountPaid) + amountCollected).toFixed(2));
      if (newPaid > Number(p.AmountDue) + 0.01) {
        throw new BadRequestException(`Collected amount exceeds remaining balance (${Number(p.AmountDue) - Number(p.AmountPaid)}).`);
      }

      const isFullyPaid = newPaid >= Number(p.AmountDue) - 0.01;
      const newStatus = isFullyPaid ? 'Paid' : 'Pending';
      const codStatus = isFullyPaid ? 'Collected' : 'Pending';
      const txCode = `TXN-COD-${p.OrderId}-${Date.now()}`;

      await tx.request()
        .input('id', id).input('paid', newPaid).input('status', newStatus)
        .input('codStatus', codStatus).input('collectedBy', collectedBy).input('colDate', collectionDate)
        .query(`
          UPDATE dbo.Payments
          SET AmountPaid = @paid, PaymentStatus = @status, CodCollectionStatus = @codStatus,
              CollectedBy = @collectedBy, CollectionDate = @colDate, UpdatedAt = SYSUTCDATETIME()
          WHERE PaymentId = @id
        `);

      await tx.request().input('oid', p.OrderId).input('status', newStatus)
        .query('UPDATE dbo.Orders SET PaymentStatus = @status, UpdatedAt = SYSUTCDATETIME() WHERE OrderId = @oid');

      await tx.request()
        .input('pid', id).input('oid', p.OrderId).input('code', txCode).input('ref', referenceNo || txCode)
        .input('amount', amountCollected).input('status', newStatus).input('colDate', collectionDate)
        .input('notes', notes || `COD collected by ${collectedBy}`).input('adminId', req.admin.id)
        .query(`
          INSERT INTO dbo.PaymentTransactions (PaymentId, OrderId, TransactionCode, PaymentMethod, GatewayName, GatewayReference, GatewayVerified, TransactionType, Amount, Status, TransactionDate, Notes, CreatedByAdminId)
          VALUES (@pid, @oid, @code, 'COD', 'CashOnDelivery', @ref, 1, 'Collection', @amount, @status, @colDate, @notes, @adminId)
        `);
    });

    return { message: 'COD collection recorded successfully.' };
  }

  @Post(':id/verify-online')
  async verifyOnline(@Param('id') idRaw: string, @Body() body: any, @Req() req: any) {
    const id = +idRaw;
    const { gatewayName, gatewayReference, gatewaySignature } = body || {};
    const expectedSecret = process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET;
    if (!expectedSecret) {
      throw new BadRequestException('Online payment gateway credentials are not configured (set PAYMENT_GATEWAY_PROVIDER and PAYMENT_GATEWAY_WEBHOOK_SECRET in .env). Cannot mark online payment Paid without verified gateway confirmation.');
    }
    if (!gatewayReference || gatewaySignature !== expectedSecret) {
      throw new BadRequestException('Gateway verification failed: valid gatewayReference and verified signature are required.');
    }

    await this.db.withTransaction(async (tx) => {
      const pRes = await tx.request().input('id', id).query('SELECT * FROM dbo.Payments WITH (UPDLOCK) WHERE PaymentId = @id');
      const p = pRes.recordset[0];
      if (!p) throw new NotFoundException('Payment not found.');
      if (p.PaymentMethod !== 'Online') throw new BadRequestException('Not an online payment.');
      if (p.PaymentStatus === 'Paid') throw new ConflictException('Duplicate payment prevented: already marked Paid.');

      const txCode = `TXN-ONL-${p.OrderId}-${Date.now()}`;
      await tx.request().input('id', id).input('paid', p.AmountDue)
        .query(`UPDATE dbo.Payments SET AmountPaid = @paid, PaymentStatus = 'Paid', UpdatedAt = SYSUTCDATETIME() WHERE PaymentId = @id`);
      await tx.request().input('oid', p.OrderId)
        .query(`UPDATE dbo.Orders SET PaymentStatus = 'Paid', UpdatedAt = SYSUTCDATETIME() WHERE OrderId = @oid`);
      await tx.request()
        .input('pid', id).input('oid', p.OrderId).input('code', txCode)
        .input('gw', gatewayName || process.env.PAYMENT_GATEWAY_PROVIDER)
        .input('ref', String(gatewayReference)).input('amt', p.AmountDue).input('adminId', req.admin.id)
        .query(`
          INSERT INTO dbo.PaymentTransactions (PaymentId, OrderId, TransactionCode, PaymentMethod, GatewayName, GatewayReference, GatewayVerified, TransactionType, Amount, Status, Notes, CreatedByAdminId)
          VALUES (@pid, @oid, @code, 'Online', @gw, @ref, 1, 'Payment', @amt, 'Paid', 'Verified gateway payment capture', @adminId)
        `);
    });

    return { message: 'Online payment verified and marked Paid.' };
  }
}
