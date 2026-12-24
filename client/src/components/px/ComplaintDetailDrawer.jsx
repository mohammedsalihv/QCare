import Permit from '../Permit';
import React, { useState } from 'react';
import { X, User, Calendar, MessageSquare, ShieldAlert, CheckCircle2, Plus, Clock } from 'lucide-react';

const ComplaintDetailDrawer = ({ complaint, isOpen, onClose, onAcknowledge, onResolve, onEscalate, onAddAction }) => {
  const [actionNote, setActionNote] = useState('');

  if (!isOpen || !complaint) return null;

  return (
    <div className="fixed inset-0 z-[100] flex justify-end">
      <div className="absolute inset-0 bg-white/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-2xl bg-white shadow-2xl animate-in slide-in-from-right duration-300 flex flex-col h-full">
        
        {/* Header */}
        <div className="p-8 border-b border-slate-100 flex items-center justify-between">
           <div className="flex items-center gap-4">
              <div className="p-3 bg-slate-100 text-slate-800 rounded-2xl">
                 <MessageSquare className="w-6 h-6" />
              </div>
              <div>
                 <h3 className="text-lg font-semibold text-slate-800 normal-case tracking-tight">{complaint.complaintRef}</h3>
                 <p className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal">{complaint.category} • {complaint.severity} severity</p>
              </div>
           </div>
           <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-xl transition-all">
              <X className="w-6 h-6 text-slate-800 font-semibold" />
           </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-10 space-y-10">
           {/* Summary Section */}
           <section className="space-y-4">
              <h4 className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal">Complaint Details</h4>
              <div className="p-6 bg-slate-50 rounded-2xl border border-slate-100 ">
                 <p className="text-sm font-semibold text-slate-800 leading-relaxed">{complaint.description}</p>
                 <div className="mt-6 pt-6 border-t border-slate-100 grid grid-cols-2 gap-4">
                    <div className="flex items-center gap-2 text-[12px] font-semibold text-slate-800 normal-case">
                       <User className="w-4 h-4" /> {complaint.patientName} (MRN: {complaint.patientMRN})
                    </div>
                    <div className="flex items-center gap-2 text-[12px] font-semibold text-slate-800 normal-case">
                       <Calendar className="w-4 h-4" /> Received: {new Date(complaint.dateReceived).toLocaleDateString()}
                    </div>
                 </div>
              </div>
           </section>

           {/* Actions Timeline */}
           <section className="space-y-6">
              <h4 className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal">Investigation Timeline</h4>
              <div className="space-y-4 relative before:absolute before:left-3.5 before:top-4 before:bottom-4 before:w-0.5 before:bg-slate-100 ">
                 {complaint.actionsTaken?.map((action, idx) => (
                   <div key={idx} className="relative pl-10">
                      <div className="absolute left-0 top-1 w-7 h-7 bg-white rounded-full border-2 border-slate-100 flex items-center justify-center">
                         <div className="w-2 h-2 rounded-full bg-primary" />
                      </div>
                      <div className="p-4 bg-white rounded-2xl border border-slate-50 ">
                         <p className="text-[13px] font-semibold text-slate-800">{action.action}</p>
                         <p className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal mt-1">
                            {action.takenBy?.employeeName} • {new Date(action.takenAt).toLocaleString()}
                         </p>
                      </div>
                   </div>
                 ))}
                 
                 {/* Add Action Form */}
                 <div className="relative pl-10">
                    <div className="absolute left-0 top-1 w-7 h-7 bg-slate-100 rounded-full border-2 border-blue-100 flex items-center justify-center">
                       <Plus className="w-4 h-4 text-slate-800" />
                    </div>
                    <div className="flex gap-2">
                       <input 
                         type="text" 
                         value={actionNote}
                         onChange={(e) => setActionNote(e.target.value)}
                         placeholder="Log investigation action..."
                         className="flex-1 px-4 py-2 text-[13px] bg-slate-50 rounded-xl border border-slate-100 outline-none focus:border-[#040404]"
                       />
                       <Permit action="edit"><button
                         onClick={() => { onAddAction(actionNote); setActionNote(''); }}
                         className="px-4 py-2 bg-primary text-white text-[12px] font-semibold normal-case tracking-normal rounded-xl"
                       >
                         Post
                       </button></Permit>
                    </div>
                 </div>
              </div>
           </section>
        </div>

        {/* Footer Actions */}
        <div className="p-8 border-t border-slate-100 bg-slate-50/50 ">
           <div className="flex gap-3">
              {complaint.status === 'open' && (
                <Permit action="acknowledge"><button
                  onClick={onAcknowledge}
                  className="flex-1 py-4 bg-primary text-white text-[12px] font-semibold normal-case tracking-normal rounded-2xl shadow-lg shadow-[#040404]/20 hover:bg-primary transition-all"
                >
                  Acknowledge
                </button></Permit>
              )}
              {['acknowledged', 'investigating'].includes(complaint.status) && (
                <Permit action="resolve"><button
                  onClick={onResolve}
                  className="flex-1 py-4 bg-emerald-600 text-white text-[12px] font-semibold normal-case tracking-normal rounded-2xl shadow-lg shadow-emerald-200 hover:bg-emerald-700 transition-all"
                >
                  Mark Resolved
                </button></Permit>
              )}
              {!complaint.escalatedToDOH && (
                <Permit action="escalate"><button
                  onClick={onEscalate}
                  className="px-8 py-4 bg-rose-100 text-rose-600 text-[12px] font-semibold normal-case tracking-normal rounded-2xl hover:bg-rose-200 transition-all"
                >
                  Escalate to DOH
                </button></Permit>
              )}
           </div>
        </div>
      </div>
    </div>
  );
};

export default ComplaintDetailDrawer;
