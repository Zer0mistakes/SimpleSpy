import { useEffect, useState } from 'react';

const W = 23;
const INNER_W = 19;
const IRIS_W = 5;

function centerLine(s: string): string {
  if (s.length >= W) return s.slice(0, W);
  const left = Math.floor((W - s.length) / 2);
  const right = W - s.length - left;
  return ' '.repeat(left) + s + ' '.repeat(right);
}

function makeInner(iris: string, dx: number): string {
  const clamped = Math.max(-6, Math.min(6, dx));
  const baseLeft = Math.floor((INNER_W - IRIS_W) / 2); // 7
  const left = Math.max(0, Math.min(INNER_W - IRIS_W, baseLeft + clamped));
  const right = INNER_W - IRIS_W - left;
  return ' '.repeat(left) + iris + ' '.repeat(right);
}

function useEyeScheduler(scanning = false) {
  const [dx, setDx] = useState(0);
  const [lid, setLid] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    let alive = true;
    let scanDir = 1;
    let scanPos = 0;

    if (scanning) {
      const scanTimer = window.setInterval(() => {
        if (!alive) return;
        scanPos += scanDir;
        if (scanPos >= 6) {
          scanPos = 6;
          scanDir = -1;
        } else if (scanPos <= -6) {
          scanPos = -6;
          scanDir = 1;
        }
        setDx(scanPos);
      }, 110);
      return () => {
        alive = false;
        window.clearInterval(scanTimer);
      };
    }

    let lookTimeout: number | null = null;
    const choices = [-4, -2, 0, 0, 2, 4];
    const scheduleLook = () => {
      const wait = 700 + Math.floor(Math.random() * 900);
      lookTimeout = window.setTimeout(() => {
        if (!alive) return;
        setDx(choices[Math.floor(Math.random() * choices.length)]);
        scheduleLook();
      }, wait);
    };
    scheduleLook();

    let blinkTimeout: number | null = null;
    const timers: number[] = [];
    const scheduleBlink = () => {
      const wait = 3000 + Math.floor(Math.random() * 3000);
      blinkTimeout = window.setTimeout(() => {
        if (!alive) return;
        setLid(1);
        timers.push(
          window.setTimeout(() => {
            if (!alive) return;
            setLid(2);
            timers.push(
              window.setTimeout(() => {
                if (!alive) return;
                setLid(1);
                timers.push(
                  window.setTimeout(() => {
                    if (!alive) return;
                    setLid(0);
                    scheduleBlink();
                  }, 70)
                );
              }, 90)
            );
          }, 70)
        );
      }, wait);
    };
    scheduleBlink();

    return () => {
      alive = false;
      if (lookTimeout) window.clearTimeout(lookTimeout);
      if (blinkTimeout) window.clearTimeout(blinkTimeout);
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [scanning]);

  return { dx, lid };
}

function renderEyeSegment(text: string) {
  const idx = text.indexOf('◉');
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <span className="text-th-accent2 font-bold">◉</span>
      {text.slice(idx + 1)}
    </>
  );
}

export function TerminalEye({
  size = 'lg',
  scanning = false,
  forceLid,
  className = '',
}: {
  size?: 'lg' | 'md';
  scanning?: boolean;
  forceLid?: 0 | 1 | 2;
  className?: string;
}) {
  const { dx, lid: autoLid } = useEyeScheduler(scanning);
  const lid = forceLid !== undefined ? forceLid : autoLid;

  const r0 = centerLine("_.--'''''''--._");
  const r1 = centerLine(".-'               '-.");
  const r2Inner =
    lid === 2
      ? ' '.repeat(INNER_W)
      : lid === 1
        ? '~'.repeat(INNER_W)
        : makeInner('.---.', dx);
  const r3Inner = lid === 2 ? '-'.repeat(INNER_W) : makeInner('| ◉ |', dx);
  const r4Inner = lid === 2 ? ' '.repeat(INNER_W) : makeInner("'---'", dx);

  const r2 = `/${r2Inner}\\`;
  const r3 = `|${r3Inner}|`;
  const r4 = `\\${r4Inner}/`;
  const r5 = centerLine("'-.               .-'");
  const r6 = centerLine("'--.........--'");

  const rows = [r0, r1, r2, r3, r4, r5, r6];

  return (
    <pre
      className={`font-mono leading-[1.12] select-none text-th-accent glow ${
        size === 'lg' ? 'text-[14px]' : 'text-[10px]'
      } ${className}`}
    >
      {rows.map((line, i) => (
        <div key={i}>{renderEyeSegment(line)}</div>
      ))}
    </pre>
  );
}

export function MiniEye({ scanning = false }: { scanning?: boolean }) {
  const { dx, lid } = useEyeScheduler(scanning);

  let inner: string;
  if (lid === 2) {
    inner = '( - )';
  } else if (dx <= -2) {
    inner = '(◉  )';
  } else if (dx >= 2) {
    inner = '(  ◉)';
  } else {
    inner = '( ◉ )';
  }

  return (
    <span className="font-mono text-[13px] font-bold tracking-tight text-th-accent glow select-none whitespace-nowrap">
      {renderEyeSegment(inner)}
    </span>
  );
}
