import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AdminRole } from '@prisma/client';
import { AdminRolesGuard } from './admin-roles.guard';

describe('AdminRolesGuard', () => {
  const criarContexto = (role?: AdminRole): ExecutionContext =>
    ({
      getHandler: () => jest.fn(),
      getClass: () => jest.fn(),
      switchToHttp: () => ({
        getRequest: () => ({
          user: role
            ? {
                id: 'adm-1',
                nome: 'Teste',
                email: 't@saq.gov.br',
                role,
              }
            : undefined,
        }),
      }),
    }) as unknown as ExecutionContext;

  it('permite acesso quando não há roles exigidos ou quando o perfil é permitido', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValueOnce(undefined),
    } as unknown as Reflector;
    const guard = new AdminRolesGuard(reflector);

    expect(guard.canActivate(criarContexto(AdminRole.GESTOR_MODALIDADE))).toBe(
      true,
    );

    (reflector.getAllAndOverride as jest.Mock).mockReturnValueOnce([
      AdminRole.ADMIN,
    ]);
    expect(guard.canActivate(criarContexto(AdminRole.ADMIN))).toBe(true);
  });

  it('bloqueia GESTOR_MODALIDADE em rotas exclusivas de ADMIN', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValueOnce([AdminRole.ADMIN]),
    } as unknown as Reflector;
    const guard = new AdminRolesGuard(reflector);

    expect(() =>
      guard.canActivate(criarContexto(AdminRole.GESTOR_MODALIDADE)),
    ).toThrow(ForbiddenException);
  });
});
