import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from './prisma/prisma.module';
import { HealthModule } from './modules/health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { ProductsModule } from './modules/products/products.module';
import { CashModule } from './modules/cash/cash.module';
import { SalesModule } from './modules/sales/sales.module';
import { ReceivablesModule } from './modules/receivables/receivables.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { TenantsModule } from './modules/tenants/tenants.module';
import { UsersModule } from './modules/users/users.module';
import { AuditModule } from './modules/audit/audit.module';
import { EventsModule } from './modules/events/events.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
    }),
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const secret = configService.get<string>('JWT_SECRET');
        const nodeEnv = configService.get<string>('NODE_ENV') || process.env.NODE_ENV;
        if (!secret) {
          if (nodeEnv === 'test') {
            return { secret: 'vitest-ephemeral-jwt-secret', signOptions: { expiresIn: '1d' } };
          }
          throw new Error(
            'JWT_SECRET não configurada. Defina uma chave secreta forte na variável de ambiente JWT_SECRET.',
          );
        }
        return {
          secret,
          signOptions: {
            expiresIn: configService.get<string>('JWT_EXPIRES_IN') || '1d',
          },
        };
      },
    }),
    PrismaModule,
    EventsModule,
    HealthModule,
    AuthModule,
    ProductsModule,
    CashModule,
    SalesModule,
    ReceivablesModule,
    DashboardModule,
    TenantsModule,
    UsersModule,
    AuditModule,
  ],
})
export class AppModule {}
