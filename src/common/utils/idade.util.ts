import { BadRequestException } from '@nestjs/common';

// RN-07: Faixa etária esportiva da categoria usa apenas o ano (ex: quem faz 18 no ano entra no Sub-18)
export function calcularIdadeEsportivaPorAno(
  dataNascimento: Date,
  anoReferencia: number,
): number {
  return anoReferencia - dataNascimento.getUTCFullYear();
}

// RN-07 / RN-08: Menoridade legal (< 18 na abertura das inscrições) e cadastro de User (>= 18) usam aniversário exato em UTC
export function calcularIdadeExataEmData(
  dataNascimento: Date,
  dataReferencia: Date,
): number {
  let idade =
    dataReferencia.getUTCFullYear() - dataNascimento.getUTCFullYear();
  const mesDiff = dataReferencia.getUTCMonth() - dataNascimento.getUTCMonth();

  if (
    mesDiff < 0 ||
    (mesDiff === 0 && dataReferencia.getUTCDate() < dataNascimento.getUTCDate())
  ) {
    idade -= 1;
  }

  return idade;
}

export function parseDataNascimentoUtc(isoDate: string): Date {
  const matchYmd = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!matchYmd) {
    throw new BadRequestException('Data de nascimento inválida.');
  }

  const ano = Number(matchYmd[1]);
  const mes = Number(matchYmd[2]);
  const dia = Number(matchYmd[3]);
  const dataUtc = new Date(Date.UTC(ano, mes - 1, dia));

  if (
    Number.isNaN(dataUtc.getTime()) ||
    dataUtc.getUTCFullYear() !== ano ||
    dataUtc.getUTCMonth() !== mes - 1 ||
    dataUtc.getUTCDate() !== dia ||
    dataUtc.getTime() > Date.now()
  ) {
    throw new BadRequestException('Data de nascimento inválida.');
  }

  return dataUtc;
}

export function mesmaDataUtc(a: Date, b: Date): boolean {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}
