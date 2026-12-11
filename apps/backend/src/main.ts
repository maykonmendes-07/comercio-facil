import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Cabeçalhos de segurança (Diretriz 17)
  app.use(helmet());

  // CORS estrito compatível com credentials: true
  const rawOrigins = process.env.CORS_ORIGINS || 'http://localhost:5173';
  const configuredOrigins = rawOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin && origin !== '*');
  const isProd = process.env.NODE_ENV === 'production';

  app.enableCors({
    origin: (requestOrigin, callback) => {
      // Permite requisições sem header Origin (ex: mobile, curl, healthcheck)
      if (!requestOrigin) {
        return callback(null, true);
      }

      if (
        configuredOrigins.includes(requestOrigin) ||
        (!isProd &&
          (requestOrigin === 'http://localhost:5173' ||
            requestOrigin === 'http://127.0.0.1:5173'))
      ) {
        return callback(null, true);
      }

      callback(null, false);
    },
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    allowedHeaders: 'Content-Type,Authorization,X-Requested-With,Accept',
    credentials: true,
  });

  // Validação e sanitização global com class-validator
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  const port = process.env.PORT || 3000;
  await app.listen(port);
  console.log(`[Comércio Fácil Backend] Servidor ativo na porta ${port}`);
}

bootstrap();
