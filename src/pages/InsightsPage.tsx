import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { format, subDays, parseISO } from 'date-fns';
import {
  TrendingUp, Calendar, Zap, BarChart3, Smile, Award, Flame,
  ChevronDown, Info,
} from 'lucide-react';
import { useAppData } from '../hooks/useAppData';
import { WobbleAvatar } from '../components/avatar/WobbleAvatar';
import { MOOD_LABELS, MOOD_EMOJIS, type MoodLevel, type JournalEntry, type Habit, type HabitCompletion } from '../types';
import { cn, getWeekDates } from '../utils';

const RANGE_OPTIONS = [
  { label: '7 days', value: 7 },
  { label: '14 days', value: 14 },
  { label: '30 days', value: 30 },
];

const HABIT_RANGE_OPTIONS = [
  { label: '7 days', value: 7 },
  { label: '30 days', value: 30 },
];

export function InsightsPage() {
  const {
    getJournalEntry, getHabits, getHabitCompletions, progress,
  } = useAppData();
  const [loading, setLoading] = useState(true);
  const [moodRange, setMoodRange] = useState(7);
  const [habitRange, setHabitRange] = useState(7);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [completions, setCompletions] = useState<HabitCompletion[]>([]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const maxRange = Math.max(moodRange, habitRange, 7);
      const dates: string[] = [];
      for (let i = 0; i < maxRange; i++) {
        const d = subDays(new Date(), i);
        dates.push(format(d, 'yyyy-MM-dd'));
      }

      const entryPromises = dates.map((date) => getJournalEntry(date));
      const completionPromises = dates.map((date) => getHabitCompletions(date));
      const [allEntries, allHabits, allCompletionsNested] = await Promise.all([
        Promise.all(entryPromises),
        getHabits(),
        Promise.all(completionPromises),
      ]);

      setEntries(allEntries.filter((e): e is JournalEntry => e !== null));
      setHabits(allHabits);
      setCompletions(allCompletionsNested.flat());
    } catch (err) {
      console.error('Failed to load insights data:', err);
    } finally {
      setLoading(false);
    }
  }, [getJournalEntry, getHabits, getHabitCompletions, moodRange, habitRange]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Weekly Recap (last 7 days)
  const weekDates = useMemo(() => getWeekDates(), []);
  const weekEntries = useMemo(
    () => entries.filter((e) => weekDates.includes(e.date)),
    [entries, weekDates]
  );

  const daysCompleted = useMemo(() => {
    return weekEntries.filter((e) => e.mood !== null && (e.gratitude_1 || e.gratitude_2 || e.gratitude_3)).length;
  }, [weekEntries]);

  const dominantMood = useMemo(() => {
    const moodCounts: Record<number, number> = {};
    weekEntries.forEach((e) => {
      if (e.mood) {
        moodCounts[e.mood] = (moodCounts[e.mood] || 0) + 1;
      }
    });
    const sorted = Object.entries(moodCounts).sort((a, b) => b[1] - a[1]);
    return sorted.length > 0 ? (Number(sorted[0][0]) as MoodLevel) : null;
  }, [weekEntries]);

  const totalGratitudes = useMemo(() => {
    return weekEntries.reduce((sum, e) => {
      let count = 0;
      if (e.gratitude_1) count++;
      if (e.gratitude_2) count++;
      if (e.gratitude_3) count++;
      return sum + count;
    }, 0);
  }, [weekEntries]);

  const habitCompletionRate = useMemo(() => {
    const weekCompletions = completions.filter((c) => weekDates.includes(c.date) && c.status === 'completed');
    const totalScheduled = weekDates.reduce((sum, date) => {
      const dayHabits = habits.filter((h) => {
        if (!h.active || h.archived_at) return false;
        if (h.schedule_type === 'daily') return true;
        if (h.schedule_type === 'days_of_week') {
          const dayName = format(parseISO(date), 'EEE').toLowerCase().slice(0, 3);
          return h.schedule_config?.days?.includes(dayName) ?? false;
        }
        if (h.schedule_type === 'one_off') return h.schedule_config?.date === date;
        return false;
      });
      return sum + dayHabits.length;
    }, 0);
    if (totalScheduled === 0) return 0;
    return Math.round((weekCompletions.length / totalScheduled) * 100);
  }, [completions, weekDates, habits]);

  // Mood Trend Data
  const moodTrendData = useMemo(() => {
    const dates: string[] = [];
    for (let i = moodRange - 1; i >= 0; i--) {
      dates.push(format(subDays(new Date(), i), 'yyyy-MM-dd'));
    }
    return dates.map((date) => {
      const entry = entries.find((e) => e.date === date);
      return {
        date: format(parseISO(date), 'MMM d'),
        fullDate: date,
        mood: entry?.mood ?? null,
      };
    });
  }, [entries, moodRange]);

  const hasMoodData = moodTrendData.some((d) => d.mood !== null);

  // Emotion Frequency
  const emotionFrequency = useMemo(() => {
    const counts: Record<string, number> = {};
    entries.forEach((e) => {
      e.emotion_tags.forEach((tag) => {
        counts[tag] = (counts[tag] || 0) + 1;
      });
    });
    return Object.entries(counts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [entries]);

  const hasEmotionData = emotionFrequency.length > 0;

  // Habit Completion Data
  const habitCompletionData = useMemo(() => {
    const dates: string[] = [];
    for (let i = habitRange - 1; i >= 0; i--) {
      dates.push(format(subDays(new Date(), i), 'yyyy-MM-dd'));
    }
    return habits
      .filter((h) => h.active && !h.archived_at)
      .map((habit) => {
        let scheduled = 0;
        let completed = 0;
        dates.forEach((date) => {
          let isScheduled = false;
          if (habit.schedule_type === 'daily') isScheduled = true;
          else if (habit.schedule_type === 'days_of_week') {
            const dayName = format(parseISO(date), 'EEE').toLowerCase().slice(0, 3);
            isScheduled = habit.schedule_config?.days?.includes(dayName) ?? false;
          } else if (habit.schedule_type === 'one_off') {
            isScheduled = habit.schedule_config?.date === date;
          }
          if (isScheduled) {
            scheduled++;
            const done = completions.some(
              (c) => c.habit_id === habit.id && c.date === date && c.status === 'completed'
            );
            if (done) completed++;
          }
        });
        const rate = scheduled > 0 ? Math.round((completed / scheduled) * 100) : 0;
        return { name: habit.name, rate, completed, scheduled, color: habit.color };
      });
  }, [habits, completions, habitRange]);

  const hasHabitData = habitCompletionData.length > 0 && habitCompletionData.some((h) => h.scheduled > 0);

  // Colors for emotion bars
  const emotionBarColors = [
    'bg-wobble-warm', 'bg-wobble-peach', 'bg-wobble-sage', 'bg-wobble-lavender',
    'bg-wobble-sky', 'bg-wobble-rose', 'bg-wobble-coral', 'bg-wobble-mint',
  ];

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-wobble-deep">
        <div className="w-8 h-8 border-2 border-wobble-primary/30 border-t-wobble-primary rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-lg mx-auto space-y-8 pb-24">
      <header className="text-center space-y-1">
        <p className="text-sm text-wobble-muted">Your journey</p>
        <h1 className="text-2xl font-bold text-wobble-text">Insights</h1>
      </header>

      {/* Weekly Recap Card */}
      <section className="bg-wobble-card rounded-2xl p-5 border border-wobble-border space-y-4">
        <div className="flex items-center gap-2">
          <Calendar size={18} className="text-wobble-primary" />
          <h2 className="font-semibold text-wobble-text">This Week&apos;s Recap</h2>
        </div>

        {weekEntries.length === 0 ? (
          <div className="text-center py-6 space-y-2">
            <Smile size={32} className="mx-auto text-wobble-muted" />
            <p className="text-sm text-wobble-muted">
              No entries yet this week. Start your first check-in to see your patterns grow!
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-wobble-primary/10 rounded-xl p-3 text-center border border-wobble-primary/20">
              <p className="text-2xl font-bold text-wobble-primary">{daysCompleted}<span className="text-sm font-normal text-wobble-muted">/7</span></p>
              <p className="text-xs text-wobble-muted">Days checked in</p>
            </div>
            <div className="bg-wobble-lavender/15 rounded-xl p-3 text-center border border-wobble-lavender/20">
              <p className="text-2xl font-bold text-wobble-lavender">
                {dominantMood ? `${MOOD_EMOJIS[dominantMood]} ${MOOD_LABELS[dominantMood]}` : '—'}
              </p>
              <p className="text-xs text-wobble-muted">Dominant mood</p>
            </div>
            <div className="bg-wobble-sage/15 rounded-xl p-3 text-center border border-wobble-sage/20">
              <p className="text-2xl font-bold text-wobble-sage">{totalGratitudes}</p>
              <p className="text-xs text-wobble-muted">Gratitudes logged</p>
            </div>
            <div className="bg-wobble-sky/15 rounded-xl p-3 text-center border border-wobble-sky/20">
              <p className="text-2xl font-bold text-wobble-sky">{habitCompletionRate}%</p>
              <p className="text-xs text-wobble-muted">Habit completion</p>
            </div>
          </div>
        )}
      </section>

      {/* Mood Trend Chart */}
      <section className="bg-wobble-card rounded-2xl p-5 border border-wobble-border space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp size={18} className="text-wobble-primary" />
            <h2 className="font-semibold text-wobble-text">Mood Trend</h2>
          </div>
          <div className="relative">
            <select
              value={moodRange}
              onChange={(e) => setMoodRange(Number(e.target.value))}
              className="appearance-none bg-wobble-elevated border border-wobble-border rounded-lg px-3 py-1.5 pr-8 text-sm text-wobble-text focus:ring-2 focus:ring-wobble-primary/40 cursor-pointer"
            >
              {RANGE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
            <ChevronDown size={14} className="absolute right-2 top-1/2 -translate-y-1/2 text-wobble-muted pointer-events-none" />
          </div>
        </div>

        {!hasMoodData ? (
          <div className="text-center py-10 space-y-2">
            <Smile size={32} className="mx-auto text-wobble-muted" />
            <p className="text-sm text-wobble-muted">Log your mood during check-ins to see your trend over time.</p>
          </div>
        ) : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={moodTrendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e356620" />
                <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#7a89a8' }} />
                <YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} tick={{ fontSize: 12, fill: '#7a89a8' }} />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (!active || !payload || !payload[0]) return null;
                    const mood = payload[0].value as number | null;
                    return (
                      <div className="bg-wobble-elevated border border-wobble-border rounded-lg px-3 py-2 shadow-sm text-sm">
                        <p className="text-wobble-muted">{label}</p>
                        <p className="font-semibold text-wobble-text">
                          {mood ? `${MOOD_EMOJIS[mood as MoodLevel]} ${MOOD_LABELS[mood as MoodLevel]}` : 'No entry'}
                        </p>
                      </div>
                    );
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="mood"
                  stroke="#00d4c8"
                  strokeWidth={2.5}
                  dot={{ fill: '#00d4c8', r: 4 }}
                  activeDot={{ r: 6, fill: '#4361ee' }}
                  connectNulls={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Emotion Frequency */}
      <section className="bg-wobble-card rounded-2xl p-5 border border-wobble-border space-y-4">
        <div className="flex items-center gap-2">
          <BarChart3 size={18} className="text-wobble-primary" />
          <h2 className="font-semibold text-wobble-text">Emotion Frequency</h2>
        </div>

        {!hasEmotionData ? (
          <div className="text-center py-10 space-y-2">
            <Smile size={32} className="mx-auto text-wobble-muted" />
            <p className="text-sm text-wobble-muted">Tag emotions during check-ins to see which ones show up most for you.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {emotionFrequency.map((item, i) => {
              const max = emotionFrequency[0].count;
              const pct = (item.count / max) * 100;
              return (
                <div key={item.name} className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span className="capitalize text-wobble-text">{item.name}</span>
                    <span className="text-wobble-muted">{item.count}</span>
                  </div>
                  <div className="h-2.5 bg-wobble-elevated rounded-full overflow-hidden">
                    <div
                      className={cn('h-full rounded-full transition-all', emotionBarColors[i % emotionBarColors.length])}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Habit Completion */}
      <section className="bg-wobble-card rounded-2xl p-5 border border-wobble-border space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Zap size={18} className="text-wobble-primary" />
            <h2 className="font-semibold text-wobble-text">Habit Completion</h2>
          </div>
          <div className="relative">
            <select
              value={habitRange}
              onChange={(e) => setHabitRange(Number(e.target.value))}
              className="appearance-none bg-wobble-elevated border border-wobble-border rounded-lg px-3 py-1.5 pr-8 text-sm text-wobble-text focus:ring-2 focus:ring-wobble-primary/40 cursor-pointer"
            >
              {HABIT_RANGE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
            <ChevronDown size={14} className="absolute right-2 top-1/2 -translate-y-1/2 text-wobble-muted pointer-events-none" />
          </div>
        </div>

        {!hasHabitData ? (
          <div className="text-center py-10 space-y-2">
            <Zap size={32} className="mx-auto text-wobble-muted" />
            <p className="text-sm text-wobble-muted">Create habits and complete them to track your consistency here.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {habitCompletionData.map((h) => (
              <div key={h.name} className="space-y-1.5">
                <div className="flex justify-between text-sm">
                  <span className="text-wobble-text">{h.name}</span>
                  <span className="text-wobble-muted">{h.rate}% ({h.completed}/{h.scheduled})</span>
                </div>
                <div className="h-2.5 bg-wobble-elevated rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${h.rate}%`,
                      backgroundColor: '#00d4c8',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Streak & Growth */}
      <section className="bg-wobble-card rounded-2xl p-5 border border-wobble-border space-y-4">
        <div className="flex items-center gap-2">
          <Award size={18} className="text-wobble-primary" />
          <h2 className="font-semibold text-wobble-text">Streak & Growth</h2>
        </div>

        <div className="flex justify-center py-2">
          <WobbleAvatar size="md" />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="bg-wobble-primary/10 rounded-xl p-3 text-center border border-wobble-primary/20">
            <p className="text-2xl font-bold text-wobble-primary">{progress?.cumulative_checkins ?? 0}</p>
            <p className="text-xs text-wobble-muted">Total check-ins</p>
          </div>
          <div className="bg-wobble-rose/10 rounded-xl p-3 text-center border border-wobble-rose/20">
            <div className="flex items-center justify-center gap-1">
              <p className="text-2xl font-bold text-wobble-rose">{progress?.current_streak ?? 0}</p>
              <Flame size={16} className="text-wobble-rose" />
            </div>
            <p className="text-xs text-wobble-muted">Current streak</p>
          </div>
          <div className="bg-wobble-lavender/10 rounded-xl p-3 text-center border border-wobble-lavender/20">
            <p className="text-2xl font-bold text-wobble-lavender">{progress?.longest_streak ?? 0}</p>
            <p className="text-xs text-wobble-muted">Best streak</p>
          </div>
        </div>

        <div className="flex items-start gap-2 bg-wobble-sage/10 rounded-xl p-3 border border-wobble-sage/20">
          <Info size={16} className="text-wobble-sage mt-0.5 shrink-0" />
          <p className="text-xs text-wobble-muted leading-relaxed">
            Every check-in counts toward your growth. Your total check-ins only go up, and your streak is counted gently —
            missing a day just pauses, it never punishes. Keep going at your own pace!
          </p>
        </div>
      </section>
    </div>
  );
}
