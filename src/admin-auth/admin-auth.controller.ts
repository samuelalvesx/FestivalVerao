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
import { AdminRole } from '@prisma/client';
import {
  AdminAuthService,
  AuthAdminResponse,
  GestorResumoResponse,
} from './admin-auth.service';
import { AdminRoles } from './decorators/admin-roles.decorator';
import { CurrentAdmin } from './decorators/current-admin.decorator';
import { AdminLoginDto } from './dtos/admin-login.dto';
import { CreateGestorDto } from './dtos/create-gestor.dto';
import { UpdateGestorDto } from './dtos/update-gestor.dto';
import { AdminJwtGuard } from './guards/admin-jwt.guard';
import { AdminRolesGuard } from './guards/admin-roles.guard';
import { AuthenticatedAdmin } from './strategies/admin-jwt.strategy';

@ApiTags('Autenticação & Gestores (Admin)')
@Controller('admin')
export class AdminAuthController {
  constructor(private readonly adminAuthService: AdminAuthService) {}

  @Post('auth/login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 900_000 } })
  @ApiOperation({
    summary: 'Autentica administrador geral ou gestor de modalidade',
  })
  login(@Body() dto: AdminLoginDto): Promise<AuthAdminResponse> {
    return this.adminAuthService.login(dto);
  }

  @Get('auth/me')
  @UseGuards(AdminJwtGuard)
  @ApiBearerAuth('admin-jwt')
  @ApiOperation({
    summary: 'Retorna o perfil do usuário administrativo autenticado',
  })
  perfil(
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ): Promise<AuthenticatedAdmin> {
    return this.adminAuthService.buscarPerfil(admin.id);
  }

  @Post('gestores')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(AdminJwtGuard, AdminRolesGuard)
  @AdminRoles(AdminRole.ADMIN)
  @ApiBearerAuth('admin-jwt')
  @ApiOperation({
    summary: 'Cria um gestor de modalidade (exclusivo ADMIN)',
  })
  criarGestor(@Body() dto: CreateGestorDto): Promise<GestorResumoResponse> {
    return this.adminAuthService.criarGestor(dto);
  }

  @Get('gestores')
  @UseGuards(AdminJwtGuard, AdminRolesGuard)
  @AdminRoles(AdminRole.ADMIN)
  @ApiBearerAuth('admin-jwt')
  @ApiOperation({
    summary: 'Lista os gestores de modalidade cadastrados (exclusivo ADMIN)',
  })
  listarGestores(): Promise<GestorResumoResponse[]> {
    return this.adminAuthService.listarGestores();
  }

  @Patch('gestores/:id')
  @UseGuards(AdminJwtGuard, AdminRolesGuard)
  @AdminRoles(AdminRole.ADMIN)
  @ApiBearerAuth('admin-jwt')
  @ApiOperation({
    summary:
      'Atualiza nome, senha ou status ativo de um gestor (exclusivo ADMIN)',
  })
  atualizarGestor(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGestorDto,
  ): Promise<GestorResumoResponse> {
    return this.adminAuthService.atualizarGestor(id, dto);
  }
}
