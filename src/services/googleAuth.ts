import { GOOGLE_CLIENT_ID, GOOGLE_SCOPE } from './defaults';
import { storage } from './storage';
import type { UserInfo } from '../types';

export function getClientId(): string {
  const override = storage.getClientIdOverride();
  return (override || GOOGLE_CLIENT_ID || '').trim();
}

export function isClientIdConfigured(): boolean {
  const c = getClientId();
  return c.length > 0 && !/ВАШ|YOUR|…/.test(c) && /\.apps\.googleusercontent\.com$/.test(c);
}

export async function waitForGoogleSdk(timeout = 8000): Promise<void> {
  if (typeof window === 'undefined') throw new Error('Нет window');
  if (window.google?.accounts?.oauth2) return;
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const timer = setInterval(() => {
      if (window.google?.accounts?.oauth2) {
        clearInterval(timer);
        resolve();
      } else if (Date.now() - start > timeout) {
        clearInterval(timer);
        reject(new Error('Библиотека Google не загрузилась. Проверьте блокировщики и интернет.'));
      }
    }, 100);
  });
}

export interface TokenClient {
  requestAccessToken(opts?: { prompt?: string }): void;
}

export function requestToken(interactive = true): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!window.google?.accounts?.oauth2) {
      reject(new Error('Библиотека Google ещё не загрузилась'));
      return;
    }
    let settled = false;
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: getClientId(),
      scope: GOOGLE_SCOPE,
      callback: (r: { access_token?: string; error?: string; error_description?: string }) => {
        if (settled) return;
        settled = true;
        if (r?.access_token) resolve(r.access_token);
        else reject(r || new Error('Не удалось получить токен'));
      },
      error_callback: (e: { error?: string; type?: string; message?: string }) => {
        if (!settled) {
          settled = true;
          reject(e);
        }
      },
    });
    try {
      client.requestAccessToken({ prompt: interactive ? 'consent' : '' });
    } catch (e) {
      if (!settled) {
        settled = true;
        reject(e);
      }
    }
  });
}

export async function silentSignIn(): Promise<string | null> {
  try {
    await waitForGoogleSdk();
    return await requestToken(false);
  } catch {
    return null;
  }
}

export async function fetchUserInfo(accessToken: string): Promise<UserInfo | null> {
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    return (await res.json()) as UserInfo;
  } catch {
    return null;
  }
}

export function revokeToken(accessToken: string) {
  try {
    if (window.google?.accounts?.oauth2) {
      window.google.accounts.oauth2.revoke(accessToken, () => {});
    }
  } catch {
    // ignore
  }
}

export function loadGoogleScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') return resolve();
    if (document.getElementById('google-gsi')) return resolve();
    const script = document.createElement('script');
    script.id = 'google-gsi';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Не удалось загрузить Google Identity Services'));
    document.head.appendChild(script);
  });
}
