import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import SceneCanvas from './components/three/SceneCanvas';
import DiscoveryModal from './components/DiscoveryModal';
import { FRAGRANCES } from './data/fragrances';

gsap.registerPlugin(ScrollTrigger);

const CHOREOGRAPHY_BEATS = [
  {
    step: '01',
    title: 'Emergence from Shadow',
    caption: 'Sculpted obsidian crystal awakens within deep emerald mist.'
  },
  {
    step: '02',
    title: 'The Architecture of Light',
    caption: 'Hand-beveled edges catch travelling emerald and champagne highlights.'
  },
  {
    step: '03',
    title: 'Liquid Alchemy',
    caption: 'A concentrated 32% extrait de parfum, suspended in darkness.'
  },
  {
    step: '04',
    title: 'The Crown Unveiled',
    caption: 'Brushed champagne gold rises to reveal the precision atomizer.'
  }
];

export default function App() {
  const containerRef = useRef(null);
  const scrollProgressRef = useRef(0);

  const [activeFragrance, setActiveFragrance] = useState('original');
  const [modalOpen, setModalOpen] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  // The scroll indicator is written straight to the DOM: React state here would
  // re-render the whole 3D scene on every 1% of scroll.
  const progressBarRef = useRef(null);
  const progressLabelRef = useRef(null);

  // Detect prefers-reduced-motion
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // GSAP ScrollTrigger driving persistent 3D scene + per-fragrance triggers
  useEffect(() => {
    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: containerRef.current,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.6,
        onUpdate: (self) => {
          scrollProgressRef.current = self.progress;
          const percent = Math.round(self.progress * 100);
          if (progressBarRef.current) progressBarRef.current.style.height = `${percent}%`;
          if (progressLabelRef.current) {
            progressLabelRef.current.textContent = String(percent).padStart(2, '0');
          }
        }
      });

      // Automatically switch active 3D fragrance world as visitor scrolls each fragrance chapter
      FRAGRANCES.forEach((frag) => {
        const el = document.getElementById(`fragrance-${frag.id}`);
        if (!el) return;
        ScrollTrigger.create({
          trigger: el,
          start: 'top 55%',
          end: 'bottom 45%',
          onEnter: () => {
            setActiveFragrance(frag.id);
            el.classList.add('is-revealed');
          },
          onEnterBack: () => {
            setActiveFragrance(frag.id);
            el.classList.add('is-revealed');
          }
        });
      });

      // Return to NOIR ORIGINAL for the Final Scene
      const finalEl = document.getElementById('final-scene');
      if (finalEl) {
        ScrollTrigger.create({
          trigger: finalEl,
          start: 'top 60%',
          onEnter: () => setActiveFragrance('original')
        });
      }
    }, containerRef);

    return () => ctx.revert();
  }, []);

  // Restrained pointer tilt for fragrance cards: writes CSS variables directly
  // (no React state), batched to one update per animation frame.
  const tiltFrameRef = useRef(0);
  const handleCardMove = (e) => {
    if (reducedMotion || e.pointerType !== 'mouse') return;
    const card = e.currentTarget;
    const { clientX, clientY } = e;
    cancelAnimationFrame(tiltFrameRef.current);
    tiltFrameRef.current = requestAnimationFrame(() => {
      const r = card.getBoundingClientRect();
      const x = (clientX - r.left) / r.width;
      const y = (clientY - r.top) / r.height;
      card.style.setProperty('--ry', `${(x - 0.5) * 7}deg`);
      card.style.setProperty('--rx', `${(0.5 - y) * 5}deg`);
      card.style.setProperty('--mx', `${x * 100}%`);
      card.style.setProperty('--my', `${y * 100}%`);
      card.classList.add('is-tilting');
    });
  };
  const handleCardLeave = (e) => {
    cancelAnimationFrame(tiltFrameRef.current);
    const card = e.currentTarget;
    card.classList.remove('is-tilting');
    card.style.setProperty('--rx', '0deg');
    card.style.setProperty('--ry', '0deg');
  };

  const scrollToSection = (id) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
    }
  };

  return (
    <div ref={containerRef} className="relative min-h-screen bg-[#030504] text-[#F5F0E6]">
      {/* Persistent 3D World */}
      <SceneCanvas
        scrollProgressRef={scrollProgressRef}
        activeFragrance={activeFragrance}
        reducedMotion={reducedMotion}
        paused={modalOpen}
      />

      {/* Minimal Luxury Top Navigation */}
      <header className="fixed top-0 left-0 right-0 z-40 h-16 px-6 sm:px-12 flex items-center justify-between bg-[#030504]/80 backdrop-blur-md border-b border-[#D4AF37]/10">
        <button
          onClick={() => window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' })}
          className="pointer-events-auto font-monument text-lg sm:text-xl tracking-[0.32em] text-[#F5F0E6] hover:text-[#D4AF37] transition-colors cursor-pointer"
        >
          NOIR
        </button>

        <nav className="pointer-events-auto hidden md:flex items-center gap-8 text-[11px] tracking-[0.26em] uppercase text-[#F5F0E6]/75">
          <button
            onClick={() => scrollToSection('choreography')}
            className="py-2 hover:text-[#D4AF37] transition-colors cursor-pointer"
          >
            The Craft
          </button>
          <button
            onClick={() => scrollToSection('fragrances')}
            className="py-2 hover:text-[#D4AF37] transition-colors cursor-pointer"
          >
            Collection
          </button>
          <button
            onClick={() => scrollToSection('brand-story')}
            className="py-2 hover:text-[#D4AF37] transition-colors cursor-pointer"
          >
            Philosophy
          </button>
        </nav>

        <button
          onClick={() => setModalOpen(true)}
          className="pointer-events-auto px-4 py-2 border border-[#D4AF37]/45 text-[10px] tracking-[0.26em] uppercase text-[#E8C97A] hover:bg-[#D4AF37] hover:text-[#030504] transition-all cursor-pointer"
        >
          Private Atelier
        </button>
      </header>

      {/* Subtle Scroll Progress Indicator */}
      <div className="fixed right-5 top-1/2 -translate-y-1/2 z-30 hidden lg:flex flex-col items-center gap-3 pointer-events-none">
        <div className="w-[1px] h-28 bg-[#F5F0E6]/15 relative overflow-hidden">
          <div
            ref={progressBarRef}
            className="w-full bg-gradient-to-b from-[#1fa87a] to-[#D4AF37] transition-all duration-150"
            style={{ height: '0%' }}
          />
        </div>
        <span ref={progressLabelRef} className="text-[9px] tracking-[0.25em] text-[#D4AF37]/75 font-mono">
          00
        </span>
      </div>

      {/* ========================================================= */}
      {/* 1. THE HERO — A CINEMATIC 3D REVEAL                       */}
      {/* ========================================================= */}
      <section
        id="hero"
        className="relative z-10 min-h-screen flex flex-col justify-between px-6 sm:px-14 pt-28 pb-12 pointer-events-none"
      >
        <div className="max-w-xl mt-6 sm:mt-12">
          <p className="text-[10px] sm:text-xs tracking-[0.38em] uppercase text-[#D4AF37] mb-4">
            Haute Parfumerie · Extrait de Parfum
          </p>
          <h1 className="font-monument text-6xl sm:text-8xl lg:text-9xl tracking-[0.18em] font-normal text-[#F5F0E6] leading-none">
            NOIR
          </h1>
          <h2 className="mt-4 font-editorial text-xl sm:text-3xl tracking-[0.16em] uppercase font-light text-[#E8C97A]">
            The Art of Being Remembered.
          </h2>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <p className="max-w-sm font-editorial italic text-lg sm:text-xl text-[#F5F0E6]/85 leading-relaxed">
            “An invisible presence. An unforgettable impression.”
          </p>

          <div className="flex items-center gap-4 text-[10px] tracking-[0.3em] uppercase text-[#F5F0E6]/60">
            <span className="inline-block w-10 h-[1px] bg-[#D4AF37]/60" />
            <span>Scroll to Explore</span>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 2. SCROLL-DRIVEN 3D CHOREOGRAPHY                          */}
      {/* ========================================================= */}
      <section id="choreography" className="relative z-10 pointer-events-none">
        {CHOREOGRAPHY_BEATS.map((beat, idx) => (
          <div
            key={beat.step}
            className={`min-h-[85vh] flex items-center px-6 sm:px-14 ${
              idx % 2 === 0 ? 'justify-start' : 'justify-end'
            }`}
          >
            <div className="glass-panel max-w-md p-6 sm:p-8 pointer-events-auto">
              <span className="text-[10px] tracking-[0.35em] uppercase text-[#D4AF37]">
                Movement {beat.step}
              </span>
              <h3 className="mt-2 font-editorial text-2xl sm:text-3xl font-light text-[#F5F0E6]">
                {beat.title}
              </h3>
              <p className="mt-3 text-sm text-[#F5F0E6]/75 leading-relaxed">
                {beat.caption}
              </p>
            </div>
          </div>
        ))}
      </section>

      {/* ========================================================= */}
      {/* 3. THE FOUR FRAGRANCES                                    */}
      {/* ========================================================= */}
      <section id="fragrances" className="relative z-10 pt-24">
        {/* Sticky Fragrance Switcher Pill */}
        <div className="sticky top-[74px] z-30 flex justify-center px-4 pointer-events-none">
          <div className="glass-panel pointer-events-auto inline-flex flex-wrap justify-center gap-1 sm:gap-2 p-1.5 rounded-full">
            {FRAGRANCES.map((frag) => {
              const isSelected = activeFragrance === frag.id;
              return (
                <button
                  key={frag.id}
                  onClick={() => {
                    setActiveFragrance(frag.id);
                    scrollToSection(`fragrance-${frag.id}`);
                  }}
                  className={`px-3.5 sm:px-5 py-1.5 rounded-full text-[10px] tracking-[0.22em] uppercase transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#D4AF37] text-[#030504] font-medium'
                      : 'text-[#F5F0E6]/70 hover:text-[#F5F0E6]'
                  }`}
                >
                  {frag.name.replace('NOIR ', '')}
                </button>
              );
            })}
          </div>
        </div>

        {FRAGRANCES.map((frag) => (
          <article
            key={frag.id}
            id={`fragrance-${frag.id}`}
            data-frag={frag.id}
            className="min-h-screen flex items-end md:items-center px-5 sm:px-14 pt-32 pb-8 md:pb-20"
          >
            <div
              className="frag-card glass-panel w-full max-w-md p-6 sm:p-9"
              style={{ '--accent': frag.theme.accentHex }}
              onPointerMove={handleCardMove}
              onPointerLeave={handleCardLeave}
            >
              <div className="flex items-center justify-between gap-4">
                <span
                  className="text-[10px] tracking-[0.34em] uppercase"
                  style={{ color: frag.theme.accentHex }}
                >
                  {frag.theme.worldLabel}
                </span>
                <span className="text-[10px] tracking-[0.2em] uppercase text-[#F5F0E6]/50">
                  {frag.origin}
                </span>
              </div>

              <h3 className="mt-3 font-monument text-3xl sm:text-4xl tracking-[0.14em] text-[#F5F0E6]">
                {frag.name}
              </h3>
              <p className="mt-2 font-editorial italic text-xl text-[#E8C97A]">
                {frag.tagline}
              </p>

              <p className="frag-desc mt-5 pl-4 text-sm text-[#F5F0E6]/80 leading-[1.75]">
                {frag.description}
              </p>

              <div className="mt-7">
                <span className="block text-[9px] tracking-[0.36em] uppercase text-[#D4AF37]/80 mb-3">
                  Olfactory Notes
                </span>
                <dl className="frag-notes text-xs">
                  {[
                    ['Top', frag.notes.top],
                    ['Heart', frag.notes.heart],
                    ['Base', frag.notes.base]
                  ].map(([label, value]) => (
                    <div key={label} className="flex items-baseline gap-4 py-2.5">
                      <dt className="w-14 shrink-0 text-[10px] text-[#F5F0E6]/50 uppercase tracking-[0.24em]">
                        {label}
                      </dt>
                      <dd className="flex-1 text-[#F5F0E6]/90 font-editorial text-[15px] leading-snug">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <span className="text-[10px] tracking-[0.22em] uppercase text-[#D4AF37]">
                  {frag.concentration}
                </span>
                <button
                  onClick={() => {
                    setActiveFragrance(frag.id);
                    setModalOpen(true);
                  }}
                  className="group whitespace-nowrap text-[11px] tracking-[0.24em] uppercase text-[#F5F0E6] border-b border-[#D4AF37]/60 pb-1 hover:text-[#D4AF37] hover:border-[#D4AF37] transition-colors cursor-pointer"
                >
                  Explore Edition{' '}
                  <span className="inline-block transition-transform duration-300 ease-out group-hover:translate-x-1">
                    →
                  </span>
                </button>
              </div>
            </div>
          </article>
        ))}
      </section>

      {/* ========================================================= */}
      {/* 4. BRAND STORY — AN IMMERSIVE ENVIRONMENT                 */}
      {/* ========================================================= */}
      <section
        id="brand-story"
        className="relative z-10 min-h-screen flex flex-col items-center justify-between text-center px-6 pt-24 sm:pt-28 pb-14 pointer-events-none bg-[linear-gradient(to_bottom,rgba(3,5,4,0.6)_0%,transparent_34%,transparent_70%,rgba(3,5,4,0.6)_100%)]"
      >
        <div>
          <p className="text-[10px] tracking-[0.4em] uppercase text-[#D4AF37] mb-5">
            “Not made to be noticed. Made to be remembered.”
          </p>

          <h2 className="font-editorial text-3xl sm:text-5xl lg:text-6xl font-light tracking-wide max-w-5xl leading-[1.12] text-[#F5F0E6]">
            MORE THAN A FRAGRANCE.
            <span className="block mt-1 text-champagne">
              AN EXPRESSION OF IDENTITY.
            </span>
          </h2>
        </div>

        <p className="mt-8 max-w-2xl text-sm sm:text-base text-[#F5F0E6]/85 leading-relaxed">
          NOIR is a celebration of individuality. Every fragrance tells a different story, creates a different emotion, and leaves a different impression.
        </p>
      </section>

      {/* ========================================================= */}
      {/* 5. FINAL SCENE                                            */}
      {/* ========================================================= */}
      <section
        id="final-scene"
        className="relative z-10 min-h-screen flex flex-col justify-between px-6 sm:px-14 pt-24 sm:pt-28 pb-8"
      >
        <div className="flex flex-col items-center text-center">
          <p className="text-[10px] tracking-[0.4em] uppercase text-[#D4AF37] mb-3">
            Extrait de Parfum · Paris & Grasse
          </p>
          <h2 className="font-monument text-4xl sm:text-6xl lg:text-7xl tracking-[0.2em] leading-tight text-[#F5F0E6]">
            LEAVE A TRACE.
          </h2>
        </div>

        <div className="mt-auto mb-10 flex flex-col items-center text-center">
          <p className="font-editorial italic text-xl sm:text-2xl text-[#F5F0E6]/85">
            “Some things are never forgotten.”
          </p>

          <button
            onClick={() => setModalOpen(true)}
            className="mt-6 px-10 py-4 bg-gradient-to-r from-[#b88c28] via-[#d4af37] to-[#e8c97a] text-[#030504] text-xs font-medium tracking-[0.32em] uppercase shadow-[0_0_50px_rgba(212,175,55,0.35)] hover:shadow-[0_0_70px_rgba(212,175,55,0.6)] hover:scale-[1.02] transition-all cursor-pointer"
          >
            DISCOVER NOIR
          </button>
        </div>

        {/* Minimal Luxury Footer */}
        <footer className="border-t border-[#D4AF37]/20 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-center text-[10px] tracking-[0.26em] uppercase text-[#F5F0E6]/50">
          <div className="font-monument text-sm tracking-[0.3em] text-[#D4AF37]">
            NOIR
          </div>
          <div>Not made to be noticed. Made to be remembered.</div>
          <div>© {new Date().getFullYear()} Maison Noir</div>
        </footer>
      </section>

      {/* Atelier Discovery Modal */}
      <DiscoveryModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        activeFragranceId={activeFragrance}
        onSelectFragrance={(id) => setActiveFragrance(id)}
      />
    </div>
  );
}
