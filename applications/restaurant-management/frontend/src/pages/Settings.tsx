import { Card, Button, Select } from '../components/ui';

export function Settings() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-esenziat-text)]">Settings</h1>
          <p className="text-sm text-[var(--color-esenziat-text-muted)]">Organization, tax, FSSAI and outlet configuration.</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 text-sm font-semibold text-[var(--color-esenziat-text)]">Business Profile</h2>
          <p className="text-xs text-[var(--color-esenziat-text-muted)]">Configure restaurant name, cuisine, service types and branding.</p>
          <div className="space-y-3 text-sm text-[var(--color-esenziat-text-muted)]">
            <div>ESSENZIAT RESTAURANT OS</div>
            <div>ESSENZIAT DIGITAL</div>
          </div>
        </Card>

        <Card>
          <h2 className="mb-3 text-sm font-semibold text-[var(--color-esenziat-text)]">Tax Settings</h2>
          <p className="text-xs text-[var(--color-esenziat-text-muted)]">GST, CGST, SGST, IGST and cess rates are configurable per outlet.</p>
          <div className="space-y-3">
            <Select label="GST Enabled" defaultValue="true" options={[
              { value: 'true', label: 'Yes' },
              { value: 'false', label: 'No' },
            ]} />
            <Select label="CGST Rate" defaultValue="9" options={[
              { value: '0', label: '0%' },
              { value: '5', label: '5%' },
              { value: '9', label: '9%' },
              { value: '14', label: '14%' },
              { value: '18', label: '18%' },
              { value: '28', label: '28%' },
            ]} />
            <Select label="SGST Rate" defaultValue="9" options={[
              { value: '0', label: '0%' },
              { value: '5', label: '5%' },
              { value: '9', label: '9%' },
              { value: '14', label: '14%' },
              { value: '18', label: '18%' },
              { value: '28', label: '28%' },
            ]} />
            <Select label="IGST Rate" defaultValue="18" options={[
              { value: '0', label: '0%' },
              { value: '5', label: '5%' },
              { value: '9', label: '9%' },
              { value: '14', label: '14%' },
              { value: '18', label: '18%' },
              { value: '28', label: '28%' },
            ]} />
          </div>
        </Card>

        <Card>
          <h2 className="mb-3 text-sm font-semibold text-[var(--color-esenziat-text)]">FSSAI Details</h2>
          <p className="text-xs text-[var(--color-esenziat-text-muted)]">Store your FSSAI license number and food business category for reference.</p>
          <p className="text-xs text-[var(--color-esenziat-text-muted)]">Store only. Storing a license number is not a claim of regulatory compliance.</p>
        </Card>

        <Card>
          <h2 className="mb-3 text-sm font-semibold text-[var(--color-esenziat-text)]">Outlet Configuration</h2>
          <p className="text-xs text-[var(--color-esenziat-text-muted)]">Operating hours, service areas, printer assignments and outlet-specific settings.</p>
          <div className="text-xs text-[var(--color-esenziat-text-muted)]">Configured per branch in the Branches module.</div>
        </Card>

        <Card>
          <h2 className="mb-3 text-sm font-semibold text-[var(--color-esenziat-text)]">Theme</h2>
          <p className="text-xs text-[var(--color-esenziat-text-muted)]">Light or dark mode preference.</p>
          <Select label="Theme" defaultValue="dark" options={[
            { value: 'dark', label: 'Dark' },
            { value: 'light', label: 'Light' },
          ]} />
        </Card>

        <Card>
          <h2 className="mb-3 text-sm font-semibold text-[var(--color-esenziat-text)]">Public Ordering</h2>
          <p className="text-xs text-[var(--color-esenziat-text-muted)]">Enable or disable the customer-facing menu and QR ordering for this organization.</p>
          <Button variant="secondary" className="w-full">Configure Public Ordering</Button>
        </Card>
      </div>
    </div>
  );
}
