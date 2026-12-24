import { createContext, useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { availableWorkspaces, defaultHidden } from '../utils/workspaces';

export const VisibilityContext = createContext({ hidden: defaultHidden });
export function useWorkspaces(role) {
  return availableWorkspaces(role, useContext(VisibilityContext).hidden);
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
  const save = async (hidden, revision) => {
    const { data } = await axios.put(endpoint, { hidden, revision }, {
      headers: { Authorization: 'Bearer ' + token },
    });
    setSaved(data);
  };
  return { hidden: saved?.hidden ?? defaultHidden, revision: saved?.revision, failed, save };
}
