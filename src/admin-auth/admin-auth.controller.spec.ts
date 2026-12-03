import { Test, TestingModule } from '@nestjs/testing';
import { AdminRole } from '@prisma/client';
import { AdminAuthController } from './admin-auth.controller';
import { AdminAuthService } from './admin-auth.service';
import { AuthenticatedAdmin } from './strategies/admin-jwt.strategy';

describe('AdminAuthController', () => {
  let controller: AdminAuthController;

  const mockAdminAuthService = {
    login: jest.fn(),
    buscarPerfil: jest.fn(),
    criarGestor: jest.fn(),
    listarGestores: jest.fn(),
    atualizarGestor: jest.fn(),
  };

  const adminLogado: AuthenticatedAdmin = {
    id: 'admin-1',
    nome: 'Administrador Geral',
    email: 'admin@saquarema.rj.gov.br',
    role: AdminRole.ADMIN,
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AdminAuthController],
      providers: [
        { provide: AdminAuthService, useValue: mockAdminAuthService },
      ],
    }).compile();

    controller = module.get<AdminAuthController>(AdminAuthController);
  });

  it('delega login e /me para AdminAuthService', async () => {
    const loginDto = {
      email: 'admin@saquarema.rj.gov.br',
      senha: 'change-me-123456',
    };
    mockAdminAuthService.login.mockResolvedValueOnce({
      accessToken: 'tok',
      admin: adminLogado,
    });
    mockAdminAuthService.buscarPerfil.mockResolvedValueOnce(adminLogado);

    await expect(controller.login(loginDto)).resolves.toEqual({
      accessToken: 'tok',
      admin: adminLogado,
    });
    expect(mockAdminAuthService.login).toHaveBeenCalledWith(loginDto);

    await expect(controller.perfil(adminLogado)).resolves.toEqual(adminLogado);
    expect(mockAdminAuthService.buscarPerfil).toHaveBeenCalledWith('admin-1');
  });

  it('delega criação, listagem e atualização de gestores para AdminAuthService', async () => {
    const createDto = {
      nome: 'Gestor Surf',
      email: 'surf@saquarema.rj.gov.br',
      senha: 'GestorForte123',
    };
    mockAdminAuthService.criarGestor.mockResolvedValueOnce({ id: 'g1' });
    mockAdminAuthService.listarGestores.mockResolvedValueOnce([{ id: 'g1' }]);
    mockAdminAuthService.atualizarGestor.mockResolvedValueOnce({
      id: 'g1',
      ativo: false,
    });

    await expect(controller.criarGestor(createDto)).resolves.toEqual({
      id: 'g1',
    });
    expect(mockAdminAuthService.criarGestor).toHaveBeenCalledWith(createDto);

    await expect(controller.listarGestores()).resolves.toEqual([{ id: 'g1' }]);
    expect(mockAdminAuthService.listarGestores).toHaveBeenCalledTimes(1);

    await expect(
      controller.atualizarGestor('g1', { ativo: false }),
    ).resolves.toEqual({ id: 'g1', ativo: false });
    expect(mockAdminAuthService.atualizarGestor).toHaveBeenCalledWith('g1', {
      ativo: false,
    });
  });
});
