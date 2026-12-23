import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { AdminDbService } from '../common/admin-db.service';
import { AdminJwtGuard } from '../common/admin-jwt.guard';

const VALID_TRANSITIONS: Record<string, string[]> = {
  Pending: ['Confirmed', 'Processing', 'Cancelled'],
  Confirmed: ['Processing', 'Shipped', 'Cancelled'],
  Processing: ['Shipped', 'Completed', 'Cancelled'],
  Shipped: ['Completed', 'Cancelled'],
  Completed: [],
  Cancelled: [],
};

@UseGuards(AdminJwtGuard)
@Controller('api/admin/orders')
export class AdminOrdersController {
  constructor(private db: AdminDbService) {}

  @Get()
  async list(@Query() q: Record<string, any>) {
    const search = String(q.search || '').trim();
    const orderStatus = String(q.orderStatus || '').trim();
    const paymentStatus = String(q.paymentStatus || '').trim();
    const paymentMethod = String(q.paymentMethod || '').trim();
    const page = Math.max(1, +(q.page || 1));
    const pageSize = Math.min(100, Math.max(1, +(q.pageSize || 10)));
    const offset = (page - 1) * pageSize;

    const filters: string[] = [];
    const params: Record<string, any> = { offset, pageSize };
    if (search) { filters.push('(o.OrderNumber LIKE @search OR c.FullName LIKE @search OR c.Email LIKE @search)'); params.search = `%${search}%`; }
    if (orderStatus) { filters.push('o.OrderStatus = @orderStatus'); params.orderStatus = orderStatus; }
    if (paymentStatus) { filters.push('o.PaymentStatus = @paymentStatus'); params.paymentStatus = paymentStatus; }
    if (paymentMethod) { filters.push('o.PaymentMethod = @paymentMethod'); params.paymentMethod = paymentMethod; }
    const whereSql = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

    const [countRes, rowsRes] = await Promise.all([
      this.db.query(`SELECT COUNT(*) AS total FROM dbo.Orders o INNER JOIN dbo.Customers c ON c.CustomerId = o.CustomerId ${whereSql}`, params),
      this.db.query(
        `SELECT o.OrderId AS orderId, o.OrderNumber AS orderNumber, o.OrderDate AS orderDate,
                c.CustomerId AS customerId, c.FullName AS customerName, c.Email AS customerEmail,
                (SELECT ISNULL(SUM(oi.Quantity), 0) FROM dbo.OrderItems oi WHERE oi.OrderId = o.OrderId) AS itemCount,
                CAST(o.GrandTotal AS FLOAT) AS grandTotal, o.PaymentMethod AS paymentMethod,
                o.PaymentStatus AS paymentStatus, o.OrderStatus AS orderStatus
         FROM dbo.Orders o INNER JOIN dbo.Customers c ON c.CustomerId = o.CustomerId
         ${whereSql} ORDER BY o.OrderDate DESC OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`,
        params,
      ),
    ]);

    const total = countRes.recordset[0]?.total || 0;
    return { items: rowsRes.recordset, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
  }

  @Get(':id')
  async detail(@Param('id') idRaw: string) {
    const id = +idRaw;
    const [orderRes, itemsRes, payRes, txRes, histRes] = await Promise.all([
      this.db.query(
        `SELECT o.OrderId AS orderId, o.OrderNumber AS orderNumber, o.OrderDate AS orderDate,
                CAST(o.SubTotal AS FLOAT) AS subTotal, CAST(o.DiscountAmount AS FLOAT) AS discountAmount,
                CAST(o.TaxAmount AS FLOAT) AS taxAmount, CAST(o.DeliveryCharges AS FLOAT) AS deliveryCharges,
                CAST(o.GrandTotal AS FLOAT) AS grandTotal, o.PaymentMethod AS paymentMethod,
                o.PaymentStatus AS paymentStatus, o.OrderStatus AS orderStatus,
                o.BillingAddressJson AS billingAddressJson, o.ShippingAddressJson AS shippingAddressJson,
                o.Notes AS notes, o.CreatedAt AS createdAt, o.UpdatedAt AS updatedAt,
                c.CustomerId AS customerId, c.CustomerCode AS customerCode, c.FullName AS customerName,
                c.Email AS customerEmail, c.Phone AS customerPhone
         FROM dbo.Orders o INNER JOIN dbo.Customers c ON c.CustomerId = o.CustomerId WHERE o.OrderId = @id`,
        { id },
      ),
      this.db.query(
        `SELECT oi.OrderItemId AS orderItemId, oi.ProductId AS productId, oi.ProductName AS productName,
                oi.SKU AS sku, oi.Quantity AS quantity,
                CAST(oi.UnitPrice AS FLOAT) AS unitPrice, CAST(oi.LineTotal AS FLOAT) AS lineTotal,
                (SELECT TOP 1 pi.ImagePath FROM dbo.ProductImages pi WHERE pi.ProductId = oi.ProductId ORDER BY pi.IsPrimary DESC, pi.ImageId ASC) AS primaryImage
         FROM dbo.OrderItems oi WHERE oi.OrderId = @id`,
        { id },
      ),
      this.db.query(
        `SELECT PaymentId AS paymentId, PaymentMethod AS paymentMethod,
                CAST(AmountDue AS FLOAT) AS amountDue, CAST(AmountPaid AS FLOAT) AS amountPaid,
                CAST(RefundAmount AS FLOAT) AS refundAmount, PaymentStatus AS paymentStatus,
                RefundStatus AS refundStatus, CodCollectionStatus AS codCollectionStatus,
                CollectedBy AS collectedBy, CollectionDate AS collectionDate
         FROM dbo.Payments WHERE OrderId = @id`,
        { id },
      ),
      this.db.query(
        `SELECT TransactionId AS transactionId, TransactionCode AS transactionCode, PaymentMethod AS paymentMethod,
                GatewayName AS gatewayName, GatewayReference AS gatewayReference, GatewayVerified AS gatewayVerified,
                TransactionType AS transactionType, CAST(Amount AS FLOAT) AS amount,
                Status AS status, TransactionDate AS transactionDate, Notes AS notes
         FROM dbo.PaymentTransactions WHERE OrderId = @id ORDER BY TransactionDate DESC`,
        { id },
      ),
      this.db.query(
        `SELECT h.HistoryId AS historyId, h.PreviousStatus AS previousStatus, h.NewStatus AS newStatus,
                h.Notes AS notes, h.ChangedAt AS changedAt, a.FullName AS changedByName
         FROM dbo.OrderStatusHistory h LEFT JOIN dbo.AdminUsers a ON a.AdminUserId = h.ChangedByAdminId
         WHERE h.OrderId = @id ORDER BY h.ChangedAt DESC`,
        { id },
      ),
    ]);

    const order = orderRes.recordset[0];
    if (!order) throw new NotFoundException('Order not found.');

    let billingAddress = null;
    let shippingAddress = null;
    try { if (order.billingAddressJson) billingAddress = JSON.parse(order.billingAddressJson); } catch {}
    try { if (order.shippingAddressJson) shippingAddress = JSON.parse(order.shippingAddressJson); } catch {}

    return {
      ...order,
      billingAddress,
      shippingAddress,
      allowedNextStatuses: VALID_TRANSITIONS[order.orderStatus] || [],
      items: itemsRes.recordset,
      payment: payRes.recordset[0] || null,
      transactions: txRes.recordset,
      statusHistory: histRes.recordset,
    };
  }

  @Post()
  async create(@Body() body: any, @Req() req: any) {
    const { customerId, paymentMethod = 'COD', discountAmount = 0, taxRate = 5, deliveryCharges = 25, notes = '', items = [] } = body || {};
    if (!customerId || !Array.isArray(items) || !items.length) throw new BadRequestException('Customer and at least one order item are required.');
    if (!['COD', 'Online'].includes(paymentMethod)) throw new BadRequestException('Payment method must be COD or Online.');

    const result = await this.db.withTransaction(async (tx) => {
      const custRes = await tx.request().input('cid', +customerId).query('SELECT CustomerId FROM dbo.Customers WHERE CustomerId = @cid');
      if (!custRes.recordset.length) throw new NotFoundException('Customer not found.');

      const addrRes = await tx.request().input('cid', +customerId).query('SELECT AddressType, RecipientName, Phone, Line1, City, Country FROM dbo.CustomerAddresses WHERE CustomerId = @cid ORDER BY IsDefault DESC');
      const shipAddr = addrRes.recordset.find((a: any) => a.AddressType === 'Shipping') || addrRes.recordset[0] || null;
      const billAddr = addrRes.recordset.find((a: any) => a.AddressType === 'Billing') || shipAddr;

      let subTotal = 0;
      const resolvedItems: any[] = [];
      for (const item of items) {
        const qty = Math.floor(Number(item.quantity || 0));
        if (qty <= 0) throw new BadRequestException('Item quantity must be greater than 0.');
        const pRes = await tx.request().input('pid', +item.productId).query('SELECT ProductId, Name, SKU, SellingPrice, StockQuantity FROM dbo.Products WHERE ProductId = @pid');
        const p = pRes.recordset[0];
        if (!p) throw new NotFoundException(`Product ID ${item.productId} not found.`);
        if (p.StockQuantity < qty) throw new BadRequestException(`Insufficient stock for ${p.Name} (available: ${p.StockQuantity}).`);
        const lineTotal = Number((p.SellingPrice * qty).toFixed(2));
        subTotal += lineTotal;
        resolvedItems.push({ product: p, qty, unitPrice: p.SellingPrice, lineTotal });
      }

      const disc = Math.max(0, Number(discountAmount || 0));
      const tax = Number((((subTotal - disc) * Number(taxRate || 0)) / 100).toFixed(2));
      const deliv = Math.max(0, Number(deliveryCharges || 0));
      const grandTotal = Number((subTotal - disc + tax + deliv).toFixed(2));
      const orderNumber = `ORD-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;

      const insOrder = await tx.request()
        .input('orderNumber', orderNumber).input('customerId', +customerId).input('subTotal', subTotal)
        .input('discount', disc).input('tax', tax).input('delivery', deliv).input('grandTotal', grandTotal)
        .input('paymentMethod', paymentMethod).input('shipJson', shipAddr ? JSON.stringify(shipAddr) : null)
        .input('billJson', billAddr ? JSON.stringify(billAddr) : null).input('notes', String(notes || '').trim() || null)
        .query(`
          INSERT INTO dbo.Orders (OrderNumber, CustomerId, SubTotal, DiscountAmount, TaxAmount, DeliveryCharges, GrandTotal, PaymentMethod, PaymentStatus, OrderStatus, ShippingAddressJson, BillingAddressJson, Notes)
          OUTPUT INSERTED.OrderId
          VALUES (@orderNumber, @customerId, @subTotal, @discount, @tax, @delivery, @grandTotal, @paymentMethod, 'Pending', 'Pending', @shipJson, @billJson, @notes)
        `);
      const orderId = insOrder.recordset[0].OrderId;

      for (const ri of resolvedItems) {
        await tx.request()
          .input('orderId', orderId).input('productId', ri.product.ProductId).input('name', ri.product.Name)
          .input('sku', ri.product.SKU).input('qty', ri.qty).input('price', ri.unitPrice).input('lineTotal', ri.lineTotal)
          .query(`INSERT INTO dbo.OrderItems (OrderId, ProductId, ProductName, SKU, Quantity, UnitPrice, LineTotal) VALUES (@orderId, @productId, @name, @sku, @qty, @price, @lineTotal)`);

        const nextStock = ri.product.StockQuantity - ri.qty;
        await tx.request().input('pid', ri.product.ProductId).input('nextStock', nextStock)
          .query('UPDATE dbo.Products SET StockQuantity = @nextStock, UpdatedAt = SYSUTCDATETIME() WHERE ProductId = @pid');

        await tx.request()
          .input('pid', ri.product.ProductId).input('orderId', orderId).input('diff', -ri.qty)
          .input('prev', ri.product.StockQuantity).input('next', nextStock).input('adminId', req.admin.id)
          .query(`
            INSERT INTO dbo.InventoryTransactions (ProductId, OrderId, ChangeType, QuantityChange, PreviousStock, NewStock, Notes, CreatedByAdminId)
            VALUES (@pid, @orderId, 'OrderSale', @diff, @prev, @next, 'Stock deducted for new order', @adminId)
          `);
      }

      await tx.request()
        .input('orderId', orderId).input('paymentMethod', paymentMethod).input('amountDue', grandTotal)
        .input('codStatus', paymentMethod === 'COD' ? 'Pending' : null)
        .query(`
          INSERT INTO dbo.Payments (OrderId, PaymentMethod, AmountDue, AmountPaid, PaymentStatus, RefundStatus, CodCollectionStatus)
          VALUES (@orderId, @paymentMethod, @amountDue, 0, 'Pending', 'None', @codStatus)
        `);

      await tx.request().input('orderId', orderId).input('adminId', req.admin.id).query(`
        INSERT INTO dbo.OrderStatusHistory (OrderId, PreviousStatus, NewStatus, Notes, ChangedByAdminId)
        VALUES (@orderId, NULL, 'Pending', 'Order created from Admin Portal', @adminId)
      `);

      return { orderId, orderNumber, grandTotal };
    });

    return { ...result, message: 'Order created successfully.' };
  }

  @Put(':id/status')
  async updateStatus(@Param('id') idRaw: string, @Body() body: any, @Req() req: any) {
    const id = +idRaw;
    const newStatus = String(body?.status || '').trim();
    const notes = String(body?.notes || '').trim();
    if (!newStatus) throw new BadRequestException('New status is required.');

    await this.db.withTransaction(async (tx) => {
      const curRes = await tx.request().input('id', id).query('SELECT OrderStatus FROM dbo.Orders WHERE OrderId = @id');
      if (!curRes.recordset.length) throw new NotFoundException('Order not found.');
      const prevStatus = curRes.recordset[0].OrderStatus;
      if (!(VALID_TRANSITIONS[prevStatus] || []).includes(newStatus)) {
        throw new BadRequestException(`Cannot transition order from "${prevStatus}" to "${newStatus}".`);
      }

      await tx.request().input('id', id).input('status', newStatus)
        .query('UPDATE dbo.Orders SET OrderStatus = @status, UpdatedAt = SYSUTCDATETIME() WHERE OrderId = @id');

      await tx.request()
        .input('id', id).input('prev', prevStatus).input('next', newStatus)
        .input('notes', notes || `Status updated to ${newStatus}`).input('adminId', req.admin.id)
        .query(`
          INSERT INTO dbo.OrderStatusHistory (OrderId, PreviousStatus, NewStatus, Notes, ChangedByAdminId)
          VALUES (@id, @prev, @next, @notes, @adminId)
        `);

      if (newStatus === 'Cancelled') {
        const itemsRes = await tx.request().input('id', id).query('SELECT ProductId, Quantity FROM dbo.OrderItems WHERE OrderId = @id');
        for (const item of itemsRes.recordset) {
          const pRes = await tx.request().input('pid', item.ProductId).query('SELECT StockQuantity FROM dbo.Products WHERE ProductId = @pid');
          if (pRes.recordset.length) {
            const prevStock = pRes.recordset[0].StockQuantity;
            const nextStock = prevStock + item.Quantity;
            await tx.request().input('pid', item.ProductId).input('next', nextStock).query('UPDATE dbo.Products SET StockQuantity = @next WHERE ProductId = @pid');
            await tx.request()
              .input('pid', item.ProductId).input('oid', id).input('diff', item.Quantity)
              .input('prev', prevStock).input('next', nextStock).input('adminId', req.admin.id)
              .query(`
                INSERT INTO dbo.InventoryTransactions (ProductId, OrderId, ChangeType, QuantityChange, PreviousStock, NewStock, Notes, CreatedByAdminId)
                VALUES (@pid, @oid, 'OrderCancelled', @diff, @prev, @next, 'Stock restored on order cancellation', @adminId)
              `);
          }
        }
      }
    });

    return { message: `Order status updated to ${newStatus}.` };
  }
}
