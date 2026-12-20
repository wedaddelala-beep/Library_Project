import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

export type AppLanguage = 'ar' | 'en';

let language: AppLanguage = 'ar';
const listeners = new Set<() => void>();

const applyDocumentLanguage = (next: AppLanguage) => {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  document.documentElement.lang = next;
  document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr';
  document.body.dir = next === 'ar' ? 'rtl' : 'ltr';
};

export const getLanguage = (): AppLanguage => language;

export const setAppLanguage = (next: AppLanguage) => {
  if (language === next) return;
  language = next;
  applyDocumentLanguage(next);
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

// يجعل أي مكوّن نصّي يعيد الرسم فور تغيير اللغة حتى لو لم تتغيّر خصائصه.
export const useAppLanguage = (): AppLanguage => useSyncExternalStore(subscribe, getLanguage, getLanguage);
