import { ImageProcessor } from './types';
import { getSegmentationNum, stripExtension } from './scramble';

export function detectImageMime(
  bytes: Uint8Array
): 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif' | 'unknown' {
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
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46
  ) {
    return 'image/gif';
  }
  return 'unknown';
}

/**
 * Browser Canvas / OffscreenCanvas image processor.
 * Handles WebP/GIF -> JPEG conversion (needed by pdf-lib) and JM slice descrambling.
 */
export class BrowserImageProcessor implements ImageProcessor {
  async processImage(
    rawBytes: Uint8Array,
    chapterId: string,
    filename: string,
    scrambleId: number
  ): Promise<{ bytes: Uint8Array; mimeType: 'image/jpeg' | 'image/png' }> {
    const detected = detectImageMime(rawBytes);
    if (detected === 'unknown') {
      throw new Error(`图片 ${filename} 数据格式无效或非图片文件`);
    }

    const aid = Number.parseInt(chapterId, 10);
    const num = Number.isFinite(aid)
      ? getSegmentationNum(aid, stripExtension(filename), scrambleId)
      : 0;

    if (num === 0 && (detected === 'image/jpeg' || detected === 'image/png')) {
      return { bytes: rawBytes, mimeType: detected };
    }

    const bufferCopy = new Uint8Array(rawBytes.byteLength);
    bufferCopy.set(rawBytes);
    const blob = new Blob([bufferCopy], { type: detected });
    const decoded = await decodeImageSource(blob);

    try {
      const { width, height, source } = decoded;
      const canvas = createWorkingCanvas(width, height);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('无法创建 2D Canvas 上下文');
      }

      if (num <= 1) {
        ctx.drawImage(source, 0, 0);
      } else {
        const over = height % num;
        const baseSliceH = Math.floor(height / num);
        let dstY = 0;

        for (let i = 0; i < num; i++) {
          const srcH = i === 0 ? baseSliceH + over : baseSliceH;
          const srcY = height - baseSliceH * (i + 1) - over;
          ctx.drawImage(source, 0, srcY, width, srcH, 0, dstY, width, srcH);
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
      decoded.cleanup();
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

async function decodeImageSource(blob: Blob): Promise<{
  width: number;
  height: number;
  source: CanvasImageSource;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      return {
        width: bitmap.width,
        height: bitmap.height,
        source: bitmap,
        cleanup: () => bitmap.close()
      };
    } catch {
      // Fallback to HTMLImageElement below (e.g. Safari WebP/GIF edge cases)
    }
  }

  if (typeof Image === 'undefined') {
    throw new Error('当前环境不支持图片解码');
  }

  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return {
      width: img.naturalWidth,
      height: img.naturalHeight,
      source: img,
      cleanup: () => URL.revokeObjectURL(url)
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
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
