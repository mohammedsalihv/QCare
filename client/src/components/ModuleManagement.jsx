import { useContext, useState } from 'react';
import { Save, Search } from 'lucide-react';
import { VisibilityContext, accessKey } from '../hooks/useModuleVisibility';
import { roleOptions } from '../utils/roles';
import { workspaces, matchesToolSearch } from '../utils/workspaces';

export default function ModuleManagement() {
  const { hidden, denied, revision, failed, save } = useContext(VisibilityContext);
  const [draft, setDraft] = useState(null);
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  if (revision === undefined) return <p role="status">{failed ? 'Could not load module settings. Reload the page to retry.' : 'Loading modules…'}</p>;

  const selected = draft?.hidden ?? hidden;
  const restrictions = draft?.denied ?? denied;
  const groups = workspaces.map(group => ({
    ...group, links: group.links.filter(([label, slug]) => !query.trim() || matchesToolSearch(query, label, slug, group.name)),
  })).filter(group => group.links.length);
  const toggle = (slug, role) => {
    const list = role ? restrictions : selected;
    const id = role ? role + ':' + accessKey(slug) : slug;
    const next = list.includes(id) ? list.filter(item => item !== id) : [...list, id];
    setDraft({ hidden: selected, denied: restrictions, revision: draft?.revision ?? revision,
      [role ? 'denied' : 'hidden']: next });
    setMessage('');
  };
  const submit = async () => {
    setSaving(true);
    try {
      await save(draft.hidden, draft.revision, draft.denied);
      setDraft(null);
      setMessage('Visibility and role access saved.');
    } catch (error) {
      setMessage(error.response?.status === 409 ? 'Another admin saved changes. Discard your edits and reload before trying again.' : 'Could not save module settings. Please try again.');
    } finally {
      setSaving(false);
    }
  };
  return <section className="space-y-4">
    <header className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
      <div><h2 className="text-lg font-semibold">Module Management</h2>
        <p className="text-sm text-slate-600">Visibility controls the menu and search. Expand Role access to control who can open a module, including by direct link. Existing record and action permissions still apply.</p></div>
      <div className="flex flex-wrap gap-3 items-center">
        <label className="flex items-center gap-2 border border-slate-200 rounded-lg px-3 py-2 flex-1 min-w-40">
          <Search size={16} /><input type="search" aria-label="Search modules" placeholder="Search modules" className="w-full min-w-0 text-sm" value={query} onChange={event => setQuery(event.target.value)} />
        </label>
        {draft && <button className="ldap-btn" disabled={saving} onClick={() => { setDraft(null); setMessage(''); }}>Discard</button>}
        <button className="ldap-btn ldap-primary" disabled={!draft || saving} onClick={submit}><Save size={16} />{saving ? 'Saving…' : 'Save changes'}</button>
      </div>
      <div role="status" className="text-sm empty:hidden">{message || (draft && 'Unsaved changes')}</div>
    </header>
    <div className="grid xl:grid-cols-2 items-start gap-4">
      {groups.map(group => <section key={group.name} className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <h3 className="bg-slate-50 px-5 py-3 text-sm font-semibold">{group.name}</h3>
        {group.links.map(([label, slug]) => {
          const visible = !selected.includes(slug);
          const eligible = role => ['SuperAdmin', 'admin'].includes(role) ||
            (!['users', 'settings', 'mail-log'].includes(accessKey(slug)) && (slug !== 'audit-log' || role === 'QualityManager'));
          const blocked = role => !eligible(role) || restrictions.includes(role + ':' + accessKey(slug));
          return <div key={slug} className="border-t border-slate-100 px-5 py-3">
          <label className="flex items-center gap-3 text-sm">
            <span className="flex-1">{label}</span>
            <span className={visible ? 'text-xs text-teal-700' : 'text-xs text-slate-500'}>{slug === 'settings' ? 'Always visible' : visible ? 'Visible' : 'Hidden'}</span>
            <input className="qc-module-switch" type="checkbox" role="switch" aria-label={label} checked={visible} disabled={saving || slug === 'settings'} onChange={() => toggle(slug)} />
          </label>
          <details className="mt-1 text-xs">
            <summary className="cursor-pointer text-teal-800 font-medium py-1">Role access · {roleOptions.filter(r => !blocked(r.value)).length} of {roleOptions.length} allowed</summary>
            <div className="rounded-xl bg-slate-50 p-3 mt-2">
              <p className="leading-relaxed text-slate-600">{notes[slug] || 'Allowed roles can open this module and use the actions already assigned to them.'}</p>
              {group.admin && <p className="mt-2 text-slate-600">Only admins and super admins see this menu entry. Access cannot grant admin privileges.</p>}
              {roleOptions.map(({ value, label: name }) => {
                const fixed = value === 'SuperAdmin';
                const allowed = !blocked(value);
                const listed = visible && allowed && (!group.admin || fixed || value === 'admin');
                return <label key={value} className="flex items-center gap-2 py-2 border-b border-slate-200 last:border-0">
                  <span className="flex-1">{name}<small className="block text-slate-500">{listed ? 'In menu' : 'Off menu'}</small></span>
                  <span className={allowed ? 'text-teal-800' : 'text-rose-700'}>{fixed ? 'Always allowed' : !eligible(value) ? 'Role restricted' : allowed ? 'Allowed' : 'Blocked'}</span>
                  <input className="qc-module-switch" type="checkbox" role="switch" aria-label={label + ' access for ' + name} checked={allowed} disabled={saving || fixed || !eligible(value)} onChange={() => toggle(slug, value)} />
                </label>;
              })}
            </div>
          </details>
          </div>;
        })}
      </section>)}
      {!groups.length && <p>No matching modules.</p>}
    </div>
  </section>;
}

