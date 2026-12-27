import { useContext, useState } from 'react';
import { Save, Search } from 'lucide-react';
import { VisibilityContext, accessKey } from '../hooks/useModuleVisibility';
import { roleOptions } from '../utils/roles';
import capabilities from '../../../server/utils/moduleActions.json';
import tasks from '../../../server/utils/moduleTasks.json';
import { EmployeePicker, EmployeePermissions } from './EmployeePermissions';
import { workspaces, matchesToolSearch } from '../utils/workspaces';

export default function ModuleManagement() {
  const { hidden, denied, exceptions, revision, failed, save } = useContext(VisibilityContext);
  const [individual, setIndividual] = useState(false);
  const [employee, choose] = useState(null);
  const [draft, setDraft] = useState(null);
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  if (revision === undefined) return <p role="status">{failed ? 'Could not load module settings. Reload the page to retry.' : 'Loading modules…'}</p>;

  const selected = draft?.hidden ?? hidden;
  const restrictions = draft?.denied ?? denied;
  const overrides = draft?.exceptions ?? exceptions;
  const updateEmployee = (key, value) => {
    const next = { ...overrides };
    const rules = { ...next[employee._id] };
    if (value) rules[key] = value;
    else delete rules[key];
    if (Object.keys(rules).length) next[employee._id] = rules;
    else delete next[employee._id];
    setDraft({ hidden: selected, denied: restrictions, exceptions: next, revision: draft?.revision ?? revision });
    setMessage('');
  };
  const groups = workspaces.map(group => ({
    ...group, links: group.links.filter(([label, slug]) => !query.trim() || matchesToolSearch(query, label, slug, group.name)),
  })).filter(group => group.links.length);
  const toggle = (slug, role, action) => {
    const list = role ? restrictions : selected;
    const id = role ? role + ':' + accessKey(slug) + (action ? ':' + action : '') : slug;
    const next = list.includes(id) ? list.filter(item => item !== id) : [...list, id];
    setDraft({ hidden: selected, denied: restrictions, exceptions: overrides, revision: draft?.revision ?? revision,
      [role ? 'denied' : 'hidden']: next });
    setMessage('');
  };
  const submit = async () => {
    setSaving(true);
    try {
      await save(draft.hidden, draft.revision, draft.denied, draft.exceptions);
      setDraft(null);
      setMessage('Module permissions saved.');
    } catch (error) {
      setMessage(error.response?.status === 409 ? 'Another admin saved changes. Discard your edits and reload before trying again.' : 'Could not save module settings. Please try again.');
    } finally {
      setSaving(false);
    }
  };
  return <section className="space-y-4">
    <header className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
      <div><h2 className="text-lg font-semibold">Module Management</h2>
        <p className="text-sm text-slate-600">Visibility controls menu placement. Expand Role access to manage individual actions. Turning off View hides the page. Detailed permissions follow their parent switches. Blocking a module disables its actions unless an employee has a module exception. Enabled actions still require the usual record, assignment and reviewer permissions.</p></div>
      <div className="flex flex-wrap gap-2">
        {['Role permissions','Employee permissions'].map((name, index) =>
          <button key={name} aria-pressed={individual === Boolean(index)} className={'ldap-btn ' + (individual === Boolean(index) ? 'ldap-primary' : '')}
            onClick={() => setIndividual(Boolean(index))}>{name}</button>)}
      </div>
      {individual && <><p className="text-sm">Inherit uses the employee’s role. Allow or Deny overrides that setting for this employee and role only. Parent permissions must also be enabled.</p>
        <EmployeePicker employee={employee} choose={choose} exceptions={overrides}/></>}
      <div className="flex flex-wrap gap-3 items-center">
        <label className="flex items-center gap-2 border border-slate-200 rounded-lg px-3 py-2 flex-1 min-w-40">
          <Search size={16} /><input type="search" aria-label="Search modules" placeholder="Search modules" className="w-full min-w-0 text-sm" value={query} onChange={event => setQuery(event.target.value)} />
        </label>
        {draft && <button className="ldap-btn" disabled={saving} onClick={() => { setDraft(null); setMessage(''); }}>Discard</button>}
        <button className="ldap-btn ldap-primary" disabled={!draft || saving} onClick={submit}><Save size={16} />{saving ? 'Saving…' : 'Save changes'}</button>
      </div>
      <div role="status" className="text-sm empty:hidden">{message || (draft && 'Unsaved changes')}</div>
    </header>
    {(!individual || employee) && <div className="grid xl:grid-cols-2 items-start gap-4">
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
            {!individual && <input className="qc-module-switch" type="checkbox" role="switch" aria-label={label} checked={visible} disabled={saving || slug === 'settings'} onChange={() => toggle(slug)} />}
          </label>
          <details className="mt-1 text-xs">
            <summary className="cursor-pointer text-teal-800 font-medium py-1">{individual ? 'Employee access · ' + employee.employeeName : 'Role access · ' + roleOptions.filter(r => !blocked(r.value)).length + ' of ' + roleOptions.length + ' allowed'}</summary>
            <div className="rounded-xl bg-slate-50 p-3 mt-2">
              <p className="leading-relaxed text-slate-600">{notes[slug] || 'Allowed roles can open this module and use the actions already assigned to them.'}</p>
              {group.admin && <p className="mt-2 text-slate-600">Only admins and super admins see this menu entry. Access cannot grant admin privileges.</p>}
              {individual ? <EmployeePermissions employee={employee} label={label} page={accessKey(slug)} rules={overrides[employee._id] || {}} restrictions={restrictions} update={updateEmployee} saving={saving} eligible={eligible}/> : roleOptions.map(({ value, label: name }) => {
                const fixed = value === 'SuperAdmin';
                const allowed = !blocked(value);
                const permission = action => !restrictions.includes(value + ':' + accessKey(slug) + ':' + action);
                const listed = visible && allowed && permission('view') && (!group.admin || fixed || value === 'admin');
                return <div key={value} className="py-3 border-b border-slate-200 last:border-0">
                <label className="flex items-center gap-2">
                  <span className="flex-1">{name}<small className="block text-slate-500">{listed ? 'In menu' : 'Off menu'}</small></span>
                  <span className={allowed ? 'text-teal-800' : 'text-rose-700'}>{fixed ? 'Always allowed' : !eligible(value) ? 'Role restricted' : allowed ? 'Allowed' : 'Blocked'}</span>
                  <input className="qc-module-switch" type="checkbox" role="switch" aria-label={label + ' access for ' + name} checked={allowed} disabled={saving || fixed || !eligible(value)} onChange={() => toggle(slug, value)} />
                </label>
                <div className="qc-role-actions" role="group" aria-label={label + ' permissions for ' + name}>
                  {['View','Add','Edit','Delete','Approve','Download'].filter(title => title === 'View' || capabilities[accessKey(slug)]?.[title.toLowerCase()]).map(title => {
                    const action = title.toLowerCase();
                    const rule = action === 'view' || capabilities[accessKey(slug)]?.[action];
                    const supported = rule === true || (Array.isArray(rule) && (fixed || rule.includes(value)));
                    const enabled = supported && allowed && permission(action);
                    return <label key={action} className={enabled ? 'is-enabled' : ''}>
                      {title}
                      {supported ? <input type="checkbox" role="switch" className="qc-module-switch"
                        aria-label={label + ' ' + title + ' for ' + name} checked={enabled}
                        disabled={!allowed || saving || fixed} onChange={() => toggle(slug, value, action)} />
                        : <span title={rule ? 'Restricted by role' : 'Not available in this module'}>{rule ? 'Restricted' : 'N/A'}</span>}
                    </label>;
                  })}
                </div>
                {allowed && tasks[accessKey(slug)] && <details className="mt-2">
                  <summary className="cursor-pointer text-teal-800 py-1">Detailed permissions · {name}</summary>
                  {Object.entries(tasks[accessKey(slug)]).map(([id, [parent, title]]) => {
                    const rule = capabilities[accessKey(slug)]?.[parent];
                    if (!fixed && Array.isArray(rule) && !rule.includes(value)) return null;
                    return <label key={id} className="flex items-center gap-3 py-2 border-b border-slate-200">
                      <span className="flex-1">{title}<small className="block text-slate-500">{parent}</small></span>
                      <input className="qc-module-switch" type="checkbox" role="switch" aria-label={label + ' ' + title + ' for ' + name}
                        checked={permission(parent) && permission(id)} disabled={saving || fixed || !permission(parent)} onChange={() => toggle(slug, value, id)}/>
                    </label>;
                  })}
                </details>}
                </div>;
              })}
            </div>
          </details>
          </div>;
        })}
      </section>)}
      {!groups.length && <p>No matching modules.</p>}
    </div>}
  </section>;
}

const people = 'People and Assignments share access. Admins can manage users and roles. Personal profiles and staff lookups remain available.';
const master = 'Admins can create and edit records. Only super admins can delete. Shared lists remain available to forms.';
const notes = {
  oppe: 'Quality Managers and Super Admins can start evaluations and see the register. Other staff see assigned evaluations only. Review, approval and follow-up require assignment.',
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
  incidents: 'Edit covers workflow updates. Only super admins can edit the original report. Approve covers acceptance, decisions and closure for eligible reviewers. Quality Managers and super admins can delete.',
  audit: 'Quality Officers submit schedules for review. Quality Managers and super admins can approve them.',
  'clinical-privileges': 'Staff can apply. Admins can view applications. Approvals require a designated reviewer.',
  'mall-credential': 'Credential records and expiry checks retain their existing reviewer restrictions.',
  cp: 'Access to the Medical Affairs dashboard. Privilege and credential records have separate controls.',
  fms: 'Facilities dashboard and drills. Equipment access controls assets and maintenance.',
  equipment: 'Equipment access includes asset history and maintenance used by Facilities.',
};
