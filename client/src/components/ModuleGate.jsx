import { Link, useLocation } from 'react-router-dom';
import modules from '../../../server/utils/auditModules.json';
import { accessKey, isDenied, roleKey, useModuleVisibility, VisibilityContext } from '../hooks/useModuleVisibility';

export default function ModuleGate({ children }) {
  const { pathname } = useLocation();
  let user;
  try { user = JSON.parse(localStorage.getItem('userInfo')); } catch { /* Login handles invalid sessions. */ }
  const token = pathname === '/' ? null : user?.token;
  return <SessionGate key={user?._id || 'guest'} token={token} role={roleKey(user?.role)} path={pathname}>{children}</SessionGate>;
}

function SessionGate({ token, role, path, children }) {
  const policy = useModuleVisibility(token);
  const [, root, page, key] = path.toLowerCase().split('/').map(part => {
    try { return decodeURIComponent(part).toLowerCase(); } catch { return part; }
  });
  const audit = page === 'module-audit';
  const item = modules.find(m => audit ? m.key === key : m.pages.includes(page));
  const slug = ['mail-log','oppe'].includes(page) ? page : accessKey(item?.pages[0] || page);
  const restricted = role !== 'SuperAdmin' && root === 'dashboard' && page;
  if (restricted && token && policy.revision === undefined && !policy.failed) return <p role="status">Loading module access…</p>;
  const action = page === 'incidents' && key === 'new' ? 'add' : 'view';
  const blocked = isDenied(policy.denied, role, slug, action) || (audit && isDenied(policy.denied, role, 'audit-log', 'view')) ||
    (page === 'incidents' && key === 'settings' && (isDenied(policy.denied, role, slug, 'routing') || isDenied(policy.denied, role, slug, 'edit'))) ||
    (page === 'incidents' && key === 'audit-log' && isDenied(policy.denied, role, slug, 'history'));
  if (restricted && (blocked || (policy.failed && policy.revision === undefined) || !token)) {
    return <main className="p-8 text-center"><h1>{!token ? 'Sign in to continue' : blocked ? 'Module access is disabled for your role' : 'Could not verify access. Reload to try again.'}</h1>
      <Link className="underline" to={token ? '/dashboard' : '/'}>{token ? 'Back to dashboard' : 'Sign in'}</Link></main>;
  }
  return <VisibilityContext.Provider value={{ ...policy, role, slug }}>{children}</VisibilityContext.Provider>;
}
