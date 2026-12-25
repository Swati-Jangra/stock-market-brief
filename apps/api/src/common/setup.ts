import { ArgumentsHost, Catch, ExceptionFilter, HttpException, INestApplication, Logger, ValidationPipe } from '@nestjs/common';

// Every error has the same JSON shape; unexpected ones reveal no details.
@Catch()
class ErrorFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const known = error instanceof HttpException;
    const statusCode = known ? error.getStatus() : 500;
    const body = known ? error.getResponse() : null;
    const message = typeof body === 'object' && body ? (body as { message?: unknown }).message
      : body ?? 'Unexpected server error';
    if (!known) new Logger('Error').error(error instanceof Error ? error.name : 'unknown');
    host.switchToHttp().getResponse().status(statusCode).json({ statusCode, message });
  }
}

// Shared by main.ts and the tests, so tests exercise the real settings.
export function setup(app: INestApplication) {
  app.enableCors({ origin: process.env.WEB_ORIGIN ?? 'http://localhost:3000' });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalFilters(new ErrorFilter());
  app.enableShutdownHooks();
}
