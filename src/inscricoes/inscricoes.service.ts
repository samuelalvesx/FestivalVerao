import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DocumentoStatus,
  DocumentoTipo,
  InscricaoStatus,
  PresencaStatus,
  Prisma,
} from '@prisma/client';
import * as crypto from 'crypto';
import { STATUS_QUE_OCUPAM_VAGA } from '../common/constants/inscricao-vagas.constants';
import { StorageService } from '../common/storage/storage.service';
import { limparCpf, validarCpf } from '../common/utils/cpf.util';
import {
  ALVO_REPRESENTANTE,
  calcularProximoStatusInscricaoOcupandoVaga,
  listarDocumentosObrigatoriosInscricao,
} from '../common/utils/documentos-obrigatorios.util';
import {
  calcularIdadeEsportivaPorAno,
  calcularIdadeExataEmData,
  mesmaDataUtc,
  parseDataNascimentoUtc,
} from '../common/utils/idade.util';
import {
  categoriaExigeModoMenorPadrao,
  estaComInscricoesEfetivamenteAbertas,
} from '../common/utils/janela-inscricao.util';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedUser } from '../users/strategies/user-jwt.strategy';
import { CancelarInscricaoDto } from './dtos/cancelar-inscricao.dto';
import {
  CreateInscricaoDto,
  IntegranteInputDto,
} from './dtos/create-inscricao.dto';
import { SubstituirIntegranteDto } from './dtos/substituir-integrante.dto';
import { FilaEsperaService } from './fila-espera.service';

const PROTOCOLO_ALFABETO = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const MAX_TENTATIVAS_PROTOCOLO = 5;

export interface RequisitoDocumentalResumo {
  alvoChave: string;
  alvoNome: string;
  tipo: DocumentoTipo;
  obrigatorio: boolean;
  documento: {
    id: string;
    status: DocumentoStatus;
    mimeType: string;
    tamanhoBytes: number;
    motivoRecusa: string | null;
    avaliadoEm: Date | null;
    updatedAt: Date;
  } | null;
}

export interface InscricaoDetalheResponse {
  id: string;
  protocolo: string;
  status: InscricaoStatus;
  presencaDia: PresencaStatus;
  posicaoFilaEspera: number | null;
  representanteNaEquipe: boolean;
  representanteCpf: string;
  representanteTelefone: string;
  nomeEquipe: string | null;
  motivoCancelamento: string | null;
  canceladaEm: Date | null;
  createdAt: Date;
  updatedAt: Date;
  modalidade: {
    id: string;
    nome: string;
    slug: string;
    local: string;
    dataResumo: string;
    horarioResumo: string;
  };
  categoria: {
    id: string;
    nome: string;
    slug: string;
    tamanhoEquipe: number;
    limiteVagas: number;
    idadeMinima: number | null;
    idadeMaxima: number | null;
    exigeDeclaracaoCategoria: boolean;
    inscricoesInicio: Date | null;
    inscricoesFim: Date | null;
    inscricoesAbertas: boolean;
  };
  integrantes: Array<{
    id: string;
    ordem: number;
    nomeCompleto: string;
    cpf: string;
    dataNascimento: Date;
    telefoneContato: string;
    emailContato: string;
    endereco: string;
    isMenorIdade: boolean;
    responsavelNome: string | null;
    responsavelCpf: string | null;
  }>;
  requisitosDocumentais: RequisitoDocumentalResumo[];
}

export interface CancelarInscricaoResponse {
  id: string;
  protocolo: string;
  status: InscricaoStatus;
  motivoCancelamento: string | null;
  canceladaEm: Date | null;
}

interface IntegranteValidado {
  nomeCompleto: string;
  cpf: string;
  dataNascimento: Date;
  telefoneContato: string;
  emailContato: string;
  endereco: string;
  isMenorIdade: boolean;
  responsavelNome: string | null;
  responsavelCpf: string | null;
}

interface CategoriaRegrasInput {
  id: string;
  modalidadeId: string;
  tamanhoEquipe: number;
  limiteVagas: number;
  idadeMinima: number | null;
  idadeMaxima: number | null;
  exigeDeclaracaoCategoria: boolean;
  dataHoraInicio: Date | null;
  inscricoesInicio: Date | null;
  inscricoesFim: Date | null;
  inscricoesAbertas: boolean;
  modalidade: {
    id: string;
    ativa: boolean;
  };
}

