import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { api } from '../../api';
import { ROLE_OPTIONS } from '../../lib/access';
import type { UserAccount } from '../../types';

type UserFormState = {
  username: string;
  full_name: string;
  email: string;
  role: string;
  inventory: boolean;
  hrm: boolean;
  crm: boolean;
  salary: boolean;
};

const EMPTY_FORM: UserFormState = {
  username: '',
  full_name: '',
  email: '',
  role: 'Operator',
  inventory: true,
  hrm: false,
  crm: false,
  salary: false,
};

function formFromUser(user: UserAccount): UserFormState {
  return {
    username: user.username,
    full_name: user.full_name,
    email: user.email,
    role: user.role,
    inventory: Boolean(user.app_inventory_access),
    hrm: Boolean(user.app_hrm_access),
    crm: Boolean(user.app_crm_access),
    salary: Boolean(user.can_view_salary),
  };
}

export default function UserFormModal({
  open,
  editingUser,
  onClose,
  onSaved,
}: {
  open: boolean;
  editingUser: UserAccount | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState<UserFormState>(EMPTY_FORM);
  const [password, setPassword] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(editingUser ? formFromUser(editingUser) : EMPTY_FORM);
    setPassword('');
    setResetPassword('');
    setSubmitting(false);
  }, [open, editingUser]);

  const close = () => {
    if (!submitting) onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.username.trim() || !form.full_name.trim() || !form.email.trim()) {
      toast.show('Name, username and email are required', 'warning');
      return;
    }
    if (!editingUser && password.length < 12) {
      toast.show('Password must be at least 12 characters', 'warning');
      return;
    }
    if (resetPassword && resetPassword.length < 12) {
      toast.show('Reset password must be at least 12 characters', 'warning');
      return;
    }

    setSubmitting(true);
    const access = {
      role: form.role,
      app_inventory_access: form.inventory ? 1 : 0,
      app_hrm_access: form.hrm ? 1 : 0,
      app_crm_access: form.crm ? 1 : 0,
      can_view_salary: form.salary ? 1 : 0,
    };

    try {
      if (editingUser) {
        await api.updateUserPermissions(editingUser.id, {
          ...access,
          employee_id: editingUser.employee_id ?? null,
        });
        if (resetPassword) await api.resetUserPassword(editingUser.id, resetPassword);
        toast.show(resetPassword ? 'Permissions saved and password reset.' : 'Permissions updated.', 'emerald');
      } else {
        await api.createUser({
          username: form.username.trim(),
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          password,
          ...access,
        });
        toast.show('User account created.', 'emerald');
      }
      onSaved();
    } catch (err: any) {
      toast.show(err.message || 'Failed to save user account', 'rose');
    } finally {
      setSubmitting(false);
    }
  };

  const roleOptions = form.role && !(ROLE_OPTIONS as readonly string[]).includes(form.role)
    ? [form.role, ...ROLE_OPTIONS]
    : ROLE_OPTIONS;

  return (
    <Modal
      open={open}
      onClose={close}
      title={editingUser ? `Edit ${editingUser.full_name}` : 'Add System Operator'}
      sub={editingUser ? 'Update role, application access, or credentials.' : 'Create authenticated login credentials for a staff member.'}
      size="md"
      footer={
        <>
          <button className="btn" onClick={close} disabled={submitting}>Cancel</button>
          <button className="btn primary" type="submit" form="operator-form" disabled={submitting}>
            {submitting ? 'Saving…' : editingUser ? 'Save Changes' : 'Create Account'}
          </button>
        </>
      }
    >
      <form id="operator-form" onSubmit={handleSubmit} className="form-grid">
        <div className="field span-2">
          <label className="label">Full Name *</label>
          <input
            type="text"
            required
            className="input"
            value={form.full_name}
            onChange={(event) => setForm((prev) => ({ ...prev, full_name: event.target.value }))}
          />
        </div>

        <div className="field">
          <label className="label">Username *</label>
          <input
            type="text"
            required
            className="input"
            autoCapitalize="none"
            spellCheck={false}
            disabled={Boolean(editingUser)}
            value={form.username}
            onChange={(event) => setForm((prev) => ({ ...prev, username: event.target.value }))}
          />
        </div>

        <div className="field">
          <label className="label">Email *</label>
          <input
            type="email"
            required
            className="input"
            disabled={Boolean(editingUser)}
            value={form.email}
            onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
          />
        </div>

        <div className="field">
          <label className="label">Role</label>
          <select
            className="select"
            value={form.role}
            onChange={(event) => setForm((prev) => ({ ...prev, role: event.target.value }))}
          >
            {roleOptions.map((role) => <option key={role} value={role}>{role}</option>)}
          </select>
        </div>

        <div className="field">
          <label className="label">{editingUser ? 'Reset Password (optional)' : 'Initial Password *'}</label>
          <input
            type="password"
            className="input"
            autoComplete="new-password"
            minLength={editingUser ? undefined : 12}
            required={!editingUser}
            value={editingUser ? resetPassword : password}
            onChange={(event) => (editingUser ? setResetPassword(event.target.value) : setPassword(event.target.value))}
            placeholder="At least 12 characters"
          />
        </div>

        <div className="field span-2">
          <label className="label">Application Access</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, paddingTop: 4 }}>
            {([
              ['inventory', 'Inventory'],
              ['hrm', 'HRM'],
              ['crm', 'CRM'],
              ['salary', 'Salary visibility'],
            ] as const).map(([key, label]) => (
              <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={form[key]}
                  onChange={(event) => setForm((prev) => ({ ...prev, [key]: event.target.checked }))}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>

        {editingUser ? (
          <div className="field span-2" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            A new password signs that operator out of every device. Deactivation and admin-only changes remain protected by backend rules.
          </div>
        ) : null}
      </form>
    </Modal>
  );
}
