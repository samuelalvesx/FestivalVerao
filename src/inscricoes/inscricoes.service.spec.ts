import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DocumentoStatus,
  DocumentoTipo,
  InscricaoStatus,
  PresencaStatus,
} from '@prisma/client';
import { Test, TestingModule } from '@nestjs/testing';
import { StorageService } from '../common/storage/storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedUser } from '../users/strategies/user-jwt.strategy';
import { FilaEsperaService } from './fila-espera.service';
import { InscricoesService } from './inscricoes.service';

describe('InscricoesService', () => {
  let service: InscricoesService;

  const CPF_REP = '52998224725';
  const CPF_ATLETA_2 = '39053344705';
  const CPF_ATLETA_3 = '11144477735';
  const CPF_ATLETA_4 = '12345678909';
  const CPF_RESP = '00000000191';
  const ENDERECO_PADRAO = 'Rua das Flores, 120 - Centro, Saquarema';

  const userRep: AuthenticatedUser = {
    id: 'user-1',
    nomeCompleto: 'Carlos Eduardo',
    cpf: CPF_REP,
    email: 'carlos@email.com',
    dataNascimento: new Date('1995-05-14T00:00:00.000Z'),
  };

  const criarCategoriaBase = (overrides: Record<string, unknown> = {}) => ({
    id: 'cat-1',
    modalidadeId: 'mod-1',
    nome: 'Dupla Mista',
    slug: 'volei-dupla-mista',
    tamanhoEquipe: 2,
    limiteVagas: 16,
    idadeMinima: null,
    idadeMaxima: null,
    exigeDeclaracaoCategoria: true,
    dataHoraInicio: new Date('2027-01-20T10:00:00.000Z'),
    inscricoesInicio: new Date('2026-11-01T00:00:00.000Z'),
    inscricoesFim: new Date('2027-12-31T23:59:59.000Z'),
    inscricoesAbertas: true,
    modalidade: {
      id: 'mod-1',
      nome: 'Vôlei de Praia',
      slug: 'volei-de-praia',
      local: 'Praia de Itaúna',
      dataResumo: '20/01/2027',
      horarioResumo: '08:00',
      ativa: true,
    },
    ...overrides,
  });

  const criarTxMock = () => ({
    $queryRaw: jest.fn().mockResolvedValue([{ id: 'lock' }]),
    categoria: {
      findUnique: jest.fn(),
    },
    integranteInscricao: {
      findFirst: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockResolvedValue({}),
    },
    inscricao: {
      count: jest.fn().mockResolvedValue(0),
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: 'insc-1' }),
      update: jest.fn().mockResolvedValue({}),
    },
    documentoInscricao: {
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
  });

  let txMock: ReturnType<typeof criarTxMock>;

  const prismaMock = {
    categoria: {
      findUnique: jest.fn(),
    },
    inscricao: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
    $transaction: jest.fn((cb: (tx: typeof txMock) => Promise<unknown>) =>
      cb(txMock),
    ),
  };

  const storageServiceMock = {
    excluirArquivos: jest.fn().mockResolvedValue(undefined),
  };

  const filaEsperaServiceMock = {
    promoverProximos: jest.fn().mockResolvedValue([]),
  };

  const configServiceMock = {
    get: jest.fn((key: string) =>
      key === 'FESTIVAL_EDITION_YEAR' ? '2027' : undefined,
    ),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    txMock = criarTxMock();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InscricoesService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: ConfigService, useValue: configServiceMock },
        { provide: StorageService, useValue: storageServiceMock },
        { provide: FilaEsperaService, useValue: filaEsperaServiceMock },
      ],
    }).compile();

    service = module.get<InscricoesService>(InscricoesService);
  });

  const montarDetalheDb = (overrides: Record<string, unknown> = {}) => ({
    id: 'insc-1',
    protocolo: 'FV2027-ABC234',
    userId: 'user-1',
    categoriaId: 'cat-1',
    representanteNaEquipe: true,
    representanteCpf: CPF_REP,
    representanteTelefone: '(22) 99999-0000',
    nomeEquipe: null,
    status: InscricaoStatus.PENDENTE_DOCUMENTOS,
    motivoCancelamento: null,
    canceladaEm: null,
    presencaDia: PresencaStatus.PENDENTE,
    aceiteTermosLgpd: true,
    createdAt: new Date('2026-12-01T12:00:00.000Z'),
    updatedAt: new Date('2026-12-01T12:00:00.000Z'),
    categoria: criarCategoriaBase(),
    integrantes: [
      {
        id: 'int-1',
        ordem: 1,
        nomeCompleto: 'Carlos Eduardo',
        cpf: CPF_REP,
        dataNascimento: new Date('1995-05-14T00:00:00.000Z'),
        telefoneContato: '(22) 99999-0000',
        emailContato: 'carlos@email.com',
        endereco: ENDERECO_PADRAO,
        isMenorIdade: false,
        responsavelNome: null,
        responsavelCpf: null,
      },
      {
        id: 'int-2',
        ordem: 2,
        nomeCompleto: 'Ana Souza',
        cpf: CPF_ATLETA_2,
        dataNascimento: new Date('2000-02-10T00:00:00.000Z'),
        telefoneContato: '(22) 99999-1111',
        emailContato: 'ana@email.com',
        endereco: 'Av. Litorânea, 50 - Itaúna, Saquarema',
        isMenorIdade: false,
        responsavelNome: null,
        responsavelCpf: null,
      },
    ],
    documentos: [],
    ...overrides,
  });

  it('cria inscrição puxando CPF da sessão, persistindo endereço e exigindo DECLARACAO_CATEGORIA por atleta', async () => {
    prismaMock.categoria.findUnique.mockResolvedValueOnce({
      id: 'cat-1',
      modalidadeId: 'mod-1',
    });
    txMock.categoria.findUnique.mockResolvedValueOnce(criarCategoriaBase());
    txMock.inscricao.count.mockResolvedValueOnce(5);
    prismaMock.inscricao.findUnique.mockResolvedValueOnce(montarDetalheDb());

    const result = await service.criarInscricao(userRep, {
      categoriaId: 'cat-1',
      representanteNaEquipe: true,
      representanteTelefone: '(22) 99999-0000',
      aceiteTermosLgpd: true,
      integrantes: [
        {
          nomeCompleto: 'Carlos Eduardo',
          cpf: CPF_REP,
          dataNascimento: '1995-05-14',
          telefoneContato: '(22) 99999-0000',
          emailContato: 'carlos@email.com',
          endereco: `  ${ENDERECO_PADRAO}  `,
        },
        {
          nomeCompleto: 'Ana Souza',
          cpf: CPF_ATLETA_2,
          dataNascimento: '2000-02-10',
          telefoneContato: '(22) 99999-1111',
          emailContato: 'ana@email.com',
          endereco: 'Av. Litorânea, 50 - Itaúna, Saquarema',
        },
      ],
    });

    expect(txMock.$queryRaw).toHaveBeenCalledTimes(2);
    const primeiraSql = (
      txMock.$queryRaw.mock.calls[0][0] as TemplateStringsArray
    ).join('');
    const segundaSql = (
      txMock.$queryRaw.mock.calls[1][0] as TemplateStringsArray
    ).join('');
    expect(primeiraSql).toContain('FROM modalidades');
    expect(segundaSql).toContain('FROM categorias');

    expect(txMock.inscricao.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: InscricaoStatus.PENDENTE_DOCUMENTOS,
          representanteCpf: CPF_REP,
          integrantes: {
            create: expect.arrayContaining([
              expect.objectContaining({
                endereco: ENDERECO_PADRAO,
              }),
            ]),
          },
        }),
      }),
    );
    expect(result.status).toBe(InscricaoStatus.PENDENTE_DOCUMENTOS);
    expect(result.posicaoFilaEspera).toBeNull();
    expect(result.integrantes[0].endereco).toBe(ENDERECO_PADRAO);
    expect(result.requisitosDocumentais).toHaveLength(6);
    expect(
      result.requisitosDocumentais.filter(
        (r) => r.tipo === DocumentoTipo.DECLARACAO_CATEGORIA,
      ),
    ).toHaveLength(2);
  });

  it('envia inscrição para LISTA_DE_ESPERA quando categoria está lotada e calcula posição dinâmica', async () => {
    prismaMock.categoria.findUnique.mockResolvedValueOnce({
      id: 'cat-1',
      modalidadeId: 'mod-1',
    });
    txMock.categoria.findUnique.mockResolvedValueOnce(
      criarCategoriaBase({ limiteVagas: 2 }),
    );
    txMock.inscricao.count.mockResolvedValueOnce(2);
    prismaMock.inscricao.findUnique.mockResolvedValueOnce(
      montarDetalheDb({ status: InscricaoStatus.LISTA_DE_ESPERA }),
    );
    prismaMock.inscricao.count.mockResolvedValueOnce(3);

    const result = await service.criarInscricao(userRep, {
      categoriaId: 'cat-1',
      representanteNaEquipe: true,
      representanteTelefone: '(22) 99999-0000',
      aceiteTermosLgpd: true,
      integrantes: [
        {
          nomeCompleto: 'Carlos Eduardo',
          cpf: CPF_REP,
          dataNascimento: '1995-05-14',
          telefoneContato: '(22) 99999-0000',
          emailContato: 'carlos@email.com',
          endereco: ENDERECO_PADRAO,
        },
        {
          nomeCompleto: 'Ana Souza',
          cpf: CPF_ATLETA_2,
          dataNascimento: '2000-02-10',
          telefoneContato: '(22) 99999-1111',
          emailContato: 'ana@email.com',
          endereco: 'Rua B, 40 - Bacaxá',
        },
      ],
    });

    expect(txMock.inscricao.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: InscricaoStatus.LISTA_DE_ESPERA,
        }),
      }),
    );
    expect(result.posicaoFilaEspera).toBe(3);
  });

  it('bloqueia quando modalidade está inativa, falta nomeEquipe em quarteto ou endereço contém só espaços', async () => {
    prismaMock.categoria.findUnique.mockResolvedValue({
      id: 'cat-1',
      modalidadeId: 'mod-1',
    });

    txMock.categoria.findUnique.mockResolvedValueOnce(
      criarCategoriaBase({
        modalidade: { id: 'mod-1', ativa: false },
      }),
    );

    await expect(
      service.criarInscricao(userRep, {
        categoriaId: 'cat-1',
        representanteNaEquipe: true,
        representanteTelefone: '(22) 99999-0000',
        aceiteTermosLgpd: true,
        integrantes: [
          {
            nomeCompleto: 'Carlos',
            cpf: CPF_REP,
            dataNascimento: '1995-05-14',
            telefoneContato: '(22) 99999-0000',
            emailContato: 'carlos@email.com',
            endereco: ENDERECO_PADRAO,
          },
        ],
      }),
    ).rejects.toThrow(BadRequestException);

    txMock.categoria.findUnique.mockResolvedValueOnce(
      criarCategoriaBase({ tamanhoEquipe: 4 }),
    );

    await expect(
      service.criarInscricao(userRep, {
        categoriaId: 'cat-1',
        representanteNaEquipe: true,
        representanteTelefone: '(22) 99999-0000',
        aceiteTermosLgpd: true,
        integrantes: [
          {
            nomeCompleto: 'Carlos',
            cpf: CPF_REP,
            dataNascimento: '1995-05-14',
            telefoneContato: '(22) 99999-0000',
            emailContato: 'carlos@email.com',
            endereco: ENDERECO_PADRAO,
          },
          {
            nomeCompleto: 'Atleta 2',
            cpf: CPF_ATLETA_2,
            dataNascimento: '2000-01-01',
            telefoneContato: '(22) 99999-0001',
            emailContato: 'a2@email.com',
            endereco: ENDERECO_PADRAO,
          },
          {
            nomeCompleto: 'Atleta 3',
            cpf: CPF_ATLETA_3,
            dataNascimento: '2000-01-02',
            telefoneContato: '(22) 99999-0002',
            emailContato: 'a3@email.com',
            endereco: ENDERECO_PADRAO,
          },
          {
            nomeCompleto: 'Atleta 4',
            cpf: CPF_ATLETA_4,
            dataNascimento: '2000-01-03',
            telefoneContato: '(22) 99999-0003',
            emailContato: 'a4@email.com',
            endereco: ENDERECO_PADRAO,
          },
        ],
      }),
    ).rejects.toThrow('Nome da equipe é obrigatório');

    txMock.categoria.findUnique.mockResolvedValueOnce(
      criarCategoriaBase({ tamanhoEquipe: 1 }),
    );

    await expect(
      service.criarInscricao(userRep, {
        categoriaId: 'cat-1',
        representanteNaEquipe: true,
        representanteTelefone: '(22) 99999-0000',
        aceiteTermosLgpd: true,
        integrantes: [
          {
            nomeCompleto: 'Carlos Eduardo',
            cpf: CPF_REP,
            dataNascimento: '1995-05-14',
            telefoneContato: '(22) 99999-0000',
            emailContato: 'carlos@email.com',
            endereco: '     ',
          },
        ],
      }),
    ).rejects.toThrow('pelo menos 5 caracteres');
  });

  it('valida coerência de representanteNaEquipe (CPF/dataNascimento) e impede infiltração quando false', async () => {
    prismaMock.categoria.findUnique.mockResolvedValue({
      id: 'cat-1',
      modalidadeId: 'mod-1',
    });

    await expect(
      service.criarInscricao(userRep, {
        categoriaId: 'cat-1',
        representanteNaEquipe: true,
        representanteTelefone: '(22) 99999-0000',
        aceiteTermosLgpd: true,
        integrantes: [
          {
            nomeCompleto: 'Outro Cara',
            cpf: CPF_ATLETA_2,
            dataNascimento: '1995-05-14',
            telefoneContato: '(22) 99999-0000',
            emailContato: 'carlos@email.com',
            endereco: ENDERECO_PADRAO,
          },
        ],
      }),
    ).rejects.toThrow('1º atleta precisa ter o seu CPF');

    await expect(
      service.criarInscricao(userRep, {
        categoriaId: 'cat-1',
        representanteNaEquipe: true,
        representanteTelefone: '(22) 99999-0000',
        aceiteTermosLgpd: true,
        integrantes: [
          {
            nomeCompleto: 'Carlos Eduardo',
            cpf: CPF_REP,
            dataNascimento: '1996-05-14',
            telefoneContato: '(22) 99999-0000',
            emailContato: 'carlos@email.com',
            endereco: ENDERECO_PADRAO,
          },
        ],
      }),
    ).rejects.toThrow('1º atleta precisa ser igual à da sua conta');

    await expect(
      service.criarInscricao(userRep, {
        categoriaId: 'cat-1',
        representanteNaEquipe: false,
        representanteTelefone: '(22) 99999-0000',
        aceiteTermosLgpd: true,
        integrantes: [
          {
            nomeCompleto: 'Carlos Eduardo',
            cpf: CPF_REP,
            dataNascimento: '1995-05-14',
            telefoneContato: '(22) 99999-0000',
            emailContato: 'carlos@email.com',
            endereco: ENDERECO_PADRAO,
          },
        ],
      }),
    ).rejects.toThrow('Seu CPF aparece na lista de atletas');
  });

  it('aplica RN-07 (idade por ano, menor na abertura) e bloqueia responsavelCpf igual ao CPF do atleta', async () => {
    prismaMock.categoria.findUnique.mockResolvedValue({
      id: 'cat-1',
      modalidadeId: 'mod-1',
    });
    txMock.categoria.findUnique.mockResolvedValue(
      criarCategoriaBase({
        tamanhoEquipe: 1,
        idadeMaxima: 18,
        dataHoraInicio: new Date('2027-01-20T10:00:00.000Z'),
        inscricoesInicio: new Date('2026-12-01T00:00:00.000Z'),
      }),
    );

    // Nascido em 2009-12-15 -> faz 18 em 2027 (entra na Sub-18!), mas em 01/12/2026 tinha 16 anos (menor de idade)
    // Se informar responsavelCpf igual ao do atleta, deve bloquear!
    await expect(
      service.criarInscricao(userRep, {
        categoriaId: 'cat-1',
        representanteNaEquipe: false,
        representanteTelefone: '(22) 99999-0000',
        aceiteTermosLgpd: true,
        integrantes: [
          {
            nomeCompleto: 'Atleta Sub-18',
            cpf: CPF_ATLETA_2,
            dataNascimento: '2009-12-15',
            telefoneContato: '(22) 99999-1111',
            emailContato: 'resp@email.com',
            endereco: ENDERECO_PADRAO,
            responsavelNome: 'Mãe Responsável',
            responsavelCpf: CPF_ATLETA_2,
          },
        ],
      }),
    ).rejects.toThrow('não pode ser igual ao CPF do próprio atleta');

    // Com CPF distinto do responsável, aceita e marca isMenorIdade: true
    prismaMock.inscricao.findUnique.mockResolvedValueOnce(montarDetalheDb());
    await service.criarInscricao(userRep, {
      categoriaId: 'cat-1',
      representanteNaEquipe: false,
      representanteTelefone: '(22) 99999-0000',
      aceiteTermosLgpd: true,
      integrantes: [
        {
          nomeCompleto: 'Atleta Sub-18',
          cpf: CPF_ATLETA_2,
          dataNascimento: '2009-12-15',
          telefoneContato: '(22) 99999-1111',
          emailContato: 'resp@email.com',
          endereco: ENDERECO_PADRAO,
          responsavelNome: 'Mãe Responsável',
          responsavelCpf: CPF_RESP,
        },
      ],
    });

    expect(txMock.inscricao.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          integrantes: {
            create: [
              expect.objectContaining({
                isMenorIdade: true,
                responsavelCpf: CPF_RESP,
              }),
            ],
          },
        }),
      }),
    );
  });

  it('bloqueia conflito RN-02 na mesma modalidade com ConflictException', async () => {
    prismaMock.categoria.findUnique.mockResolvedValueOnce({
      id: 'cat-1',
      modalidadeId: 'mod-1',
    });
    txMock.categoria.findUnique.mockResolvedValueOnce(
      criarCategoriaBase({ tamanhoEquipe: 1 }),
    );
    txMock.integranteInscricao.findFirst.mockResolvedValueOnce({
      cpf: CPF_REP,
    });

    await expect(
      service.criarInscricao(userRep, {
        categoriaId: 'cat-1',
        representanteNaEquipe: true,
        representanteTelefone: '(22) 99999-0000',
        aceiteTermosLgpd: true,
        integrantes: [
          {
            nomeCompleto: 'Carlos Eduardo',
            cpf: CPF_REP,
            dataNascimento: '1995-05-14',
            telefoneContato: '(22) 99999-0000',
            emailContato: 'carlos@email.com',
            endereco: ENDERECO_PADRAO,
          },
        ],
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('protege buscarMinhaInscricaoPorId contra IDOR (userId divergente)', async () => {
    prismaMock.inscricao.findUnique.mockResolvedValueOnce(
      montarDetalheDb({ userId: 'outro-usuario' }),
    );

    await expect(
      service.buscarMinhaInscricaoPorId('user-1', 'insc-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('substituirIntegrante atualiza endereço, apaga docs apenas pós-commit e preserva PENDENTE_CORRECAO de outro membro', async () => {
    prismaMock.inscricao.findUnique.mockResolvedValueOnce({
      userId: 'user-1',
      categoriaId: 'cat-1',
      categoria: { modalidadeId: 'mod-1' },
    });

    const docsAtuais = [
      {
        id: 'doc-rep-recusado',
        integranteId: 'int-1',
        alvoChave: 'int-1',
        tipo: DocumentoTipo.IDENTIDADE,
        status: DocumentoStatus.RECUSADO,
        caminhoArquivo: 'rep-id.jpg',
      },
      {
        id: 'doc-rep-comp',
        integranteId: 'int-1',
        alvoChave: 'int-1',
        tipo: DocumentoTipo.COMPROVANTE_RESIDENCIA,
        status: DocumentoStatus.APROVADO,
        caminhoArquivo: 'rep-comp.pdf',
      },
      {
        id: 'doc-int2-id',
        integranteId: 'int-2',
        alvoChave: 'int-2',
        tipo: DocumentoTipo.IDENTIDADE,
        status: DocumentoStatus.APROVADO,
        caminhoArquivo: 'antigo-int2.jpg',
      },
    ];

    txMock.inscricao.findUnique.mockResolvedValueOnce(
      montarDetalheDb({
        status: InscricaoStatus.PENDENTE_CORRECAO,
        documentos: docsAtuais,
      }),
    );

    prismaMock.inscricao.findUnique.mockResolvedValueOnce(
      montarDetalheDb({ status: InscricaoStatus.PENDENTE_CORRECAO }),
    );

    await service.substituirIntegrante(userRep, 'insc-1', 'int-2', {
      nomeCompleto: 'Novo Parceiro',
      cpf: CPF_ATLETA_3,
      dataNascimento: '1999-07-10',
      telefoneContato: '(22) 99999-2222',
      emailContato: 'novo@email.com',
      endereco: 'Rua Nova, 99 - Bacaxá, Saquarema',
    });

    expect(txMock.integranteInscricao.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'int-2' },
        data: expect.objectContaining({
          endereco: 'Rua Nova, 99 - Bacaxá, Saquarema',
        }),
      }),
    );
    expect(txMock.documentoInscricao.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ['doc-int2-id'] } },
    });
    // Como doc-rep-recusado segue RECUSADO, status NÃO pode cair para PENDENTE_DOCUMENTOS!
    expect(txMock.inscricao.update).not.toHaveBeenCalled();
    expect(storageServiceMock.excluirArquivos).toHaveBeenCalledWith([
      'antigo-int2.jpg',
    ]);
  });

  it('substituirIntegrante bloqueia alterar CPF ou dataNascimento do Integrante 1 quando representanteNaEquipe=true', async () => {
    prismaMock.inscricao.findUnique.mockResolvedValue({
      userId: 'user-1',
      categoriaId: 'cat-1',
      categoria: { modalidadeId: 'mod-1' },
    });
    txMock.inscricao.findUnique.mockResolvedValue(montarDetalheDb());

    await expect(
      service.substituirIntegrante(userRep, 'insc-1', 'int-1', {
        nomeCompleto: 'Carlos Eduardo',
        cpf: CPF_REP,
        dataNascimento: '1990-01-01',
        telefoneContato: '(22) 99999-0000',
        emailContato: 'carlos@email.com',
        endereco: ENDERECO_PADRAO,
      }),
    ).rejects.toThrow('1º atleta precisa continuar igual à da sua conta');
  });

  it('cancelarPorRepresentante promove 1º da fila apenas se vagasOcupadasRestantes < limiteVagas', async () => {
    prismaMock.inscricao.findUnique.mockResolvedValueOnce({
      userId: 'user-1',
      categoriaId: 'cat-1',
      categoria: { modalidadeId: 'mod-1' },
    });
    txMock.inscricao.findUnique.mockResolvedValueOnce({
      id: 'insc-1',
      protocolo: 'FV2027-ABC234',
      userId: 'user-1',
      status: InscricaoStatus.CONFIRMADA,
      categoria: { id: 'cat-1', limiteVagas: 10 },
      documentos: [{ caminhoArquivo: 'doc1.pdf' }],
    });
    txMock.inscricao.update.mockResolvedValueOnce({
      id: 'insc-1',
      protocolo: 'FV2027-ABC234',
      status: InscricaoStatus.CANCELADA,
      motivoCancelamento: 'Desistência',
      canceladaEm: new Date(),
    });
    txMock.inscricao.count.mockResolvedValueOnce(9);

    const res = await service.cancelarPorRepresentante('user-1', 'insc-1', {
      motivo: 'Desistência',
    });

    expect(res.status).toBe(InscricaoStatus.CANCELADA);
    expect(filaEsperaServiceMock.promoverProximos).toHaveBeenCalledWith(
      txMock,
      'cat-1',
      1,
    );
    expect(storageServiceMock.excluirArquivos).toHaveBeenCalledWith([
      'doc1.pdf',
    ]);

    // Caso em que o admin havia reduzido limiteVagas para 8 com 10 ocupadas -> restaram 9 >= 8 -> NÃO promove
    jest.clearAllMocks();
    prismaMock.inscricao.findUnique.mockResolvedValueOnce({
      userId: 'user-1',
      categoriaId: 'cat-1',
      categoria: { modalidadeId: 'mod-1' },
    });
    txMock.inscricao.findUnique.mockResolvedValueOnce({
      id: 'insc-1',
      protocolo: 'FV2027-ABC234',
      userId: 'user-1',
      status: InscricaoStatus.CONFIRMADA,
      categoria: { id: 'cat-1', limiteVagas: 8 },
      documentos: [],
    });
    txMock.inscricao.update.mockResolvedValueOnce({
      id: 'insc-1',
      protocolo: 'FV2027-ABC234',
      status: InscricaoStatus.CANCELADA,
      motivoCancelamento: 'Cancelada pelo próprio representante.',
      canceladaEm: new Date(),
    });
    txMock.inscricao.count.mockResolvedValueOnce(9);

    await service.cancelarPorRepresentante('user-1', 'insc-1');
    expect(filaEsperaServiceMock.promoverProximos).not.toHaveBeenCalled();
  });
});
