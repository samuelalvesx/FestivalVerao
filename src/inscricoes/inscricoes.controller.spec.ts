import { Test, TestingModule } from '@nestjs/testing';
import { AuthenticatedUser } from '../users/strategies/user-jwt.strategy';
import { InscricoesController } from './inscricoes.controller';
import { InscricoesService } from './inscricoes.service';

describe('InscricoesController', () => {
  let controller: InscricoesController;

  const mockInscricoesService = {
    criarInscricao: jest.fn(),
    listarMinhasInscricoes: jest.fn(),
    buscarMinhaInscricaoPorId: jest.fn(),
    substituirIntegrante: jest.fn(),
    cancelarPorRepresentante: jest.fn(),
  };

  const user: AuthenticatedUser = {
    id: 'user-1',
    nomeCompleto: 'Carlos Eduardo',
    cpf: '52998224725',
    email: 'carlos@email.com',
    dataNascimento: new Date('1995-05-14T00:00:00.000Z'),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [InscricoesController],
      providers: [
        { provide: InscricoesService, useValue: mockInscricoesService },
      ],
    }).compile();

    controller = module.get<InscricoesController>(InscricoesController);
  });

  it('deve delegar criação de inscrição para InscricoesService', async () => {
    const dto = {
      categoriaId: 'cat-1',
      representanteNaEquipe: true,
      representanteTelefone: '(22) 99999-0000',
      aceiteTermosLgpd: true,
      integrantes: [],
    };
    const esperado = { id: 'insc-1', protocolo: 'FV2027-ABC234' };
    mockInscricoesService.criarInscricao.mockResolvedValueOnce(esperado);

    await expect(controller.criar(user, dto)).resolves.toEqual(esperado);
    expect(mockInscricoesService.criarInscricao).toHaveBeenCalledWith(user, dto);
  });

  it('deve delegar listagem e busca por id para InscricoesService', async () => {
    mockInscricoesService.listarMinhasInscricoes.mockResolvedValueOnce([]);
    mockInscricoesService.buscarMinhaInscricaoPorId.mockResolvedValueOnce({
      id: 'insc-1',
    });

    await expect(controller.listarMinhas(user)).resolves.toEqual([]);
    expect(mockInscricoesService.listarMinhasInscricoes).toHaveBeenCalledWith(
      'user-1',
    );

    await expect(controller.buscarMinhaPorId(user, 'insc-1')).resolves.toEqual({
      id: 'insc-1',
    });
    expect(
      mockInscricoesService.buscarMinhaInscricaoPorId,
    ).toHaveBeenCalledWith('user-1', 'insc-1');
  });

  it('deve delegar substituição de integrante e cancelamento para InscricoesService', async () => {
    const subDto = {
      nomeCompleto: 'Novo Atleta',
      cpf: '39053344705',
      dataNascimento: '2000-01-10',
      telefoneContato: '(22) 99999-1111',
      emailContato: 'novo@email.com',
      endereco: 'Rua A, 10 - Centro, Saquarema',
    };
    mockInscricoesService.substituirIntegrante.mockResolvedValueOnce({
      id: 'insc-1',
    });
    mockInscricoesService.cancelarPorRepresentante.mockResolvedValueOnce({
      id: 'insc-1',
      status: 'CANCELADA',
    });

    await expect(
      controller.substituirIntegrante(user, 'insc-1', 'int-2', subDto),
    ).resolves.toEqual({ id: 'insc-1' });
    expect(mockInscricoesService.substituirIntegrante).toHaveBeenCalledWith(
      user,
      'insc-1',
      'int-2',
      subDto,
    );

    await expect(
      controller.cancelar(user, 'insc-1', { motivo: 'Lesão' }),
    ).resolves.toEqual({ id: 'insc-1', status: 'CANCELADA' });
    expect(
      mockInscricoesService.cancelarPorRepresentante,
    ).toHaveBeenCalledWith('user-1', 'insc-1', { motivo: 'Lesão' });
  });
});
