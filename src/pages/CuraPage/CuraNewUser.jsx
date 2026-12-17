import React, { useEffect, useState } from 'react';
import { listDiagnosticPackageGroupsCached } from '../../services/diagnosticPackagesService';
import { mapDiagnosticPackageGroupToCard } from '../../utils/diagnosticPackageCardMapper';
import { findPackagesForConcern } from '../../utils/packageRecommendationEngine';

// Words come from CURA (home.new_user in /api/me). This file only decides how they look.

const Icon = ({ name, size = 20 }) => {
  const paths = {
    test: <path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" />,
    example: <path d="M4 5h16v11H10l-5 4v-4H4z" />,
    sleep: <path d="M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z" />,
    energy: <path d="M13 3L5 14h6l-1 7 8-11h-6z" />,
    food: <path d="M12 8c-2-2-7-1.5-7 4 0 4.5 3 8 5 8 1 0 1.2-.5 2-.5s1 .5 2 .5c2 0 5-3.5 5-8 0-5.5-5-6-7-4zM12 8c0-2 1-4 3-5" />,
    stress: <path d="M4 9c2.5-2.5 5.5-2.5 8 0s5.5 2.5 8 0M4 15c2.5-2.5 5.5-2.5 8 0s5.5 2.5 8 0" />,
    next: <path d="M9 5l7 7-7 7" />,
  };
  if (!paths[name]) {
    return null;
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
};

const Door = ({
  icon, title, text, tone, onClick,
}) => (
  <button type="button" className={`cura-new__door cura-new__door--${tone}`} onClick={onClick}>
    <span className="cura-new__icon"><Icon name={icon} size={24} /></span>
    <span className="cura-new__door-words">
      <strong>{title}</strong>
      <span>{text}</span>
    </span>
    <Icon name="next" size={18} />
  </button>
);

/** First screen choices, in place of the two result cards. */
export const CuraNewUserHome = ({ content, onStep, disabled = false }) => (
  <fieldset className="cura-new cura-new--home" disabled={disabled}>
    <Door
      icon="test"
      tone="violet"
      title={content.find_test.title}
      text={content.find_test.description}
      onClick={() => onStep({ name: 'find' })}
    />
    <h3 className="cura-new__label">{content.goals.title}</h3>
    <div className="cura-new__grid">
      {content.goals.items.map((goal) => (
        <button
          key={goal.id}
          type="button"
          className="cura-new__tile"
          onClick={() => onStep({ name: 'goal', id: goal.id })}
        >
          <span className="cura-new__icon"><Icon name={goal.id} /></span>
          {goal.label}
        </button>
      ))}
    </div>
    <Door
      icon="example"
      tone="cyan"
      title={content.example.title}
      text={content.example.description}
      onClick={() => onStep({ name: 'example' })}
    />
  </fieldset>
);

/** Shown while CURA is still checking, so a tested person never sees the new user choices. */
export const CuraHomeLoading = () => (
  <div className="cura-page__topics cura-page__topics--loading" aria-hidden="true">
    <i />
    <i />
  </div>
);

const Said = ({ children }) => (
  <div className="cura-page__msg cura-page__msg--user"><p>{children}</p></div>
);

/** Only offers what we sell. If the list cannot be read, every choice stays. */
const useAvailableChoices = (choices, gender) => {
  const [shown, setShown] = useState(null);
  useEffect(() => {
    let live = true;
    const giveUp = setTimeout(() => live && setShown((now) => now || choices), 1500);
    listDiagnosticPackageGroupsCached()
      .then((rows) => {
        const packageCards = (Array.isArray(rows) ? rows : []).map(mapDiagnosticPackageGroupToCard);
        const available = packageCards.length === 0 ? choices : choices.filter((choice) => (
          findPackagesForConcern({ concern: choice.concern, gender, packageCards }).length > 0
        ));
        if (live) {
          setShown((now) => now || available);
        }
      })
      .catch(() => live && setShown((now) => now || choices));
    return () => {
      live = false;
      clearTimeout(giveUp);
    };
  }, [choices, gender]);
  return shown;
};

const FindTest = ({
  content, gender, onStep, onOpenPackages,
}) => {
  const choices = useAvailableChoices(content.choices, gender);
  return (
    <>
      <Said>{content.title}</Said>
      <section className="cura-new__card">
        <h2>{content.heading}</h2>
        <p>{content.question}</p>
        <div className="cura-new__grid">
          {(choices || content.choices).map((choice) => (
            <button
              key={choice.id}
              type="button"
              className={`cura-new__option${choices ? '' : ' is-waiting'}`}
              disabled={!choices}
              onClick={() => onStep({ name: 'ready', id: choice.id })}
            >
              {choice.label}
            </button>
          ))}
        </div>
        <button type="button" className="cura-new__outline" onClick={() => onOpenPackages({ help: true })}>
          {content.unsure_label}
        </button>
      </section>
      <p className="cura-new__hint">{content.type_hint}</p>
    </>
  );
};

/** The steps after the first screen. Each one is a single easy question or action. */
export const CuraNewUserStep = ({
  step, content, gender, disabled = false, onStep, onStartOver, onAsk, onOpenPackages,
}) => {
  if (step.name === 'find') {
    return (
      <FindTest content={content.find_test} gender={gender} onStep={onStep} onOpenPackages={onOpenPackages} />
    );
  }

  if (step.name === 'ready') {
    const { find_test: words } = content;
    const choice = words.choices.find((item) => item.id === step.id);
    return (
      <>
        <Said>{choice.label}</Said>
        <section className="cura-new__card">
          <h2>{words.ready_heading}</h2>
          <p>{choice.ready_text}</p>
          <ol className="cura-new__steps">
            {words.steps.map((item) => <li key={item}>{item}</li>)}
          </ol>
          <button
            type="button"
            className="cura-new__main"
            onClick={() => onOpenPackages({ concern: choice.concern, label: choice.label })}
          >
            {words.open_label}
          </button>
          <button
            type="button"
            className="cura-new__quiet"
            onClick={() => (choice.goal_id ? onStep({ name: 'goal', id: choice.goal_id }) : onStartOver())}
          >
            {words.later_label}
          </button>
        </section>
        <p className="cura-new__hint">{words.safety_note}</p>
      </>
    );
  }

  if (step.name === 'goal') {
    const goal = content.goals.items.find((item) => item.id === step.id);
    return (
      <>
        <Said>{goal.said}</Said>
        <section className="cura-new__card">
          <h2>{goal.heading}</h2>
          <p>{goal.question}</p>
          <div className="cura-new__list">
            {goal.answers.map((answer) => (
              <button
                key={answer.label}
                type="button"
                className="cura-new__option"
                disabled={disabled}
                onClick={() => onAsk(answer.message)}
              >
                {answer.label}
              </button>
            ))}
          </div>
        </section>
        <div className="cura-new__nudge">
          <p>{content.goals.nudge_text}</p>
          <button type="button" onClick={() => onStep({ name: 'find' })}>{content.goals.nudge_label}</button>
        </div>
      </>
    );
  }

  const { example } = content;
  return (
    <>
      <h2 className="cura-new__title">{example.heading}</h2>
      <section className="cura-new__card">
        <span className="cura-new__badge">{example.badge}</span>
        <div className="cura-new__marker">
          <span>{example.report_label}</span>
          <strong>{example.marker_name}</strong>
        </div>
        {example.parts.map((part) => (
          <div key={part.title} className="cura-new__part">
            <h3>{part.title}</h3>
            <p>{part.text}</p>
          </div>
        ))}
      </section>
      <button type="button" className="cura-new__main" onClick={() => onStep({ name: 'find' })}>
        {example.test_label}
      </button>
      <button type="button" className="cura-new__quiet" onClick={onStartOver}>{example.goal_label}</button>
    </>
  );
};
