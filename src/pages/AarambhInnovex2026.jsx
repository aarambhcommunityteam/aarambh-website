import { useEffect, useState } from 'react';
import { ArrowDown, ArrowRight, CalendarDays, MapPin, Sparkles, Users, Utensils, Store, Ticket, MoveUpRight, Radio, Zap } from 'lucide-react';
import '../styles.css';
import './aarambh-innovex2026.css';
import InnovexApplications from '../components/innovex/InnovexApplications';

const EVENT_DATE = new Date('2026-12-28T09:00:00+05:30').getTime();
const EMAIL = 'aarambh.community.team@gmail.com';

function useCountdown() {
  const [remaining, setRemaining] = useState(() => Math.max(0, EVENT_DATE - Date.now()));
  useEffect(() => {
    const timer = window.setInterval(() => setRemaining(Math.max(0, EVENT_DATE - Date.now())), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return {
    days: Math.floor(remaining / 86400000),
    hours: Math.floor((remaining % 86400000) / 3600000),
    minutes: Math.floor((remaining % 3600000) / 60000),
    seconds: Math.floor((remaining % 60000) / 1000),
  };
}

function Countdown() {
  const time = useCountdown();
  return <div className="ix-countdown" aria-label={`${time.days} days until AARAMBH INNOVEX 2026`}>
    {Object.entries(time).map(([unit, value]) => <div className="ix-count-unit" key={unit}><strong>{String(value).padStart(2, '0')}</strong><span>{unit}</span></div>)}
  </div>;
}

function Brand() {
  return <a className="ix-brand" href="#home" aria-label="AARAMBH INNOVEX home"><img src="/assets/aarambh-logo.png" alt="AARAMBH Community" /><span>AARAMBH <i>presents</i><strong>INNOVEX 2026</strong></span></a>;
}

function Counter({ value, suffix = '', label }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const node = document.querySelector(`[data-counter="${label}"]`);
    if (!node) return undefined;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      if (reduceMotion) { setCount(value); return; }
      const started = performance.now();
      const frame = now => {
        const progress = Math.min(1, (now - started) / 850);
        setCount(Math.round(value * (1 - (1 - progress) ** 3)));
        if (progress < 1) requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }, { threshold: .5 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [label, value]);
  return <div data-counter={label}><strong>{label === 'VISITOR ENTRY' ? '₹' : ''}{count}{suffix}</strong><small>{label}</small></div>;
}

export default function AarambhInnovex2026() {
  useEffect(() => {
    const title = 'AARAMBH INNOVEX 2026 | Innovation. Enterprise. Experience.';
    const description = 'A two-day startup and food exhibition at VBIT Campus, Hyderabad, 28–29 December 2026. Free entry for visitors.';
    const previousTitle = document.title;
    document.title = title;
    const oldDescription = document.querySelector('meta[name="description"]')?.content;
    const oldTheme = document.querySelector('meta[name="theme-color"]')?.content;
    document.querySelector('meta[name="description"]')?.setAttribute('content', description);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#11152e');
    return () => {
      document.title = previousTitle;
      if (oldDescription) document.querySelector('meta[name="description"]')?.setAttribute('content', oldDescription);
      if (oldTheme) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', oldTheme);
    };
  }, []);

  useEffect(() => {
    const root = document.querySelector('.innovex-page');
    if (!root) return undefined;
    root.classList.add('ix-motion-ready');
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('ix-visible'); observer.unobserve(entry.target); }
    }), { threshold: .12, rootMargin: '0px 0px -40px 0px' });
    root.querySelectorAll('.ix-reveal').forEach(node => observer.observe(node));
    return () => { observer.disconnect(); root.classList.remove('ix-motion-ready'); };
  }, []);

  return <div className="innovex-page" id="home">
    <header className="ix-header"><Brand /><nav className="ix-top-nav" aria-label="Event sections"><a href="#experience">Experience</a><a href="#floorplan">Expo map</a><a href="#visit">Visit</a></nav><a className="ix-header-cta" href="#applications">Register now <ArrowRight size={16} /></a></header>

    <main>
      <section className="ix-hero" aria-labelledby="ix-title">
        <div className="ix-hero-grid" aria-hidden="true" /><div className="ix-orb ix-orb-one" aria-hidden="true" /><div className="ix-orb ix-orb-two" aria-hidden="true" />
        <div className="ix-hero-art" aria-hidden="true"><div className="ix-art-ring ix-art-ring-one"/><div className="ix-art-ring ix-art-ring-two"/><div className="ix-art-core"><span>IX</span><small>26</small></div><span className="ix-art-node ix-node-a"><Zap size={16}/></span><span className="ix-art-node ix-node-b"><Users size={16}/></span><span className="ix-art-node ix-node-c"><Radio size={16}/></span><span className="ix-art-caption">HYDERABAD · 17°23′ N</span></div>
        <div className="ix-hero-content">
          <div className="ix-kicker"><span /> AARAMBH COMMUNITY PRESENTS <span /><b>VOL. 01</b></div>
          <h1 id="ix-title"><span>THE STARTUP EXPO</span><br /><em>INNOVEX</em><sup>2026</sup></h1>
          <p className="ix-tagline">INNOVATION. <span>ENTERPRISE.</span> EXPERIENCE.</p>
          <p className="ix-hero-copy">Two days to discover what’s next. Meet the makers, explore fresh ideas, and experience the energy of Hyderabad’s startup community.</p>
          <div className="ix-event-meta"><span><CalendarDays /> 28–29 December 2026</span><span><MapPin /> VBIT Campus · Hyderabad, India</span></div>
          <div className="ix-hero-actions"><a className="ix-button ix-button-primary" href="#applications">Register now <MoveUpRight size={17} /></a><a className="ix-button ix-button-quiet" href="#experience">Explore the expo <ArrowDown size={17} /></a></div>
          <div className="ix-count-wrap"><span className="ix-mono">THE EXPO BEGINS IN</span><Countdown /></div>
        </div>
        <div className="ix-hero-side" aria-hidden="true"><span className="ix-side-index">01 / 04</span><span className="ix-side-rule" /><span className="ix-side-vertical">A NEW KIND OF EXCHANGE</span><span className="ix-side-coordinate">17°23′ N&nbsp;&nbsp; 78°33′ E</span></div>
        <a className="ix-scroll-cue" href="#about" aria-label="Scroll to discover"><span /> SCROLL TO DISCOVER</a>
      </section>

      <section className="ix-facts ix-reveal" aria-label="Event at a glance"><div><strong>28<span>—</span>29</strong><small>DECEMBER 2026</small></div><Counter value={30} label="STARTUP STALLS"/><Counter value={10} label="FOOD STALLS"/><Counter value={0} label="VISITOR ENTRY"/></section>

      <section className="ix-about ix-section ix-reveal" id="about">
        <div className="ix-section-label"><span>01</span><span>THE IDEA</span></div>
        <div className="ix-about-layout"><div><p className="ix-overline">A MEETING POINT FOR WHAT’S NEXT</p><h2>Where bold ideas<br />meet <em>real people.</em></h2></div><div className="ix-about-copy"><p>AARAMBH INNOVEX brings emerging startups, entrepreneurs, products and the curious together for a two-day exhibition built around discovery.</p><p>Walk the floor. Try something new. Meet the people building it. Find the conversations and ideas that stay with you long after the expo.</p><a href="#experience" className="ix-text-link">Step inside the experience <ArrowRight size={17} /></a></div></div>
        <div className="ix-pillars" id="experience"><article><span className="ix-pillar-icon"><Store /></span><span className="ix-mono">01 / DISCOVER</span><h3>Startup exhibition</h3><p>Explore emerging businesses and products under one roof.</p></article><article><span className="ix-pillar-icon"><Sparkles /></span><span className="ix-mono">02 / EXPERIENCE</span><h3>Live product demos</h3><p>See ideas in action and meet the people behind them.</p></article><article><span className="ix-pillar-icon"><Users /></span><span className="ix-mono">03 / CONNECT</span><h3>Entrepreneur network</h3><p>Share perspectives with founders, students and innovators.</p></article><article><span className="ix-pillar-icon"><Utensils /></span><span className="ix-mono">04 / REFRESH</span><h3>Food &amp; community</h3><p>Take a break, find a favourite and keep the conversation going.</p></article></div>
      </section>

      <section className="ix-visit ix-section ix-reveal" id="visit"><div className="ix-section-label"><span>02</span><span>YOUR VISIT</span></div><div className="ix-visit-panel"><div><p className="ix-overline">COME CURIOUS. LEAVE INSPIRED.</p><h2>Good ideas are<br />better <em>in person.</em></h2><p>Entry is free for visitors. Join us at VBIT Campus for two days of products, people and possibility.</p><a className="ix-button ix-button-primary" href="#apply-visitor"><Ticket size={17} /> Get Free Visitor Pass <ArrowRight size={18} /></a></div><div className="ix-visit-details"><div><CalendarDays /><span><small>WHEN</small><strong>28–29 December 2026</strong><small>Two days · Startup exhibition</small></span></div><div><MapPin /><span><small>WHERE</small><strong>VBIT Campus</strong><small>Hyderabad, Telangana, India</small></span></div><div><span className="ix-entry-symbol">₹</span><span><small>ADMISSION</small><strong>Free entry for visitors</strong><small>Everyone is welcome to explore</small></span></div></div></div></section>

      <section className="ix-exhibitors ix-section ix-reveal" id="participate"><div className="ix-section-label"><span>03</span><span>EXHIBIT WITH US</span></div><div className="ix-exhibit-heading"><div><p className="ix-overline">PUT YOUR WORK IN THE ROOM</p><h2>Bring your idea<br />to <em>the floor.</em></h2></div><p>Meet new audiences, share what you’re building, and take part in a gathering made for discovery.</p></div><div className="ix-exhibit-cards"><article className="ix-exhibit-card ix-startup-card"><div className="ix-card-top"><Store /><span className="ix-mono">STARTUP EXHIBITION</span></div><p className="ix-price">₹6,000 <small>/ two days</small></p><h3>Startup stall</h3><ul><li>One 3m × 3m tent</li><li>One table and two chairs</li><li>One electrical board</li><li>Two exhibitor passes</li><li>Participation on both event days</li></ul><a href="#apply-startup" className="ix-button ix-button-outline">Apply for a startup stall <ArrowRight size={17} /></a></article><article className="ix-exhibit-card ix-food-card"><div className="ix-card-top"><Utensils /><span className="ix-mono">FOOD EXHIBITION</span></div><p className="ix-price">₹4,000 <small>/ two days</small></p><h3>Food stall</h3><ul><li>Food exhibition space</li><li>One electrical board</li><li>Join the community of food exhibitors</li><li>Participation on both event days</li></ul><a href="#apply-food" className="ix-button ix-button-outline">Apply for a food stall <ArrowRight size={17} /></a></article></div><p className="ix-note"><span>*</span> Exhibitor applications are reviewed by the AARAMBH team. Stall participation is subject to availability and confirmation. Food stall facilities beyond the electrical board are yet to be confirmed. Electrical and cooking requirements must be discussed with the organiser before participation is confirmed.</p></section>

      <InnovexApplications />

      <section className="ix-final ix-reveal"><div className="ix-final-star" aria-hidden="true">✳</div><p className="ix-overline">AARAMBH COMMUNITY PRESENTS</p><h2>Meet us at<br /><em>INNOVEX 2026.</em></h2><p>28–29 December · VBIT Campus · Hyderabad</p><a className="ix-button ix-button-primary" href="#applications">Explore participation <ArrowRight size={18} /></a></section>
    </main>

    <footer className="ix-footer"><Brand /><p>INNOVATION. ENTERPRISE. EXPERIENCE.</p><a href={`mailto:${EMAIL}`}>{EMAIL}</a><span>© 2026 AARAMBH Community</span></footer>
  </div>;
}
