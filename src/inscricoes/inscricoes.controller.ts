import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../users/decorators/current-user.decorator';
import { UserJwtGuard } from '../users/guards/user-jwt.guard';
import { AuthenticatedUser } from '../users/strategies/user-jwt.strategy';
import { CancelarInscricaoDto } from './dtos/cancelar-inscricao.dto';
import { CreateInscricaoDto } from './dtos/create-inscricao.dto';
import { SubstituirIntegranteDto } from './dtos/substituir-integrante.dto';
import {
  CancelarInscricaoResponse,
  InscricaoDetalheResponse,
  InscricoesService,
} from './inscricoes.service';

@ApiTags('Inscrições (Representante 18+)')
@ApiBearerAuth('user-jwt')
@UseGuards(UserJwtGuard)
@Controller('inscricoes')
export class InscricoesController {
  constructor(private readonly inscricoesService: InscricoesService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Cria uma inscrição garantindo reserva atômica de vaga ou entrada na lista de espera',
  })
  criar(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateInscricaoDto,
  ): Promise<InscricaoDetalheResponse> {
    return this.inscricoesService.criarInscricao(user, dto);
  }

  @Get('minhas')
  @ApiOperation({
    summary: 'Lista as inscrições do representante autenticado',
  })
  listarMinhas(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<InscricaoDetalheResponse[]> {
    return this.inscricoesService.listarMinhasInscricoes(user.id);
  }

  @Get('minhas/:id')
  @ApiOperation({
    summary:
      'Retorna os detalhes, posição na fila e checklist documental de uma inscrição do representante',
  })
  buscarMinhaPorId(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<InscricaoDetalheResponse> {
    return this.inscricoesService.buscarMinhaInscricaoPorId(user.id, id);
  }

  @Patch(':id/integrantes/:integranteId')
  @ApiOperation({
    summary:
      'Substitui os dados de um integrante da equipe mantendo a mesma vaga/posição na fila',
  })
  substituirIntegrante(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('integranteId', ParseUUIDPipe) integranteId: string,
    @Body() dto: SubstituirIntegranteDto,
  ): Promise<InscricaoDetalheResponse> {
    return this.inscricoesService.substituirIntegrante(
      user,
      id,
      integranteId,
      dto,
    );
  }

  @Post(':id/cancelar')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Cancela a inscrição, apaga os documentos do disco e promove o próximo da lista de espera quando aplicável',
  })
  cancelar(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelarInscricaoDto,
  ): Promise<CancelarInscricaoResponse> {
    return this.inscricoesService.cancelarPorRepresentante(user.id, id, dto);
  }
}
