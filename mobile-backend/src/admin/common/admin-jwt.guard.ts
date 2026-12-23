import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AdminDbService } from './admin-db.service';

const revokedTokens = new Map<string, number>();

export function revokeAdminToken(token: string, jwt: JwtService) {
  const now = Date.now();
  for (const [k, exp] of revokedTokens.entries()) {
    if (exp <= now) revokedTokens.delete(k);
  }
  try {
    const decoded: any = jwt.decode(token);
    const expMs = decoded?.exp ? decoded.exp * 1000 : now + 8 * 3600 * 1000;
    revokedTokens.set(token, expMs);
  } catch {}
}

@Injectable()
export class AdminJwtGuard implements CanActivate {
  constructor(private jwt: JwtService, private adminDb: AdminDbService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const auth = String(req.headers.authorization || '');
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (!token) throw new UnauthorizedException('Admin authentication token is required.');
    if (revokedTokens.has(token)) throw new UnauthorizedException('Session has been logged out.');

    let payload: any;
    try {
      payload = await this.jwt.verifyAsync(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired admin session.');
    }

    if (payload?.tokenType !== 'admin') {
      throw new UnauthorizedException('Admin privileges are required.');
    }

    const res = await this.adminDb.query(
      `SELECT AdminUserId, FullName, Email, Role, IsActive FROM dbo.AdminUsers WHERE AdminUserId = @id`,
      { id: payload.sub },
    );
    const admin = res.recordset[0];
    if (!admin || !admin.IsActive) {
      throw new UnauthorizedException('Admin account is inactive or not found.');
    }

    req.admin = { id: admin.AdminUserId, fullName: admin.FullName, email: admin.Email, role: admin.Role };
    req.adminToken = token;
    return true;
  }
}
