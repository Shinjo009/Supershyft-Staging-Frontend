import React, { useEffect, useMemo, useRef, useState } from 'react';
import './CuraPage.css';
import backgroundSrc from '../../images/cura/background.png';
import backSrc from '../../images/cura/back.svg';
import plusSrc from '../../images/cura/plus.svg';
import micSrc from '../../images/cura/mic.svg';
import sendSrc from '../../images/cura/send.svg';
import attachSrc from '../../images/cura/attach.svg';
import bodyFemaleSrc from '../../images/cura/body-female.svg';
import bodyMaleSrc from '../../images/cura/body-male.svg';
import scoreRingSrc from '../../images/cura/score-ring.svg';
import nutritionAiSrc from '../../images/cura/nutrition-ai.svg';
import nutritionWarningSrc from '../../images/cura/nutrition-warning.svg';
import infoSrc from '../../images/cura/info.svg';
import closeSrc from '../../images/cura/close.svg';
import { fetchLatestAssessmentReport } from '../../services/reportService';
import { buildHomeBloodMarkersFromBloodParametersResponse } from '../../components/HomePage/RiskAnalysisSection';
import {
  buildCuraBloodReportSummary,
  CURA_BLOOD_REPORT_DEMO_SUMMARY,
} from './curaBloodReportSummary';
import {
  getCuraBioAiDemoSummary,
  normalizeCuraGender,
} from './curaBioAiSummary';
import { CURA_NUTRITION_DEMO } from './curaNutritionSummary';
import { buildCuraFreeChatReply } from './curaFreeChatDemo';
import CuraOrb from './CuraOrb';

const CURA_DISCLAIMER_STORAGE_KEY = 'ss_cura_disclaimer_seen';

const hasSeenCuraDisclaimer = () => {
  try {
    return window.localStorage.getItem(CURA_DISCLAIMER_STORAGE_KEY) === '1';
  } catch (error) {
    return false;
  }
};

const markCuraDisclaimerSeen = () => {
  try {
    window.localStorage.setItem(CURA_DISCLAIMER_STORAGE_KEY, '1');
  } catch (error) {
    /* ignore storage failures */
  }
};

const TOPICS = [
  { id: 'blood-report', title: 'Blood Report', desc: 'Understand markers and trends.', tone: 'blue' },
  { id: 'bio-ai', title: 'Bio-AI', desc: 'Explore disease risk analysis and insights.', tone: 'purple' },
  { id: 'nutrition', title: 'Nutrition', desc: 'Explore personalized food guidance.', tone: 'orange' },
  { id: 'health-body', title: 'Health & Body', desc: "See what's going well and what needs attention.", tone: 'green' },
];

const USER_PROMPT_BY_TOPIC = {
  'blood-report': 'Help me understand my latest blood report.',
  'bio-ai': 'Help me understand my latest bio-ai report.',
  nutrition: 'What should i know about my nutrition?',
};

const RichText = ({ parts }) => (
  <>
    {(Array.isArray(parts) ? parts : []).map((part, index) => (
      part?.bold
        ? <strong key={`rt-${index}`}>{part.text}</strong>
        : <span key={`rt-${index}`}>{part?.text}</span>
    ))}
  </>
);

const RiskChip = ({ card }) => (
  <div
    className={`cura-page__risk-card cura-page__risk-card--${card.tone.key}`}
    style={{
      borderColor: card.tone.border,
      boxShadow: `0 10px 15px -3px ${card.tone.shadow}, 0 4px 6px -4px ${card.tone.shadow}`,
    }}
  >
    <p className="cura-page__risk-card-title">{card.title}</p>
    <div className="cura-page__risk-card-row">
      <p className="cura-page__risk-card-score">
        <span>{card.score}</span>
        <span className="cura-page__risk-card-score-max">/100</span>
      </p>
      <span
        className="cura-page__risk-badge"
        style={{
          background: card.tone.badgeBg,
          borderColor: card.tone.badgeBorder,
          color: card.tone.badgeColor,
        }}
      >
        {card.tone.label}
      </span>
    </div>
  </div>
);

