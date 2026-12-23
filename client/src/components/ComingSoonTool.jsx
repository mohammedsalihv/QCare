import { LockKeyhole } from 'lucide-react';

export default function ComingSoonTool({ label, icon: Icon, group }) {
  return (
    <button type="button" disabled className="qc-coming-tool">
      {Icon && <Icon size={16} aria-hidden="true" />}
      <span>{label}{group && <small>{group}</small>}</span>
      <span className="qc-coming-badge"><LockKeyhole size={12} aria-hidden="true" />Coming soon</span>
    </button>
  );
}
