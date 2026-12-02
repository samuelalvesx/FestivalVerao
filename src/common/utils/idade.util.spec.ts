import { BadRequestException } from '@nestjs/common';
import {
  calcularIdadeEsportivaPorAno,
  calcularIdadeExataEmData,
  mesmaDataUtc,
  parseDataNascimentoUtc,
} from './idade.util';

describe('idade.util', () => {
  it('deve calcular idade esportiva apenas pelo ano (atleta completando 18 no ano conta como 18)', () => {
    const nascDezembro2009 = new Date('2009-12-20T00:00:00.000Z');
    expect(calcularIdadeEsportivaPorAno(nascDezembro2009, 2027)).toBe(18);
  });

  it('deve calcular idade exata na data de início das inscrições (17 anos antes do aniversário, 18 no dia)', () => {
    const nasc = new Date('2009-12-20T00:00:00.000Z');

    expect(
      calcularIdadeExataEmData(nasc, new Date('2027-12-19T00:00:00.000Z')),
    ).toBe(17);

    expect(
      calcularIdadeExataEmData(nasc, new Date('2027-12-20T00:00:00.000Z')),
    ).toBe(18);
  });

  it('deve validar parseDataNascimentoUtc contra datas inexistentes, futuras ou inválidas', () => {
    expect(parseDataNascimentoUtc('1995-05-14')).toEqual(
      new Date('1995-05-14T00:00:00.000Z'),
    );
    expect(() => parseDataNascimentoUtc('2025-02-31')).toThrow(
      BadRequestException,
    );
    expect(() => parseDataNascimentoUtc('2099-01-01')).toThrow(
      BadRequestException,
    );
    expect(() => parseDataNascimentoUtc('data-invalida')).toThrow(
      BadRequestException,
    );
  });

  it('deve comparar dia, mês e ano em UTC via mesmaDataUtc', () => {
    expect(
      mesmaDataUtc(
        new Date('1995-05-14T00:00:00.000Z'),
        new Date('1995-05-14T23:59:59.000Z'),
      ),
    ).toBe(true);
    expect(
      mesmaDataUtc(
        new Date('1995-05-14T00:00:00.000Z'),
        new Date('1995-05-15T00:00:00.000Z'),
      ),
    ).toBe(false);
  });
});
