import Permit from '../components/Permit';
import { RequiredMark } from '../components/Indicators';
import useServerList from '../hooks/useServerList';
import ListToolbar from '../components/ListToolbar';
import UserSelect from '../components/UserSelect';
import Table from '../components/Table.jsx';
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import DashboardLayout from '../components/DashboardLayout';
import Pagination from '../components/Pagination';
import Dropdown from '../components/Dropdown';
import { getAuthConfig } from '../utils/authConfig';
import { useNotification } from '../components/NotificationContext';
import { 
  Plus, 
  Search, 
  ChevronRight,
  Building2,
  FileEdit,
  Trash2,
  MapPin,
  X,
  ArrowUpRight
} from 'lucide-react';

const createDepartmentCode = () => 'DEPT-' + Array.from(crypto.getRandomValues(new Uint32Array(4)), value => value.toString(16).padStart(8, '0')).join('');

const DepartmentMaster = () => {
  const list = useServerList('/api/departments');
  const { items: currentRecords, loading, refresh: fetchDepartments } = list;
  const [locations, setLocations] = useState([]);


  const [showModal, setShowModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [currentDept, setCurrentDept] = useState(null);



  const { showNotification, confirm } = useNotification();
  const isAdmin = ['admin', 'superadmin'].includes(JSON.parse(localStorage.getItem('userInfo') || '{}').role?.toLowerCase());

  const [formData, setFormData] = useState({
    name: '',
    code: '',
    head: '', headUser: '',
    location: ''
  });

  useEffect(() => {
    if (!showModal) return;
    const controller = new AbortController();
    axios.get('/api/locations', { ...getAuthConfig(), signal: controller.signal }).then(({ data }) => {
      setLocations(data.map(location => ({ label: location.name, value: location.name })));
    }).catch(error => {
      if (!controller.signal.aborted) showNotification(error.response?.data?.message || 'Could not load locations.', 'error');
    });
    return () => controller.abort();
  }, [showModal, showNotification]);

  const handleInputChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const resetForm = () => {
    setFormData({
      name: '',
      code: createDepartmentCode(),
      head: '', headUser: '',
      location: ''
    });
    setIsEditing(false);
    setCurrentDept(null);
  };

  const handleAddClick = () => {
    resetForm();
    setShowModal(true);
  };

  const handleEditClick = (dept) => {
    setCurrentDept(dept);
    setFormData({
      name: dept.name,
      code: dept.code,
      head: dept.head, headUser: dept.headUser || '',
      location: dept.location
    });
    setIsEditing(true);
    setShowModal(true);
  };

  const handleDeleteClick = (id) => {
    confirm({
      title: 'Delete Department',
      message: 'Are you sure you want to remove this department from the system? This may affect personnel mapping.',
      type: 'danger',
      onConfirm: async () => {
        try {
          await axios.delete(`/api/departments/${id}`, getAuthConfig());
          showNotification('Department removed successfully', 'success');
          fetchDepartments();
        } catch (err) {
          showNotification(err.response?.data?.message || 'Error deleting department', 'error');
        }
      }
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.headUser) {
      showNotification('Please select an In-Charge (Head)', 'error');
      return;
    }
    if (!formData.location) {
      showNotification('Please select a Location / Floor', 'error');
      return;
    }
    try {
       if (isEditing) {
         await axios.put(`/api/departments/${currentDept._id}`, formData, getAuthConfig());
         showNotification('Department updated successfully', 'success');
       } else {
         await axios.post('/api/departments', formData, getAuthConfig());
         showNotification('New department established successfully', 'success');
       }
       setShowModal(false);
       fetchDepartments();
     } catch (err) {
       showNotification(err.response?.data?.message || 'Error saving department', 'error');
     }
   };

  return (
    <DashboardLayout>
      <div className="flex flex-col gap-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[12px] font-semibold text-slate-800 normal-case tracking-normal mb-1">
              <span>Home</span>
              <ChevronRight className="w-2.5 h-2.5" />
              <span className="text-[#b59662]">Administration</span>
              <ChevronRight className="w-2.5 h-2.5" />
              <span className="text-[#b59662]">Department Master</span>
            </div>
            <h1 className="text-2xl font-semibold text-slate-800 tracking-tight">Department Master</h1>
          </div>
          
          {isAdmin && (
            <Permit action="add"><button
              onClick={handleAddClick}
              className="flex items-center justify-between gap-4 px-6 py-4 bg-primary hover:bg-primary text-white rounded-md font-semibold transition-all shadow-lg active:scale-95 group text-sm"
            >
               <div className="flex items-center gap-3">
                  <Plus className="w-5 h-5 text-[#b59662]" />
                  <span>Add New Department</span>
               </div>
               <ArrowUpRight className="w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </button></Permit>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <ListToolbar list={list} searchLabel="Search department, head or location" sorts={[{value:'name',label:'Department'}, {value:'head',label:'Head'}, {value:'location',label:'Location'}, {value:'updatedAt',label:'Last updated'}]} />
          {list.error && <p role="alert" className="p-4 text-red-700">{list.error}</p>}
          <div className="overflow-x-auto">
            <Table className="w-full text-left border-collapse table-fixed min-w-[700px]">
              <thead>
                <tr className="bg-slate-100/50">
                  <th className="w-16 px-3 py-4">S/N</th><th className="w-1/4 px-7 py-5 text-[12px] font-semibold text-slate-800 tracking-normal border-b-2 border-slate-200">Department Name</th>
                  <th className="px-6 py-5 text-[12px] font-semibold text-slate-800 tracking-normal border-b-2 border-slate-200">Head of Department</th>
                  <th className="px-6 py-5 text-[12px] font-semibold text-slate-800 tracking-normal border-b-2 border-slate-200">Location</th>
                  <th className="w-36 px-6 py-5 text-[12px] font-semibold text-slate-800 tracking-normal border-b-2 border-slate-200 text-right pr-8">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!loading && !list.error && currentRecords.map((dept, index) => (
                  <tr key={dept._id} className="hover:bg-slate-50/20 transition-colors group">
                    <td className="px-3 py-4">{(list.page - 1) * list.limit + index + 1}</td><td className="px-7 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center font-medium text-slate-800 text-[12px]">
                          <Building2 className="w-4 h-4 text-[#b59662]" />
                        </div>
                        <span className="text-[13px] font-medium text-slate-800 leading-snug">{dept.name}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                       <div className="flex items-center gap-2">
                          <span className="text-[13px] font-medium text-slate-800">{dept.head}</span>
                       </div>
                    </td>
                    <td className="px-6 py-4">
                       <div className="flex items-center gap-2">
                          <MapPin className="w-3.5 h-3.5 text-slate-800" />
                          <span className="text-sm font-medium text-slate-800 tracking-tight">{dept.location}</span>
                       </div>
                    </td>
                    <td className="px-6 py-4 text-right pr-8">
                       <div className="flex items-center justify-end gap-2.5">
                          {isAdmin ? (
                            <>
                              <Permit action="edit"><button
                                onClick={() => handleEditClick(dept)}
                                className="w-9 h-9 rounded-md border border-slate-200 bg-white text-slate-600 flex items-center justify-center hover:border-slate-800 hover:text-slate-800 transition-all duration-300 active:scale-95 shadow-sm"
                              >
                                 <FileEdit className="w-4 h-4" />
                              </button></Permit>
                              <Permit action="delete"><button
                                onClick={() => handleDeleteClick(dept._id)}
                                className="w-9 h-9 rounded-md border border-slate-200 bg-white text-rose-500 flex items-center justify-center hover:bg-rose-50 hover:border-rose-200 transition-all duration-300 active:scale-95 shadow-sm"
                              >
                                 <Trash2 className="w-4 h-4" />
                              </button></Permit>
                            </>
                          ) : (
                            <span className="text-[12px] text-slate-450 font-semibold normal-case tracking-normal">View Only</span>
                          )}
                       </div>
                    </td>
                  </tr>
                ))}
                {(loading || currentRecords.length === 0) && (
                  <tr>
                    <td colSpan="5" className="px-6 py-20 text-center">
                      <div className="flex flex-col items-center justify-center gap-3 opacity-30">
                        <Search className="w-10 h-10" />
                        <span className="text-[13px] font-semibold normal-case tracking-normal">{loading ? 'Loading departments…' : 'No departments found matching your criteria'}</span>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </Table>
          </div>
          
          <Pagination 
            totalRecords={list.total}
            recordsPerPage={list.limit}
            currentPage={list.page}
            onPageChange={page => list.change({ page })}
          />
        </div>

        {/* Modal */}
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-white/40 backdrop-blur-md" onClick={() => setShowModal(false)}></div>
            <div className="bg-white rounded-2xl shadow-2xl relative w-full max-w-2xl overflow-hidden animate-in zoom-in-95 duration-300">
              <div className="p-8 border-b border-slate-100 flex items-center justify-between bg-white relative">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-[#b59662] to-transparent opacity-20"></div>
                <div className="flex items-center gap-4">
                   <div className="w-14 h-14 rounded-2xl bg-[#b59662]/5 flex items-center justify-center border border-[#b59662]/10 shadow-inner">
                      <Building2 className="w-7 h-7 text-[#b59662]" />
                   </div>
                   <div>
                      <h3 className="text-xl font-semibold text-slate-800 tracking-tight">
                        {isEditing ? 'Modify Department' : 'Configure New Dept'}
                      </h3>
                      <p className="text-[13px] text-slate-800 font-semibold font-medium tracking-tight">Establish structural units for CMC Holding</p>
                   </div>
                </div>
                <button onClick={() => setShowModal(false)} className="w-10 h-10 rounded-xl hover:bg-slate-50 flex items-center justify-center text-slate-800 font-semibold hover:text-slate-800 transition-all border border-slate-100 shadow-sm active:scale-95">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-8 pb-12 space-y-8 bg-white">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal ml-1">Department Name</label>
                    <div className="relative group">
                       <Building2 className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-800 font-semibold group-focus-within:text-[#b59662] transition-colors" />
                       <input name="name" value={formData.name} onChange={handleInputChange} required placeholder="e.g. Clinical Quality" className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-100 rounded-xl outline-none focus:bg-white focus:border-[#b59662] transition-all text-[13px] font-semibold text-slate-800" />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal ml-1"><span className="qc-field-caption">In-Charge (Head) <RequiredMark /></span></label>
                    <UserSelect aria-label="Department head" name="headUser" value={formData.headUser} selectedLabel={formData.head} onChange={e => setFormData({ ...formData, headUser: e.target.value, head: e.target.value ? e.target.selectedOptions[0].text : '' })} placeholder="Select department head" required className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm" />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[12px] font-semibold text-slate-800 normal-case tracking-normal ml-1"><span className="qc-field-caption">Location / Floor <RequiredMark /></span></label>
                    <Dropdown
                      options={locations}
                      value={formData.location}
                      onSelect={(val) => setFormData({ ...formData, location: val })}
                      placeholder="Select Location"
                      searchable
                      fullWidth
                    />
                  </div>
                </div>

                <div className="flex gap-4 pt-4 border-t border-slate-100">
                   <button type="button" onClick={() => setShowModal(false)} className="flex-1 py-3 text-[12px] font-semibold text-slate-800 hover:bg-slate-50 hover:text-slate-800 rounded-xl transition-all border border-slate-200 normal-case tracking-normal active:scale-95">
                     Discard
                   </button>
                   <Permit action={isEditing ? 'edit' : 'add'}><button type="submit" className="flex-[2] py-3 bg-primary text-white text-sm font-semibold rounded-md shadow-lg shadow-none hover:bg-primary transition-all active:scale-[0.98]">
                     {isEditing ? 'Update Structural Unit' : 'Establish Department'}
                   </button></Permit>
                </div>
              </form>
            </div>
          </div>
        )}

          {/* Footer / branding removed */}
      </div>
    </DashboardLayout>
  );
};

export default DepartmentMaster;
