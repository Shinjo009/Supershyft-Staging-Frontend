import React, { useState } from 'react';
import closeIcon from '../../images/supercare/profile/close.svg';
import { cancelExpertConsultation } from '../../services/expertsService';
import { resolveConsultationCancelExpertType } from '../../utils/myConsultationsAppointments';
import './CancelConsultationSheet.css';

const CancelConsultationSheet = ({ appointment, onClose, onSuccess }) => {
  const [step, setStep] = useState('remarks');
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const trimmedRemarks = remarks.trim();
  const engagementId = Number(appointment?.engagementId ?? appointment?.engagement_id);
  const expertType = resolveConsultationCancelExpertType(appointment);
  const consultationLabel = expertType === 'nutritionist'
    ? 'nutrition consultation'
    : 'doctor consultation';

  const goToConfirm = () => {
    if (!trimmedRemarks) {
      setError('Please enter a reason for cancellation.');
      return;
    }
    setError('');
    setStep('confirm');
  };

  const handleConfirm = async () => {
    if (!trimmedRemarks) {
      setError('Please enter a reason for cancellation.');
      setStep('remarks');
      return;
    }
    if (!Number.isInteger(engagementId) || engagementId <= 0) {
      setError('Missing engagement for this consultation.');
      return;
    }
    if (!expertType) {
      setError('This consultation cannot be cancelled.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await cancelExpertConsultation({
        engagementId,
        expertType,
      });
      if (typeof onSuccess === 'function') {
        await onSuccess();
      }
    } catch (submitError) {
      setError(submitError?.message || 'Unable to cancel this consultation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="cancel-consultation-sheet" role="dialog" aria-modal="true" aria-labelledby="cancel-consultation-sheet-title">
      <button
        type="button"
        className="cancel-consultation-sheet__backdrop"
        aria-label="Close cancel consultation"
        onClick={onClose}
        disabled={submitting}
      />
      <div className="cancel-consultation-sheet__panel">
        <button
          type="button"
          className="cancel-consultation-sheet__close"
          aria-label="Close"
          onClick={onClose}
          disabled={submitting}
        >
          <img src={closeIcon} alt="" width="16" height="16" />
        </button>

        <h2 id="cancel-consultation-sheet-title">
          {step === 'confirm' ? 'Confirm cancellation' : 'Cancel consultation'}
        </h2>

        {step === 'remarks' ? (
          <>
            <p className="cancel-consultation-sheet__copy">
              Tell us why you want to cancel this {consultationLabel}.
            </p>
            <label className="cancel-consultation-sheet__label" htmlFor="cancel-consultation-remarks">
              Reason
            </label>
            <textarea
              id="cancel-consultation-remarks"
              className="cancel-consultation-sheet__textarea"
              value={remarks}
              maxLength={1200}
              rows={4}
              placeholder="Enter cancellation reason"
              onChange={(event) => {
                setRemarks(event.target.value);
                if (error) {
                  setError('');
                }
              }}
            />
          </>
        ) : (
          <>
            <p className="cancel-consultation-sheet__copy">
              This will cancel your scheduled {consultationLabel}. Please confirm to continue.
            </p>
            <div className="cancel-consultation-sheet__summary">
              <span>Reason</span>
              <strong>{trimmedRemarks}</strong>
            </div>
          </>
        )}

        {error ? <p className="cancel-consultation-sheet__error">{error}</p> : null}

        <div className="cancel-consultation-sheet__actions">
          {step === 'confirm' ? (
            <button
              type="button"
              className="cancel-consultation-sheet__btn cancel-consultation-sheet__btn--ghost"
              onClick={() => {
                setError('');
                setStep('remarks');
              }}
              disabled={submitting}
            >
              Back
            </button>
          ) : (
            <button
              type="button"
              className="cancel-consultation-sheet__btn cancel-consultation-sheet__btn--ghost"
              onClick={onClose}
              disabled={submitting}
            >
              Close
            </button>
          )}
          <button
            type="button"
            className="cancel-consultation-sheet__btn cancel-consultation-sheet__btn--danger"
            disabled={submitting || (step === 'remarks' && !trimmedRemarks)}
            onClick={() => {
              if (step === 'remarks') {
                goToConfirm();
                return;
              }
              void handleConfirm();
            }}
          >
            {step === 'remarks' ? 'Continue' : submitting ? 'Cancelling...' : 'Confirm cancel'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default CancelConsultationSheet;
