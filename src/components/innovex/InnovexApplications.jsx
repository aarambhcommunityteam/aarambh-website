import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, LoaderCircle, MapPinned } from 'lucide-react';

const apiUrl = '/api/innovex';
const fields = {
  startup: [
    ['businessName', 'Startup / company name', 'text', true], ['founderName', 'Founder / contact name', 'text', true],
    ['email', 'Email address', 'email', true], ['phone', 'Phone number', 'tel', true], ['website', 'Website / product link', 'url', false],
    ['industry', 'Industry', 'text', true], ['productStage', 'Product stage', 'select', true, ['Idea', 'Prototype', 'MVP', 'Launched / early traction', 'Other']],
    ['businessAddress', 'Business address', 'textarea', true], ['teamSize', 'Team size', 'select', true, ['1–2', '3–5', '6–10', '11 or more']], ['productDescription', 'Product and what you are building', 'textarea', true],
    ['equipment', 'Equipment you will bring', 'textarea', false], ['electricity', 'Electricity required?', 'select', true, ['No', 'Yes']],
  ],
  food: [
    ['businessName', 'Business / brand name', 'text', true], ['contactName', 'Owner / contact name', 'text', true],
    ['email', 'Email address', 'email', true], ['phone', 'Phone number', 'tel', true], ['businessAddress', 'Business address', 'textarea', true], ['menu', 'Food and menu details', 'textarea', true],
    ['equipment', 'Cooking / serving equipment', 'textarea', true], ['electricity', 'Electricity required?', 'select', true, ['No', 'Yes']],
    ['foodSafety', 'Food safety / licence details', 'text', false],
  ],
  visitor: [
    ['name', 'Full name', 'text', true], ['email', 'Email address', 'email', true], ['phone', 'Phone number', 'tel', true],
    ['organisation', 'College / organisation', 'text', false], ['visitorCategory', 'Visitor category', 'select', true, ['Student', 'Founder', 'Professional', 'Investor', 'Other']],
  ],
  sponsor: [
    ['organisation', 'Organisation name', 'text', true], ['contactName', 'Contact person', 'text', true],
    ['email', 'Work email', 'email', true], ['phone', 'Phone number', 'tel', true],
    ['interest', 'Sponsorship interest', 'textarea', true], ['contribution', 'Proposed contribution / support', 'text', false],
  ],
};
const titles = { startup: 'Startup stall application', food: 'Food stall application', visitor: 'Free visitor registration', sponsor: 'Sponsorship enquiry' };
const prices = { startup: '₹6,000 · two days', food: '₹4,000 · two days', visitor: 'Free', sponsor: 'Enquiry only' };
const createSubmissionKey = () => globalThis.crypto?.randomUUID?.() || 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => { const random = Math.random() * 16 | 0; return (char === 'x' ? random : (random & 3 | 8)).toString(16); });

function Field({ field, value, onChange, disabled }) {
  const [name, label, type, required, options] = field;
  const id = `ix-${name}`;
  return <label className={`ix-form-field ${type === 'textarea' ? 'ix-form-wide' : ''}`} htmlFor={id}>
    <span>{label}{required && <b aria-hidden="true"> *</b>}</span>
    {type === 'textarea' ? <textarea id={id} name={name} value={value} onChange={onChange} required={required} maxLength={2400} rows="4" disabled={disabled} /> :
      type === 'select' ? <select id={id} name={name} value={value} onChange={onChange} required={required} disabled={disabled}><option value="">Select an option</option>{options.map(option => <option key={option}>{option}</option>)}</select> :
        <input id={id} name={name} type={type} value={value} onChange={onChange} required={required} maxLength={240} disabled={disabled} autoComplete={name.toLowerCase().includes('email') ? 'email' : name.toLowerCase().includes('phone') ? 'tel' : 'on'} />}
  </label>;
}

function StallMap({ kind, value, onChange }) {
  const [stalls, setStalls] = useState([]);
  const [mapError, setMapError] = useState('');
  useEffect(() => {
    let active = true;
    fetch(`${apiUrl}?resource=stalls`, { headers: { Accept: 'application/json' } })
      .then(async response => { const data = await response.json(); if (!response.ok) throw new Error(data.message || ''); return data.stalls || []; })
      .then(data => { if (active) setStalls(data); })
      .catch(() => { if (active) setMapError('Live availability will appear after the Innovex database migration is installed.'); });
    return () => { active = false; };
  }, []);
  const statusOf = id => stalls.find(item => item.stall_number === id)?.availability_status || 'unknown';
  const isUnavailable = state => state !== 'available';
  const seats = prefix => Array.from({ length: prefix === 'F' ? 10 : 30 }, (_, i) => `${prefix}${String(i + 1).padStart(2, '0')}`);
  return <fieldset className="ix-stall-picker"><legend><MapPinned size={17} /> Select a {kind} stall <small>(allocation is pending organiser review)</small></legend>
    <div className="ix-map" role="group" aria-label="Conceptual VBIT ground stall map">
      <div className="ix-map-side ix-map-food"><strong>FOOD STALLS · LEFT</strong><div>{seats('F').map(id => <button type="button" key={id} className={`ix-stall ${statusOf(id)} ${kind !== 'food' || isUnavailable(statusOf(id)) ? 'disabled' : ''} ${value === id ? 'selected' : ''}`} aria-pressed={value === id} aria-label={`${id}, ${statusOf(id)}`} disabled={kind !== 'food' || isUnavailable(statusOf(id))} onClick={() => onChange(id)}>{id}</button>)}</div></div>
      <div className="ix-map-center"><span>VBIT GROUND</span><strong>CENTRAL<br />DINING AREA</strong><span>ENTRY / MAIN AISLE</span></div>
      <div className="ix-map-side ix-map-startup"><strong>STARTUP STALLS · RIGHT</strong><div>{seats('S').map(id => <button type="button" key={id} className={`ix-stall ${statusOf(id)} ${kind !== 'startup' || isUnavailable(statusOf(id)) ? 'disabled' : ''} ${value === id ? 'selected' : ''}`} aria-pressed={value === id} aria-label={`${id}, ${statusOf(id)}`} disabled={kind !== 'startup' || isUnavailable(statusOf(id))} onClick={() => onChange(id)}>{id}</button>)}</div></div>
    </div>
    <div className="ix-map-legend"><span><i className="available" />Available</span><span><i className="pending" />Pending review</span><span><i className="booked" />Booked</span></div>
    {mapError && <small className="ix-map-notice">{mapError}</small>}{!value && <small className="ix-map-notice">Choose one {kind} stall to continue.</small>}
  </fieldset>;
}

