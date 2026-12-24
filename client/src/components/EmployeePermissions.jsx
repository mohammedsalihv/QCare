import { useEffect, useState } from 'react';
import axios from 'axios';
import { getAuthConfig } from '../utils/authConfig';
import { roleLabel } from '../utils/roles';
import capabilities from '../../../server/utils/moduleActions.json';
import tasks from '../../../server/utils/moduleTasks.json';

export function EmployeePicker({ employee, choose, exceptions }) {
  const [staff, setStaff] = useState([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('Loading employees…');
  useEffect(() => {
    const controller = new AbortController();
    axios.get('/api/settings/module-visibility/employees', { ...getAuthConfig(), signal: controller.signal })
      .then(({ data }) => { setStaff(data); setStatus(''); })
      .catch(() => { if (!controller.signal.aborted) setStatus('Employee list unavailable. Retry by reopening this tab.'); });
    return () => controller.abort();
  }, []);
  const matches = staff.filter(person => query.trim()
    ? [person.employeeName, person.employeeId].join(' ').toLowerCase().includes(query.trim().toLowerCase())
    : exceptions[person._id]);
  return <div className="space-y-2 text-sm">
    <input type="search" aria-label="Find employee by name or ID" placeholder="Find employee by name or ID"
      value={query} onChange={e => setQuery(e.target.value)} className="w-full p-3 rounded-lg border border-slate-200"/>
    {employee && <p className="font-semibold text-teal-800">Editing {employee.employeeName} · {employee.employeeId} · {roleLabel(employee.role)}</p>}
    {status || <div className="max-h-44 overflow-auto">{matches.slice(0, 40).map(person =>
      <button key={person._id} className="block text-left w-full p-2 hover:bg-teal-50" onClick={() => { choose(person); setQuery(''); }}>
        {person.employeeName} · {person.employeeId} · {roleLabel(person.role)} {exceptions[person._id] && '· Custom'}
      </button>)}
      {!matches.length && !employee && <p>{query ? 'No matching employees.' : 'Search for an employee to set exceptions.'}</p>}</div>}
  </div>;
}

export function EmployeePermissions({ employee, page, label, restrictions, rules, saving, eligible, update }) {
  const role = employee.role;
  if (role === 'SuperAdmin') return <p>Super admins always retain access.</p>;
  if (!eligible(role)) return <p>This role cannot access the module.</p>;
  const key = action => role + ':' + page + (action ? ':' + action : '');
  const enabled = action => rules[key(action)] ? rules[key(action)] === 'allow' : !restrictions.includes(key(action));
  const options = { view: true, ...capabilities[page] };
  const row = (action, title, parent) => {
    const rule = options[parent || action];
    if (Array.isArray(rule) && !rule.includes(role)) return null;
    const active = enabled('') && enabled(action) && (!parent || enabled(parent));
    return <label key={action} className="flex items-center flex-wrap gap-2 border-b border-slate-200 py-2">
      <span className={'flex-1 ' + (parent ? 'pl-3' : 'font-semibold')}>{title}</span>
      <span className={active ? 'text-teal-800' : 'text-rose-700'}>{active ? 'Allowed' : 'Blocked'}</span>
      <select className="bg-white border rounded-md p-2" aria-label={label + ' ' + title + ' for ' + employee.employeeName}
        value={rules[key(action)] || ''} disabled={saving} onChange={e => update(key(action), e.target.value)}>
        <option value="">Inherit</option><option value="allow">Allow</option><option value="deny">Deny</option>
      </select>
    </label>;
  };
  return <>
    {row('', 'Module access')}
    {Object.keys(options).map(action => <div key={action}>
      {row(action, action[0].toUpperCase() + action.slice(1))}
      {Object.entries(tasks[page] || {}).filter(([, [parent]]) => parent === action)
        .map(([id, [parent, title]]) => row(id, title, parent))}
    </div>)}
  </>;
}
