import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { GraduationCap, Mail, LockKeyhole, Eye, EyeOff, ArrowUpRight, Check } from '../components/Icons'
import { useAuth } from '../context/AuthContext'
import { apiRequest } from '../services/api'

function safeNextPath(value) {
  return typeof value === 'string' &&
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.includes('\\')
    ? value
    : '/dashboard/'
}

export default function Auth({ mode = 'login' }) {
  const [form, setForm] = useState({ email: '', password: '', name: '' })
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [resetComplete, setResetComplete] = useState(false)
  const { login, register, logout } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const signup = mode === 'signup'
  const forgot = mode === 'forgot'
  const reset = mode === 'reset'
  const admin = mode === 'admin'
  const resetToken = params.get('token') || ''

  const submit = async event => {
    event.preventDefault()
    setError('')
    if (forgot) {
      setLoading(true)
      try {
        await apiRequest('/api/auth/password-reset/request', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: form.email }),
        })
        setSent(true)
      } catch (submitError) {
        setError(submitError.message || 'Could not request a password reset.')
      } finally {
        setLoading(false)
      }
      return
    }
    if (reset) {
      if (!resetToken) return setError('This password reset link is invalid or has expired.')
      setLoading(true)
      try {
        await apiRequest('/api/auth/password-reset/complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: resetToken, password: form.password }),
        })
        setResetComplete(true)
      } catch (submitError) {
        setError(submitError.message || 'Could not reset your password.')
      } finally {
        setLoading(false)
      }
      return
    }
    if (signup && form.name.trim().length < 2) return setError('Please enter your full name.')
    setLoading(true)
    try {
      if (signup) {
        await register(form.email, form.password, form.name)
        navigate('/dashboard/')
      } else {
        const account = await login(form.email, form.password)
        if (admin && !account.isAdmin) {
          logout()
          setError('This account does not have administrator access.')
          return
        }
        navigate(admin ? '/admin/' : safeNextPath(params.get('next')))
      }
    } catch (submitError) {
      setError(submitError.message || 'Could not connect to LearnHubs. Check that the API is running and try again.')
    } finally {
      setLoading(false)
    }
  }

  return <div className="auth-page">
    <div className="auth-side">
      <Link to="/" className="brand"><span className="brand-mark"><GraduationCap size={21}/></span><span>learn<span className="brand-accent">hubs</span></span></Link>
      <div className="auth-art"><div className="auth-art-circle"/><div className="auth-formula">∫ f(x) dx</div><div className="auth-quote">Great things are done by a series of small things brought together.</div><span className="auth-attribution">— VINCENT VAN GOGH</span></div>
      <div className="auth-side-bottom">A little progress each day adds up.</div>
    </div>
    <main className="auth-main">
      <div className="auth-mobile-brand"><Link to="/" className="brand"><span className="brand-mark"><GraduationCap size={21}/></span><span>learn<span className="brand-accent">hubs</span></span></Link></div>
      <div className="auth-box">
        {sent ? <>
          <span className="auth-success-icon"><Check size={22}/></span>
          <h1>Check your email.</h1>
          <p>If an account exists for that address, password reset instructions will be sent. Check your spam folder too.</p>
          <Link className="button-primary auth-submit" to="/login/">Back to log in</Link>
        </> : resetComplete ? <>
          <span className="auth-success-icon"><Check size={22}/></span>
          <h1>Password updated.</h1>
          <p>You can now sign in with your new password.</p>
          <Link className="button-primary auth-submit" to="/login/">Back to log in</Link>
        </> : <>
          <div className="section-kicker">{admin ? 'LEARNHUB ADMINISTRATION' : signup ? 'YOUR NEXT CHAPTER STARTS HERE' : forgot || reset ? 'ACCOUNT RECOVERY' : 'WELCOME BACK'}</div>
          <h1>{admin ? 'Admin sign in' : signup ? 'Create your account' : forgot ? 'Reset your password' : reset ? 'Choose a new password' : 'Good to see you.'}</h1>
          <p className="auth-sub">{admin ? 'Sign in with your provisioned administrator account.' : signup ? 'A calmer semester is just around the corner.' : forgot ? 'Enter your account email and we’ll send a reset link if an account matches.' : reset ? 'Choose a new password with at least 12 characters.' : 'Your next lesson is waiting right where you left it.'}</p>
          <form onSubmit={submit}>
            {signup && <label className="auth-field"><span>FULL NAME</span><div><input required minLength={2} maxLength={160} value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} placeholder="e.g. Ananya Sharma"/></div></label>}
            {!reset && <label className="auth-field"><span>EMAIL ADDRESS</span><div><Mail size={17}/><input required type="email" maxLength={320} autoComplete="email" value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} placeholder="you@university.edu"/></div></label>}
            {(!forgot) && <label className="auth-field"><span>{reset ? 'NEW PASSWORD' : 'PASSWORD'}</span><div><LockKeyhole size={17}/><input required minLength={signup || reset ? 12 : 1} maxLength={256} autoComplete={reset ? 'new-password' : signup ? 'new-password' : 'current-password'} type={visible ? 'text' : 'password'} value={form.password} onChange={event => setForm({ ...form, password: event.target.value })} placeholder={signup || reset ? 'At least 12 characters' : 'Your password'}/><button type="button" className="icon-button" onClick={() => setVisible(!visible)} aria-label="Toggle password visibility">{visible ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div></label>}
            {!signup && !forgot && !reset && !admin && <div className="forgot-row"><span>Keep your learning in sync.</span><Link to="/forgot-password/">Forgot password?</Link></div>}
            {error && <div className="auth-error" role="alert">{error}</div>}
            <button className="button-primary auth-submit" type="submit" disabled={loading}>{loading ? 'Please wait…' : forgot ? 'Send reset link' : reset ? 'Update password' : signup ? 'Create account' : 'Log in'} <ArrowUpRight size={16}/></button>
          </form>
          {!admin && <div className="auth-switch">{signup ? 'Already have an account?' : forgot || reset ? 'Remember your password?' : 'New to LearnHubs?'} <Link to={signup || forgot || reset ? '/login/' : '/signup/'}>{signup || forgot || reset ? 'Log in' : 'Create your account'}</Link></div>}
          <div className="auth-demo-note">{admin ? 'Admin access is managed by the deployment administrator.' : 'Administrator accounts are provisioned by the deployment administrator.'}</div>
        </>}
      </div>
      <div className="auth-bottom-links"><Link to="/">← Back to LearnHubs</Link><span>By continuing, you agree to our <a href="mailto:support@learnhubs.example">Terms</a> and <a href="mailto:support@learnhubs.example">Privacy Policy</a>.</span></div>
    </main>
  </div>
}
