import { Link, useLocation } from 'react-router-dom'
import { Home, PenLine, ListTodo, BarChart3, Settings } from 'lucide-react'
import { cn } from '../utils'

const navItems = [
  { path: '/', icon: Home, label: 'Home' },
  { path: '/check-in', icon: PenLine, label: 'Check In' },
  { path: '/habits', icon: ListTodo, label: 'Habits' },
  { path: '/insights', icon: BarChart3, label: 'Insights' },
  { path: '/settings', icon: Settings, label: 'Settings' },
]

export function Layout({ children }: { children: React.ReactNode }) {
  const location = useLocation()

  return (
    <div className="min-h-screen bg-wobble-deep flex flex-col">
      <main className="flex-1 pb-20 overflow-y-auto">
        {children}
      </main>

      <nav className="fixed bottom-0 left-0 right-0 bg-wobble-surface/95 backdrop-blur-md border-t border-wobble-border z-50">
        <div className="max-w-lg mx-auto flex justify-around items-center h-16">
          {navItems.map((item) => {
            const isActive = location.pathname === item.path
            const Icon = item.icon
            return (
              <Link
                key={item.path}
                to={item.path}
                className={cn(
                  'flex flex-col items-center justify-center gap-0.5 w-16 h-14 rounded-xl transition-colors',
                  isActive
                    ? 'text-wobble-primary bg-wobble-primary/10'
                    : 'text-wobble-muted hover:text-wobble-text'
                )}
              >
                <Icon size={20} strokeWidth={isActive ? 2.5 : 2} />
                <span className="text-[10px] font-medium">{item.label}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
