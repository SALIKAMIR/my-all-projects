import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { api } from '../api';
import { Modal } from './ui';
import { useToast } from './Toast';
import { useAuth } from '../providers/AuthProvider';

export default function AccountSecurityModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const { logout } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setBusy(false);
    }
  }, [open]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (newPassword.length < 12) {
      toast.show('New password must be at least 12 characters', 'warning');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.show('New password and confirmation do not match', 'warning');
      return;
    }
    setBusy(true);
    try {
      const result = await api.changePassword({ current_password: currentPassword, new_password: newPassword });
      toast.show(result.message || 'Password updated.', 'emerald');
      onClose();
    } catch (err: any) {
      toast.show(err.message || 'Could not update password', 'rose');
    } finally {
      setBusy(false);
    }
  };

  const handleSignOutAll = async () => {
    if (!window.confirm('Sign out every device, including this one?')) return;
    setBusy(true);
    try {
      await api.logoutAll();
    } catch {
      // The local sign-out below still removes this browser's session.
    } finally {
      await logout();
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Account Security"
      sub="Change your password or revoke every active session."
      size="sm"
      footer={
        <>
          <button className="btn" type="button" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn primary" type="submit" form="account-security-form" disabled={busy}>
            <ShieldCheck size={14} />
            <span>{busy ? 'Updating…' : 'Update Password'}</span>
          </button>
        </>
      }
    >
      <form id="account-security-form" className="form-grid" onSubmit={handleSubmit}>
        <div className="field span-2">
          <label className="label">Current Password</label>
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            required
          />
        </div>
        <div className="field span-2">
          <label className="label">New Password</label>
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            minLength={12}
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            required
          />
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            At least 12 characters, including a letter and a number.
          </span>
        </div>
        <div className="field span-2">
          <label className="label">Confirm New Password</label>
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            required
          />
        </div>
        <div className="span-2" style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 14 }}>
          <button className="btn sm ghost" type="button" onClick={handleSignOutAll} disabled={busy}>
            <KeyRound size={13} />
            <span>Sign out all devices</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
