import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AdminRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { resolveBootstrapAdminEmail } from './admin-jwt.config';

const BCRYPT_ROUNDS = 12;

@Injectable()
export class AdminBootstrapService implements OnModuleInit {
  private readonly logger = new Logger(AdminBootstrapService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    const email = resolveBootstrapAdminEmail(this.configService);
    const rawPassword =
      this.configService.get<string>('ADMIN_INITIAL_PASSWORD') || '';
    const isProd = this.configService.get<string>('NODE_ENV') === 'production';

    if (rawPassword.length < 8) {
      if (isProd) {
        throw new Error(
          'ADMIN_INITIAL_PASSWORD obrigatório com no mínimo 8 caracteres em produção.',
        );
      }

      this.logger.warn(
        'ADMIN_INITIAL_PASSWORD ausente ou menor que 8 caracteres — sincronização automática do Admin Geral ignorada em desenvolvimento.',
      );
      return;
    }

    const passwordHash = await bcrypt.hash(rawPassword, BCRYPT_ROUNDS);

    await this.prisma.adminUser.upsert({
      where: { email },
      update: {
        passwordHash,
        role: AdminRole.ADMIN,
        ativo: true,
      },
      create: {
        nome: 'Administrador Festival de Verão',
        email,
        passwordHash,
        role: AdminRole.ADMIN,
        ativo: true,
      },
    });
  }
}
