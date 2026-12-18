import { StatusBadge, RiskBadge } from '../Indicators';
import Table from '../Table.jsx';
import React from 'react';
import { Eye, User } from 'lucide-react';

const ComplaintTable = ({ complaints, onView }) => {


  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
      <Table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-slate-100 bg-slate-50/50">
            <th className="p-6 text-[12px] font-semibold text-slate-800 normal-case tracking-normal">Reference</th>
            <th className="p-6 text-[12px] font-semibold text-slate-800 normal-case tracking-normal">Patient / MRN</th>
            <th className="p-6 text-[12px] font-semibold text-slate-800 normal-case tracking-normal">Category</th>
            <th className="p-6 text-[12px] font-semibold text-slate-800 normal-case tracking-normal">Severity</th>
            <th className="p-6 text-[12px] font-semibold text-slate-800 normal-case tracking-normal">Status</th>
            <th className="p-6 text-[12px] font-semibold text-slate-800 normal-case tracking-normal">Actions</th>
          </tr>
        </thead>
        <tbody>
          {complaints?.map((item) => (
            <tr key={item._id} className="border-b border-slate-50 hover:bg-slate-50 transition-colors group">
              <td className="p-6">
                 <span className="text-[13px] font-semibold text-slate-800 normal-case tracking-tight">{item.complaintRef}</span>
                 <p className="text-[12px] font-semibold text-slate-800 normal-case mt-0.5">{new Date(item.dateReceived).toLocaleDateString()}</p>
              </td>
              <td className="p-6">
                 <div className="flex flex-col">
                    <span className="text-[13px] font-semibold text-slate-800">{item.patientName}</span>
                    <span className="text-[12px] font-semibold text-slate-800 normal-case tracking-tighter">MRN: {item.patientMRN || 'N/A'}</span>
                 </div>
              </td>
              <td className="p-6">
                 <span className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal">{item.category?.replace('-', ' ')}</span>
              </td>
              <td className="p-6">
                 <div className="flex items-center gap-2">
                    <RiskBadge value={item.severity} />
                 </div>
              </td>
              <td className="p-6">
                 <StatusBadge value={item.status} />
              </td>
              <td className="p-6">
                 <button 
                   onClick={() => onView(item._id)}
                   className="p-2 bg-slate-100 text-slate-800 font-semibold hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-all"
                 >
                   <Eye className="w-4 h-4" />
                 </button>
              </td>
            </tr>
          ))}
          {(!complaints || complaints.length === 0) && (
            <tr>
              <td colSpan="6" className="p-20 text-center text-[12px] font-semibold text-slate-800 normal-case tracking-normal">
                No complaint records found.
              </td>
            </tr>
          )}
        </tbody>
      </Table>
    </div>
  );
};

export default ComplaintTable;
