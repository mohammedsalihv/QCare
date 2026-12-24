import Permit from '../components/Permit';
import { StatusBadge, PriorityBadge } from '../components/Indicators';
import Select from '../components/Select.jsx';
import { createElement, useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { changeMetrics, changeList } from '../utils/changeMetrics';
import { getAuthConfig } from '../utils/authConfig';
import axios from 'axios';
import DashboardLayout from '../components/DashboardLayout';
import { useNotification } from '../components/NotificationContext';
import { 
  Settings, 
  Plus, 
  FileText, 
  XCircle,
  Loader2,
} from 'lucide-react';

const ChangeManagement = () => {
  const { showNotification } = useNotification();
  const [changeRequests, setChangeRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [rejectId, setRejectId] = useState(null), [rejectionReason, setRejectionReason] = useState('');
  const [showModal, setShowModal] = useState(false);
  
  // Form State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [reason, setReason] = useState('');
  const [department, setDepartment] = useState('');
  const [priority, setPriority] = useState('Medium');
  const [clinicalImpact, setClinicalImpact] = useState('');
  const [operationalImpact, setOperationalImpact] = useState('');
  const [financialImpact, setFinancialImpact] = useState('');
  
  const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
  const isApprover = ['Quality', 'SuperAdmin', 'QualityManager', 'admin'].includes(userInfo.role);

  const [params] = useSearchParams();
  const [revision, setRevision] = useState(0);
  const [failed, setFailed] = useState(false);
  const refresh = () => { setLoading(true); setRevision(value => value + 1); };
  useEffect(() => {
    const controller = new AbortController();
    axios.get('/api/qms/change-requests', { ...getAuthConfig(), signal: controller.signal })
      .then(({ data }) => { setChangeRequests(data); setFailed(false); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [revision]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const config = getAuthConfig();
      const body = {
        title,
        description,
        reason,
        department,
        priority,
        impactAssessment: {
          clinical: clinicalImpact,
          operational: operationalImpact,
          financial: financialImpact
        }
      };
      await axios.post('/api/qms/change-requests', body, config);
      showNotification('Change Request submitted successfully!', 'success');
      setShowModal(false);
      
      // Reset form
      setTitle('');
      setDescription('');
      setReason('');
      setDepartment('');
      setPriority('Medium');
      setClinicalImpact('');
      setOperationalImpact('');
      setFinancialImpact('');
      
      refresh();
    } catch (error) {
      showNotification(error.response?.data?.message || 'Submission failed', 'error');
    }
  };

  const handleStatusChange = async (id, status, reason = '') => {
    if (status === 'Rejected' && !reason.trim()) return;
    try {
      const config = getAuthConfig();
      await axios.put(`/api/qms/change-requests/${id}`, { status, rejectionReason: reason }, config);
      setRejectId(null); setRejectionReason(''); showNotification(`Change Request set to ${status}`, 'success');
      refresh();
    } catch (error) {
      showNotification(error.response?.data?.message || 'Failed to update status', 'error');
    }
  };

  const selected = changeMetrics.find(([, label]) => label === params.get('status'))?.[1];
  const matching = selected ? changeRequests.filter(row => row.status === selected) : changeRequests;
  const colors = { total: 'text-slate-800', pending: 'text-amber-700', approved: 'text-teal-700', rejected: 'text-rose-700', implemented: 'text-indigo-700' };

  return (
    <DashboardLayout title="Change Management & MOC">
      <div className="space-y-8 pb-20">
        
        {/* Header Actions */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
           <div className="flex items-center gap-4">
              <div className="p-4 bg-primary text-white rounded-2xl shadow-xl">
                 <Settings className="w-8 h-8 animate-spin-slow" style={{ animationDuration: '8s' }} />
              </div>
              <div>
                 <h2 className="text-2xl font-semibold text-slate-800 tracking-tight normal-case">Management of Change (MOC)</h2>
                 <p className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal mt-1">Impact Assessment • Clinical Approvals • Audit Readiness</p>
              </div>
           </div>

           <Permit action="add"><button
             onClick={() => setShowModal(true)}
             className="w-full md:w-auto flex items-center justify-center gap-2 px-6 py-3.5 bg-primary hover:bg-primary text-white rounded-2xl text-[12px] font-semibold normal-case tracking-normal transition-all active:scale-95 shadow-lg"
           >
             <Plus className="w-4 h-4" />
             Initiate MOC Request
           </button></Permit>
        </div>

        <nav aria-label="Filter change requests" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {[[ 'total', 'All requests', FileText ], ...changeMetrics].map(([key, label, Icon]) => {
            const status = key === 'total' ? undefined : label;
            const count = status ? changeRequests.filter(row => row.status === status).length : changeRequests.length;
            return <Link key={key} to={changeList(status)} aria-current={selected === status ? 'page' : undefined}
              className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm hover:border-teal-600 aria-[current=page]:ring-2 aria-[current=page]:ring-teal-600">
              <span className="block text-sm font-semibold text-slate-700">{label}</span>
              <span className={'flex justify-between items-center text-2xl font-semibold mt-2 ' + colors[key]}>
                {loading ? '…' : failed ? '—' : count}{createElement(Icon, {size: 22, 'aria-hidden': true})}
              </span>
            </Link>;
          })}
        </nav>
        <div className="flex items-center justify-between flex-wrap gap-3">
          <h3 className="font-semibold">Change requests · {selected || 'All statuses'}{!loading && !failed && ' (' + matching.length + ')'}</h3>
          {selected && <Link className="text-sm text-teal-800 underline" to={changeList()}>Clear status</Link>}
        </div>
        {loading ? (
          <div className="flex justify-center items-center h-64">
            <Loader2 className="w-8 h-8 animate-spin text-slate-800 font-semibold" />
          </div>
        ) : failed ? (
          <p role="alert">Could not load change requests. <button onClick={refresh}>Retry</button></p>
        ) : matching.length === 0 ? (
          <div className="bg-white border border-slate-100 rounded-2xl p-12 text-center text-slate-800 font-semibold">
            {selected ? 'No requests match this status.' : 'No change requests logged yet.'}
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {matching.map((req) => (
                <div key={req._id} className="bg-white rounded-2xl border border-slate-100 p-8 shadow-sm flex flex-col justify-between hover:shadow-md transition-shadow relative overflow-hidden">
                  
                  {/* Top Header */}
                  <div>
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <span className="text-[12px] font-semibold text-teal-600 bg-teal-50 px-3 py-1.5 rounded-lg normal-case tracking-normal">{req.changeId}</span>
                        <PriorityBadge value={req.priority} />
                      </div>
                      <StatusBadge value={req.status} />
                    </div>

                    <h4 className="text-lg font-semibold text-slate-800 normal-case tracking-tight mb-2">{req.title}</h4>
                    <p className="text-slate-800 font-semibold text-[13px] font-medium mb-4 leading-relaxed">{req.description}</p>
                    
                    <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl mb-4 text-[12px] font-semibold normal-case tracking-normal text-slate-800">
                      <div>
                        <span className="block text-slate-800 font-semibold text-[12px]">Department</span>
                        <span className="text-slate-800 font-semibold">{req.department}</span>
                      </div>
                      <div>
                        <span className="block text-slate-800 font-semibold text-[12px]">Requested By</span>
                        <span className="text-slate-800 font-semibold">{req.requestedBy?.employeeName || 'System'}</span>
                      </div>
                    </div>

                    {/* Impact Assessment Expandable Block */}
                    <div className="border-t border-slate-100 pt-4 mt-4 space-y-2">
                      <span className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal block">Impact Assessment</span>
                      <div className="grid grid-cols-3 gap-2 text-[12px] font-semibold text-slate-800">
                        <div className="bg-slate-50/50 p-2.5 rounded-lg">
                          <span className="text-[12px] font-semibold text-slate-800 block normal-case mb-1">Clinical</span>
                          {req.impactAssessment?.clinical || 'N/A'}
                        </div>
                        <div className="bg-slate-50/50 p-2.5 rounded-lg">
                          <span className="text-[12px] font-semibold text-slate-800 block normal-case mb-1">Operational</span>
                          {req.impactAssessment?.operational || 'N/A'}
                        </div>
                        <div className="bg-slate-50/50 p-2.5 rounded-lg">
                          <span className="text-[12px] font-semibold text-slate-800 block normal-case mb-1">Financial</span>
                          {req.impactAssessment?.financial || 'N/A'}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Actions footer */}
                  {req.status === 'Rejected' && req.rejectionReason && (
                    <p className="mt-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-900 break-words">
                      <strong>Rejection reason</strong> · {req.rejectionReason}
                    </p>
                  )}
                  {isApprover && req.status === 'Pending Approval' && rejectId === req._id && (
                    <Permit action="reject">
                      <form className="mt-4 space-y-3" onSubmit={event => {
                        event.preventDefault();
                        handleStatusChange(req._id, 'Rejected', rejectionReason.trim());
                      }}>
                        <label className="block text-sm font-semibold">Rejection reason
                          <textarea className="block w-full rounded-xl border border-slate-300 p-3 mt-1" rows={3} required
                            value={rejectionReason} onChange={event => setRejectionReason(event.target.value)} />
                        </label>
                        <div className="flex gap-3">
                          <button type="button" onClick={() => { setRejectId(null); setRejectionReason(''); }}>Cancel</button>
                          <button type="submit" disabled={!rejectionReason.trim()} className="rounded-xl bg-rose-700 text-white px-4 py-2 disabled:opacity-50">Confirm rejection</button>
                        </div>
                      </form>
                    </Permit>
                  )}
                  {isApprover && req.status === 'Pending Approval' && rejectId !== req._id && (
                    <div className="flex gap-3 mt-6 pt-4 border-t border-slate-100">
                      <Permit action="accept"><button
                        onClick={() => handleStatusChange(req._id, 'Approved')}
                        className="flex-1 py-3.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-[12px] font-semibold normal-case tracking-normal transition-all"
                      >
                        Approve Request
                      </button></Permit>
                      <Permit action="reject"><button
                        onClick={() => { setRejectionReason(''); setRejectId(req._id); }}
                        className="flex-1 py-3.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl text-[12px] font-semibold normal-case tracking-normal transition-all"
                      >
                        Reject
                      </button></Permit>
                    </div>
                  )}

                  {req.status === 'Approved' && isApprover && (
                    <div className="mt-6 pt-4 border-t border-slate-100">
                      <Permit action="edit"><button
                        onClick={() => handleStatusChange(req._id, 'Implemented')}
                        className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-[12px] font-semibold normal-case tracking-normal transition-all"
                      >
                        Mark as Fully Implemented
                      </button></Permit>
                    </div>
                  )}

                </div>
              ))}
            </div>
          </div>
        )}

        {/* Initiate Modal */}
        {showModal && (
          <div className="fixed inset-0 bg-white/60 backdrop-blur-sm z-[999] flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl p-8 md:p-10 max-w-2xl w-full border border-slate-100 shadow-2xl overflow-y-auto max-h-[90vh]">
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h3 className="text-xl font-semibold text-slate-800 normal-case tracking-tight">Initiate Change Request (MOC)</h3>
                  <p className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal mt-1">Provide detailed risk and impact evaluations</p>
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
                    <label className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal block">Change Request Title</label>
                    <input 
                      type="text" 
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Upgrade Vaccine Storage Fridge"
                      className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-slate-900 text-[13px] font-semibold"
                    />
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal block">Department</label>
                      <input 
                        type="text" 
                        required
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        placeholder="Pharmacy"
                        className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-slate-900 text-[13px] font-semibold"
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <label className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal block">Priority</label>
                      <Select 
                        value={priority}
                        onChange={(e) => setPriority(e.target.value)}
                        className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-slate-900 text-[13px] font-semibold bg-white"
                      >
                        <option value="Low">Low</option>
                        <option value="Medium">Medium</option>
                        <option value="High">High</option>
                        <option value="Critical">Critical</option>
                      </Select>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal block">Detailed Scope & Description</label>
                  <textarea 
                    rows="3"
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe exactly what changes are being proposed..."
                    className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-slate-900 text-[13px] font-semibold"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal block">Reason for Change / Justification</label>
                  <textarea 
                    rows="2"
                    required
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Why is this change necessary? Mention risk mitigation benefits."
                    className="w-full p-4 rounded-xl border border-slate-200 focus:outline-none focus:border-slate-900 text-[13px] font-semibold"
                  />
                </div>

                {/* Impact Assessment */}
                <div className="bg-slate-50 p-6 rounded-2xl space-y-4">
                  <span className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal block border-b border-slate-200 pb-2">Risk & Impact Assessment</span>
                  
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <label className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal block">Clinical Impact / Patient Safety</label>
                      <input 
                        type="text"
                        required
                        value={clinicalImpact}
                        onChange={(e) => setClinicalImpact(e.target.value)}
                        placeholder="e.g. Reduces dosing verification delay by 15%."
                        className="w-full p-3 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-slate-900 text-[13px] font-medium"
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <label className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal block">Operational Impact / Staff training</label>
                      <input 
                        type="text"
                        required
                        value={operationalImpact}
                        onChange={(e) => setOperationalImpact(e.target.value)}
                        placeholder="e.g. Requires a 30-min briefing for night shift nurses."
                        className="w-full p-3 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-slate-900 text-[13px] font-medium"
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal block">Financial Impact / Budget</label>
                      <input 
                        type="text"
                        required
                        value={financialImpact}
                        onChange={(e) => setFinancialImpact(e.target.value)}
                        placeholder="e.g. Covered fully under standard facility support agreement."
                        className="w-full p-3 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-slate-900 text-[13px] font-medium"
                      />
                    </div>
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
                    Submit Request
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

export default ChangeManagement;
