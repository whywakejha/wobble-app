import { Link } from 'react-router-dom'
import { PenLine, ChevronRight, TrendingUp } from 'lucide-react'
import { useAppData } from '../hooks/useAppData'
import { WobbleAvatar } from '../components/avatar/WobbleAvatar'
import { isDayComplete } from '../utils'
import { format } from 'date-fns'

export function HomePage() {
  const { todayStatus, progress, loading } = useAppData()

  const complete = isDayComplete(todayStatus)
  const today = new Date()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-wobble-deep">
        <div className="w-8 h-8 border-2 border-wobble-primary/30 border-t-wobble-primary rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="p-6 max-w-lg mx-auto space-y-6">
      {/* Header */}
      <header className="text-center space-y-1 pt-2">
        <p className="text-sm text-wobble-muted">{format(today, 'EEEE, MMMM d')}</p>
        <h1 className="text-2xl font-bold text-wobble-text">
          {complete ? 'All done for today! 🎉' : "How's your day going?"}
        </h1>
      </header>

      {/* Avatar */}
      <div className="flex justify-center py-4">
        <WobbleAvatar size="lg" />
      </div>

      {/* Progress stats */}
      {progress && (
        <div className="flex justify-center gap-3">
          <div className="text-center px-4 py-3 bg-wobble-card rounded-xl border border-wobble-border">
            <p className="text-2xl font-bold text-wobble-primary">{progress.cumulative_checkins}</p>
            <p className="text-xs text-wobble-muted">Check-ins</p>
          </div>
          <div className="text-center px-4 py-3 bg-wobble-card rounded-xl border border-wobble-border">
            <p className="text-2xl font-bold text-wobble-sage">{progress.current_streak}</p>
            <p className="text-xs text-wobble-muted">Day streak</p>
          </div>
          <div className="text-center px-4 py-3 bg-wobble-card rounded-xl border border-wobble-border">
            <p className="text-2xl font-bold text-wobble-lavender">{progress.avatar_stage}</p>
            <p className="text-xs text-wobble-muted">Stage</p>
          </div>
        </div>
      )}

      {/* Action links */}
      <div className="space-y-3">
        <Link
          to="/check-in"
          className="block w-full p-4 bg-wobble-card rounded-xl border border-wobble-border hover:border-wobble-primary/40 transition-colors"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center ${complete ? 'bg-wobble-sage/20' : 'bg-wobble-primary/20'}`}>
                <PenLine size={20} className={complete ? 'text-wobble-sage' : 'text-wobble-primary'} />
              </div>
              <div>
                <p className="font-medium text-wobble-text">Daily Check-in</p>
                <p className="text-sm text-wobble-muted">
                  {complete ? 'Completed today ✓' : 'Emotion, gratitudes, habits'}
                </p>
              </div>
            </div>
            <ChevronRight size={20} className="text-wobble-dim" />
          </div>
        </Link>

        <Link
          to="/insights"
          className="block w-full p-4 bg-wobble-card rounded-xl border border-wobble-border hover:border-wobble-primary/40 transition-colors"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-wobble-secondary/20 flex items-center justify-center">
                <TrendingUp size={20} className="text-wobble-secondary" />
              </div>
              <div>
                <p className="font-medium text-wobble-text">Your Patterns</p>
                <p className="text-sm text-wobble-muted">Mood trends and insights</p>
              </div>
            </div>
            <ChevronRight size={20} className="text-wobble-dim" />
          </div>
        </Link>
      </div>
    </div>
  )
}
