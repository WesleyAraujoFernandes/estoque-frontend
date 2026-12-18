import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';

export type CanalAviso = 'EMAIL' | 'SMS' | 'WHATSAPP';
/** INTERVALO: a cada N horas. DIARIO: todo dia no horário. */
export type ModoAviso = 'INTERVALO' | 'DIARIO';

export const ROTULO_CANAL: Record<CanalAviso, string> = {
  EMAIL: 'E-mail',
  SMS: 'SMS (mensagem de celular)',
  WHATSAPP: 'WhatsApp',
};

export const INTERVALOS_HORAS = [1, 2, 3, 4, 6, 8, 12, 24];

export interface PreferenciaAviso {
  ativo: boolean;
  canais: CanalAviso[];
  modo: ModoAviso;
  intervaloHoras: number | null;
  /** "08:00:00" */
  horario: string | null;
  /** Para onde vai o e-mail (o do cadastro). */
  email: string;
  canaisDisponiveis: CanalAviso[];
  /** Sem SMTP configurado no servidor, os e-mails só vão para o log. */
  emailConfigurado: boolean;
  ultimoEnvioEm: string | null;
  ultimoErro: string | null;
  /** Próximo aviso, se houver produto pendente (null com o aviso desligado). */
  proximoEnvioEm: string | null;
  produtosPendentes: number;
  aguardandoConfirmacao: number;
}

export interface SalvarPreferenciaAviso {
  ativo: boolean;
  canais: CanalAviso[];
  modo: ModoAviso;
  intervaloHoras: number | null;
  /** "08:00" */
  horario: string | null;
}

export interface ProdutoAvisado {
  id: number;
  nome: string;
  quantidade: number;
  estoqueMinimo: number;
}

/** Aviso enviado e ainda não confirmado. */
export interface AvisoPendente {
  enviadoEm: string | null;
  produtos: ProdutoAvisado[];
}

@Injectable({ providedIn: 'root' })
export class AvisosEstoqueService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/avisos-estoque`;

  preferencias(): Observable<PreferenciaAviso> {
    return this.http.get<PreferenciaAviso>(`${this.url}/preferencias`);
  }

  salvar(p: SalvarPreferenciaAviso): Observable<PreferenciaAviso> {
    return this.http.put<PreferenciaAviso>(`${this.url}/preferencias`, p);
  }

  enviarTeste(): Observable<{ entregue: boolean; mensagem: string }> {
    return this.http.post<{ entregue: boolean; mensagem: string }>(`${this.url}/preferencias/teste`, {});
  }

  pendente(): Observable<AvisoPendente> {
    return this.http.get<AvisoPendente>(`${this.url}/pendente`);
  }

  confirmar(): Observable<void> {
    return this.http.post<void>(`${this.url}/confirmar`, {});
  }

  /** Pelo link da mensagem, sem login. */
  confirmarPorLink(token: string): Observable<{ nome: string; produtos: number }> {
    return this.http.post<{ nome: string; produtos: number }>(`${this.url}/confirmar-link`, { token });
  }
}
