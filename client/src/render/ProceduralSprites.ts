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
  ctx.fillRect(x, y, w, h);
}

export function paintNoviceFrame(frame: number, facingBack: boolean): HTMLCanvasElement {
  const c = createPixelCanvas(28, 36);
  const ctx = c.getContext('2d');
  if (!ctx) {
    return c;
  }
  ctx.imageSmoothingEnabled = false;
  const bob = frame === 1 || frame === 3 ? -1 : 0;
  const legL = frame === 1 ? -2 : frame === 3 ? 1 : 0;
  const legR = frame === 3 ? -2 : frame === 1 ? 1 : 0;
  const outline = '#1e2436';

  px(ctx, 8, 2 + bob, 12, 12, outline);
  px(ctx, 7, 4 + bob, 14, 9, outline);
  px(ctx, 9, 3 + bob, 10, 10, '#3f5f9e');
  px(ctx, 10, 4 + bob, 8, 3, '#6b8fd4');
  px(ctx, 8, 5 + bob, 2, 5, '#2f487a');
  px(ctx, 18, 5 + bob, 2, 5, '#2f487a');

  if (!facingBack) {
    px(ctx, 9, 7 + bob, 10, 6, '#ffe0c4');
    px(ctx, 11, 9 + bob, 2, 2, '#1f2b44');
    px(ctx, 15, 9 + bob, 2, 2, '#1f2b44');
    px(ctx, 10, 11 + bob, 1, 1, '#f7a6a6');
    px(ctx, 17, 11 + bob, 1, 1, '#f7a6a6');
    px(ctx, 13, 12 + bob, 2, 1, '#d88b79');
  } else {
    px(ctx, 9, 6 + bob, 10, 7, '#344f85');
    px(ctx, 10, 9 + bob, 8, 2, '#2a3f6b');
  }

  px(ctx, 7, 14 + bob, 14, 12, outline);
  px(ctx, 8, 15 + bob, 12, 10, '#f4f6fa');
  px(ctx, 9, 15 + bob, 10, 3, '#4a6ca8');
  px(ctx, 10, 16 + bob, 8, 1, '#8fb2eb');
  px(ctx, 13, 18 + bob, 2, 5, '#c94a4a');
  px(ctx, 8, 21 + bob, 12, 2, '#8b5a34');
  px(ctx, 12, 21 + bob, 4, 2, '#e8c455');

  px(ctx, 5, 16 + bob, 3, 7, outline);
  px(ctx, 6, 17 + bob, 1, 4, '#ffe0c4');
  px(ctx, 20, 16 + bob, 3, 7, outline);
  px(ctx, 21, 17 + bob, 1, 4, '#ffe0c4');

  px(ctx, 9, 26 + legL, 4, 7, outline);
  px(ctx, 10, 26 + legL, 2, 4, '#ffe0c4');
  px(ctx, 10, 29 + legL, 3, 3, '#7b4c28');
  px(ctx, 15, 26 + legR, 4, 7, outline);
  px(ctx, 16, 26 + legR, 2, 4, '#ffe0c4');
  px(ctx, 15, 29 + legR, 3, 3, '#7b4c28');

  return c;
}

export function paintSlimeSprite(
  bodyMain: string,
  bodyLight: string,
  bodyDark: string,
  outline: string,
  bounceFrame: number,
): HTMLCanvasElement {
  const c = createPixelCanvas(26, 24);
  const ctx = c.getContext('2d');
  if (!ctx) {
    return c;
  }
  ctx.imageSmoothingEnabled = false;
  const sq = bounceFrame === 1 ? 1 : 0;

  px(ctx, 11, 3 + sq, 4, 2, outline);
  px(ctx, 8, 5 + sq, 10, 2, outline);
  px(ctx, 5, 7 + sq, 16, 3, outline);
  px(ctx, 3, 10 + sq, 20, 8 - sq, outline);
  px(ctx, 5, 18, 16, 3, outline);
  px(ctx, 8, 21, 10, 1, outline);

  px(ctx, 12, 4 + sq, 2, 2, bodyLight);
  px(ctx, 9, 6 + sq, 8, 2, bodyMain);
  px(ctx, 6, 8 + sq, 14, 3, bodyMain);
  px(ctx, 4, 11 + sq, 18, 6 - sq, bodyMain);
  px(ctx, 6, 17, 14, 3, bodyDark);
  px(ctx, 9, 19, 8, 1, bodyDark);

  px(ctx, 8, 9 + sq, 4, 2, '#ffffff');
  px(ctx, 7, 11 + sq, 2, 2, bodyLight);

  px(ctx, 9, 13 + sq, 2, 3, '#2d1c28');
  px(ctx, 15, 13 + sq, 2, 3, '#2d1c28');
  px(ctx, 9, 13 + sq, 1, 1, '#ffffff');
  px(ctx, 15, 13 + sq, 1, 1, '#ffffff');
  px(ctx, 12, 15 + sq, 2, 1, '#9e3b5c');

  return c;
}

