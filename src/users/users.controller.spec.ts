import { Test, TestingModule } from '@nestjs/testing';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

describe('UsersController', () => {
  let controller: UsersController;

  const mockUsersService = {
    cadastrar: jest.fn(),
    login: jest.fn(),
    buscarPerfil: jest.fn(),
    solicitarRecuperacaoSenha: jest.fn(),
    redefinirSenha: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [{ provide: UsersService, useValue: mockUsersService }],
    }).compile();

    controller = module.get<UsersController>(UsersController);
  });

  it('deve delegar cadastro para UsersService', async () => {
    const dto = {
      nomeCompleto: 'Carlos',
      cpf: '52998224725',
      email: 'carlos@email.com',
      dataNascimento: '1995-05-14',
      senha: 'SenhaForte123',
    };
    const expected = { accessToken: 'tok', user: { id: 'u1' } };
    mockUsersService.cadastrar.mockResolvedValueOnce(expected);

    await expect(controller.cadastrar(dto)).resolves.toEqual(expected);
    expect(mockUsersService.cadastrar).toHaveBeenCalledWith(dto);
  });

  it('deve delegar login para UsersService', async () => {
    const dto = { email: 'carlos@email.com', senha: 'SenhaForte123' };
    const expected = { accessToken: 'tok', user: { id: 'u1' } };
    mockUsersService.login.mockResolvedValueOnce(expected);

    await expect(controller.login(dto)).resolves.toEqual(expected);
    expect(mockUsersService.login).toHaveBeenCalledWith(dto);
  });

  it('deve delegar perfil (/me) para UsersService usando id do usuário logado', async () => {
    const currentUser = {
      id: 'u1',
      nomeCompleto: 'Carlos',
      cpf: '52998224725',
      email: 'carlos@email.com',
      dataNascimento: new Date('1995-05-14T00:00:00.000Z'),
    };
    mockUsersService.buscarPerfil.mockResolvedValueOnce(currentUser);

    await expect(controller.perfil(currentUser)).resolves.toEqual(currentUser);
    expect(mockUsersService.buscarPerfil).toHaveBeenCalledWith('u1');
  });

  it('deve delegar esqueci-senha e redefinir-senha para UsersService', async () => {
    mockUsersService.solicitarRecuperacaoSenha.mockResolvedValueOnce({
      message: 'ok',
    });
    mockUsersService.redefinirSenha.mockResolvedValueOnce({
      message: 'redefinida',
    });

    await expect(
      controller.esqueciSenha({ email: 'carlos@email.com' }),
    ).resolves.toEqual({ message: 'ok' });

    await expect(
      controller.redefinirSenha({ token: 'x'.repeat(64), novaSenha: 'NovaSenha123' }),
    ).resolves.toEqual({ message: 'redefinida' });
  });
});
