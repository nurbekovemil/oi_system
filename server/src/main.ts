import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import * as cookieParser from 'cookie-parser';
import { Logger } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { LoggingService } from './logging/logging.service';

async function start() {
  const bootstrapLogger = new Logger('Bootstrap');
  let fileLogger: LoggingService | null = null;

  try {
    const PORT = process.env.PORT || 3000;
    const HOST = process.env.SERVER_HOST;
    const app = await NestFactory.create<NestExpressApplication>(AppModule);
    // Реальный IP клиента берём из X-Forwarded-For только если запрос пришёл
    // от доверенного прокси (nginx в docker-сети). Иначе заголовок игнорируется,
    // и подделать IP, чтобы обойти лимиты, нельзя.
    app.set(
      'trust proxy',
      process.env.TRUST_PROXY || 'loopback, linklocal, uniquelocal',
    );
    fileLogger = app.get(LoggingService);

    app.enableCors({
      origin: process.env.CLIENT_HOST,
      credentials: true,
    });
    app.use(cookieParser());
    // Не раскрываем, на чём работает сервер
    app.getHttpAdapter().getInstance().disable('x-powered-by');
    await app.listen(PORT, HOST);
    await fileLogger.log(`Server started on ${HOST} ${PORT}`, 'Bootstrap');
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unknown bootstrap error';
    const trace = error instanceof Error ? error.stack : undefined;

    bootstrapLogger.error(message, trace);
    const fallbackLogger = fileLogger ?? new LoggingService();
    await fallbackLogger.error(message, trace, 'Bootstrap');
  }
}

start();
