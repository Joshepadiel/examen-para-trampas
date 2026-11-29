import * as ScreenCapture from 'expo-screen-capture';
import { useEffect, useRef } from 'react';
import { AppState, Dimensions, Platform, useWindowDimensions } from 'react-native';

import { ExamGuard } from '../../modules/exam-guard';
import type { ProctorEventKind } from './events';

type Options = {
  enabled: boolean;
  onEvent: (kind: ProctorEventKind, detail?: string) => void;
};

/** ¿Está disponible la vigilancia nativa completa (app compilada en Android)? */
export const hasNativeGuard = ExamGuard !== null;

/**
 * Vigilancia del examen en el celular. Detecta:
 *  - salir de la app (ir a otra app, al inicio, apagar pantalla),
 *  - abrir notificaciones / centro de control / ventanas flotantes encima,
 *  - capturas de pantalla (y las bloquea en Android),
 *  - pantalla dividida o ventana reducida.
 *
 * En la app compilada de Android, además: oculta las ventanas flotantes de
 * otras apps, fija la app en pantalla y borra el portapapeles.
 */
export function useProctoring({ enabled, onEvent }: Options) {
  const onEventRef = useRef(onEvent);
  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  // --- Salir de la app / perder el foco -------------------------------
  useEffect(() => {
    if (!enabled) return;
    const emit = (k: ProctorEventKind, d?: string) => onEventRef.current(k, d);

    let leftAt: number | null = null; // fue al fondo (otra app)
    let inactiveAt: number | null = null; // iOS: centro de control, notificaciones...
    let blurAt: number | null = null; // Android: algo se puso encima
    let blurWasSplit = false;
    // Al empezar se muestran diálogos del sistema (fijar app): no contarlos.
    let ignoreFocusUntil = Date.now() + 6000;

    const subs: { remove: () => void }[] = [
      AppState.addEventListener('change', (state) => {
        const now = Date.now();
        if (state === 'background') {
          if (leftAt === null) {
            leftAt = now;
            emit('salio_app');
          }
          inactiveAt = null;
          blurAt = null;
        } else if (state === 'inactive') {
          if (inactiveAt === null) inactiveAt = now;
        } else if (state === 'active') {
          if (leftAt !== null) {
            const secs = Math.round((now - leftAt) / 1000);
            leftAt = null;
            emit('regreso', `Estuvo fuera ${secs} s`);
            // Lo que haya copiado afuera ya no se puede pegar.
            ExamGuard?.clearClipboard().catch(() => {});
          } else if (inactiveAt !== null && now - inactiveAt > 700) {
            emit('perdio_foco', 'Abrió el centro de control o las notificaciones');
          }
          inactiveAt = null;
        }
      }),
    ];

    const onBlur = (multiWindow: boolean) => {
      if (Date.now() < ignoreFocusUntil) return;
      if (blurAt === null) {
        blurAt = Date.now();
        blurWasSplit = multiWindow;
      }
    };
    const onFocus = (multiWindow: boolean) => {
      if (blurAt !== null && leftAt === null && Date.now() - blurAt > 400) {
        if (multiWindow || blurWasSplit) {
          emit('pantalla_dividida', 'Usó otra app en pantalla dividida');
        } else {
          emit('perdio_foco', 'Abrió notificaciones o una ventana flotante');
        }
        ExamGuard?.clearClipboard().catch(() => {});
      }
      blurAt = null;
      blurWasSplit = false;
    };

    if (ExamGuard) {
      // App compilada: vigilancia nativa completa.
      ExamGuard.startGuard().catch(() => {});
      ExamGuard.clearClipboard().catch(() => {});
      ExamGuard.startLockTask()
        .catch(() => false)
        .finally(() => {
          ignoreFocusUntil = Date.now() + 1500;
        });
      subs.push(
        ExamGuard.addListener('onWindowFocusChange', (e) => (e.hasFocus ? onFocus(e.multiWindow) : onBlur(e.multiWindow))),
      );
    } else if (Platform.OS === 'android') {
      // Expo Go: solo lo que da React Native (puede no llegar en Expo Go).
      ignoreFocusUntil = 0;
      subs.push(
        AppState.addEventListener('blur', () => onBlur(false)),
        AppState.addEventListener('focus', () => onFocus(false)),
      );
    }

    return () => {
      subs.forEach((s) => s.remove());
      if (ExamGuard) {
        ExamGuard.stopGuard().catch(() => {});
        ExamGuard.stopLockTask().catch(() => {});
      }
    };
  }, [enabled]);

  // --- Pantalla dividida (revisión periódica en la app compilada) ---------
  useEffect(() => {
    if (!enabled || !ExamGuard) return;
    let wasSplit = false;
    const id = setInterval(() => {
      let split = false;
      try {
        split = ExamGuard?.isInMultiWindowMode() ?? false;
      } catch {
        split = false;
      }
      if (split && !wasSplit) onEventRef.current('pantalla_dividida', 'Activó la pantalla dividida');
      wasSplit = split;
    }, 2000);
    return () => clearInterval(id);
  }, [enabled]);

  // --- Capturas de pantalla ---------------------------------------------
  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    const KEY = 'examen';
    ScreenCapture.preventScreenCaptureAsync(KEY).catch(() => {});
    if (Platform.OS === 'ios') {
      // Oculta el examen en el selector de apps (para que no se vea al cambiar).
      ScreenCapture.enableAppSwitcherProtectionAsync(0.9).catch(() => {});
    }
    let sub: { remove: () => void } | null = null;
    try {
      sub = ScreenCapture.addScreenshotListener(() => onEventRef.current('captura_pantalla'));
    } catch {
      sub = null;
    }
    return () => {
      sub?.remove();
      ScreenCapture.allowScreenCaptureAsync(KEY).catch(() => {});
      if (Platform.OS === 'ios') ScreenCapture.disableAppSwitcherProtectionAsync().catch(() => {});
    };
  }, [enabled]);

  // --- Pantalla dividida / ventana reducida (sin módulo nativo) -----------
  const { width, height } = useWindowDimensions();
  const wasSmall = useRef(false);
  useEffect(() => {
    if (!enabled || Platform.OS === 'web' || ExamGuard) return;
    const screen = Dimensions.get('screen');
    const small = width < screen.width * 0.8 || height < screen.height * 0.6;
    if (small && !wasSmall.current) {
      onEventRef.current('pantalla_dividida', `Ventana de ${Math.round(width)}×${Math.round(height)}`);
    }
    wasSmall.current = small;
  }, [enabled, width, height]);
}

/**
 * Devuelve el texto que se agregó de una sola vez al cambiar una respuesta.
 * Sirve para detectar texto pegado (o insertado desde el portapapeles del teclado).
 */
export function insertedChunk(before: string, after: string): string {
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  let endB = before.length;
  let endA = after.length;
  while (endB > start && endA > start && before[endB - 1] === after[endA - 1]) {
    endB--;
    endA--;
  }
  return after.slice(start, endA);
}

/** ¿El texto insertado parece pegado y no escrito? (varias palabras de golpe o un trozo largo) */
export function looksPasted(chunk: string): boolean {
  const c = chunk.trim();
  return c.length >= 15 || (c.length >= 6 && /\s/.test(c));
}
