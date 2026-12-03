import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AdminRole, Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { resolveBootstrapAdminEmail } from './admin-jwt.config';
import { AdminLoginDto } from './dtos/admin-login.dto';
import { CreateGestorDto } from './dtos/create-gestor.dto';
import { UpdateGestorDto } from './dtos/update-gestor.dto';
import {
  AdminJwtPayload,
  AuthenticatedAdmin,
} from './strategies/admin-jwt.strategy';

const BCRYPT_ROUNDS = 12;
const DUMMY_BCRYPT_HASH = bcrypt.hashSync(
  'dummy-admin-timing-protection',
  BCRYPT_ROUNDS,
);

export interface AuthAdminResponse {
  accessToken: string;
  admin: AuthenticatedAdmin;
}

export interface GestorResumoResponse {
  id: string;
  nome: string;
  email: string;
  role: AdminRole;
  ativo: boolean;
  createdAt: Date;
  updatedAt: Date;
  modalidadesCoordenadas: Array<{
    id: string;
    nome: string;
    slug: string;
  }>;
}

const GESTOR_SELECT = {
  id: true,
  nome: true,
  email: true,
  role: true,
  ativo: true,
  createdAt: true,
  updatedAt: true,
  modalidadesCoordenadas: {
    orderBy: { nome: 'asc' as const },
    select: {
      id: true,
      nome: true,
      slug: true,
    },
  },
};

@Injectable()
export class AdminAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async login(dto: AdminLoginDto): Promise<AuthAdminResponse> {
    const email = dto.email.trim().toLowerCase();
    const admin = await this.prisma.adminUser.findUnique({
      where: { email },
      select: {
        id: true,
        nome: true,
        email: true,
        role: true,
        passwordHash: true,
        ativo: true,
      },
    });

    // Comparação sempre executada para manter tempo constante contra enumeração
    const senhaValida = await bcrypt.compare(
      dto.senha,
      admin ? admin.passwordHash : DUMMY_BCRYPT_HASH,
    );

    if (!admin || !admin.ativo || !senhaValida) {
      throw new UnauthorizedException('E-mail ou senha inválidos.');
    }

    const payload: AdminJwtPayload = {
      sub: admin.id,
      email: admin.email,
      role: admin.role,
      type: 'ADMIN_USER',
    };

    return {
      accessToken: this.jwtService.sign(payload),
      admin: {
        id: admin.id,
        nome: admin.nome,
        email: admin.email,
        role: admin.role,
      },
    };
  }

  async buscarPerfil(adminId: string): Promise<AuthenticatedAdmin> {
    const admin = await this.prisma.adminUser.findUnique({
      where: { id: adminId },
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

  async criarGestor(dto: CreateGestorDto): Promise<GestorResumoResponse> {
    const nome = dto.nome.trim();
    if (nome.length < 3) {
      throw new BadRequestException('Nome deve ter pelo menos 3 caracteres.');
    }

    const email = dto.email.trim().toLowerCase();
    const existente = await this.prisma.adminUser.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existente) {
      throw new ConflictException(
        'Já existe um usuário administrativo cadastrado com este e-mail.',
      );
    }

    const passwordHash = await bcrypt.hash(dto.senha, BCRYPT_ROUNDS);

    try {
      return await this.prisma.adminUser.create({
        data: {
          nome,
          email,
          passwordHash,
          role: AdminRole.GESTOR_MODALIDADE,
          ativo: true,
        },
        select: GESTOR_SELECT,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Já existe um usuário administrativo cadastrado com este e-mail.',
        );
      }
      throw error;
    }
  }

  async listarGestores(): Promise<GestorResumoResponse[]> {
    return this.prisma.adminUser.findMany({
      where: { role: AdminRole.GESTOR_MODALIDADE },
      orderBy: { nome: 'asc' },
      select: GESTOR_SELECT,
    });
  }

  async atualizarGestor(
    id: string,
    dto: UpdateGestorDto,
  ): Promise<GestorResumoResponse> {
    const existente = await this.prisma.adminUser.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        role: true,
      },
    });

    if (!existente) {
      throw new NotFoundException('Gestor não encontrado.');
    }

    const bootstrapEmail = resolveBootstrapAdminEmail(this.configService);
    if (
      existente.email.toLowerCase() === bootstrapEmail ||
      existente.role === AdminRole.ADMIN
    ) {
      throw new ForbiddenException(
        'Não é permitido alterar ou desativar o Administrador Geral.',
      );
    }

    const data: Prisma.AdminUserUpdateInput = {};

    if (dto.nome !== undefined) {
      const nomeLimpo = dto.nome.trim();
      if (nomeLimpo.length < 3) {
        throw new BadRequestException('Nome deve ter pelo menos 3 caracteres.');
      }
      data.nome = nomeLimpo;
    }

    if (dto.ativo !== undefined) {
      data.ativo = dto.ativo;
    }

    if (dto.senha !== undefined) {
      data.passwordHash = await bcrypt.hash(dto.senha, BCRYPT_ROUNDS);
    }

    return this.prisma.adminUser.update({
      where: { id },
      data,
      select: GESTOR_SELECT,
    });
  }
}
