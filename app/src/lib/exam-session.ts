import type { JoinResult, SubmitResult } from './types';

/**
 * Datos del examen en curso, en memoria.
 * Se guardan aquí (y no se vuelven a pedir al servidor) porque cada vez que
 * el alumno "vuelve a entrar" el servidor lo registra como sospecha.
 */
let current: JoinResult | null = null;
let lastResult: (SubmitResult & { title: string }) | null = null;

export const examSession = {
  set(data: JoinResult) {
    current = data;
  },
  get(): JoinResult | null {
    return current;
  },
  clear() {
    current = null;
  },
  setResult(r: SubmitResult & { title: string }) {
    lastResult = r;
  },
  getResult() {
    return lastResult;
  },
};
