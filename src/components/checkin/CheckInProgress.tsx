import { Smile, Heart, ListChecks, Sparkles } from 'lucide-react';
import { cn } from '../../utils';

export interface CheckInProgressProps {
  emotionDone: boolean;
  gratitudeDone: boolean;
  habitsDone: number;
  habitsTotal: number;
  thoughtsDone?: boolean;
  className?: string;
}

export function CheckInProgress({
  emotionDone,
  gratitudeDone,
  habitsDone,
  habitsTotal,
  thoughtsDone,
  className,
}: CheckInProgressProps) {
  const steps = [
    {
      label: 'Emotion',
      done: emotionDone,
      icon: Smile,
      activeColor: 'bg-wobble-lavender/30',
      iconColor: 'text-wobble-lavender',
    },
    {
      label: 'Gratitude',
      done: gratitudeDone,
      icon: Heart,
      activeColor: 'bg-wobble-rose/30',
      iconColor: 'text-wobble-rose',
    },
    {
      label: 'Habits',
      // 0 habits means trivially done (PRD: all scheduled habits actioned)
      done: habitsTotal === 0 ? false : habitsDone >= habitsTotal,
      icon: ListChecks,
      activeColor: 'bg-wobble-sage/30',
      iconColor: 'text-wobble-sage',
      count: habitsTotal > 0 ? `${habitsDone}/${habitsTotal}` : undefined,
    },
    {
      label: 'Thoughts',
      done: !!thoughtsDone,
      icon: Sparkles,
      activeColor: 'bg-wobble-sky/30',
      iconColor: 'text-wobble-sky',
      optional: true,
    },
  ];

  return (
    <div className={cn('flex items-center justify-center gap-3', className)}>
      {steps.map((step) => {
        const Icon = step.icon;
        const isDone = step.done;
        return (
          <div key={step.label} className="flex flex-col items-center gap-1">
            <div
              className={cn(
                'w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 relative',
                isDone
                  ? cn(step.activeColor, 'scale-100')
                  : 'bg-wobble-elevated border border-wobble-border scale-95'
              )}
            >
              <Icon
                size={18}
                className={cn(
                  'transition-colors',
                  isDone ? step.iconColor : 'text-wobble-dim'
                )}
              />
              {isDone && (
                <div className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-wobble-deep rounded-full flex items-center justify-center shadow-sm border border-wobble-border">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={3}
                    className="w-2.5 h-2.5 text-wobble-primary"
                  >
                    <path d="M5 13l4 4L19 7" />
                  </svg>
                </div>
              )}
            </div>
            <span
              className={cn(
                'text-[10px] font-medium transition-colors',
                isDone ? 'text-wobble-text' : 'text-wobble-dim'
              )}
            >
              {step.label}
            </span>
            {step.count && (
              <span
                className={cn(
                  'text-[10px] font-medium',
                  isDone ? step.iconColor : 'text-wobble-dim'
                )}
              >
                {step.count}
              </span>
            )}
            {step.optional && !isDone && (
              <span className="text-[9px] text-wobble-dim">opt.</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
