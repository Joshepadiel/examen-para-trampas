import * as ScreenCapture from 'expo-screen-capture';
import { useEffect, useRef } from 'react';
import { AppState, Dimensions, Platform, useWindowDimensions } from 'react-native';

import type { ProctorEventKind } from './events';

type Options = {
  enabled: boolean;
  onEvent: (kind: ProctorEventKind, detail?: string) => void;
};

/**
 * Vigilancia del examen en el celular. Detecta:
 *  - salir de la app (ir a otra app, al inicio, apagar pantalla),
 *  - abrir notificaciones / centro de control / ventanas flotantes encima,
 *  - capturas de pantalla (y las bloquea en Android),
 *  - pantalla dividida o ventana reducida.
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

    const subs = [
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
          } else if (inactiveAt !== null && now - inactiveAt > 700) {
            emit('perdio_foco', 'Abrió el centro de control o las notificaciones');
          }
          inactiveAt = null;
        }
      }),
    ];

    if (Platform.OS === 'android') {
      // En Android "blur" ocurre cuando algo tapa la app sin cerrarla:
      // barra de notificaciones, burbujas de chat, asistentes flotantes, etc.
      subs.push(
        AppState.addEventListener('blur', () => {
          if (blurAt === null) blurAt = Date.now();
        }),
        AppState.addEventListener('focus', () => {
          if (blurAt !== null && leftAt === null && Date.now() - blurAt > 500) {
            emit('perdio_foco', 'Abrió notificaciones o una ventana flotante');
          }
          blurAt = null;
        }),
      );
    }

    return () => subs.forEach((s) => s.remove());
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

  // --- Pantalla dividida / ventana flotante -------------------------------
  const { width, height } = useWindowDimensions();
  const wasSplit = useRef(false);
  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    const screen = Dimensions.get('screen');
    const split = width < screen.width * 0.8 || height < screen.height * 0.6;
    if (split && !wasSplit.current) {
      onEventRef.current('pantalla_dividida', `Ventana de ${Math.round(width)}×${Math.round(height)}`);
    }
    wasSplit.current = split;
  }, [enabled, width, height]);
}
