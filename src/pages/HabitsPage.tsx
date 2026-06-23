import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAppData } from '../hooks/useAppData';
import { useAuth } from '../hooks/useAuth';
import { db } from '../lib/db';
import { getHabitsForDate, cn, formatDate } from '../utils';
import type { Habit, HabitCompletion } from '../types';
import {
  Check,
  X,
  ChevronUp,
  ChevronDown,
  Plus,
  Edit2,
  Archive,
  RotateCcw,
  ChevronRight,
  ListTodo,
  Calendar,
  Repeat,
  Clock,
} from 'lucide-react';

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const DAY_NAMES = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

type ScheduleType = 'daily' | 'days_of_week' | 'one_off';

function scheduleLabel(habit: Habit): string {
  switch (habit.schedule_type) {
    case 'daily':
      return 'Every day';
    case 'days_of_week': {
      const days = habit.schedule_config?.days ?? [];
      if (days.length === 0) return 'No days set';
      return days
        .map((d) => DAY_LABELS[DAY_NAMES.indexOf(d as typeof DAY_NAMES[number])] ?? d)
        .join(', ');
    }
    case 'one_off': {
      const d = habit.schedule_config?.date;
      return d ? formatDate(d) : 'No date set';
    }
    default:
      return 'Unknown';
  }
}

