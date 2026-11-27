import React, { useState } from 'react';
import { useAuthStore } from '../store/authStore';
import { apiRequest } from '../services/api';
import { ShieldCheck, ArrowRight, Building, Lock, Mail, User } from 'lucide-react';

export const AuthModal: React.FC = () => {
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('salikamir12214@gmail.com');
  const [password, setPassword] = useState('sabbalik12214');
  const [fullName, setFullName] = useState('Salik Amir');
  const [orgName, setOrgName] = useState('Acme Global Enterprises');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const { setAuth } = useAuthStore();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      if (isRegister) {
        const res = await apiRequest('/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            fullName,
            email,
            password,
            organizationName: orgName,
            timezone: 'Asia/Kolkata',
            currency: 'INR',
          }),
        });
        setAuth(res.data.token, res.data.user, res.data.organization);
      } else {
        const res = await apiRequest('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setAuth(res.data.token, res.data.user, res.data.organization);
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--bg-canvas)]">
      <div className="w-full max-w-md panel-elevated rounded-2xl p-8 shadow-lg">
        {/* Brand header */}
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-[var(--accent)] flex items-center justify-center font-bold text-sm tracking-wide text-[#06231f] shadow-sm">
            EW
          </div>
          <div>
            <h1 className="text-lg font-bold text-[var(--text-primary)] leading-tight">ESSENZIAT WORKSPACE</h1>
            <p className="text-xs text-[var(--text-muted)]">Enterprise HRMS & Project Management</p>
          </div>
        </div>

        <h2 className="text-base font-semibold text-[var(--text-primary)] mb-1">
          {isRegister ? 'Register Organization' : 'Sign in to Workspace'}
        </h2>
        <p className="text-xs text-[var(--text-muted)] mb-6">
          {isRegister
            ? 'Set up a new isolated multi-tenant organization workspace.'
            : 'Access your team projects, attendance, payroll, and tasks.'}
        </p>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-500/12 border border-red-500/30 text-red-200 text-xs">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {isRegister && (
            <>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Full Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="input-base w-full pl-9"
                    placeholder="Jane Doe"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Organization Name</label>
                <div className="relative">
                  <Building className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    className="input-base w-full pl-9"
                    placeholder="Acme Global Inc"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Work Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-base w-full pl-9"
                placeholder="name@company.com"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input-base w-full pl-9"
                placeholder="••••••••"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-base btn-primary w-full"
          >
            {loading ? 'Authenticating…' : isRegister ? 'Launch Organization' : 'Enter Workspace'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>{isRegister ? 'Already have an organization?' : 'Need a new tenant?'}</span>
          <button
            type="button"
            onClick={() => setIsRegister(!isRegister)}
            className="text-[var(--accent)] hover:text-[var(--accent-hover)] font-medium"
          >
            {isRegister ? 'Sign in' : 'Create organization'}
          </button>
        </div>

        <div className="mt-4 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
          <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>Strict Multi-Tenancy & Row-Level Security</span>
        </div>
      </div>
    </div>
  );
};
