import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PRIVACY_SECTIONS, TERMS_SECTIONS } from './legalConsentContent';
import './LegalConsentModal.css';

const DownArrowIcon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
    <path
      d="M4.5 6.75L9 11.25L13.5 6.75"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const LegalSectionBlock = ({ heading, sections }) => (
  <section className="legal-consent__block">
    <h3 className="legal-consent__section-title">{heading}</h3>
    <p className="legal-consent__meta">Effective Date: 05/11/2026 · Last Updated: 05/11/2026</p>
    {sections.map((section) => (
      <div key={section.title} className="legal-consent__article">
        <h4 className="legal-consent__article-title">{section.title}</h4>
        {section.paragraphs.map((paragraph) => (
          <p key={`${section.title}-${paragraph.slice(0, 48)}`} className="legal-consent__copy">
            {paragraph}
          </p>
        ))}
      </div>
    ))}
  </section>
);

const LegalConsentModal = ({
  open,
  onAccept,
  onReject,
  submitting = false,
  errorMessage = '',
}) => {
  const [hasReadAndAgreed, setHasReadAndAgreed] = useState(false);
  const [hasReachedBottom, setHasReachedBottom] = useState(false);
  const scrollRef = useRef(null);
  const endRef = useRef(null);

  useEffect(() => {
    if (!open) {
      setHasReadAndAgreed(false);
      setHasReachedBottom(false);
      return undefined;
    }

    const scrollEl = scrollRef.current;
    const endEl = endRef.current;
    if (!scrollEl || !endEl || typeof IntersectionObserver === 'undefined') {
      return undefined;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setHasReachedBottom(true);
        }
      },
      {
        root: scrollEl,
        threshold: 0.2,
      },
    );

    observer.observe(endEl);

    // Short content: actions already in view.
    const frame = window.requestAnimationFrame(() => {
      const remaining = scrollEl.scrollHeight - scrollEl.clientHeight;
      if (remaining <= 4) {
        setHasReachedBottom(true);
      }
    });

    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [open]);

  if (!open || typeof document === 'undefined') {
    return null;
  }

  const handleScrollToBottom = () => {
    const el = scrollRef.current;
    if (!el) {
      return;
    }
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  };

  const handleAccept = () => {
    if (!hasReachedBottom || !hasReadAndAgreed || submitting) {
      return;
    }
    onAccept?.();
  };

  return createPortal(
    <div className="legal-consent" role="presentation">
      <div className="legal-consent__backdrop" aria-hidden="true" />
      <div
        className="legal-consent__card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="legal-consent-title"
      >
        <div className="legal-consent__heading">
          <h2 id="legal-consent-title" className="legal-consent__title">
            Terms &amp; Privacy
          </h2>
          <p className="legal-consent__subtitle">
            Please scroll and read the full Terms &amp; Conditions and Privacy Policy before continuing
          </p>
        </div>

        <div className="legal-consent__scroll-shell">
          <div
            ref={scrollRef}
            className="legal-consent__scroll"
            tabIndex={0}
            role="region"
            aria-label="Full Terms and Conditions and Privacy Policy"
          >
            <LegalSectionBlock heading="Terms & Conditions" sections={TERMS_SECTIONS} />
            <LegalSectionBlock heading="Privacy Policy" sections={PRIVACY_SECTIONS} />

            <div ref={endRef} className="legal-consent__end">
              <label className="legal-consent__check">
                <input
                  type="checkbox"
                  className="legal-consent__check-input"
                  checked={hasReadAndAgreed}
                  onChange={(event) => setHasReadAndAgreed(event.target.checked)}
                />
                <span className="legal-consent__check-box" aria-hidden="true" />
                <span className="legal-consent__check-label">
                  I have read and agree to the Terms &amp; Conditions and Privacy Policy
                </span>
              </label>

              {errorMessage ? (
                <p className="legal-consent__error" role="alert">
                  {errorMessage}
                </p>
              ) : null}

              <div className="legal-consent__actions">
                <button
                  type="button"
                  className="legal-consent__btn legal-consent__btn--accept"
                  onClick={handleAccept}
                  disabled={!hasReachedBottom || !hasReadAndAgreed || submitting}
                >
                  {submitting ? 'Saving…' : 'Accept'}
                </button>
                <button
                  type="button"
                  className="legal-consent__btn legal-consent__btn--reject"
                  onClick={onReject}
                  disabled={submitting}
                >
                  Reject
                </button>
              </div>
            </div>
          </div>

          {!hasReachedBottom ? (
            <button
              type="button"
              className="legal-consent__scroll-down"
              onClick={handleScrollToBottom}
              aria-label="Jump to the bottom of the terms"
            >
              <DownArrowIcon />
            </button>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default LegalConsentModal;