function nextOccurrenceLabel(habit: Habit): string {
  switch (habit.schedule_type) {
    case 'daily':
      return 'Today';
    case 'days_of_week': {
      const days = habit.schedule_config?.days ?? [];
      const todayIdx = new Date().getDay();
      const todayName = DAY_NAMES[todayIdx];
      if (days.includes(todayName as string)) return 'Today';
      // Find next upcoming day
      for (let i = 1; i <= 7; i++) {
        const idx = (todayIdx + i) % 7;
        if (days.includes(DAY_NAMES[idx] as string)) {
          return DAY_LABELS[idx];
        }
      }
      return 'No upcoming days';
    }
    case 'one_off': {
      const d = habit.schedule_config?.date;
      if (!d) return 'No date';
      const today = new Date().toISOString().split('T')[0];
      if (d === today) return 'Today';
      return formatDate(d);
    }
    default:
      return '';
  }
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export function HabitsPage() {
  const { user } = useAuth();
  const {
    getHabits,
    getHabitCompletions,
    saveHabitCompletion,
    createHabit,
    updateHabit,
    deleteHabit,
    refresh,
    loading: appLoading,
  } = useAppData();

  const [habits, setHabits] = useState<Habit[]>([]);
  const [archivedHabits, setArchivedHabits] = useState<Habit[]>([]);
  const [completions, setCompletions] = useState<HabitCompletion[]>([]);
  const [loading, setLoading] = useState(true);

  const [showForm, setShowForm] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  /* form state */
  const [formName, setFormName] = useState('');
  const [formScheduleType, setFormScheduleType] = useState<ScheduleType>('daily');
  const [formDays, setFormDays] = useState<string[]>([]);
  const [formDate, setFormDate] = useState('');
  const [formIcon, setFormIcon] = useState('🌟');
  const [formColor, setFormColor] = useState('bg-wobble-warm');

  const today = useMemo(() => new Date(), []);
  const todayStr = today.toISOString().split('T')[0];

  const todayHabits = useMemo(() => getHabitsForDate(habits, today), [habits, today]);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [allHabits, allCompletions] = await Promise.all([
      getHabits(),
      getHabitCompletions(todayStr),
    ]);

    setHabits(allHabits.sort((a, b) => a.sort_order - b.sort_order));
    setCompletions(allCompletions);

    if (user) {
      const archived = await db.habits
        .where({ user_id: user.id })
        .and((h) => !!h.archived_at)
        .toArray();
      setArchivedHabits(
        archived.map((h) => {
          const { synced, ...rest } = h as unknown as { synced: boolean } & Habit;
          return rest;
        })
      );
    }

    setLoading(false);
  }, [getHabits, getHabitCompletions, todayStr, user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  /* ------------------------------------------------------------------ */
  /* Actions                                                             */
  /* ------------------------------------------------------------------ */

  const handleComplete = async (habitId: string) => {
    await saveHabitCompletion({
      habit_id: habitId,
      user_id: user?.id ?? '',
      date: todayStr,
      status: 'completed',
    });
    await loadData();
  };

  const handleSkip = async (habitId: string) => {
    await saveHabitCompletion({
      habit_id: habitId,
      user_id: user?.id ?? '',
      date: todayStr,
      status: 'skipped',
    });
    await loadData();
  };

  const handleUndo = async (habitId: string) => {
    /* Remove today's completion for this habit */
    if (!user) return;
    const toRemove = await db.habitCompletions
      .where({ user_id: user.id, habit_id: habitId, date: todayStr })
      .toArray();
    for (const c of toRemove) {
      await db.habitCompletions.delete(c.id);
      await db.syncQueue.add({
        table: 'habit_completions',
        operation: 'delete',
        data: { id: c.id },
        timestamp: Date.now(),
      });
    }
    await refresh();
    await loadData();
  };

  const handleArchive = async (habit: Habit) => {
    await deleteHabit(habit.id);
    await loadData();
  };

  const handleRestore = async (habit: Habit) => {
    await updateHabit(habit.id, { archived_at: null });
    await loadData();
  };

  const handleReorder = async (habit: Habit, direction: 'up' | 'down') => {
    const idx = habits.findIndex((h) => h.id === habit.id);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= habits.length) return;

    const other = habits[swapIdx];
    const currentOrder = habit.sort_order;
    const otherOrder = other.sort_order;

    await updateHabit(habit.id, { sort_order: otherOrder });
    await updateHabit(other.id, { sort_order: currentOrder });
    await loadData();
  };

  const openCreateForm = () => {
    setEditingHabit(null);
    setFormName('');
    setFormScheduleType('daily');
    setFormDays([]);
    setFormDate(todayStr);
    setFormIcon('🌟');
    setFormColor('bg-wobble-warm');
    setShowForm(true);
  };

  const openEditForm = (habit: Habit) => {
    setEditingHabit(habit);
    setFormName(habit.name);
    setFormScheduleType(habit.schedule_type);
    setFormDays(habit.schedule_config?.days ?? []);
    setFormDate(habit.schedule_config?.date ?? todayStr);
    setFormIcon(habit.icon);
    setFormColor(habit.color || 'bg-wobble-warm');
    setShowForm(true);
  };

  const handleFormSave = async () => {
    if (!formName.trim()) return;

    const scheduleConfig: { days?: string[]; date?: string } = {};
    if (formScheduleType === 'days_of_week') {
      scheduleConfig.days = formDays;
    } else if (formScheduleType === 'one_off') {
      scheduleConfig.date = formDate;
    }

    const payload = {
      name: formName.trim(),
      icon: formIcon,
      color: formColor,
      schedule_type: formScheduleType,
      schedule_config: scheduleConfig,
      sort_order: editingHabit ? editingHabit.sort_order : habits.length,
      active: true,
      archived_at: null as string | null,
    };

    if (editingHabit) {
      await updateHabit(editingHabit.id, payload);
    } else {
      await createHabit(payload);
    }

    setShowForm(false);
    setEditingHabit(null);
    await loadData();
  };

  const handleFormCancel = () => {
    setShowForm(false);
    setEditingHabit(null);
  };

  const toggleDay = (day: string) => {
    setFormDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const getCompletionStatus = (habitId: string): HabitCompletion | undefined => {
    return completions.find((c) => c.habit_id === habitId);
  };

  /* ------------------------------------------------------------------ */
  /* Render helpers                                                      */
  /* ------------------------------------------------------------------ */

  const colorOptions = [
    { label: 'Warm', value: 'bg-wobble-warm', text: 'text-amber-700' },
    { label: 'Sage', value: 'bg-wobble-sage', text: 'text-emerald-700' },
    { label: 'Lavender', value: 'bg-wobble-lavender', text: 'text-violet-700' },
    { label: 'Rose', value: 'bg-wobble-rose', text: 'text-rose-700' },
    { label: 'Sky', value: 'bg-wobble-sky', text: 'text-sky-700' },
  ];

  const iconOptions = ['🌟', '💧', '🏃', '📚', '🧘', '💤', '🍎', '🎨', '💪', '🌿', '✍️', '🎵'];

  /* ------------------------------------------------------------------ */
  /* Render                                                              */
  /* ------------------------------------------------------------------ */

  if (appLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-wobble-deep">
        <div className="w-8 h-8 border-2 border-wobble-primary/30 border-t-wobble-primary rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-4 pb-24 max-w-lg mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-wobble-text">Habits</h1>
          <p className="text-sm text-wobble-muted">{formatDate(todayStr)}</p>
        </div>
        <button
          onClick={openCreateForm}
          className="flex items-center gap-1.5 px-3 py-2 bg-wobble-primary/20 text-wobble-primary rounded-xl font-medium text-sm active:scale-95 transition-transform no-focus-ring border border-wobble-primary/30"
        >
          <Plus size={18} />
          Add
        </button>
      </div>

      {/* ── Today's Habits ── */}
      <section>
        <div className="flex items-center gap-2 mb-3">
          <ListTodo size={20} className="text-wobble-primary" />
          <h2 className="text-lg font-semibold text-wobble-text">Today</h2>
          <span className="text-xs text-wobble-muted ml-auto">
            {todayHabits.length} habit{todayHabits.length !== 1 ? 's' : ''}
          </span>
        </div>

        {todayHabits.length === 0 ? (
          <div className="p-6 bg-wobble-card rounded-xl text-center text-wobble-muted text-sm border border-wobble-border">
            No habits scheduled for today
          </div>
        ) : (
          <div className="space-y-2">
            {todayHabits.map((habit) => {
              const completion = getCompletionStatus(habit.id);
              const isCompleted = completion?.status === 'completed';
              const isSkipped = completion?.status === 'skipped';
              const isActioned = isCompleted || isSkipped;

              return (
                <div
                  key={habit.id}
                  className={cn(
                    'flex items-center gap-3 p-3 rounded-xl border transition-colors',
                    isCompleted
                      ? 'bg-wobble-sage/10 border-wobble-sage/30'
                      : isSkipped
                      ? 'bg-wobble-elevated border-wobble-border'
                      : 'bg-wobble-card border-wobble-border'
                  )}
                >
                  <div
                    className={cn(
                      'w-10 h-10 rounded-full flex items-center justify-center text-lg shrink-0',
                      habit.color || 'bg-wobble-warm'
                    )}
                  >
                    {habit.icon}
                  </div>

                  <div className="flex-1 min-w-0">
                    <p
                      className={cn(
                        'font-medium text-sm truncate',
                        isActioned ? 'text-wobble-muted' : 'text-wobble-text'
                      )}
                    >
                      {habit.name}
                    </p>
                    <p className="text-xs text-wobble-muted">
                      {scheduleLabel(habit)}
                    </p>
                  </div>

                  {isActioned ? (
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          'flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full',
                          isCompleted
                            ? 'text-wobble-sage bg-wobble-sage/15'
                            : 'text-wobble-muted bg-wobble-elevated'
                        )}
                      >
                        {isCompleted ? (
                          <>
                            <Check size={12} /> Done
                          </>
                        ) : (
                          <>
                            <X size={12} /> Skipped
                          </>
                        )}
                      </span>
                      <button
                        onClick={() => handleUndo(habit.id)}
                        className="p-2 text-wobble-muted hover:text-wobble-text rounded-lg active:scale-95 transition-transform no-focus-ring"
                        title="Undo"
                      >
                        <RotateCcw size={16} />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleSkip(habit.id)}
                        className="p-2.5 text-wobble-muted hover:text-wobble-text hover:bg-wobble-elevated rounded-xl active:scale-95 transition-all no-focus-ring"
                        title="Skip"
                      >
                        <X size={18} />
                      </button>
                      <button
                        onClick={() => handleComplete(habit.id)}
                        className="p-2.5 text-wobble-sage hover:bg-wobble-sage/10 rounded-xl active:scale-95 transition-all no-focus-ring"
                        title="Complete"
                      >
                        <Check size={18} />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ── Manage Habits ── */}
      <section>
        <div className="flex items-center gap-2 mb-3">
          <Repeat size={20} className="text-wobble-primary" />
          <h2 className="text-lg font-semibold text-wobble-text">All Habits</h2>
        </div>

        {habits.length === 0 ? (
          <div className="p-6 bg-wobble-card rounded-xl text-center text-wobble-muted text-sm border border-wobble-border">
            No habits yet. Tap "Add" to create your first one!
          </div>
        ) : (
          <div className="space-y-2">
            {habits.map((habit, index) => (
              <div
                key={habit.id}
                className="flex items-center gap-2 p-3 bg-wobble-card rounded-xl border border-wobble-border"
              >
                <div className="flex flex-col gap-0.5">
                  <button
                    onClick={() => handleReorder(habit, 'up')}
                    disabled={index === 0}
                    className="p-1 text-gray-300 hover:text-gray-500 disabled:opacity-30 rounded active:scale-95 transition-all no-focus-ring"
                  >
                    <ChevronUp size={14} />
                  </button>
                  <button
                    onClick={() => handleReorder(habit, 'down')}
                    disabled={index === habits.length - 1}
                    className="p-1 text-gray-300 hover:text-gray-500 disabled:opacity-30 rounded active:scale-95 transition-all no-focus-ring"
                  >
                    <ChevronDown size={14} />
                  </button>
                </div>

                <div
                  className={cn(
                    'w-9 h-9 rounded-full flex items-center justify-center text-base shrink-0',
                    habit.color || 'bg-wobble-warm'
                  )}
                >
                  {habit.icon}
                </div>

                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm text-wobble-text truncate">
                    {habit.name}
                  </p>
                  <div className="flex items-center gap-2 text-xs text-wobble-muted">
                    <span className="capitalize">{habit.schedule_type.replace('_', ' ')}</span>
                    <span>·</span>
                    <span>{nextOccurrenceLabel(habit)}</span>
                  </div>
                </div>

                <button
                  onClick={() => openEditForm(habit)}
                  className="p-2 text-wobble-muted hover:text-wobble-primary hover:bg-wobble-primary/10 rounded-xl active:scale-95 transition-all no-focus-ring"
                  title="Edit"
                >
                  <Edit2 size={16} />
                </button>
                <button
                  onClick={() => handleArchive(habit)}
                  className="p-2 text-wobble-muted hover:text-wobble-rose hover:bg-wobble-rose/10 rounded-xl active:scale-95 transition-all no-focus-ring"
                  title="Archive"
                >
                  <Archive size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ── Archived Habits ── */}
      {archivedHabits.length > 0 && (
        <section>
          <button
            onClick={() => setShowArchived((s) => !s)}
            className="flex items-center gap-2 w-full mb-3 no-focus-ring"
          >
            <Archive size={20} className="text-wobble-muted" />
            <h2 className="text-lg font-semibold text-wobble-text">Archived</h2>
            <ChevronRight
              size={18}
              className={cn(
                'text-wobble-muted ml-auto transition-transform',
                showArchived && 'rotate-90'
              )}
            />
          </button>

          {showArchived && (
            <div className="space-y-2">
              {archivedHabits.map((habit) => (
                <div
                  key={habit.id}
                  className="flex items-center gap-3 p-3 bg-wobble-elevated/60 rounded-xl border border-wobble-border"
                >
                  <div
                    className={cn(
                      'w-9 h-9 rounded-full flex items-center justify-center text-base shrink-0 opacity-60',
                      habit.color || 'bg-wobble-primary/20'
                    )}
                  >
                    {habit.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm text-wobble-muted truncate">
                      {habit.name}
                    </p>
                    <p className="text-xs text-wobble-dim">
                      {scheduleLabel(habit)}
                    </p>
                  </div>
                  <button
                    onClick={() => handleRestore(habit)}
                    className="flex items-center gap-1 px-3 py-1.5 text-sm text-wobble-sage bg-wobble-sage/15 rounded-lg active:scale-95 transition-transform no-focus-ring"
                  >
                    <RotateCcw size={14} />
                    Restore
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ── Add/Edit Form Modal ── */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full max-w-lg bg-wobble-card rounded-t-2xl sm:rounded-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto shadow-xl border border-wobble-border">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-wobble-text">
                {editingHabit ? 'Edit Habit' : 'New Habit'}
              </h3>
              <button
                onClick={handleFormCancel}
                className="p-2 text-wobble-muted hover:text-wobble-text rounded-lg no-focus-ring"
              >
                <X size={20} />
              </button>
            </div>

            {/* Name */}
            <div>
              <label className="block text-sm font-medium text-wobble-text mb-1.5">
                Name
              </label>
              <input
                type="text"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g. Drink water, Read 10 pages..."
                className="w-full px-3 py-2.5 bg-wobble-elevated rounded-xl border border-wobble-border text-sm text-wobble-text placeholder:text-wobble-dim focus:ring-2 focus:ring-wobble-primary/40 focus:border-wobble-primary/50 outline-none"
              />
            </div>

            {/* Schedule Type */}
            <div>
              <label className="block text-sm font-medium text-wobble-text mb-1.5">
                Schedule
              </label>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { value: 'daily', label: 'Daily', icon: Repeat },
                  { value: 'days_of_week', label: 'Days', icon: Calendar },
                  { value: 'one_off', label: 'Once', icon: Clock },
                ] as const).map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setFormScheduleType(opt.value)}
                    className={cn(
                      'flex flex-col items-center gap-1 p-2.5 rounded-xl border text-sm font-medium transition-colors active:scale-95 no-focus-ring',
                      formScheduleType === opt.value
                        ? 'bg-wobble-primary/20 border-wobble-primary text-wobble-primary'
                        : 'bg-wobble-elevated border-wobble-border text-wobble-muted hover:border-wobble-primary/30'
                    )}
                  >
                    <opt.icon size={18} />
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Specific Days */}
            {formScheduleType === 'days_of_week' && (
              <div>
                <label className="block text-sm font-medium text-wobble-text mb-1.5">
                  Which days?
                </label>
                <div className="grid grid-cols-7 gap-1">
                  {DAY_NAMES.map((day, i) => {
                    const active = formDays.includes(day);
                    return (
                      <button
                        key={day}
                        onClick={() => toggleDay(day)}
                        className={cn(
                          'py-2 rounded-lg text-xs font-medium transition-colors active:scale-95 no-focus-ring',
                          active
                            ? 'bg-wobble-primary/20 text-wobble-primary border border-wobble-primary/50'
                            : 'bg-wobble-elevated text-wobble-muted border border-wobble-border hover:border-wobble-primary/30'
                        )}
                      >
                        {DAY_LABELS[i].charAt(0)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* One-off Date */}
            {formScheduleType === 'one_off' && (
              <div>
                <label className="block text-sm font-medium text-wobble-text mb-1.5">
                  Date
                </label>
                <input
                  type="date"
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="w-full px-3 py-2.5 bg-wobble-elevated rounded-xl border border-wobble-border text-sm text-wobble-text focus:ring-2 focus:ring-wobble-primary/40 focus:border-wobble-primary/50 outline-none"
                />
              </div>
            )}

            {/* Icon */}
            <div>
              <label className="block text-sm font-medium text-wobble-text mb-1.5">
                Icon
              </label>
              <div className="flex flex-wrap gap-2">
                {iconOptions.map((icon) => (
                  <button
                    key={icon}
                    onClick={() => setFormIcon(icon)}
                    className={cn(
                      'w-10 h-10 rounded-xl text-lg flex items-center justify-center transition-all active:scale-95 no-focus-ring',
                      formIcon === icon
                        ? 'bg-wobble-primary/20 ring-2 ring-wobble-primary/50'
                        : 'bg-wobble-elevated hover:bg-wobble-border'
                    )}
                  >
                    {icon}
                  </button>
                ))}
              </div>
            </div>

            {/* Color */}
            <div>
              <label className="block text-sm font-medium text-wobble-text mb-1.5">
                Color
              </label>
              <div className="flex flex-wrap gap-2">
                {colorOptions.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setFormColor(opt.value)}
                    className={cn(
                      'px-3 py-2 rounded-xl text-xs font-medium transition-all active:scale-95 no-focus-ring',
                      opt.value,
                      formColor === opt.value && 'ring-2 ring-offset-1 ring-wobble-primary/50'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-2 pt-2">
              <button
                onClick={handleFormCancel}
                className="flex-1 py-3 rounded-xl border border-wobble-border text-sm font-medium text-wobble-muted hover:bg-wobble-elevated active:scale-95 transition-transform no-focus-ring"
              >
                Cancel
              </button>
              <button
                onClick={handleFormSave}
                disabled={!formName.trim()}
                className={cn(
                  'flex-1 py-3 rounded-xl text-sm font-medium active:scale-95 transition-transform no-focus-ring',
                  formName.trim()
                    ? 'bg-wobble-primary/20 text-wobble-primary border border-wobble-primary/40 hover:bg-wobble-primary/30'
                    : 'bg-wobble-elevated text-wobble-dim cursor-not-allowed'
                )}
              >
                {editingHabit ? 'Save Changes' : 'Create Habit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
