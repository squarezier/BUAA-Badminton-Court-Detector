'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function invoke(action, value) {
  return ipcRenderer.invoke(`courtwatch:${action}`, value).then(result => {
    if (!result.ok) throw new Error(result.error);
    return result.value;
  });
}

if (process.isMainFrame && location.href === 'courtwatch://app/index.html') contextBridge.exposeInMainWorld('courtWatch', Object.freeze({
  platform: process.platform,
  state: () => invoke('state'),
  onState: callback => {
    const receive = (_event, state) => callback(state);
    ipcRenderer.on('courtwatch:state', receive);
    return () => ipcRenderer.removeListener('courtwatch:state', receive);
  },
  onClearDraft: callback => {
    const receive = () => callback();
    ipcRenderer.on('courtwatch:clear-draft', receive);
    return () => ipcRenderer.removeListener('courtwatch:clear-draft', receive);
  },
  login: () => invoke('login'),
  logOut: () => invoke('log-out'),
  openVenue: id => invoke('open-venue', id),
  start: () => invoke('start'),
  pause: () => invoke('pause'),
  saveOptions: options => invoke('options', options),
  saveTheme: theme => invoke('theme', theme),
  exportInvitation: async (action, pixels) => {
    if ((action !== 'copy' && action !== 'save') || !(pixels instanceof Uint8ClampedArray) || !(pixels.buffer instanceof ArrayBuffer) ||
        pixels.byteLength !== 1080 * 1200 * 4 || pixels.buffer.byteLength !== pixels.byteLength) {
      throw new Error('约球卡的格式或尺寸无效。');
    }
    return invoke('export-invitation', { action, pixels });
  },
  saveTarget: (campus, target) => invoke('target', { campus, target }),
  connectPush: connection => invoke('push-connect', connection),
  testPush: () => invoke('push-test'),
  unlockPush: () => invoke('push-unlock'),
  disconnectPush: () => invoke('push-disconnect'),
  pushGuide: () => invoke('push-guide'),
}));
