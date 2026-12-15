import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, LoaderCircle, MapPinned, ZoomIn, ZoomOut, RotateCcw, Store, Utensils, ArrowUpRight } from 'lucide-react';
import { getEmailDeliveryView, submitInnovexApplication } from './submission.mjs';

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
const fieldHelp = {
  businessName: 'Use the name visitors will see on your stall.',
  email: 'We’ll send your application reference and updates here.',
  phone: 'Include your country code if you are outside India.',
  website: 'A product or company link helps the review team understand your work.',
  electricity: 'Share your setup needs so the team can confirm feasibility.',
  equipment: 'List large appliances or equipment you plan to bring.',
  foodSafety: 'If available, include your FSSAI or other food safety details.',
  organisation: 'Optional. Add your college, company, or community.',
  contribution: 'Optional. Share the type or approximate value of support.',
};
const contactFields = {
  startup: ['businessName','founderName','email','phone','website'],
  food: ['businessName','contactName','email','phone'],
  visitor: ['name','email','phone'],
  sponsor: ['organisation','contactName','email','phone'],
};

function Field({ field, value, onChange, disabled, kind, wizardStep }) {
  const [name, label, type, required, options] = field;
  const id = `ix-${kind}-${name}`;
  return <label className={`ix-form-field ${type === 'textarea' ? 'ix-form-wide' : ''}`} htmlFor={id} data-wizard-step={wizardStep}>
    <span>{label}{required && <b aria-hidden="true"> *</b>}</span>
    {type === 'textarea' ? <textarea id={id} name={name} value={value} onChange={onChange} required={required} maxLength={2400} rows="4" disabled={disabled} aria-describedby={fieldHelp[name] ? `${id}-help` : undefined} /> :
      type === 'select' ? <select id={id} name={name} value={value} onChange={onChange} required={required} disabled={disabled}><option value="">Select an option</option>{options.map(option => <option key={option}>{option}</option>)}</select> :
        <input id={id} name={name} type={type} value={value} onChange={onChange} required={required} maxLength={240} disabled={disabled} autoComplete={name.toLowerCase().includes('email') ? 'email' : name.toLowerCase().includes('phone') ? 'tel' : 'on'} aria-describedby={fieldHelp[name] ? `${id}-help` : undefined} />}
    {fieldHelp[name] && <small id={`${id}-help`}>{fieldHelp[name]}</small>}
  </label>;
}

