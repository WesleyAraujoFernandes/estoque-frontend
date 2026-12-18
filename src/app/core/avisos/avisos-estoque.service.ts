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
  /** Número de WhatsApp gravado, só dígitos com o código do país (ex.: 5511987654321). */
  whatsapp: string | null;
  canaisDisponiveis: CanalAviso[];
  /** Sem SMTP configurado no servidor, os e-mails só vão para o log. */
  emailConfigurado: boolean;
  /** Sem a API da Meta configurada no servidor, as mensagens de WhatsApp só vão para o log. */
  whatsappConfigurado: boolean;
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
  /** Com DDD, em qualquer formatação; obrigatório se o canal WHATSAPP estiver marcado. */
  whatsapp: string | null;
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

/** 5511987654321 -> (11) 98765-4321; de outro país: +código e o resto. */
export function formatarWhatsapp(numero: string | null): string {
  if (!numero) return '';
  if (numero.startsWith('55') && (numero.length === 12 || numero.length === 13)) {
    const local = numero.slice(4);
    return `(${numero.slice(2, 4)}) ${local.slice(0, -4)}-${local.slice(-4)}`;
  }
  return '+' + numero;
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

  enviarTeste(canal: CanalAviso): Observable<{ entregue: boolean; mensagem: string }> {
    return this.http.post<{ entregue: boolean; mensagem: string }>(`${this.url}/preferencias/teste`, {}, {
      params: { canal },
    });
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
