"use strict";

const { contextBridge, ipcRenderer, webUtils } = require("electron");

/**
 * جسر آمن بين واجهة React وعملية Electron الرئيسية.
 * contextIsolation مفعّل، ولا تُتاح أي وحدات Node للواجهة.
 */
contextBridge.exposeInMainWorld("algAPI", {
  isDesktop: true,

  // التحكم بالنافذة المخصصة (Frameless)
  minimize: () => ipcRenderer.send("window:minimize"),
  toggleMaximize: () => ipcRenderer.send("window:toggleMaximize"),
  close: () => ipcRenderer.send("window:close"),

  // الملفات
  openFiles: (opts) => ipcRenderer.invoke("files:open", opts || {}),
  getPathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file) || "";
    } catch {
      return "";
    }
  },

  // التسمية والحفظ التلقائي
  allocateNames: (count, ext) => ipcRenderer.invoke("artifact:allocate", { count, ext }),
  saveArtifact: (payload) => ipcRenderer.invoke("artifact:save", payload),

  // الترخيص
  licenseState: () => ipcRenderer.invoke("license:state"),
  licenseActivate: (code) => ipcRenderer.invoke("license:activate", code),

  // الطباعة
  getPrinters: () => ipcRenderer.invoke("print:getPrinters"),
  printCurrent: (options) => ipcRenderer.invoke("print:current", options),

  // خدمات النظام
  openExternal: (url) => ipcRenderer.invoke("shell:openExternal", url),
  copyText: (text) => ipcRenderer.invoke("clipboard:write", text),
  getVersion: () => ipcRenderer.invoke("app:version"),
});
