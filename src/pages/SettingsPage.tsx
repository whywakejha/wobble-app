import { useState, useEffect } from 'react';
import {
  User, Bell, Volume2, Smartphone, Mail, Heart, Type, MousePointerClick,
  Download, Trash2, LogOut, Home, Share, ChevronRight, AlertTriangle,
  Check, X,
} from 'lucide-react';
import { useAppData } from '../hooks/useAppData';
import { useAuth } from '../hooks/useAuth';
import { usePWA } from '../hooks/usePWA';
import { usePushNotifications } from '../hooks/usePushNotifications';
import { supabase } from '../lib/supabase';
import { cn } from '../utils';

export function SettingsPage() {
  const { profile, settings, updateSettings } = useAppData();
  const { signOut } = useAuth();
  const { isInstalled, isIOS, isStandalone, install } = usePWA();
  const { isSupported, subscribe, unsubscribe } = usePushNotifications();

  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [savingName, setSavingName] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Sync display name when profile loads
  useEffect(() => {
    if (profile?.display_name) {
      setDisplayName(profile.display_name);
    }
  }, [profile?.display_name]);

  // Save display name
  const handleSaveName = async () => {
    if (!profile) return;
    setSavingName(true);
    try {
      await (supabase as any).from('profiles').update({ display_name: displayName.trim() }).eq('id', profile.id);
    } catch (err) {
      console.error('Failed to update display name:', err);
    } finally {
      setSavingName(false);
    }
  };

  // Handle push toggle — subscribe and persist subscription to Supabase
  const handlePushToggle = async (enabled: boolean) => {
    if (!settings) return;
    await updateSettings({ push_enabled: enabled });

    if (enabled) {
      const sub = await subscribe();
      if (sub) {
        // Persist subscription server-side so the reminder scheduler can use it
        const user = (await supabase.auth.getUser()).data.user;
        if (user) {
          await (supabase as any)
            .from('push_subscriptions')
            .upsert({ user_id: user.id, subscription: sub.toJSON(), last_valid_at: new Date().toISOString() });
        }
      }
    } else {
      await unsubscribe();
      // Remove stored subscription so the scheduler stops sending
      const user = (await supabase.auth.getUser()).data.user;
      if (user) {
        await (supabase as any)
          .from('push_subscriptions')
          .delete()
          .eq('user_id', user.id);
      }
    }
  };

  // Export data
  const handleExport = async () => {
    setExporting(true);
    try {
      const user = (await supabase.auth.getUser()).data.user;
      if (!user) throw new Error('Not authenticated');

      const { data: entries } = await supabase.from('journal_entries').select('*').eq('user_id', user.id);
      const { data: habits } = await supabase.from('habits').select('*').eq('user_id', user.id);
      const { data: completions } = await supabase.from('habit_completions').select('*').eq('user_id', user.id);
      const { data: progress } = await supabase.from('progress').select('*').eq('user_id', user.id).single();
      const { data: settingsData } = await supabase.from('settings').select('*').eq('user_id', user.id).single();

      const exportData = {
        exported_at: new Date().toISOString(),
        journal_entries: entries || [],
        habits: habits || [],
        habit_completions: completions || [],
        progress: progress || null,
        settings: settingsData || null,
      };

      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `wobble-export-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Export failed:', err);
      alert('Export failed. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  // Delete all data
  const handleDeleteAll = async () => {
    try {
      const user = (await supabase.auth.getUser()).data.user;
      if (!user) throw new Error('Not authenticated');

      await supabase.from('journal_entries').delete().eq('user_id', user.id);
      await supabase.from('habit_completions').delete().eq('user_id', user.id);
      await supabase.from('habits').delete().eq('user_id', user.id);
      await supabase.from('progress').delete().eq('user_id', user.id);
      await supabase.from('daily_status').delete().eq('user_id', user.id);
      await supabase.from('settings').delete().eq('user_id', user.id);

      // Also clear local DB via reload
      window.location.reload();
    } catch (err) {
      console.error('Delete failed:', err);
      alert('Delete failed. Please try again.');
    }
  };

  const SectionTitle = ({ children }: { children: React.ReactNode }) => (
    <h3 className="text-xs font-semibold uppercase tracking-wider text-wobble-muted px-1 mb-3">
      {children}
    </h3>
  );

  const Card = ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div className={cn('bg-wobble-card rounded-2xl p-5 border border-wobble-border', className)}>
      {children}
    </div>
  );

  const Toggle = ({
    checked,
    onChange,
    disabled,
  }: {
    checked: boolean;
    onChange: (v: boolean) => void;
    disabled?: boolean;
  }) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-wobble-primary/40 focus:ring-offset-2 focus:ring-offset-wobble-card',
        checked ? 'bg-wobble-primary/70' : 'bg-wobble-elevated border border-wobble-border',
        disabled && 'opacity-50 cursor-not-allowed'
      )}
    >
      <span
        className={cn(
          'inline-block h-4 w-4 transform rounded-full bg-white transition-transform',
          checked ? 'translate-x-6' : 'translate-x-1'
        )}
      />
    </button>
  );

  return (
    <div className="p-6 max-w-lg mx-auto space-y-8 pb-24">
      <header className="text-center space-y-1">
        <p className="text-sm text-wobble-muted">Your space</p>
        <h1 className="text-2xl font-bold text-wobble-text">Settings</h1>
      </header>

      {/* Profile */}
      <section>
        <SectionTitle>Profile</SectionTitle>
        <Card>
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-full bg-wobble-primary/20 flex items-center justify-center">
              <User size={20} className="text-wobble-primary" />
            </div>
            <div>
              <p className="font-medium text-wobble-text">{profile?.display_name || 'Wobbler'}</p>
              <p className="text-xs text-wobble-muted">{profile?.email}</p>
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-sm text-wobble-text">Display Name</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                onBlur={handleSaveName}
                onKeyDown={(e) => e.key === 'Enter' && handleSaveName()}
                placeholder="Your name"
                className="flex-1 px-3 py-2 bg-wobble-elevated border border-wobble-border rounded-lg text-sm text-wobble-text placeholder:text-wobble-muted focus:ring-2 focus:ring-wobble-primary/40 focus:outline-none"
              />
              <button
                onClick={handleSaveName}
                disabled={savingName}
                className="px-3 py-2 bg-wobble-primary/20 hover:bg-wobble-primary/30 text-wobble-primary border border-wobble-primary/40 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
              >
                {savingName ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </Card>
      </section>

      {/* Reminder Settings */}
      <section>
        <SectionTitle>Reminders</SectionTitle>
        <Card className="space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Bell size={18} className="text-wobble-primary" />
              <div>
                <p className="text-sm font-medium text-wobble-text">Daily Reminder</p>
                <p className="text-xs text-wobble-muted">What time works for you?</p>
              </div>
            </div>
            <input
              type="time"
              value={settings?.reminder_time || '20:00'}
              onChange={(e) => updateSettings({ reminder_time: e.target.value })}
              className="px-2 py-1.5 bg-wobble-elevated border border-wobble-border rounded-lg text-sm text-wobble-text focus:ring-2 focus:ring-wobble-primary/40 focus:outline-none"
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <Volume2 size={18} className="text-wobble-primary" />
              <div>
                <p className="text-sm font-medium text-wobble-text">Quiet Hours</p>
                <p className="text-xs text-wobble-muted">No notifications during these hours</p>
              </div>
            </div>
            <div className="flex items-center gap-3 ml-7">
              <div className="flex items-center gap-2">
                <span className="text-xs text-wobble-muted">Start</span>
                <input
                  type="time"
                  value={settings?.quiet_hours_start || '22:00'}
                  onChange={(e) => updateSettings({ quiet_hours_start: e.target.value })}
                  className="px-2 py-1.5 bg-wobble-elevated border border-wobble-border rounded-lg text-sm text-wobble-text focus:ring-2 focus:ring-wobble-primary/40 focus:outline-none"
                />
              </div>
              <span className="text-wobble-muted">→</span>
              <div className="flex items-center gap-2">
                <span className="text-xs text-wobble-muted">End</span>
                <input
                  type="time"
                  value={settings?.quiet_hours_end || '07:00'}
                  onChange={(e) => updateSettings({ quiet_hours_end: e.target.value })}
                  className="px-2 py-1.5 bg-wobble-elevated border border-wobble-border rounded-lg text-sm text-wobble-text focus:ring-2 focus:ring-wobble-primary/40 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Smartphone size={18} className="text-wobble-primary" />
              <div>
                <p className="text-sm font-medium text-wobble-text">Push Notifications</p>
                <p className="text-xs text-wobble-muted">
                  {isSupported ? 'Get reminded on your device' : 'Not supported on this device'}
                </p>
              </div>
            </div>
            <Toggle
              checked={settings?.push_enabled ?? false}
              onChange={handlePushToggle}
              disabled={!isSupported}
            />
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Mail size={18} className="text-wobble-primary" />
              <div>
                <p className="text-sm font-medium text-wobble-text">Email Reminders</p>
                <p className="text-xs text-wobble-muted">Sent to {profile?.email}</p>
              </div>
            </div>
            <Toggle
              checked={settings?.email_enabled ?? false}
              onChange={(v) => updateSettings({ email_enabled: v })}
            />
          </div>
        </Card>
      </section>

      {/* Preferences */}
      <section>
        <SectionTitle>Preferences</SectionTitle>
        <Card className="space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Heart size={18} className="text-wobble-rose" />
              <div>
                <p className="text-sm font-medium text-wobble-text">Avatar Name</p>
                <p className="text-xs text-wobble-muted">What do you call your companion?</p>
              </div>
            </div>
            <input
              type="text"
              value={settings?.avatar_name || 'Wobble'}
              onChange={(e) => updateSettings({ avatar_name: e.target.value })}
              className="px-2 py-1.5 w-28 bg-wobble-elevated border border-wobble-border rounded-lg text-sm text-wobble-text text-right focus:ring-2 focus:ring-wobble-primary/40 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Type size={18} className="text-wobble-primary" />
              <div>
                <p className="text-sm font-medium text-wobble-text">Gratitude Count</p>
                <p className="text-xs text-wobble-muted">How many gratitudes per check-in?</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  onClick={() => updateSettings({ gratitude_threshold: n })}
                  className={cn(
                    'w-8 h-8 rounded-lg text-sm font-medium transition-colors',
                    (settings?.gratitude_threshold || 3) === n
                      ? 'bg-wobble-primary/20 text-wobble-primary'
                      : 'bg-wobble-elevated text-wobble-muted hover:bg-wobble-border'
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <MousePointerClick size={18} className="text-wobble-sky" />
              <div>
                <p className="text-sm font-medium text-wobble-text">Reduced Motion</p>
                <p className="text-xs text-wobble-muted">Disable animations for accessibility</p>
              </div>
            </div>
            <Toggle
              checked={settings?.reduced_motion_override ?? false}
              onChange={(v) => updateSettings({ reduced_motion_override: v })}
            />
          </div>
        </Card>
      </section>

      {/* Data Management */}
      <section>
        <SectionTitle>Data</SectionTitle>
        <Card className="space-y-3">
          <button
            onClick={handleExport}
            disabled={exporting}
            className="w-full flex items-center justify-between p-3 rounded-xl bg-wobble-sage/15 border border-wobble-sage/20 hover:bg-wobble-sage/25 transition-colors"
          >
            <div className="flex items-center gap-3">
              <Download size={18} className="text-wobble-sage" />
              <div className="text-left">
                <p className="text-sm font-medium text-wobble-text">Export Your Data</p>
                <p className="text-xs text-wobble-muted">Download everything as JSON</p>
              </div>
            </div>
            <ChevronRight size={16} className="text-wobble-muted" />
          </button>

          <button
            onClick={() => setShowDeleteConfirm(true)}
            className="w-full flex items-center justify-between p-3 rounded-xl bg-wobble-rose/15 border border-wobble-rose/20 hover:bg-wobble-rose/25 transition-colors"
          >
            <div className="flex items-center gap-3">
              <Trash2 size={18} className="text-wobble-rose" />
              <div className="text-left">
                <p className="text-sm font-medium text-wobble-rose">Delete All Data</p>
                <p className="text-xs text-wobble-muted">Permanently remove everything</p>
              </div>
            </div>
            <ChevronRight size={16} className="text-wobble-muted" />
          </button>
        </Card>
      </section>

      {/* PWA Install */}
      {!isStandalone && (
        <section>
          <SectionTitle>App</SectionTitle>
          <Card className="space-y-3">
            <div className="flex items-center gap-3">
              <Home size={18} className="text-wobble-primary" />
              <div>
                <p className="text-sm font-medium text-wobble-text">Add to Home Screen</p>
                <p className="text-xs text-wobble-muted">Get the full app experience</p>
              </div>
            </div>
            {isIOS ? (
              <div className="bg-wobble-sky/10 border border-wobble-sky/20 rounded-xl p-3 text-sm text-wobble-text space-y-2">
                <p className="font-medium text-wobble-sky">iOS Installation</p>
                <ol className="list-decimal list-inside space-y-1 text-xs text-wobble-muted">
                  <li>Tap the <Share size={12} className="inline mx-0.5 text-wobble-sky" /> Share button in Safari</li>
                  <li>Scroll down and tap <strong className="text-wobble-text">Add to Home Screen</strong></li>
                  <li>Tap <strong className="text-wobble-text">Add</strong> in the top right</li>
                </ol>
              </div>
            ) : (
              <button
                onClick={install}
                className="w-full py-2.5 bg-wobble-primary/20 border border-wobble-primary/30 hover:bg-wobble-primary/30 text-wobble-primary rounded-xl text-sm font-medium transition-colors"
              >
                Install Wobble
              </button>
            )}
            {isInstalled && (
              <p className="text-xs text-wobble-sage bg-wobble-sage/10 border border-wobble-sage/20 rounded-lg px-3 py-2 flex items-center gap-1.5">
                <Check size={14} /> Wobble is installed on your device
              </p>
            )}
          </Card>
        </section>
      )}

      {/* Sign Out */}
      <section className="pt-4">
        <button
          onClick={signOut}
          className="w-full py-3 bg-wobble-rose/15 border border-wobble-rose/30 hover:bg-wobble-rose/25 text-wobble-rose rounded-xl text-sm font-medium transition-colors flex items-center justify-center gap-2"
        >
          <LogOut size={18} />
          Sign Out
        </button>
      </section>

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-wobble-card border border-wobble-border rounded-2xl p-6 max-w-sm w-full shadow-xl space-y-4">
            <div className="flex items-center gap-3 text-wobble-rose">
              <AlertTriangle size={24} />
              <h3 className="text-lg font-semibold text-wobble-text">Delete All Data?</h3>
            </div>
            <p className="text-sm text-wobble-muted leading-relaxed">
              This will permanently delete all your journal entries and habit data. This cannot be undone.
            </p>
            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="flex-1 py-2.5 bg-wobble-elevated border border-wobble-border hover:bg-wobble-border text-wobble-text rounded-xl text-sm font-medium transition-colors flex items-center justify-center gap-2"
              >
                <X size={16} />
                Cancel
              </button>
              <button
                onClick={() => {
                  handleDeleteAll();
                  setShowDeleteConfirm(false);
                }}
                className="flex-1 py-2.5 bg-wobble-rose/20 border border-wobble-rose/40 hover:bg-wobble-rose/30 text-wobble-rose rounded-xl text-sm font-medium transition-colors flex items-center justify-center gap-2"
              >
                <Trash2 size={16} />
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