export function paintDropSprite(kind: number): HTMLCanvasElement {
  const c = createPixelCanvas(18, 18);
  const ctx = c.getContext('2d');
  if (!ctx) {
    return c;
  }
  ctx.imageSmoothingEnabled = false;

  if (kind === 1) {
    px(ctx, 7, 3, 4, 2, '#2a3852');
    px(ctx, 5, 5, 8, 4, '#2a3852');
    px(ctx, 4, 9, 10, 4, '#2a3852');
    px(ctx, 6, 13, 6, 2, '#2a3852');
    px(ctx, 7, 4, 4, 2, '#dff2ff');
    px(ctx, 6, 6, 6, 4, '#a6d9ff');
    px(ctx, 5, 9, 8, 3, '#72b8f5');
    px(ctx, 7, 12, 4, 2, '#5c9de0');
    px(ctx, 7, 6, 2, 2, '#ffffff');
    return c;
  }

  if (kind === 2) {
    px(ctx, 7, 2, 4, 3, '#4a2e1d');
    px(ctx, 8, 3, 2, 2, '#c89d66');
    px(ctx, 5, 6, 8, 2, '#2b1e24');
    px(ctx, 4, 8, 10, 6, '#2b1e24');
    px(ctx, 6, 14, 6, 2, '#2b1e24');
    px(ctx, 6, 7, 6, 2, '#f2f7fb');
    px(ctx, 5, 9, 8, 4, '#e53946');
    px(ctx, 6, 13, 6, 2, '#b71c28');
    px(ctx, 6, 9, 2, 2, '#ff9aa2');
    return c;
  }

  px(ctx, 3, 2, 12, 14, '#593d08');
  px(ctx, 4, 3, 10, 12, '#f5c542');
  px(ctx, 5, 4, 8, 10, '#fff2b2');
  px(ctx, 6, 6, 6, 5, '#ff8eb8');
  px(ctx, 7, 7, 1, 1, '#2b1c24');
  px(ctx, 10, 7, 1, 1, '#2b1c24');
  px(ctx, 5, 12, 8, 1, '#b8860b');
  return c;
}

export function paintSkillIcon(skillId: number): HTMLCanvasElement {
  const c = createPixelCanvas(24, 24);
  const ctx = c.getContext('2d');
  if (!ctx) {
    return c;
  }
  ctx.imageSmoothingEnabled = false;

  if (skillId === 1) {
    const grad = ctx.createLinearGradient(0, 0, 24, 24);
    grad.addColorStop(0, '#1e3a6e');
    grad.addColorStop(1, '#3c78d8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 24, 24);
    px(ctx, 13, 2, 5, 4, '#a6e4ff');
    px(ctx, 10, 6, 6, 4, '#66ccff');
    px(ctx, 7, 10, 7, 4, '#ffffff');
    px(ctx, 9, 14, 6, 4, '#66ccff');
    px(ctx, 6, 18, 4, 4, '#a6e4ff');
    return c;
  }

  if (skillId === 2) {
    const grad = ctx.createLinearGradient(0, 0, 24, 24);
    grad.addColorStop(0, '#1c6340');
    grad.addColorStop(1, '#44b872');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 24, 24);
    px(ctx, 9, 4, 6, 16, '#ffffff');
    px(ctx, 4, 9, 16, 6, '#ffffff');
    px(ctx, 10, 5, 4, 14, '#c8ffd9');
    px(ctx, 5, 10, 14, 4, '#c8ffd9');
    px(ctx, 3, 4, 2, 2, '#fff5a6');
    px(ctx, 19, 17, 2, 2, '#fff5a6');
    return c;
  }

  const grad = ctx.createLinearGradient(0, 0, 24, 24);
  grad.addColorStop(0, '#6e1a12');
  grad.addColorStop(1, '#d9532b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 24, 24);
  px(ctx, 10, 3, 4, 5, '#ffe57f');
  px(ctx, 7, 7, 10, 6, '#ff9800');
  px(ctx, 4, 11, 16, 6, '#ff5722');
  px(ctx, 8, 9, 8, 6, '#fff3b0');
  px(ctx, 10, 11, 4, 3, '#ffffff');
  px(ctx, 6, 17, 12, 3, '#ffb74d');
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
