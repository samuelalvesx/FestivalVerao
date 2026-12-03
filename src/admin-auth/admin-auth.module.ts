import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AdminAuthController } from './admin-auth.controller';
import { AdminAuthService } from './admin-auth.service';
import { AdminBootstrapService } from './admin-bootstrap.service';
import { resolveAdminJwtSecret } from './admin-jwt.config';
import { AdminJwtGuard } from './guards/admin-jwt.guard';
import { AdminRolesGuard } from './guards/admin-roles.guard';
import { AdminJwtStrategy } from './strategies/admin-jwt.strategy';

@Module({
  imports: [
    PassportModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const logger = new Logger(AdminAuthModule.name);
        return {
          secret: resolveAdminJwtSecret(configService, logger),
          signOptions: {
            expiresIn: (configService.get<string>('ADMIN_JWT_EXPIRES_IN') ||
              '8h') as never,
          },
        };
      },
    }),
  ],
  controllers: [AdminAuthController],
  providers: [
    AdminAuthService,
    AdminBootstrapService,
    AdminJwtStrategy,
    AdminJwtGuard,
    AdminRolesGuard,
  ],
  exports: [AdminAuthService, AdminJwtGuard, AdminRolesGuard],
})
export class AdminAuthModule {}
