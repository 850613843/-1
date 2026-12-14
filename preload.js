/* ============================================================
 * preload.js — 渲染层与本机能力的唯一桥
 * 只暴露 DWG 转换，其余一律不开放，保持 contextIsolation + sandbox
 * ============================================================ */
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('nativeBridge', {
  isDesktop: true,
  /** @param {string} name 原始文件名 @param {Uint8Array} bytes 文件内容 */
  convertDwg: (name, bytes) => ipcRenderer.invoke('dwg-to-dxf', { name, bytes })
});
