import React, { useEffect, useMemo, useState } from 'react';
import closeIcon from '../../images/supercare/profile/close.svg';
import calendarIcon from '../../images/supercare/profile/calendar.svg';
import dayPartIcon from '../../images/supercare/profile/day-part.svg';
import clockIcon from '../../images/supercare/profile/clock.svg';
import { getExpertConsultationSlots, rescheduleExpertConsultation } from '../../services/expertsService';
import { getEngagementDetails, rescheduleHomeBloodTest, fetchAvailableSlots, lockSlots, normalizeAvailableSlotsForUi } from '../../services/bookingService';
import { rescheduleCampBloodCollection } from '../../services/engagementsService';
import { getMyProfile } from '../../services/profileService';
import {
  formatApiSlotToDisplay,
  parseCampBloodCollectionSchedule,
  parseOnlineConsultationSchedule,
} from '../../utils/campDoctorOfflineSchedule';
import './RescheduleConsultationSheet.css';

const DAY_PARTS = [
  { id: 'Morning', start: 0, end: 12 },
  { id: 'Noon', start: 12, end: 14 },
  { id: 'Afternoon', start: 14, end: 17 },
  { id: 'Evening', start: 17, end: 24 },
];

const ordinalDay = (day) => {
  const value = Number(day);
  const mod100 = value % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${value}th`;
  if (value % 10 === 1) return `${value}st`;
  if (value % 10 === 2) return `${value}nd`;
  if (value % 10 === 3) return `${value}rd`;
  return `${value}th`;
};

const slotHour = (apiSlot) => {
  const match = String(apiSlot || '').match(/^(\d{1,2}):/);
  return match ? Number(match[1]) : null;
};

const partForSlot = (apiSlot) => {
  const hour = slotHour(apiSlot);
  return DAY_PARTS.find((part) => hour !== null && hour >= part.start && hour < part.end)?.id || 'Morning';
};

const partsForSlots = (slots) => {
  const present = new Set((slots || []).map((slot) => partForSlot(slot.apiSlot)));
  return DAY_PARTS.map((part) => part.id).filter((id) => present.has(id));
};

const formatSlotRange = (apiSlot, durationMinutes) => {
  const match = String(apiSlot || '').match(/^(\d{1,2}):(\d{2})$/);
  const minutes = Number(durationMinutes);
  if (!match || !Number.isFinite(minutes) || minutes <= 0) {
    return formatApiSlotToDisplay(apiSlot);
  }
  const start = Number(match[1]) * 60 + Number(match[2]);
  const end = start + minutes;
  const endApi = `${String(Math.floor(end / 60) % 24).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
  const startLabel = formatApiSlotToDisplay(apiSlot);
  const endLabel = formatApiSlotToDisplay(endApi);
  const startPeriod = startLabel.slice(-2);
  const endPeriod = endLabel.slice(-2);
  if (startPeriod === endPeriod) {
    return `${startLabel.slice(0, -3)} - ${endLabel}`;
  }
  return `${startLabel} - ${endLabel}`;
};

const resolveCabinPayload = (appointment) => {
  if (appointment?.cabin !== undefined && appointment?.cabin !== null && String(appointment.cabin).trim() !== '') {
    return String(appointment.cabin).trim();
  }
  if (appointment?.cabinId) {
    return String(appointment.cabinId);
  }
  const label = String(appointment?.cabinLabel || '').trim();
  const match = label.match(/(\d+)/);
  if (match) {
    return match[1];
  }
  return null;
};

const HOME_DATE_COUNT = 7;
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const buildUpcomingHomeDates = () => {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() + 1);
  return Array.from({ length: HOME_DATE_COUNT }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    const apiDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    return {
      apiDate,
      day: DAY_SHORT[date.getDay()],
      number: date.getDate(),
      month: MONTH_SHORT[date.getMonth()],
    };
  });
};

const resolveHomeSlotTimeId = (slot) => String(
  slot?.stm_id
  || slot?.slot_id
  || slot?.slotId
  || slot?.blood_collection_time_slot_id
  || slot?.time_slot_id
  || slot?.id
  || ''
).trim();

const mapHomeBloodDaySlots = (response) => (
  normalizeAvailableSlotsForUi(response).map((slot) => ({
    apiSlot: String(slot.slot_time || '').slice(0, 5) || slot.displayLabel,
    displaySlot: slot.displayLabel,
    slotTimeId: resolveHomeSlotTimeId(slot),
    durationMinutes: 30,
  }))
);

const applyFirstSlotSelection = (parsed, setter) => {
  const firstDate = parsed.dateOptions[0];
  const firstSlots = firstDate ? (parsed.slotsByDate[firstDate.apiDate] || []) : [];
  const firstPart = partsForSlots(firstSlots)[0] || '';
  const firstSlot = firstSlots.find((slot) => partForSlot(slot.apiSlot) === firstPart);
  setter({
    schedule: parsed,
    selectedDate: firstDate?.apiDate || '',
    selectedPart: firstPart,
    selectedSlotId: firstSlot?.apiSlot || '',
  });
};

