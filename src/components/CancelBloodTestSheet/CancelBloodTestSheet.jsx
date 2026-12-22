import React, { useState } from 'react';
import closeIcon from '../../images/supercare/profile/close.svg';
import { cancelHomeBloodTest } from '../../services/bookingService';
import { getMyProfile } from '../../services/profileService';
import './CancelBloodTestSheet.css';

const resolveProfileUserId = (profileResponse) => {
  const profile = profileResponse?.data && typeof profileResponse.data === 'object'
    ? profileResponse.data
    : profileResponse;
  const userId = Number(profile?.user_id || profile?.id || 0);
  return Number.isFinite(userId) && userId > 0 ? userId : null;
};

const CancelBloodTestSheet = ({ appointment, onClose, onSuccess }) => {
  const [step, setStep] = useState('remarks');
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const trimmedRemarks = remarks.trim();
  const engagementId = Number(appointment?.engagementId ?? appointment?.engagement_id);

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
      setError('Missing engagement for this blood test.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const profile = await getMyProfile({ forceRefresh: true });
      const userId = resolveProfileUserId(profile);
      if (!userId) {
        throw new Error('Unable to load your account. Please sign in again.');
      }
      await cancelHomeBloodTest({
        userId,
        engagementId,
        remarks: trimmedRemarks,
      });
      if (typeof onSuccess === 'function') {
        await onSuccess();
      }
    } catch (submitError) {
      setError(submitError?.message || 'Unable to cancel this blood test.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="cancel-blood-sheet" role="dialog" aria-modal="true" aria-labelledby="cancel-blood-sheet-title">
      <button
        type="button"
        className="cancel-blood-sheet__backdrop"
        aria-label="Close cancel blood test"
        onClick={onClose}
        disabled={submitting}
      />
      <div className="cancel-blood-sheet__panel">
        <button
          type="button"
          className="cancel-blood-sheet__close"
          aria-label="Close"
          onClick={onClose}
          disabled={submitting}
        >
          <img src={closeIcon} alt="" width="16" height="16" />
        </button>

        <h2 id="cancel-blood-sheet-title">
          {step === 'confirm' ? 'Confirm cancellation' : 'Cancel blood test'}
        </h2>

        {step === 'remarks' ? (
          <>
            <p className="cancel-blood-sheet__copy">
              Tell us why you want to cancel this blood collection.
            </p>
            <label className="cancel-blood-sheet__label" htmlFor="cancel-blood-remarks">
              Reason
            </label>
            <textarea
              id="cancel-blood-remarks"
              className="cancel-blood-sheet__textarea"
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
            <p className="cancel-blood-sheet__copy">
              This will cancel your scheduled blood collection. Please confirm to continue.
            </p>
            <div className="cancel-blood-sheet__summary">
              <span>Reason</span>
              <strong>{trimmedRemarks}</strong>
            </div>
          </>
        )}

        {error ? <p className="cancel-blood-sheet__error">{error}</p> : null}

        <div className="cancel-blood-sheet__actions">
          {step === 'confirm' ? (
            <button
              type="button"
              className="cancel-blood-sheet__btn cancel-blood-sheet__btn--ghost"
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
              className="cancel-blood-sheet__btn cancel-blood-sheet__btn--ghost"
              onClick={onClose}
              disabled={submitting}
            >
              Close
            </button>
          )}
          <button
            type="button"
            className="cancel-blood-sheet__btn cancel-blood-sheet__btn--danger"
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

export default CancelBloodTestSheet;
