import { Body, Controller, Get, Post, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { createHash, timingSafeEqual } from 'crypto';
import { DbService } from '../common/db.service';
import { JwtGuard } from '../common/jwt.guard';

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

const USER_SQL = `SELECT HUser_SysID AS id, HUser_Code AS code, HUser_Name AS name, HUser_Email AS email, HUser_Pasword_Enter AS pw FROM dbo.TblHUserHead`;
const profile = (r: any) => ({ id: r.id, email: r.email || r.code, fullName: r.name || r.code });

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

  @UseGuards(JwtGuard)
  @Get('me')
  async me(@Req() req: any) {
    const r = (await this.db.query(`${USER_SQL} WHERE HUser_SysID = @id`, { id: req.user.sub }))[0];
    if (!r) throw new UnauthorizedException('User not found');
    return profile(r);
  }
}
