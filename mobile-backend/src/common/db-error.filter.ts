import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common';

// Sends the real SQL Server message back to the app (and prints it) instead of a bare "500".
// Only when SHOW_DB_ERRORS=true in .env (use it while testing). Default = hidden, so SQL details never leave the server.
@Catch()
export class DbErrorFilter implements ExceptionFilter {
  catch(e: any, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse();
    if (e instanceof HttpException) return res.status(e.getStatus()).json(e.getResponse());
    console.error('ERROR:', e?.message || e);
    const show = process.env.SHOW_DB_ERRORS === 'true';
    res.status(500).json({ statusCode: 500, message: show ? String(e?.message || e) : 'Internal server error' });
  }
}
