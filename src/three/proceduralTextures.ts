import * as THREE from 'three';
import { formatPeriodDuration } from '../types/simulation';

export function createLabBenchTexture(
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#131d31';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 6500; i++) {
    const x = (i * 73) % size;
    const y = (i * 197 + Math.floor(i / 13) * 29) % size;
    const alpha = (i % 5) * 0.012 + 0.012;
    ctx.fillStyle = `rgba(148, 163, 184, ${alpha})`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  ctx.strokeStyle = 'rgba(71, 85, 105, 0.42)';
  ctx.lineWidth = 1;
  const step = size / 16;
  for (let p = 0; p <= size; p += step) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createBeakerGraduationTexture(
  maxAnisotropy: number
): THREE.CanvasTexture {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, width, height);

  const centerX = width * 0.22;
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
  ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.font = '600 22px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const marks = [
    { label: '500 mL', y: 90, major: true },
    { label: '', y: 132, major: false },
    { label: '400', y: 174, major: true },
    { label: '', y: 216, major: false },
    { label: '300', y: 258, major: true },
    { label: '', y: 300, major: false },
    { label: '200', y: 342, major: true },
    { label: '', y: 384, major: false },
    { label: '100', y: 426, major: true },
  ];

  marks.forEach((m) => {
    ctx.lineWidth = m.major ? 3.5 : 2;
    const len = m.major ? 46 : 24;
    ctx.beginPath();
    ctx.moveTo(centerX, m.y);
    ctx.lineTo(centerX + len, m.y);
    ctx.stroke();
    if (m.label) {
      ctx.fillText(m.label, centerX + len + 12, m.y);
    }
  });

  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(centerX, 90);
  ctx.lineTo(centerX, 426);
  ctx.stroke();

  ctx.font = '600 18px "Outfit", sans-serif';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
  ctx.fillText('BORO 3.3', centerX + 56, 464);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createIonSphereTexture(
  symbol: '+' | '−',
  baseColor: string,
  maxAnisotropy: number,
  rimColor?: string
): THREE.CanvasTexture {
  const width = 256;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, width, height);

  // Subtle shading band
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, 'rgba(255,255,255,0.18)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  if (rimColor) {
    ctx.fillStyle = rimColor;
    ctx.fillRect(0, 10, width, 6);
    ctx.fillRect(0, height - 16, width, 6);
  }

  // Print crisp charge symbol twice around equator so visible from any orbit angle
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 74px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, width * 0.25, height * 0.52);
  ctx.fillText(symbol, width * 0.75, height * 0.52);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createTextTagTexture(
  text: string,
  bgColor: string,
  borderColor: string,
  textColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Measure text to center compact rounded card
  ctx.font = '700 48px "Outfit", sans-serif';
  const metrics = ctx.measureText(text);
  const boxW = Math.min(490, Math.max(120, metrics.width + 64));
  const boxH = 84;
  const x = (canvas.width - boxW) / 2;
  const y = (canvas.height - boxH) / 2;
  const r = 18;

  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + boxW - r, y);
  ctx.quadraticCurveTo(x + boxW, y, x + boxW, y + r);
  ctx.lineTo(x + boxW, y + boxH - r);
  ctx.quadraticCurveTo(x + boxW, y + boxH, x + boxW - r, y + boxH);
  ctx.lineTo(x + r, y + boxH);
  ctx.quadraticCurveTo(x, y + boxH, x, y + boxH - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();

  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = borderColor;
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.5
  );
  grad.addColorStop(0, 'rgba(2, 6, 23, 0.7)');
  grad.addColorStop(0.55, 'rgba(2, 6, 23, 0.3)');
  grad.addColorStop(1, 'rgba(2, 6, 23, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createChargeBadgeTexture(
  symbol: '+' | '−',
  bgHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 54, 0, Math.PI * 2);
  ctx.fillStyle = bgHex;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 72px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, size / 2, size / 2 + 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export class DynamicMeterDisplay {
  public readonly texture: THREE.CanvasTexture;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private lastKey = '';

  constructor(maxAnisotropy: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 256;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = maxAnisotropy;
  }

  public update(
    label: string,
    valueText: string,
    subText: string,
    accentHex: string
  ) {
    const key = `${label}|${valueText}|${subText}|${accentHex}`;
    if (key === this.lastKey) return;
    this.lastKey = key;

    const { ctx, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = '#07111e';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 30px "Outfit", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(label, 28, 22);

    ctx.fillStyle = accentHex;
    ctx.fillRect(28, 66, 68, 5);

    ctx.fillStyle = accentHex;
    ctx.font = '600 80px "IBM Plex Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(valueText, w - 30, h * 0.56);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 24px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(subText, 28, h - 20);

    this.texture.needsUpdate = true;
  }

  public dispose() {
    this.texture.dispose();
  }
}

export class DynamicGbfDisplay {
  public readonly texture: THREE.CanvasTexture;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private lastKey = '';

  constructor(maxAnisotropy: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 256;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = maxAnisotropy;
  }

  public update(
    mode: 'ac' | 'dc',
    freqHz: number,
    ampV: number,
    phaseRad: number
  ) {
    const qPhase = Math.round(phaseRad * 10);
    const key = `${mode}|${freqHz.toFixed(1)}|${ampV.toFixed(1)}|${qPhase}`;
    if (key === this.lastKey) return;
    this.lastKey = key;

    const { ctx, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = '#06131c';
    ctx.fillRect(0, 0, w, h);

    // Grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 1.5;
    for (let x = 32; x < w; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 24);
      ctx.lineTo(x, h - 24);
      ctx.stroke();
    }
    for (let y = 32; y < h; y += 48) {
      ctx.beginPath();
      ctx.moveTo(24, y);
      ctx.lineTo(w - 24, y);
      ctx.stroke();
    }

    const midY = h * 0.56;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(24, midY);
    ctx.lineTo(w - 24, midY);
    ctx.stroke();

    const periodText =
      mode === 'ac' ? `T = ${formatPeriodDuration(1000 / freqHz)}` : 'T = ∞';

    ctx.fillStyle = mode === 'ac' ? '#38bdf8' : '#f59e0b';
    ctx.font = '700 26px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(mode === 'ac' ? 'GBF ~ AC' : 'SOURCE = DC', 24, 18);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 24px "IBM Plex Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(
      mode === 'ac'
        ? `${freqHz >= 10 ? freqHz.toFixed(0) : freqHz.toFixed(1)} Hz · ${periodText}`
        : `0 Hz · +${ampV.toFixed(1)}V`,
      w - 24,
      18
    );

    // One-period reference on 3D GBF screen
    ctx.strokeStyle = mode === 'ac' ? '#22d3ee' : '#fbbf24';
    ctx.lineWidth = 5;
    ctx.beginPath();
    const ampPx = (ampV / 12) * 52;
    const leftX = 32;
    const rightX = w - 32;
    const spanX = rightX - leftX;

    for (let x = leftX; x <= rightX; x += 4) {
      const u = (x - leftX) / spanX;
      const y =
        mode === 'ac'
          ? midY - Math.sin(u * Math.PI * 2) * ampPx
          : midY - ampPx * 0.78;
      if (x === leftX) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Live phase dot on [0..T]
    if (mode === 'ac') {
      const frac = (((phaseRad / (Math.PI * 2)) % 1) + 1) % 1;
      const dotX = leftX + frac * spanX;
      const dotY = midY - Math.sin(frac * Math.PI * 2) * ampPx;
      ctx.fillStyle = frac < 0.5 ? '#f87171' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(dotX, dotY, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 22px "IBM Plex Mono", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText('0', leftX, h - 14);
      ctx.textAlign = 'center';
      ctx.fillText('T/2', leftX + spanX / 2, h - 14);
      ctx.textAlign = 'right';
      ctx.fillText('T', rightX, h - 14);
    }

    this.texture.needsUpdate = true;
  }

  public dispose() {
    this.texture.dispose();
  }
}
