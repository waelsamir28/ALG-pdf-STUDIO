export type ToolId = "merge" | "split" | "images" | "toimages" | "organize" | "watermark";

export type View =
  | { name: "dashboard" }
  | { name: "reader" }
  | { name: "activate" }
  | { name: "tool"; tool: ToolId };

export type Theme = "dark" | "light";
export type ToastTone = "success" | "error" | "info";

export interface PickedFile {
  name: string;
  bytes: Uint8Array;
  size: number;
  path?: string;
}

export interface SavedArtifact {
  name: string;
  path?: string;
}

export interface ResultInfo {
  title?: string;
  note?: string;
  outputs: SavedArtifact[];
  openable?: PickedFile;
}

export type LicenseStatus = "trial" | "licensed" | "expired" | "tampered";

export interface LicenseState {
  status: LicenseStatus;
  hwid: string;
  trialDays: number;
  daysLeft: number;
  expiresAt?: string;
  activatedAt?: string;
  clockTampered?: boolean;
  message?: string;
}

export interface ActivationResponse {
  ok: boolean;
  state?: LicenseState;
  message?: string;
}

export type PaperSize = "A4" | "A3" | "A5" | "Letter";
export type DuplexMode = "simplex" | "longEdge" | "shortEdge";
export type PageOrientation = "auto" | "portrait" | "landscape";
export type PagesPerSheet = 1 | 2 | 4 | 6 | 9;

export interface PrintPreset {
  id: string;
  name: string;
  pagesPerSheet: PagesPerSheet;
  paper: PaperSize;
  orientation: PageOrientation;
  duplex: DuplexMode;
  color: boolean;
  booklet: boolean;
  hint?: string;
  custom?: boolean;
}

export interface PrinterInfo {
  name: string;
  displayName: string;
  description?: string;
  status?: number;
  isDefault: boolean;
}

export interface PrintSheet {
  cells: Array<string | null>;
}

export interface PrintJob {
  fileName: string;
  paper: PaperSize;
  orientation: "portrait" | "landscape";
  cols: number;
  rows: number;
  pagesPerSheet: number;
  color: boolean;
  duplex: DuplexMode;
  sheets: PrintSheet[];
  sourcePages: number;
  booklet: boolean;
}

export interface PrintJobOptions {
  copies: number;
  deviceName?: string;
}

export interface ToolProps {
  notify: (message: string, tone?: ToastTone) => void;
  onBack: () => void;
  onResult: (result: ResultInfo) => void;
}
