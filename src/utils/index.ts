import type { Habit } from '../types';

export function getHabitsForDate(habits: Habit[], date: Date): Habit[] {
  const dayNames = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const dayName = dayNames[date.getDay()];
  // Use local date components to avoid UTC-offset bugs for one_off habits
  const y = date.getFullYear();
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const dateStr = `${y}-${mo}-${d}`;
  
  return habits.filter(h => {
    if (!h.active || h.archived_at) return false;
    
    switch (h.schedule_type) {
      case 'daily':
        return true;
      case 'days_of_week':
        return h.schedule_config?.days?.includes(dayName) || false;
      case 'one_off':
        return h.schedule_config?.date === dateStr;
      default:
        return false;
    }
  });
}

export function isDayComplete(
  status: { emotion_done: boolean; gratitude_done: boolean; habits_done: number; habits_total: number } | null
): boolean {
  if (!status) return false;
  // PRD FR-B5: 0 scheduled habits counts as trivially actioned
  return status.emotion_done && status.gratitude_done && (status.habits_total === 0 || status.habits_done >= status.habits_total);
}

export function calculateStreak(lastCompleteDate: string | null | undefined): {
  current: number;
  longest: number;
} {
  if (!lastCompleteDate) return { current: 0, longest: 0 };
  
  const last = new Date(lastCompleteDate);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  last.setHours(0, 0, 0, 0);
  
  const diffDays = Math.floor((today.getTime() - last.getTime()) / (1000 * 60 * 60 * 24));
  
  if (diffDays === 0) return { current: 1, longest: 1 };
  if (diffDays === 1) return { current: 1, longest: 1 };
  
  return { current: 0, longest: 0 };
}

export function formatDate(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function localDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getWeekDates(): string[] {
  const dates: string[] = [];
  const today = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    // Use local date components (not toISOString, which is UTC) so the week aligns
    // with the dates entries are saved under everywhere else in the app.
    dates.push(localDateString(d));
  }
  return dates;
}

export function getWeekStart(date: Date = new Date()): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function getWeekEnd(date: Date = new Date()): Date {
  const start = getWeekStart(date);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  end.setHours(23, 59, 59, 999);
  return end;
}

export function cn(...classes: (string | undefined | false | null)[]) {
  return classes.filter(Boolean).join(' ');
}
