import { Platform } from 'react-native';
import Constants from 'expo-constants';

const trimTrailingSlash = (value: string) => value.trim().replace(/\/+$/, '');

function getServerOrigin() {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  if (configured?.trim()) {
    return trimTrailingSlash(configured).replace(/\/api$/i, '');
  }

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const protocol = window.location.protocol === 'https:' ? 'https:' : 'http:';
    return `${protocol}//${window.location.hostname}:5000`;
  }

  const config = Constants as any;
  const hostUri = config.expoConfig?.hostUri
    || config.expoConfig?.debuggerHost
    || config.manifest?.debuggerHost
    || config.manifest2?.extra?.expoClient?.hostUri
    || '';
  const host = String(hostUri).split(':')[0] || '127.0.0.1';
  return `http://${host}:5000`;
}

export const SERVER_URL = getServerOrigin();
export const API_BASE_URL = `${SERVER_URL}/api`;
