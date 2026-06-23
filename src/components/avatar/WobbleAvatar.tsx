import { useEffect, useRef, useState } from 'react';
import { useAppData } from '../../hooks/useAppData';
import type { AvatarState } from '../../types';

type AvatarSize = 'sm' | 'md' | 'lg' | 'xl';

interface WobbleAvatarProps {
  size?: AvatarSize;
  state?: AvatarState;
}

const sizeMap: Record<AvatarSize, { container: string; body: string; eye: string; mouth: string }> = {
  sm: { container: 'w-16 h-16', body: 'w-14 h-14', eye: 'w-1.5 h-1.5', mouth: 'w-3 h-1' },
  md: { container: 'w-24 h-24', body: 'w-20 h-20', eye: 'w-2 h-2', mouth: 'w-4 h-1.5' },
  lg: { container: 'w-36 h-36', body: 'w-30 h-30', eye: 'w-3 h-3', mouth: 'w-6 h-2' },
  xl: { container: 'w-48 h-48', body: 'w-40 h-40', eye: 'w-4 h-4', mouth: 'w-8 h-2.5' },
};

function localDate(daysOffset = 0): string {
  const d = new Date();
  if (daysOffset) d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${mo}-${day}`;
}

export function WobbleAvatar({ size = 'md', state: propState }: WobbleAvatarProps) {
  const { todayStatus, progress, settings } = useAppData();
  const [reducedMotion, setReducedMotion] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animRef = useRef<number>(0);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mediaQuery.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  const computeState = (): AvatarState => {
    const todayStr = localDate();
    const yesterdayStr = localDate(-1);

    // Completed today → vibrant
    if (todayStatus?.is_complete) return 'vibrant';

    // Returning after a gap of ≥1 missed day, nothing done yet today → welcome-back
    const lastComplete = progress?.last_complete_date;
    const hasHistory = (progress?.cumulative_checkins ?? 0) > 0;
    const returningAfterGap = hasHistory
      && lastComplete != null
      && lastComplete !== todayStr
      && lastComplete !== yesterdayStr;
    if (returningAfterGap && !todayStatus?.emotion_done && !todayStatus?.gratitude_done) {
      return 'welcome-back';
    }

    // Some progress today → content
    if (todayStatus?.emotion_done || todayStatus?.gratitude_done) return 'content';

    // Past reminder time and still incomplete → attentive (subtle cue, never guilt)
    if (settings?.reminder_time) {
      const [rHour, rMin] = settings.reminder_time.split(':').map(Number);
      const now = new Date();
      if (now.getHours() > rHour || (now.getHours() === rHour && now.getMinutes() >= rMin)) {
        return 'attentive';
      }
    }

    return 'calm';
  };

  const state = propState || computeState();
  const s = sizeMap[size];

  // Canvas-based animated avatar for non-reduced-motion
  useEffect(() => {
    if (reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    let t = 0;
    const w = rect.width;
    const h = rect.height;

    const draw = () => {
      t += 0.016;
      ctx.clearRect(0, 0, w, h);

      const cx = w / 2;
      const cy = h / 2;
      const baseR = Math.min(w, h) * 0.35;

      let wobbleX = 0;
      let wobbleY = 0;
      let wobbleScale = 1;
      let wobbleRot = 0;
      let color = '#06b6d4';
      let eyeOffset = 0;

      switch (state) {
        case 'vibrant':
          wobbleX = Math.sin(t * 4) * 6;
          wobbleY = Math.abs(Math.sin(t * 4)) * -8;
          wobbleScale = 1 + Math.sin(t * 8) * 0.08;
          wobbleRot = Math.sin(t * 3) * 0.15;
          color = '#06b6d4';
          eyeOffset = -2;
          break;
        case 'content':
          wobbleX = Math.sin(t * 1.5) * 3;
          wobbleY = Math.sin(t * 2) * 2;
          wobbleScale = 1 + Math.sin(t * 3) * 0.02;
          wobbleRot = Math.sin(t * 1.5) * 0.05;
          color = '#0891b2';
          eyeOffset = 0;
          break;
        case 'calm':
          wobbleX = Math.sin(t * 0.8) * 2;
          wobbleY = Math.sin(t * 1.2) * 1.5;
          wobbleScale = 1 + Math.sin(t * 2) * 0.01;
          color = '#0e7490';
          eyeOffset = 1;
          break;
        case 'attentive':
          wobbleX = Math.sin(t * 2) * 4;
          wobbleY = Math.sin(t * 2.5) * 3;
          wobbleScale = 1 + Math.sin(t * 3) * 0.04;
          color = '#155e75';
          eyeOffset = -1;
          break;
        case 'welcome-back':
          wobbleX = Math.sin(t * 3) * 5;
          wobbleY = Math.abs(Math.sin(t * 3)) * -6;
          wobbleScale = 1 + Math.sin(t * 6) * 0.06;
          wobbleRot = Math.sin(t * 2.5) * 0.1;
          color = '#06b6d4';
          eyeOffset = -2;
          break;
      }

      ctx.save();
      ctx.translate(cx + wobbleX, cy + wobbleY);
      ctx.rotate(wobbleRot);
      ctx.scale(wobbleScale, wobbleScale);

      // Body (squishy blob)
      ctx.beginPath();
      const points = 12;
      for (let i = 0; i <= points; i++) {
        const angle = (i / points) * Math.PI * 2;
        const r = baseR + Math.sin(angle * 3 + t * 2) * 3 + Math.sin(angle * 5 + t * 1.5) * 2;
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();

      // Gradient fill - cyan/teal instead of amber
      const grad = ctx.createRadialGradient(0, -baseR * 0.3, 0, 0, 0, baseR);
      grad.addColorStop(0, color);
      grad.addColorStop(1, '#0e7490');
      ctx.fillStyle = grad;
      ctx.fill();

      // Shine
      ctx.beginPath();
      ctx.ellipse(-baseR * 0.25, -baseR * 0.35, baseR * 0.2, baseR * 0.12, -0.3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fill();

      // Eyes
      const eyeY = -baseR * 0.15 + eyeOffset;
      const eyeX = baseR * 0.2;
      const eyeR = baseR * 0.12;

      // Left eye
      ctx.beginPath();
      ctx.arc(-eyeX, eyeY, eyeR, 0, Math.PI * 2);
      ctx.fillStyle = 'white';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-eyeX + eyeR * 0.2, eyeY - eyeR * 0.1, eyeR * 0.5, 0, Math.PI * 2);
      ctx.fillStyle = '#0a0e27';
      ctx.fill();

      // Right eye
      ctx.beginPath();
      ctx.arc(eyeX, eyeY, eyeR, 0, Math.PI * 2);
      ctx.fillStyle = 'white';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(eyeX + eyeR * 0.2, eyeY - eyeR * 0.1, eyeR * 0.5, 0, Math.PI * 2);
      ctx.fillStyle = '#0a0e27';
      ctx.fill();

      // Mouth (smile, always happy - no sad states per PRD)
      ctx.beginPath();
      ctx.arc(0, baseR * 0.15, baseR * 0.2, 0.1, Math.PI - 0.1);
      ctx.strokeStyle = '#0a0e27';
      ctx.lineWidth = Math.max(2, baseR * 0.05);
      ctx.lineCap = 'round';
      ctx.stroke();

      // Blush (content/vibrant)
      if (state === 'content' || state === 'vibrant' || state === 'welcome-back') {
        ctx.beginPath();
        ctx.ellipse(-baseR * 0.45, baseR * 0.05, baseR * 0.1, baseR * 0.06, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(244,63,94,0.2)';
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(baseR * 0.45, baseR * 0.05, baseR * 0.1, baseR * 0.06, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(244,63,94,0.2)';
        ctx.fill();
      }

      ctx.restore();

      animRef.current = requestAnimationFrame(draw);
    };

    animRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animRef.current);
  }, [state, reducedMotion]);

  if (reducedMotion) {
    return (
      <div className={`${s.container} flex items-center justify-center`}>
        <div className={`${s.body} rounded-full flex items-center justify-center relative overflow-hidden`} style={{ background: 'linear-gradient(135deg, #06b6d4, #0e7490)' }}>
          <div className="relative z-10 text-center">
            <div className="flex gap-2 justify-center mb-1">
              <div className={`${s.eye} rounded-full bg-white`} />
              <div className={`${s.eye} rounded-full bg-white`} />
            </div>
            <div className={`${s.mouth} rounded-full`} style={{ backgroundColor: '#0a0e27', borderRadius: '0 0 999px 999px' }} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`${s.container} flex items-center justify-center`}>
      <canvas
        ref={canvasRef}
        className="w-full h-full"
        style={{ width: '100%', height: '100%' }}
      />
    </div>
  );
}
