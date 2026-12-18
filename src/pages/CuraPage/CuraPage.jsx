import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './CuraPage.css';
import backSrc from '../../images/cura/back-figma.svg';
import plusSrc from '../../images/cura/plus.svg';
import micSrc from '../../images/cura/mic.svg';
import sendSrc from '../../images/cura/send.svg';
import attachSrc from '../../images/cura/attach.svg';
import bodyFemaleSrc from '../../images/cura/body-female.svg';
import bodyMaleSrc from '../../images/cura/body-male.svg';
import bodyWireframeSrc from '../../images/cura/body-wireframe.svg';
import scoreRingSrc from '../../images/cura/score-ring.svg';
import ageRingActualSrc from '../../images/cura/age-ring-actual.png';
import ageRingBioSrc from '../../images/cura/age-ring-bio.png';
import healthDotSrc from '../../images/cura/dot-cyan.svg';
import areaBulletSrc from '../../images/cura/area-bullet.svg';
import bloodDropsSrc from '../../images/cura/blood-drops.svg';
import markerDividerSrc from '../../images/cura/marker-divider.svg';
import clipboardListSrc from '../../images/cura/clipboard-list.svg';
import infoSrc from '../../images/cura/info-figma.svg';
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
import {
  NUTRITION_PROMPT,
  normalizeCuraNutritionReply,
} from './curaNutritionSummary';
import {
  HEALTH_BODY_PROMPT,
  mapHealthExplanationCategoryDetail,
  mapHealthExplanationToBodyView,
} from './mapHealthExplanationView';
import { loadHealthView, peekHealthView, prepareHealthView } from '../../services/curaHealthViewStore';
import { streamCuraChat } from '../../services/curaChatStream';
import { RISK_BANDS } from './curaRiskBands';
import { createReveal, prefersReducedMotion } from './curaReveal';
import CuraListening from './CuraListening';
import { CuraHomeLoading, CuraNewUserHome, CuraNewUserStep } from './CuraNewUser';
import { joinDraft, startDictation } from './curaSpeech';
import {
  THINKING_LINES, isWritingStage, lineForStage, stageOf,
} from './curaThinking';
import { buildHealthAreaContextRef, mergeHealthThread } from './curaHealthThread';
import CuraOrb from './CuraOrb';
import { fetchCuraConversation } from '../../services/curaService';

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
  {
    id: 'health-body',
    title: 'My Health & Body',
    desc: 'Discover what your health results mean for you.',
    tone: 'cyan',
  },
  {
    id: 'nutrition',
    title: 'Better Nutrition',
    desc: 'Explore food choices that support your health.',
    tone: 'violet',
  },
];

const USER_PROMPT_BY_TOPIC = {
  'blood-report': 'Help me understand my latest blood report.',
  'bio-ai': 'Help me understand my latest bio-ai report.',
  nutrition: NUTRITION_PROMPT,
  'health-body': HEALTH_BODY_PROMPT,
};

const RichText = ({ parts }) => (
  <>
    {(Array.isArray(parts) ? parts : []).map((part, index) => (
      part?.bold
        ? <strong key={`rt-${index}`} className="cura-page__md-bold">{part.text}</strong>
        : <span key={`rt-${index}`} className="cura-page__md-text">{part?.text}</span>
    ))}
  </>
);

const THINKING_LINE_MS = 3500;

const ThinkingLine = ({ stage }) => {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    // Only ever moves forward, even if CURA goes back to read something else.
    const moveTo = (next) => setIndex((current) => Math.max(current, next));
    moveTo(lineForStage(stage));
    if (!isWritingStage(stage)) {
      return undefined;
    }
    const timer = setTimeout(() => moveTo(THINKING_LINES.length - 1), THINKING_LINE_MS);
    return () => clearTimeout(timer);
  }, [stage]);

  const line = THINKING_LINES[index];
  return (
    <div className="cura-page__thinking" role="status">
      <span className="cura-page__thinking-dots" aria-hidden="true"><i /><i /><i /></span>
      <span key={line} className="cura-page__thinking-line">{line}</span>
    </div>
  );
};

const ReplySections = ({ sections }) => sections.map((section, index) => {
  const key = `${section.kind}-${index}`;
  if (section.kind === 'heading') {
    return <h3 key={key} className="cura-page__reply-heading">{section.text}</h3>;
  }
  if (section.kind === 'paragraph') {
    return <p key={key}><RichText parts={section.parts} /></p>;
  }
  const List = section.kind === 'numbers' ? 'ol' : 'ul';
  return (
    <List key={key} className={`cura-page__reply-list cura-page__reply-list--${section.kind}`}>
      {section.items.map((item, itemIndex) => (
        <li key={`${key}-${itemIndex}`}><RichText parts={item} /></li>
      ))}
    </List>
  );
});

const formatRupees = (value) => (
  typeof value === 'number' ? `₹${Math.round(value).toLocaleString('en-IN')}` : ''
);

// Packages from SuperShyft's package list. Tapping one opens its details page.
const CuraPackageCards = ({ packages, onOpen }) => (
  <ul className="cura-page__packages" aria-label="Packages">
    {packages.map((pkg) => {
      const shown = pkg.matchedTests.slice(0, 3);
      const more = pkg.testCount - shown.length;
      const tests = shown.length
        ? `${shown.join(', ')}${more > 0 ? ` + ${more} more` : ''}`
        : (pkg.testCount ? `${pkg.testCount} tests` : '');
      return (
        <li key={pkg.id}>
          <button type="button" className="cura-page__package" onClick={() => onOpen?.(pkg)}>
            <span className="cura-page__package-top">
              <span className="cura-page__package-name">{pkg.name}</span>
              {pkg.mostPopular ? <span className="cura-page__package-badge">Most popular</span> : null}
            </span>
            {tests ? <span className="cura-page__package-tests">{tests}</span> : null}
            <span className="cura-page__package-bottom">
              <span className="cura-page__package-price">
                {formatRupees(pkg.price)}
                {pkg.originalPrice ? <s>{formatRupees(pkg.originalPrice)}</s> : null}
              </span>
              <span className="cura-page__package-view">
                View
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
              </span>
            </span>
          </button>
        </li>
      );
    })}
  </ul>
);

