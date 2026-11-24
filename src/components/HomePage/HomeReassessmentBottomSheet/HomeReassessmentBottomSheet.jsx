import React, { useEffect } from 'react';
import HealthAssessmentCtaRow from '../HealthAssessmentCtaRow';
import './HomeReassessmentBottomSheet.css';

const BloodVialIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
    <path
      d="M5.25 1.166H8.75M5.833 1.166V3.208L3.792 6.417C3.354 7.117 3.208 7.933 3.208 8.75V10.792C3.208 11.913 4.12 12.833 5.25 12.833H8.75C9.88 12.833 10.792 11.913 10.792 10.792V8.75C10.792 7.933 10.646 7.117 10.208 6.417L8.167 3.208V1.166"
      stroke="white"
      strokeWidth="1.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M4.083 9.333H9.917" stroke="white" strokeWidth="1.1" strokeLinecap="round" />
  </svg>
);

const ChevronRightIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="8" height="16" viewBox="0 0 8 16" fill="none" aria-hidden="true">
    <path
      d="M1.5 3.5L5.5 8L1.5 12.5"
      stroke="#9A9A9A"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * Bottom sheet for returning users on a new assessment cycle.
 * Scenario 1 (questionnaire done): blood-collection row only.
 * Scenario 2 (questionnaire pending): blood-collection row + Update Health Assessment + info toggle.
 * Scenario 3 (slot lapsed / sample collected, questionnaire pending): Update CTA without a scheduled slot.
 */
const HomeReassessmentBottomSheet = ({
  visible,
  collectionDateLabel = '',
  collectionComplete = false,
  showBloodCollectionRow = true,
  showUpdateAssessment = false,
  updateAssessmentLabel = 'Update Health Assessment',
  updateAssessmentInfoText = 'Your Bio-AI Report will be generated only after you update the Health Assessment',
  onUpdateAssessment,
  onViewDetails,
}) => {
  const showViewDetails = Boolean(onViewDetails) && !collectionComplete;

  useEffect(() => {
    if (!visible || typeof document === 'undefined') {
      return undefined;
    }
    document.body.classList.add('ss-reassessment-sheet-open');
    if (showUpdateAssessment) {
      document.body.classList.add('ss-reassessment-update-open');
    }
    return () => {
      document.body.classList.remove('ss-reassessment-sheet-open');
      document.body.classList.remove('ss-reassessment-update-open');
    };
  }, [visible, showUpdateAssessment]);

  if (!visible) {
    return null;
  }

  return (
    <div
      className={`home-reassessment-sheet${showUpdateAssessment ? ' home-reassessment-sheet--with-update' : ''}${!showBloodCollectionRow ? ' home-reassessment-sheet--update-only' : ''}`}
      role="region"
      aria-label="Blood collection and health assessment"
    >
      {showBloodCollectionRow ? (
        <div className="home-reassessment-sheet__blood-row">
          <div className="home-reassessment-sheet__blood-main">
            <div className="home-reassessment-sheet__vial" aria-hidden="true">
              <BloodVialIcon />
            </div>
            <div className="home-reassessment-sheet__blood-copy">
              <p className="home-reassessment-sheet__blood-title">
                {collectionComplete ? 'Sample Collected' : 'Blood Collection Scheduled'}
              </p>
              {!collectionComplete && collectionDateLabel ? (
                <p className="home-reassessment-sheet__blood-date">{collectionDateLabel}</p>
              ) : null}
            </div>
          </div>
          {showViewDetails ? (
            <button
              type="button"
              className="home-reassessment-sheet__view-details"
              onClick={() => onViewDetails?.()}
            >
              <span>View Details</span>
              <ChevronRightIcon />
            </button>
          ) : null}
        </div>
      ) : null}

      {showUpdateAssessment ? (
        <HealthAssessmentCtaRow
          label={updateAssessmentLabel}
          infoText={updateAssessmentInfoText}
          onClick={onUpdateAssessment}
        />
      ) : null}
    </div>
  );
};

export default HomeReassessmentBottomSheet;
