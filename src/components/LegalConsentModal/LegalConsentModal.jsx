import React from 'react';
import { createPortal } from 'react-dom';
import './LegalConsentModal.css';

export const TERMS_URL = 'https://www.supershyft.com/terms.html';
export const PRIVACY_URL = 'https://www.supershyft.com/privacy-policy.html';

const LegalConsentModal = ({
  open,
  onAccept,
  onReject,
}) => {
  if (!open || typeof document === 'undefined') {
    return null;
  }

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
            Terms and Conditions
          </h2>
          <p className="legal-consent__subtitle">Please review before continuing</p>
        </div>

        <div
          className="legal-consent__scroll"
          tabIndex={0}
          role="region"
          aria-label="Terms and privacy policy summary"
        >
          <p className="legal-consent__section-title">Terms &amp; Conditions</p>
          <p className="legal-consent__copy">
            Welcome to Super Shyft. Super Shyft is a preventive healthcare platform that enables
            users to access health assessments, diagnostic testing through partner laboratories,
            health insights, and lifestyle recommendations through its mobile application and
            associated services.
          </p>
          <p className="legal-consent__copy">
            By accessing or using the Super Shyft application, website, or services, you agree to
            be bound by these Terms and Conditions. If you do not agree with any part of these
            terms, you should not use the platform.
          </p>
          <p className="legal-consent__copy">
            To use the Super Shyft platform you must be at least 18 years old. Users under 18 may
            only use the platform through a parent or legal guardian. You agree to provide accurate
            and complete information when creating an account or using the services. Super Shyft
            reserves the right to suspend or terminate accounts that provide false or misleading
            information.
          </p>
          <p className="legal-consent__copy">
            Super Shyft provides preventive health assessments, diagnostic blood tests facilitated
            through certified partner laboratories, home sample collection, corporate health camp
            participation, health reports and analytics, and related wellness services. Services may
            change over time.
          </p>

          <p className="legal-consent__section-title">Privacy Policy</p>
          <p className="legal-consent__copy">
            Welcome to SuperShyft - by Fitnastic Health Private Limited. This Privacy Policy is
            subject to the Terms of Use displayed on www.supershyft.com and the SuperShyft web and
            mobile application. The Website and App are owned and operated by Fitnastic Health
            Private Limited.
          </p>
          <p className="legal-consent__copy">
            We are strongly committed to your right to privacy. By accessing/using this Website/App
            and/or by providing your information, you consent to the collection and use of the
            information you disclose in accordance with this Privacy Policy.
          </p>
          <p className="legal-consent__copy">
            Personal information may be collected from visitors, paid members, and corporate
            employees enrolled through their employer. Information may be used to enable
            personalized health reports, biometric insights, consultations, lifestyle guidance,
            Super Club participation, and B2B wellness services as applicable.
          </p>

          <div className="legal-consent__links">
            <a
              className="legal-consent__link"
              href={TERMS_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Full Terms &amp; Conditions
            </a>
            <a
              className="legal-consent__link"
              href={PRIVACY_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Full Privacy Policy
            </a>
          </div>
        </div>

        <div className="legal-consent__actions">
          <button
            type="button"
            className="legal-consent__btn legal-consent__btn--accept"
            onClick={onAccept}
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
