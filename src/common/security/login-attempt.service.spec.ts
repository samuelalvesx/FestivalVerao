import { HttpException, HttpStatus } from '@nestjs/common';
import { LoginAttemptService } from './login-attempt.service';

describe('LoginAttemptService', () => {
  let service: LoginAttemptService;

  beforeEach(() => {
    service = new LoginAttemptService();
  });

  it('bloqueia a conta com HTTP 429 após 5 falhas consecutivas dentro da janela', () => {
    const base = 1_000_000;

    for (let i = 0; i < 4; i += 1) {
      service.registrarFalha('user:Atleta@Email.com', base + i * 1000);
      expect(() =>
        service.verificarBloqueio('user:atleta@email.com', base + i * 1000),
      ).not.toThrow();
    }

    service.registrarFalha('user:atleta@email.com', base + 5000);

    try {
      service.verificarBloqueio('user:atleta@email.com', base + 6000);
      fail('Deveria ter lançado HttpException 429');
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  });

  it('aplica lockout progressivo dobrando a duração a cada ciclo até o teto de 60 minutos', () => {
    const t0 = 10_000_000;
    const min15 = 15 * 60 * 1000;
    const min30 = 30 * 60 * 1000;
    const min60 = 60 * 60 * 1000;

    // 1º ciclo -> bloqueia por 15 min
    for (let i = 0; i < 5; i += 1) {
      service.registrarFalha('user:teste@email.com', t0);
    }
    expect(() =>
      service.verificarBloqueio('user:teste@email.com', t0 + min15 - 1),
    ).toThrow(HttpException);
    expect(() =>
      service.verificarBloqueio('user:teste@email.com', t0 + min15),
    ).not.toThrow();

    // 2º ciclo -> bloqueia por 30 min
    const t1 = t0 + min15 + 1000;
    for (let i = 0; i < 5; i += 1) {
      service.registrarFalha('user:teste@email.com', t1);
    }
    expect(() =>
      service.verificarBloqueio('user:teste@email.com', t1 + min15 + 1000),
    ).toThrow(HttpException);
    expect(() =>
      service.verificarBloqueio('user:teste@email.com', t1 + min30),
    ).not.toThrow();

    // 3º e 4º ciclos -> trava no máximo de 60 min
    const t2 = t1 + min30 + 1000;
    for (let i = 0; i < 5; i += 1) {
      service.registrarFalha('user:teste@email.com', t2);
    }
    expect(() =>
      service.verificarBloqueio('user:teste@email.com', t2 + min60 - 1),
    ).toThrow(HttpException);
    expect(() =>
      service.verificarBloqueio('user:teste@email.com', t2 + min60),
    ).not.toThrow();
  });

  it('limpa o histórico quando o login é bem-sucedido', () => {
    const t0 = 5_000_000;
    for (let i = 0; i < 4; i += 1) {
      service.registrarFalha('user:ok@email.com', t0);
    }
    service.limparTentativas('user:OK@email.com');

    service.registrarFalha('user:ok@email.com', t0 + 1000);
    expect(() =>
      service.verificarBloqueio('user:ok@email.com', t0 + 1000),
    ).not.toThrow();
  });

  it('respeita o teto de chaves em memória evitando crescimento ilimitado', () => {
    const t0 = 1_000_000;
    for (let i = 0; i < 10_050; i += 1) {
      service.registrarFalha(`user:u${i}@email.com`, t0);
    }

    const tamanhoInterno = (
      service as unknown as { tentativas: Map<string, unknown> }
    ).tentativas.size;
    expect(tamanhoInterno).toBe(10_000);
  });
});
