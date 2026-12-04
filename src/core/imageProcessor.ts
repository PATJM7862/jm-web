import { ImageProcessor } from './types';
import { getSegmentationNum, stripExtension } from './scramble';

export function detectImageMime(bytes: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | 'unknown' {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return 'unknown';
}

/**
 * Browser Canvas / OffscreenCanvas image processor.
 * Handles WebP -> JPEG conversion (needed by pdf-lib) and JM slice descrambling.
 */
export class BrowserImageProcessor implements ImageProcessor {
  async processImage(
    rawBytes: Uint8Array,
    chapterId: string,
    filename: string,
    scrambleId: number
  ): Promise<{ bytes: Uint8Array; mimeType: 'image/jpeg' | 'image/png' }> {
    const detected = detectImageMime(rawBytes);
    const aid = Number.parseInt(chapterId, 10);
    const num = Number.isFinite(aid)
      ? getSegmentationNum(aid, stripExtension(filename), scrambleId)
      : 0;

    if (num === 0 && (detected === 'image/jpeg' || detected === 'image/png')) {
      return { bytes: rawBytes, mimeType: detected };
    }

    const bufferCopy = new Uint8Array(rawBytes.byteLength);
    bufferCopy.set(rawBytes);
    const blob = new Blob([bufferCopy], {
      type: detected === 'unknown' ? 'image/jpeg' : detected
    });
    const bitmap = await createImageBitmap(blob);

    try {
      const width = bitmap.width;
      const height = bitmap.height;

      const canvas = createWorkingCanvas(width, height);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('无法创建 2D Canvas 上下文');
      }

      if (num <= 1) {
        ctx.drawImage(bitmap, 0, 0);
      } else {
        const over = height % num;
        const baseSliceH = Math.floor(height / num);
        let dstY = 0;

        for (let i = 0; i < num; i++) {
          let srcH = baseSliceH;
          let srcY = height - srcH * (i + 1) - over;
          if (i === 0) {
            srcH += over;
          } else {
            srcY += over;
          }
          ctx.drawImage(bitmap, 0, srcY, width, srcH, 0, dstY, width, srcH);
          dstY += srcH;
        }
      }

      const outMime: 'image/jpeg' | 'image/png' =
        detected === 'image/png' ? 'image/png' : 'image/jpeg';
      const outBlob = await canvasToBlob(canvas, outMime, 0.92);
      const outBuffer = await outBlob.arrayBuffer();
      return {
        bytes: new Uint8Array(outBuffer),
        mimeType: outMime
      };
    } finally {
      bitmap.close();
    }
  }
}

/**
 * Lightweight processor for non-DOM environments (unit/integration tests).
 */
export class PassthroughImageProcessor implements ImageProcessor {
  async processImage(
    rawBytes: Uint8Array
  ): Promise<{ bytes: Uint8Array; mimeType: 'image/jpeg' | 'image/png' }> {
    const detected = detectImageMime(rawBytes);
    const mimeType = detected === 'image/png' ? 'image/png' : 'image/jpeg';
    return { bytes: rawBytes, mimeType };
  }
}

function createWorkingCanvas(width: number, height: number): OffscreenCanvas | HTMLCanvasElement {
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(width, height);
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

async function canvasToBlob(
  canvas: OffscreenCanvas | HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob> {
  if ('convertToBlob' in canvas) {
    return canvas.convertToBlob({ type: mimeType, quality });
  }
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Canvas 导出图片失败'));
      },
      mimeType,
      quality
    );
  });
}
