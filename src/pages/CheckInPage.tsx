import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useAppData } from '../hooks/useAppData';
import { useAuth } from '../hooks/useAuth';
import { WobbleAvatar } from '../components/avatar/WobbleAvatar';
import { CheckInProgress } from '../components/checkin/CheckInProgress';
import { getHabitsForDate, cn } from '../utils';
import {
  MOOD_LABELS,
  MOOD_EMOJIS,
  EMOTION_TAGS,
  type MoodLevel,
  type Habit,
  type HabitCompletion,
  type AvatarState,
} from '../types';
import { format } from 'date-fns';
import {
  Check,
  X,
  Heart,
  PenLine,
  Tag,
  ListTodo,
  Loader2,
} from 'lucide-react';

function localDateStr(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function CheckInPage() {
  const today = new Date();
  const todayStr = localDateStr(today); // local date, not UTC

  const { user } = useAuth();
  const {
    getJournalEntry,
    saveJournalEntry,
    getHabits,
    getHabitCompletions,
    saveHabitCompletion,
  } = useAppData();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Journal state
  const [mood, setMood] = useState<number | null>(null);
  const [emotionTags, setEmotionTags] = useState<string[]>([]);
  const [gratitude1, setGratitude1] = useState('');
  const [gratitude2, setGratitude2] = useState('');
  const [gratitude3, setGratitude3] = useState('');
  const [thoughts, setThoughts] = useState('');
  // Local note field for emotion section (maps to thoughts in schema)
  const [emotionNote, setEmotionNote] = useState('');

  // Habits state
  const [habits, setHabits] = useState<Habit[]>([]);
  const [completions, setCompletions] = useState<HabitCompletion[]>([]);

  // Celebration
  const [showCelebration, setShowCelebration] = useState(false);
  const prevCompleteRef = useRef(false);

  // Debounce ref
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load data on mount
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      const [entry, allHabits, allCompletions] = await Promise.all([
        getJournalEntry(todayStr),
        getHabits(),
        getHabitCompletions(todayStr),
      ]);
      if (cancelled) return;

      if (entry) {
        setMood(entry.mood);
        setEmotionTags(entry.emotion_tags || []);
        setGratitude1(entry.gratitude_1 || '');
        setGratitude2(entry.gratitude_2 || '');
        setGratitude3(entry.gratitude_3 || '');
        const loadedThoughts = entry.thoughts || '';
        setThoughts(loadedThoughts);
        setEmotionNote(loadedThoughts);
      }

      const todaysHabits = getHabitsForDate(allHabits, today);
      setHabits(todaysHabits);
      setCompletions(allCompletions);
      setLoading(false);
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [getJournalEntry, getHabits, getHabitCompletions]);

  // Derived state
  const todaysHabits = useMemo(() => habits, [habits]);

  const latestCompletionByHabit = useMemo(() => {
    const map = new Map<string, HabitCompletion>();
    for (const c of completions) {
      const existing = map.get(c.habit_id);
      if (
        !existing ||
        new Date(c.actioned_at).getTime() > new Date(existing.actioned_at).getTime()
      ) {
        map.set(c.habit_id, c);
      }
    }
    return map;
  }, [completions]);

  const habitsDone = useMemo(() => {
    return todaysHabits.filter((h) => latestCompletionByHabit.has(h.id)).length;
  }, [todaysHabits, latestCompletionByHabit]);

  const habitsTotal = todaysHabits.length;

  const emotionDone = mood !== null && mood !== undefined;
  const gratitudeDone =
    gratitude1.trim().length > 0 &&
    gratitude2.trim().length > 0 &&
    gratitude3.trim().length > 0;
  // PRD FR-B5: all scheduled habits actioned (completed or skipped).
  // If there are zero habits today, that condition is trivially met.
  const dayComplete =
    emotionDone && gratitudeDone && (habitsTotal === 0 || habitsDone >= habitsTotal);

  const thoughtsDone = thoughts.trim().length > 0;

  // Avatar state
  const avatarState: AvatarState = useMemo(() => {
    if (dayComplete) return 'vibrant';
    if (emotionDone || gratitudeDone) return 'content';
    return 'calm';
  }, [dayComplete, emotionDone, gratitudeDone]);

  // Celebration trigger
  useEffect(() => {
    if (dayComplete && !prevCompleteRef.current) {
      setShowCelebration(true);
      const timer = setTimeout(() => setShowCelebration(false), 3500);
      prevCompleteRef.current = true;
      return () => clearTimeout(timer);
    }
    if (!dayComplete) {
      prevCompleteRef.current = false;
    }
  }, [dayComplete]);

  // Build journal payload
  const buildJournalPayload = useCallback(
    (overrides?: Partial<{
      mood: number | null;
      emotion_tags: string[];
      gratitude_1: string | null;
      gratitude_2: string | null;
      gratitude_3: string | null;
      thoughts: string | null;
    }>) => {
      // Combine emotion note and thoughts into single thoughts field
      const combinedThoughts =
        [emotionNote.trim(), thoughts.trim()].filter(Boolean).join('\n\n') || null;

      return {
        date: todayStr,
        mood: overrides?.mood !== undefined ? overrides.mood : mood,
        emotion_tags: overrides?.emotion_tags !== undefined ? overrides.emotion_tags : emotionTags,
        gratitude_1:
          overrides?.gratitude_1 !== undefined
            ? overrides.gratitude_1
            : gratitude1.trim() || null,
        gratitude_2:
          overrides?.gratitude_2 !== undefined
            ? overrides.gratitude_2
            : gratitude2.trim() || null,
        gratitude_3:
          overrides?.gratitude_3 !== undefined
            ? overrides.gratitude_3
            : gratitude3.trim() || null,
        thoughts: overrides?.thoughts !== undefined ? overrides.thoughts : combinedThoughts,
      };
    },
    [mood, emotionTags, gratitude1, gratitude2, gratitude3, thoughts, emotionNote]
  );

  // Save journal entry
  const queueSave = useCallback(() => {
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }
    saveTimeoutRef.current = setTimeout(() => {
      setSaving(true);
      saveJournalEntry(buildJournalPayload()).finally(() => {
        setSaving(false);
      });
    }, 700);
  }, [buildJournalPayload, saveJournalEntry]);

  // Mood change (immediate save)
  const handleMoodChange = useCallback(
    (level: MoodLevel) => {
      setMood(level);
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      setSaving(true);
      saveJournalEntry(
        buildJournalPayload({ mood: level, emotion_tags: emotionTags })
      ).finally(() => setSaving(false));
    },
    [buildJournalPayload, saveJournalEntry, emotionTags]
  );

  // Tag toggle
  const handleTagToggle = useCallback(
    (tag: string) => {
      const newTags = emotionTags.includes(tag)
        ? emotionTags.filter((t) => t !== tag)
        : [...emotionTags, tag];
      setEmotionTags(newTags);
      queueSave();
    },
    [emotionTags, queueSave]
  );

  // Gratitude change
  const handleGratitudeChange = useCallback(
    (index: number, value: string) => {
      if (index === 0) setGratitude1(value);
      if (index === 1) setGratitude2(value);
      if (index === 2) setGratitude3(value);
      queueSave();
    },
    [queueSave]
  );

  // Emotion note change
  const handleEmotionNoteChange = useCallback(
    (value: string) => {
      setEmotionNote(value);
      queueSave();
    },
    [queueSave]
  );

  // Thoughts change
  const handleThoughtsChange = useCallback(
    (value: string) => {
      setThoughts(value);
      queueSave();
    },
    [queueSave]
  );

  // Habit action
  const handleHabitAction = useCallback(
    async (habitId: string, status: 'completed' | 'skipped') => {
      const existing = latestCompletionByHabit.get(habitId);
      if (existing?.status === status) return;

      await saveHabitCompletion({
        habit_id: habitId,
        user_id: user?.id || '',
        date: todayStr,
        status,
      });

      const updated = await getHabitCompletions(todayStr);
      setCompletions(updated);
    },
    [latestCompletionByHabit, saveHabitCompletion, getHabitCompletions, user]
  );

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-wobble-deep">
        <div className="w-8 h-8 border-2 border-wobble-primary/30 border-t-wobble-primary rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-wobble-deep pb-28">
      <div className="max-w-lg mx-auto px-4 py-6 space-y-8">
        {/* Header */}
        <header className="text-center space-y-3">
          <div className="flex items-center justify-center gap-2">
            <p className="text-sm text-wobble-muted font-medium">
              {format(today, 'EEEE, MMMM d')}
            </p>
            {saving && (
              <Loader2 size={14} className="text-wobble-muted animate-spin" />
            )}
          </div>
          <div className="flex justify-center">
            <WobbleAvatar size="lg" state={avatarState} />
          </div>
          <CheckInProgress
            emotionDone={emotionDone}
            gratitudeDone={gratitudeDone}
            habitsDone={habitsDone}
            habitsTotal={habitsTotal}
            thoughtsDone={thoughtsDone}
          />
        </header>

        {/* Section 1: Emotion Capture */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-wobble-lavender/20 flex items-center justify-center">
              <PenLine size={16} className="text-wobble-lavender" />
            </div>
            <h2 className="text-lg font-semibold text-wobble-text">
              How are you feeling?
            </h2>
          </div>

          {/* Mood selector */}
          <div className="grid grid-cols-5 gap-2">
            {([1, 2, 3, 4, 5] as MoodLevel[]).map((level) => (
              <button
                key={level}
                onClick={() => handleMoodChange(level)}
                className={cn(
                  'flex flex-col items-center gap-1 p-3 rounded-xl transition-all border-2 min-h-[72px]',
                  mood === level
                    ? 'bg-wobble-primary/20 border-wobble-primary scale-105 shadow-sm'
                    : 'bg-wobble-card border-wobble-border hover:border-wobble-primary/40'
                )}
              >
                <span className="text-2xl select-none">
                  {MOOD_EMOJIS[level]}
                </span>
                <span className={cn(
                  'text-[11px] font-medium leading-tight',
                  mood === level ? 'text-wobble-primary' : 'text-wobble-muted'
                )}>
                  {MOOD_LABELS[level]}
                </span>
              </button>
            ))}
          </div>

          {/* Emotion tags */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-sm text-wobble-muted">
              <Tag size={14} />
              <span>Tap any that fit</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {EMOTION_TAGS.map((tag) => (
                <button
                  key={tag}
                  onClick={() => handleTagToggle(tag)}
                  className={cn(
                    'px-3.5 py-2 rounded-full text-sm font-medium transition-all border min-h-[40px]',
                    emotionTags.includes(tag)
                      ? 'bg-wobble-lavender/20 border-wobble-lavender/60 text-wobble-lavender'
                      : 'bg-wobble-card border-wobble-border text-wobble-muted hover:border-wobble-primary/30'
                  )}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          {/* Optional emotion note */}
          <div className="space-y-2">
            <label className="text-sm text-wobble-muted">
              Anything else about your mood? (optional)
            </label>
            <textarea
              value={emotionNote}
              onChange={(e) => handleEmotionNoteChange(e.target.value)}
              placeholder="Add a quick note..."
              rows={2}
              className="w-full px-4 py-3 bg-wobble-card rounded-xl border border-wobble-border text-wobble-text placeholder:text-wobble-dim resize-none focus:border-wobble-primary/50 transition-colors"
            />
          </div>
        </section>

        {/* Section 2: Gratitudes */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-wobble-rose/20 flex items-center justify-center">
              <Heart size={16} className="text-wobble-rose" />
            </div>
            <h2 className="text-lg font-semibold text-wobble-text">
              Three gratitudes
            </h2>
          </div>
          <div className="space-y-3">
            {[gratitude1, gratitude2, gratitude3].map((value, i) => (
              <div
                key={i}
                className={cn(
                  'flex items-center gap-3 bg-wobble-card rounded-xl border px-4 py-3 transition-colors',
                  value.trim().length > 0
                    ? 'border-wobble-rose/40'
                    : 'border-wobble-border'
                )}
              >
                <Heart
                  size={18}
                  className={cn(
                    'shrink-0 transition-colors',
                    value.trim().length > 0 ? 'text-wobble-rose' : 'text-wobble-dim'
                  )}
                />
                <input
                  type="text"
                  value={i === 0 ? gratitude1 : i === 1 ? gratitude2 : gratitude3}
                  onChange={(e) => handleGratitudeChange(i, e.target.value)}
                  placeholder={`I'm grateful for...`}
                  className="flex-1 bg-transparent outline-none text-wobble-text placeholder:text-wobble-dim min-h-[24px]"
                />
                {value.trim().length > 0 && (
                  <div className="w-5 h-5 rounded-full bg-wobble-sage/30 flex items-center justify-center shrink-0">
                    <Check size={12} className="text-wobble-sage" strokeWidth={3} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Section 3: Habits */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-wobble-sage/20 flex items-center justify-center">
              <ListTodo size={16} className="text-wobble-sage" />
            </div>
            <h2 className="text-lg font-semibold text-wobble-text">
              Today's habits
            </h2>
          </div>

          {todaysHabits.length === 0 ? (
            <div className="bg-wobble-card rounded-xl border border-wobble-border p-6 text-center space-y-2">
              <p className="text-wobble-muted text-sm">
                No habits scheduled for today
              </p>
              <p className="text-xs text-wobble-dim">
                Add habits in the Habits tab to see them here
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {todaysHabits.map((habit) => {
                const completion = latestCompletionByHabit.get(habit.id);
                const isCompleted = completion?.status === 'completed';
                const isSkipped = completion?.status === 'skipped';
                const isActioned = isCompleted || isSkipped;

                const habitColor = habit.color?.startsWith('bg-')
                  ? habit.color
                  : habit.color
                    ? `bg-${habit.color}`
                    : 'bg-wobble-primary/20';

                return (
                  <div
                    key={habit.id}
                    className={cn(
                      'flex items-center gap-3 rounded-xl border px-4 py-3 transition-all',
                      isCompleted
                        ? 'bg-wobble-sage/10 border-wobble-sage/30'
                        : isSkipped
                          ? 'bg-wobble-elevated border-wobble-border'
                          : 'bg-wobble-card border-wobble-border'
                    )}
                  >
                    <div
                      className={cn(
                        'w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-lg',
                        habitColor
                      )}
                    >
                      {habit.icon ? (
                        <span className="select-none">{habit.icon}</span>
                      ) : (
                        <ListTodo size={18} className="text-wobble-text" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p
                        className={cn(
                          'font-medium truncate',
                          isSkipped ? 'text-wobble-dim line-through' : 'text-wobble-text'
                        )}
                      >
                        {habit.name}
                      </p>
                      {isCompleted && (
                        <p className="text-[11px] text-wobble-sage font-medium">
                          Completed ✓
                        </p>
                      )}
                      {isSkipped && (
                        <p className="text-[11px] text-wobble-muted font-medium">
                          Skipped
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {!isActioned ? (
                        <>
                          <button
                            onClick={() => handleHabitAction(habit.id, 'completed')}
                            className="w-11 h-11 rounded-xl bg-wobble-sage/20 flex items-center justify-center active:scale-95 transition-transform hover:bg-wobble-sage/30"
                            aria-label={`Complete ${habit.name}`}
                          >
                            <Check size={20} className="text-wobble-sage" strokeWidth={2.5} />
                          </button>
                          <button
                            onClick={() => handleHabitAction(habit.id, 'skipped')}
                            className="w-11 h-11 rounded-xl bg-wobble-elevated flex items-center justify-center active:scale-95 transition-transform hover:bg-wobble-border"
                            aria-label={`Skip ${habit.name}`}
                          >
                            <X size={20} className="text-wobble-muted" strokeWidth={2.5} />
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={() =>
                            handleHabitAction(
                              habit.id,
                              isCompleted ? 'skipped' : 'completed'
                            )
                          }
                          className={cn(
                            'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors min-h-[36px]',
                            isCompleted
                              ? 'bg-wobble-sage/20 text-wobble-sage'
                              : 'bg-wobble-elevated text-wobble-muted'
                          )}
                        >
                          {isCompleted ? 'Done' : 'Skipped'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Section 4: Optional Thoughts */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-wobble-sky/20 flex items-center justify-center">
              <PenLine size={16} className="text-wobble-sky" />
            </div>
            <div className="flex-1">
              <h2 className="text-lg font-semibold text-wobble-text">
                Optional thoughts
              </h2>
              <p className="text-xs text-wobble-dim">
                Always optional — never blocks completion
              </p>
            </div>
          </div>
          <textarea
            value={thoughts}
            onChange={(e) => handleThoughtsChange(e.target.value)}
            placeholder="Anything else on your mind today?"
            rows={4}
            className="w-full px-4 py-3 bg-wobble-card rounded-xl border border-wobble-border text-wobble-text placeholder:text-wobble-dim resize-none focus:border-wobble-primary/50 transition-colors"
          />
        </section>
      </div>

      {/* Celebration overlay */}
      {showCelebration && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center px-4">
          <div className="bg-wobble-card rounded-3xl p-8 text-center shadow-2xl max-w-xs w-full border border-wobble-primary/30 animate-bounce-soft">
            <div className="flex justify-center mb-4">
              <WobbleAvatar size="xl" state="vibrant" />
            </div>
            <h2 className="text-2xl font-bold text-wobble-text mb-1">
              Day complete!
            </h2>
            <p className="text-wobble-muted text-sm">
              Great job checking in today. See you tomorrow!
            </p>
            <div className="mt-5 flex justify-center gap-1">
              {['bg-wobble-primary', 'bg-wobble-lavender', 'bg-wobble-rose', 'bg-wobble-sage', 'bg-wobble-sky'].map(
                (color, i) => (
                  <div
                    key={i}
                    className={cn(
                      'w-2.5 h-2.5 rounded-full animate-pulse',
                      color
                    )}
                    style={{ animationDelay: `${i * 150}ms` }}
                  />
                )
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
