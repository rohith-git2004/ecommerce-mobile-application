import { BadRequestException, Body, ConflictException, Controller, Delete, Get, NotFoundException, Param, Post, Put, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { createHash, randomInt, timingSafeEqual } from 'crypto';
import { DbService } from '../../common/db.service';
import { JwtGuard } from '../../common/jwt.guard';

// Users come from the original table TblHUserHead (login = user code or e-mail).
// AUTH_MODE in .env tells how the password is stored in HUser_Pasword_Enter:
//   auto (default: looks at each stored password) | plain | sha256 | bcrypt
async function samePassword(given: string, stored: string): Promise<boolean> {
  if (!stored) return false;
  const set = (process.env.AUTH_MODE || 'auto').toLowerCase();
  const mode = set !== 'auto' ? set : /^\$2[aby]\$/.test(stored) ? 'bcrypt' : /^[a-f0-9]{64}$/i.test(stored) ? 'sha256' : 'plain';
  if (mode === 'bcrypt') return bcrypt.compare(given, stored);
  const a = Buffer.from(mode === 'sha256' ? createHash('sha256').update(given).digest('hex') : given);
  const b = Buffer.from(mode === 'sha256' ? stored.toLowerCase() : stored);
  return a.length === b.length && timingSafeEqual(a, b);
}

const USER_SQL = `SELECT HUser_SysID AS id, HUser_Code AS code, HUser_Name AS name, HUser_Email AS email, HUser_Phone AS phone, HUser_Pasword_Enter AS pw FROM dbo.TblHUserHead`;
const profile = (r: any) => ({ id: r.id, email: r.email || r.code, fullName: r.name || r.code, phone: r.phone || '' });

@Controller('api/auth')
export class AuthController {
  constructor(private db: DbService, private jwt: JwtService) {}

  @Post('login')
  async login(@Body() b: { email: string; password: string }) {
    const u = (b.email || '').trim().toLowerCase();
    const r = u ? (await this.db.query(`${USER_SQL} WHERE LOWER(HUser_Email) = @u OR LOWER(HUser_Code) = @u`, { u }))[0] : null;
    if (!r || !r.pw || !(await samePassword(b.password || '', r.pw))) {
      throw new UnauthorizedException('Invalid user or password');
    }
    const token = await this.jwt.signAsync({ sub: r.id, code: r.code });
    return { token, user: profile(r) };
  }

  // Direct Registration: Full Name, Email, Password + Confirm Password
  @Post('register')
  async register(@Body() b: { fullName?: string; email?: string; password?: string; confirmPassword?: string }) {
    const fullName = String(b?.fullName || '').trim();
    const email = String(b?.email || '').trim().toLowerCase();
    const password = String(b?.password || '');
    const confirmPassword = String(b?.confirmPassword || '');

    if (!fullName || !email || !email.includes('@')) {
      throw new BadRequestException('Please enter a valid full name and email address.');
    }
    if (password.length < 6) {
      throw new BadRequestException('Password must be at least 6 characters.');
    }
    if (password !== confirmPassword) {
      throw new BadRequestException('Passwords do not match.');
    }

    const existing = await this.db.query(
      `SELECT TOP 1 HUser_SysID FROM dbo.TblHUserHead WHERE LOWER(HUser_Email) = @email`,
      { email },
    );
    if (existing.length) {
      throw new ConflictException('An account with this email already exists. Please log in.');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const code = 'USR-' + Date.now().toString().slice(-6) + randomInt(10, 99);
    const created = (await this.db.query(
      `INSERT INTO dbo.TblHUserHead (HUser_Code, HUser_Name, HUser_Email, HUser_Pasword_Enter, HUser_IsActive)
       OUTPUT INSERTED.HUser_SysID AS id, INSERTED.HUser_Code AS code, INSERTED.HUser_Name AS name, INSERTED.HUser_Email AS email, INSERTED.HUser_Phone AS phone
       VALUES (@code, @name, @email, @pw, 1)`,
      { code, name: fullName, email, pw: passwordHash },
    ))[0];

    await this.ensureCustomer(created.id, fullName, email, '');

    const token = await this.jwt.signAsync({ sub: created.id, code: created.code });
    return { token, user: profile(created) };
  }

  @UseGuards(JwtGuard)
  @Get('me')
  async me(@Req() req: any) {
    const r = (await this.db.query(`${USER_SQL} WHERE HUser_SysID = @id`, { id: req.user.sub }))[0];
    if (!r) throw new UnauthorizedException('User not found');
    return profile(r);
  }

  @UseGuards(JwtGuard)
  @Put('profile')
  async updateProfile(@Req() req: any, @Body() b: { fullName?: string; email?: string; phone?: string; newPassword?: string; confirmPassword?: string }) {
    const userId = +req.user.sub;
    const current = (await this.db.query(`${USER_SQL} WHERE HUser_SysID = @id`, { id: userId }))[0];
    if (!current) throw new UnauthorizedException('User not found');

    const fullName = String(b?.fullName || '').trim();
    const email = String(b?.email || '').trim().toLowerCase();
    const phone = String(b?.phone || '').trim();
    const newPassword = String(b?.newPassword || '');
    const confirmPassword = String(b?.confirmPassword || '');

    if (!fullName || !email || !email.includes('@')) {
      throw new BadRequestException('Please enter a valid full name and email.');
    }

    const dup = await this.db.query(
      `SELECT TOP 1 HUser_SysID FROM dbo.TblHUserHead WHERE LOWER(HUser_Email) = @email AND HUser_SysID <> @id`,
      { email, id: userId },
    );
    if (dup.length) throw new ConflictException('Another account already uses this email.');

    let nextPw = current.pw;
    if (newPassword) {
      if (newPassword.length < 6) throw new BadRequestException('New password must be at least 6 characters.');
      if (newPassword !== confirmPassword) throw new BadRequestException('New passwords do not match.');
      nextPw = await bcrypt.hash(newPassword, 10);
    }

    await this.db.query(
      `UPDATE dbo.TblHUserHead
       SET HUser_Name = @name, HUser_Email = @email, HUser_Phone = @phone, HUser_Pasword_Enter = @pw
       WHERE HUser_SysID = @id`,
      { id: userId, name: fullName, email, phone: phone || null, pw: nextPw },
    );

    // Sync matching Customer record
    const oldEmail = String(current.email || '').trim().toLowerCase();
    await this.db.query(
      `IF OBJECT_ID('dbo.Customers', 'U') IS NOT NULL
       BEGIN
         UPDATE dbo.Customers SET FullName = @name, Email = @email, Phone = @phone, UpdatedAt = SYSUTCDATETIME()
         WHERE LOWER(Email) = @oldEmail OR LOWER(Email) = @email;
       END`,
      { name: fullName, email, oldEmail, phone: phone || null },
    ).catch(() => {});

    const updated = (await this.db.query(`${USER_SQL} WHERE HUser_SysID = @id`, { id: userId }))[0];
    return { user: profile(updated), message: 'Profile updated successfully.' };
  }

  // ---------------- DELIVERY ADDRESSES ----------------
  @UseGuards(JwtGuard)
  @Get('addresses')
  async listAddresses(@Req() req: any) {
    const custId = await this.customerIdForUser(+req.user.sub);
    if (!custId) return [];
    return this.db.query(
      `SELECT AddressId AS addressId, AddressType AS addressType, RecipientName AS recipientName,
              Phone AS phone, Line1 AS line1, Line2 AS line2, City AS city, State AS state,
              PostalCode AS postalCode, Country AS country, IsDefault AS isDefault
       FROM dbo.CustomerAddresses
       WHERE CustomerId = @custId
       ORDER BY IsDefault DESC, AddressId DESC`,
      { custId },
    );
  }

  @UseGuards(JwtGuard)
  @Post('addresses')
  async addAddress(@Req() req: any, @Body() b: any) {
    const custId = await this.customerIdForUser(+req.user.sub);
    if (!custId) throw new NotFoundException('User profile not found.');

    const recipientName = String(b?.recipientName || '').trim();
    const phone = String(b?.phone || '').trim() || null;
    const line1 = String(b?.line1 || '').trim();
    const line2 = String(b?.line2 || '').trim() || null;
    const city = String(b?.city || '').trim();
    const state = String(b?.state || '').trim() || null;
    const postalCode = String(b?.postalCode || '').trim() || null;
    const country = String(b?.country || 'UAE').trim() || 'UAE';
    const addressType = b?.addressType === 'Billing' ? 'Billing' : 'Shipping';
    const isDefault = b?.isDefault === true ? 1 : 0;

    if (!recipientName || !line1 || !city) {
      throw new BadRequestException('Recipient name, street/building address, and city are required.');
    }

    if (isDefault) {
      await this.db.query(`UPDATE dbo.CustomerAddresses SET IsDefault = 0 WHERE CustomerId = @custId`, { custId });
    }
    const existingCount = (await this.db.query(`SELECT COUNT(*) AS cnt FROM dbo.CustomerAddresses WHERE CustomerId = @custId`, { custId }))[0]?.cnt || 0;
    const makeDefault = isDefault || existingCount === 0 ? 1 : 0;

    const inserted = (await this.db.query(
      `INSERT INTO dbo.CustomerAddresses (CustomerId, AddressType, RecipientName, Phone, Line1, Line2, City, State, PostalCode, Country, IsDefault)
       OUTPUT INSERTED.AddressId AS addressId, INSERTED.AddressType AS addressType, INSERTED.RecipientName AS recipientName,
              INSERTED.Phone AS phone, INSERTED.Line1 AS line1, INSERTED.Line2 AS line2, INSERTED.City AS city,
              INSERTED.State AS state, INSERTED.PostalCode AS postalCode, INSERTED.Country AS country, INSERTED.IsDefault AS isDefault
       VALUES (@custId, @addressType, @recipientName, @phone, @line1, @line2, @city, @state, @postalCode, @country, @makeDefault)`,
      { custId, addressType, recipientName, phone, line1, line2, city, state, postalCode, country, makeDefault },
    ))[0];

    return { address: inserted, message: 'Delivery address added.' };
  }

  @UseGuards(JwtGuard)
  @Put('addresses/:id/default')
  async setDefaultAddress(@Req() req: any, @Param('id') idRaw: string) {
    const custId = await this.customerIdForUser(+req.user.sub);
    const id = +idRaw;
    if (!custId) throw new NotFoundException('Customer not found.');
    await this.db.query(`UPDATE dbo.CustomerAddresses SET IsDefault = 0 WHERE CustomerId = @custId`, { custId });
    await this.db.query(`UPDATE dbo.CustomerAddresses SET IsDefault = 1 WHERE AddressId = @id AND CustomerId = @custId`, { id, custId });
    return { message: 'Default address updated.' };
  }

  @UseGuards(JwtGuard)
  @Delete('addresses/:id')
  async deleteAddress(@Req() req: any, @Param('id') idRaw: string) {
    const custId = await this.customerIdForUser(+req.user.sub);
    const id = +idRaw;
    if (!custId) throw new NotFoundException('Customer not found.');
    await this.db.query(`DELETE FROM dbo.CustomerAddresses WHERE AddressId = @id AND CustomerId = @custId`, { id, custId });
    return { message: 'Address deleted.' };
  }

  private async ensureCustomer(userId: number, fullName: string, email: string, phone: string) {
    const emailKey = (email || `user-${userId}@euroclouderp.com`).trim().toLowerCase();
    await this.db.query(
      `IF OBJECT_ID('dbo.Customers', 'U') IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM dbo.Customers WHERE LOWER(Email) = @emailKey)
       BEGIN
         INSERT INTO dbo.Customers (CustomerCode, FullName, Email, Phone, Status)
         VALUES (@custCode, @name, @emailKey, @phone, 'Active')
       END`,
      { custCode: 'CUST-' + userId + randomInt(10, 99), name: fullName, emailKey, phone: phone || null },
    ).catch(() => {});
  }

  private async customerIdForUser(userId: number): Promise<number | null> {
    const u = (await this.db.query(`${USER_SQL} WHERE HUser_SysID = @id`, { id: userId }))[0];
    if (!u) return null;
    const emailKey = String(u.email || `${u.code}@euroclouderp.com`).trim().toLowerCase();
    await this.ensureCustomer(userId, u.name || u.code, emailKey, u.phone || '');
    const c = (await this.db.query(`SELECT TOP 1 CustomerId AS id FROM dbo.Customers WHERE LOWER(Email) = @emailKey`, { emailKey }).catch(() => []))[0];
    return c?.id || null;
  }
}