function ExhibitionMap({ stalls, loading, mapError, startupStall, foodStall, onSelectStartup, onSelectFood }) {
  const [zoom, setZoom] = useState(1);
  const [activeZone, setActiveZone] = useState('startup');
  const selectedId = activeZone === 'startup' ? startupStall : foodStall;
  const statusOf = id => stalls.find(item => item.stall_number === id)?.availability_status || 'unknown';
  const seats = prefix => Array.from({ length: prefix === 'F' ? 10 : 30 }, (_, i) => prefix + String(i + 1).padStart(2, '0'));
  const renderStalls = (prefix, onSelect) => seats(prefix).map(id => {
    const state = statusOf(id);
    const selected = (prefix === 'S' ? startupStall : foodStall) === id;
    const disabled = loading || Boolean(mapError) || state !== 'available';
    return <button type="button" key={id} className={'ix-stall ' + state + (selected ? ' selected' : '')} aria-pressed={selected} aria-label={id + ', ' + (loading ? 'loading availability' : mapError ? 'availability unavailable' : state)} disabled={disabled} onClick={() => { setActiveZone(prefix === 'S' ? 'startup' : 'food'); onSelect(id); }}>{id}</button>;
  });
  const state = selectedId ? statusOf(selectedId) : null;
  return <section className="ix-floorplan" aria-labelledby="ix-floorplan-title" id="floorplan">
    <div className="ix-floorplan-top"><div><p className="ix-overline">THE EXHIBITION FLOOR</p><h3 id="ix-floorplan-title">Choose your <em>corner.</em></h3><p>Explore the ground layout and select an available space. All allocations remain subject to organiser review.</p></div><div className="ix-map-controls" aria-label="Map zoom controls"><button type="button" aria-label="Zoom out" disabled={zoom <= .85} onClick={() => setZoom(current => Math.max(.85, +(current - .1).toFixed(2)))}><ZoomOut size={17}/></button><output>{Math.round(zoom * 100)}%</output><button type="button" aria-label="Zoom in" disabled={zoom >= 1.2} onClick={() => setZoom(current => Math.min(1.2, +(current + .1).toFixed(2)))}><ZoomIn size={17}/></button><button type="button" aria-label="Reset map zoom" onClick={() => setZoom(1)}><RotateCcw size={15}/></button></div></div>
    <div className="ix-map-layout"><div className="ix-map-panel">
      <div className="ix-map-state" role="status" aria-live="polite"><span className={'ix-live-dot' + (loading ? ' is-loading' : mapError || !stalls.length ? ' is-error' : '')}/>{loading ? 'Loading live availability' : mapError ? 'Availability unavailable' : 'Live stall availability'}<span className="ix-map-state-note">Select a zone to see details</span></div>
      <div className="ix-map-scroll" tabIndex="0" aria-label="Scrollable exhibition floor map"><div className="ix-map-stage" style={{ '--map-zoom': zoom }} aria-busy={loading}>
        <div className="ix-map-side ix-map-food"><strong><Utensils size={14}/> FOOD ZONE <small>10 SPACES · LEFT</small></strong><div className="ix-map-food-grid">{renderStalls('F', onSelectFood)}</div></div>
        <div className="ix-map-center"><span className="ix-map-entry">MAIN ENTRY</span><div className="ix-dining-icon"><Utensils size={23}/></div><strong>CENTRAL<br/>DINING</strong><span>MEET · EAT · CONNECT</span><i/></div>
        <div className="ix-map-side ix-map-startup"><strong><Store size={14}/> STARTUP ZONE <small>30 SPACES · RIGHT</small></strong><div className="ix-map-startup-grid">{renderStalls('S', onSelectStartup)}</div></div>
        <div className="ix-map-aisle" aria-hidden="true"><span>THE INNOVATION WALK</span></div>
      </div></div>
      <div className="ix-map-legend"><span><i className="available"/>Available</span><span><i className="pending"/>Temporarily held</span><span><i className="booked"/>Booked</span><span><i className="unknown"/>Status unavailable</span></div>
      {mapError && <p className="ix-map-error" role="status">{mapError}</p>}<p className="ix-map-touch-hint">On a phone? Swipe across the map to explore each zone.</p>
    </div><aside className="ix-stall-detail" aria-live="polite"><span className="ix-detail-index">SPACE DETAILS · 01</span>{selectedId ? <><div className={'ix-detail-symbol ' + activeZone} aria-hidden="true">{activeZone === 'startup' ? <Store/> : <Utensils/>}</div><p className="ix-overline">{activeZone === 'startup' ? 'STARTUP EXHIBITION' : 'FOOD EXHIBITION'}</p><h4>{selectedId}</h4><p className="ix-detail-price">{activeZone === 'startup' ? '₹6,000 · two days' : '₹4,000 · two days'}</p><span className={'ix-status-pill ' + state}>{state === 'pending' ? 'Temporarily held' : state === 'unknown' ? 'Status unavailable' : state}</span><p className="ix-detail-copy">{state === 'available' ? 'This space is currently available. Select it to carry it into the matching application form.' : 'This space cannot be selected right now. Availability comes from the live Innovex stall register.'}</p>{state === 'available' && <a className="ix-text-link" href={'#apply-' + activeZone}>Continue to application <ArrowRight size={16}/></a>}</> : <><div className="ix-detail-empty"><MapPinned size={25}/></div><h4>Find your space</h4><p className="ix-detail-copy">Choose an available stall on the map to see its zone, fee and status.</p></>}</aside></div>
  </section>;
}