const INSCRICAO_DETALHE_INCLUDE = {
  categoria: {
    include: {
      modalidade: {
        select: {
          id: true,
          nome: true,
          slug: true,
          local: true,
          dataResumo: true,
          horarioResumo: true,
        },
      },
    },
  },
  integrantes: {
    orderBy: { ordem: 'asc' as const },
  },
  documentos: {
    orderBy: { createdAt: 'asc' as const },
  },
} satisfies Prisma.InscricaoInclude;

type InscricaoComDetalhes = Prisma.InscricaoGetPayload<{
  include: typeof INSCRICAO_DETALHE_INCLUDE;
}>;

@Injectable()
export class InscricoesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly storageService: StorageService,
    private readonly filaEsperaService: FilaEsperaService,
  ) {}

  async criarInscricao(
    user: AuthenticatedUser,
    dto: CreateInscricaoDto,
  ): Promise<InscricaoDetalheResponse> {
    const agora = new Date();
    const representanteCpf = this.validarCpfObrigatorio(
      user.cpf,
      'CPF do representante inválido na sessão.',
    );
    const representanteTelefone = this.normalizarTelefoneObrigatorio(
      dto.representanteTelefone,
      'Telefone do representante',
    );

    const categoriaRef = await this.prisma.categoria.findUnique({
      where: { id: dto.categoriaId },
      select: { id: true, modalidadeId: true },
    });

    if (!categoriaRef) {
      throw new NotFoundException('Categoria não encontrada.');
    }

    const cpfsPreliminares = new Set<string>();
    for (const integrante of dto.integrantes) {
      const cpfLimpo = this.validarCpfObrigatorio(
        integrante.cpf,
        `CPF inválido para o integrante ${integrante.nomeCompleto.trim() || 'informado'}.`,
      );
      if (cpfsPreliminares.has(cpfLimpo)) {
        throw new BadRequestException(
          'Não é permitido repetir o mesmo CPF entre integrantes da equipe.',
        );
      }
      cpfsPreliminares.add(cpfLimpo);
    }

    const dataNascPrimeiro = parseDataNascimentoUtc(
      dto.integrantes[0].dataNascimento,
    );
    const cpfPrimeiro = limparCpf(dto.integrantes[0].cpf);

    if (dto.representanteNaEquipe) {
      if (cpfPrimeiro !== representanteCpf) {
        throw new BadRequestException(
          'Como você marcou que faz parte da equipe, o 1º atleta precisa ter o seu CPF.',
        );
      }
      if (!mesmaDataUtc(dataNascPrimeiro, user.dataNascimento)) {
        throw new BadRequestException(
          'Como você marcou que faz parte da equipe, a data de nascimento do 1º atleta precisa ser igual à da sua conta.',
        );
      }
    } else if (cpfsPreliminares.has(representanteCpf)) {
      throw new BadRequestException(
        'Seu CPF aparece na lista de atletas. Marque "Faço parte da equipe" ou informe outro participante.',
      );
    }

    const inscricaoId = await this.prisma.$transaction(async (tx) => {
      await this.adquirirLockModalidadeECategoria(
        tx,
        categoriaRef.modalidadeId,
        categoriaRef.id,
      );

      const categoria = await tx.categoria.findUnique({
        where: { id: categoriaRef.id },
        include: {
          modalidade: {
            select: { id: true, ativa: true },
          },
        },
      });

      if (!categoria) {
        throw new NotFoundException('Categoria não encontrada.');
      }

      this.garantirModalidadeEJanelasAbertas(categoria, agora);

      if (dto.integrantes.length !== categoria.tamanhoEquipe) {
        throw new BadRequestException(
          `Esta categoria exige exatamente ${categoria.tamanhoEquipe} integrante(s).`,
        );
      }

      const nomeEquipeLimpo = dto.nomeEquipe?.trim() || null;
      if (categoria.tamanhoEquipe >= 4 && (!nomeEquipeLimpo || nomeEquipeLimpo.length < 2)) {
        throw new BadRequestException(
          'Nome da equipe é obrigatório para categorias com 4 ou mais atletas.',
        );
      }

      const anoReferencia = this.resolverAnoReferencia(categoria, agora);
      const integrantesValidados: IntegranteValidado[] = [];
      const nomesPorCpf = new Map<string, string>();

      for (const integrante of dto.integrantes) {
        const validado = this.validarECalcularIntegrante(
          integrante,
          categoria,
          anoReferencia,
          agora,
        );
        integrantesValidados.push(validado);
        nomesPorCpf.set(validado.cpf, validado.nomeCompleto);
      }

      await this.garantirSemConflitoRn02(
        tx,
        categoria.modalidadeId,
        Array.from(nomesPorCpf.keys()),
        nomesPorCpf,
      );

      const vagasOcupadas = await tx.inscricao.count({
        where: {
          categoriaId: categoria.id,
          status: { in: STATUS_QUE_OCUPAM_VAGA },
        },
      });

      const statusInicial =
        vagasOcupadas < categoria.limiteVagas
          ? InscricaoStatus.PENDENTE_DOCUMENTOS
          : InscricaoStatus.LISTA_DE_ESPERA;

      for (let tentativa = 0; tentativa < MAX_TENTATIVAS_PROTOCOLO; tentativa += 1) {
        const protocolo = this.gerarCodigoProtocolo(anoReferencia);
        const jaExiste = await tx.inscricao.findUnique({
          where: { protocolo },
          select: { id: true },
        });
        if (jaExiste) {
          continue;
        }

        try {
          const criada = await tx.inscricao.create({
            data: {
              protocolo,
              userId: user.id,
              categoriaId: categoria.id,
              representanteNaEquipe: dto.representanteNaEquipe,
              representanteCpf,
              representanteTelefone,
              nomeEquipe: nomeEquipeLimpo,
              status: statusInicial,
              aceiteTermosLgpd: true,
              integrantes: {
                create: integrantesValidados.map((item, idx) => ({
                  ordem: idx + 1,
                  nomeCompleto: item.nomeCompleto,
                  cpf: item.cpf,
                  dataNascimento: item.dataNascimento,
                  telefoneContato: item.telefoneContato,
                  emailContato: item.emailContato,
                  endereco: item.endereco,
                  isMenorIdade: item.isMenorIdade,
                  responsavelNome: item.responsavelNome,
                  responsavelCpf: item.responsavelCpf,
                })),
              },
            },
            select: { id: true },
          });

          return criada.id;
        } catch (error) {
          if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === 'P2002' &&
            tentativa < MAX_TENTATIVAS_PROTOCOLO - 1
          ) {
            continue;
          }
          throw error;
        }
      }

      throw new ConflictException(
        'Não foi possível gerar um protocolo único. Tente novamente.',
      );
    });

    return this.buscarMinhaInscricaoPorId(user.id, inscricaoId);
  }

  async listarMinhasInscricoes(
    userId: string,
  ): Promise<InscricaoDetalheResponse[]> {
    const inscricoes = await this.prisma.inscricao.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: INSCRICAO_DETALHE_INCLUDE,
    });

    return Promise.all(
      inscricoes.map((inscricao) => this.montarDetalheComPosicaoFila(inscricao)),
    );
  }

  async buscarMinhaInscricaoPorId(
    userId: string,
    inscricaoId: string,
  ): Promise<InscricaoDetalheResponse> {
    const inscricao = await this.prisma.inscricao.findUnique({
      where: { id: inscricaoId },
      include: INSCRICAO_DETALHE_INCLUDE,
    });

    if (!inscricao) {
      throw new NotFoundException('Inscrição não encontrada.');
    }

    if (inscricao.userId !== userId) {
      throw new ForbiddenException(
        'Você não tem permissão para acessar esta inscrição.',
      );
    }

    return this.montarDetalheComPosicaoFila(inscricao);
  }

  async substituirIntegrante(
    user: AuthenticatedUser,
    inscricaoId: string,
    integranteId: string,
    dto: SubstituirIntegranteDto,
  ): Promise<InscricaoDetalheResponse> {
    const agora = new Date();
    const referencia = await this.buscarReferenciaParaMutacao(
      user.id,
      inscricaoId,
    );

    const caminhosAntigos = await this.prisma.$transaction(async (tx) => {
      await this.adquirirLockModalidadeECategoria(
        tx,
        referencia.modalidadeId,
        referencia.categoriaId,
      );

      const inscricao = await tx.inscricao.findUnique({
        where: { id: inscricaoId },
        include: {
          categoria: {
            include: {
              modalidade: {
                select: { id: true, ativa: true },
              },
            },
          },
          integrantes: {
            orderBy: { ordem: 'asc' },
          },
          documentos: {
            select: {
              id: true,
              integranteId: true,
              alvoChave: true,
              tipo: true,
              status: true,
              caminhoArquivo: true,
            },
          },
        },
      });

      if (!inscricao) {
        throw new NotFoundException('Inscrição não encontrada.');
      }
      if (inscricao.userId !== user.id) {
        throw new ForbiddenException(
          'Você não tem permissão para alterar esta inscrição.',
        );
      }
      if (inscricao.status === InscricaoStatus.CANCELADA) {
        throw new BadRequestException(
          'Não é possível alterar integrantes de uma inscrição cancelada.',
        );
      }

      this.garantirModalidadeEJanelasAbertas(inscricao.categoria, agora);

      const integranteAlvo = inscricao.integrantes.find(
        (item) => item.id === integranteId,
      );
      if (!integranteAlvo) {
        throw new NotFoundException(
          'Integrante não encontrado nesta inscrição.',
        );
      }

      const anoReferencia = this.resolverAnoReferencia(
        inscricao.categoria,
        agora,
      );
      const validado = this.validarECalcularIntegrante(
        dto,
        inscricao.categoria,
        anoReferencia,
        agora,
      );

      if (inscricao.representanteNaEquipe && integranteAlvo.ordem === 1) {
        if (validado.cpf !== inscricao.representanteCpf) {
          throw new BadRequestException(
            'Como você faz parte da equipe, não é possível trocar o CPF do 1º atleta.',
          );
        }
        if (!mesmaDataUtc(validado.dataNascimento, user.dataNascimento)) {
          throw new BadRequestException(
            'Como você faz parte da equipe, a data de nascimento do 1º atleta precisa continuar igual à da sua conta.',
          );
        }
      }

      if (
        !inscricao.representanteNaEquipe &&
        validado.cpf === inscricao.representanteCpf
      ) {
        throw new BadRequestException(
          'Seu CPF aparece na lista de atletas. Marque "Faço parte da equipe" ou informe outro participante.',
        );
      }

      const cpfDuplicadoNaEquipe = inscricao.integrantes.some(
        (outro) => outro.id !== integranteAlvo.id && outro.cpf === validado.cpf,
      );
      if (cpfDuplicadoNaEquipe) {
        throw new BadRequestException(
          'Já existe outro integrante com este CPF na mesma equipe.',
        );
      }

      await this.garantirSemConflitoRn02(
        tx,
        inscricao.categoria.modalidadeId,
        [validado.cpf],
        new Map([[validado.cpf, validado.nomeCompleto]]),
        integranteAlvo.id,
      );

      const docsDoIntegrante = inscricao.documentos.filter(
        (doc) =>
          doc.alvoChave === integranteAlvo.id ||
          doc.integranteId === integranteAlvo.id,
      );
      const idsDocsRemovidos = new Set(docsDoIntegrante.map((doc) => doc.id));
      const caminhosParaExcluir = docsDoIntegrante.map(
        (doc) => doc.caminhoArquivo,
      );

      if (idsDocsRemovidos.size > 0) {
        await tx.documentoInscricao.deleteMany({
          where: { id: { in: Array.from(idsDocsRemovidos) } },
        });
      }

      await tx.integranteInscricao.update({
        where: { id: integranteAlvo.id },
        data: {
          nomeCompleto: validado.nomeCompleto,
          cpf: validado.cpf,
          dataNascimento: validado.dataNascimento,
          telefoneContato: validado.telefoneContato,
          emailContato: validado.emailContato,
          endereco: validado.endereco,
          isMenorIdade: validado.isMenorIdade,
          responsavelNome: validado.responsavelNome,
          responsavelCpf: validado.responsavelCpf,
        },
      });

      if (inscricao.status !== InscricaoStatus.LISTA_DE_ESPERA) {
        const integrantesAtualizados = inscricao.integrantes.map((item) =>
          item.id === integranteAlvo.id
            ? { id: item.id, isMenorIdade: validado.isMenorIdade }
            : { id: item.id, isMenorIdade: item.isMenorIdade },
        );

        const requisitos = listarDocumentosObrigatoriosInscricao({
          representanteNaEquipe: inscricao.representanteNaEquipe,
          exigeDeclaracaoCategoria:
            inscricao.categoria.exigeDeclaracaoCategoria,
          integrantes: integrantesAtualizados,
        });

        const documentosRestantes = inscricao.documentos
          .filter((doc) => !idsDocsRemovidos.has(doc.id))
          .map((doc) => ({
            alvoChave: doc.alvoChave,
            tipo: doc.tipo,
            status: doc.status,
          }));

        const novoStatus = calcularProximoStatusInscricaoOcupandoVaga(
          requisitos,
          documentosRestantes,
        );

        if (novoStatus !== inscricao.status) {
          await tx.inscricao.update({
            where: { id: inscricao.id },
            data: { status: novoStatus },
          });
        }
      }

      return caminhosParaExcluir;
    });

    if (caminhosAntigos.length > 0) {
      await this.storageService.excluirArquivos(caminhosAntigos);
    }

    return this.buscarMinhaInscricaoPorId(user.id, inscricaoId);
  }

  async cancelarPorRepresentante(
    userId: string,
    inscricaoId: string,
    dto?: CancelarInscricaoDto,
  ): Promise<CancelarInscricaoResponse> {
    const referencia = await this.buscarReferenciaParaMutacao(
      userId,
      inscricaoId,
    );
    const motivoFinal =
      dto?.motivo?.trim() || 'Cancelada pelo próprio representante.';

    const { resposta, caminhosParaExcluir } = await this.prisma.$transaction(
      async (tx) => {
        await this.adquirirLockModalidadeECategoria(
          tx,
          referencia.modalidadeId,
          referencia.categoriaId,
        );

        const inscricaoAtual = await tx.inscricao.findUnique({
          where: { id: inscricaoId },
          include: {
            categoria: {
              select: { id: true, limiteVagas: true },
            },
            documentos: {
              select: { caminhoArquivo: true },
            },
          },
        });

        if (!inscricaoAtual) {
          throw new NotFoundException('Inscrição não encontrada.');
        }
        if (inscricaoAtual.userId !== userId) {
          throw new ForbiddenException(
            'Você não tem permissão para cancelar esta inscrição.',
          );
        }
        if (inscricaoAtual.status === InscricaoStatus.CANCELADA) {
          throw new BadRequestException('Esta inscrição já está cancelada.');
        }

        const ocupavaVaga = STATUS_QUE_OCUPAM_VAGA.includes(
          inscricaoAtual.status,
        );
        const caminhos = inscricaoAtual.documentos.map(
          (doc) => doc.caminhoArquivo,
        );

        await tx.documentoInscricao.deleteMany({
          where: { inscricaoId: inscricaoAtual.id },
        });

        const canceladaEm = new Date();
        const atualizada = await tx.inscricao.update({
          where: { id: inscricaoAtual.id },
          data: {
            status: InscricaoStatus.CANCELADA,
            motivoCancelamento: motivoFinal,
            canceladaEm,
          },
          select: {
            id: true,
            protocolo: true,
            status: true,
            motivoCancelamento: true,
            canceladaEm: true,
          },
        });

        if (ocupavaVaga) {
          const vagasOcupadasRestantes = await tx.inscricao.count({
            where: {
              categoriaId: inscricaoAtual.categoria.id,
              status: { in: STATUS_QUE_OCUPAM_VAGA },
            },
          });

          const capacidadeAberta = Math.max(
            0,
            Math.min(
              1,
              inscricaoAtual.categoria.limiteVagas - vagasOcupadasRestantes,
            ),
          );

          if (capacidadeAberta > 0) {
            await this.filaEsperaService.promoverProximos(
              tx,
              inscricaoAtual.categoria.id,
              capacidadeAberta,
            );
          }
        }

        return {
          resposta: atualizada,
          caminhosParaExcluir: caminhos,
        };
      },
    );

    if (caminhosParaExcluir.length > 0) {
      await this.storageService.excluirArquivos(caminhosParaExcluir);
    }

    return resposta;
  }

  private async buscarReferenciaParaMutacao(
    userId: string,
    inscricaoId: string,
  ): Promise<{ categoriaId: string; modalidadeId: string }> {
    const inscricao = await this.prisma.inscricao.findUnique({
      where: { id: inscricaoId },
      select: {
        userId: true,
        categoriaId: true,
        categoria: {
          select: { modalidadeId: true },
        },
      },
    });

    if (!inscricao) {
      throw new NotFoundException('Inscrição não encontrada.');
    }

    if (inscricao.userId !== userId) {
      throw new ForbiddenException(
        'Você não tem permissão para acessar esta inscrição.',
      );
    }

    return {
      categoriaId: inscricao.categoriaId,
      modalidadeId: inscricao.categoria.modalidadeId,
    };
  }

  private async adquirirLockModalidadeECategoria(
    tx: Prisma.TransactionClient,
    modalidadeId: string,
    categoriaId: string,
  ): Promise<void> {
    // Ordem fixa Modalidade -> Categoria previne race na RN-02 e evita deadlock AB-BA
    await tx.$queryRaw`SELECT id FROM modalidades WHERE id = ${modalidadeId} FOR UPDATE`;
    await tx.$queryRaw`SELECT id FROM categorias WHERE id = ${categoriaId} FOR UPDATE`;
  }

  private garantirModalidadeEJanelasAbertas(
    categoria: CategoriaRegrasInput,
    agora: Date,
  ): void {
    if (!categoria.modalidade.ativa) {
      throw new BadRequestException(
        'Esta modalidade está inativa no momento.',
      );
    }

    if (!estaComInscricoesEfetivamenteAbertas(categoria, agora)) {
      throw new BadRequestException(
        'As inscrições para esta categoria não estão abertas no momento.',
      );
    }
  }

  private resolverAnoReferencia(
    categoria: Pick<CategoriaRegrasInput, 'dataHoraInicio' | 'inscricoesInicio'>,
    agora: Date,
  ): number {
    if (categoria.dataHoraInicio) {
      return categoria.dataHoraInicio.getUTCFullYear();
    }
    if (categoria.inscricoesInicio) {
      return categoria.inscricoesInicio.getUTCFullYear();
    }

    const editionEnv = Number(
      this.configService.get<string>('FESTIVAL_EDITION_YEAR'),
    );
    return Number.isInteger(editionEnv) && editionEnv >= 2000
      ? editionEnv
      : agora.getUTCFullYear();
  }

  private validarECalcularIntegrante(
    input: IntegranteInputDto,
    categoria: Pick<
      CategoriaRegrasInput,
      'idadeMinima' | 'idadeMaxima' | 'inscricoesInicio'
    >,
    anoReferencia: number,
    agora: Date,
  ): IntegranteValidado {
    const nomeCompleto = input.nomeCompleto.trim();
    const cpf = this.validarCpfObrigatorio(
      input.cpf,
      `CPF inválido para o integrante ${nomeCompleto || 'informado'}.`,
    );
    const dataNascimento = parseDataNascimentoUtc(input.dataNascimento);
    const telefoneContato = this.normalizarTelefoneObrigatorio(
      input.telefoneContato,
      `Telefone de contato de ${nomeCompleto || 'integrante'}`,
    );
    const emailContato = input.emailContato.trim().toLowerCase();
    const endereco = input.endereco.trim();
    if (endereco.length < 5) {
      throw new BadRequestException(
        `Endereço de ${nomeCompleto || 'integrante'} deve ter pelo menos 5 caracteres.`,
      );
    }

    const idadeEsportiva = calcularIdadeEsportivaPorAno(
      dataNascimento,
      anoReferencia,
    );

    if (
      categoria.idadeMinima !== null &&
      idadeEsportiva < categoria.idadeMinima
    ) {
      throw new BadRequestException(
        `O atleta ${nomeCompleto} não atinge a idade mínima da categoria (${categoria.idadeMinima} anos no ano-base ${anoReferencia}).`,
      );
    }

    if (
      categoria.idadeMaxima !== null &&
      idadeEsportiva > categoria.idadeMaxima
    ) {
      throw new BadRequestException(
        `O atleta ${nomeCompleto} excede a idade máxima da categoria (${categoria.idadeMaxima} anos no ano-base ${anoReferencia}).`,
      );
    }

    const dataRefMenor = categoria.inscricoesInicio ?? agora;
    const isMenorIdade =
      categoriaExigeModoMenorPadrao(categoria.idadeMaxima) ||
      calcularIdadeExataEmData(dataNascimento, dataRefMenor) < 18;

    if (!isMenorIdade) {
      return {
        nomeCompleto,
        cpf,
        dataNascimento,
        telefoneContato,
        emailContato,
        endereco,
        isMenorIdade: false,
        responsavelNome: null,
        responsavelCpf: null,
      };
    }

    const responsavelNome = input.responsavelNome?.trim() || '';
    if (responsavelNome.length < 3) {
      throw new BadRequestException(
        `Nome do responsável legal é obrigatório para o atleta menor de idade ${nomeCompleto}.`,
      );
    }

    if (!input.responsavelCpf) {
      throw new BadRequestException(
        `CPF do responsável legal é obrigatório para o atleta menor de idade ${nomeCompleto}.`,
      );
    }

    const responsavelCpf = this.validarCpfObrigatorio(
      input.responsavelCpf,
      `CPF do responsável legal inválido para o atleta ${nomeCompleto}.`,
    );

    if (responsavelCpf === cpf) {
      throw new BadRequestException(
        'O CPF do responsável legal não pode ser igual ao CPF do próprio atleta menor de idade.',
      );
    }

    return {
      nomeCompleto,
      cpf,
      dataNascimento,
      telefoneContato,
      emailContato,
      endereco,
      isMenorIdade: true,
      responsavelNome,
      responsavelCpf,
    };
  }

  private async garantirSemConflitoRn02(
    tx: Prisma.TransactionClient,
    modalidadeId: string,
    cpfs: string[],
    nomesPorCpf: Map<string, string>,
    excluirIntegranteId?: string,
  ): Promise<void> {
    const conflito = await tx.integranteInscricao.findFirst({
      where: {
        cpf: { in: cpfs },
        ...(excluirIntegranteId ? { id: { not: excluirIntegranteId } } : {}),
        inscricao: {
          status: { not: InscricaoStatus.CANCELADA },
          categoria: { modalidadeId },
        },
      },
      select: { cpf: true },
    });

    if (conflito) {
      const nome = nomesPorCpf.get(conflito.cpf) ?? 'informado';
      throw new ConflictException(
        `O atleta ${nome} já possui inscrição ativa ou em lista de espera nesta modalidade.`,
      );
    }
  }

  private validarCpfObrigatorio(valor: string, mensagemErro: string): string {
    if (!validarCpf(valor)) {
      throw new BadRequestException(mensagemErro);
    }
    return limparCpf(valor);
  }

  private normalizarTelefoneObrigatorio(
    valor: string,
    rotuloCampo: string,
  ): string {
    const limpo = valor.trim();
    const digitos = limpo.replace(/\D/g, '');
    if (digitos.length < 10 || digitos.length > 11) {
      throw new BadRequestException(
        `${rotuloCampo} deve conter DDD e número válido (10 ou 11 dígitos).`,
      );
    }
    return limpo;
  }

  private gerarCodigoProtocolo(anoReferencia: number): string {
    const bytes = crypto.randomBytes(6);
    let sufixo = '';
    for (let i = 0; i < 6; i += 1) {
      sufixo += PROTOCOLO_ALFABETO[bytes[i] % PROTOCOLO_ALFABETO.length];
    }
    return `FV${anoReferencia}-${sufixo}`;
  }

  private async montarDetalheComPosicaoFila(
    inscricao: InscricaoComDetalhes,
  ): Promise<InscricaoDetalheResponse> {
    let posicaoFilaEspera: number | null = null;

    if (inscricao.status === InscricaoStatus.LISTA_DE_ESPERA) {
      posicaoFilaEspera = await this.prisma.inscricao.count({
        where: {
          categoriaId: inscricao.categoriaId,
          status: InscricaoStatus.LISTA_DE_ESPERA,
          OR: [
            { createdAt: { lt: inscricao.createdAt } },
            { createdAt: inscricao.createdAt, id: { lte: inscricao.id } },
          ],
        },
      });
    }

    const nomesAlvos = new Map<string, string>([
      [ALVO_REPRESENTANTE, 'Representante da inscrição'],
    ]);
    for (const integrante of inscricao.integrantes) {
      nomesAlvos.set(integrante.id, integrante.nomeCompleto);
    }

    const docsMapa = new Map(
      inscricao.documentos.map((doc) => [`${doc.alvoChave}::${doc.tipo}`, doc]),
    );

    const requisitos = listarDocumentosObrigatoriosInscricao({
      representanteNaEquipe: inscricao.representanteNaEquipe,
      exigeDeclaracaoCategoria: inscricao.categoria.exigeDeclaracaoCategoria,
      integrantes: inscricao.integrantes.map((i) => ({
        id: i.id,
        isMenorIdade: i.isMenorIdade,
      })),
    });

    const requisitosDocumentais: RequisitoDocumentalResumo[] = requisitos.map(
      (req) => {
        const doc = docsMapa.get(`${req.alvoChave}::${req.tipo}`);
        return {
          alvoChave: req.alvoChave,
          alvoNome: nomesAlvos.get(req.alvoChave) ?? 'Integrante',
          tipo: req.tipo,
          obrigatorio: true,
          documento: doc
            ? {
                id: doc.id,
                status: doc.status,
                mimeType: doc.mimeType,
                tamanhoBytes: doc.tamanhoBytes,
                motivoRecusa: doc.motivoRecusa,
                avaliadoEm: doc.avaliadoEm,
                updatedAt: doc.updatedAt,
              }
            : null,
        };
      },
    );

    return {
      id: inscricao.id,
      protocolo: inscricao.protocolo,
      status: inscricao.status,
      presencaDia: inscricao.presencaDia,
      posicaoFilaEspera,
      representanteNaEquipe: inscricao.representanteNaEquipe,
      representanteCpf: inscricao.representanteCpf,
      representanteTelefone: inscricao.representanteTelefone,
      nomeEquipe: inscricao.nomeEquipe,
      motivoCancelamento: inscricao.motivoCancelamento,
      canceladaEm: inscricao.canceladaEm,
      createdAt: inscricao.createdAt,
      updatedAt: inscricao.updatedAt,
      modalidade: inscricao.categoria.modalidade,
      categoria: {
        id: inscricao.categoria.id,
        nome: inscricao.categoria.nome,
        slug: inscricao.categoria.slug,
        tamanhoEquipe: inscricao.categoria.tamanhoEquipe,
        limiteVagas: inscricao.categoria.limiteVagas,
        idadeMinima: inscricao.categoria.idadeMinima,
        idadeMaxima: inscricao.categoria.idadeMaxima,
        exigeDeclaracaoCategoria: inscricao.categoria.exigeDeclaracaoCategoria,
        inscricoesInicio: inscricao.categoria.inscricoesInicio,
        inscricoesFim: inscricao.categoria.inscricoesFim,
        inscricoesAbertas: inscricao.categoria.inscricoesAbertas,
      },
      integrantes: inscricao.integrantes.map((i) => ({
        id: i.id,
        ordem: i.ordem,
        nomeCompleto: i.nomeCompleto,
        cpf: i.cpf,
        dataNascimento: i.dataNascimento,
        telefoneContato: i.telefoneContato,
        emailContato: i.emailContato,
        endereco: i.endereco,
        isMenorIdade: i.isMenorIdade,
        responsavelNome: i.responsavelNome,
        responsavelCpf: i.responsavelCpf,
      })),
      requisitosDocumentais,
    };
  }
}
