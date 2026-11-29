import { requireOptionalNativeModule, type EventSubscription } from 'expo';
import { Platform } from 'react-native';

type FocusEvent = { hasFocus: boolean; multiWindow: boolean };

type ExamGuardNative = {
  startGuard(): Promise<boolean>;
  stopGuard(): Promise<void>;
  isInMultiWindowMode(): boolean;
  getLockTaskState(): number;
  startLockTask(): Promise<boolean>;
  stopLockTask(): Promise<boolean>;
  clearClipboard(): Promise<boolean>;
  addListener(event: 'onWindowFocusChange', listener: (e: FocusEvent) => void): EventSubscription;
};

/**
 * Módulo nativo de vigilancia (solo Android, solo en la app compilada).
 * En Expo Go o en iPhone vale `null` y la app usa la vigilancia básica.
 */
export const ExamGuard: ExamGuardNative | null =
  Platform.OS === 'android' ? requireOptionalNativeModule<ExamGuardNative>('ExamGuard') : null;
