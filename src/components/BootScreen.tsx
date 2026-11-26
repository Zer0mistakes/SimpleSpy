import { useEffect, useState } from 'react';
import { useTheme } from '../theme/ThemeContext';
import { TerminalEye } from './TerminalEye';

interface BootScreenProps {
  leadsCount: number;
  githubUsername: string;
  visible: boolean;
  onFinish: () => void;
}

export function BootScreen({ leadsCount, githubUsername, visible, onFinish }: BootScreenProps) {
  const { theme } = useTheme();
  const [lid, setLid] = useState<0 | 1 | 2>(2);
  const [shownLines, setShownLines] = useState(0);
  const [fading, setFading] = useState(false);

  const lines = [
    'Started simplespy parser daemon',
    `Mounted sqlite: ${leadsCount} leads`,
    `Loaded theme: ${theme.name}`,
    'Reached target: graphical session',
  ];

  useEffect(() => {
    if (!visible) return;
    const timers: number[] = [];

    timers.push(window.setTimeout(() => setLid(1), 160));
    timers.push(window.setTimeout(() => setLid(0), 340));

    lines.forEach((_, idx) => {
      timers.push(window.setTimeout(() => setShownLines(idx + 1), 460 + idx * 120));
    });

    timers.push(window.setTimeout(() => setFading(true), 1750));
    timers.push(window.setTimeout(() => onFinish(), 2150));

    const onSkip = () => onFinish();
    window.addEventListener('keydown', onSkip);
    window.addEventListener('pointerdown', onSkip);

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener('keydown', onSkip);
      window.removeEventListener('pointerdown', onSkip);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      className={`fixed inset-0 z-[5000] bg-th-crust flex flex-col items-center justify-center gap-6 transition-opacity duration-300 select-none ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <TerminalEye size="lg" forceLid={lid} />

      <div className="w-[460px] max-w-[90vw] space-y-1.5 text-xs font-mono">
        {lines.slice(0, shownLines).map((line, i) => (
          <div key={i} className="flex items-center gap-2 text-th-text">
            <span className="text-th-green font-bold">[  OK  ]</span>
            <span>{line}</span>
          </div>
        ))}
        <div className="text-th-subtext pt-1">
          <span>{githubUsername || 'user'}@simplespy:~$ </span>
          <span className="inline-block w-2 h-3.5 bg-th-accent align-middle animate-cursor" />
        </div>
      </div>

      <div className="text-[11px] text-th-overlay">нажмите любую клавишу чтобы пропустить</div>
    </div>
  );
}
