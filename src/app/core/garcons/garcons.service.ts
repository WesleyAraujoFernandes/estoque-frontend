import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { environment } from '../../../environments/environment';
import { Pagina } from '../models/comum.models';

export type Turno = 'MANHA' | 'TARDE' | 'NOITE';
export type DiaSemana = 'SEG' | 'TER' | 'QUA' | 'QUI' | 'SEX' | 'SAB' | 'DOM';
export type MotivoDesconto = 'QUEBRA_UTENSILIO' | 'OUTRO';

export const TURNOS: Turno[] = ['MANHA', 'TARDE', 'NOITE'];
export const DIAS_SEMANA: DiaSemana[] = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB', 'DOM'];
export const MOTIVOS_DESCONTO: MotivoDesconto[] = ['QUEBRA_UTENSILIO', 'OUTRO'];
export const COMISSAO_PADRAO = 10;

export const ROTULO_TURNO: Record<Turno, string> = { MANHA: 'Manhã', TARDE: 'Tarde', NOITE: 'Noite' };

export const ROTULO_DIA: Record<DiaSemana, string> = {
  SEG: 'Segunda',
  TER: 'Terça',
  QUA: 'Quarta',
  QUI: 'Quinta',
  SEX: 'Sexta',
  SAB: 'Sábado',
  DOM: 'Domingo',
};

export const ROTULO_MOTIVO: Record<MotivoDesconto, string> = {
  QUEBRA_UTENSILIO: 'Quebra de utensílio',
  OUTRO: 'Outro motivo',
};

export interface GarcomDados {
  nome: string;
  turnoPreferencial: Turno;
  /** Em porcentagem: 10 = 10%. */
  comissaoPadrao: number;
  /** Só os turnos com porcentagem própria. */
  comissoesPorTurno: Partial<Record<Turno, number>>;
  diasTrabalho: DiaSemana[];
  /** Só os dias com porcentagem própria. */
  comissoesPorDia: Partial<Record<DiaSemana, number>>;
  /** Mensal; null se recebe só comissão. */
  salarioFixo: number | null;
}

export interface Garcom extends GarcomDados {
  id: number;
  ativo: boolean;
  criadoEm: string;
}

export interface DescontoDados {
  motivo: MotivoDesconto;
  descricao: string;
  valor: number;
  /** AAAA-MM-DD */
  data: string;
}

export interface Desconto extends DescontoDados {
  id: number;
  lancadoEm: string;
  lancadoPor: string | null;
  canceladoEm: string | null;
  canceladoPor: string | null;
}

/** /api/garcons (só ADMIN e GERENTE). */
@Injectable({ providedIn: 'root' })
export class GarconsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/garcons`;

  listarTodos(): Observable<Garcom[]> {
    return this.http
      .get<Pagina<Garcom>>(this.url, { params: { size: 1000, sort: 'nome,asc' } })
      .pipe(map((p) => p.content));
  }

  buscar(id: number): Observable<Garcom> {
    return this.http.get<Garcom>(`${this.url}/${id}`);
  }

  criar(dados: GarcomDados): Observable<Garcom> {
    return this.http.post<Garcom>(this.url, dados);
  }

  atualizar(id: number, dados: GarcomDados): Observable<Garcom> {
    return this.http.put<Garcom>(`${this.url}/${id}`, dados);
  }

  alterarStatus(id: number, ativo: boolean): Observable<Garcom> {
    return this.http.patch<Garcom>(`${this.url}/${id}/${ativo ? 'ativar' : 'inativar'}`, null);
  }

  /** Mais recentes primeiro, inclusive os cancelados. */
  descontos(garcomId: number, page: number): Observable<Pagina<Desconto>> {
    return this.http.get<Pagina<Desconto>>(`${this.url}/${garcomId}/descontos`, { params: { page, size: 10 } });
  }

  lancarDesconto(garcomId: number, dados: DescontoDados): Observable<Desconto> {
    return this.http.post<Desconto>(`${this.url}/${garcomId}/descontos`, dados);
  }

  cancelarDesconto(garcomId: number, descontoId: number): Observable<Desconto> {
    return this.http.post<Desconto>(`${this.url}/${garcomId}/descontos/${descontoId}/cancelar`, null);
  }
}
