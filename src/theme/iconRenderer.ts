import type { ThemeColors } from './themes';
import { hexToRgbTriplet } from './themes';

export function renderEyeIconDataUrl(colors: ThemeColors): string {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Rounded square (radius 56) filled with crust, 4px border in accent at 60% alpha
  const r = 56;
  const pad = 6;
  ctx.beginPath();
  ctx.roundRect(pad, pad, size - pad * 2, size - pad * 2, r);
  ctx.fillStyle = colors.crust;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = `rgb(${hexToRgbTriplet(colors.accent)} / 0.6)`;
  ctx.stroke();

  // Three dots at top-left (red, yellow, green; r=9, y=36, x=36/62/88)
  const dots: Array<[number, string]> = [
    [36, colors.red],
    [62, colors.yellow],
    [88, colors.green],
  ];
  for (const [x, fill] of dots) {
    ctx.beginPath();
    ctx.arc(x, 36, 9, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  // Centered big bold mono ( and ) in accent (~150px)
  ctx.fillStyle = colors.accent;
  ctx.font = 'bold 148px "JetBrains Mono", Consolas, monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText('(', 56, 134);
  ctx.fillText(')', 200, 134);

  // Pupil ring (r=34, stroke 10, accent) with filled dot (r=14, accent2)
  ctx.beginPath();
  ctx.arc(128, 134, 34, 0, Math.PI * 2);
  ctx.lineWidth = 10;
  ctx.strokeStyle = colors.accent;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(128, 134, 14, 0, Math.PI * 2);
  ctx.fillStyle = colors.accent2;
  ctx.fill();

  // Small ~$ at bottom-left in subtext, 30px
  ctx.fillStyle = colors.subtext;
  ctx.font = 'bold 30px "JetBrains Mono", Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('~$', 28, 224);

  return canvas.toDataURL('image/png');
}