function ApplicationForm({ kind }) {
  const [values, setValues] = useState({});
  const [stall, setStall] = useState('');
  const [startedAt] = useState(() => Date.now());
  const [submissionKey, setSubmissionKey] = useState(createSubmissionKey);
  const [status, setStatus] = useState({ state: 'idle', message: '' });
  const onChange = event => setValues(current => ({ ...current, [event.target.name]: event.target.value }));
  const onSubmit = async event => {
    event.preventDefault();
    if (status.state === 'sending') return;
    if (['startup', 'food'].includes(kind) && !stall) { setStatus({ state: 'error', message: 'Please choose an available stall first.' }); return; }
    setStatus({ state: 'sending', message: '' });
    try {
      const response = await fetch(apiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ kind, ...values, ...(stall ? { stallNumber: stall } : {}), companySite: '', startedAt, submissionKey }) });
      const result = await response.json();
      if (!response.ok || !result.success) {
        if (result.code === 'idempotency_mismatch') setSubmissionKey(createSubmissionKey());
        throw new Error(result.message || 'Submission failed. Please try again.');
      }
      setStatus({ state: 'success', message: `Application received. Your reference is ${result.reference}. The team will contact you after review.` });
      setValues({}); setStall(''); setSubmissionKey(createSubmissionKey());
    } catch (error) { setStatus({ state: 'error', message: error.message || 'We could not submit this yet. Your answers are saved here; please retry.' }); }
  };
  return <section className="ix-application-card" id={`apply-${kind}`} aria-labelledby={`apply-title-${kind}`}>
    <div className="ix-application-heading"><p className="ix-overline">{prices[kind]}</p><h3 id={`apply-title-${kind}`}>{titles[kind]}</h3></div>
    {status.state === 'success' ? <div className="ix-form-success" role="status"><CheckCircle2 /><p>{status.message}</p></div> : <form onSubmit={onSubmit}>
      <div className="ix-honeypot" aria-hidden="true"><label htmlFor={`ix-site-${kind}`}>Leave this field empty</label><input id={`ix-site-${kind}`} name="companySite" tabIndex="-1" autoComplete="off" /></div>
      {['startup', 'food'].includes(kind) && <StallMap kind={kind} value={stall} onChange={setStall} />}
      <div className="ix-form-grid">{fields[kind].map(field => <Field key={field[0]} field={field} value={values[field[0]] || ''} onChange={onChange} disabled={status.state === 'sending'} />)}</div>
      <label className="ix-consent"><input type="checkbox" required disabled={status.state === 'sending'} /> I agree that AARAMBH may contact me about this {kind === 'visitor' ? 'registration' : 'application'}.</label>
      {status.message && <p className="ix-form-error" role="alert">{status.message}</p>}
      <button className="ix-button ix-button-primary" type="submit" disabled={status.state === 'sending'}>{status.state === 'sending' ? <><LoaderCircle className="ix-spinner" size={18} /> Sending…</> : <>Submit {kind === 'visitor' ? 'registration' : kind === 'sponsor' ? 'enquiry' : 'application'} <ArrowRight size={17} /></>}</button>
      {['startup', 'food'].includes(kind) && <p className="ix-form-disclaimer">Submitting an application does not confirm a stall. Bookings require review, payment verification and explicit organiser confirmation.</p>}
    </form>}
  </section>;
}

export default function InnovexApplications() {
  return <section className="ix-applications ix-section" id="applications"><div className="ix-section-label"><span>04</span><span>TAKE PART</span></div><div className="ix-exhibit-heading"><div><p className="ix-overline">APPLICATIONS &amp; REGISTRATION</p><h2>Find your place<br />at <em>Innovex.</em></h2></div><p>Apply to exhibit, register for free visitor entry, or enquire about sponsorship. Every submission receives a reference and is reviewed by the AARAMBH team.</p></div>
    <nav className="ix-application-nav" aria-label="Innovex application forms">{Object.keys(fields).map(kind => <a key={kind} href={`#apply-${kind}`}>{titles[kind]} <ArrowRight size={14} /></a>)}</nav>
    <div className="ix-application-grid">{Object.keys(fields).map(kind => <ApplicationForm kind={kind} key={kind} />)}</div>
  </section>;
}