function ApplicationForm({ kind, stall, onMapLink }) {
  const [values, setValues] = useState({});
  const [wizardStep, setWizardStep] = useState(1);
  const [startedAt] = useState(() => Date.now());
  const [submissionKey, setSubmissionKey] = useState(createSubmissionKey);
  const [status, setStatus] = useState({ state: 'idle', message: '' });
  const [receipt, setReceipt] = useState(null);
  const [consent, setConsent] = useState(false);
  const onChange = event => setValues(current => ({ ...current, [event.target.name]: event.target.value }));
  const goToDetails = event => {
    event.preventDefault();
    if ((kind === 'startup' || kind === 'food') && !stall) { setStatus({ state: 'error', message: 'Choose an available stall on the exhibition map before continuing.' }); document.getElementById('floorplan')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const form = event.currentTarget.form || event.currentTarget.closest('form') || event.currentTarget;
    const invalid = [...form.querySelectorAll('[data-wizard-step="1"] input, [data-wizard-step="1"] select, [data-wizard-step="1"] textarea')].find(input => !input.checkValidity());
    if (invalid) { invalid.reportValidity(); return; }
    setStatus({ state: 'idle', message: '' }); setWizardStep(2);
  };
  const submit = async () => {
    if (status.state === 'sending') return;
    if (!receipt && ['startup', 'food'].includes(kind) && !stall) { setStatus({ state: 'error', message: 'Please choose an available stall on the exhibition map first.' }); return; }
    setStatus({ state: 'sending', message: '' });
    try {
      const result = await submitInnovexApplication({ kind, ...values, ...(stall ? { stallNumber: stall } : {}), companySite: '', startedAt, submissionKey });
      setReceipt(result);
      if (getEmailDeliveryView(result).complete) {
        setStatus({ state: 'success', message: `Your submission is saved as ${result.reference}. Both emails were accepted by the email provider.` });
        setValues({}); setConsent(false); setSubmissionKey(createSubmissionKey());
      } else {
        setStatus({ state: 'partial', message: `Your submission is saved as ${result.reference}. Email delivery is not complete yet.` });
      }
    } catch (error) {
      if (error.code === 'idempotency_mismatch') setSubmissionKey(createSubmissionKey());
      setStatus({ state: 'error', message: error.message || 'We could not submit this yet. Your answers are saved here; please retry.' });
    }
  };
  const onSubmit = event => { event.preventDefault(); if (wizardStep === 1) { goToDetails(event); return; } void submit(); };
  const isLocked = Boolean(receipt);
  const delivery = receipt?.emailDelivery;
  const deliveryView = receipt && getEmailDeliveryView(receipt);
  const requiredFields = fields[kind].filter(field => field[3]);
  const hasStallRequirement = kind === 'startup' || kind === 'food';
  const completedFields = requiredFields.filter(([name]) => String(values[name] || '').trim()).length + Number(hasStallRequirement && Boolean(stall)) + Number(consent);
  const progress = Math.round(completedFields / (requiredFields.length + Number(hasStallRequirement) + 1) * 100);
  const retryDelay = delivery?.messages && Object.values(delivery.messages).reduce((max,item)=>Math.max(max,item.retryAfterSeconds||0),0);
  const deliverySummary = delivery && <ul className="ix-email-delivery-status">
    <li>Team notification: <strong>{delivery.messages?.organizer?.status || 'unknown'}</strong></li>
    <li>Applicant acknowledgement: <strong>{delivery.messages?.applicant?.status || 'unknown'}</strong></li>
  </ul>;
  return <section className="ix-application-card" id={`apply-${kind}`} aria-labelledby={`apply-title-${kind}`}>
    <div className="ix-application-heading"><p className="ix-overline">{prices[kind]}</p><h3 id={`apply-title-${kind}`}>{titles[kind]}</h3><p>{kind === 'visitor' ? 'A few details secure your free visitor registration. Your reference will be emailed to you.' : kind === 'sponsor' ? 'Tell us what your organisation is looking to support. Our team will follow up with options.' : 'Share your business details and requirements. The team will review your request before confirming a stall.'}</p></div>
    <div className="ix-form-progress" aria-label={'Form ' + progress + '% complete'}><div><span>APPLICATION PROGRESS</span><strong>{progress}%</strong></div><span className="ix-progress-track"><i style={{ width: progress + '%' }}/></span></div>
    {status.state === 'success' ? <div className="ix-form-success" role="status"><CheckCircle2 /><div><p>{status.message}</p>{deliverySummary}</div></div> : <>
      {receipt && <div className="ix-form-success ix-form-delivery" role="status"><CheckCircle2 /><div><p>{status.message}</p>{deliverySummary}
        {deliveryView.manualReviewRequired ? <p>We could not confirm an email provider result. Please contact AARAMBH with reference {receipt.reference}; do not submit a new application.</p> : deliveryView.canRetry&&<button className="ix-button ix-button-primary" type="button" disabled={status.state==='sending'} onClick={()=>void submit()}>{status.state==='sending'?<><LoaderCircle className="ix-spinner" size={18}/> Checking…</>:retryDelay>0?'Check delivery status':'Retry email delivery'}</button>}
      </div></div>}
      <form onSubmit={onSubmit}>
      <div className="ix-honeypot" aria-hidden="true"><label htmlFor={`ix-site-${kind}`}>Leave this field empty</label><input id={`ix-site-${kind}`} name="companySite" tabIndex="-1" autoComplete="off" /></div>
      {hasStallRequirement && <div className={'ix-selected-stall' + (stall ? ' has-selection' : '')}><MapPinned size={18}/><span>{stall ? <>Selected space <strong>{stall}</strong> · {kind === 'startup' ? '₹6,000' : '₹4,000'}</> : 'Select a space from the live exhibition map.'}</span><a href="#floorplan" onClick={onMapLink}>View map <ArrowUpRight size={15}/></a></div>}
      <div className="ix-form-wizard" aria-label="Application steps"><button type="button" className={wizardStep === 1 ? 'current' : 'complete'} aria-current={wizardStep === 1 ? 'step' : undefined} disabled={isLocked} onClick={() => setWizardStep(1)}><span>01</span> Your details</button><i/><button type="button" className={wizardStep === 2 ? 'current' : ''} aria-current={wizardStep === 2 ? 'step' : undefined} disabled={isLocked} onClick={event => { if (wizardStep === 1) goToDetails({ preventDefault: () => {}, currentTarget: event.currentTarget }); else setWizardStep(2); }}><span>02</span> Event information</button></div>
      <div className="ix-form-grid">{fields[kind].filter(([name]) => (contactFields[kind].includes(name) ? 1 : 2) === wizardStep).map(field => <Field key={field[0]} field={field} value={values[field[0]] || ''} onChange={onChange} disabled={status.state === 'sending'||isLocked} kind={kind} wizardStep={wizardStep} />)}</div>
      {wizardStep === 2 && <label className="ix-consent"><input type="checkbox" required disabled={status.state === 'sending'||isLocked} checked={consent} onChange={event=>setConsent(event.target.checked)} /> I agree that AARAMBH may contact me about this {kind === 'visitor' ? 'registration' : 'application'}.</label>}
      {status.message && <p className="ix-form-error" role="alert">{status.message}</p>}
      {!isLocked&&(wizardStep === 1 ? <button className="ix-button ix-button-primary" type="button" onClick={goToDetails} disabled={status.state === 'sending'}>Continue to event details <ArrowRight size={17}/></button> : <div className="ix-form-submit-row"><button className="ix-button ix-button-quiet" type="button" onClick={() => setWizardStep(1)}>Back</button><button className="ix-button ix-button-primary" type="submit" disabled={status.state === 'sending'}>{status.state === 'sending' ? <><LoaderCircle className="ix-spinner" size={18} /> Sending…</> : <>Submit {kind === 'visitor' ? 'registration' : kind === 'sponsor' ? 'enquiry' : 'application'} <ArrowRight size={17} /></>}</button></div>)}
      {['startup', 'food'].includes(kind) && <p className="ix-form-disclaimer">Submitting an application does not confirm a stall. Bookings require review, payment verification and explicit organiser confirmation.</p>}
      </form>
    </>}
  </section>;
}

export default function InnovexApplications() {
  const [stalls, setStalls] = useState([]);
  const [mapError, setMapError] = useState('');
  const [loading, setLoading] = useState(true);
  const [startupStall, setStartupStall] = useState('');
  const [foodStall, setFoodStall] = useState('');
  useEffect(() => {
    let active = true;
    fetch(apiUrl + '?resource=stalls', { headers: { Accept: 'application/json' } })
      .then(async response => { const data = await response.json(); if (!response.ok) throw new Error(data.message || ''); return Array.isArray(data.stalls) ? data.stalls : []; })
      .then(data => { if (active) { setStalls(data); setMapError(data.length ? '' : 'The live stall service returned no stall records. Availability will not be guessed.'); } })
      .catch(() => { if (active) setMapError('Live stall data is temporarily unavailable. Stall status will not be guessed. Please try refreshing.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const scrollToMap = event => { event.preventDefault(); document.getElementById('floorplan')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  return <>
    <section className="ix-map-section ix-section ix-reveal"><div className="ix-section-label"><span>04</span><span>EXPLORE THE FLOOR</span></div><ExhibitionMap stalls={stalls} loading={loading} mapError={mapError} startupStall={startupStall} foodStall={foodStall} onSelectStartup={setStartupStall} onSelectFood={setFoodStall}/></section>
    <section className="ix-applications ix-section" id="applications"><div className="ix-section-label"><span>05</span><span>TAKE PART</span></div><div className="ix-exhibit-heading"><div><p className="ix-overline">APPLICATIONS &amp; REGISTRATION</p><h2>Find your place<br />at <em>Innovex.</em></h2></div><p>Apply to exhibit, register for free visitor entry, or enquire about sponsorship. Every submission receives a reference and is reviewed by the AARAMBH team.</p></div>
    <nav className="ix-application-nav" aria-label="Innovex application forms">{Object.keys(fields).map(kind => <a key={kind} href={`#apply-${kind}`}>{titles[kind]} <ArrowRight size={14} /></a>)}</nav>
    <div className="ix-application-grid">{Object.keys(fields).map(kind => <ApplicationForm kind={kind} key={kind} stall={kind === 'startup' ? startupStall : foodStall} onMapLink={scrollToMap} />)}</div>
    </section>
  </>;
}
