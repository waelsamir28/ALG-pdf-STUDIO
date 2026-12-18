import type {
  ActivationResponse,
  LicenseState,
  PickedFile,
  PrinterInfo,
  SavedArtifact,
} from "./types";

export interface AlgAPI {
  isDesktop: true;
  minimize: () => void;
  toggleMaximize: () => void;
  close: () => void;
  openFiles: (opts: { kind: "pdf" | "images"; multiple: boolean }) => Promise<PickedFile[]>;
  allocateNames: (count: number, ext: string) => Promise<string[]>;
  saveArtifact: (payload: { name: string; bytes: Uint8Array }) => Promise<SavedArtifact>;
  getPrinters: () => Promise<PrinterInfo[]>;
  printCurrent: (options: Record<string, unknown>) => Promise<{ success: boolean; error?: string }>;
  licenseState: () => Promise<LicenseState>;
  licenseActivate: (code: string) => Promise<ActivationResponse>;
  openExternal: (url: string) => Promise<void>;
  copyText: (text: string) => Promise<void>;
  getVersion: () => Promise<string>;
  getPathForFile: (file: File) => string;
}

declare global {
  interface Window {
    algAPI?: AlgAPI;
  }
}


