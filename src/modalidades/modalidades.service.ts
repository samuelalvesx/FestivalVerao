import { Injectable, NotFoundException } from '@nestjs/common';
import { InscricaoStatus } from '@prisma/client';
import { STATUS_QUE_OCUPAM_VAGA } from '../common/constants/inscricao-vagas.constants';
import {
  categoriaExigeModoMenorPadrao,
  estaComInscricoesEfetivamenteAbertas,
} from '../common/utils/janela-inscricao.util';
import { PrismaService } from '../prisma/prisma.service';

export interface CategoriaDisponibilidadeDto {
  id: string;
  nome: string;
  slug: string;
  tamanhoEquipe: number;
  limiteVagas: number;
  vagasOcupadas: number;
  vagasDisponiveis: number;
  totalListaEspera: number;
  entraEmListaDeEspera: boolean;
  idadeMinima: number | null;
  idadeMaxima: number | null;
  modoMenorPadrao: boolean;
  exigeDeclaracaoCategoria: boolean;
  dataHoraInicio: Date | null;
  inscricoesInicio: Date | null;
  inscricoesFim: Date | null;
  inscricoesAbertas: boolean;
}

export interface ModalidadePublicaDto {
  id: string;
  nome: string;
  slug: string;
  descricao: string | null;
  local: string;
  dataResumo: string;
  horarioResumo: string;
  categorias: CategoriaDisponibilidadeDto[];
}

const MODALIDADE_PUBLICA_SELECT = {
  id: true,
  nome: true,
  slug: true,
  descricao: true,
  local: true,
  dataResumo: true,
  horarioResumo: true,
  categorias: {
    orderBy: { nome: 'asc' as const },
    select: {
      id: true,
      nome: true,
      slug: true,
      tamanhoEquipe: true,
      limiteVagas: true,
      idadeMinima: true,
      idadeMaxima: true,
      exigeDeclaracaoCategoria: true,
      dataHoraInicio: true,
      inscricoesInicio: true,
      inscricoesFim: true,
      inscricoesAbertas: true,
      inscricoes: {
        where: {
          status: {
            not: InscricaoStatus.CANCELADA,
          },
        },
        select: {
          status: true,
        },
      },
    },
  },
};

@Injectable()
export class ModalidadesService {
  constructor(private readonly prisma: PrismaService) {}

  async listarPublicas(): Promise<ModalidadePublicaDto[]> {
    const modalidades = await this.prisma.modalidade.findMany({
      where: { ativa: true },
      orderBy: { nome: 'asc' },
      select: MODALIDADE_PUBLICA_SELECT,
    });

    const agora = new Date();
    return modalidades.map((mod) => this.mapearModalidadePublica(mod, agora));
  }

  async buscarPublicaPorSlug(slug: string): Promise<ModalidadePublicaDto> {
    const modalidade = await this.prisma.modalidade.findFirst({
      where: {
        slug,
        ativa: true,
      },
      select: MODALIDADE_PUBLICA_SELECT,
    });

    if (!modalidade) {
      throw new NotFoundException('Modalidade não encontrada.');
    }

    return this.mapearModalidadePublica(modalidade, new Date());
  }

  private mapearModalidadePublica(
    modalidade: {
      id: string;
      nome: string;
      slug: string;
      descricao: string | null;
      local: string;
      dataResumo: string;
      horarioResumo: string;
      categorias: Array<{
        id: string;
        nome: string;
        slug: string;
        tamanhoEquipe: number;
        limiteVagas: number;
        idadeMinima: number | null;
        idadeMaxima: number | null;
        exigeDeclaracaoCategoria: boolean;
        dataHoraInicio: Date | null;
        inscricoesInicio: Date | null;
        inscricoesFim: Date | null;
        inscricoesAbertas: boolean;
        inscricoes: Array<{ status: InscricaoStatus }>;
      }>;
    },
    agora: Date,
  ): ModalidadePublicaDto {
    const statusOcupamSet = new Set<InscricaoStatus>(STATUS_QUE_OCUPAM_VAGA);

    const categorias = modalidade.categorias.map((cat) => {
      let vagasOcupadas = 0;
      let totalListaEspera = 0;

      for (const insc of cat.inscricoes) {
        if (statusOcupamSet.has(insc.status)) {
          vagasOcupadas += 1;
        } else if (insc.status === InscricaoStatus.LISTA_DE_ESPERA) {
          totalListaEspera += 1;
        }
      }

      const vagasDisponiveis = Math.max(0, cat.limiteVagas - vagasOcupadas);
      const abertasAgora = estaComInscricoesEfetivamenteAbertas(cat, agora);

      return {
        id: cat.id,
        nome: cat.nome,
        slug: cat.slug,
        tamanhoEquipe: cat.tamanhoEquipe,
        limiteVagas: cat.limiteVagas,
        vagasOcupadas,
        vagasDisponiveis,
        totalListaEspera,
        entraEmListaDeEspera: abertasAgora && vagasDisponiveis === 0,
        idadeMinima: cat.idadeMinima,
        idadeMaxima: cat.idadeMaxima,
        modoMenorPadrao: categoriaExigeModoMenorPadrao(cat.idadeMaxima),
        exigeDeclaracaoCategoria: cat.exigeDeclaracaoCategoria,
        dataHoraInicio: cat.dataHoraInicio,
        inscricoesInicio: cat.inscricoesInicio,
        inscricoesFim: cat.inscricoesFim,
        inscricoesAbertas: abertasAgora,
      };
    });

    return {
      id: modalidade.id,
      nome: modalidade.nome,
      slug: modalidade.slug,
      descricao: modalidade.descricao,
      local: modalidade.local,
      dataResumo: modalidade.dataResumo,
      horarioResumo: modalidade.horarioResumo,
      categorias,
    };
  }
}
