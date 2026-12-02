export function limparCpf(valor: string): string {
  return valor.replace(/\D/g, '');
}

export function validarCpf(valor: string): boolean {
  const cpf = limparCpf(valor);

  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) {
    return false;
  }

  const calcularDigito = (baseLength: number): number => {
    let soma = 0;
    for (let i = 0; i < baseLength; i += 1) {
      soma += Number(cpf[i]) * (baseLength + 1 - i);
    }
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };

  const digito1 = calcularDigito(9);
  const digito2 = calcularDigito(10);

  return digito1 === Number(cpf[9]) && digito2 === Number(cpf[10]);
}
