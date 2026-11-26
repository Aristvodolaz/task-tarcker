import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { loadEnv } from './config/env';

export async function createApp() {
  const env = loadEnv();
  const app = await NestFactory.create(AppModule, { bodyParser: true });
  app.enableCors({ origin: env.CORS_ORIGIN.split(','), credentials: false });
  app.setGlobalPrefix('api', { exclude: ['health'] });
  return { app, env };
}

async function bootstrap() {
  const { app, env } = await createApp();
  await app.listen(env.PORT);
  console.log(`API listening on http://localhost:${env.PORT}`);
}

if (require.main === module) {
  bootstrap().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