const CuraPage = ({ userName = '', userGender = '', onBack, onSeeMarkers }) => {
  const [draft, setDraft] = useState('');
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [activeTopicId, setActiveTopicId] = useState(null);
  const [bloodSummary, setBloodSummary] = useState(CURA_BLOOD_REPORT_DEMO_SUMMARY);
  const [bloodSummaryStatus, setBloodSummaryStatus] = useState('idle');
  const [freeChatMessages, setFreeChatMessages] = useState([]);
  const [disclaimerOpen, setDisclaimerOpen] = useState(() => !hasSeenCuraDisclaimer());
  const composerRef = useRef(null);
  const fileInputRef = useRef(null);
  const chatScrollRef = useRef(null);
  const name = String(userName || '').trim() || 'there';
  const genderKey = normalizeCuraGender(userGender);
  const isBloodChat = activeTopicId === 'blood-report';
  const isBioAiChat = activeTopicId === 'bio-ai';
  const isNutritionChat = activeTopicId === 'nutrition';
  const isFreeChat = activeTopicId === 'free-chat';
  const isChat = isBloodChat || isBioAiChat || isNutritionChat || isFreeChat;
  const bioAiSummary = useMemo(() => getCuraBioAiDemoSummary(genderKey), [genderKey]);
  const bodySrc = genderKey === 'male' ? bodyMaleSrc : bodyFemaleSrc;
  const bodyWidth = genderKey === 'male' ? 137 : 111;
  const bodyHeight = genderKey === 'male' ? 437 : 444;

  useEffect(() => {
    if (!attachMenuOpen) {
      return undefined;
    }

    const handlePointerDown = (event) => {
      if (composerRef.current && !composerRef.current.contains(event.target)) {
        setAttachMenuOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setAttachMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [attachMenuOpen]);

  useEffect(() => {
    if (!isBloodChat) {
      return undefined;
    }

    let cancelled = false;
    setBloodSummary(CURA_BLOOD_REPORT_DEMO_SUMMARY);
    setBloodSummaryStatus('ready');

    (async () => {
      try {
        const { assessmentId, response } = await fetchLatestAssessmentReport(
          (id) => `/reports/${id}/blood-parameters`,
        );
        if (cancelled) {
          return;
        }
        const markers = buildHomeBloodMarkersFromBloodParametersResponse(response, assessmentId);
        setBloodSummary(buildCuraBloodReportSummary(markers));
        setBloodSummaryStatus('ready');
      } catch (error) {
        console.error('Failed to load Cura blood report summary:', error);
        if (!cancelled) {
          setBloodSummary(CURA_BLOOD_REPORT_DEMO_SUMMARY);
          setBloodSummaryStatus('ready');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isBloodChat]);

  useEffect(() => {
    if (!isChat || !chatScrollRef.current) {
      return;
    }
    if (isFreeChat) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
      return;
    }
    chatScrollRef.current.scrollTop = 0;
  }, [isChat, isFreeChat, activeTopicId, bloodSummaryStatus, genderKey, freeChatMessages]);

  const handleAttachFiles = () => {
    setAttachMenuOpen(false);
    fileInputRef.current?.click();
  };

  const sendFreeChatMessage = (rawText) => {
    const text = String(rawText || '').trim();
    if (!text || disclaimerOpen) {
      return;
    }

    setAttachMenuOpen(false);
    setActiveTopicId('free-chat');
    setDraft('');

    setFreeChatMessages((prev) => {
      const exchangeIndex = prev.filter((item) => item.role === 'assistant').length;
      const reply = buildCuraFreeChatReply(text, exchangeIndex);
      return [
        ...prev,
        { id: `user-${Date.now()}`, role: 'user', text },
        {
          id: `bot-${Date.now() + 1}`,
          role: 'assistant',
          reply,
        },
      ];
    });
  };

  const handleBack = () => {
    if (activeTopicId) {
      setActiveTopicId(null);
      setAttachMenuOpen(false);
      setBloodSummary(CURA_BLOOD_REPORT_DEMO_SUMMARY);
      setBloodSummaryStatus('idle');
      setFreeChatMessages([]);
      return;
    }
    onBack?.();
  };

  const handleTopicClick = (topicId) => {
    if (disclaimerOpen) {
      return;
    }
    if (topicId === 'blood-report' || topicId === 'bio-ai' || topicId === 'nutrition') {
      setActiveTopicId(topicId);
      setAttachMenuOpen(false);
      setFreeChatMessages([]);
    }
  };

  const dismissDisclaimer = () => {
    markCuraDisclaimerSeen();
    setDisclaimerOpen(false);
  };

  const summary = bloodSummary?.hasData ? bloodSummary : CURA_BLOOD_REPORT_DEMO_SUMMARY;
  const mainAreasLabel = summary.mainAreasCount === 1 ? '1 Main Area' : `${summary.mainAreasCount} Main Areas`;

  return (
    <div className={`cura-page${isChat ? ' cura-page--chat' : ''}`}>
      <img className="cura-page__bg" src={backgroundSrc} alt="" aria-hidden="true" />

      <header className="cura-page__header">
        <div className="cura-page__header-left">
          <button type="button" className="cura-page__back" onClick={handleBack} aria-label="Back">
            <img src={backSrc} alt="" width={24} height={24} />
          </button>
          <h1 className="cura-page__brand">Cura</h1>
        </div>
        {isBioAiChat ? (
          <button type="button" className="cura-page__header-mic" aria-label="Voice">
            <img src={micSrc} alt="" width={18} height={18} />
          </button>
        ) : null}
        {!isChat ? (
          <button
            type="button"
            className="cura-page__header-info"
            aria-label="Disclaimer"
            onClick={() => setDisclaimerOpen(true)}
          >
            <img src={infoSrc} alt="" width={14} height={14} />
          </button>
        ) : null}
      </header>

      {isBloodChat ? (
        <div className="cura-page__chat" ref={chatScrollRef}>
          <div className="cura-page__chat-thread">
            <div className="cura-page__msg cura-page__msg--user">
              <p>{USER_PROMPT_BY_TOPIC['blood-report']}</p>
            </div>

            <div className="cura-page__msg cura-page__msg--assistant">
              <div className="cura-page__report-card">
                <div className="cura-page__report-head">
                  <h2 className="cura-page__report-title">Your Latest Blood Report</h2>
                  <span className="cura-page__report-count">{`${summary.totalMarkers} markers`}</span>
                </div>

                <div className="cura-page__report-stats">
                  <div className="cura-page__report-stat cura-page__report-stat--outside">
                    <span className="cura-page__report-stat-value">{summary.outsideRange}</span>
                    <span className="cura-page__report-stat-label">Outside Range</span>
                  </div>
                  <div className="cura-page__report-stat cura-page__report-stat--within">
                    <span className="cura-page__report-stat-value">{summary.withinRange}</span>
                    <span className="cura-page__report-stat-label">Within Range</span>
                  </div>
                </div>

                {summary.mainAreasCount > 0 ? (
                  <>
                    <p className="cura-page__report-highlight">
                      Your report highlights <strong>{mainAreasLabel}</strong>:
                    </p>
                    <div className="cura-page__report-areas">
                      {summary.mainAreas.map((area) => (
                        <div key={area.id} className="cura-page__report-area">
                          <p className="cura-page__report-area-title" style={{ color: area.color }}>
                            {area.title}
                          </p>
                          <p className="cura-page__report-area-desc">{area.description}</p>
                        </div>
                      ))}
                    </div>
                  </>
                ) : null}

                <button
                  type="button"
                  className="cura-page__see-markers"
                  onClick={() => onSeeMarkers?.()}
                  disabled={typeof onSeeMarkers !== 'function'}
                >
                  See markers
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {isBioAiChat ? (
        <div className="cura-page__chat" ref={chatScrollRef}>
          <div className="cura-page__chat-thread">
            <div className="cura-page__msg cura-page__msg--user">
              <p>{USER_PROMPT_BY_TOPIC['bio-ai']}</p>
            </div>

            <div className="cura-page__msg cura-page__msg--assistant">
              <div className="cura-page__bio-card">
                <div className="cura-page__bio-intro">
                  <h2 className="cura-page__bio-title">Your Health Risk Overview</h2>
                  <p className="cura-page__bio-sub">
                    Based on your latest Bio-AI analysis, here are the key health risks detected in your profile.
                  </p>
                </div>

                <div className="cura-page__bio-score">
                  <div className="cura-page__bio-score-copy">
                    <p className="cura-page__bio-score-label">
                      Overall Health
                      <br />
                      Score
                    </p>
                    <span className="cura-page__bio-score-badge">{bioAiSummary.overallLabel}</span>
                  </div>
                  <div className="cura-page__bio-gauge" aria-label={`Overall health score ${bioAiSummary.overallScore} out of 100`}>
                    <img
                      className="cura-page__bio-gauge-ring"
                      src={scoreRingSrc}
                      alt=""
                      width={125}
                      height={131}
                      aria-hidden="true"
                    />
                    <div className="cura-page__bio-gauge-value">
                      <span>{bioAiSummary.overallScore}</span>
                      <span className="cura-page__bio-gauge-max">/100</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="cura-page__snapshot-head">
              <h3 className="cura-page__snapshot-title">
                Your <span>Health Snapshot</span>
              </h3>
              <span className="cura-page__snapshot-date">{bioAiSummary.snapshotDate}</span>
            </div>

            <div className={`cura-page__snapshot cura-page__snapshot--${genderKey}`}>
              <div className="cura-page__snapshot-glow" aria-hidden="true" />
              <div className="cura-page__snapshot-body" aria-hidden="true">
                <img src={bodySrc} alt="" width={bodyWidth} height={bodyHeight} />
              </div>
              <div className="cura-page__snapshot-col cura-page__snapshot-col--left">
                {bioAiSummary.leftCards.map((card) => (
                  <RiskChip key={card.id} card={card} />
                ))}
              </div>
              <div className="cura-page__snapshot-col cura-page__snapshot-col--right">
                {bioAiSummary.rightCards.map((card) => (
                  <RiskChip key={card.id} card={card} />
                ))}
              </div>
            </div>

            <div className="cura-page__msg cura-page__msg--assistant">
              <div className="cura-page__bio-summary">
                <p>
                  {bioAiSummary.summaryParts.map((part, index) => (
                    part.bold ? <strong key={`s-${index}`}>{part.text}</strong> : <span key={`s-${index}`}>{part.text}</span>
                  ))}
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {isNutritionChat ? (
        <div className="cura-page__chat" ref={chatScrollRef}>
          <div className="cura-page__chat-thread">
            <div className="cura-page__msg cura-page__msg--user">
              <p>{USER_PROMPT_BY_TOPIC.nutrition}</p>
            </div>

            <div className="cura-page__msg cura-page__msg--assistant">
              <div className="cura-page__nutrition-card">
                <div className="cura-page__nutrition-intro">
                  <h2 className="cura-page__nutrition-title">{CURA_NUTRITION_DEMO.title}</h2>
                  <p className="cura-page__nutrition-sub">{CURA_NUTRITION_DEMO.subtitle}</p>
                </div>

                <div className="cura-page__nutrition-section-head">
                  <img src={nutritionAiSrc} alt="" width={24} height={24} aria-hidden="true" />
                  <h3 className="cura-page__nutrition-section-title">Recommended Foods</h3>
                </div>

                <div className="cura-page__nutrition-groups">
                  {CURA_NUTRITION_DEMO.recommended.map((group) => (
                    <div key={group.id} className="cura-page__nutrition-group">
                      <p className="cura-page__nutrition-group-title" style={{ color: group.color }}>
                        {group.title}
                      </p>
                      <p className="cura-page__nutrition-group-desc">{group.description}</p>
                    </div>
                  ))}
                </div>

                <div className="cura-page__nutrition-limit">
                  <div className="cura-page__nutrition-limit-head">
                    <span className="cura-page__nutrition-limit-icon" aria-hidden="true">
                      <img src={nutritionWarningSrc} alt="" width={16} height={16} />
                    </span>
                    <h3 className="cura-page__nutrition-limit-title">Limit or avoid</h3>
                  </div>
                  <ul className="cura-page__nutrition-limit-list">
                    {CURA_NUTRITION_DEMO.limitAvoid.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {isFreeChat ? (
        <div className="cura-page__chat" ref={chatScrollRef}>
          <div className="cura-page__chat-thread">
            {freeChatMessages.map((message) => {
              if (message.role === 'user') {
                return (
                  <div key={message.id} className="cura-page__msg cura-page__msg--user">
                    <p>{message.text}</p>
                  </div>
                );
              }

              const reply = message.reply || {};
              return (
                <div key={message.id} className="cura-page__free-reply">
                  {reply.type === 'steps' ? (
                    <div className="cura-page__msg cura-page__msg--assistant">
                      <div className="cura-page__bot-bubble cura-page__bot-bubble--steps">
                        <p className="cura-page__bot-intro">
                          <RichText parts={reply.intro} />
                        </p>
                        <div className="cura-page__bot-steps">
                          {(reply.steps || []).map((step, index) => (
                            <div key={step.id} className="cura-page__bot-step">
                              <div className="cura-page__bot-step-head">
                                <span className="cura-page__bot-step-num">{index + 1}</span>
                                <p className="cura-page__bot-step-title">{step.title}</p>
                              </div>
                              <p className="cura-page__bot-step-body">{step.body}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="cura-page__msg cura-page__msg--assistant">
                        <div className="cura-page__bot-bubble cura-page__bot-bubble--text">
                          {(reply.paragraphs || []).map((paragraph, paragraphIndex) => (
                            <p key={`${message.id}-p-${paragraphIndex}`}>
                              <RichText parts={paragraph} />
                            </p>
                          ))}
                        </div>
                      </div>
                      {Array.isArray(reply.suggestions) && reply.suggestions.length > 0 ? (
                        <div className="cura-page__suggestions">
                          {reply.suggestions.map((suggestion) => (
                            <button
                              key={suggestion}
                              type="button"
                              className="cura-page__suggestion"
                              onClick={() => sendFreeChatMessage(suggestion)}
                            >
                              {suggestion}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {!isChat ? (
        <div className="cura-page__body">
          <div className="cura-page__hero">
            <h2 className="cura-page__hello">{`Hello ${name}!`}</h2>
            <p className="cura-page__sub">How can I help you understand your health better?</p>
          </div>

          <CuraOrb />

          <div className="cura-page__topics">
            {TOPICS.map((topic) => (
              <button
                key={topic.id}
                type="button"
                className={`cura-page__topic cura-page__topic--${topic.tone}`}
                onClick={() => handleTopicClick(topic.id)}
              >
                <span className="cura-page__topic-title">{topic.title}</span>
                <span className="cura-page__topic-desc">{topic.desc}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <form
        ref={composerRef}
        className="cura-page__composer"
        onSubmit={(event) => {
          event.preventDefault();
          sendFreeChatMessage(draft);
        }}
      >
        {attachMenuOpen ? (
          <div className="cura-page__attach-menu" role="menu" aria-label="Add options">
            <button
              type="button"
              className="cura-page__attach-option"
              role="menuitem"
              onClick={handleAttachFiles}
            >
              <span className="cura-page__attach-icon" aria-hidden="true">
                <img src={attachSrc} alt="" width={24} height={29} />
              </span>
              <span className="cura-page__attach-label">Attach files</span>
            </button>
          </div>
        ) : null}

        <input
          ref={fileInputRef}
          className="cura-page__file-input"
          type="file"
          multiple
          tabIndex={-1}
          aria-hidden="true"
          onChange={() => {
            /* file selection wired for UI; upload flow comes later */
          }}
        />

        <div className="cura-page__input-bar">
          <button
            type="button"
            className="cura-page__icon-btn"
            aria-label="Add"
            aria-expanded={attachMenuOpen}
            aria-haspopup="menu"
            disabled={disclaimerOpen}
            onClick={() => setAttachMenuOpen((open) => !open)}
          >
            <img src={plusSrc} alt="" width={20} height={20} />
          </button>
          <input
            className="cura-page__input"
            type="text"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={isChat ? 'Ask about your health…' : 'Ask CURA about your health…'}
            aria-label={isChat ? 'Ask about your health' : 'Ask CURA about your health'}
            disabled={disclaimerOpen}
          />
          <button type="button" className="cura-page__mic" aria-label="Voice" disabled={disclaimerOpen}>
            <img src={micSrc} alt="" width={16} height={16} />
          </button>
          <button type="submit" className="cura-page__send" aria-label="Send" disabled={disclaimerOpen}>
            <img src={sendSrc} alt="" width={16} height={16} />
          </button>
        </div>

        {isChat ? (
          <p className="cura-page__disclaimer">*Cura is not an expert in medical/diagnostic fields</p>
        ) : (
          <p className="cura-page__disclaimer cura-page__disclaimer--home">
            An AI-powered health information chatbot, not a doctor/medical professional.
          </p>
        )}
      </form>

      {disclaimerOpen && !isChat ? (
        <div className="cura-page__disclaimer-overlay" role="presentation">
          <div
            className="cura-page__disclaimer-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cura-disclaimer-title"
          >
            <button
              type="button"
              className="cura-page__disclaimer-close"
              onClick={dismissDisclaimer}
              aria-label="Close"
            >
              <img src={closeSrc} alt="" width={9} height={9} />
            </button>
            <div className="cura-page__disclaimer-body">
              <div className="cura-page__disclaimer-heading">
                <h2 id="cura-disclaimer-title">DISCLAIMER</h2>
                <p>Please read before proceeding</p>
              </div>
              <p className="cura-page__disclaimer-copy">
                CURA is an AI-powered health information chatbot. It is not a doctor or medical professional.
              </p>
              <button
                type="button"
                className="cura-page__disclaimer-cta"
                onClick={dismissDisclaimer}
              >
                Read More
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default CuraPage;
