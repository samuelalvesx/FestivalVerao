import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { AdminRole } from '@prisma/client';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { resolveAdminJwtSecret } from '../admin-jwt.config';

export interface AdminJwtPayload {
  sub: string;
  email: string;
  role: AdminRole;
  type: 'ADMIN_USER';
}

export interface AuthenticatedAdmin {
  id: string;
  nome: string;
  email: string;
  role: AdminRole;
}

@Injectable()
export class AdminJwtStrategy extends PassportStrategy(Strategy, 'admin-jwt') {
  constructor(
    configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: resolveAdminJwtSecret(configService),
    });
  }

  async validate(payload: AdminJwtPayload): Promise<AuthenticatedAdmin> {
    if (!payload || payload.type !== 'ADMIN_USER' || !payload.sub) {
      throw new UnauthorizedException('Sessão administrativa inválida.');
    }

    const admin = await this.prisma.adminUser.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        nome: true,
        email: true,
        role: true,
        ativo: true,
      },
    });

    if (!admin || !admin.ativo) {
      throw new UnauthorizedException('Sessão administrativa inválida.');
    }

    return {
      id: admin.id,
      nome: admin.nome,
      email: admin.email,
      role: admin.role,
    };
  }
}
