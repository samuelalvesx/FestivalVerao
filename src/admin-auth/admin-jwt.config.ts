import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export function resolveAdminJwtSecret(
  configService: ConfigService,
  logger?: Logger,
): string {
  const secret = (configService.get<string>('ADMIN_JWT_SECRET') || '').trim();
  const isProd = configService.get<string>('NODE_ENV') === 'production';

  if (secret.length >= 32) {
    return secret;
  }

  if (isProd) {
    throw new Error(
      'ADMIN_JWT_SECRET obrigatório com no mínimo 32 caracteres em produção.',
    );
  }

  const baseFallback =
    (configService.get<string>('JWT_SECRET') || '').trim() ||
    'dev-only-admin-jwt-secret-change-me-32chars';

  logger?.warn(
    'ADMIN_JWT_SECRET não configurado (ou < 32 chars). Usando fallback exclusivo de desenvolvimento distinto do User.',
  );

  return `${baseFallback}:admin`;
}

export function resolveBootstrapAdminEmail(configService: ConfigService): string {
  const rawEmail = (
    configService.get<string>('ADMIN_INITIAL_EMAIL') ||
    'admin@saquarema.rj.gov.br'
  )
    .trim()
    .toLowerCase();

  return rawEmail || 'admin@saquarema.rj.gov.br';
}