const CuraBotReply = ({ reply, onSuggestion, onRetry, onOpenPackage, showSuggestions = true }) => {
  const normalized = normalizeCuraNutritionReply(reply || {});
  const suggestions = showSuggestions
    && !normalized.streaming
    && Array.isArray(normalized.suggestions)
    ? normalized.suggestions
    : [];
  const introParts = (normalized.intro || []).filter((part) => String(part?.text || '').trim());
  const closingParts = (normalized.closing || []).filter((part) => String(part?.text || '').trim());
  const steps = Array.isArray(normalized.steps) ? normalized.steps : [];
  const nextSteps = Array.isArray(normalized.nextSteps) ? normalized.nextSteps : [];
  const isStructured = normalized.type === 'steps' || normalized.type === 'structured';
  const hasTextParagraph = (normalized.paragraphs || []).some((paragraph) => (
    (Array.isArray(paragraph) ? paragraph : [])
      .some((part) => String(part?.text || '').trim())
  ));
  const bubbleClass = [
    'cura-page__bot-bubble',
    isStructured ? 'cura-page__bot-bubble--steps' : 'cura-page__bot-bubble--text',
    normalized.type === 'sections' ? 'cura-page__bot-bubble--sections' : '',
    normalized.streaming ? 'cura-page__bot-bubble--streaming' : '',
  ].filter(Boolean).join(' ');

  return (
    <div className="cura-page__free-reply">
      <div className="cura-page__msg cura-page__msg--assistant">
        <div className={bubbleClass}>
          {isStructured ? (
            <>
              {introParts.length ? (
                <p className={`cura-page__bot-intro${nextSteps.length ? ' cura-page__bot-intro--muted' : ''}`}>
                  <RichText parts={introParts} />
                </p>
              ) : null}

              {steps.length > 0 ? (
                <div className={`cura-page__bot-steps${nextSteps.length ? ' cura-page__bot-steps--compact' : ''}`}>
                  {steps.map((step, index) => (
                    <div key={step.id || `step-${index + 1}`} className="cura-page__bot-step">
                      <div className="cura-page__bot-step-head">
                        <span className="cura-page__bot-step-num">{index + 1}</span>
                        <p className={`cura-page__bot-step-title${nextSteps.length ? ' cura-page__bot-step-title--semib' : ''}`}>
                          {step.title}
                        </p>
                      </div>
                      {step.body ? <p className="cura-page__bot-step-body">{step.body}</p> : null}
                    </div>
                  ))}
                </div>
              ) : null}

              {nextSteps.length > 0 ? (
                <div className="cura-page__bot-next">
                  <div className="cura-page__bot-next-head">
                    <span className="cura-page__bot-next-icon" aria-hidden="true">
                      <img src={clipboardListSrc} alt="" width={20} height={20} />
                    </span>
                    <h3>{normalized.nextStepsTitle || 'Next Steps you can take'}</h3>
                  </div>
                  <ul className="cura-page__bot-next-list">
                    {nextSteps.map((item) => (
                      <li key={item}>
                        <img src={areaBulletSrc} alt="" width={5} height={17} aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {closingParts.length ? (
                <p className="cura-page__bot-closing">
                  <RichText parts={closingParts} />
                </p>
              ) : null}
            </>
          ) : normalized.type === 'sections' ? (
            <ReplySections sections={normalized.sections} />
          ) : hasTextParagraph ? (
            (normalized.paragraphs || []).map((paragraph, paragraphIndex) => (
              <p key={`bot-p-${paragraphIndex}`}>
                <RichText parts={paragraph} />
              </p>
            ))
          ) : normalized.streaming ? (
            <ThinkingLine stage={reply?.stage} />
          ) : (
            <p className="cura-page__bot-streaming">No response yet.</p>
          )}
        </div>
      </div>

      {!reply?.streaming && Array.isArray(reply?.packages) && reply.packages.length > 0 ? (
        <CuraPackageCards packages={reply.packages} onOpen={onOpenPackage} />
      ) : null}

      {onRetry ? (
        <button type="button" className="cura-page__health-retry" onClick={onRetry}>
          Try again
        </button>
      ) : null}

      {suggestions.length > 0 ? (
        <div className="cura-page__suggestions">
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className="cura-page__suggestion"
              onClick={() => onSuggestion?.(suggestion)}
            >
              {suggestion}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
};

const HealthAreaChip = ({ area, onSelect }) => {
  const stacked = Array.isArray(area.titleLines);
  return (
    <button
      type="button"
      className={[
        'cura-page__area-chip',
        `cura-page__area-chip--${area.tone}`,
        stacked ? 'cura-page__area-chip--stacked' : '',
      ].filter(Boolean).join(' ')}
      style={area.width ? { minWidth: area.width } : undefined}
      onClick={() => onSelect?.(area.id)}
    >
      <span className="cura-page__area-chip-title">
        {stacked
          ? area.titleLines.map((line) => (
            <span key={`${area.id}-${line}`} className="cura-page__area-chip-line">{line}</span>
          ))
          : area.title}
      </span>
      <span className="cura-page__area-chip-badge">{area.status}</span>
    </button>
  );
};

const AreaReportToggle = ({ count, hasMarkers, expanded, onToggle }) => {
  const content = (
    <>
      <span className="cura-page__area-detail-report-icon" aria-hidden="true">
        <img src={bloodDropsSrc} alt="" width={21.5} height={21.5} />
      </span>
      <span className="cura-page__area-detail-report-copy">
        <span className="cura-page__area-detail-report-title">From your blood report</span>
        {count > 0 ? (
          <span className="cura-page__area-detail-report-hint">
            {expanded
              ? 'Tap to show fewer results'
              : `Tap to see ${count} ${hasMarkers ? 'more ' : ''}${count === 1 ? 'result' : 'results'}`}
          </span>
        ) : null}
      </span>
    </>
  );

  if (count === 0) {
    return <div className="cura-page__area-detail-report">{content}</div>;
  }

  return (
    <button
      type="button"
      className="cura-page__area-detail-report cura-page__area-detail-report--toggle"
      onClick={onToggle}
      aria-expanded={expanded}
    >
      {content}
    </button>
  );
};

const RiskScale = ({ score, band }) => (
  <div
    className="cura-page__risk-scale"
    role="img"
    aria-label={`Score ${score} out of 100, in the ${band.label} band, ${band.min} to ${band.max}`}
  >
    <div className="cura-page__risk-scale-track">
      {RISK_BANDS.map((item) => (
        <span
          key={item.key}
          className={[
            'cura-page__risk-scale-band',
            `cura-page__risk-scale-band--${item.key}`,
            item.key === band.key ? 'is-current' : '',
          ].filter(Boolean).join(' ')}
        />
      ))}
      <i className="cura-page__risk-scale-pin" style={{ left: `${Math.max(1, Math.min(99, Number(score)))}%` }} />
    </div>
    <div className="cura-page__risk-scale-labels">
      {RISK_BANDS.map((item) => (
        <span key={item.key} className={item.key === band.key ? 'is-current' : ''}>{item.label}</span>
      ))}
    </div>
  </div>
);

const MarkerChevron = () => (
  <svg className="cura-page__area-marker-chevron" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const CardBullets = ({ items }) => (
  <ul className="cura-page__area-detail-bullets">
    {items.map((item) => (
      <li key={item}>
        <img src={areaBulletSrc} alt="" width={5} height={17} aria-hidden="true" />
        <span>{item}</span>
      </li>
    ))}
  </ul>
);

const MarkerSection = ({ title, children }) => (
  <div className="cura-page__marker-section">
    <h3 className="cura-page__marker-section-title">{title}</h3>
    {children}
  </div>
);

const CardParagraphs = ({ items }) => items.map((item) => (
  <p key={item} className="cura-page__marker-meaning">{item}</p>
));

const AreaMarkerCard = ({ marker, expanded, onToggle, onOpenExplain }) => {
  const detail = marker.detail;

  return (
    <div
      className={[
        'cura-page__area-marker',
        `cura-page__area-marker--${marker.tone}`,
        marker.riskBand ? `cura-page__area-marker--band-${marker.riskBand.key}` : '',
        expanded ? 'cura-page__area-marker--expanded' : '',
      ].filter(Boolean).join(' ')}
    >
      <button
        type="button"
        className="cura-page__area-marker-head"
        onClick={() => onToggle?.(marker.id)}
        aria-expanded={expanded}
      >
        <div className="cura-page__area-marker-copy">
          <p className="cura-page__area-marker-name">{marker.name}</p>
          <p className="cura-page__area-marker-status">{marker.status}</p>
          <p className="cura-page__area-marker-source">
            <span className={`cura-page__source-tag cura-page__source-tag--${marker.isPredicted ? 'predicted' : 'measured'}`}>
              {marker.isPredicted ? 'Predicted' : 'Measured'}
            </span>
            {marker.date}
          </p>
        </div>
        <div className="cura-page__area-marker-value">
          <span className="cura-page__area-marker-score">
            <strong>{marker.value}</strong>
          </span>
          <span className="cura-page__area-marker-unit">{marker.unit}</span>
        </div>
        <MarkerChevron />
      </button>

      {marker.riskBand ? <RiskScale score={marker.score} band={marker.riskBand} /> : null}

      {expanded && detail ? (
        <div className="cura-page__marker-expand">
          <div className="cura-page__marker-divider" aria-hidden="true">
            <img src={markerDividerSrc} alt="" width={270} height={1} />
          </div>

          <MarkerSection title={detail.whatIsTitle}>
            <CardBullets items={detail.whatIsBullets} />
          </MarkerSection>

          <div className="cura-page__marker-section">
            <h3 className="cura-page__marker-section-title">{detail.timelineTitle}</h3>
            <div className="cura-page__marker-timeline">
              <div className="cura-page__marker-timeline-head">
                <span>{detail.timelineUnit}</span>
                <span className={`cura-page__marker-timeline-badge cura-page__marker-timeline-badge--${marker.tone}`}>
                  <i aria-hidden="true" />
                  {detail.timelineStatus}
                </span>
              </div>
              <div className="cura-page__marker-timeline-chart">
                <div className="cura-page__marker-timeline-values">
                  {detail.timeline.map((point, index) => (
                    <span
                      key={`${point.label}-v`}
                      className={index === detail.timeline.length - 1 ? 'is-latest' : ''}
                    >
                      {point.value}
                    </span>
                  ))}
                </div>
                <div className="cura-page__marker-timeline-track" aria-hidden="true">
                  {detail.timeline.map((point) => (
                    <span
                      key={`${point.label}-pin`}
                      className={`cura-page__marker-timeline-pin cura-page__marker-timeline-pin--${point.tone}`}
                    />
                  ))}
                </div>
                <div className="cura-page__marker-timeline-labels">
                  {detail.timeline.map((point) => (
                    <span key={`${point.label}-l`}>{point.label}</span>
                  ))}
                </div>
              </div>
            </div>
            {detail.labRange ? <p className="cura-page__marker-note">{detail.labRange}</p> : null}
          </div>

          <MarkerSection title={detail.meaningTitle}>
            <CardParagraphs items={detail.meaning} />
          </MarkerSection>

          {detail.whyItMatters.length > 0 ? (
            <MarkerSection title="Why it matters">
              <CardParagraphs items={detail.whyItMatters} />
            </MarkerSection>
          ) : null}

          {detail.factors.length > 0 ? (
            <MarkerSection title={detail.factorsTitle}>
              <CardBullets items={detail.factors} />
              {detail.factorsNote ? <p className="cura-page__marker-note">{detail.factorsNote}</p> : null}
            </MarkerSection>
          ) : null}

          {detail.limits.length > 0 ? (
            <MarkerSection title={detail.limitsTitle}>
              <CardParagraphs items={detail.limits} />
            </MarkerSection>
          ) : null}

          {onOpenExplain && detail.explain.available ? (
            <button
              type="button"
              className="cura-page__marker-explain-open"
              onClick={() => onOpenExplain(marker.id)}
            >
              {detail.explain.userPrompt}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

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

// The chat to show again after someone opens a package from it and comes back.
let resumeConversationId = '';

const CuraPage = ({
  userName = '', userGender = '', meProfile = null, meLoading = false, onBack, onSeeMarkers, onOpenPackages,
  onOpenPackageDetails,
}) => {
  const [draft, setDraft] = useState('');
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [activeTopicId, setActiveTopicId] = useState(null);
  const [activeHealthAreaId, setActiveHealthAreaId] = useState(null);
  const [activeMarkerId, setActiveMarkerId] = useState(null);
  const [healthDepthMessages, setHealthDepthMessages] = useState([]);
  const [expandedReports, setExpandedReports] = useState({});
  const [bloodSummary, setBloodSummary] = useState(CURA_BLOOD_REPORT_DEMO_SUMMARY);
  const [bloodSummaryStatus, setBloodSummaryStatus] = useState('idle');
  const [freeChatMessages, setFreeChatMessages] = useState([]);
  const [healthExplanationView, setHealthExplanationView] = useState(null);
  const [healthExplanationStatus, setHealthExplanationStatus] = useState('idle');
  const [disclaimerOpen, setDisclaimerOpen] = useState(() => !hasSeenCuraDisclaimer());
  const [isChatStreaming, setIsChatStreaming] = useState(false);
  const [disclaimerExpanded, setDisclaimerExpanded] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState('idle'); // idle | starting | recording
  const [voiceNote, setVoiceNote] = useState('');
  const composerRef = useRef(null);
  const fileInputRef = useRef(null);
  const chatScrollRef = useRef(null);
  const readerScrolledRef = useRef(false);
  const markReaderScrolled = () => {
    readerScrolledRef.current = true;
  };
  const conversationIdRef = useRef('');
  const threadOrderRef = useRef(0);
  const chatStreamAbortRef = useRef(null);
  const dictationRef = useRef(null);
  const typedBeforeVoiceRef = useRef('');
  const meDisplayName = String(
    meProfile?.display_name
    || meProfile?.first_name
    || userName
    || '',
  ).trim();
  const homeCopy = meProfile?.home && typeof meProfile.home === 'object'
    ? meProfile.home
    : null;
  const heroHeading = String(
    homeCopy?.heading
    || meProfile?.greeting
    || (meDisplayName ? `Hi ${meDisplayName} 👋` : 'Hi there 👋'),
  ).trim();
  const heroPrimary = String(
    homeCopy?.primary
    || 'How can I help you understand your health better?',
  ).trim();
  const heroSupporting = String(homeCopy?.supporting || '').trim();
  const lastConversation = homeCopy?.last_conversation?.id && String(homeCopy.last_conversation.title || '').trim()
    ? homeCopy.last_conversation
    : null;
  // Only when CURA is sure there are no reports. "unknown" keeps the usual home.
  const newUser = homeCopy?.screen === 'new_user' && homeCopy.new_user ? homeCopy.new_user : null;
  const [newUserSteps, setNewUserSteps] = useState([]);
  const newUserStep = newUser ? newUserSteps.at(-1) : null;
  const starterPrompts = useMemo(() => {
    const starters = meProfile?.starters && typeof meProfile.starters === 'object'
      ? meProfile.starters
      : null;
    if (!starters) {
      return [];
    }
    const personal = Array.isArray(starters.personal) ? starters.personal : [];
    const general = Array.isArray(starters.general) ? starters.general : [];
    return [...personal, ...general]
      .map((item) => String(item?.text || '').trim())
      .filter(Boolean);
  }, [meProfile]);
  const genderKey = normalizeCuraGender(userGender);
  const newUserHint = !newUser || activeTopicId ? '' : (
    (newUserStep?.name === 'find' && newUser.find_test.input_hint)
    || (newUserStep?.name === 'goal' && newUser.goals.input_hint)
    || newUser.input_hint
  );
  const isBloodChat = activeTopicId === 'blood-report';
  const isBioAiChat = activeTopicId === 'bio-ai';
  const isNutritionChat = activeTopicId === 'nutrition';
  const isHealthBodyChat = activeTopicId === 'health-body';
  const isFreeChat = activeTopicId === 'free-chat';
  const isGuide = Boolean(newUserStep) && !activeTopicId;
  const isChat = isGuide || isBloodChat || isBioAiChat || isNutritionChat || isHealthBodyChat || isFreeChat;
  const healthBody = useMemo(
    () => mapHealthExplanationToBodyView(healthExplanationView),
    [healthExplanationView],
  );
  const resolveHealthAreaDetail = useCallback((areaId) => (
    mapHealthExplanationCategoryDetail(healthExplanationView, areaId)
  ), [healthExplanationView]);
  const lastHealthDepth = healthDepthMessages.at(-1) ?? null;
  const healthThread = useMemo(
    () => mergeHealthThread(healthDepthMessages, freeChatMessages),
    [healthDepthMessages, freeChatMessages],
  );
  const lastThreadItem = healthThread.at(-1) ?? null;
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
    if (isFreeChat || isNutritionChat || isHealthBodyChat) {
      const scroller = chatScrollRef.current;
      const questions = scroller.querySelectorAll('.cura-page__msg--user');
      const question = questions[questions.length - 1];
      if (lastThreadItem?.kind === 'depth' || !question) {
        scroller.scrollTop = scroller.scrollHeight;
        return;
      }
      if (readerScrolledRef.current) {
        return;
      }
      // Follow a growing answer only until its question reaches the top, so it can be read from the start.
      const questionTop = question.getBoundingClientRect().top
        - scroller.getBoundingClientRect().top + scroller.scrollTop - 12;
      scroller.scrollTop = Math.min(scroller.scrollHeight, questionTop);
      return;
    }
    chatScrollRef.current.scrollTop = 0;
  }, [
    isChat,
    isFreeChat,
    isNutritionChat,
    isHealthBodyChat,
    activeTopicId,
    bloodSummaryStatus,
    genderKey,
    freeChatMessages,
    healthDepthMessages,
    lastThreadItem,
  ]);

  const handleAttachFiles = () => {
    setAttachMenuOpen(false);
    fileInputRef.current?.click();
  };

  const nextThreadOrder = () => {
    threadOrderRef.current += 1;
    return threadOrderRef.current;
  };

  // Reopens a saved chat, for "pick up where we left off" and after viewing a package.
  const openConversation = async (conversationId) => {
    if (!conversationId) {
      return;
    }
    setActiveTopicId('free-chat');
    conversationIdRef.current = conversationId;
    const waitingId = `bot-${Date.now()}`;
    setFreeChatMessages([{
      id: waitingId,
      order: nextThreadOrder(),
      role: 'assistant',
      reply: { type: 'text', text: '', suggestions: [], streaming: true },
    }]);
    try {
      const detail = await fetchCuraConversation(conversationId);
      const rows = (Array.isArray(detail?.messages) ? detail.messages : [])
        .filter((row) => row && (row.role === 'user' || row.role === 'assistant') && String(row.content || '').trim());
      if (conversationIdRef.current !== conversationId) {
        return;
      }
      setFreeChatMessages(rows.map((row) => (row.role === 'user'
        ? { id: `saved-${row.id}`, order: nextThreadOrder(), role: 'user', text: row.content }
        : {
          id: `saved-${row.id}`,
          order: nextThreadOrder(),
          role: 'assistant',
          reply: { type: 'text', text: row.content, suggestions: [], streaming: false },
        })));
    } catch (error) {
      console.warn('Cura could not open the saved chat', error);
      conversationIdRef.current = '';
      setFreeChatMessages([{
        id: waitingId,
        order: nextThreadOrder(),
        role: 'assistant',
        reply: {
          type: 'text',
          text: "I couldn't open your last chat right now. You can ask me again here.",
          suggestions: [],
          streaming: false,
        },
      }]);
    }
  };

  const openPackageFromChat = (pkg) => {
    if (!pkg?.id || !onOpenPackageDetails) {
      onOpenPackages?.();
      return;
    }
    resumeConversationId = conversationIdRef.current || '';
    onOpenPackageDetails(pkg);
  };

  useEffect(() => {
    // Back from a package opened in this chat: show the same chat again.
    const resumeId = resumeConversationId;
    resumeConversationId = '';
    if (resumeId) {
      openConversation(resumeId);
    }
    // Runs once, when CURA opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sendFreeChatMessage = (
    rawText,
    { useHealthArea = true, topicId = activeTopicId, replaceIds = [] } = {},
  ) => {
    const text = String(rawText || '').trim();
    if (!text || disclaimerOpen || isChatStreaming) {
      return;
    }

    const stayInTopic = topicId === 'nutrition' || topicId === 'health-body';
    setAttachMenuOpen(false);
    if (!stayInTopic) {
      setActiveTopicId('free-chat');
    }
    setDraft('');
    endDictation();

    const userId = `user-${Date.now()}`;
    const botId = `bot-${Date.now() + 1}`;
    const userOrder = nextThreadOrder();
    const botOrder = nextThreadOrder();
    // Only name an area that came from the user's own report, never from demo content.
    const contextRef = isHealthBodyChat && useHealthArea && healthExplanationView
      ? buildHealthAreaContextRef(lastHealthDepth?.areaId)
      : null;
    readerScrolledRef.current = false;
    setFreeChatMessages((prev) => [
      ...prev.filter((item) => !replaceIds.includes(item.id)),
      { id: userId, order: userOrder, role: 'user', text },
      {
        id: botId,
        order: botOrder,
        role: 'assistant',
        reply: {
          type: 'text',
          text: '',
          suggestions: [],
          streaming: true,
        },
      },
    ]);

    if (chatStreamAbortRef.current) {
      chatStreamAbortRef.current.abort();
    }
    const abortController = new AbortController();
    chatStreamAbortRef.current = abortController;
    setIsChatStreaming(true);

    const existingConversationId = conversationIdRef.current;

    const paintBotReply = ({
      text: replyText, suggestions, streaming, stage = '', failed = false, packages = [],
    }) => {
      setFreeChatMessages((prev) => prev.map((item) => (
        item.id === botId
          ? {
            ...item,
            retry: failed ? { text, useHealthArea, replaceIds: [userId, botId] } : null,
            reply: {
              type: 'text',
              text: replyText || '',
              suggestions: Array.isArray(suggestions) ? suggestions : [],
              packages: Array.isArray(packages) ? packages : [],
              streaming: Boolean(streaming),
              stage,
            },
          }
          : item
      )));
    };

    const reveal = prefersReducedMotion()
      ? null
      : createReveal((shownText) => paintBotReply({ text: shownText, streaming: true }));
    abortController.signal.addEventListener('abort', () => reveal?.stop());

    (async () => {
      try {
        const result = await streamCuraChat({
          message: text,
          conversationId: existingConversationId,
          contextRef,
          signal: abortController.signal,
          onUpdate: ({
            conversationId, text: streamedText, suggestions, stage, done,
          }) => {
            if (conversationId) {
              conversationIdRef.current = conversationId;
            }
            if (reveal && streamedText) {
              reveal.add(streamedText);
              return;
            }
            paintBotReply({
              text: streamedText || '',
              suggestions,
              streaming: !done,
              stage: stageOf({ stage }),
            });
          },
        });

        if (result?.conversationId) {
          conversationIdRef.current = result.conversationId;
        }

        await reveal?.done(result?.text || '');
        if (abortController.signal.aborted) {
          return;
        }

        paintBotReply({
          text: result?.text || 'I could not generate a response right now.',
          suggestions: Array.isArray(result?.suggestions) ? result.suggestions : [],
          packages: Array.isArray(result?.packages) ? result.packages : [],
          streaming: false,
          failed: !result?.text,
        });
      } catch (error) {
        if (error?.name === 'AbortError') {
          return;
        }
        reveal?.stop();
        console.warn('Cura chat stream failed', error);
        paintBotReply({
          text: error?.message || 'Something went wrong while contacting Cura. Please try again.',
          suggestions: [],
          streaming: false,
          failed: !error?.dailyLimit,
        });
      } finally {
        // A chat that was left early must not end the loading state of the one that replaced it.
        if (chatStreamAbortRef.current === abortController) {
          chatStreamAbortRef.current = null;
          setIsChatStreaming(false);
        }
      }
    })();
  };

  const handleBack = () => {
    endDictation();
    if (isHealthBodyChat && activeMarkerId) {
      setActiveMarkerId(null);
      return;
    }
    if (isHealthBodyChat && lastThreadItem?.kind === 'depth') {
      setHealthDepthMessages((prev) => {
        const next = prev.slice(0, -1);
        const last = next[next.length - 1] || null;
        setActiveHealthAreaId(last?.areaId || null);
        setActiveMarkerId(null);
        return next;
      });
      return;
    }
    if (activeTopicId) {
      if (chatStreamAbortRef.current) {
        chatStreamAbortRef.current.abort();
        chatStreamAbortRef.current = null;
      }
      conversationIdRef.current = '';
      setIsChatStreaming(false);
      setActiveTopicId(null);
      setActiveHealthAreaId(null);
      setActiveMarkerId(null);
      setHealthDepthMessages([]);
      setAttachMenuOpen(false);
      setBloodSummary(CURA_BLOOD_REPORT_DEMO_SUMMARY);
      setBloodSummaryStatus('idle');
      setHealthExplanationStatus('idle');
      setHealthExplanationView(null);
      setFreeChatMessages([]);
      return;
    }
    if (isGuide) {
      setNewUserSteps((steps) => steps.slice(0, -1));
      return;
    }
    if (chatStreamAbortRef.current) {
      chatStreamAbortRef.current.abort();
      chatStreamAbortRef.current = null;
    }
    conversationIdRef.current = '';
    onBack?.();
  };

  const endDictation = () => {
    dictationRef.current?.cancel();
    dictationRef.current = null;
    setVoiceStatus('idle');
    setVoiceNote('');
  };

  const cancelVoiceInput = () => {
    endDictation();
    setDraft(typedBeforeVoiceRef.current);
  };

  const handleVoiceInput = () => {
    if (disclaimerOpen) {
      return;
    }
    if (dictationRef.current) {
      dictationRef.current.stop();
      return;
    }
    // The words go after anything already typed. The person reads them and presses send.
    const typed = draft;
    typedBeforeVoiceRef.current = typed;
    setAttachMenuOpen(false);
    setVoiceNote('');
    setVoiceStatus('starting');
    dictationRef.current = startDictation({
      onReady: () => setVoiceStatus('recording'),
      onText: (heard) => setDraft(joinDraft(typed, heard)),
      onNotice: setVoiceNote,
      onError: setVoiceNote,
      onEnd: () => {
        dictationRef.current = null;
        setVoiceStatus('idle');
      },
    });
  };

  useEffect(() => () => {
    if (chatStreamAbortRef.current) {
      chatStreamAbortRef.current.abort();
    }
    dictationRef.current?.cancel();
  }, []);

  // Get the results ready while the person is still on the first screen.
  const hasResults = homeCopy?.screen === 'has_results';
  useEffect(() => {
    if (hasResults) {
      prepareHealthView();
    }
  }, [hasResults]);

  const loadHealthExplanation = async () => {
    const ready = peekHealthView();
    if (ready) {
      setHealthExplanationView(ready);
      setHealthExplanationStatus('ready');
      return;
    }
    setHealthExplanationView(null);
    setHealthExplanationStatus('loading');
    try {
      const view = await loadHealthView();
      if (!view || typeof view !== 'object') {
        throw new Error('Health explanation view is empty.');
      }
      setHealthExplanationView(view);
      setHealthExplanationStatus('ready');
    } catch (error) {
      console.warn('Failed to load Cura /api/health-explanation/view', error);
      setHealthExplanationStatus('error');
    }
  };

  const handleTopicClick = (topicId) => {
    if (disclaimerOpen) {
      return;
    }
    if (
      topicId === 'blood-report'
      || topicId === 'bio-ai'
      || topicId === 'nutrition'
      || topicId === 'health-body'
    ) {
      setActiveTopicId(topicId);
      setActiveHealthAreaId(null);
      setActiveMarkerId(null);
      setHealthDepthMessages([]);
      setAttachMenuOpen(false);
      setFreeChatMessages([]);

      if (topicId === 'nutrition') {
        sendFreeChatMessage(NUTRITION_PROMPT, { topicId, useHealthArea: false });
      }

      if (topicId === 'health-body') {
        loadHealthExplanation();
      }
    }
  };

  const handleHealthAreaSelect = (areaId) => {
    if (disclaimerOpen) {
      return;
    }
    if (lastThreadItem?.kind === 'depth'
      && lastThreadItem.entry.type === 'area'
      && lastThreadItem.entry.areaId === areaId) {
      // Already the latest card, so bring it into view instead of adding a copy.
      chatScrollRef.current?.scrollTo({ top: chatScrollRef.current.scrollHeight, behavior: 'smooth' });
      return;
    }
    const order = nextThreadOrder();
    setActiveHealthAreaId(areaId);
    setActiveMarkerId(null);
    setHealthDepthMessages((prev) => [
      ...prev,
      {
        id: `health-area-${areaId}-${Date.now()}`,
        order,
        type: 'area',
        areaId,
      },
    ]);
  };

  const handleReportToggle = (entryId) => {
    setExpandedReports((prev) => ({ ...prev, [entryId]: !prev[entryId] }));
  };

  const handleMarkerToggle = (markerId) => {
    if (disclaimerOpen) {
      return;
    }
    setActiveMarkerId((current) => (current === markerId ? null : markerId));
  };

  const handleMarkerExplainOpen = (markerId) => {
    if (disclaimerOpen || !activeHealthAreaId) {
      return;
    }
    const order = nextThreadOrder();
    setActiveMarkerId(markerId);
    setHealthDepthMessages((prev) => [
      ...prev,
      {
        id: `marker-explain-${markerId}-${Date.now()}`,
        order,
        type: 'explain',
        areaId: activeHealthAreaId,
        markerId,
      },
    ]);
  };

  const dismissDisclaimer = () => {
    markCuraDisclaimerSeen();
    setDisclaimerOpen(false);
    setDisclaimerExpanded(false);
  };

  const summary = bloodSummary?.hasData ? bloodSummary : CURA_BLOOD_REPORT_DEMO_SUMMARY;
  const mainAreasLabel = summary.mainAreasCount === 1 ? '1 Main Area' : `${summary.mainAreasCount} Main Areas`;

  return (
    <div className={`cura-page${isChat ? ' cura-page--chat' : ''}`}>
      <div className="cura-page__bg" aria-hidden="true" />

      <header className="cura-page__header">
        <div className="cura-page__header-left">
          <button type="button" className="cura-page__back" onClick={handleBack} aria-label="Back">
            <img src={backSrc} alt="" width={24} height={24} />
          </button>
          <h1 className="cura-page__brand">Cura</h1>
        </div>
        {isBioAiChat ? (
          <button
            type="button"
            className={[
              'cura-page__header-mic',
              voiceStatus === 'recording' ? 'cura-page__header-mic--recording' : '',
            ].filter(Boolean).join(' ')}
            aria-label={voiceStatus === 'idle' ? 'Voice input' : 'Stop listening'}
            aria-pressed={voiceStatus !== 'idle'}
            disabled={disclaimerOpen}
            onClick={handleVoiceInput}
          >
            <img src={micSrc} alt="" width={18} height={18} />
          </button>
        ) : null}
        {!isChat || isHealthBodyChat ? (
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
        <div className="cura-page__chat" ref={chatScrollRef} onWheel={markReaderScrolled} onTouchMove={markReaderScrolled}>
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
        <div className="cura-page__chat" ref={chatScrollRef} onWheel={markReaderScrolled} onTouchMove={markReaderScrolled}>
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

      {isHealthBodyChat ? (
        <div className="cura-page__chat" ref={chatScrollRef} onWheel={markReaderScrolled} onTouchMove={markReaderScrolled}>
          <div className="cura-page__chat-thread cura-page__chat-thread--health">
            <div className="cura-page__msg cura-page__msg--user">
              <p>{healthBody.userPrompt}</p>
            </div>

            {healthExplanationStatus !== 'ready' || !healthBody.hasResults ? (
              <div className="cura-page__msg cura-page__msg--assistant">
                <div className="cura-page__health-status" role="status">
                  {healthExplanationStatus === 'error' ? (
                    <>
                      <p>We couldn’t load your results. Please check your connection and try again.</p>
                      <button type="button" className="cura-page__health-retry" onClick={loadHealthExplanation}>
                        Try again
                      </button>
                    </>
                  ) : null}
                  {healthExplanationStatus === 'loading' ? <p>Loading your results…</p> : null}
                  {healthExplanationStatus === 'ready' ? (
                    <p>Your results aren’t available yet. They will appear here once your report is ready.</p>
                  ) : null}
                </div>
              </div>
            ) : (
              <>
                {healthBody.hasAges ? (
                  <div className="cura-page__msg cura-page__msg--assistant">
                    <div className="cura-page__age-card">
                      <div className="cura-page__age-intro">
                        <h2 className="cura-page__age-title">Your age, beyond birthdays.</h2>
                        <p className="cura-page__age-sub">
                          Your real age is based on your birth-date, whereas your
                          {' '}
                          <strong>Bio Age</strong>
                          {' '}
                          reflects how healthy your body’s energy and processes look in your reports.
                        </p>
                      </div>

                      <div className="cura-page__age-compare">
                        <div className="cura-page__age-compare-labels" aria-hidden="true">
                          <span className="cura-page__age-label cura-page__age-label--actual">Actual Age</span>
                          <span className="cura-page__age-vs">vs</span>
                          <span className="cura-page__age-label cura-page__age-label--bio">Bio Age</span>
                        </div>

                        <div className="cura-page__age-rings">
                          <div className="cura-page__age-ring cura-page__age-ring--actual">
                            <img
                              className="cura-page__age-ring-asset"
                              src={ageRingActualSrc}
                              alt=""
                              width={134}
                              height={134}
                              aria-hidden="true"
                              draggable={false}
                            />
                            <div className="cura-page__age-ring-value">
                              <span>{healthBody.actualAge}</span>
                              <small>Years</small>
                            </div>
                          </div>
                          <div className="cura-page__age-ring cura-page__age-ring--bio">
                            <img
                              className="cura-page__age-ring-asset"
                              src={ageRingBioSrc}
                              alt=""
                              width={134}
                              height={134}
                              aria-hidden="true"
                              draggable={false}
                            />
                            <div className="cura-page__age-ring-value">
                              <span>{healthBody.bioAge}</span>
                              <small>Years</small>
                            </div>
                          </div>
                        </div>

                        {healthBody.ageComparison ? (
                          <p className="cura-page__age-summary">{healthBody.ageComparison}</p>
                        ) : null}
                      </div>

                      <div className="cura-page__age-meta">
                        <button
                          type="button"
                          className="cura-page__age-link"
                          onClick={() => sendFreeChatMessage('What’s behind my Bio Age?', { useHealthArea: false })}
                          disabled={disclaimerOpen || isChatStreaming}
                        >
                          <img src={healthDotSrc} alt="" width={5} height={5} aria-hidden="true" />
                          <span>What’s behind my Bio Age?</span>
                        </button>
                        {healthBody.assessmentDate ? (
                          <p>{`Bio-AI Health Assessment from ${healthBody.assessmentDate}.`}</p>
                        ) : null}
                      </div>
                    </div>
                  </div>
                ) : null}

                <div className="cura-page__health-snapshot">
                  <div className="cura-page__snapshot-head cura-page__snapshot-head--health">
                    <h3 className="cura-page__snapshot-title">
                      Your
                      {' '}
                      <span>Health Snapshot</span>
                    </h3>
                    <span className="cura-page__snapshot-date">
                      {healthBody.snapshotDate}
                    </span>
                  </div>
                  <p className="cura-page__snapshot-hint">
                    {healthBody.opening
                      || 'Tap on any of the cards to explore in depth about your health areas.'}
                  </p>
                </div>

                <div className="cura-page__anatomy">
                  <div className="cura-page__anatomy-glow" aria-hidden="true" />
                  <div className="cura-page__anatomy-body" aria-hidden="true">
                    <img src={bodyWireframeSrc} alt="" width={137} height={437} />
                  </div>
                  <div className="cura-page__anatomy-col cura-page__anatomy-col--left">
                    {healthBody.leftAreas.map((area) => (
                      <HealthAreaChip
                        key={area.id}
                        area={area}
                        onSelect={handleHealthAreaSelect}
                      />
                    ))}
                  </div>
                  <div className="cura-page__anatomy-col cura-page__anatomy-col--right">
                    {healthBody.rightAreas.map((area) => (
                      <HealthAreaChip
                        key={area.id}
                        area={area}
                        onSelect={handleHealthAreaSelect}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}

            {healthDepthMessages.length === 0 && freeChatMessages.length === 0 ? (
              <div className="cura-page__suggestions cura-page__suggestions--health">
                {healthBody.suggestions.map((suggestion) => (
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

            {healthThread.map(({ kind, entry }) => {
              const isLastInThread = lastThreadItem?.entry.id === entry.id;

              if (kind === 'chat') {
                return entry.role === 'user' ? (
                  <div key={entry.id} className="cura-page__msg cura-page__msg--user">
                    <p>{entry.text}</p>
                  </div>
                ) : (
                  <CuraBotReply
                    key={entry.id}
                    reply={entry.reply}
                    onSuggestion={sendFreeChatMessage}
                    onOpenPackage={openPackageFromChat}
                    showSuggestions={isLastInThread}
                    onRetry={isLastInThread && entry.retry
                      ? () => sendFreeChatMessage(entry.retry.text, entry.retry)
                      : undefined}
                  />
                );
              }

              const areaDetail = resolveHealthAreaDetail(entry.areaId);
              if (!areaDetail) {
                return null;
              }

              if (entry.type === 'area') {
                const isLatestDepth = lastHealthDepth?.id === entry.id;
                // Predictions are not lab results, so they sit apart from the blood report.
                const predictedMarkers = areaDetail.markers.filter((marker) => marker.isPredicted);
                const measuredMarkers = areaDetail.markers.filter((marker) => !marker.isPredicted);
                const visibleMeasured = expandedReports[entry.id]
                  ? [...measuredMarkers, ...(areaDetail.otherMarkers || [])]
                  : measuredMarkers;
                const renderMarker = (marker) => (
                  <AreaMarkerCard
                    key={`${entry.id}-${marker.id}`}
                    marker={marker}
                    expanded={isLatestDepth && activeMarkerId === marker.id}
                    onToggle={isLatestDepth ? handleMarkerToggle : undefined}
                    onOpenExplain={isLatestDepth ? handleMarkerExplainOpen : undefined}
                  />
                );
                return (
                  <React.Fragment key={entry.id}>
                    <div className="cura-page__msg cura-page__msg--user">
                      <p>{areaDetail.userPrompt}</p>
                    </div>

                    <div className="cura-page__msg cura-page__msg--assistant">
                      <div className="cura-page__area-detail-card">
                        <h2 className="cura-page__area-detail-title">{areaDetail.title}</h2>

                        <CardBullets items={areaDetail.bullets} />

                        {areaDetail.fitTogether.length > 0 ? (
                          <MarkerSection title="How your results fit together">
                            <CardParagraphs items={areaDetail.fitTogether} />
                          </MarkerSection>
                        ) : null}

                        {predictedMarkers.length > 0 ? (
                          <div className="cura-page__area-detail-markers">
                            {predictedMarkers.map(renderMarker)}
                          </div>
                        ) : null}

                        <AreaReportToggle
                          count={areaDetail.otherMarkers?.length || 0}
                          hasMarkers={measuredMarkers.length > 0}
                          expanded={Boolean(expandedReports[entry.id])}
                          onToggle={() => handleReportToggle(entry.id)}
                        />

                        {visibleMeasured.length > 0 ? (
                          <div className="cura-page__area-detail-markers">
                            {visibleMeasured.map(renderMarker)}
                          </div>
                        ) : null}

                        {areaDetail.nextSteps.length > 0 ? (
                          <MarkerSection title="What you can do next">
                            <ul className="cura-page__area-steps">
                              {areaDetail.nextSteps.map((step) => (
                                <li key={step.title}>
                                  <strong>{step.title}</strong>
                                  {step.detail ? <span>{step.detail}</span> : null}
                                </li>
                              ))}
                            </ul>
                          </MarkerSection>
                        ) : null}

                        {areaDetail.about ? (
                          <details className="cura-page__area-about">
                            <summary>
                              More about {areaDetail.title}
                              <MarkerChevron />
                            </summary>
                            <p className="cura-page__marker-meaning">{areaDetail.about}</p>
                          </details>
                        ) : null}
                      </div>
                    </div>

                    {isLastInThread ? (
                      <div className="cura-page__suggestions cura-page__suggestions--health">
                        {areaDetail.suggestions.map((suggestion) => (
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
                  </React.Fragment>
                );
              }

              if (entry.type === 'explain') {
                const marker = [...areaDetail.markers, ...areaDetail.otherMarkers]
                  .find((item) => item.id === entry.markerId);
                const explain = marker?.detail?.explain;
                if (!explain) {
                  return null;
                }

                return (
                  <React.Fragment key={entry.id}>
                    <div className="cura-page__msg cura-page__msg--user">
                      <p>{explain.userPrompt}</p>
                    </div>

                    <div className="cura-page__msg cura-page__msg--assistant">
                      <div className="cura-page__marker-explain-card">
                        <p className="cura-page__marker-explain-summary">
                          {(explain.summaryParts || []).map((part, index) => (
                            part.bold
                              ? <strong key={`${entry.id}-ex-s-${index}`}>{part.text}</strong>
                              : (
                                <span
                                  key={`${entry.id}-ex-s-${index}`}
                                  className={part.muted ? 'cura-page__marker-explain-muted' : undefined}
                                >
                                  {part.text}
                                </span>
                              )
                          ))}
                        </p>

                        <div className="cura-page__marker-explain-steps">
                          {explain.steps.map((step, index) => (
                            <div key={`${entry.id}-${step.title}`} className="cura-page__marker-explain-step">
                              <div className="cura-page__marker-explain-step-head">
                                <span className="cura-page__marker-explain-step-num">{index + 1}</span>
                                <h3>{step.title}</h3>
                              </div>
                              {step.body ? <p>{step.body}</p> : null}
                            </div>
                          ))}
                        </div>

                        <div className="cura-page__marker-explain-next">
                          <div className="cura-page__marker-explain-next-head">
                            <span className="cura-page__marker-explain-next-icon" aria-hidden="true">
                              <img src={clipboardListSrc} alt="" width={20} height={20} />
                            </span>
                            <h3>{explain.nextStepsTitle}</h3>
                          </div>
                          <ul className="cura-page__area-detail-bullets">
                            {explain.nextSteps.map((item) => (
                              <li key={`${entry.id}-${item}`}>
                                <img src={areaBulletSrc} alt="" width={5} height={17} aria-hidden="true" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <p className="cura-page__marker-explain-closing">{explain.closing}</p>
                      </div>
                    </div>
                  </React.Fragment>
                );
              }

              return null;
            })}
          </div>
        </div>
      ) : null}

      {isGuide ? (
        <div className="cura-page__chat" key={newUserSteps.length}>
          <div className="cura-new cura-new--step">
            <CuraNewUserStep
              step={newUserStep}
              content={newUser}
              gender={userGender}
              disabled={disclaimerOpen || isChatStreaming}
              onStep={(step) => setNewUserSteps((steps) => [...steps, step])}
              onStartOver={() => setNewUserSteps([])}
              onAsk={(message) => sendFreeChatMessage(message)}
              onOpenPackages={onOpenPackages}
            />
          </div>
        </div>
      ) : null}

      {isNutritionChat || isFreeChat ? (
        <div className="cura-page__chat" ref={chatScrollRef} onWheel={markReaderScrolled} onTouchMove={markReaderScrolled}>
          <div className="cura-page__chat-thread cura-page__chat-thread--nutrition">
            {(() => {
              const lastAssistantId = [...freeChatMessages]
                .reverse()
                .find((item) => item.role === 'assistant')
                ?.id;

              return freeChatMessages.map((message) => {
                if (message.role === 'user') {
                  return (
                    <div key={message.id} className="cura-page__msg cura-page__msg--user">
                      <p>{message.text}</p>
                    </div>
                  );
                }

                return (
                  <CuraBotReply
                    key={message.id}
                    reply={message.reply}
                    onSuggestion={sendFreeChatMessage}
                    onOpenPackage={openPackageFromChat}
                    showSuggestions={message.id === lastAssistantId}
                    onRetry={message.id === lastAssistantId && message.retry
                      ? () => sendFreeChatMessage(message.retry.text, message.retry)
                      : undefined}
                  />
                );
              });
            })()}
          </div>
        </div>
      ) : null}

      {!isChat ? (
        <div className={`cura-page__body${newUser ? ' cura-page__body--new' : ''}`}>
          <div className="cura-page__orb-stage">
            <div className="cura-page__hero">
              <h2 className="cura-page__hello">{heroHeading}</h2>
              {meLoading ? (
                <p className="cura-page__sub cura-page__sub--loading" aria-hidden="true">
                  <i />
                  <i />
                </p>
              ) : (
                <p className="cura-page__sub">{heroPrimary}</p>
              )}
              {heroSupporting ? (
                <p className="cura-page__sub cura-page__sub--supporting">{heroSupporting}</p>
              ) : null}
            </div>
            <CuraOrb />
          </div>

          {lastConversation && !meLoading && voiceStatus === 'idle' ? (
            <button
              type="button"
              className="cura-page__continue"
              disabled={disclaimerOpen}
              onClick={() => openConversation(lastConversation.id)}
            >
              <span className="cura-page__continue-copy">
                <span className="cura-page__continue-label">Continue your last chat</span>
                <span className="cura-page__continue-title">{lastConversation.title}</span>
              </span>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
            </button>
          ) : null}

          {!newUser && !meLoading && starterPrompts.length > 0 ? (
            <div className="cura-page__suggestions cura-page__suggestions--home">
              {starterPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  className="cura-page__suggestion"
                  onClick={() => sendFreeChatMessage(prompt)}
                >
                  {prompt}
                </button>
              ))}
            </div>
          ) : null}

          {newUser && voiceStatus === 'idle' ? (
            <CuraNewUserHome
              content={newUser}
              disabled={disclaimerOpen}
              onStep={(step) => setNewUserSteps([step])}
            />
          ) : null}
          {meLoading && voiceStatus === 'idle' ? <CuraHomeLoading /> : null}
          <div
            className={`cura-page__topics${
              newUser || meLoading || voiceStatus !== 'idle' ? ' is-hidden' : ''
            }`}
          >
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

        {voiceStatus !== 'idle' ? (
          <CuraListening
            ready={voiceStatus === 'recording'}
            words={draft}
            note={voiceNote}
            canSend={!isChatStreaming && Boolean(String(draft || '').trim())}
            onStop={handleVoiceInput}
            onCancel={cancelVoiceInput}
          />
        ) : (
          <div className="cura-page__input-bar">
            {newUser ? null : <button
              type="button"
              className="cura-page__icon-btn"
              aria-label="Add"
              aria-expanded={attachMenuOpen}
              aria-haspopup="menu"
              disabled={disclaimerOpen}
              onClick={() => setAttachMenuOpen((open) => !open)}
            >
              <img src={plusSrc} alt="" width={20} height={20} />
            </button>}
            <input
              className="cura-page__input"
              type="text"
              value={draft}
              onChange={(event) => {
                setVoiceNote('');
                setDraft(event.target.value);
              }}
              placeholder={newUserHint || (!isChat || isHealthBodyChat
                  ? 'Ask CURA about your health…'
                  : 'Ask about your health…')
              }
              aria-label={
                !isChat || isHealthBodyChat
                  ? 'Ask CURA about your health'
                  : 'Ask about your health'
              }
              disabled={disclaimerOpen}
            />
            <button
              type="button"
              className="cura-page__mic"
              aria-label="Voice input"
              disabled={disclaimerOpen}
              onClick={handleVoiceInput}
            >
              <img src={micSrc} alt="" width={16} height={16} />
            </button>
            <button
              type="submit"
              className="cura-page__send"
              aria-label="Send"
              disabled={disclaimerOpen || isChatStreaming || !String(draft || '').trim()}
            >
              <img src={sendSrc} alt="" width={16} height={16} />
            </button>
          </div>
        )}

        {voiceNote && voiceStatus === 'idle' ? <p className="cura-page__voice-note" role="status">{voiceNote}</p> : null}

        {!isChat || isHealthBodyChat ? (
          <p className="cura-page__disclaimer cura-page__disclaimer--home">
            An AI-powered health information chatbot, not a doctor/medical professional.
          </p>
        ) : (
          <p className="cura-page__disclaimer">*Cura is not an expert in medical/diagnostic fields</p>
        )}
      </form>

      {disclaimerOpen && (!isChat || isHealthBodyChat) ? (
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
              {disclaimerExpanded ? (
                <div id="cura-disclaimer-more" className="cura-page__disclaimer-more">
                  <p>
                    Information from CURA is for general wellness. It does not replace professional medical
                    consultation, diagnosis or treatment.
                  </p>
                  <p>
                    Please speak to a qualified healthcare professional before making decisions about your health,
                    medicines or treatment.
                  </p>
                  <p>In an emergency, call 112 or go to the nearest hospital.</p>
                </div>
              ) : null}
              <button
                type="button"
                className="cura-page__disclaimer-cta"
                onClick={disclaimerExpanded ? dismissDisclaimer : () => setDisclaimerExpanded(true)}
              >
                {disclaimerExpanded ? 'I understand' : 'Read More'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default CuraPage;