const people = 'People and Assignments share access. Admins can manage users and roles. Personal profiles and staff lookups remain available.';
const master = 'Admins can create and edit records. Only super admins can delete. Shared lists remain available to forms.';
const notes = {
  kpi: 'Review indicators and submit data. Indicator configuration and review depend on existing permissions.',
  capa: 'View corrective actions and work on permitted follow-ups.',
  'change-management': 'Review change requests and submit or update permitted requests.',
  deviations: 'View deviations and record permitted updates.',
  'report-generator': 'Open the report builder and its available export controls.',
  risks: 'Review risks, assessments and mitigation plans.',
  experience: 'Review patient feedback, complaints and survey results.',
  ipc: 'Review infection surveillance and hand hygiene audits.',
  meds: 'Review medication safety reports and error tracking.',
  compliance: 'View compliance dashboards, licensing records and circulars.',
  documents: 'Open the document library. File access and approvals still depend on document permissions.',
  training: 'Review training records. Verification requires a Quality Manager or super admin.',
  'physician-demography': 'View clinical staff and licences. Renewals and verification require existing management rights.',
  supplier: 'View suppliers and record permitted updates.',
  'contact-master': 'Open the contact directory and its available contact controls.',
  'password-management': 'This page uses sample data. It does not reset live account passwords.',
  users: people, 'user-assignment': people,
  departments: master, 'location-types': master, 'designation-master': master,
  'speciality-master': 'Admins can create, edit and delete specialties. Shared lists remain available to forms.',
  'application-roles': 'View the five role descriptions. Assign roles through People.',
  settings: 'Admins manage LDAP and view logs. Only super admins can change module access.',
  'mail-log': 'Admins can review mail history.',
  'audit-log': 'Admins can review system activity. Quality Managers can review eligible module logs. Blocking access also blocks shared audit history.',
  incidents: 'Report and review permitted incidents. Only super admins can edit reports. Quality Managers and super admins can delete.',
  audit: 'Quality Officers submit schedules for review. Quality Managers and super admins can approve them.',
  'clinical-privileges': 'Staff can apply. Admins can view applications. Approvals require a designated reviewer.',
  'mall-credential': 'Credential records and expiry checks retain their existing reviewer restrictions.',
  cp: 'Access to the Medical Affairs dashboard. Privilege and credential records have separate controls.',
  fms: 'Facilities dashboard and drills. Equipment access controls assets and maintenance.',
  equipment: 'Equipment access includes asset history and maintenance used by Facilities.',
};
