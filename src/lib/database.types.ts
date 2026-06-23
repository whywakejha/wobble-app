export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          display_name: string | null
          email: string | null
          timezone: string
          created_at: string
        }
        Insert: {
          id: string
          display_name?: string | null
          email?: string | null
          timezone?: string
          created_at?: string
        }
        Update: {
          id?: string
          display_name?: string | null
          email?: string | null
          timezone?: string
          created_at?: string
        }
      }
      settings: {
        Row: {
          id: string
          user_id: string
          reminder_time: string
          quiet_hours_start: string
          quiet_hours_end: string
          push_enabled: boolean
          email_enabled: boolean
          avatar_name: string
          gratitude_threshold: number
          reduced_motion_override: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          reminder_time?: string
          quiet_hours_start?: string
          quiet_hours_end?: string
          push_enabled?: boolean
          email_enabled?: boolean
          avatar_name?: string
          gratitude_threshold?: number
          reduced_motion_override?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          reminder_time?: string
          quiet_hours_start?: string
          quiet_hours_end?: string
          push_enabled?: boolean
          email_enabled?: boolean
          avatar_name?: string
          gratitude_threshold?: number
          reduced_motion_override?: boolean
          created_at?: string
          updated_at?: string
        }
      }
      journal_entries: {
        Row: {
          id: string
          user_id: string
          date: string
          mood: number | null
          emotion_tags: string[]
          gratitude_1: string | null
          gratitude_2: string | null
          gratitude_3: string | null
          thoughts: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          date: string
          mood?: number | null
          emotion_tags?: string[]
          gratitude_1?: string | null
          gratitude_2?: string | null
          gratitude_3?: string | null
          thoughts?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          date?: string
          mood?: number | null
          emotion_tags?: string[]
          gratitude_1?: string | null
          gratitude_2?: string | null
          gratitude_3?: string | null
          thoughts?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      habits: {
        Row: {
          id: string
          user_id: string
          name: string
          icon: string
          color: string
          schedule_type: string
          schedule_config: Json
          sort_order: number
          active: boolean
          created_at: string
          archived_at: string | null
        }
        Insert: {
          id?: string
          user_id: string
          name: string
          icon?: string
          color?: string
          schedule_type: string
          schedule_config?: Json
          sort_order?: number
          active?: boolean
          created_at?: string
          archived_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          icon?: string
          color?: string
          schedule_type?: string
          schedule_config?: Json
          sort_order?: number
          active?: boolean
          created_at?: string
          archived_at?: string | null
        }
      }
      habit_completions: {
        Row: {
          id: string
          habit_id: string
          user_id: string
          date: string
          status: string
          actioned_at: string
        }
        Insert: {
          id?: string
          habit_id: string
          user_id: string
          date: string
          status: string
          actioned_at?: string
        }
        Update: {
          id?: string
          habit_id?: string
          user_id?: string
          date?: string
          status?: string
          actioned_at?: string
        }
      }
      daily_status: {
        Row: {
          id: string
          user_id: string
          date: string
          emotion_done: boolean
          gratitude_done: boolean
          habits_done: number
          habits_total: number
          is_complete: boolean
          completed_at: string | null
        }
        Insert: {
          id?: string
          user_id: string
          date: string
          emotion_done?: boolean
          gratitude_done?: boolean
          habits_done?: number
          habits_total?: number
          is_complete?: boolean
          completed_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          date?: string
          emotion_done?: boolean
          gratitude_done?: boolean
          habits_done?: number
          habits_total?: number
          is_complete?: boolean
          completed_at?: string | null
        }
      }
      progress: {
        Row: {
          id: string
          user_id: string
          cumulative_checkins: number
          avatar_stage: number
          xp: number
          current_streak: number
          longest_streak: number
          last_complete_date: string | null
          freezes_available: number
          freezes_used: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          cumulative_checkins?: number
          avatar_stage?: number
          xp?: number
          current_streak?: number
          longest_streak?: number
          last_complete_date?: string | null
          freezes_available?: number
          freezes_used?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          cumulative_checkins?: number
          avatar_stage?: number
          xp?: number
          current_streak?: number
          longest_streak?: number
          last_complete_date?: string | null
          freezes_available?: number
          freezes_used?: number
          created_at?: string
          updated_at?: string
        }
      }
      push_subscriptions: {
        Row: {
          id: string
          user_id: string
          subscription: Json
          created_at: string
          last_valid_at: string
        }
        Insert: {
          id?: string
          user_id: string
          subscription: Json
          created_at?: string
          last_valid_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          subscription?: Json
          created_at?: string
          last_valid_at?: string
        }
      }
      notification_logs: {
        Row: {
          id: string
          user_id: string
          type: string
          channel: string
          scheduled_for: string | null
          sent_at: string
          status: string
          payload: string | null
        }
        Insert: {
          id?: string
          user_id: string
          type: string
          channel: string
          scheduled_for?: string | null
          sent_at?: string
          status: string
          payload?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          type?: string
          channel?: string
          scheduled_for?: string | null
          sent_at?: string
          status?: string
          payload?: string | null
        }
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