const resolveBloodCollectionType = (appointment) => {
  const value = String(appointment?.bloodCollectionType || appointment?.blood_collection_type || '').trim().toLowerCase();
  if (value === 'home' || value === 'home_collection') {
    return 'home_collection';
  }
  return 'camp_collection';
};

const isBloodAppointment = (appointment) => {
  const category = String(appointment?.category || appointment?.appointmentType || '').trim().toLowerCase();
  return category === 'blood' || category === 'blood_test';
};

const RescheduleConsultationSheet = ({ appointment, currentUserId = null, onClose, onSuccess }) => {
  const [schedule, setSchedule] = useState(null);
  const [slotsStatus, setSlotsStatus] = useState('idle');
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedPart, setSelectedPart] = useState('');
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [resolvedUserId, setResolvedUserId] = useState(() => Number(currentUserId) || null);

  const expertType = String(appointment?.expertType || appointment?.category || '').trim().toLowerCase();
  const expertId = appointment?.expertId ?? null;
  const engagementId = appointment?.engagementId ?? appointment?.engagement_id ?? null;
  const bloodAppointment = isBloodAppointment(appointment);
  const bloodCollectionType = resolveBloodCollectionType(appointment);
  const isHomeBlood = bloodAppointment && bloodCollectionType === 'home_collection';

  useEffect(() => {
    if (!bloodAppointment && !expertType) {
      setSlotsStatus('error');
      setError('This appointment cannot be rescheduled.');
      return undefined;
    }

    let active = true;
    setSlotsStatus('loading');
    setError('');

    const applyParsed = (parsed) => {
      if (!active) return;
      applyFirstSlotSelection(parsed, ({ schedule: nextSchedule, selectedDate: nextDate, selectedPart: nextPart, selectedSlotId: nextSlot }) => {
        setSchedule(nextSchedule);
        setSelectedDate(nextDate);
        setSelectedPart(nextPart);
        setSelectedSlotId(nextSlot);
      });
      setSlotsStatus('ready');
    };

    const loadHomeBloodSlots = async (userId, dateKey, existingSchedule = null) => {
      const response = await fetchAvailableSlots({
        members: [
          {
            user_id: Number(userId),
            engagement_id: Number(engagementId),
            blood_collection_date: dateKey,
          },
        ],
      });
      const daySlots = mapHomeBloodDaySlots(response);
      const dates = existingSchedule?.dateOptions || buildUpcomingHomeDates();
      const slotsByDate = {
        ...(existingSchedule?.slotsByDate || {}),
        [dateKey]: daySlots,
      };
      return {
        dateOptions: dates,
        slotsByDate,
        slotDurationMinutes: 30,
        hasCabins: false,
      };
    };

    const loadSlots = async () => {
      if (!bloodAppointment) {
        const data = await getExpertConsultationSlots(expertType, { expertId });
        applyParsed(parseOnlineConsultationSchedule({ data }, expertType));
        return;
      }

      if (isHomeBlood) {
        let userId = Number(currentUserId || appointment?.userId || appointment?.user_id || 0);
        if (!Number.isFinite(userId) || userId <= 0) {
          const profile = await getMyProfile();
          const profileData = profile?.data && typeof profile.data === 'object' ? profile.data : profile;
          userId = Number(profileData?.user_id || profileData?.id || 0);
        }
        if (!Number.isFinite(userId) || userId <= 0) {
          throw new Error('Missing user id for blood test reschedule.');
        }
        if (active) {
          setResolvedUserId(userId);
        }
        const dates = buildUpcomingHomeDates();
        const firstDate = dates[0]?.apiDate;
        const parsed = firstDate
          ? await loadHomeBloodSlots(userId, firstDate, { dateOptions: dates, slotsByDate: {} })
          : { dateOptions: dates, slotsByDate: {}, slotDurationMinutes: 30 };
        applyParsed(parsed);
        return;
      }

      const engagement = await getEngagementDetails(engagementId);
      applyParsed(parseCampBloodCollectionSchedule(engagement));
    };

    loadSlots().catch((loadError) => {
      if (!active) return;
      setSchedule(null);
      setSelectedDate('');
      setSelectedPart('');
      setSelectedSlotId('');
      setSlotsStatus('error');
      setError(loadError?.message || 'Unable to load appointment slots.');
    });

    return () => {
      active = false;
    };
  }, [
    bloodAppointment,
    isHomeBlood,
    expertType,
    expertId,
    engagementId,
    currentUserId,
    appointment?.userId,
    appointment?.user_id,
  ]);

  useEffect(() => {
    const scroller = document.querySelector('.app-scroll');
    if (!scroller) return undefined;
    const previousOverflow = scroller.style.overflow;
    scroller.style.overflow = 'hidden';
    return () => {
      scroller.style.overflow = previousOverflow;
    };
  }, []);

  const dateOptions = schedule?.dateOptions || [];
  const chosenDateOption = dateOptions.find((item) => item.apiDate === selectedDate) || null;
  const daySlots = schedule?.slotsByDate?.[selectedDate] || [];
  const availableParts = partsForSlots(daySlots);
  const visibleSlots = daySlots.filter((slot) => partForSlot(slot.apiSlot) === selectedPart);
  const chosenSlot = daySlots.find((slot) => slot.apiSlot === selectedSlotId) || null;
  const slotDuration = chosenSlot?.durationMinutes || schedule?.slotDurationMinutes || null;
  const chosenDateLabel = chosenDateOption
    ? `${ordinalDay(chosenDateOption.number)} ${chosenDateOption.month}`
    : '';

  const selectDate = (dateKey) => {
    const applyDay = (slots) => {
      const nextPart = partsForSlots(slots)[0] || '';
      const nextSlot = slots.find((slot) => partForSlot(slot.apiSlot) === nextPart);
      setSelectedDate(dateKey);
      setSelectedPart(nextPart);
      setSelectedSlotId(nextSlot?.apiSlot || '');
    };

    if (isHomeBlood && resolvedUserId && (!schedule?.slotsByDate?.[dateKey] || schedule.slotsByDate[dateKey].length === 0)) {
      setSlotsStatus('loading');
      fetchAvailableSlots({
        members: [
          {
            user_id: Number(resolvedUserId),
            engagement_id: Number(engagementId),
            blood_collection_date: dateKey,
          },
        ],
      })
        .then((response) => {
          const daySlots = mapHomeBloodDaySlots(response);
          setSchedule((current) => ({
            ...(current || {}),
            dateOptions: current?.dateOptions || buildUpcomingHomeDates(),
            slotsByDate: {
              ...(current?.slotsByDate || {}),
              [dateKey]: daySlots,
            },
          }));
          applyDay(daySlots);
          setSlotsStatus('ready');
        })
        .catch((loadError) => {
          setError(loadError?.message || 'Unable to load appointment slots.');
          setSlotsStatus('error');
        });
      return;
    }

    applyDay(schedule?.slotsByDate?.[dateKey] || []);
  };

  const selectPart = (part) => {
    const nextSlot = daySlots.find((slot) => partForSlot(slot.apiSlot) === part);
    setSelectedPart(part);
    setSelectedSlotId(nextSlot?.apiSlot || '');
  };

  const footerLabel = useMemo(() => {
    if (!chosenSlot) {
      return 'Select a slot';
    }
    const rangeMinutes = bloodAppointment ? 60 : (chosenSlot.durationMinutes || slotDuration);
    return `${chosenDateLabel}  |  ${formatSlotRange(chosenSlot.apiSlot, rangeMinutes)}`;
  }, [bloodAppointment, chosenSlot, chosenDateLabel, slotDuration]);

  const handleConfirm = async () => {
    if (submitting || !chosenSlot || !selectedDate) {
      return;
    }
    if (!Number.isFinite(Number(engagementId)) || Number(engagementId) <= 0) {
      setError('Missing engagement for this appointment.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      let result;
      if (bloodAppointment && isHomeBlood) {
        const slotId = String(chosenSlot.slotTimeId || '').trim();
        const slotLabel = String(chosenSlot.displaySlot || '').trim();
        const lockResponse = await lockSlots({
          members: [
            {
              user_id: Number(resolvedUserId),
              engagement_id: Number(engagementId),
              blood_collection_date: selectedDate,
              blood_collection_time_slot_id: slotId,
              blood_collection_time_slot: slotLabel,
            },
          ],
        });
        const lockMembers = lockResponse?.data?.members || lockResponse?.members || [];
        const failedLock = lockMembers.find((member) => {
          const status = String(member?.status || '').toLowerCase();
          return status && status !== 'success';
        });
        if (failedLock) {
          throw new Error(failedLock.message || 'Could not lock the selected slot. Please try again.');
        }
        result = await rescheduleHomeBloodTest({
          userId: resolvedUserId,
          engagementId,
          date: selectedDate,
          slotId,
          slotLabel,
        });
      } else if (bloodAppointment) {
        const cabin = chosenSlot.cabinKey
          || chosenSlot.cabin
          || (schedule?.cabinsByDate?.[selectedDate] || []).find((item) => (
            (item.availableSlots || []).some((slot) => slot.apiSlot === chosenSlot.apiSlot)
          ))?.key
          || resolveCabinPayload(appointment);
        result = await rescheduleCampBloodCollection({
          engagementId,
          date: selectedDate,
          slot: chosenSlot.apiSlot,
          cabin,
        });
      } else {
        result = await rescheduleExpertConsultation({
          engagementId,
          expertType,
          date: selectedDate,
          slot: chosenSlot.apiSlot,
          cabin: chosenSlot.cabin ?? resolveCabinPayload(appointment),
        });
      }
      if (typeof onSuccess === 'function') {
        onSuccess(result, {
          date: result?.date || result?.blood_collection_date || selectedDate,
          slot: result?.slot || result?.blood_collection_time_slot || chosenSlot.apiSlot,
          cabin: result?.cabin || result?.blood_collection_cabin || chosenSlot.cabinKey || resolveCabinPayload(appointment),
        });
      } else if (typeof onClose === 'function') {
        onClose();
      }
    } catch (err) {
      setError(String(err?.message || 'Unable to reschedule. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="reschedule-sheet">
      <button
        type="button"
        className="reschedule-sheet__backdrop"
        aria-label="Close reschedule"
        onClick={onClose}
      />
      <div className="reschedule-sheet__panel" role="dialog" aria-labelledby="reschedule-appointment-title">
        <button type="button" className="reschedule-sheet__close" onClick={onClose} aria-label="Close">
          <img src={closeIcon} alt="" width="32" height="32" />
        </button>
        <h2 id="reschedule-appointment-title">Reschedule Appointment</h2>
        <div className="reschedule-sheet__form">
          <section>
            <p className="reschedule-sheet__label">
              <span className="reschedule-sheet__icon reschedule-sheet__icon--calendar">
                <img src={calendarIcon} alt="" width="16.6667" height="18.3333" />
              </span>
              Preferred Date
            </p>
            <div className="reschedule-sheet__dates">
              {dateOptions.map((item) => (
                <button
                  key={item.apiDate}
                  type="button"
                  className={item.apiDate === selectedDate ? 'is-selected' : undefined}
                  onClick={() => selectDate(item.apiDate)}
                >
                  <span>{item.day}</span>
                  <strong>{item.number}</strong>
                </button>
              ))}
            </div>
            {slotsStatus === 'loading' ? (
              <p className="reschedule-sheet__status">Loading available slots...</p>
            ) : null}
            {slotsStatus === 'error' ? (
              <p className="reschedule-sheet__status">{error || 'Unable to load appointment slots.'}</p>
            ) : null}
            {slotsStatus === 'ready' && dateOptions.length === 0 ? (
              <p className="reschedule-sheet__status">No appointment slots are available.</p>
            ) : null}
          </section>

          {availableParts.length > 0 ? (
            <section>
              <p className="reschedule-sheet__label">
                <span className="reschedule-sheet__icon reschedule-sheet__icon--day">
                  <img src={dayPartIcon} alt="" width="22" height="21" />
                </span>
                Select part of the day
              </p>
              <div className="reschedule-sheet__parts">
                {availableParts.map((part) => (
                  <button
                    key={part}
                    type="button"
                    className={part === selectedPart ? 'is-selected' : undefined}
                    onClick={() => selectPart(part)}
                  >
                    {part}
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          <section>
            <div className="reschedule-sheet__label-block">
              <p className="reschedule-sheet__label">
                <span className="reschedule-sheet__icon">
                  <img src={clockIcon} alt="" width="20" height="20" />
                </span>
                Preferred Time Slot
              </p>
              {bloodAppointment ? (
                <p className="reschedule-sheet__note">Collection window is of 1 hour</p>
              ) : slotDuration ? (
                <p className="reschedule-sheet__note">{`Each appointment is around ${slotDuration}-minutes`}</p>
              ) : null}
            </div>
            <div className="reschedule-sheet__slots">
              {visibleSlots.map((slot) => (
                <button
                  key={slot.apiSlot}
                  type="button"
                  className={slot.apiSlot === selectedSlotId ? 'is-selected' : undefined}
                  onClick={() => setSelectedSlotId(slot.apiSlot)}
                >
                  {slot.displaySlot}
                </button>
              ))}
            </div>
          </section>
        </div>

        {error && slotsStatus !== 'error' ? (
          <p className="reschedule-sheet__error">{error}</p>
        ) : null}

        <footer className="reschedule-sheet__footer">
          <div>
            <span>Slot selected</span>
            <strong>{footerLabel}</strong>
          </div>
          <button
            type="button"
            className="reschedule-sheet__confirm"
            disabled={!chosenSlot || submitting || slotsStatus !== 'ready'}
            onClick={() => {
              void handleConfirm();
            }}
          >
            {submitting ? 'Saving...' : 'Confirm'}
          </button>
        </footer>
      </div>
    </div>
  );
};

export default RescheduleConsultationSheet;
