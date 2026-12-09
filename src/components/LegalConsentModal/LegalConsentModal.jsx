import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { PRIVACY_SECTIONS, TERMS_SECTIONS } from './legalConsentContent';
import './LegalConsentModal.css';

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
}) => {
  const [hasReadAndAgreed, setHasReadAndAgreed] = useState(false);

  useEffect(() => {
    if (!open) {
      setHasReadAndAgreed(false);
    }
  }, [open]);

  if (!open || typeof document === 'undefined') {
    return null;
  }

  const handleAccept = () => {
    if (!hasReadAndAgreed) {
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

        <div
          className="legal-consent__scroll"
          tabIndex={0}
          role="region"
          aria-label="Full Terms and Conditions and Privacy Policy"
        >
          <LegalSectionBlock heading="Terms & Conditions" sections={TERMS_SECTIONS} />
          <LegalSectionBlock heading="Privacy Policy" sections={PRIVACY_SECTIONS} />
        </div>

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

        <div className="legal-consent__actions">
          <button
            type="button"
            className="legal-consent__btn legal-consent__btn--accept"
            onClick={handleAccept}
            disabled={!hasReadAndAgreed}
          >
            Accept
          </button>
          <button
            type="button"
            className="legal-consent__btn legal-consent__btn--reject"
            onClick={onReject}
          >
            Reject
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default LegalConsentModal;
