/** Formatação e validação de documentos e telefones brasileiros. */

export function somenteDigitos(texto: string | null | undefined): string {
  return (texto ?? '').replace(/\D/g, '');
}

/** 11222333000181 → 11.222.333/0001-81 (formata parcialmente enquanto se digita). */
export function formatarCnpj(texto: string | null | undefined): string {
  const d = somenteDigitos(texto).slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

/** Confere os dois dígitos verificadores do CNPJ (14 dígitos). */
export function cnpjValido(texto: string | null | undefined): boolean {
  const d = somenteDigitos(texto);
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const digito = (base: string): number => {
    let pesos = base.length - 7; // 5 para o 1º dígito, 6 para o 2º
    let soma = 0;
    for (const c of base) {
      soma += Number(c) * pesos--;
      if (pesos < 2) pesos = 9;
    }
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const d1 = digito(d.slice(0, 12));
  const d2 = digito(d.slice(0, 12) + d1);
  return d.endsWith(`${d1}${d2}`);
}

/** 1133334444 → (11) 3333-4444 · 11988887777 → (11) 98888-7777. */
export function formatarTelefone(texto: string | null | undefined): string {
  const d = somenteDigitos(texto).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  const ddd = d.slice(0, 2);
  const resto = d.slice(2);
  const corte = resto.length > 8 ? 5 : 4;
  return resto.length > corte ? `(${ddd}) ${resto.slice(0, corte)}-${resto.slice(corte)}` : `(${ddd}) ${resto}`;
}
