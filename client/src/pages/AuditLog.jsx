import { auditModuleFor } from '../utils/auditNavigation';
import { Navigate, useLocation, useParams } from 'react-router-dom';
import DashboardLayout from '../components/DashboardLayout';
import ModuleAuditLog from '../components/ModuleAuditLog';
export default function AuditLog() {
  const { module } = useParams();
  const { state } = useLocation();
  const from = state?.fromModule;
  const role = JSON.parse(localStorage.getItem('userInfo') || '{}').role;
  const backPath = typeof from === 'string' && auditModuleFor(from, role)?.key === module ? from : undefined;
  if (module === 'incidents') return <Navigate replace to="/dashboard/incidents/audit-log?view=system" />;
  if (module === 'privileges') return <Navigate replace to="/dashboard/clinical-privileges?tab=audit" />;
  return <DashboardLayout><ModuleAuditLog key={module} moduleKey={module} backPath={backPath}/></DashboardLayout>;
}
