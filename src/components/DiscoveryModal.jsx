import React, { useState } from 'react';
import { FRAGRANCES } from '../data/fragrances';

export default function DiscoveryModal({ isOpen, onClose, activeFragranceId, onSelectFragrance }) {
  const [selectedSample, setSelectedSample] = useState(activeFragranceId || 'original');
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);

  // The panel stays mounted while closed, so re-sync the selection to the
  // perfume that opened it each time it opens (not just on first mount).
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) setSelectedSample(activeFragranceId || 'original');
  }

  if (!isOpen) return null;

  const active = FRAGRANCES.find((f) => f.id === selectedSample) || FRAGRANCES[0];

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitted(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="discovery-modal-title"
    >
      <div className="glass-panel relative w-full max-w-2xl rounded-sm p-6 sm:p-10 shadow-[0_30px_100px_rgba(0,0,0,0.85)]">
        <button
          onClick={onClose}
          aria-label="Close atelier modal"
          className="absolute top-5 right-5 text-[#F5F0E6]/60 hover:text-[#D4AF37] transition-colors text-xs tracking-[0.25em] uppercase cursor-pointer"
        >
          Close ✕
        </button>

        <p className="text-[10px] tracking-[0.35em] uppercase text-[#D4AF37] mb-2">
          Maison Noir · Private Atelier
        </p>
        <h3
          id="discovery-modal-title"
          className="font-editorial text-3xl sm:text-4xl font-light tracking-wide text-[#F5F0E6]"
        >
          Discover Your Signature
        </h3>
        <p className="mt-2 text-sm text-[#F5F0E6]/70 leading-relaxed">
          Select an extrait de parfum to preview its olfactory architecture or request a private numbered discovery flacon.
        </p>

        {/* Fragrance Selector Tabs */}
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-2">
          {FRAGRANCES.map((frag) => {
            const isActive = frag.id === selectedSample;
            return (
              <button
                key={frag.id}
                type="button"
                onClick={() => {
                  setSelectedSample(frag.id);
                  onSelectFragrance(frag.id);
                  setSubmitted(false);
                }}
                className={`px-3 py-2.5 text-left border transition-all cursor-pointer ${
                  isActive
                    ? 'border-[#D4AF37] bg-[#D4AF37]/10 text-[#F5F0E6]'
                    : 'border-[#F5F0E6]/15 hover:border-[#D4AF37]/50 text-[#F5F0E6]/65'
                }`}
              >
                <div className="font-monument text-[11px] tracking-[0.16em]">
                  {frag.name.replace('NOIR ', '')}
                </div>
                <div className="text-[10px] text-[#D4AF37]/80 mt-0.5">
                  {frag.concentration.split(' ')[0]} Extrait
                </div>
              </button>
            );
          })}
        </div>

        {/* Olfactory Details */}
        <div className="mt-6 border-t border-b border-[#D4AF37]/20 py-5 grid sm:grid-cols-3 gap-4 text-xs">
          <div>
            <span className="block text-[10px] tracking-[0.25em] uppercase text-[#D4AF37]/80">
              Top Notes
            </span>
            <span className="mt-1 block text-[#F5F0E6]/90">{active.notes.top}</span>
          </div>
          <div>
            <span className="block text-[10px] tracking-[0.25em] uppercase text-[#D4AF37]/80">
              Heart Notes
            </span>
            <span className="mt-1 block text-[#F5F0E6]/90">{active.notes.heart}</span>
          </div>
          <div>
            <span className="block text-[10px] tracking-[0.25em] uppercase text-[#D4AF37]/80">
              Base Notes
            </span>
            <span className="mt-1 block text-[#F5F0E6]/90">{active.notes.base}</span>
          </div>
        </div>

        {/* Private Invitation Form */}
        {!submitted ? (
          <form onSubmit={handleSubmit} className="mt-6 flex flex-col sm:flex-row gap-3">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email for private atelier access"
              className="flex-1 bg-black/50 border border-[#F5F0E6]/20 px-4 py-3 text-sm text-[#F5F0E6] placeholder:text-[#F5F0E6]/40 focus:outline-none focus:border-[#D4AF37]"
            />
            <button
              type="submit"
              className="px-7 py-3 bg-gradient-to-r from-[#b88c28] via-[#d4af37] to-[#e8c97a] text-[#030504] font-medium text-xs tracking-[0.24em] uppercase hover:brightness-110 transition-all cursor-pointer"
            >
              Request Flacon
            </button>
          </form>
        ) : (
          <div className="mt-6 p-4 border border-[#1fa87a]/40 bg-[#041a13]/70 text-sm text-[#F5F0E6]/90">
            Your private invitation for <span className="text-[#D4AF37] font-medium">{active.name}</span> has been registered. Our Grasse concierge will contact you shortly.
          </div>
        )}
      </div>
    </div>
  );
}
