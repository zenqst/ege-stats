/* Синхронизация настроек через Google Диск пользователя (бессерверно).
   Файл ege-settings.json в папке EGE dashboard. */

import { state, store } from './state.js';

const DRIVE = 'https://www.googleapis.com/drive/v3';
const FOLDER_NAME = 'EGE dashboard';
const FILE_NAME = 'ege-settings.json';

export function hasDriveScope(){
  return !!(window.google && google.accounts && google.accounts.oauth2 && google.accounts.oauth2.hasGrantedScope &&
    state.accessToken && google.accounts.oauth2.hasGrantedScope(state.accessToken, 'https://www.googleapis.com/auth/drive.file'));
}

async function driveFetch(url, opts){
  const res = await fetch(url, {
    ...opts,
    headers: { Authorization: 'Bearer ' + state.accessToken, ...(opts && opts.headers ? opts.headers : {}) }
  });
  if (!res.ok) {
    const e = await res.json().catch(() => null);
    throw new Error((e && e.error && e.error.message) || ('HTTP ' + res.status));
  }
  return res;
}

async function ensureFolder(){
  const cached = store.get('ege_drive_folder');
  if (cached) return cached;
  const q = encodeURIComponent(`name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  const r = await driveFetch(`${DRIVE}/files?q=${q}&fields=files(id)`);
  const j = await r.json();
  let id = (j.files && j.files[0] && j.files[0].id) || null;
  if (!id) {
    const res = await driveFetch(`${DRIVE}/files?fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' })
    });
    id = (await res.json()).id;
  }
  store.set('ege_drive_folder', id);
  return id;
}

async function findFile(folderId){
  const q = encodeURIComponent(`name='${FILE_NAME}' and '${folderId}' in parents and trashed=false`);
  const r = await driveFetch(`${DRIVE}/files?q=${q}&fields=files(id,modifiedTime)`);
  const j = await r.json();
  return (j.files && j.files[0]) || null;
}

export async function pullSettings(){
  if (!hasDriveScope()) return null;
  const folderId = await ensureFolder();
  const f = await findFile(folderId);
  if (!f) return null;
  const r = await driveFetch(`${DRIVE}/files/${f.id}?alt=media`);
  const text = await r.text();
  try {
    const data = JSON.parse(text);
    return { data, modified: new Date(f.modifiedTime).getTime() };
  } catch (e) { return null; }
}

export async function pushSettings(){
  if (!hasDriveScope()) return false;
  const folderId = await ensureFolder();
  const f = await findFile(folderId);
  const payload = JSON.stringify({ updatedAt: Date.now(), settings: state.SETTINGS, theme: state.theme });
  if (f) {
    await driveFetch(`${DRIVE}/files/${f.id}?uploadType=media`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: payload
    });
  } else {
    const res = await driveFetch(`${DRIVE}/files?fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: FILE_NAME, mimeType: 'application/json', parents: [folderId] })
    });
    const d = await res.json();
    await driveFetch(`${DRIVE}/files/${d.id}?uploadType=media`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: payload
    });
  }
  return true;
}