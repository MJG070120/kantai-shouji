import {
  CREST_MAX_DIMENSION,
  CREST_MAX_INPUT_BYTES,
  CREST_WEBP_QUALITY,
  PHOTO_JPEG_QUALITY,
  PHOTO_MAX_DIMENSION,
  PHOTO_MAX_INPUT_BYTES,
} from './constants';

export interface ProcessedImage {
  blob: Blob;
  width: number;
  height: number;
}

function isProbablyImage(file: File): boolean {
  return file.type.startsWith('image/');
}

async function decodeImage(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  close?: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch {
      // 某些 Safari 版本对某些格式 createImageBitmap 支持有限，继续尝试 <img>。
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('无法解码图片'));
      element.src = url;
    });
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      close: () => URL.revokeObjectURL(url),
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

/**
 * 浏览器端压缩照片：
 *  - 最长边压到 2000px 内
 *  - 重新编码为 JPEG，同时去掉 EXIF/GPS 等元数据
 *  - 透明区域填充暖白色，避免变黑
 */
export async function processImage(file: File): Promise<ProcessedImage> {
  if (!isProbablyImage(file)) {
    throw new Error(`“${file.name}”不是图片文件`);
  }
  if (file.size > PHOTO_MAX_INPUT_BYTES) {
    throw new Error(`“${file.name}”超过 25MB，请先压缩后再上传`);
  }
  const decoded = await decodeImage(file);
  try {
    if (!decoded.width || !decoded.height) throw new Error('图片尺寸无效');
    const scale = Math.min(1, PHOTO_MAX_DIMENSION / Math.max(decoded.width, decoded.height));
    const width = Math.max(1, Math.round(decoded.width * scale));
    const height = Math.max(1, Math.round(decoded.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('当前浏览器无法处理图片');
    ctx.fillStyle = '#f6f1e7';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(decoded.source, 0, 0, width, height);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error('图片压缩失败'));
        },
        'image/jpeg',
        PHOTO_JPEG_QUALITY,
      );
    });
    return { blob, width, height };
  } finally {
    decoded.close?.();
  }
}

function encodeCanvas(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

/**
 * 处理队徽/曾用队徽图片：
 *  - 最长边压到 512px 内，保留原始宽高比和透明背景
 *  - 优先编码为 WebP，不支持时回退 PNG
 *  - 重新绘制会去掉 EXIF/GPS 等元数据
 */
export async function processCrestImage(file: File): Promise<ProcessedImage> {
  if (!isProbablyImage(file)) {
    throw new Error(`“${file.name}”不是图片文件`);
  }
  if (file.size > CREST_MAX_INPUT_BYTES) {
    throw new Error(`“${file.name}”超过 10MB，请先压缩后再上传`);
  }
  const decoded = await decodeImage(file);
  try {
    if (!decoded.width || !decoded.height) throw new Error('图片尺寸无效');
    const scale = Math.min(1, CREST_MAX_DIMENSION / Math.max(decoded.width, decoded.height));
    const width = Math.max(1, Math.round(decoded.width * scale));
    const height = Math.max(1, Math.round(decoded.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('当前浏览器无法处理图片');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(decoded.source, 0, 0, width, height);
    let blob = await encodeCanvas(canvas, 'image/webp', CREST_WEBP_QUALITY);
    if (!blob || blob.type !== 'image/webp') {
      blob = await encodeCanvas(canvas, 'image/png', 1);
    }
    if (!blob) throw new Error('队徽图片编码失败');
    return { blob, width, height };
  } finally {
    decoded.close?.();
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error || new Error('图片读取失败'));
    reader.readAsDataURL(blob);
  });
}

const DATA_URL_PATTERN = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/;

export function dataUrlToBlob(dataUrl: string): Blob {
  const match = DATA_URL_PATTERN.exec(dataUrl);
  if (!match) throw new Error('图片数据不是有效的 Data URL');
  const mime = match[1].toLowerCase();
  const cleaned = match[2].replace(/\s/g, '');
  let binary: string;
  try {
    binary = atob(cleaned);
  } catch {
    throw new Error('图片数据的 Base64 编码损坏');
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}
