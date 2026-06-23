export interface Profile {
  id: string;
  display_name: string | null;
  email: string | null;
  timezone: string;
  created_at: string;
}

export interface Settings {
  id: string;
  user_id: string;
  reminder_time: string;
  quiet_hours_start: string;
  quiet_hours_end: string;
  push_enabled: boolean;
  email_enabled: boolean;
  avatar_name: string;
  gratitude_threshold: number;
  reduced_motion_override: boolean;
}

export interface JournalEntry {
  id: string;
  user_id: string;
  date: string;
  mood: number | null;
  emotion_tags: string[];
  gratitude_1: string | null;
  gratitude_2: string | null;
  gratitude_3: string | null;
  thoughts: string | null;
  created_at: string;
  updated_at: string;
}

export interface Habit {
  id: string;
  user_id: string;
  name: string;
  icon: string;
  color: string;
  schedule_type: 'daily' | 'days_of_week' | 'one_off';
  schedule_config: {
    days?: string[];
    date?: string;
  };
  sort_order: number;
  active: boolean;
  created_at: string;
  archived_at: string | null;
}

export interface HabitCompletion {
  id: string;
  habit_id: string;
  user_id: string;
  date: string;
  status: 'completed' | 'skipped';
  actioned_at: string;
}

export interface DailyStatus {
  id: string;
  user_id: string;
  date: string;
  emotion_done: boolean;
  gratitude_done: boolean;
  habits_done: number;
  habits_total: number;
  is_complete: boolean;
  completed_at: string | null;
}

export interface Progress {
  id: string;
  user_id: string;
  cumulative_checkins: number;
  avatar_stage: number;
  xp: number;
  current_streak: number;
  longest_streak: number;
  last_complete_date: string | null;
  freezes_available: number;
  freezes_used: number;
}

export type AvatarState = 'vibrant' | 'content' | 'calm' | 'attentive' | 'welcome-back';

export type MoodLevel = 1 | 2 | 3 | 4 | 5;

export const EMOTION_TAGS = [
  'calm', 'anxious', 'energized', 'tired', 'grateful',
  'frustrated', 'happy', 'sad', 'focused', 'distracted',
  'peaceful', 'stressed', 'creative', 'bored', 'hopeful'
] as const;

export const MOOD_LABELS: Record<MoodLevel, string> = {
  1: 'Rough',
  2: 'Low',
  3: 'Okay',
  4: 'Good',
  5: 'Great',
};

export const MOOD_EMOJIS: Record<MoodLevel, string> = {
  1: '🌧️',
  2: '☁️',
  3: '⛅',
  4: '🌤️',
  5: '☀️',
};
