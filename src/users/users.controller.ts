import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from './decorators/current-user.decorator';
import { CreateUserDto } from './dtos/create-user.dto';
import { ForgotPasswordDto } from './dtos/forgot-password.dto';
import { LoginUserDto } from './dtos/login-user.dto';
import { ResetPasswordDto } from './dtos/reset-password.dto';
import { UserJwtGuard } from './guards/user-jwt.guard';
import { AuthenticatedUser } from './strategies/user-jwt.strategy';
import { AuthUserResponse, UsersService } from './users.service';

@ApiTags('Usuários (Representante 18+)')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post('cadastro')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 10, ttl: 900_000 } })
  @ApiOperation({
    summary: 'Cadastra uma conta de representante (obrigatório >= 18 anos)',
  })
  cadastrar(@Body() dto: CreateUserDto): Promise<AuthUserResponse> {
    return this.usersService.cadastrar(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 900_000 } })
  @ApiOperation({
    summary: 'Autentica o representante e retorna o JWT de acesso',
  })
  login(@Body() dto: LoginUserDto): Promise<AuthUserResponse> {
    return this.usersService.login(dto);
  }

  @Get('me')
  @UseGuards(UserJwtGuard)
  @ApiBearerAuth('user-jwt')
  @ApiOperation({
    summary: 'Retorna os dados do representante autenticado',
  })
  perfil(@CurrentUser() user: AuthenticatedUser): Promise<AuthenticatedUser> {
    return this.usersService.buscarPerfil(user.id);
  }

  @Post('esqueci-senha')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 900_000 } })
  @ApiOperation({
    summary: 'Solicita envio de link para redefinição de senha por e-mail',
  })
  esqueciSenha(@Body() dto: ForgotPasswordDto): Promise<{ message: string }> {
    return this.usersService.solicitarRecuperacaoSenha(dto);
  }

  @Post('redefinir-senha')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 900_000 } })
  @ApiOperation({
    summary: 'Redefine a senha utilizando o token recebido por e-mail',
  })
  redefinirSenha(@Body() dto: ResetPasswordDto): Promise<{ message: string }> {
    return this.usersService.redefinirSenha(dto);
  }
}
