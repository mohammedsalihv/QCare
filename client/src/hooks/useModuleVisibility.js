import { createContext, useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { availableWorkspaces, defaultHidden } from '../utils/workspaces';

import tasks from '../../../server/utils/moduleTasks.json';
export const VisibilityContext = createContext({ hidden: defaultHidden });
export const accessKey = slug => slug === 'user-assignment' ? 'users' : slug;
export const isDenied = (rules, role, slug, action) => {
  const key = role + ':' + accessKey(slug);
  return rules.includes(key) || rules.includes(key + ':' + action);
};
export function useActionAllowed(slug, action) {
  const { denied = [], role } = useContext(VisibilityContext);
  const parent = tasks[slug]?.[action]?.[0];
  return !isDenied(denied, role, slug, action) && (!parent || !isDenied(denied, role, slug, parent));
}
export function roleKey(role) {
  const name = role?.replace(/\s/g, '').toLowerCase();
  return ({ superadmin: 'SuperAdmin', admin: 'admin', qualitymanager: 'QualityManager',
    quality: 'QualityManager', qualityofficer: 'QualityOfficer', staff: 'user', user: 'user' })[name] || role;
}
export function useWorkspaces(role) {
  const { hidden, denied = [] } = useContext(VisibilityContext);
  return availableWorkspaces(role, hidden).map(group => ({
    ...group, links: group.links.filter(([, slug]) => !isDenied(denied, roleKey(role), slug, 'view')),
  }));
}

const endpoint = '/api/settings/module-visibility';
export function useModuleVisibility(token) {
  const [saved, setSaved] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    const load = async () => {
      try {
        const { data } = await axios.get(endpoint, {
          headers: { Authorization: 'Bearer ' + token }, signal: controller.signal,
        });
        if (!Number.isInteger(data.revision)) throw new Error('Invalid visibility response');
        setSaved(previous => previous?.revision >= data.revision ? previous : data);
        setFailed(false);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    };
    load();
    window.addEventListener('focus', load);
    return () => {
      controller.abort();
      window.removeEventListener('focus', load);
    };
  }, [token]);
  const save = async (hidden, revision, denied, exceptions) => {
    const { data } = await axios.put(endpoint, { hidden, revision, denied, exceptions }, {
      headers: { Authorization: 'Bearer ' + token },
    });
    setSaved(data);
  };
  return { hidden: saved?.hidden ?? defaultHidden, denied: saved?.denied ?? [], exceptions: saved?.exceptions ?? {}, revision: saved?.revision, failed, save };
}
