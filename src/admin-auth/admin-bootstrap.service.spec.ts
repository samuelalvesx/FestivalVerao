import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { AdminRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AdminBootstrapService } from './admin-bootstrap.service';

describe('AdminBootstrapService', () => {
  const mockPrisma = {
    adminUser: {
      upsert: jest.fn(),
    },
  };

  let configValues: Record<string, string | undefined>;

  const mockConfigService = {
    get: jest.fn((key: string) => configValues[key]),
  };

  let service: AdminBootstrapService;

  beforeEach(async () => {
    jest.clearAllMocks();
    configValues = {};

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdminBootstrapService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<AdminBootstrapService>(AdminBootstrapService);
  });

  it('sincroniza o Admin Geral com role ADMIN e senha bcrypt quando configurado na .env', async () => {
    configValues = {
      ADMIN_INITIAL_EMAIL: '  Admin@Saquarema.RJ.gov.br ',
      ADMIN_INITIAL_PASSWORD: 'SenhaAdminSuperForte123',
      NODE_ENV: 'development',
    };
    mockPrisma.adminUser.upsert.mockResolvedValueOnce({});

    await service.onModuleInit();

    expect(mockPrisma.adminUser.upsert).toHaveBeenCalledTimes(1);
    const args = mockPrisma.adminUser.upsert.mock.calls[0][0];
    expect(args.where).toEqual({ email: 'admin@saquarema.rj.gov.br' });
    expect(args.update.role).toBe(AdminRole.ADMIN);
    expect(args.update.ativo).toBe(true);
    expect(
      await bcrypt.compare('SenhaAdminSuperForte123', args.update.passwordHash),
    ).toBe(true);
  });

  it('ignora com aviso em desenvolvimento e lança erro em produção quando senha inicial faltar', async () => {
    const warnSpy = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);

    configValues = { NODE_ENV: 'development', ADMIN_INITIAL_PASSWORD: '' };
    await expect(service.onModuleInit()).resolves.toBeUndefined();
    expect(mockPrisma.adminUser.upsert).not.toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalledTimes(1);

    warnSpy.mockRestore();

    configValues = { NODE_ENV: 'production', ADMIN_INITIAL_PASSWORD: '123' };
    await expect(service.onModuleInit()).rejects.toThrow(
      'ADMIN_INITIAL_PASSWORD obrigatório',
    );
  });
});
