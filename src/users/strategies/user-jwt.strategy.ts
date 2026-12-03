import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { resolveUserJwtSecret } from '../user-jwt.config';

export interface UserJwtPayload {
  sub: string;
  email: string;
  type: 'USER';
}

export interface AuthenticatedUser {
  id: string;
  nomeCompleto: string;
  cpf: string;
  email: string;
  dataNascimento: Date;
}

@Injectable()
export class UserJwtStrategy extends PassportStrategy(Strategy, 'user-jwt') {
  constructor(
    configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: resolveUserJwtSecret(configService),
    });
  }

  async validate(payload: UserJwtPayload): Promise<AuthenticatedUser> {
    if (!payload || payload.type !== 'USER' || !payload.sub) {
      throw new UnauthorizedException('Sessão inválida.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        nomeCompleto: true,
        cpf: true,
        email: true,
        dataNascimento: true,
        ativo: true,
      },
    });

    if (!user || !user.ativo) {
      throw new UnauthorizedException('Sessão inválida.');
    }

    return {
      id: user.id,
      nomeCompleto: user.nomeCompleto,
      cpf: user.cpf,
      email: user.email,
      dataNascimento: user.dataNascimento,
    };
  }
}
