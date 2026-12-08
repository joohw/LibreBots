import AsyncStorage from '@react-native-async-storage/async-storage';

const storageKey = 'librebots.server-url';

export function parseServerUrl(value: string): URL | null {
  try {
    const url = new URL(value.trim());
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

export async function loadServerUrl() {
  const configuredUrl = parseServerUrl(process.env.EXPO_PUBLIC_LIBREBOTS_URL ?? '');
  const savedUrl = await AsyncStorage.getItem(storageKey).catch(() => null);
  return parseServerUrl(savedUrl ?? '') ?? configuredUrl;
}

export function saveServerUrl(url: URL) {
  return AsyncStorage.setItem(storageKey, url.href);
}
