import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { InscricaoStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ModalidadesService } from './modalidades.service';

describe('ModalidadesService', () => {
  let service: ModalidadesService;
  const mockPrisma = {
    modalidade: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ModalidadesService,
        {
          provide: PrismaService,
          useValue: mockPrisma,
        },
      ],
    }).compile();

    service = module.get<ModalidadesService>(ModalidadesService);
  });

  it('deve calcular vagas, fila de espera e modoMenorPadrao e omitir contato/coordenador na vitrine pública', async () => {
    mockPrisma.modalidade.findMany.mockResolvedValueOnce([
      {
        id: 'mod-1',
        nome: 'Vôlei de Praia',
        slug: 'volei-de-praia',
        descricao: null,
        local: 'Praia de Itaúna',
        dataResumo: '24/01',
        horarioResumo: '08:00h',
        categorias: [
          {
            id: 'cat-1',
            nome: 'Dupla Escolinha (8 a 15 anos)',
            slug: 'volei-dupla-escolinha',
            tamanhoEquipe: 2,
            limiteVagas: 4,
            idadeMinima: 8,
            idadeMaxima: 15,
            exigeDeclaracaoCategoria: true,
            dataHoraInicio: null,
            inscricoesInicio: null,
            inscricoesFim: null,
            inscricoesAbertas: true,
            inscricoes: [
              { status: InscricaoStatus.PENDENTE_DOCUMENTOS },
              { status: InscricaoStatus.PENDENTE_ANALISE },
              { status: InscricaoStatus.CONFIRMADA },
            ],
          },
          {
            id: 'cat-2',
            nome: 'Dupla Master 40+',
            slug: 'volei-master-40',
            tamanhoEquipe: 2,
            limiteVagas: 2,
            idadeMinima: 40,
            idadeMaxima: null,
            exigeDeclaracaoCategoria: true,
            dataHoraInicio: null,
            inscricoesInicio: null,
            inscricoesFim: null,
            inscricoesAbertas: true,
            inscricoes: [
              { status: InscricaoStatus.CONFIRMADA },
              { status: InscricaoStatus.PENDENTE_CORRECAO },
              { status: InscricaoStatus.LISTA_DE_ESPERA },
              { status: InscricaoStatus.LISTA_DE_ESPERA },
            ],
          },
        ],
      },
    ]);

    const result = await service.listarPublicas();

    expect(result).toHaveLength(1);
    const modalidadePublica = result[0] as unknown as Record<string, unknown>;
    expect(modalidadePublica.contatoNome).toBeUndefined();
    expect(modalidadePublica.contatoWhatsapp).toBeUndefined();
    expect(modalidadePublica.coordenadorId).toBeUndefined();

    const [catEscolinha, catMaster] = result[0].categorias;

    expect(catEscolinha.vagasOcupadas).toBe(3);
    expect(catEscolinha.vagasDisponiveis).toBe(1);
    expect(catEscolinha.totalListaEspera).toBe(0);
    expect(catEscolinha.entraEmListaDeEspera).toBe(false);
    expect(catEscolinha.modoMenorPadrao).toBe(true);
    expect(catEscolinha.exigeDeclaracaoCategoria).toBe(true);

    expect(catMaster.vagasOcupadas).toBe(2);
    expect(catMaster.vagasDisponiveis).toBe(0);
    expect(catMaster.totalListaEspera).toBe(2);
    expect(catMaster.entraEmListaDeEspera).toBe(true);
    expect(catMaster.modoMenorPadrao).toBe(false);
    expect(catMaster.exigeDeclaracaoCategoria).toBe(true);
  });

  it('deve fechar inscrições automaticamente quando inscricoesFim já passou', async () => {
    mockPrisma.modalidade.findFirst.mockResolvedValueOnce({
      id: 'mod-2',
      nome: 'Futmesa',
      slug: 'futmesa',
      descricao: null,
      local: 'Praia de Itaúna',
      dataResumo: '10/01',
      horarioResumo: '10:00h',
      categorias: [
        {
          id: 'cat-expired',
          nome: 'Individual Masculino',
          slug: 'futmesa-ind',
          tamanhoEquipe: 1,
          limiteVagas: 1,
          idadeMinima: null,
          idadeMaxima: null,
          exigeDeclaracaoCategoria: true,
          dataHoraInicio: null,
          inscricoesInicio: null,
          inscricoesFim: new Date('2020-01-01T00:00:00.000Z'),
          inscricoesAbertas: true,
          inscricoes: [{ status: InscricaoStatus.CONFIRMADA }],
        },
      ],
    });

    const result = await service.buscarPublicaPorSlug('futmesa');
    const [cat] = result.categorias;

    expect((result as unknown as Record<string, unknown>).contatoNome).toBeUndefined();
    expect((result as unknown as Record<string, unknown>).contatoWhatsapp).toBeUndefined();
    expect(cat.inscricoesAbertas).toBe(false);
    expect(cat.entraEmListaDeEspera).toBe(false);
  });

  it('deve lançar NotFoundException quando o slug não existir ou a modalidade estiver inativa', async () => {
    mockPrisma.modalidade.findFirst.mockResolvedValueOnce(null);

    await expect(
      service.buscarPublicaPorSlug('modalidade-inexistente'),
    ).rejects.toThrow(NotFoundException);
  });
});
