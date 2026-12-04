import { buildPdfFromImages, PdfBuildMetadata } from '../pdfBuilder';
import { ProcessedImage } from '../types';

export interface PdfWorkerRequest {
  images: ProcessedImage[];
  metadata: PdfBuildMetadata;
}

export type PdfWorkerMessage =
  | { type: 'progress'; embedded: number; total: number }
  | { type: 'done'; pdfBytes: Uint8Array }
  | { type: 'error'; message: string };

self.onmessage = async (event: MessageEvent<PdfWorkerRequest>) => {
  try {
    const { images, metadata } = event.data;
    const pdfBytes = await buildPdfFromImages(images, metadata, (embedded, total) => {
      const msg: PdfWorkerMessage = { type: 'progress', embedded, total };
      self.postMessage(msg);
    });
    const doneMsg: PdfWorkerMessage = { type: 'done', pdfBytes };
    self.postMessage(doneMsg, { transfer: [pdfBytes.buffer] });
  } catch (err) {
    const errMsg: PdfWorkerMessage = {
      type: 'error',
      message: err instanceof Error ? err.message : 'PDF 生成失败'
    };
    self.postMessage(errMsg);
  }
};
