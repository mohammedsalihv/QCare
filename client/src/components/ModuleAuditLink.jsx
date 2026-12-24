import Permit from './Permit';
import { useLocation, useNavigate } from 'react-router-dom';
import { History } from 'lucide-react';
import { auditModuleFor } from '../utils/auditNavigation';

export default function ModuleAuditLink({ className = '', disabled = false, drawer = false }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const role = JSON.parse(localStorage.getItem('userInfo') || '{}').role;
  const current = auditModuleFor(pathname, role);
  if (!current || (drawer && current.hasMenu)) return null;
  return <Permit module="audit-log" action="view"><button type="button" disabled={disabled} className={'qc-audit-menu-item ' + className}
    onClick={() => navigate('/dashboard/module-audit/' + current.key, { state: { fromModule: pathname } })}>
    <History size={17} aria-hidden="true"/><span>{drawer ? current.label + ' · Audit log' : 'Audit log'}</span>
  </button></Permit>;
}
