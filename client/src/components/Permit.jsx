import { useContext } from 'react';
import { VisibilityContext, isDenied } from '../hooks/useModuleVisibility';
import tasks from '../../../server/utils/moduleTasks.json';

export default function Permit({ action, module: target, children }) {
  const { slug, role, denied = [] } = useContext(VisibilityContext);
  const page = target || slug;
  if (target && isDenied(denied, role, target, 'view')) return null;
  const parent = tasks[page]?.[action]?.[0];
  if (isDenied(denied, role, page, action) || (parent && isDenied(denied, role, page, parent))) return null;
  return children;
}
