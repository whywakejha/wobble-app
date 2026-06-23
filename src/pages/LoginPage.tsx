import { useState } from 'react'
import { Mail, ArrowRight } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'

export function LoginPage() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)
  const { signIn } = useAuth()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim() || loading) return

    setLoading(true)
    const { error } = await signIn(email.trim())
    setLoading(false)

    if (!error) {
      setSent(true)
    }
  }

  return (
    <div className="min-h-screen bg-wobble-deep flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-8">
        {/* Logo */}
        <div className="text-center space-y-4">
          <div
            className="w-24 h-24 mx-auto rounded-full flex items-center justify-center animate-wobble"
            style={{ background: 'linear-gradient(135deg, #00d4c8, #4361ee)' }}
          >
            {/* Wobble avatar icon */}
            <svg viewBox="0 0 48 48" className="w-14 h-14" fill="none">
              <ellipse cx="24" cy="25" rx="14" ry="15" fill="rgba(255,255,255,0.15)" />
              <circle cx="19" cy="22" r="3" fill="white" />
              <circle cx="19.8" cy="21.4" r="1.4" fill="#060b1e" />
              <circle cx="29" cy="22" r="3" fill="white" />
              <circle cx="29.8" cy="21.4" r="1.4" fill="#060b1e" />
              <path d="M19 29 Q24 33 29 29" stroke="white" strokeWidth="2" strokeLinecap="round" fill="none" />
            </svg>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-wobble-text">Wobble</h1>
            <p className="text-wobble-muted text-sm mt-1">
              Your gentle daily reflection companion
            </p>
          </div>
        </div>

        {!sent ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-wobble-muted" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your@email.com"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-wobble-border bg-wobble-card text-wobble-text placeholder:text-wobble-dim focus:ring-2 focus:ring-wobble-primary/40 focus:border-wobble-primary/50 transition-all text-sm"
                required
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl font-medium flex items-center justify-center gap-2 transition-all text-white disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ background: 'linear-gradient(135deg, #00d4c8, #4361ee)' }}
            >
              {loading ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  Get Magic Link
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>
        ) : (
          <div className="text-center space-y-4 p-6 bg-wobble-card rounded-xl border border-wobble-border">
            <div className="w-12 h-12 mx-auto bg-wobble-primary/20 rounded-full flex items-center justify-center">
              <Mail className="w-6 h-6 text-wobble-primary" />
            </div>
            <h2 className="font-semibold text-wobble-text">Check your email!</h2>
            <p className="text-sm text-wobble-muted">
              We sent a magic link to <strong className="text-wobble-text">{email}</strong>. Click it to sign in.
            </p>
            <button
              onClick={() => setSent(false)}
              className="text-sm text-wobble-primary hover:text-wobble-accent underline"
            >
              Use a different email
            </button>
          </div>
        )}

        <p className="text-center text-xs text-wobble-muted">
          No passwords needed. One secure link, straight to your inbox.
        </p>
      </div>
    </div>
  )
}
