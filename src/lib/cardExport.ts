import type { PrivateAssignment, ThemePreset } from '../../shared/types';

function loadSvgAsImage(url: string, color: string): Promise<HTMLImageElement | null> {
  return fetch(url)
    .then((r) => (r.ok ? r.text() : null))
    .then((svgText) => {
      if (!svgText) return null;
      const colored = svgText.replace(/currentColor|#F5C869/gi, color);
      const blob = new Blob([colored], { type: 'image/svg+xml;charset=utf-8' });
      const objUrl = URL.createObjectURL(blob);
      return new Promise<HTMLImageElement | null>((resolve) => {
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(objUrl);
          resolve(img);
        };
        img.onerror = () => {
          URL.revokeObjectURL(objUrl);
          resolve(null);
        };
        img.src = objUrl;
      });
    })
    .catch(() => null);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
): number {
  const words = text.split(/\s+/);
  let line = '';
  let y = startY;

  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y);
      line = word;
      y += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, y);
    y += lineHeight;
  }
  return y;
}

const CARD_PALETTES: Record<
  ThemePreset,
  { bg: string; card: string; border: string; accent: string; text: string; muted: string }
> = {
  midnight: {
    bg: '#05060A',
    card: '#0C0F16',
    border: 'rgba(245, 200, 105, 0.34)',
    accent: '#F5C869',
    text: '#F4F3EE',
    muted: '#98A2B3',
  },
  frost: {
    bg: '#05080E',
    card: '#0A111D',
    border: 'rgba(191, 228, 255, 0.36)',
    accent: '#BFE4FF',
    text: '#EFF6FF',
    muted: '#92A8C7',
  },
  amber: {
    bg: '#080603',
    card: '#140E07',
    border: 'rgba(255, 184, 77, 0.36)',
    accent: '#FFB84D',
    text: '#FFF2D6',
    muted: '#C0A372',
  },
};

export function formatRussianDate(raw: string): string {
  if (!raw) return '';
  const parsed = new Date(`${raw}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return raw;
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
}

export async function downloadAssignmentCardPng(assignment: PrivateAssignment): Promise<void> {
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const p = CARD_PALETTES[assignment.theme] ?? CARD_PALETTES.midnight;

  // Deep backdrop
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle ambient glow
  const glow = ctx.createRadialGradient(width / 2, 340, 20, width / 2, 340, 560);
  glow.addColorStop(0, `${p.accent}24`);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Subtle ASCII dot-matrix border
  ctx.font = '600 18px "SF Pro Rounded", "Nunito", sans-serif';
  ctx.fillStyle = `${p.accent}35`;
  ctx.textAlign = 'center';
  const glyphs = ['.', ':', '*', '+', '#'];
  for (let x = 56; x <= width - 56; x += 28) {
    ctx.fillText(glyphs[(x / 28) % glyphs.length], x, 44);
    ctx.fillText(glyphs[(x / 28 + 2) % glyphs.length], x, height - 34);
  }

  // Main glass card frame
  const pad = 74;
  ctx.fillStyle = p.card;
  ctx.strokeStyle = p.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(pad, pad, width - pad * 2, height - pad * 2, 36);
  ctx.fill();
  ctx.stroke();

  // Load Manim SVG assets in parallel
  const [starImg, cycleImg] = await Promise.all([
    loadSvgAsImage('/assets/manim/fourier-star.svg', p.accent),
    loadSvgAsImage('/assets/manim/derangement-cycle.svg', p.accent),
  ]);

  if (cycleImg) {
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.drawImage(cycleImg, width / 2 - 260, height / 2 - 210, 520, 520);
    ctx.restore();
  }

  if (starImg) {
    ctx.drawImage(starImg, width / 2 - 76, 130, 152, 152);
  }

  // Brand header
  ctx.textAlign = 'center';
  ctx.fillStyle = p.accent;
  ctx.font = '800 50px "SF Pro Rounded", "Nunito", sans-serif';
  ctx.fillText('It’s tiiime', width / 2, 336);

  ctx.fillStyle = p.muted;
  ctx.font = '600 22px "SF Pro Rounded", "Nunito", sans-serif';
  ctx.fillText('Тайный Санта', width / 2, 380);

  // Room title
  ctx.fillStyle = p.muted;
  ctx.font = '500 28px "SF Pro Rounded", "Nunito", sans-serif';
  ctx.fillText(assignment.roomTitle || 'Новогодний обмен', width / 2, 468);

  // Label
  ctx.fillStyle = p.accent;
  ctx.font = '600 22px "SF Pro Rounded", "Nunito", sans-serif';
  ctx.fillText('Ты даришь подарок', width / 2, 558);

  // Recipient Name
  ctx.fillStyle = p.text;
  ctx.font = '800 68px "SF Pro Rounded", "Nunito", sans-serif';
  let cursorY = wrapText(ctx, assignment.receiverName, width / 2, 646, width - 220, 80);

  // Wishlist block
  cursorY += 36;
  ctx.fillStyle = p.muted;
  ctx.font = '600 20px "SF Pro Rounded", "Nunito", sans-serif';
  ctx.fillText('Пожелание к подарку', width / 2, cursorY);
  cursorY += 46;

  ctx.fillStyle = p.text;
  ctx.font = '500 29px "SF Pro Rounded", "Nunito", sans-serif';
  const wishText = assignment.receiverWishlist.trim()
    ? `«${assignment.receiverWishlist.trim()}»`
    : 'Пожелания не указаны — можно выбрать сюрприз от души.';
  wrapText(ctx, wishText, width / 2, cursorY, width - 250, 44);

  // Footer chips (budget + date)
  const metaParts: string[] = [];
  if (assignment.budget) metaParts.push(`Бюджет: ${assignment.budget}`);
  if (assignment.exchangeDate) metaParts.push(`Обмен: ${formatRussianDate(assignment.exchangeDate)}`);
  if (metaParts.length > 0) {
    ctx.fillStyle = p.accent;
    ctx.font = '600 23px "SF Pro Rounded", "Nunito", sans-serif';
    ctx.fillText(metaParts.join(' · '), width / 2, height - 154);
  }

  ctx.fillStyle = p.muted;
  ctx.font = '500 18px "SF Pro Rounded", "Nunito", sans-serif';
  ctx.fillText('It’s tiiime · держи в секрете', width / 2, height - 108);

  const link = document.createElement('a');
  link.download = `its-tiiime-santa-${Date.now()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
