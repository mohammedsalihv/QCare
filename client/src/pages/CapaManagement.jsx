import Permit from '../components/Permit';
import { StatusBadge } from '../components/Indicators';
import { getAuthConfig } from '../utils/authConfig';
import UserSelect from '../components/UserSelect';
import { createElement, useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { capaMetrics, capaList } from '../utils/capaMetrics';
import axios from 'axios';
import DashboardLayout from '../components/DashboardLayout';
import { useNotification } from '../components/NotificationContext';
import { 
  ClipboardList, 
  Plus, 
  XCircle, 
  Loader2, 
  Calendar,
  ShieldCheck,
} from 'lucide-react';

const CapaManagement = () => {
  const { showNotification } = useNotification();
  const [capas, setCapas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  // Form State
  const [source, setSource] = useState('');
  const [description, setDescription] = useState('');
  const [rootCause, setRootCause] = useState('');
  const [correctiveAction, setCorrectiveAction] = useState('');
  const [preventiveAction, setPreventiveAction] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [targetDate, setTargetDate] = useState('');

  const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
  const isManager = ['SuperAdmin', 'QualityManager', 'admin'].includes(userInfo.role);

  const [params] = useSearchParams();
  const [revision, setRevision] = useState(0);
  const [failed, setFailed] = useState(false);
  const refresh = () => { setLoading(true); setRevision(value => value + 1); };
  useEffect(() => {
    const controller = new AbortController();
    axios.get('/api/qms/capa', { ...getAuthConfig(), signal: controller.signal })
      .then(({ data }) => { setCapas(data); setFailed(false); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [revision]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const config = getAuthConfig();
      const body = {
        source,
        description,
        rootCause,
        correctiveAction,
        preventiveAction,
        assignedTo: assignedTo || null,
        targetDate
      };
      await axios.post('/api/qms/capa', body, config);
      showNotification('CAPA Logged successfully!', 'success');
      setShowModal(false);

      // Reset form
      setSource('');
      setDescription('');
      setRootCause('');
      setCorrectiveAction('');
      setPreventiveAction('');
      setAssignedTo('');
      setTargetDate('');

      refresh();
    } catch {
      showNotification('Failed to submit CAPA', 'error');
    }
  };

  const handleStatusChange = async (id, status) => {
    try {
      const config = getAuthConfig();
      await axios.put(`/api/qms/capa/${id}`, { status }, config);
      showNotification(`CAPA set to ${status}`, 'success');
      refresh();
    } catch {
      showNotification('Failed to update status', 'error');
    }
  };

  const selected = capaMetrics.find(([, label]) => label === params.get('status'));
  const matching = selected ? capas.filter(row => row.metrics[selected[0]]) : capas;
  const colors = { total: 'text-slate-800', open: 'text-amber-700', inProgress: 'text-blue-700', overdue: 'text-rose-700', closed: 'text-teal-700' };

  return (
    <DashboardLayout title="CAPA Management">
      <div className="space-y-8 pb-20">
        
        {/* Header Actions */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
           <div className="flex items-center gap-4">
              <div className="p-4 bg-primary text-white rounded-2xl shadow-xl">
                 <ClipboardList className="w-8 h-8 text-teal-400" />
              </div>
              <div>
                 <h2 className="text-2xl font-semibold text-slate-800 tracking-tight normal-case">CAPA Register</h2>
                 <p className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal mt-1">Corrective & Preventive Action • Root Cause Investigation • Effectiveness Verification</p>
              </div>
           </div>

           <Permit action="add"><button
             onClick={() => setShowModal(true)}
             className="w-full md:w-auto flex items-center justify-center gap-2 px-6 py-3.5 bg-primary hover:bg-primary text-white rounded-2xl text-[12px] font-semibold normal-case tracking-normal transition-all active:scale-95 shadow-lg"
           >
             <Plus className="w-4 h-4" />
             Log New CAPA
           </button></Permit>
        </div>

        <nav aria-label="Filter CAPAs" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {[[ 'total', 'All CAPAs', ClipboardList ], ...capaMetrics].map(([key, label, Icon]) => {
            const count = key === 'total' ? capas.length : capas.filter(row => row.metrics[key]).length;
            return <Link key={key} to={capaList(key === 'total' ? '' : label)} aria-current={(selected?.[0] || 'total') === key ? 'page' : undefined}
              className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm hover:border-teal-600 aria-[current=page]:ring-2 aria-[current=page]:ring-teal-600">
              <span className="block text-sm font-semibold text-slate-700">{label}</span>
              <span className={'flex justify-between items-center text-2xl font-semibold mt-2 ' + colors[key]}>
                {loading ? '…' : failed ? '—' : count}{createElement(Icon, {size: 22, 'aria-hidden': true})}
              </span>
            </Link>;
          })}
        </nav>
        <div className="flex items-center justify-between flex-wrap gap-3">
          <h3 className="font-semibold">CAPA inventory · {selected?.[1] || 'All statuses'}{!loading && !failed && ' (' + matching.length + ')'}</h3>
          {selected && <Link className="text-sm text-teal-800 underline" to={capaList()}>Clear filter</Link>}
        </div>
        {loading ? (
          <div className="flex justify-center items-center h-64">
            <Loader2 className="w-8 h-8 animate-spin text-slate-800 font-semibold" />
          </div>
        ) : failed ? (
          <p role="alert">Could not load CAPAs. <button onClick={refresh}>Retry</button></p>
        ) : matching.length === 0 ? (
          <div className="bg-white border border-slate-100 rounded-2xl p-12 text-center text-slate-800 font-semibold">
            {selected ? 'No CAPAs match this filter.' : 'No CAPAs logged yet.'}
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-6">
              {matching.map((capa) => (
                <div key={capa._id} className="bg-white rounded-2xl border border-slate-100 p-8 shadow-sm flex flex-col justify-between hover:shadow-md transition-shadow relative overflow-hidden">
                  
                  {/* Status Bar Top */}
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 border-b border-slate-100 pb-4">
                    <div className="flex items-center gap-3">
                      <span className="text-[13px] font-semibold text-teal-600 bg-teal-50 px-3 py-1.5 rounded-lg normal-case tracking-normal">{capa.capaId}</span>
                      <span className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal">Source: {capa.source}</span>
                    </div>
                    
                    <div className="flex flex-wrap items-center gap-4">
                      {capa.targetDate && (
                        <div className="flex items-center gap-1.5 text-[12px] font-semibold text-slate-800 normal-case tracking-normal bg-slate-50 px-3 py-1.5 rounded-lg">
                          <Calendar className="w-3.5 h-3.5" />
                          Target: {new Date(capa.targetDate).toLocaleDateString('en-GB', { timeZone: 'Asia/Dubai', dateStyle: 'medium' })}
                        </div>
                      )}
                      {capa.metrics.overdue && <StatusBadge value="Overdue" />}
                      <StatusBadge value={capa.status} />
                    </div>
                  </div>

                  {/* CAPA Description and Root Cause */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
                    <div className="lg:col-span-2 space-y-4">
                      <div>
                        <h4 className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal mb-1">Issue Description</h4>
                        <p className="text-sm font-semibold text-slate-800 leading-relaxed">{capa.description}</p>
                      </div>
                      <div className="p-4 bg-slate-50 rounded-2xl">
                        <h4 className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal mb-1">Root Cause Analysis (RCA)</h4>
                        <p className="text-[13px] font-semibold text-slate-800 leading-relaxed">{capa.rootCause}</p>
                      </div>
                    </div>
                    
                    <div className="bg-slate-50/50 p-6 rounded-2xl border border-slate-100 flex flex-col justify-between">
                      <div>
                        <h4 className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal mb-3">Ownership</h4>
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 bg-primary text-white rounded-xl flex items-center justify-center font-semibold text-[13px]">
                            {capa.assignedTo?.employeeName?.substring(0, 2).toUpperCase() || 'Q'}
                          </div>
                          <div>
                            <span className="block text-[12px] font-semibold text-slate-800 normal-case">Assigned Actionee</span>
                            <span className="text-[13px] font-semibold text-slate-800 normal-case tracking-tight">{capa.assignedTo?.employeeName || 'Quality Team'}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Actions (Corrective vs Preventive) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-50/30 p-6 rounded-2xl border border-slate-100">
                    <div className="space-y-2 border-r border-slate-100 pr-4">
                      <span className="text-[12px] font-semibold text-teal-600 normal-case tracking-normal block">Corrective Actions (Immediate Remediation)</span>
                      <p className="text-[13px] font-semibold text-slate-800 leading-relaxed">{capa.correctiveAction}</p>
                    </div>
                    <div className="space-y-2 pl-2">
                      <span className="text-[12px] font-semibold text-indigo-600 normal-case tracking-normal block">Preventive Actions (Systemic Prevention)</span>
                      <p className="text-[13px] font-semibold text-slate-800 leading-relaxed">{capa.preventiveAction}</p>
                    </div>
                  </div>

                  {/* Footer Actions */}
                  {isManager && capa.status === 'Open' && (
                    <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-100">
                      <Permit action="submit"><button
                        onClick={() => handleStatusChange(capa._id, 'Under Review')}
                        className="px-6 py-3.5 bg-primary hover:bg-primary text-white rounded-xl text-[12px] font-semibold normal-case tracking-normal transition-all"
                      >
                        Submit for Verification
                      </button></Permit>
                    </div>
                  )}

                  {isManager && capa.status === 'Under Review' && (
                    <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-100">
                      <Permit action="verify"><button
                        onClick={() => handleStatusChange(capa._id, 'Closed')}
                        className="px-6 py-3.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-[12px] font-semibold normal-case tracking-normal transition-all flex items-center gap-2"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        Verify & Close CAPA
                      </button></Permit>
                    </div>
                  )}

                </div>
              ))}
            </div>
          </div>
        )}

        {/* Log Modal */}
        {showModal && (
          <div className="fixed inset-0 bg-white/60 backdrop-blur-sm z-[999] flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl p-8 md:p-10 max-w-2xl w-full border border-slate-100 shadow-2xl overflow-y-auto max-h-[90vh]">
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h3 className="text-xl font-semibold text-slate-800 normal-case tracking-tight">Log CAPA Plan</h3>
                  <p className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal mt-1">Submit root cause details and action plans</p>
                </div>
                <button 
                  onClick={() => setShowModal(false)}
                  className="p-3 bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold hover:text-slate-800 rounded-full transition-all"
                >
                  <XCircle className="w-6 h-6" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal block">Linked Source / Trigger</label>
                    <input 
                      type="text" 
                      required
                      value={source}
                      onChange={(e) => setSource(e.target.value)}
                      placeholder="e.g. Deviation DEV-8821 or Audit finding"
                      className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-slate-900 text-[13px] font-semibold"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal block">Assign Actionee</label>
                      <UserSelect aria-label="Action owner" value={assignedTo} onChange={event => setAssignedTo(event.target.value)} className="w-full p-4 rounded-xl border border-slate-200 text-sm bg-white" />
                    </div>

                    <div className="space-y-2">
                      <label className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal block">Target Closure Date</label>
                      <input 
                        type="date" 
                        required
                        value={targetDate}
                        onChange={(e) => setTargetDate(e.target.value)}
                        className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-slate-900 text-[13px] font-semibold"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal block">Incident / Finding Description</label>
                  <textarea 
                    rows="2"
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Provide description of the deviation, audit breach, or failure..."
                    className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-slate-900 text-[13px] font-semibold"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal block">Root Cause Analysis (RCA)</label>
                  <textarea 
                    rows="2"
                    required
                    value={rootCause}
                    onChange={(e) => setRootCause(e.target.value)}
                    placeholder="Describe Root Cause (e.g. Using the 5 Whys methodology)..."
                    className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-slate-900 text-[13px] font-semibold"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal block">Corrective Actions (Immediate fix)</label>
                    <textarea 
                      rows="3"
                      required
                      value={correctiveAction}
                      onChange={(e) => setCorrectiveAction(e.target.value)}
                      placeholder="What corrective actions are taken immediately to resolve the current issue?"
                      className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-slate-900 text-[13px] font-semibold"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal block">Preventive Actions (Systemic prevention)</label>
                    <textarea 
                      rows="3"
                      required
                      value={preventiveAction}
                      onChange={(e) => setPreventiveAction(e.target.value)}
                      placeholder="What changes/controls are added to prevent recurrence of this issue?"
                      className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-slate-900 text-[13px] font-semibold"
                    />
                  </div>
                </div>

                <div className="flex gap-4 pt-4 justify-end">
                  <button 
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-6 py-3.5 bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold rounded-xl text-[12px] normal-case tracking-normal transition-all"
                  >
                    Cancel
                  </button>
                  <Permit action="add"><button
                    type="submit"
                    className="px-8 py-3.5 bg-primary hover:bg-primary text-white rounded-xl text-[12px] font-semibold normal-case tracking-normal transition-all active:scale-95 shadow-xl shadow-slate-200"
                  >
                    Submit CAPA Plan
                  </button></Permit>
                </div>
              </form>
            </div>
          </div>
        )}

      </div>
    </DashboardLayout>
  );
};

export default CapaManagement;
