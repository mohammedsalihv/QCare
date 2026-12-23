import './SystemSettings.css';
import { RequiredMark, StatusBadge } from '../components/Indicators';
import ModuleAuditLink from '../components/ModuleAuditLink';
import Table from '../components/Table.jsx';
import Select from '../components/Select.jsx';
import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import DashboardLayout from '../components/DashboardLayout';
import { useNotification } from '../components/NotificationContext';
import { ShieldCheck, Database, Server, Lock, Globe, Save, RefreshCcw, Network, Trash2, Edit, History, UserPlus, Play, ChevronRight, Layers, X, Plus } from 'lucide-react';
import ADSourceDropdown from '../components/ADSourceDropdown';

const syncDate = value => new Date(value).toLocaleString('en-GB', { timeZone: 'Asia/Dubai', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const SystemSettings = () => {
  const initialRole = JSON.parse(localStorage.getItem('userInfo') || '{}').role;
  const [role] = useState(initialRole);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState(() => { const role = initialRole?.toLowerCase(); return (role === 'superadmin' || role?.includes('admin')) ? 'ldap' : 'global'; });
  const [ldapLogs, setLdapLogs] = useState([]);
  const [syncing, setSyncing] = useState(false);
  const [expandedLogId, setExpandedLogId] = useState(null);
  const [originalSources, setOriginalSources] = useState(null);
  const [settings, setSettings] = useState({
    ldapConfigs: [],
    minPasswordLength: 8,
    requireSpecialChar: true,
    requireNumbers: true,
    maxLoginAttempts: 5,
    sessionTimeout: 60,
    hospitalName: 'CMC Holding',
    primaryColor: 'var(--color-primary)',
    allowPublicRegistration: false
  });

  const isLdapModalOpen = originalSources !== null;
  const [editingLdapIndex, setEditingLdapIndex] = useState(null);
  const [ldapModalTab, setLdapModalTab] = useState('configuration');
  const [testingConnection, setTestingConnection] = useState(false);
  const [selectedLogFilter, setSelectedLogFilter] = useState('All');
  const [detailTabs, setDetailTabs] = useState({});

  const { showNotification } = useNotification();

  const getAuthConfig = useCallback(() => {
    const userInfo = localStorage.getItem('userInfo');
    if (!userInfo) return {};
    const { token } = JSON.parse(userInfo);
    return {
      headers: { Authorization: `Bearer ${token}` },
    };
  }, []);

  const fetchSettings = useCallback(async () => {
    try {
      const { data } = await axios.get('http://192.168.1.160:5000/api/settings', getAuthConfig());
      setSettings(data);
    } catch {
      showNotification('Failed to load system settings', 'error');
    } finally {
      setLoading(false);
    }
  }, [getAuthConfig, showNotification]);

  const fetchLdapLogs = useCallback(async () => {
    try {
      const { data } = await axios.get('http://192.168.1.160:5000/api/settings/ldap-logs', getAuthConfig());
      setLdapLogs(data);
    } catch (err) {
      console.error('Failed to load LDAP logs', err);
    }
  }, [getAuthConfig]);

  const handleTriggerSync = async (configId = null) => {
    setSyncing(true);
    try {
      const { data } = await axios.post('http://192.168.1.160:5000/api/settings/ldap-sync', { configId }, getAuthConfig());
      if (data.data && data.data.successCount > 0) {
        showNotification(`LDAP Sync completed: ${data.data.successCount} users imported/updated`, 'success');
      } else {
        showNotification('LDAP Sync finished, but no users were found. Please check your configuration.', 'warning');
      }
      fetchLdapLogs();
    } catch (err) {
      showNotification(err.response?.data?.message || 'LDAP Sync failed', 'error');
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    const load = async () => { await Promise.all([fetchSettings(), fetchLdapLogs()]); };
    load();
  }, [fetchSettings, fetchLdapLogs]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setSettings({
      ...settings,
      [name]: type === 'checkbox' ? checked : value
    });
  };

  const handleLdapChange = (index, e) => {
    const { name, value, type, checked } = e.target;
    const newConfigs = [...(settings.ldapConfigs || [])];
    newConfigs[index] = {
      ...newConfigs[index],
      [name]: type === 'checkbox' ? checked : value
    };
    setSettings({ ...settings, ldapConfigs: newConfigs });
  };

  const removeLdapConfig = (index) => {
    const newConfigs = settings.ldapConfigs.filter((_, i) => i !== index);
    setSettings({ ...settings, ldapConfigs: newConfigs });
  };

  const saveLdapConfig = async () => {
    setSaving(true);
    try {
      await axios.put('http://192.168.1.160:5000/api/settings', settings, getAuthConfig());
      await fetchSettings();
      showNotification('LDAP configuration saved successfully', 'success');
      closeLdapModal(true);
    } catch {
      showNotification('Failed to save LDAP configuration', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await axios.put('http://192.168.1.160:5000/api/settings', settings, getAuthConfig());
      showNotification('System settings updated successfully', 'success');
    } catch {
      showNotification('Failed to save settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-[60vh]">
          <RefreshCcw className="w-8 h-8 text-[var(--color-primary)] animate-spin" />
        </div>
      </DashboardLayout>
    );
  }

  const openLdapModal = (index = null) => {
    setOriginalSources(settings.ldapConfigs || []);
    if (index !== null) {
      setEditingLdapIndex(index);
    } else {
      const newConfigs = [...(settings.ldapConfigs || [])];
      newConfigs.push({
        configName: '',
        ldapEnabled: true,
        ldapUrl: 'ldap://',
        ldapPort: 389,
        ldapBaseDN: '',
        ldapBindDN: '',
        ldapBindPassword: '',
        ldapUserFilter: '(sAMAccountName={{username}})',
        ldapEmailField: 'mail',
        ldapNameField: 'displayName',
        syncBlockedUsers: false,
        scheduleFrequency: 'Daily',
        scheduleEnabled: true,
        serverType: 'Microsoft AD'
      });
      setSettings({ ...settings, ldapConfigs: newConfigs });
      setEditingLdapIndex(newConfigs.length - 1);
    }
    setLdapModalTab('configuration');
  };

  const closeLdapModal = (saved = false) => {
    if (!saved) setSettings(prev => ({ ...prev, ldapConfigs: originalSources }));
    setOriginalSources(null);
    setEditingLdapIndex(null);
  };

  const handleTestConnection = async () => {
    const config = settings.ldapConfigs[editingLdapIndex];
    if (!config.ldapUrl || !config.ldapBindDN || !config.ldapBindPassword) {
      showNotification('Please fill in URL, Bind DN, and Password first', 'warning');
      return;
    }

    setTestingConnection(true);
    try {
      const { data } = await axios.post('http://192.168.1.160:5000/api/settings/ldap-test', {
        ldapUrl: config.ldapUrl,
        ldapPort: config.ldapPort,
        ldapBindDN: config.ldapBindDN,
        ldapBindPassword: config.ldapBindPassword
      }, getAuthConfig());
      showNotification(data.message, 'success');
    } catch (err) {
      showNotification(err.response?.data?.message || 'Connection failed', 'error');
    } finally {
      setTestingConnection(false);
    }
  };
  const renderTabContent = () => {
    switch (activeTab) {
      case 'ldap':
        return (
          <div className="ldap-panel">
            <section className="ldap-sources" aria-label="LDAP sources">
              <header className="ldap-heading">
                <div>
                  <h2>LDAP authentication</h2>
                  <p>Manage directory connections and automatic user imports.</p>
                </div>
                <div className="ldap-buttons">
                  <button className="ldap-btn" onClick={() => handleTriggerSync()} disabled={syncing}>
                    <UserPlus size={16} />{syncing ? 'Importing…' : 'Import users'}
                  </button>
                  <button className="ldap-btn ldap-primary" onClick={() => openLdapModal()}>
                    <Plus size={17} />Add source
                  </button>
                </div>
              </header>
              {!settings.ldapConfigs?.length ? (
                <div className="ldap-empty"><Network size={28} />No LDAP sources configured</div>
              ) : (
                <Table className="ldap-table" aria-label="Directory sources">
                  <thead>
                    <tr><th>Directory source</th><th>Schedule</th><th>Next sync</th><th>Sync status</th><th>Actions</th></tr>
                  </thead>
                  <tbody>
                    {settings.ldapConfigs.map((config, index) => {
                      const name = config.configName || 'Unnamed source';
                      return (
                        <tr key={config._id || index}>
                          <td>
                            <div className="ldap-source">
                              <Server size={18} />
                              <div><strong>{name}</strong><small>{config.ldapUrl || 'Not configured'}</small></div>
                            </div>
                          </td>
                          <td data-label="Schedule">
                            <label className="ldap-switch">
                              <input type="checkbox" role="switch" aria-label={'Schedule for ' + name}
                                name="scheduleEnabled" checked={!!config.scheduleEnabled}
                                onChange={event => handleLdapChange(index, event)} />
                              <span aria-hidden="true" />
                              {config.scheduleEnabled ? config.scheduleFrequency || 'Daily' : 'Off'}
                            </label>
                          </td>
                          <td data-label="Next sync">
                            <div>{config.nextExecutionTime ? syncDate(config.nextExecutionTime) : 'Not scheduled'}
                              <small>Last sync · {config.lastExecutionDate ? syncDate(config.lastExecutionDate) : 'Never'}</small>
                            </div>
                          </td>
                          <td data-label="Sync status"><StatusBadge value={config.executionStatus || 'Idle'} /></td>
                          <td data-label="Actions">
                            <div className="ldap-buttons">
                              <button className="ldap-btn" disabled={syncing || !config._id} title="Sync now" aria-label={'Sync ' + name} onClick={() => handleTriggerSync(config._id)}>
                                <RefreshCcw size={16} className={syncing ? 'animate-spin' : ''} />
                              </button>
                              <button className="ldap-btn" title="Sync history" aria-label={'Sync history for ' + name}
                                onClick={() => { setSelectedLogFilter(config.configName || 'All'); setActiveTab('logs'); }}>
                                <History size={16} />
                              </button>
                              <button className="ldap-btn" title="Edit source" aria-label={'Edit ' + name} onClick={() => openLdapModal(index)}><Edit size={16} /></button>
                              <button className="ldap-btn ldap-remove" title="Remove source" aria-label={'Remove ' + name} onClick={() => removeLdapConfig(index)}><Trash2 size={16} /></button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </Table>
              )}
              <footer>{settings.ldapConfigs?.length || 0} {settings.ldapConfigs?.length === 1 ? 'source' : 'sources'} · Times shown in UAE time</footer>
            </section>

            {/* LDAP Configuration Modal */}
            {isLdapModalOpen && (
              <div className="ldap-overlay" onKeyDown={event => { if (event.key === 'Escape' && !saving) closeLdapModal(); }}>
                <div className="ldap-dialog" role="dialog" aria-modal="true" aria-labelledby="ldap-dialog-title">

                  {/* Modal Header */}
                  <div className="ldap-dialog-header">
                    <div>
                      <h3 id="ldap-dialog-title">
                        {editingLdapIndex < originalSources.length ? 'Edit LDAP source' : 'Add LDAP source'}
                      </h3>
                      <p>Set up the directory connection and map user attributes.</p>
                    </div>
                    <button disabled={saving} onClick={() => closeLdapModal()} aria-label="Close" className="ldap-btn">
                      <X size={20} />
                    </button>
                  </div>

                  {/* Modal Tabs */}
                  <div className="ldap-tabs">
                    {['configuration', 'mapping'].map(tab => (
                      <button key={tab} aria-pressed={ldapModalTab === tab} onClick={() => setLdapModalTab(tab)}>
                        {tab === 'configuration' ? 'Connection' : 'Attribute mapping'}
                      </button>
                    ))}
                  </div>

                  {/* Modal Body */}
                  <div className="ldap-body custom-scrollbar">
                    {ldapModalTab === 'configuration' ? (
                      <div className="ldap-fields grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="flex items-center justify-between md:col-span-2 p-4 bg-slate-50 border border-slate-100 rounded-2xl mb-2">
                          <div className="flex flex-col">
                            <span className="text-[13px] font-semibold text-slate-800 normal-case tracking-tight">Enable Authentication Source</span>
                            <span className="text-[12px] text-slate-800 font-semibold normal-case tracking-normal mt-0.5">Toggle this LDAP configuration source active or inactive</span>
                          </div>
                          <Checkbox
                            label=""
                            name="ldapEnabled"
                            checked={settings.ldapConfigs[editingLdapIndex]?.ldapEnabled || false}
                            onChange={(e) => handleLdapChange(editingLdapIndex, e)}
                          />
                        </div>
                        <Field
                          label="Name *"
                          name="configName"
                          value={settings.ldapConfigs[editingLdapIndex]?.configName || ''}
                          onChange={(e) => handleLdapChange(editingLdapIndex, e)}
                          placeholder="e.g. Corporate AD"
                        />
                        <div className="grid grid-cols-[minmax(0,1fr)_90px] gap-3">
                          <div className="min-w-0">
                            <Field
                              label="Server Host/URL *"
                              name="ldapUrl"
                              value={settings.ldapConfigs[editingLdapIndex]?.ldapUrl || ''}
                              onChange={(e) => handleLdapChange(editingLdapIndex, e)}
                              placeholder="ldap://192.168.1.10"
                            />
                          </div>
                          <div className="flex-1">
                            <Field
                              label="Port *"
                              name="ldapPort"
                              type="number"
                              value={settings.ldapConfigs[editingLdapIndex]?.ldapPort || 389}
                              onChange={(e) => handleLdapChange(editingLdapIndex, e)}
                              placeholder="389"
                            />
                          </div>
                        </div>
                        <Field
                          label="Base DN *"
                          name="ldapBaseDN"
                          value={settings.ldapConfigs[editingLdapIndex]?.ldapBaseDN || ''}
                          onChange={(e) => handleLdapChange(editingLdapIndex, e)}
                          placeholder="OU=Users,DC=example,DC=com"
                        />
                        <Field
                          label="User ID *"
                          name="ldapUserFilter"
                          value={settings.ldapConfigs[editingLdapIndex]?.ldapUserFilter || ''}
                          onChange={(e) => handleLdapChange(editingLdapIndex, e)}
                          placeholder="sAMAccountName={{username}}"
                        />
                        <Field
                          label="Bind DN / Service Account *"
                          name="ldapBindDN"
                          value={settings.ldapConfigs[editingLdapIndex]?.ldapBindDN || ''}
                          onChange={(e) => handleLdapChange(editingLdapIndex, e)}
                          placeholder="salih@domain.local"
                        />
                        <Field
                          label="Password *"
                          name="ldapBindPassword"
                          type="password"
                          value={settings.ldapConfigs[editingLdapIndex]?.ldapBindPassword || ''}
                          onChange={(e) => handleLdapChange(editingLdapIndex, e)}
                          placeholder="••••••••••••"
                        />
                        <div className="space-y-1.5">
                          <label className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal ml-1">Schedule Frequency</label>
                          <Select
                            name="scheduleFrequency"
                            value={settings.ldapConfigs[editingLdapIndex]?.scheduleFrequency || 'Daily'}
                            onChange={(e) => handleLdapChange(editingLdapIndex, e)}
                            className="w-full px-4 py-2.5 bg-slate-50 border border-slate-100 rounded-xl outline-none focus:bg-white focus:border-[#040404] transition-all text-sm font-semibold text-slate-800"
                          >
                            <option value="Daily">Daily</option>
                            <option value="Weekly">Weekly</option>
                            <option value="Hourly">Hourly</option>
                            <option value="Manual">Manual</option>
                          </Select>
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal ml-1">Server Type</label>
                          <Select
                            name="serverType"
                            value={settings.ldapConfigs[editingLdapIndex]?.serverType || 'Microsoft AD'}
                            onChange={(e) => handleLdapChange(editingLdapIndex, e)}
                            className="w-full px-4 py-2.5 bg-slate-50 border border-slate-100 rounded-xl outline-none focus:bg-white focus:border-[#040404] transition-all text-sm font-semibold text-slate-800"
                          >
                            <option value="Microsoft AD">Microsoft AD</option>
                            <option value="OpenLDAP">OpenLDAP</option>
                            <option value="Generic">Generic / Other</option>
                          </Select>
                        </div>
                        <div className="md:col-span-2 pt-4">
                          <Checkbox
                            label="Block missing users (if not blocked, missing users will be deleted)"
                            name="syncBlockedUsers"
                            checked={settings.ldapConfigs[editingLdapIndex]?.syncBlockedUsers || false}
                            onChange={(e) => handleLdapChange(editingLdapIndex, e)}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-8 animate-in slide-in-from-right-4 duration-300">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                          <Field
                            label="Full Name Attribute"
                            name="ldapNameField"
                            value={settings.ldapConfigs[editingLdapIndex]?.ldapNameField || 'displayName'}
                            onChange={(e) => handleLdapChange(editingLdapIndex, e)}
                            placeholder="displayName"
                          />
                          <Field
                            label="Email Attribute"
                            name="ldapEmailField"
                            value={settings.ldapConfigs[editingLdapIndex]?.ldapEmailField || 'mail'}
                            onChange={(e) => handleLdapChange(editingLdapIndex, e)}
                            placeholder="mail"
                          />
                        </div>
                        <div className="p-6 rounded-2xl bg-slate-50 border border-slate-100">
                          <h4 className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal mb-4 flex items-center gap-2">
                            <Layers size={14} className="text-slate-800" />
                            Advanced Attribute Mapping
                          </h4>
                          <p className="text-[13px] text-slate-800 font-semibold font-medium leading-relaxed mb-6">
                            Map additional AD attributes to QCare user profiles (Department, Designation, Office, etc.)
                          </p>
                          <div className="space-y-4">
                            {['department', 'title', 'physicalDeliveryOfficeName'].map((attr) => (
                              <div key={attr} className="flex items-center gap-4">
                                <div className="flex-1 px-4 py-3 bg-white border border-slate-200 rounded-xl text-[12px] font-semibold text-slate-800 normal-case tracking-normal">{attr}</div>
                                <ChevronRight size={16} className="text-slate-800 font-semibold" />
                                <div className="flex-1 px-4 py-3 bg-white border border-blue-100 rounded-xl text-[12px] font-semibold text-slate-800 normal-case tracking-normal">Profile {attr}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Modal Footer */}
                  <div className="ldap-footer">
                    <button
                      onClick={handleTestConnection}
                      disabled={testingConnection}
                      className="ldap-btn"
                    >
                      {testingConnection ? <RefreshCcw size={16} className="animate-spin text-slate-800" /> : <Play size={16} className="text-emerald-500" />}
                      Test Connection
                    </button>
                    <div className="flex items-center gap-3">
                      <button disabled={saving} onClick={() => closeLdapModal()} className="ldap-btn">Cancel</button>
                      <button
                        onClick={saveLdapConfig}
                        disabled={saving}
                        className="ldap-btn ldap-primary"
                      >
                        {saving && <RefreshCcw size={16} className="animate-spin" />}
                        {saving ? 'Saving…' : 'Save source'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      case 'security':
        return (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
              <div className="p-6 border-b border-slate-50 flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-rose-50 flex items-center justify-center text-rose-600">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-800 normal-case tracking-normal">Security Policies</h2>
                  <p className="text-[12px] text-slate-800 font-semibold normal-case tracking-tighter">Access Control & Password Rules</p>
                </div>
              </div>

              <div className="p-6 space-y-8">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                  <div className="space-y-4">
                    <h3 className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal mb-4">Password Requirements</h3>
                    <Field label="Minimum Length" name="minPasswordLength" type="number" value={settings.minPasswordLength} onChange={handleChange} />
                    <Checkbox label="Require Special Characters" name="requireSpecialChar" checked={settings.requireSpecialChar} onChange={handleChange} />
                    <Checkbox label="Require Numbers" name="requireNumbers" checked={settings.requireNumbers} onChange={handleChange} />
                  </div>
                  <div className="space-y-4">
                    <h3 className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal mb-4">Session Management</h3>
                    <Field label="Max Login Attempts" name="maxLoginAttempts" type="number" value={settings.maxLoginAttempts} onChange={handleChange} />
                    <Field label="Session Timeout (Minutes)" name="sessionTimeout" type="number" value={settings.sessionTimeout} onChange={handleChange} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      case 'global':
        return (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
              <div className="p-6 border-b border-slate-50 flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600">
                  <Globe className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-800 normal-case tracking-normal">Global Preferences</h2>
                  <p className="text-[12px] text-slate-800 font-semibold normal-case tracking-tighter">Branding & System Behavior</p>
                </div>
              </div>

              <div className="p-6 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <Field label="Organization Name" name="hospitalName" value={settings.hospitalName} onChange={handleChange} />
                  <Field label="Primary Brand Color" name="primaryColor" type="color" value={settings.primaryColor} onChange={handleChange} />
                  <div className="md:col-span-2">
                    <Checkbox label="Allow Public User Registration" name="allowPublicRegistration" checked={settings.allowPublicRegistration} onChange={handleChange} />
                    <p className="text-[12px] text-slate-800 font-semibold font-medium mt-1 ml-9">If enabled, users can create accounts from the login screen without admin intervention.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      case 'logs': {
        const filteredLogs = selectedLogFilter === 'All' 
          ? ldapLogs 
          : ldapLogs.filter(log => log.syncedConfigs && log.syncedConfigs.includes(selectedLogFilter));

        return (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
               <div className="p-6 border-b border-slate-50 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600">
                       <Database className="w-5 h-5" />
                    </div>
                    <div>
                       <h2 className="text-sm font-semibold text-slate-800 normal-case tracking-normal">System Logs</h2>
                       <p className="text-[12px] text-slate-800 font-semibold normal-case tracking-tighter">LDAP Synchronization History</p>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-3">
                    <ADSourceDropdown
  options={[{value: 'All', label: 'All AD Sources'}, ...(settings.ldapConfigs?.map(cfg => ({value: cfg.configName, label: cfg.configName})) || [])]}
  selected={selectedLogFilter}
  onChange={(e) => setSelectedLogFilter(e.target.value)}
  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-[#040404] transition-all text-[13px] font-semibold text-slate-800"
/>

                    <button 
                      onClick={() => handleTriggerSync(selectedLogFilter === 'All' ? null : settings.ldapConfigs?.find(c => c.configName === selectedLogFilter)?._id)}
                      disabled={syncing}
                      className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-xl text-[12px] font-semibold normal-case tracking-normal hover:bg-primary transition-colors disabled:opacity-50"
                    >
                      <RefreshCcw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                      {syncing ? 'Syncing...' : selectedLogFilter === 'All' ? 'Trigger Sync (All)' : `Sync (${selectedLogFilter})`}
                    </button>
                  </div>
               </div>

               <div className="p-0 overflow-hidden">
                  <div className="overflow-x-auto max-h-[60vh] custom-scrollbar">
                    <Table className="w-full text-left border-collapse">
                      <thead className="bg-slate-100/50 sticky top-0 z-10">
                        <tr>
                          <th className="py-4 px-6 text-[12px] font-semibold text-slate-800 tracking-normal border-b-2 border-slate-200">Timestamp</th>
                          <th className="py-4 px-6 text-[12px] font-semibold text-slate-800 tracking-normal border-b-2 border-slate-200">Status</th>
                          <th className="py-4 px-6 text-[12px] font-semibold text-slate-800 tracking-normal border-b-2 border-slate-200">Total Fetched</th>
                          <th className="py-4 px-6 text-[12px] font-semibold text-slate-800 tracking-normal border-b-2 border-slate-200">Success</th>
                          <th className="py-4 px-6 text-[12px] font-semibold text-slate-800 tracking-normal border-b-2 border-slate-200">Failed</th>
                          <th className="py-4 px-6 text-[12px] font-semibold text-slate-800 tracking-normal border-b-2 border-slate-200 text-right pr-6">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredLogs.length === 0 ? (
                          <tr>
                            <td colSpan="6" className="py-8 text-center text-[13px] text-slate-800 font-semibold font-medium">No sync logs found.</td>
                          </tr>
                        ) : (
                          filteredLogs.map((log) => {
                            const activeDetailTab = detailTabs[log._id] || 'success';
                            return (
                              <React.Fragment key={log._id}>
                                <tr className={`hover:bg-slate-50 transition-colors ${expandedLogId === log._id ? 'bg-slate-50' : ''}`}>
                                  <td className="py-3 px-6 whitespace-nowrap">
                                    <div className="text-[12px] font-semibold text-slate-800">{new Date(log.createdAt).toLocaleString()}</div>
                                    {log.syncedConfigs && log.syncedConfigs.length > 0 && (
                                      <div className="flex flex-wrap gap-1 mt-1">
                                        {log.syncedConfigs.map((cfg, idx) => (
                                          <span key={idx} className="px-2 py-0.5 bg-slate-100 border border-blue-100 rounded text-[12px] font-semibold text-slate-800 normal-case tracking-tight">
                                            {cfg}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-3 px-6 whitespace-nowrap">
                                    <div className="flex items-center gap-2">
                                      <div className={`w-2 h-2 rounded-full ${log.status === 'success' ? 'bg-emerald-500' : log.status === 'failed' ? 'bg-rose-500' : 'bg-amber-500'}`}></div>
                                      <StatusBadge value={log.status} />
                                    </div>
                                  </td>
                                  <td className="py-3 px-6 text-[13px] font-semibold text-slate-800">{log.totalFetched}</td>
                                  <td className="py-3 px-6 text-[13px] font-semibold text-emerald-600">{log.successCount}</td>
                                  <td className="py-3 px-6 text-[13px] font-semibold text-rose-600">{log.failedCount}</td>
                                  <td className="py-3 px-6 text-right">
                                    <button 
                                      onClick={() => {
                                        setExpandedLogId(expandedLogId === log._id ? null : log._id);
                                        setDetailTabs(prev => ({
                                          ...prev,
                                          [log._id]: log.importedUsers?.length > 0 ? 'success' : 'failed'
                                        }));
                                      }}
                                      className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal hover:bg-slate-100 px-3 py-1.5 rounded-lg transition-colors"
                                    >
                                      {expandedLogId === log._id ? 'Hide Details' : 'View Details'}
                                    </button>
                                  </td>
                                </tr>
                                
                                {/* Expandable Details Row */}
                                {expandedLogId === log._id && (
                                  <tr className="bg-slate-50/50">
                                    <td colSpan="6" className="p-6 border-t border-slate-100">
                                      <div className="space-y-6">
                                        {log.errorMessage && (
                                          <div className="bg-rose-50 border border-rose-100 p-4 rounded-xl">
                                            <h4 className="text-[12px] font-semibold text-rose-600 normal-case tracking-normal mb-1">System Error</h4>
                                            <p className="text-[13px] text-rose-700 font-medium whitespace-pre-wrap">{log.errorMessage}</p>
                                          </div>
                                        )}
                                        
                                        {(log.importedUsers?.length > 0 || log.failedUsers?.length > 0) && (
                                          <div className="space-y-4">
                                            {/* Tab Buttons */}
                                            <div className="flex border-b border-slate-200">
                                              {log.importedUsers?.length > 0 && (
                                                <button
                                                  onClick={() => setDetailTabs(prev => ({ ...prev, [log._id]: 'success' }))}
                                                  className={`pb-2 px-6 text-[13px] font-semibold normal-case tracking-normal transition-all border-b-2 -mb-[1px] ${
                                                    activeDetailTab === 'success' 
                                                      ? 'border-emerald-500 text-emerald-600 font-semibold' 
                                                      : 'border-transparent text-slate-800 font-semibold hover:text-slate-800'
                                                  }`}
                                                >
                                                  Successful Imports ({log.importedUsers.length})
                                                </button>
                                              )}
                                              {log.failedUsers?.length > 0 && (
                                                <button
                                                  onClick={() => setDetailTabs(prev => ({ ...prev, [log._id]: 'failed' }))}
                                                  className={`pb-2 px-6 text-[13px] font-semibold normal-case tracking-normal transition-all border-b-2 -mb-[1px] ${
                                                    activeDetailTab === 'failed' 
                                                      ? 'border-rose-500 text-rose-600 font-semibold' 
                                                      : 'border-transparent text-slate-800 font-semibold hover:text-slate-800'
                                                  }`}
                                                >
                                                  Failed Imports ({log.failedUsers.length})
                                                </button>
                                              )}
                                            </div>

                                            {/* Tab Content */}
                                            {activeDetailTab === 'success' && log.importedUsers?.length > 0 && (
                                              <div className="bg-white rounded-xl border border-emerald-100 overflow-hidden shadow-sm animate-in fade-in duration-200">
                                                <div className="bg-emerald-50 px-6 py-3 border-b border-emerald-100 flex justify-between items-center">
                                                  <h4 className="text-[12px] font-semibold text-emerald-700 normal-case tracking-normal">Successfully Imported/Updated Users</h4>
                                                </div>
                                                <div className="max-h-80 overflow-y-auto custom-scrollbar">
                                                  <Table className="w-full text-left">
                                                    <thead className="bg-slate-50 sticky top-0 border-b border-slate-100">
                                                      <tr>
                                                        <th className="py-3 px-6 text-[12px] font-semibold normal-case text-slate-800">Employee ID</th>
                                                        <th className="py-3 px-6 text-[12px] font-semibold normal-case text-slate-800">Name</th>
                                                        <th className="py-3 px-6 text-[12px] font-semibold normal-case text-slate-800">Source AD</th>
                                                        <th className="py-3 px-6 text-[12px] font-semibold normal-case text-slate-800 text-right">Action</th>
                                                      </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-50">
                                                      {log.importedUsers.map((u, i) => (
                                                        <tr key={i} className="hover:bg-slate-50">
                                                          <td className="py-3 px-6 text-[13px] font-semibold text-slate-800">{u.employeeId}</td>
                                                          <td className="py-3 px-6 text-[13px] font-medium text-slate-800 font-semibold">{u.employeeName}</td>
                                                          <td className="py-3 px-6 text-[13px] font-medium text-slate-800">{u.source || 'N/A'}</td>
                                                          <td className="py-3 px-6 text-[13px] font-semibold text-emerald-600 text-right">{u.status}</td>
                                                        </tr>
                                                      ))}
                                                    </tbody>
                                                  </Table>
                                                </div>
                                              </div>
                                            )}

                                            {activeDetailTab === 'failed' && log.failedUsers?.length > 0 && (
                                              <div className="bg-white rounded-xl border border-rose-100 overflow-hidden shadow-sm animate-in fade-in duration-200">
                                                <div className="bg-rose-50 px-6 py-3 border-b border-rose-100 flex justify-between items-center">
                                                  <h4 className="text-[12px] font-semibold text-rose-700 normal-case tracking-normal">Failed Import Details</h4>
                                                </div>
                                                <div className="max-h-80 overflow-y-auto custom-scrollbar">
                                                  <Table className="w-full text-left">
                                                    <thead className="bg-slate-50 sticky top-0 border-b border-slate-100">
                                                      <tr>
                                                        <th className="py-3 px-6 text-[12px] font-semibold normal-case text-slate-800">Employee ID</th>
                                                        <th className="py-3 px-6 text-[12px] font-semibold normal-case text-slate-800">Source AD</th>
                                                        <th className="py-3 px-6 text-[12px] font-semibold normal-case text-slate-800">Failure Reason</th>
                                                      </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-50">
                                                      {log.failedUsers.map((u, i) => (
                                                        <tr key={i} className="hover:bg-rose-50/50">
                                                          <td className="py-3 px-6 text-[13px] font-semibold text-rose-600">{u.employeeId}</td>
                                                          <td className="py-3 px-6 text-[13px] font-medium text-slate-800">{u.source || 'N/A'}</td>
                                                          <td className="py-3 px-6 text-[13px] font-medium text-slate-800 font-semibold">{u.reason}</td>
                                                        </tr>
                                                      ))}
                                                    </tbody>
                                                  </Table>
                                                </div>
                                              </div>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </React.Fragment>
                            );
                          })
                        )}
                      </tbody>
                    </Table>
                  </div>
               </div>
            </div>
          </div>
        );
      }
      default:
        return null;
    }
  };

  return (
    <DashboardLayout>
      <div className="settings-page flex flex-col gap-6 w-full max-w-[1600px] mx-auto min-h-[calc(100vh-160px)] px-2">
        <div className="settings-heading">
          <div>
            <h1 className="text-xl font-semibold text-slate-800 tracking-tight normal-case">System Settings</h1>
            <p className="text-[13px] text-slate-800 font-semibold normal-case tracking-normal mt-1 opacity-60">Global Application & Security Parameters</p>
          </div>
          <button
            onClick={handleSubmit}
            disabled={saving}
            className="ldap-btn ldap-primary"
          >
            {saving ? <RefreshCcw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{saving ? 'Saving...' : 'Save All Changes'}</span>
          </button>
        </div>

        <div className="settings-layout">
          <div className="settings-side">
            <div className="bg-white p-3 rounded-2xl border border-slate-100 shadow-sm space-y-1">
              {role?.toLowerCase().includes('admin') && (
                <SettingsTab icon={Network} label="LDAP / Auth" active={activeTab === 'ldap'} onClick={() => setActiveTab('ldap')} />
              )}
              <SettingsTab icon={ShieldCheck} label="Security Policies" active={activeTab === 'security'} onClick={() => setActiveTab('security')} />
              <SettingsTab icon={Globe} label="Global / Branding" active={activeTab === 'global'} onClick={() => setActiveTab('global')} />
              {role?.toLowerCase().includes('admin') && (
                <SettingsTab icon={Database} label="System Logs" active={activeTab === 'logs'} onClick={() => setActiveTab('logs')} />
              )}
              <ModuleAuditLink className="w-full px-4 py-3 rounded-xl hover:bg-slate-50" />
            </div>

            <aside className="settings-note">
              <Lock size={16} /><strong>Admin security</strong>
              <p>Authentication and security changes apply to all users.</p>
            </aside>
          </div>

          <div className="min-w-0 space-y-6">
            {renderTabContent()}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};

const SettingsTab = ({ icon: Icon, label, active, onClick, disabled }) => (
  <button
    onClick={onClick}
    disabled={disabled}
    className="settings-tab" aria-current={active ? 'page' : undefined}>
    {React.createElement(Icon, { size: 17 })}
    <span className="text-[12px] font-semibold normal-case tracking-normal">{label}</span>
  </button>
);

const Field = ({ label, name, value, onChange, type = 'text', placeholder, disabled }) => (
  <div className={`space-y-1.5 ${disabled ? 'opacity-50' : ''}`}>
    <label className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal ml-1" htmlFor={name}>{label.endsWith(' *') ? <>{label.slice(0, -2)} <RequiredMark /></> : label}</label>
    <input
      type={type}
      id={name}
      name={name}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      disabled={disabled}
      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-100 rounded-xl outline-none focus:bg-white focus:border-[var(--color-primary)] transition-all text-sm font-semibold text-slate-800 shadow-inner-sm disabled:cursor-not-allowed"
    />
  </div>
);

const Checkbox = ({ label, name, checked, onChange, disabled }) => (
  <div className={`flex items-center gap-3 ${disabled ? 'opacity-50' : ''}`}>
    <label className={`relative inline-flex items-center ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
      <input
        type="checkbox"
        name={name}
        aria-label={label || 'Enable authentication source'}
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        className="sr-only peer"
      />
      <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[var(--color-primary)]"></div>
    </label>
    <span className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal">{label}</span>
  </div>
);
export default SystemSettings;
