export interface ReceiptItem { name: string; amount: number; }
export interface Receipt { storeName: string | null; date: string | null; total: number | null; items: ReceiptItem[]; }
export interface TextReceiptDetails { receipt: Receipt; warnings: string[]; unclassified: string[]; text: string; }
export interface OCRBlock { x: number; y: number; w: number; h: number; text: string; confidence: number; }
export interface ReceiptDetails extends TextReceiptDetails { blocks: OCRBlock[]; }
export interface OperationOptions { signal?: AbortSignal; }
export interface JsonOptions extends OperationOptions { format?: 'json'; }
export interface CsvOptions extends OperationOptions { format: 'csv'; bom?: boolean; excelSafe?: boolean; }
export type OutputOptions = JsonOptions | CsvOptions;
export interface ParserOptions {
 maxSide?: number;
 onProgress?: (message: string) => void;
 modelUrls?: { det?: string; rec?: string; dict?: string };
 wasmPaths?: string;
 cache?: boolean;
 timeoutMs?: number;
 executionProvider?: 'auto' | 'webgpu' | 'wasm';
 worker?: boolean;
 workerFactory?: () => Worker;
 onDownloadProgress?: (event: { url: string; loaded: number; total: number | null }) => void;
 preprocess?: { crop?: boolean; deskew?: boolean; perspective?: boolean; contrast?: boolean; tileAspectRatio?: number };
}
export interface ReceiptParser {
 ready(options?: OperationOptions): Promise<void>;
 parseDetailed(image: Blob, options?: OperationOptions): Promise<ReceiptDetails>;
 parse(image: Blob, options?: JsonOptions): Promise<Receipt>;
 parse(image: Blob, options: CsvOptions): Promise<string>;
 parse(image: Blob, options: OutputOptions): Promise<Receipt | string>;
 dispose(): Promise<void>;
}
export function createReceiptParser(options?: ParserOptions): ReceiptParser;
export function parseReceipt(image: Blob, options?: JsonOptions): Promise<Receipt>;
export function parseReceipt(image: Blob, options: CsvOptions): Promise<string>;
export function parseReceipt(image: Blob, options: OutputOptions): Promise<Receipt | string>;
export function disposeReceiptParser(): Promise<void>;
export function parseReceiptText(text: string, options?: JsonOptions): Receipt;
export function parseReceiptText(text: string, options: CsvOptions): string;
export function parseReceiptText(text: string, options: OutputOptions): Receipt | string;
export function parseReceiptTextDetailed(text: string, blocks?: OCRBlock[]): TextReceiptDetails;
export function toCSV(receipt: Receipt, options?: Omit<CsvOptions,'format'|'signal'>): string;
