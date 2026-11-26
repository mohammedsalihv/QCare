import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { getAuthConfig } from '../utils/authConfig';
import { useNotification } from './NotificationContext';
import './approvalSignatures.css';

export default function SignatureProfile() {
  const canvas = useRef(null), drawing = useRef(false);
  const [saved, setSaved] = useState(null), [draft, setDraft] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const { confirm } = useNotification();
  useEffect(() => { const controller = new AbortController(); axios.get('/api/users/profile/signature', { ...getAuthConfig(), signal: controller.signal }).then(({ data }) => setSaved(data.signature)).catch(() => { if (!controller.signal.aborted) setError('Unable to load your signature.'); }); return () => controller.abort(); }, []);
  const clear = () => { const context = canvas.current.getContext('2d'); context.clearRect(0, 0, 600, 200); setDraft(''); };
  const point = event => { const rect = canvas.current.getBoundingClientRect(); return [(event.clientX - rect.left) * 600 / rect.width, (event.clientY - rect.top) * 200 / rect.height]; };
  const finish = () => { if (drawing.current) { drawing.current = false; setDraft(canvas.current.toDataURL('image/png')); } };
  const upload = async event => {
    const file = event.target.files?.[0]; event.target.value = ''; if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 2 * 1024 * 1024) { setError('Choose a PNG or JPEG image up to 2 MB.'); return; }
    const url = URL.createObjectURL(file);
    try { const image = new Image(); image.src = url; await image.decode(); clear(); const scale = Math.min(580 / image.width, 180 / image.height); canvas.current.getContext('2d').drawImage(image, (600 - image.width * scale) / 2, (200 - image.height * scale) / 2, image.width * scale, image.height * scale); setDraft(canvas.current.toDataURL('image/png')); setError(''); } catch { setError('Unable to read this signature image.'); } finally { URL.revokeObjectURL(url); }
  };
  const save = async () => { setBusy(true); setError(''); try { const { data } = await axios.put('/api/users/profile/signature', { image: draft }, getAuthConfig()); setSaved(data.signature); clear(); } catch (e) { setError(e.response?.data?.message || 'Unable to save signature.'); } finally { setBusy(false); } };
  const remove = () => confirm({ title: 'Remove profile signature?', message: 'Future approvals will not include an image. Signatures on previous approvals will remain unchanged.', type: 'warning', onConfirm: async () => { setBusy(true); try { await axios.delete('/api/users/profile/signature', getAuthConfig()); setSaved(null); } catch { setError('Unable to remove signature.'); } finally { setBusy(false); } } });
  return <section className="signature-profile"><h4>My signature</h4><p>Draw or upload your own signature. It will accompany your future approval decisions.</p>
    {saved?.image && <div><img src={saved.image} alt="Saved profile signature" /><p>Saved {new Date(saved.updatedAt).toLocaleDateString('en-GB')}</p></div>}
    {error && <p role="alert">{error}</p>}
    <fieldset disabled={busy}><canvas ref={canvas} width={600} height={200} aria-label="Draw your signature, or use the upload option below" onPointerDown={event => { if (busy) return; event.preventDefault(); canvas.current.setPointerCapture(event.pointerId); drawing.current = true; const c = canvas.current.getContext('2d'); c.strokeStyle = '#17364d'; c.lineWidth = 2.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(...point(event)); }} onPointerMove={event => { if (drawing.current) { const c = canvas.current.getContext('2d'); c.lineTo(...point(event)); c.stroke(); } }} onPointerUp={finish} onPointerCancel={finish} />
      <label>Upload signature (PNG or JPG)<input type="file" accept="image/png,image/jpeg" onChange={upload} /></label>
      <div className="signature-controls"><button type="button" onClick={clear}>Clear drawing</button><button type="button" onClick={save} disabled={!draft || busy}>{busy ? 'Saving…' : 'Save my signature'}</button>{saved && <button type="button" onClick={remove}>Remove saved signature</button>}</div>
    </fieldset><small>Changing this signature does not change previously signed approvals.</small>
  </section>;
}
