import { useEffect, useRef } from 'react';
import { useTheme } from '../theme/ThemeContext';

const GLYPHS =
  'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン01';

export function BackgroundFx() {
  const { prefs, theme } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (prefs.background !== 'matrix') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const fontSize = 14;
    let cols = 0;
    let drops: number[] = [];

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      cols = Math.max(1, Math.floor(canvas.width / fontSize));
      drops = Array.from({ length: cols }, () => Math.floor(Math.random() * -40));
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastDraw = 0;

    const draw = (ts: number) => {
      rafId = window.requestAnimationFrame(draw);
      if (document.hidden) return;
      if (ts - lastDraw < 50) return; // ~20fps
      lastDraw = ts;

      ctx.fillStyle = `${theme.colors.crust}1f`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = theme.colors.accent;
      ctx.font = `${fontSize}px "JetBrains Mono", Consolas, monospace`;

      for (let i = 0; i < drops.length; i++) {
        const char = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        const x = i * fontSize;
        const y = drops[i] * fontSize;
        if (y > 0) ctx.fillText(char, x, y);
        if (y > canvas.height && Math.random() > 0.975) {
          drops[i] = 0;
        }
        drops[i] += 1;
      }
    };

    rafId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [prefs.background, theme.colors.accent, theme.colors.crust]);

  if (prefs.background === 'none') return null;

  if (prefs.background === 'grid') {
    return <div className="fixed inset-0 pointer-events-none bg-grid z-0" />;
  }

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none opacity-10 z-0"
    />
  );
}
