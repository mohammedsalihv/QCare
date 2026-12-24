import { useContext, useState } from 'react';
import { Save, Search } from 'lucide-react';
import { VisibilityContext } from '../hooks/useModuleVisibility';
import { workspaces, matchesToolSearch } from '../utils/workspaces';

export default function ModuleManagement() {
  const { hidden, revision, failed, save } = useContext(VisibilityContext);
  const [draft, setDraft] = useState(null);
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  if (revision === undefined) return <p role="status">{failed ? 'Could not load module settings. Reload the page to retry.' : 'Loading modules…'}</p>;

  const selected = draft?.hidden ?? hidden;
  const groups = workspaces.map(group => ({
    ...group, links: group.links.filter(([label, slug]) => !query.trim() || matchesToolSearch(query, label, slug, group.name)),
  })).filter(group => group.links.length);
  const toggle = slug => {
    const next = selected.includes(slug) ? selected.filter(id => id !== slug) : [...selected, slug];
    setDraft({ hidden: next, revision: draft?.revision ?? revision });
    setMessage('');
  };
  const submit = async () => {
    setSaving(true);
    try {
      await save(draft.hidden, draft.revision);
      setDraft(null);
      setMessage('Module visibility saved.');
    } catch (error) {
      setMessage(error.response?.status === 409 ? 'Another admin saved changes. Discard your edits and reload before trying again.' : 'Could not save visibility. Please try again.');
    } finally {
      setSaving(false);
    }
  };
  return <section className="space-y-4">
    <header className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
      <div><h2 className="text-lg font-semibold">Module Management</h2>
        <p className="text-sm text-slate-600">Choose what appears in the main menu and tool search for everyone. Role permissions and direct links stay unchanged.</p></div>
      <div className="flex flex-wrap gap-3 items-center">
        <label className="flex items-center gap-2 border border-slate-200 rounded-lg px-3 py-2 flex-1 min-w-40">
          <Search size={16} /><input type="search" aria-label="Search modules" placeholder="Search modules" className="w-full min-w-0 text-sm" value={query} onChange={event => setQuery(event.target.value)} />
        </label>
        {draft && <button className="ldap-btn" disabled={saving} onClick={() => { setDraft(null); setMessage(''); }}>Discard</button>}
        <button className="ldap-btn ldap-primary" disabled={!draft || saving} onClick={submit}><Save size={16} />{saving ? 'Saving…' : 'Save visibility'}</button>
      </div>
      <div role="status" className="text-sm empty:hidden">{message || (draft && 'Unsaved changes')}</div>
    </header>
    <div className="grid xl:grid-cols-2 items-start gap-4">
      {groups.map(group => <section key={group.name} className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <h3 className="bg-slate-50 px-5 py-3 text-sm font-semibold">{group.name}</h3>
        {group.links.map(([label, slug]) => {
          const visible = !selected.includes(slug);
          return <label key={slug} className="flex items-center gap-3 px-5 py-3 border-t border-slate-100 text-sm">
            <span className="flex-1">{label}</span>
            <span className={visible ? 'text-xs text-teal-700' : 'text-xs text-slate-500'}>{slug === 'settings' ? 'Always visible' : visible ? 'Visible' : 'Hidden'}</span>
            <input className="qc-module-switch" type="checkbox" role="switch" aria-label={label} checked={visible} disabled={saving || slug === 'settings'} onChange={() => toggle(slug)} />
          </label>;
        })}
      </section>)}
      {!groups.length && <p>No matching modules.</p>}
    </div>
  </section>;
}
