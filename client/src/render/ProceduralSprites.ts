// made by alienGraphs | client/src/render/ProceduralSprites.ts
export function createPixelCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function paintDropSprite(kind: number): HTMLCanvasElement {
  const c = createPixelCanvas(24, 24);
  const ctx = c.getContext('2d');
  if (!ctx) {
    return c;
  }
  ctx.imageSmoothingEnabled = false;

  if (kind === 1) {
    px(ctx, 10, 3, 4, 2, '#1f334f');
    px(ctx, 7, 5, 10, 4, '#1f334f');
    px(ctx, 5, 9, 14, 6, '#1f334f');
    px(ctx, 7, 15, 10, 4, '#1f334f');
    px(ctx, 9, 19, 6, 2, '#1f334f');

    px(ctx, 10, 4, 4, 2, '#eef8ff');
    px(ctx, 8, 6, 8, 4, '#b8e2ff');
    px(ctx, 6, 10, 12, 5, '#7bc4fa');
    px(ctx, 8, 15, 8, 3, '#529de0');
    px(ctx, 10, 18, 4, 2, '#3d7ec2');

    px(ctx, 8, 7, 3, 3, '#ffffff');
    px(ctx, 11, 10, 2, 2, '#dff2ff');
    px(ctx, 14, 13, 2, 2, '#a3d8ff');
    px(ctx, 4, 5, 2, 2, '#ffffff');
    return c;
  }

  if (kind === 2) {
    px(ctx, 9, 2, 6, 4, '#472a18');
    px(ctx, 10, 3, 4, 3, '#c89a60');
    px(ctx, 8, 6, 8, 2, '#2b1c22');
    px(ctx, 5, 8, 14, 4, '#2b1c22');
    px(ctx, 4, 12, 16, 6, '#2b1c22');
    px(ctx, 6, 18, 12, 3, '#2b1c22');

    px(ctx, 9, 7, 6, 2, '#f0f6fb');
    px(ctx, 6, 9, 12, 4, '#ffe8eb');
    px(ctx, 5, 12, 14, 5, '#e83545');
    px(ctx, 7, 17, 10, 3, '#b81d2b');
    px(ctx, 6, 11, 12, 1, '#ff7380');
    px(ctx, 7, 12, 2, 4, '#ff9aa4');
    px(ctx, 8, 9, 2, 2, '#ffffff');
    return c;
  }

  px(ctx, 3, 2, 18, 20, '#593b08');
  px(ctx, 4, 3, 16, 18, '#f5c542');
  px(ctx, 5, 4, 14, 16, '#fff4be');
  px(ctx, 6, 5, 12, 10, '#78c6ff');
  px(ctx, 6, 11, 12, 4, '#64c265');

  px(ctx, 8, 7, 8, 6, '#ff8eb8');
  px(ctx, 9, 8, 2, 2, '#ffd1e0');
  px(ctx, 9, 10, 1, 1, '#2b1c24');
  px(ctx, 13, 10, 1, 1, '#2b1c24');
  px(ctx, 11, 6, 2, 1, '#ffbfd6');

  px(ctx, 6, 16, 12, 1, '#b8860b');
  px(ctx, 6, 18, 8, 1, '#8c6508');
  px(ctx, 16, 18, 2, 1, '#ff4d6d');
  px(ctx, 3, 2, 2, 2, '#fff9db');
  return c;
}

export function paintSkillIcon(skillId: number): HTMLCanvasElement {
  const c = createPixelCanvas(28, 28);
  const ctx = c.getContext('2d');
  if (!ctx) {
    return c;
  }
  ctx.imageSmoothingEnabled = false;

  if (skillId === 1) {
    const grad = ctx.createLinearGradient(0, 0, 28, 28);
    grad.addColorStop(0, '#163063');
    grad.addColorStop(1, '#3d7ee8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 28, 28);
    px(ctx, 0, 0, 28, 1, '#9cd4ff');
    px(ctx, 0, 27, 28, 1, '#102247');
    px(ctx, 16, 3, 5, 4, '#8ce0ff');
    px(ctx, 13, 6, 6, 5, '#4db8ff');
    px(ctx, 9, 11, 8, 5, '#ffffff');
    px(ctx, 11, 16, 6, 4, '#66ccff');
    px(ctx, 7, 20, 5, 5, '#b8eeff');
    px(ctx, 5, 6, 2, 2, '#d8f4ff');
    px(ctx, 20, 18, 2, 2, '#d8f4ff');
    return c;
  }

  if (skillId === 2) {
    const grad = ctx.createLinearGradient(0, 0, 28, 28);
    grad.addColorStop(0, '#175c3a');
    grad.addColorStop(1, '#44bd75');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 28, 28);
    px(ctx, 0, 0, 28, 1, '#a8ffd0');
    px(ctx, 0, 27, 28, 1, '#0f3d26');
    px(ctx, 10, 5, 8, 18, '#ffffff');
    px(ctx, 5, 10, 18, 8, '#ffffff');
    px(ctx, 11, 6, 6, 16, '#ccffdf');
    px(ctx, 6, 11, 16, 6, '#ccffdf');
    px(ctx, 13, 13, 2, 2, '#fff5a6');
    px(ctx, 4, 4, 2, 2, '#fff5a6');
    px(ctx, 22, 20, 2, 2, '#fff5a6');
    return c;
  }

  const grad = ctx.createLinearGradient(0, 0, 28, 28);
  grad.addColorStop(0, '#69170f');
  grad.addColorStop(1, '#e0572b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 28, 28);
  px(ctx, 0, 0, 28, 1, '#ffd080');
  px(ctx, 0, 27, 28, 1, '#420d08');
  px(ctx, 12, 3, 4, 6, '#ffe57f');
  px(ctx, 8, 8, 12, 6, '#ff9800');
  px(ctx, 4, 13, 20, 7, '#ff521c');
  px(ctx, 9, 11, 10, 6, '#fff3b0');
  px(ctx, 12, 13, 4, 3, '#ffffff');
  px(ctx, 7, 20, 14, 3, '#ffb74d');
  return c;
}

export function paintTileTexture(isPlaza: boolean, alt: boolean): HTMLCanvasElement {
  const c = createPixelCanvas(32, 32);
  const ctx = c.getContext('2d');
  if (!ctx) {
    return c;
  }
  ctx.imageSmoothingEnabled = false;
  if (isPlaza) {
    px(ctx, 0, 0, 32, 32, alt ? '#e4d5b7' : '#d8c6a5');
    px(ctx, 1, 1, 30, 30, alt ? '#eadcc0' : '#dfd0b0');
    px(ctx, 0, 0, 32, 1, '#f4ead2');
    px(ctx, 0, 31, 32, 1, '#b9a37e');
    px(ctx, 15, 0, 1, 32, '#c8b48f');
    px(ctx, 0, 15, 32, 1, '#c8b48f');
    return c;
  }
  px(ctx, 0, 0, 32, 32, alt ? '#5fb057' : '#53a34c');
  px(ctx, 4, 7, 2, 2, '#78c96d');
  px(ctx, 19, 13, 2, 2, '#438c3d');
  px(ctx, 11, 24, 2, 2, '#78c96d');
  px(ctx, 26, 22, 2, 2, '#438c3d');
  return c;
}
