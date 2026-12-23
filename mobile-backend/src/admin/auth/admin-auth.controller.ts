import { BadRequestException, Body, Controller, Get, HttpCode, Post, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { AdminDbService } from '../common/admin-db.service';
import { AdminJwtGuard, revokeAdminToken } from '../common/admin-jwt.guard';

@Controller('api/admin')
export class AdminAuthController {
  constructor(private adminDb: AdminDbService, private jwt: JwtService) {}

  @HttpCode(200)
  @Post('login')
  async login(@Body() body: { email?: string; password?: string }) {
    const email = String(body?.email || '').trim().toLowerCase();
    const password = String(body?.password || '');
    if (!email || !password) throw new BadRequestException('Email and password are required.');

    const res = await this.adminDb.query(
      `SELECT AdminUserId, FullName, Email, PasswordHash, Role, IsActive
       FROM dbo.AdminUsers WHERE LOWER(Email) = @email`,
      { email },
    );
    const admin = res.recordset[0];
    if (!admin || !admin.IsActive || !(await bcrypt.compare(password, admin.PasswordHash))) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    await this.adminDb.query(
      `UPDATE dbo.AdminUsers SET LastLoginAt = SYSUTCDATETIME(), UpdatedAt = SYSUTCDATETIME() WHERE AdminUserId = @id`,
      { id: admin.AdminUserId },
    );

    const token = await this.jwt.signAsync(
      { sub: admin.AdminUserId, email: admin.Email, role: admin.Role, tokenType: 'admin' },
      { expiresIn: process.env.ADMIN_JWT_EXPIRES_IN || '8h' },
    );

    return {
      token,
      admin: { id: admin.AdminUserId, fullName: admin.FullName, email: admin.Email, role: admin.Role },
    };
  }

  @UseGuards(AdminJwtGuard)
  @HttpCode(200)
  @Post('logout')
  logout(@Req() req: any) {
    revokeAdminToken(req.adminToken, this.jwt);
    return { message: 'Logged out successfully.' };
  }

  @UseGuards(AdminJwtGuard)
  @Get('profile')
  async profile(@Req() req: any) {
    const res = await this.adminDb.query(
      `SELECT AdminUserId AS id, FullName AS fullName, Email AS email, Role AS role, LastLoginAt AS lastLoginAt, CreatedAt AS createdAt
       FROM dbo.AdminUsers WHERE AdminUserId = @id`,
      { id: req.admin.id },
    );
    return res.recordset[0] || req.admin;
  }
}
