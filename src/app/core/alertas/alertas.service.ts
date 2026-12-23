import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, map } from 'rxjs';

import { environment } from '../../../environments/environment';
import { Pagina } from '../models/comum.models';

export type ImportanciaAlerta = 'ALTA' | 'MEDIA' | 'BAIXA';
export type PeriodicidadeAlerta = 'A_CADA_LOGIN' | 'DIARIA' | 'SEMANAL';
export type SituacaoAlerta = 'ABERTO' | 'RESOLVIDO';
export type OrdemAlerta = 'IMPORTANCIA' | 'DATA';

export const IMPORTANCIAS: ImportanciaAlerta[] = ['ALTA', 'MEDIA', 'BAIXA'];
export const PERIODICIDADES: PeriodicidadeAlerta[] = ['A_CADA_LOGIN', 'DIARIA', 'SEMANAL'];

export const ROTULO_IMPORTANCIA: Record<ImportanciaAlerta, string> = {
  ALTA: 'Alta',
  MEDIA: 'Média',
  BAIXA: 'Baixa',
};

export const COR_IMPORTANCIA: Record<ImportanciaAlerta, string> = {
  ALTA: 'bg-red-100 text-red-700',
  MEDIA: 'bg-amber-100 text-amber-800',
  BAIXA: 'bg-sky-100 text-sky-700',
};

export const ROTULO_PERIODICIDADE: Record<PeriodicidadeAlerta, string> = {
  A_CADA_LOGIN: 'A cada login',
  DIARIA: 'Uma vez por dia',
  SEMANAL: 'Uma vez por semana',
};

export interface Alerta {
  id: number;
  nome: string;
  descricao: string;
  /** Atual, se aberto; a última que teve, se resolvido. */
  importancia: ImportanciaAlerta;
  ativo: boolean;
  periodicidade: PeriodicidadeAlerta;
  situacao: SituacaoAlerta;
  criadoEm: string;
  encerradoEm: string | null;
  /** Quando o usuário logado descartou (null se não descartou). */
  descartadoEm: string | null;
  produto: {
    id: number;
    sku: string;
    nome: string;
    unidade: string;
    quantidade: number;
    estoqueMinimo: number;
    sugestaoReposicao: number | null;
  };
}

export interface FiltroAlertas {
  busca?: string | null;
  importancia?: ImportanciaAlerta | null;
  situacao?: SituacaoAlerta | null;
  ativo?: boolean | null;
  ordem?: OrdemAlerta;
  direcao?: 'ASC' | 'DESC';
  page?: number;
  size?: number;
}

/** Máximo de ids que o backend aceita por chamada. */
const MAXIMO_IDS = 1000;

/** /api/alertas (ADMIN e GERENTE). O descarte é de cada usuário; ativo e periodicidade valem para todos. */
@Injectable({ providedIn: 'root' })
export class AlertasService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/alertas`;

  /** Só em memória: recarregar a página não conta como login. */
  private acabouDeEntrar = false;

  /** Chamado pelo AuthService quando começa uma nova sessão. */
  registrarLogin(): void {
    this.acabouDeEntrar = true;
  }

  /** true uma única vez depois de cada login. */
  consumirLogin(): boolean {
    const v = this.acabouDeEntrar;
    this.acabouDeEntrar = false;
    return v;
  }

  listar(f: FiltroAlertas): Observable<Pagina<Alerta>> {
    let params = new HttpParams()
      .set('page', f.page ?? 0)
      .set('size', f.size ?? 20)
      .set('ordem', f.ordem ?? 'IMPORTANCIA')
      .set('direcao', f.direcao ?? 'DESC');
    if (f.busca) params = params.set('busca', f.busca);
    if (f.importancia) params = params.set('importancia', f.importancia);
    if (f.situacao) params = params.set('situacao', f.situacao);
    if (f.ativo !== null && f.ativo !== undefined) params = params.set('ativo', f.ativo);
    return this.http.get<Pagina<Alerta>>(this.url, { params });
  }

  /** O que mostrar no login, já sem os descartados e fora da periodicidade. */
  pendentes(): Observable<Alerta[]> {
    return this.http.get<Alerta[]>(`${this.url}/pendentes`);
  }

  /** Registra que foram mostrados (base da periodicidade). */
  registrarExibicao(ids: number[]): Observable<void> {
    return this.enviarIds('exibidos', ids);
  }

  descartar(ids: number[]): Observable<void> {
    return this.enviarIds('descartar', ids);
  }

  /** Desfaz o descarte do usuário logado. */
  restaurar(id: number): Observable<Alerta> {
    return this.http.post<Alerta>(`${this.url}/${id}/restaurar`, null);
  }

  configurar(id: number, dados: Pick<Alerta, 'ativo' | 'periodicidade'>): Observable<Alerta> {
    return this.http.patch<Alerta>(`${this.url}/${id}`, dados);
  }

  private enviarIds(acao: 'exibidos' | 'descartar', ids: number[]): Observable<void> {
    const lotes: number[][] = [];
    for (let i = 0; i < ids.length; i += MAXIMO_IDS) lotes.push(ids.slice(i, i + MAXIMO_IDS));
    return forkJoin(lotes.map((lote) => this.http.post<void>(`${this.url}/${acao}`, { ids: lote }))).pipe(
      map(() => undefined),
    );
  }
}
