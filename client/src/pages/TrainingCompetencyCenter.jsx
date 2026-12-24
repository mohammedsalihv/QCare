import Permit from '../components/Permit';
import ModuleAuditLink from '../components/ModuleAuditLink';
import { getAuthConfig } from '../utils/authConfig';
import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import TrainingResults from '../components/training/TrainingResults';
import axios from 'axios';
import DashboardLayout from '../components/DashboardLayout';
import TrainingDashboard from '../components/training/TrainingDashboard';
import StaffComplianceView from '../components/training/StaffComplianceView';
import ComplianceMatrix from '../components/training/ComplianceMatrix';
import { useNotification } from '../components/NotificationContext';
import { 
  GraduationCap, 
  LayoutDashboard, 
  Grid3X3, 
  Plus, 
  FileSpreadsheet,
  Award
} from 'lucide-react';

const TrainingCompetencyCenter = () => {
  const { showNotification } = useNotification();
  const [params, setParams] = useSearchParams();
  const [section, setView] = useState('dashboard');
  const filter = params.get('view');
  const results = ['expiring', 'compliant', 'staff'].includes(filter);
  const view = results ? 'results' : section;
  const [stats, setStats] = useState(null);
  const [records, setRecords] = useState([]);
  const [competencies, setCompetencies] = useState([]);
  const [staff, setStaff] = useState([]);
  const [compliance, setCompliance] = useState([]);
  const [loading, setLoading] = useState(true);

  const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');

  useEffect(() => {
    if (results) return;
    const controller = new AbortController();
    const config = { ...getAuthConfig(), signal: controller.signal };
    Promise.all([
      axios.get('/api/training/dashboard', config),
      axios.get('/api/training/records', config),
      axios.get('/api/training/framework', config),
      axios.get('/api/users/directory', config),
      axios.get('/api/training/staff/' + userInfo._id + '/compliance', config)
    ]).then(([summary, entries, framework, directory, personal]) => {
      if (controller.signal.aborted) return;
      setStats(summary.data);
      setRecords(entries.data);
      setCompetencies(framework.data);
      setStaff(directory.data);
      setCompliance(personal.data);
    }).catch(error => {
      if (!controller.signal.aborted) showNotification(error.response?.data?.message || error.message, 'error');
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [results, showNotification, userInfo._id]);

  const handleExport = async () => {
    try {

      const response = await axios.get('/api/training/export/excel', {
        ...getAuthConfig(),
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'TrainingRegister.xlsx');
      document.body.appendChild(link);
      link.click();
    } catch {
      showNotification('Export failed', 'error');
    }
  };

  const navItems = [
    { id: 'dashboard', label: 'Compliance Dashboard', icon: LayoutDashboard },
    { id: 'personal', label: 'My Competencies', icon: Award },
    { id: 'matrix', label: 'Organization Matrix', icon: Grid3X3, roles: ['QualityManager', 'SuperAdmin', 'QualityOfficer'] },
  ];

  const filteredNav = navItems.filter(item => !item.roles || item.roles.includes(userInfo.role));

  return (
    <DashboardLayout title="Staff Competency & Training">
      <div className="space-y-8 pb-20">
        {/* Header Section */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
           <div className="flex items-center gap-4">
              <div className="p-4 bg-emerald-600 text-white rounded-2xl shadow-xl shadow-emerald-200 ">
                 <GraduationCap className="w-8 h-8" />
              </div>
              <div>
                 <h2 className="text-2xl font-semibold text-slate-800 tracking-tight normal-case">DOH Competency Framework</h2>
                 <p className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal mt-1">Skill Verification • Regulatory Compliance • CPD Tracking</p>
              </div>
           </div>

           <div className="flex gap-3 w-full md:w-auto">
              <Permit action="download"><button
                onClick={handleExport}
                className="flex-1 md:flex-none flex items-center justify-center gap-2 px-6 py-3 bg-white text-slate-800 font-semibold rounded-2xl border border-slate-200 text-[12px] normal-case tracking-normal hover:bg-slate-50 transition-all shadow-sm"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                Export Register
              </button></Permit>
              <Permit action="records"><button className="flex-1 md:flex-none flex items-center justify-center gap-2 px-6 py-3 bg-primary text-white rounded-2xl text-[12px] font-semibold normal-case tracking-normal shadow-xl shadow-slate-200 hover:bg-primary transition-all active:scale-95">
                <Plus className="w-4 h-4" />
                Log Training
              </button></Permit>
           </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex bg-white p-2 rounded-2xl border border-slate-100 shadow-sm w-fit max-w-full flex-wrap">
           {filteredNav.map((item) => (
             <button
               key={item.id}
               onClick={() => { if (results) setParams({}, { replace: true }); setView(item.id); }}
               className={`flex items-center gap-3 px-8 py-3 rounded-2xl text-[12px] font-semibold normal-case tracking-normal transition-all ${
                 view === item.id ? 'bg-primary text-white shadow-lg' : 'text-slate-800 font-semibold hover:text-slate-800 hover:bg-slate-50'
               }`}
             >
               <item.icon className="w-4 h-4" />
               {item.label}
             </button>
           ))}
           <ModuleAuditLink className="px-6 py-3 rounded-2xl text-slate-800 hover:bg-slate-50" />
        </div>

        {results ? <TrainingResults key={filter} filter={filter} canViewStaff={filteredNav.some(item => item.id === 'matrix')} /> : loading ? (
          <div className="flex justify-center items-center h-64">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-600"></div>
          </div>
        ) : (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            {view === 'dashboard' && <TrainingDashboard stats={stats} />}
            {view === 'personal' && <StaffComplianceView compliance={compliance} />}
            {view === 'matrix' && <ComplianceMatrix staff={staff} competencies={competencies} records={records} />}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default TrainingCompetencyCenter;
