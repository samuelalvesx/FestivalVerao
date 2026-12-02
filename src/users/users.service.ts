import {
  BadRequestException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { LoginAttemptService } from '../common/security/login-attempt.service';
import { calcularIdadeExataEmData } from '../common/utils/idade.util';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dtos/create-user.dto';
import { ForgotPasswordDto } from './dtos/forgot-password.dto';
import { LoginUserDto } from './dtos/login-user.dto';
import { ResetPasswordDto } from './dtos/reset-password.dto';
import {
  AuthenticatedUser,
  UserJwtPayload,
} from './strategies/user-jwt.strategy';

const BCRYPT_ROUNDS = 12;
const DUMMY_BCRYPT_HASH = bcrypt.hashSync(
  'dummy-timing-protection',
  BCRYPT_ROUNDS,
);
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

export interface AuthUserResponse {
  accessToken: string;
  user: AuthenticatedUser;
}

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly mailService: MailService,
    private readonly loginAttemptService: LoginAttemptService,
  ) {}

  async cadastrar(dto: CreateUserDto): Promise<AuthUserResponse> {
    const dataNascimento = this.parseDataNascimentoUtc(dto.dataNascimento);
    const idade = calcularIdadeExataEmData(dataNascimento, new Date());

    if (idade < 18) {
      throw new BadRequestException(
        'Apenas maiores de 18 anos podem criar conta de representante.',
      );
    }

    const email = dto.email.trim().toLowerCase();
    const existente = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existente) {
      // Tempo constante mesmo quando o e-mail já está cadastrado (anti-enumeração)
      await bcrypt.hash(dto.senha, BCRYPT_ROUNDS);
      throw new BadRequestException(
        'Não foi possível concluir o cadastro. Verifique os dados ou faça login.',
      );
    }

    const passwordHash = await bcrypt.hash(dto.senha, BCRYPT_ROUNDS);

    try {
      const user = await this.prisma.user.create({
        data: {
          nomeCompleto: dto.nomeCompleto.trim(),
          email,
          passwordHash,
          dataNascimento,
        },
        select: {
          id: true,
          nomeCompleto: true,
          email: true,
          dataNascimento: true,
        },
      });

      return this.montarAuthResponse(user);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new BadRequestException(
          'Não foi possível concluir o cadastro. Verifique os dados ou faça login.',
        );
      }
      throw error;
    }
  }

  async login(dto: LoginUserDto): Promise<AuthUserResponse> {
    const email = dto.email.trim().toLowerCase();
    const attemptKey = `user:${email}`;
    this.loginAttemptService.verificarBloqueio(attemptKey);

    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        nomeCompleto: true,
        email: true,
        dataNascimento: true,
        passwordHash: true,
        ativo: true,
      },
    });

    // Comparação sempre executada para evitar enumeração por tempo de resposta
    const senhaValida = await bcrypt.compare(
      dto.senha,
      user ? user.passwordHash : DUMMY_BCRYPT_HASH,
    );

    if (!user || !user.ativo || !senhaValida) {
      this.loginAttemptService.registrarFalha(attemptKey);
      throw new UnauthorizedException('E-mail ou senha inválidos.');
    }

    this.loginAttemptService.limparTentativas(attemptKey);
    return this.montarAuthResponse(user);
  }

  async buscarPerfil(userId: string): Promise<AuthenticatedUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        nomeCompleto: true,
        email: true,
        dataNascimento: true,
        ativo: true,
      },
    });

    if (!user || !user.ativo) {
      throw new UnauthorizedException('Sessão inválida.');
    }

    return this.serializarUsuario(user);
  }

  async solicitarRecuperacaoSenha(
    dto: ForgotPasswordDto,
  ): Promise<{ message: string }> {
    const mensagemPadrao = {
      message:
        'Se o e-mail estiver cadastrado, enviaremos as instruções para redefinir sua senha.',
    };

    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        nomeCompleto: true,
        ativo: true,
      },
    });

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto
      .createHash('sha256')
      .update(rawToken)
      .digest('hex');

    if (user && user.ativo) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          resetPasswordTokenHash: tokenHash,
          resetPasswordExpiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
        },
      });

      void Promise.resolve(
        this.mailService.enviarRecuperacaoSenha(
          user.email,
          user.nomeCompleto,
          rawToken,
        ),
      ).catch(() => {
        // SMTP indisponível nunca pode alterar status HTTP nem vazar token em logs
        this.logger.error(
          'Falha operacional ao enviar e-mail de recuperação de senha.',
        );
      });
    }

    return mensagemPadrao;
  }

  async redefinirSenha(dto: ResetPasswordDto): Promise<{ message: string }> {
    const tokenHash = crypto
      .createHash('sha256')
      .update(dto.token)
      .digest('hex');

    const user = await this.prisma.user.findFirst({
      where: {
        resetPasswordTokenHash: tokenHash,
        ativo: true,
        resetPasswordExpiresAt: {
          gt: new Date(),
        },
      },
      select: { id: true },
    });

    if (!user) {
      throw new BadRequestException(
        'Link de recuperação inválido ou expirado.',
      );
    }

    const passwordHash = await bcrypt.hash(dto.novaSenha, BCRYPT_ROUNDS);

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        resetPasswordTokenHash: null,
        resetPasswordExpiresAt: null,
      },
    });

    return { message: 'Senha redefinida com sucesso.' };
  }

  private montarAuthResponse(user: AuthenticatedUser): AuthUserResponse {
    const payload: UserJwtPayload = {
      sub: user.id,
      email: user.email,
      type: 'USER',
    };

    return {
      accessToken: this.jwtService.sign(payload),
      user: this.serializarUsuario(user),
    };
  }

  private serializarUsuario(user: AuthenticatedUser): AuthenticatedUser {
    return {
      id: user.id,
      nomeCompleto: user.nomeCompleto,
      email: user.email,
      dataNascimento: user.dataNascimento,
    };
  }

  private parseDataNascimentoUtc(isoDate: string): Date {
    const matchYmd = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
    if (!matchYmd) {
      throw new BadRequestException('Data de nascimento inválida.');
    }

    const ano = Number(matchYmd[1]);
    const mes = Number(matchYmd[2]);
    const dia = Number(matchYmd[3]);
    const dataUtc = new Date(Date.UTC(ano, mes - 1, dia));

    if (
      Number.isNaN(dataUtc.getTime()) ||
      dataUtc.getUTCFullYear() !== ano ||
      dataUtc.getUTCMonth() !== mes - 1 ||
      dataUtc.getUTCDate() !== dia ||
      dataUtc.getTime() > Date.now()
    ) {
      throw new BadRequestException('Data de nascimento inválida.');
    }

    return dataUtc;
  }
}
