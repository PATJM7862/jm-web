import { PDFDocument } from 'pdf-lib';
import { ProcessedImage } from './types';

export interface PdfBuildMetadata {
  title: string;
  author?: string;
  subject?: string;
}

/**
 * Builds an ordered PDF document from processed images using pdf-lib.
 * Each page matches the natural pixel dimensions of its image.
 */
export async function buildPdfFromImages(
  images: readonly ProcessedImage[],
  metadata: PdfBuildMetadata,
  onPageEmbedded?: (embeddedCount: number, total: number) => void
): Promise<Uint8Array> {
  if (images.length === 0) {
    throw new Error('没有可用于生成 PDF 的图片');
  }

  const ordered = [...images].sort((a, b) => a.index - b.index);
  const pdfDoc = await PDFDocument.create();

  pdfDoc.setTitle(metadata.title);
  if (metadata.author) {
    pdfDoc.setAuthor(metadata.author);
  }
  if (metadata.subject) {
    pdfDoc.setSubject(metadata.subject);
  }
  pdfDoc.setCreator('jm-web (pdf-lib)');

  for (let i = 0; i < ordered.length; i++) {
    const item = ordered[i];
    const embedded =
      item.mimeType === 'image/png'
        ? await pdfDoc.embedPng(item.bytes)
        : await pdfDoc.embedJpg(item.bytes);

    const { width, height } = embedded.scale(1);
    const page = pdfDoc.addPage([width, height]);
    page.drawImage(embedded, {
      x: 0,
      y: 0,
      width,
      height
    });

    onPageEmbedded?.(i + 1, ordered.length);
  }

  return pdfDoc.save();
}
