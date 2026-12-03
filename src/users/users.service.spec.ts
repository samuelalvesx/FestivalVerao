import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { LoginAttemptService } from '../common/security/login-attempt.service';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from './users.service';

jest.mock('bcryptjs', () => {
  const actual = jest.requireActual('bcryptjs');
  return {
    ...actual,
    hash: jest.fn((...args: unknown[]) => actual.hash(...args)),
    compare: jest.fn((...args: unknown[]) => actual.compare(...args)),
  };
});

describe('UsersService', () => {
  let service: UsersService;

  const CPF_VALIDO = '52998224725';

  const mockPrisma = {
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  };

  const mockJwtService = {
    sign: jest.fn(() => 'jwt.token.mock'),
  };

  const mockMailService = {
    enviarRecuperacaoSenha: jest.fn(),
  };

  const mockLoginAttemptService = {
    verificarBloqueio: jest.fn(),
    registrarFalha: jest.fn(),
    limparTentativas: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: JwtService, useValue: mockJwtService },
        { provide: MailService, useValue: mockMailService },
        { provide: LoginAttemptService, useValue: mockLoginAttemptService },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  describe('cadastrar', () => {
    it('deve cadastrar usuário maior de 18 anos com CPF único e senha hasheada sem vazar passwordHash', async () => {
      mockPrisma.user.findFirst.mockResolvedValueOnce(null);
      mockPrisma.user.create.mockImplementationOnce(async ({ data }) => ({
        id: 'user-1',
        nomeCompleto: data.nomeCompleto,
        cpf: data.cpf,
        email: data.email,
        dataNascimento: data.dataNascimento,
      }));

      const res = await service.cadastrar({
        nomeCompleto: '  Carlos Eduardo  ',
        cpf: '529.982.247-25',
        email: '  Carlos@Email.com ',
        dataNascimento: '1995-05-14',
        senha: 'SenhaForte123',
      });

      expect(res.accessToken).toBe('jwt.token.mock');
      expect(res.user).toEqual({
        id: 'user-1',
        nomeCompleto: 'Carlos Eduardo',
        cpf: CPF_VALIDO,
        email: 'carlos@email.com',
        dataNascimento: new Date('1995-05-14T00:00:00.000Z'),
      });
      expect((res.user as unknown as Record<string, unknown>).passwordHash).toBeUndefined();

      const createArgs = mockPrisma.user.create.mock.calls[0][0];
      expect(createArgs.data.cpf).toBe(CPF_VALIDO);
      expect(createArgs.data.passwordHash).not.toBe('SenhaForte123');
      expect(
        await bcrypt.compare('SenhaForte123', createArgs.data.passwordHash),
      ).toBe(true);
      expect(mockJwtService.sign).toHaveBeenCalledWith({
        sub: 'user-1',
        email: 'carlos@email.com',
        type: 'USER',
      });
    });

    it('deve rejeitar cadastro com CPF inválido', async () => {
      await expect(
        service.cadastrar({
          nomeCompleto: 'Carlos Eduardo',
          cpf: '111.111.111-11',
          email: 'carlos@email.com',
          dataNascimento: '1995-05-14',
          senha: 'SenhaForte123',
        }),
      ).rejects.toThrow('Informe um CPF válido.');

      expect(mockPrisma.user.create).not.toHaveBeenCalled();
    });

    it('deve rejeitar cadastro de menor de 18 anos', async () => {
      const anoMenor = new Date().getUTCFullYear() - 15;

      await expect(
        service.cadastrar({
          nomeCompleto: 'Atleta Jovem',
          cpf: CPF_VALIDO,
          email: 'jovem@email.com',
          dataNascimento: `${anoMenor}-01-01`,
          senha: 'SenhaForte123',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(mockPrisma.user.create).not.toHaveBeenCalled();
    });

    it('deve executar hash dummy e lançar erro genérico sem enumeração quando e-mail ou CPF já existir', async () => {
      mockPrisma.user.findFirst.mockResolvedValueOnce({ id: 'existente-1' });

      await expect(
        service.cadastrar({
          nomeCompleto: 'Outro Nome',
          cpf: CPF_VALIDO,
          email: 'outro@email.com',
          dataNascimento: '1990-01-10',
          senha: 'SenhaForte123',
        }),
      ).rejects.toThrow(
        'Não foi possível concluir o cadastro. Verifique os dados ou faça login.',
      );

      expect(mockPrisma.user.findFirst).toHaveBeenCalledWith({
        where: { OR: [{ email: 'outro@email.com' }, { cpf: CPF_VALIDO }] },
        select: { id: true },
      });
      expect(bcrypt.hash).toHaveBeenCalledTimes(1);
      expect(mockPrisma.user.create).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('deve autenticar usuário ativo com senha correta e retornar accessToken sem campos sensíveis', async () => {
      const hash = await bcrypt.hash('SenhaCorreta123', 10);
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-1',
        nomeCompleto: 'Carlos Eduardo',
        cpf: CPF_VALIDO,
        email: 'carlos@email.com',
        dataNascimento: new Date('1995-05-14T00:00:00.000Z'),
        passwordHash: hash,
        ativo: true,
      });

      const res = await service.login({
        email: 'CARLOS@email.com',
        senha: 'SenhaCorreta123',
      });

      expect(res.accessToken).toBe('jwt.token.mock');
      expect(res.user.email).toBe('carlos@email.com');
      expect((res.user as unknown as Record<string, unknown>).passwordHash).toBeUndefined();
      expect(mockLoginAttemptService.verificarBloqueio).toHaveBeenCalledWith(
        'user:carlos@email.com',
      );
      expect(mockLoginAttemptService.limparTentativas).toHaveBeenCalledWith(
        'user:carlos@email.com',
      );
    });

    it('deve bloquear login quando LoginAttemptService indicar conta bloqueada e registrar falhas na senha inválida', async () => {
      mockLoginAttemptService.verificarBloqueio.mockImplementationOnce(() => {
        throw new HttpException(
          'Muitas tentativas de login.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      });

      await expect(
        service.login({ email: 'carlos@email.com', senha: '123' }),
      ).rejects.toThrow(HttpException);
      expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();

      mockPrisma.user.findUnique.mockResolvedValueOnce(null);
      await expect(
        service.login({ email: 'carlos@email.com', senha: '123' }),
      ).rejects.toThrow(UnauthorizedException);
      expect(mockLoginAttemptService.registrarFalha).toHaveBeenCalledWith(
        'user:carlos@email.com',
      );
    });

    it('deve executar bcrypt.compare com dummy hash e lançar a mesma mensagem quando e-mail não existir, estiver inativo ou senha errada', async () => {
      const hash = await bcrypt.hash('SenhaCorreta123', 10);
      (bcrypt.compare as jest.Mock).mockClear();

      // Caso 1: e-mail não existe
      mockPrisma.user.findUnique.mockResolvedValueOnce(null);
      await expect(
        service.login({ email: 'naoexiste@email.com', senha: '123' }),
      ).rejects.toThrow('E-mail ou senha inválidos.');
      expect(bcrypt.compare).toHaveBeenCalledTimes(1);

      // Caso 2: usuário inativo com senha certa
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-2',
        nomeCompleto: 'Inativo',
        email: 'inativo@email.com',
        dataNascimento: new Date('1990-01-01T00:00:00.000Z'),
        passwordHash: hash,
        ativo: false,
      });
      await expect(
        service.login({ email: 'inativo@email.com', senha: 'SenhaCorreta123' }),
      ).rejects.toThrow('E-mail ou senha inválidos.');

      // Caso 3: usuário ativo com senha incorreta
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-1',
        nomeCompleto: 'Carlos',
        email: 'carlos@email.com',
        dataNascimento: new Date('1995-05-14T00:00:00.000Z'),
        passwordHash: hash,
        ativo: true,
      });
      await expect(
        service.login({ email: 'carlos@email.com', senha: 'Errada' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('recuperação de senha', () => {
    it('deve gravar token hash SHA-256 com expiração e enviar e-mail quando conta existir', async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-1',
        email: 'carlos@email.com',
        nomeCompleto: 'Carlos Eduardo',
        ativo: true,
      });
      mockPrisma.user.update.mockResolvedValueOnce({});

      const res = await service.solicitarRecuperacaoSenha({
        email: 'Carlos@Email.com',
      });

      expect(res.message).toContain('Se o e-mail estiver cadastrado');
      expect(mockPrisma.user.update).toHaveBeenCalledTimes(1);
      expect(mockMailService.enviarRecuperacaoSenha).toHaveBeenCalledTimes(1);

      const [emailArg, nomeArg, rawToken] =
        mockMailService.enviarRecuperacaoSenha.mock.calls[0];
      expect(emailArg).toBe('carlos@email.com');
      expect(nomeArg).toBe('Carlos Eduardo');
      expect(rawToken).toHaveLength(64);

      const expectedHash = crypto
        .createHash('sha256')
        .update(rawToken)
        .digest('hex');
      const updateData = mockPrisma.user.update.mock.calls[0][0].data;
      expect(updateData.resetPasswordTokenHash).toBe(expectedHash);
      expect(updateData.resetPasswordExpiresAt.getTime()).toBeGreaterThan(
        Date.now(),
      );
    });

    it('deve retornar a mesma mensagem sem chamar MailService quando e-mail não existir', async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce(null);

      const res = await service.solicitarRecuperacaoSenha({
        email: 'fantasma@email.com',
      });

      expect(res.message).toContain('Se o e-mail estiver cadastrado');
      expect(mockPrisma.user.update).not.toHaveBeenCalled();
      expect(mockMailService.enviarRecuperacaoSenha).not.toHaveBeenCalled();
    });

    it('deve manter resposta HTTP 200 idêntica mesmo quando o envio SMTP falhar', async () => {
      const errorSpy = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);

      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-1',
        email: 'carlos@email.com',
        nomeCompleto: 'Carlos Eduardo',
        ativo: true,
      });
      mockPrisma.user.update.mockResolvedValueOnce({});
      mockMailService.enviarRecuperacaoSenha.mockRejectedValueOnce(
        new Error('SMTP timeout'),
      );

      const res = await service.solicitarRecuperacaoSenha({
        email: 'carlos@email.com',
      });
      await new Promise((resolve) => setImmediate(resolve));

      expect(res.message).toContain('Se o e-mail estiver cadastrado');
      expect(errorSpy).toHaveBeenCalledTimes(1);
      errorSpy.mockRestore();
    });

    it('deve redefinir a senha e limpar campos de reset quando token for válido e não expirado', async () => {
      const rawToken = 'a'.repeat(64);
      const expectedHash = crypto
        .createHash('sha256')
        .update(rawToken)
        .digest('hex');

      mockPrisma.user.findFirst.mockResolvedValueOnce({ id: 'user-1' });
      mockPrisma.user.update.mockResolvedValueOnce({});

      const res = await service.redefinirSenha({
        token: rawToken,
        novaSenha: 'NovaSenha123',
      });

      expect(res.message).toBe('Senha redefinida com sucesso.');
      expect(mockPrisma.user.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            resetPasswordTokenHash: expectedHash,
            ativo: true,
          }),
        }),
      );

      const updateData = mockPrisma.user.update.mock.calls[0][0].data;
      expect(updateData.resetPasswordTokenHash).toBeNull();
      expect(updateData.resetPasswordExpiresAt).toBeNull();
      expect(
        await bcrypt.compare('NovaSenha123', updateData.passwordHash),
      ).toBe(true);
    });

    it('deve lançar BadRequestException quando token for inválido ou expirado', async () => {
      mockPrisma.user.findFirst.mockResolvedValueOnce(null);

      await expect(
        service.redefinirSenha({
          token: 'b'.repeat(64),
          novaSenha: 'NovaSenha123',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(mockPrisma.user.update).not.toHaveBeenCalled();
    });
  });
});
