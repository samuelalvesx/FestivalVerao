import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

interface AttemptRecord {
  falhas: number;
  ultimaFalhaEm: number;
  bloqueadoAte: number;
  ciclosBloqueio: number;
}

const MAX_FAILED_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const BASE_LOCKOUT_MS = 15 * 60 * 1000;
const MAX_LOCKOUT_MS = 60 * 60 * 1000;
const MAX_TRACKED_KEYS = 10_000;

@Injectable()
export class LoginAttemptService {
  private readonly tentativas = new Map<string, AttemptRecord>();

  verificarBloqueio(chave: string, agora: number = Date.now()): void {
    const key = this.normalizarChave(chave);
    if (!key) {
      return;
    }

    const registro = this.tentativas.get(key);
    if (!registro) {
      return;
    }

    if (registro.bloqueadoAte > agora) {
      throw new HttpException(
        'Muitas tentativas de login. Aguarde alguns minutos e tente novamente.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (
      registro.bloqueadoAte === 0 &&
      agora - registro.ultimaFalhaEm > ATTEMPT_WINDOW_MS
    ) {
      this.tentativas.delete(key);
    }
  }

  registrarFalha(chave: string, agora: number = Date.now()): void {
    const key = this.normalizarChave(chave);
    if (!key) {
      return;
    }

    let registro = this.tentativas.get(key);

    if (registro && registro.bloqueadoAte > 0) {
      if (agora >= registro.bloqueadoAte) {
        const expirouEscalamento =
          agora - registro.bloqueadoAte > MAX_LOCKOUT_MS;
        registro = expirouEscalamento
          ? undefined
          : {
              falhas: 0,
              ultimaFalhaEm: agora,
              bloqueadoAte: 0,
              ciclosBloqueio: registro.ciclosBloqueio,
            };
      }
    } else if (registro && agora - registro.ultimaFalhaEm > ATTEMPT_WINDOW_MS) {
      registro = undefined;
    }

    if (!registro) {
      this.evictSeNecessario(agora);
      registro = {
        falhas: 0,
        ultimaFalhaEm: agora,
        bloqueadoAte: 0,
        ciclosBloqueio: 0,
      };
    }

    registro.falhas += 1;
    registro.ultimaFalhaEm = agora;

    if (registro.falhas >= MAX_FAILED_ATTEMPTS) {
      const duracaoLockout = Math.min(
        BASE_LOCKOUT_MS * 2 ** registro.ciclosBloqueio,
        MAX_LOCKOUT_MS,
      );
      registro.bloqueadoAte = agora + duracaoLockout;
      registro.ciclosBloqueio += 1;
      registro.falhas = 0;
    }

    // Reinsere para manter ordem LRU e evitar vazamento de memória sob ataques distribuídos
    this.tentativas.delete(key);
    this.tentativas.set(key, registro);
  }

  limparTentativas(chave: string): void {
    const key = this.normalizarChave(chave);
    if (key) {
      this.tentativas.delete(key);
    }
  }

  private normalizarChave(chave: string): string {
    return chave.trim().toLowerCase();
  }

  private evictSeNecessario(agora: number): void {
    if (this.tentativas.size < MAX_TRACKED_KEYS) {
      return;
    }

    for (const [key, item] of this.tentativas.entries()) {
      const bloqueioExpirado =
        item.bloqueadoAte > 0 && agora - item.bloqueadoAte > MAX_LOCKOUT_MS;
      const janelaExpirada =
        item.bloqueadoAte === 0 && agora - item.ultimaFalhaEm > ATTEMPT_WINDOW_MS;

      if (bloqueioExpirado || janelaExpirada) {
        this.tentativas.delete(key);
      }
      if (this.tentativas.size < MAX_TRACKED_KEYS) {
        return;
      }
    }

    const maisAntiga = this.tentativas.keys().next().value;
    if (maisAntiga !== undefined) {
      this.tentativas.delete(maisAntiga);
    }
  }
}
