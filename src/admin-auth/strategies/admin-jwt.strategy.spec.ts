import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { AdminRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AdminJwtPayload, AdminJwtStrategy } from './admin-jwt.strategy';

describe('AdminJwtStrategy', () => {
  let strategy: AdminJwtStrategy;

  const mockPrisma = {
    adminUser: {
      findUnique: jest.fn(),
    },
  };

  const mockConfigService = {
    get: jest.fn((key: string) => {
      if (key === 'ADMIN_JWT_SECRET') {
        return 'segredo_admin_teste_com_mais_de_32_caracteres_ok';
      }
      return undefined;
    }),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdminJwtStrategy,
        { provide: ConfigService, useValue: mockConfigService },
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    strategy = module.get<AdminJwtStrategy>(AdminJwtStrategy);
  });

  it('aceita payload ADMIN_USER válido e retorna role atual do banco', async () => {
    mockPrisma.adminUser.findUnique.mockResolvedValueOnce({
      id: 'admin-1',
      nome: 'Administrador Geral',
      email: 'admin@saquarema.rj.gov.br',
      role: AdminRole.ADMIN,
      ativo: true,
    });

    await expect(
      strategy.validate({
        sub: 'admin-1',
        email: 'admin@saquarema.rj.gov.br',
        role: AdminRole.ADMIN,
        type: 'ADMIN_USER',
      }),
    ).resolves.toEqual({
      id: 'admin-1',
      nome: 'Administrador Geral',
      email: 'admin@saquarema.rj.gov.br',
      role: AdminRole.ADMIN,
    });
  });

  it('rejeita token do contexto USER antes mesmo de consultar admin_users', async () => {
    await expect(
      strategy.validate({
        sub: 'user-1',
        email: 'samuel@email.com',
        role: AdminRole.ADMIN,
        type: 'USER',
      } as unknown as AdminJwtPayload),
    ).rejects.toThrow(UnauthorizedException);

    expect(mockPrisma.adminUser.findUnique).not.toHaveBeenCalled();
  });

  it('rejeita quando admin não existir ou estiver inativo', async () => {
    mockPrisma.adminUser.findUnique.mockResolvedValueOnce(null);
    await expect(
      strategy.validate({
        sub: 'gestor-1',
        email: 'g@saq.gov.br',
        role: AdminRole.GESTOR_MODALIDADE,
        type: 'ADMIN_USER',
      }),
    ).rejects.toThrow(UnauthorizedException);

    mockPrisma.adminUser.findUnique.mockResolvedValueOnce({
      id: 'gestor-2',
      nome: 'Gestor Inativo',
      email: 'g@saq.gov.br',
      role: AdminRole.GESTOR_MODALIDADE,
      ativo: false,
    });
    await expect(
      strategy.validate({
        sub: 'gestor-2',
        email: 'g@saq.gov.br',
        role: AdminRole.GESTOR_MODALIDADE,
        type: 'ADMIN_USER',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });
});
