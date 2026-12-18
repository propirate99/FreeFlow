interface DetectedFaceBox {
  boundingBox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

interface FaceDetectorLike {
  detect: (source: HTMLCanvasElement) => Promise<DetectedFaceBox[]>;
}

interface WindowWithFaceDetector extends Window {
  FaceDetector?: new (options?: {
    fastMode?: boolean;
    maxDetectedFaces?: number;
  }) => FaceDetectorLike;
}

export interface PrivacyCanvasResult {
  containsFace: boolean;
  isPortraitSelfie: boolean;
}

function pixelateRegion(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): void {
  if (bw <= 0 || bh <= 0) return;
  const blockSize = Math.max(8, Math.round(Math.min(bw, bh) / 6));
  const tinyW = Math.max(2, Math.floor(bw / blockSize));
  const tinyH = Math.max(2, Math.floor(bh / blockSize));

  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = tinyW;
  tempCanvas.height = tinyH;
  const tempCtx = tempCanvas.getContext('2d');
  if (!tempCtx) return;

  tempCtx.drawImage(ctx.canvas, bx, by, bw, bh, 0, 0, tinyW, tinyH);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tempCanvas, 0, 0, tinyW, tinyH, bx, by, bw, bh);
  ctx.restore();
}

export async function detectAndBlurFacesOnCanvas(
  canvas: HTMLCanvasElement,
): Promise<PrivacyCanvasResult> {
  if (typeof window === 'undefined') {
    return { containsFace: false, isPortraitSelfie: false };
  }

  const win = window as WindowWithFaceDetector;
  if (!win.FaceDetector) {
    return { containsFace: false, isPortraitSelfie: false };
  }

  try {
    const detector = new win.FaceDetector({
      fastMode: true,
      maxDetectedFaces: 8,
    });
    const faces = await detector.detect(canvas);
    if (faces.length === 0) {
      return { containsFace: false, isPortraitSelfie: false };
    }

    const totalArea = canvas.width * canvas.height;
    let maxFaceRatio = 0;

    const ctx = canvas.getContext('2d');
    if (ctx) {
      for (const face of faces) {
        const { x, y, width, height } = face.boundingBox;
        const ratio = (width * height) / Math.max(1, totalArea);
        if (ratio > maxFaceRatio) maxFaceRatio = ratio;

        // Expand box slightly and blur + pixelate face directly on canvas before upload
        const padX = Math.round(width * 0.2);
        const padY = Math.round(height * 0.25);
        const bx = Math.max(0, Math.floor(x - padX));
        const by = Math.max(0, Math.floor(y - padY));
        const bw = Math.min(canvas.width - bx, Math.ceil(width + padX * 2));
        const bh = Math.min(canvas.height - by, Math.ceil(height + padY * 2));

        pixelateRegion(ctx, bx, by, bw, bh);
        ctx.save();
        ctx.beginPath();
        ctx.rect(bx, by, bw, bh);
        ctx.clip();
        ctx.filter = 'blur(24px)';
        ctx.drawImage(canvas, 0, 0);
        ctx.restore();
      }
    }

    return {
      containsFace: true,
      isPortraitSelfie: maxFaceRatio > 0.14,
    };
  } catch {
    return { containsFace: false, isPortraitSelfie: false };
  }
}
