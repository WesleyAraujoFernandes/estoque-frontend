/**
 * Exportação CSV no formato que o Excel em português abre direto (duplo clique):
 * separador ";", vírgula decimal, UTF-8 com BOM (para acentos) e quebra de linha CRLF.
 */

export type ValorCsv = string | number | boolean | null | undefined;

const decimal = new Intl.NumberFormat('pt-BR', { useGrouping: false, maximumFractionDigits: 2 });

function celula(v: ValorCsv): string {
  if (v === null || v === undefined) return '';
  let texto = typeof v === 'number' ? decimal.format(v) : typeof v === 'boolean' ? (v ? 'Sim' : 'Não') : v;
  // Evita que o Excel interprete o texto como fórmula (=, +, -, @ no início).
  if (typeof v === 'string' && /^[=+\-@]/.test(texto)) texto = `'${texto}`;
  return /[";\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

export function gerarCsv(cabecalho: string[], linhas: ValorCsv[][]): string {
  return [cabecalho, ...linhas].map((l) => l.map(celula).join(';')).join('\r\n');
}

/** Gera o CSV e dispara o download no navegador. */
export function baixarCsv(nomeArquivo: string, cabecalho: string[], linhas: ValorCsv[][]): void {
  const blob = new Blob(['\uFEFF' + gerarCsv(cabecalho, linhas)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nomeArquivo.endsWith('.csv') ? nomeArquivo : `${nomeArquivo}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** "2026-12-17T15:42:00-03:00" → "17/12/2026 15:42" (hora local do navegador). */
export function dataHoraCsv(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** "2026-12-17" → "17/12/2026". */
export function dataCsv(iso: string): string {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}
