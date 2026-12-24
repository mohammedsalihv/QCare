import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import Table from '../Table';
import ListToolbar from '../ListToolbar';
import Pagination from '../Pagination';
import useServerList from '../../hooks/useServerList';
import { getAuthConfig } from '../../utils/authConfig';

const views = {
  staff: ['All staff', 'totalStaff'],
  compliant: ['Compliant staff', 'compliantCount'],
  expiring: ['Training expiring in the next 30 days', 'expiringSoon'],
};

function Summary({ filter }) {
  const [total, setTotal] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    axios.get('/api/training/dashboard', { ...getAuthConfig(), signal: controller.signal })
      .then(({ data }) => setTotal(data[views[filter][1]]))
      .catch(() => { if (!controller.signal.aborted) setTotal('Unavailable'); });
    return () => controller.abort();
  }, [filter]);
  return <div className="p-6"><strong className="text-3xl">{total ?? '…'}</strong>
    <p>Your role can view the summary. Individual records require access to the organization matrix.</p>
  </div>;
}

function ResultsTable({ filter }) {
  const list = useServerList('/api/training/dashboard/list?view=' + filter);
  const renewals = filter === 'expiring';
  const sorts = renewals ? [{ value: 'name', label: 'Expiry date' }, { value: 'title', label: 'Training' }]
    : [{ value: 'name', label: 'Name' }, { value: 'department', label: 'Department' }];
  return <>
    <ListToolbar list={list} sorts={sorts} statuses={false} searchLabel={renewals ? 'Search training title' : 'Search staff name, ID or department'} />
    {list.error ? <p role="alert" className="p-5">{list.error} <button onClick={list.refresh}>Retry</button></p> :
      list.loading ? <p role="status" className="p-5">Loading results…</p> : <>
        <div className="overflow-x-auto"><Table className="w-full text-left">
          <thead><tr><th>Employee ID</th><th>Staff member</th>{renewals ? <><th>Training</th><th>Expiry date (UAE)</th></> : <th>Department</th>}</tr></thead>
          <tbody>{list.items.map(row => {
            const person = renewals ? row.staffId : row;
            return <tr key={row._id}><td>{person?.employeeId || '—'}</td><td>{person?.employeeName || '—'}</td>
              {renewals ? <><td>{row.trainingTitle}</td><td>{new Date(row.expiryDate).toLocaleDateString('en-GB', { timeZone: 'Asia/Dubai', dateStyle: 'medium' })}</td></> : <td>{person.department}</td>}
            </tr>;
          })}
          {!list.total && <tr><td colSpan={renewals ? 4 : 3}>No matching records.</td></tr>}
          </tbody>
        </Table></div>
        <Pagination totalRecords={list.total} currentPage={list.page} recordsPerPage={list.limit} onPageChange={page => list.change({ page })} />
      </>}
  </>;
}

export default function TrainingResults({ filter, canViewStaff }) {
  return <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
    <div className="p-5 space-y-3">
      <h2 className="text-xl font-semibold">{views[filter][0]}</h2>
      {filter === 'compliant' && <p>Dashboard compliance counts staff with no expired passed training records. Staff with no records are included.</p>}
      <nav aria-label="Training results" className="flex flex-wrap gap-4">
        {Object.entries(views).map(([key, [label]]) => <Link key={key} to={'?view=' + key} aria-current={key === filter ? 'page' : undefined}
          className={key === filter ? 'font-semibold text-teal-800 underline underline-offset-4' : 'text-slate-600'}>{label}</Link>)}
      </nav>
    </div>
    {canViewStaff ? <ResultsTable filter={filter} /> : <Summary filter={filter} />}
  </section>;
}
