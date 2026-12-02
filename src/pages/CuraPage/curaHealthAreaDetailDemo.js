const SHARED_SUGGESTIONS = [
  'How is my recovery?',
  'What needs attention?',
  'Which conditions have worsened over time?',
  'What is improving?',
];

const DEFAULT_LIMIT_AVOID = [
  'Processed & fried foods',
  'Sugary drinks & sweets',
  'Refined carbs (white bread, pastries)',
  'High-sodium packaged foods',
];

const DEFAULT_TIMELINE = [
  { label: 'Jan 22', value: '0.17', tone: 'ok' },
  { label: 'Jan 23', value: '0.38', tone: 'ok' },
  { label: 'Jan 24', value: '0.47', tone: 'alert' },
];

const DEFAULT_NEXT_STEPS = [
  'A low lab value does not by itself give a final diagnosis.',
  'They help your bones, muscles, nerves, and blood cells stay healthy.',
  'Your body gets many of these nutrients from food, while some, like Vitamin D, can also be made in your body.',
];

const DEFAULT_EXPLAIN_CLOSING =
  'I can help you prepare questions for your doctor or explain the specific tests and treatments if you want';

const isBelowStatus = (status = '') => /below|low/i.test(status);

const buildDefaultExplain = (marker, explain = {}) => {
  const direction = isBelowStatus(marker.status) ? 'low' : 'high';
  const shortLabel = marker.name
    .replace(/\s*Cholesterol\s*/i, ' ')
    .replace(/\s*Total-25 Hydroxy\s*/i, '')
    .trim() || marker.name;

  return {
    userPrompt: explain.userPrompt || `Why is my ${marker.name} ${direction}?`,
    summaryParts: explain.summaryParts || [
      { text: `Your ${shortLabel} is `, muted: true },
      { text: direction, bold: true },
      {
        text: ` on 21 August 2026, that means your blood level is ${
          direction === 'low' ? 'below' : 'above'
        } the lab’s normal range`,
        muted: true,
      },
    ],
    steps: explain.steps || [
      {
        title: `Not getting enough support for healthy ${shortLabel} levels`,
        body: 'Diet, absorption, medicines, and lifestyle can all push this marker outside the usual lab range.',
      },
      {
        title: 'How your body uses or clears this marker',
        body: 'Organs, hormones, and everyday habits influence how much stays in your blood.',
      },
      {
        title: 'Other medical or lifestyle factors',
        body: 'Some medicines, gut issues, or long-term habits can change absorption or production.',
      },
    ],
    nextStepsTitle: explain.nextStepsTitle || 'Next Steps you can take',
    nextSteps: explain.nextSteps || DEFAULT_NEXT_STEPS,
    closing: explain.closing || DEFAULT_EXPLAIN_CLOSING,
  };
};

const withDetail = (marker, detail) => ({
  ...marker,
  detail: {
    whatIsTitle: detail.whatIsTitle || `What is ${marker.name}?`,
    whatIsBullets: detail.whatIsBullets,
    timelineTitle: detail.timelineTitle || `Your ${marker.name} levels over time`,
    timelineUnit: detail.timelineUnit || marker.unit,
    timelineStatus: detail.timelineStatus || marker.status,
    timeline: detail.timeline || DEFAULT_TIMELINE,
    meaningTitle: detail.meaningTitle || 'What your results mean?',
    meaningParts: detail.meaningParts,
    limitAvoid: detail.limitAvoid || DEFAULT_LIMIT_AVOID,
    explain: buildDefaultExplain(marker, detail.explain || {}),
  },
});

const AREA_DETAILS = {
  heart: {
    id: 'heart',
    title: 'Heart & Circulation',
    userPrompt: 'Tell me more about heart and circulation.',
    bullets: [
      'Your heart and blood vessels work together to move oxygen and nutrients through your body.',
      'Markers in this area can point to strain on arteries, cholesterol balance, and circulation risk.',
      'Keeping these values in a healthy range supports long-term heart and vessel health.',
    ],
    markers: [
      withDetail(
        {
          id: 'ldl',
          name: 'LDL Cholesterol',
          status: 'Above range',
          value: '154',
          unit: 'mg/dL',
          tone: 'caution',
        },
        {
          whatIsTitle: 'What is LDL Cholesterol?',
          whatIsBullets: [
            'LDL is often called “bad” cholesterol because high levels can build up in artery walls.',
            'Over time, this buildup can narrow vessels and reduce healthy blood flow.',
            'Diet, activity, and genetics all influence your LDL level.',
          ],
          timelineTitle: 'Your LDL levels over time',
          timeline: [
            { label: 'Jan 22', value: '128', tone: 'ok' },
            { label: 'Jan 23', value: '141', tone: 'ok' },
            { label: 'Jan 24', value: '154', tone: 'alert' },
          ],
          meaningParts: [
            { text: 'Higher LDL often comes from eating more ' },
            { text: 'saturated fats and ultra-processed foods, ', bold: true },
            { text: 'low activity, and family history. Keeping LDL lower supports healthier arteries and circulation.' },
          ],
          explain: {
            userPrompt: 'Why is my LDL Cholesterol high?',
            summaryParts: [
              { text: 'Your LDL is ', muted: true },
              { text: 'high', bold: true },
              { text: ' on 21 August 2026, that means your blood level is above the lab’s normal range', muted: true },
            ],
            steps: [
              {
                title: 'Eating more saturated and processed fats',
                body: 'Fried foods, packaged snacks, and fatty meats can raise LDL over time.',
              },
              {
                title: 'Low activity and excess body weight',
                body: 'Less movement and higher body fat make it harder to keep LDL in a healthy range.',
              },
              {
                title: 'Family history and other health factors',
                body: 'Genetics, thyroid issues, and some medicines can also push LDL higher.',
              },
            ],
            nextSteps: [
              'A high lab value does not by itself give a final diagnosis.',
              'Small food and activity changes can support healthier cholesterol over time.',
              'Your doctor may suggest follow-up tests or treatment based on your full risk profile.',
            ],
          },
        },
      ),
      withDetail(
        {
          id: 'hdl',
          name: 'HDL Cholesterol',
          status: 'Well below range',
          value: '32',
          unit: 'mg/dL',
          tone: 'critical',
        },
        {
          whatIsTitle: 'What is HDL Cholesterol?',
          whatIsBullets: [
            'HDL is often called “good” cholesterol because it helps clear excess cholesterol from blood vessels.',
            'Higher HDL is generally linked with better heart and vessel protection.',
            'Movement, sleep, and overall metabolic health can influence HDL.',
          ],
          timelineTitle: 'Your HDL levels over time',
          timeline: [
            { label: 'Jan 22', value: '38', tone: 'ok' },
            { label: 'Jan 23', value: '35', tone: 'ok' },
            { label: 'Jan 24', value: '32', tone: 'alert' },
          ],
          meaningParts: [
            { text: 'Lower HDL can appear with low activity, excess body fat, smoking, or diets low in ' },
            { text: 'healthy fats and fibre. ', bold: true },
            { text: 'Improving lifestyle habits often helps raise HDL over time.' },
          ],
          explain: {
            userPrompt: 'Why is my HDL Cholesterol low?',
            summaryParts: [
              { text: 'Your HDL is ', muted: true },
              { text: 'low', bold: true },
              { text: ' on 21 August 2026, that means your blood level is below the lab’s normal range', muted: true },
            ],
            steps: [
              {
                title: 'Not enough movement in daily life',
                body: 'Regular activity is one of the strongest ways to support higher HDL.',
              },
              {
                title: 'Diet low in healthy fats and fibre',
                body: 'Nuts, seeds, olive oil, and fibre-rich foods can help protect HDL levels.',
              },
              {
                title: 'Smoking, excess weight, or metabolic strain',
                body: 'These factors often appear together with lower HDL and higher heart risk.',
              },
            ],
            nextSteps: [
              'A low lab value does not by itself give a final diagnosis.',
              'Building movement and healthier fats into your week can support HDL.',
              'Ask your doctor how this marker fits with your overall heart risk.',
            ],
          },
        },
      ),
    ],
    suggestions: SHARED_SUGGESTIONS,
  },
  kidney: {
    id: 'kidney',
    title: 'Kidney & Urinary Health',
    userPrompt: 'Tell me more about kidney and urinary health.',
    bullets: [
      'Your kidneys filter waste and help balance fluids and minerals in your body.',
      'Blood markers here can show how well your kidneys are clearing waste.',
      'Tracking these values early helps protect long-term kidney function.',
    ],
    markers: [
      withDetail(
        {
          id: 'creatinine',
          name: 'Creatinine',
          status: 'Above range',
          value: '1.4',
          unit: 'mg/dL',
          tone: 'caution',
        },
        {
          whatIsBullets: [
            'Creatinine is a waste product from muscle activity that kidneys normally filter out.',
            'Higher levels can mean kidneys are clearing waste more slowly.',
            'Hydration, muscle mass, and kidney function all affect this marker.',
          ],
          timeline: [
            { label: 'Jan 22', value: '1.1', tone: 'ok' },
            { label: 'Jan 23', value: '1.2', tone: 'ok' },
            { label: 'Jan 24', value: '1.4', tone: 'alert' },
          ],
          meaningParts: [
            { text: 'A rising creatinine level can relate to dehydration, reduced kidney filtration, or medicines that stress the kidneys. Tracking trends helps catch changes early.' },
          ],
        },
      ),
      withDetail(
        {
          id: 'egfr',
          name: 'eGFR',
          status: 'Below range',
          value: '68',
          unit: 'mL/min',
          tone: 'critical',
        },
        {
          whatIsBullets: [
            'eGFR estimates how well your kidneys filter blood each minute.',
            'Lower values can signal reduced kidney filtration capacity.',
            'Age, creatinine, and other factors are used to calculate eGFR.',
          ],
          timeline: [
            { label: 'Jan 22', value: '78', tone: 'ok' },
            { label: 'Jan 23', value: '72', tone: 'ok' },
            { label: 'Jan 24', value: '68', tone: 'alert' },
          ],
          meaningParts: [
            { text: 'A lower eGFR can mean kidneys are working harder or filtering less efficiently. Blood pressure, sugar control, and hydration all influence this marker.' },
          ],
        },
      ),
    ],
    suggestions: SHARED_SUGGESTIONS,
  },
  'blood-iron': {
    id: 'blood-iron',
    title: 'Blood & Iron',
    userPrompt: 'Tell me more about blood and iron.',
    bullets: [
      'Iron and blood markers help your body carry oxygen to tissues and organs.',
      'Low or high values can affect energy, recovery, and immune strength.',
      'These markers together give a clearer picture of your blood health.',
    ],
    markers: [
      withDetail(
        {
          id: 'hemoglobin',
          name: 'Hemoglobin',
          status: 'Below range',
          value: '11.2',
          unit: 'g/dL',
          tone: 'caution',
        },
        {
          whatIsBullets: [
            'Hemoglobin is the protein in red blood cells that carries oxygen.',
            'Low hemoglobin can leave you feeling tired or short of breath.',
            'Iron intake, bleeding, and chronic conditions can influence it.',
          ],
          timeline: [
            { label: 'Jan 22', value: '12.1', tone: 'ok' },
            { label: 'Jan 23', value: '11.6', tone: 'ok' },
            { label: 'Jan 24', value: '11.2', tone: 'alert' },
          ],
          meaningParts: [
            { text: 'Lower hemoglobin often links to iron shortfall, blood loss, or reduced red-cell production. Improving iron-rich intake and checking related markers helps clarify the cause.' },
          ],
        },
      ),
      withDetail(
        {
          id: 'ferritin',
          name: 'Ferritin',
          status: 'Well below range',
          value: '18',
          unit: 'ng/mL',
          tone: 'critical',
        },
        {
          whatIsBullets: [
            'Ferritin reflects your stored iron reserves.',
            'Low ferritin can appear before anemia becomes obvious.',
            'Diet quality and absorption both affect iron stores.',
          ],
          timeline: [
            { label: 'Jan 22', value: '28', tone: 'ok' },
            { label: 'Jan 23', value: '22', tone: 'ok' },
            { label: 'Jan 24', value: '18', tone: 'alert' },
          ],
          meaningParts: [
            { text: 'Low ferritin usually means iron stores are running low. Limited iron intake, poor absorption, or ongoing losses can all contribute.' },
          ],
        },
      ),
    ],
    suggestions: SHARED_SUGGESTIONS,
  },
  'blood-sugar': {
    id: 'blood-sugar',
    title: 'Blood Sugar & Metabolism',
    userPrompt: 'Tell me more about blood sugar and metabolism.',
    bullets: [
      'Blood sugar markers show how your body handles energy from food.',
      'Stable values support metabolism, energy, and long-term metabolic health.',
      'Patterns over time matter as much as a single reading.',
    ],
    markers: [
      withDetail(
        {
          id: 'hba1c',
          name: 'HbA1c',
          status: 'Within range',
          value: '5.2',
          unit: '%',
          tone: 'optimal',
        },
        {
          whatIsBullets: [
            'HbA1c reflects your average blood sugar over about three months.',
            'It helps show longer-term metabolic control beyond a single fasting reading.',
            'Diet patterns and activity strongly influence this marker.',
          ],
          timeline: [
            { label: 'Jan 22', value: '5.4', tone: 'ok' },
            { label: 'Jan 23', value: '5.3', tone: 'ok' },
            { label: 'Jan 24', value: '5.2', tone: 'ok' },
          ],
          timelineStatus: 'Within range',
          meaningParts: [
            { text: 'Your HbA1c is in a healthy range, which usually means blood sugar has stayed fairly steady. Keeping fibre-rich meals and regular movement helps maintain this.' },
          ],
        },
      ),
      withDetail(
        {
          id: 'fasting-glucose',
          name: 'Fasting Glucose',
          status: 'Within range',
          value: '92',
          unit: 'mg/dL',
          tone: 'optimal',
        },
        {
          whatIsBullets: [
            'Fasting glucose shows blood sugar after several hours without food.',
            'It is a snapshot of how your body manages sugar overnight.',
            'Sleep, stress, and meal timing can all affect the reading.',
          ],
          timeline: [
            { label: 'Jan 22', value: '96', tone: 'ok' },
            { label: 'Jan 23', value: '94', tone: 'ok' },
            { label: 'Jan 24', value: '92', tone: 'ok' },
          ],
          timelineStatus: 'Within range',
          meaningParts: [
            { text: 'A fasting glucose in range usually means your body is handling overnight sugar well. Consistent meal timing and activity help keep it stable.' },
          ],
        },
      ),
    ],
    suggestions: SHARED_SUGGESTIONS,
  },
  other: {
    id: 'other',
    title: 'Other Health Results',
    userPrompt: 'Tell me more about other health results.',
    bullets: [
      'These results cover additional markers that still matter for overall health.',
      'They can highlight inflammation, hydration, or other supporting systems.',
      'Reviewing them together helps complete your health picture.',
    ],
    markers: [
      withDetail(
        {
          id: 'crp',
          name: 'hs-CRP',
          status: 'Above range',
          value: '3.8',
          unit: 'mg/L',
          tone: 'caution',
        },
        {
          whatIsBullets: [
            'hs-CRP is a sensitive marker of inflammation in the body.',
            'Higher values can appear with infection, stress, or chronic inflammation.',
            'Trends over time are often more useful than one reading alone.',
          ],
          timeline: [
            { label: 'Jan 22', value: '2.1', tone: 'ok' },
            { label: 'Jan 23', value: '2.9', tone: 'ok' },
            { label: 'Jan 24', value: '3.8', tone: 'alert' },
          ],
          meaningParts: [
            { text: 'An elevated hs-CRP can mean your body is in a higher inflammatory state. Sleep, infections, body fat, and recovery load can all push this marker up.' },
          ],
        },
      ),
      withDetail(
        {
          id: 'esr',
          name: 'ESR',
          status: 'Above range',
          value: '28',
          unit: 'mm/hr',
          tone: 'critical',
        },
        {
          whatIsBullets: [
            'ESR measures how quickly red blood cells settle and can rise with inflammation.',
            'It is a general marker rather than a diagnosis on its own.',
            'Doctors often read ESR together with symptoms and other labs.',
          ],
          timeline: [
            { label: 'Jan 22', value: '18', tone: 'ok' },
            { label: 'Jan 23', value: '22', tone: 'ok' },
            { label: 'Jan 24', value: '28', tone: 'alert' },
          ],
          meaningParts: [
            { text: 'A higher ESR can accompany inflammation, infection, or other body stress. Looking at symptoms and related markers gives better context.' },
          ],
        },
      ),
    ],
    suggestions: SHARED_SUGGESTIONS,
  },
  thyroid: {
    id: 'thyroid',
    title: 'Thyroid Health',
    userPrompt: 'Tell me more about thyroid health.',
    bullets: [
      'Your thyroid helps regulate energy, metabolism, and many body processes.',
      'Even small shifts in thyroid markers can affect how you feel day to day.',
      'These values help show whether thyroid activity is low, high, or balanced.',
    ],
    markers: [
      withDetail(
        {
          id: 'tsh',
          name: 'TSH',
          status: 'Above range',
          value: '6.2',
          unit: 'mIU/L',
          tone: 'caution',
        },
        {
          whatIsBullets: [
            'TSH is a signal from the pituitary that tells the thyroid how hard to work.',
            'Higher TSH can mean the thyroid is underactive relative to demand.',
            'It is usually read together with Free T4 and symptoms.',
          ],
          timeline: [
            { label: 'Jan 22', value: '4.1', tone: 'ok' },
            { label: 'Jan 23', value: '5.0', tone: 'ok' },
            { label: 'Jan 24', value: '6.2', tone: 'alert' },
          ],
          meaningParts: [
            { text: 'A higher TSH often points toward lower thyroid activity. Fatigue, cold intolerance, and related markers help confirm the pattern.' },
          ],
        },
      ),
      withDetail(
        {
          id: 'ft4',
          name: 'Free T4',
          status: 'Below range',
          value: '0.7',
          unit: 'ng/dL',
          tone: 'critical',
        },
        {
          whatIsBullets: [
            'Free T4 is the available thyroid hormone circulating in blood.',
            'Lower Free T4 can mean less hormone is available for body tissues.',
            'It pairs with TSH to describe thyroid status more clearly.',
          ],
          timeline: [
            { label: 'Jan 22', value: '0.9', tone: 'ok' },
            { label: 'Jan 23', value: '0.8', tone: 'ok' },
            { label: 'Jan 24', value: '0.7', tone: 'alert' },
          ],
          meaningParts: [
            { text: 'Low Free T4 with higher TSH often suggests underactive thyroid signaling. Follow-up with a clinician helps interpret the full pattern.' },
          ],
        },
      ),
    ],
    suggestions: SHARED_SUGGESTIONS,
  },
  liver: {
    id: 'liver',
    title: 'Liver Health',
    userPrompt: 'Tell me more about liver health.',
    bullets: [
      'Your liver helps process nutrients, clear toxins, and support metabolism.',
      'Enzyme markers can show how hard the liver is working.',
      'Healthy ranges usually mean the liver is coping well with daily demands.',
    ],
    markers: [
      withDetail(
        {
          id: 'alt',
          name: 'ALT',
          status: 'Within range',
          value: '22',
          unit: 'U/L',
          tone: 'optimal',
        },
        {
          whatIsBullets: [
            'ALT is a liver enzyme that can rise when liver cells are stressed.',
            'Values in range usually suggest the liver is coping well.',
            'Alcohol, medicines, and metabolic strain can all affect ALT.',
          ],
          timeline: [
            { label: 'Jan 22', value: '24', tone: 'ok' },
            { label: 'Jan 23', value: '23', tone: 'ok' },
            { label: 'Jan 24', value: '22', tone: 'ok' },
          ],
          timelineStatus: 'Within range',
          meaningParts: [
            { text: 'Your ALT is in a healthy range. Maintaining balanced meals, limiting alcohol, and staying active help support liver enzymes.' },
          ],
        },
      ),
      withDetail(
        {
          id: 'ast',
          name: 'AST',
          status: 'Within range',
          value: '19',
          unit: 'U/L',
          tone: 'optimal',
        },
        {
          whatIsBullets: [
            'AST is another enzyme linked to liver and muscle activity.',
            'In-range values are generally reassuring when symptoms are mild.',
            'It is best read with ALT and your overall health context.',
          ],
          timeline: [
            { label: 'Jan 22', value: '21', tone: 'ok' },
            { label: 'Jan 23', value: '20', tone: 'ok' },
            { label: 'Jan 24', value: '19', tone: 'ok' },
          ],
          timelineStatus: 'Within range',
          meaningParts: [
            { text: 'AST in range usually means no clear enzyme stress signal right now. Keeping alcohol modest and staying active supports healthy liver markers.' },
          ],
        },
      ),
    ],
    suggestions: SHARED_SUGGESTIONS,
  },
  immunity: {
    id: 'immunity',
    title: 'Immunity & Inflammation',
    userPrompt: 'Tell me more about immunity and inflammation.',
    bullets: [
      'Immune and inflammation markers show how your body responds to stress and illness.',
      'Higher values can mean ongoing inflammation that needs attention.',
      'Balanced markers support recovery, resilience, and overall wellness.',
    ],
    markers: [
      withDetail(
        {
          id: 'wbc',
          name: 'White Blood Cells',
          status: 'Above range',
          value: '11.4',
          unit: '10^3/uL',
          tone: 'caution',
        },
        {
          whatIsBullets: [
            'White blood cells help your body fight infection and respond to inflammation.',
            'Higher counts can appear with infection, stress, or recovery needs.',
            'One reading is best interpreted with symptoms and related markers.',
          ],
          timeline: [
            { label: 'Jan 22', value: '8.6', tone: 'ok' },
            { label: 'Jan 23', value: '9.8', tone: 'ok' },
            { label: 'Jan 24', value: '11.4', tone: 'alert' },
          ],
          meaningParts: [
            { text: 'A higher white-cell count can mean your immune system is more active than usual. Recent illness, inflammation, or stress can all contribute.' },
          ],
        },
      ),
      withDetail(
        {
          id: 'crp-imm',
          name: 'hs-CRP',
          status: 'Above range',
          value: '4.1',
          unit: 'mg/L',
          tone: 'critical',
        },
        {
          whatIsBullets: [
            'hs-CRP rises when inflammation is present in the body.',
            'It is sensitive and can change with infection, recovery, or metabolic stress.',
            'Trends help show whether inflammation is settling or building.',
          ],
          timeline: [
            { label: 'Jan 22', value: '2.4', tone: 'ok' },
            { label: 'Jan 23', value: '3.2', tone: 'ok' },
            { label: 'Jan 24', value: '4.1', tone: 'alert' },
          ],
          meaningParts: [
            { text: 'Elevated hs-CRP suggests more inflammation than usual. Rest, infection recovery, and metabolic health all influence this value.' },
          ],
        },
      ),
    ],
    suggestions: SHARED_SUGGESTIONS,
  },
  vitamins: {
    id: 'vitamins',
    title: 'Vitamins & Nutrition',
    userPrompt: 'Tell me more about vitamins and nutrition.',
    bullets: [
      'Your body needs small amount of vitamins and minerals to perform many important jobs.',
      'They help your bones, muscles, nerves, and blood cells stay healthy.',
      'Your body gets many of these nutrients from food, while some, like Vitamin D, can also be made in your body.',
    ],
    markers: [
      withDetail(
        {
          id: 'b12',
          name: 'Vitamin B12',
          status: 'Below range',
          value: '154',
          unit: 'pg/mL',
          tone: 'caution',
        },
        {
          whatIsTitle: 'What is Vitamin B12?',
          whatIsBullets: [
            'Your body needs Vitamin B12 to make healthy red blood cells that carry oxygen.',
            'It also helps to keep your nerves healthy so that messages can travel between your brain and body.',
            'You get B12 from foods such as milk, eggs, meat, fish and foods with added B12.',
          ],
          timelineTitle: 'Your B12 levels over time',
          timeline: DEFAULT_TIMELINE,
          meaningParts: [
            { text: 'Lower B12 often comes from eating few ' },
            { text: 'non-vegetarian foods, ', bold: true },
            { text: 'as in vegetarian and vegan diets. Poor absorption in stomach or gut, and medicines such as metformin or long-term acid-reducing tablets, can also reduce it.' },
          ],
          explain: {
            userPrompt: 'Why is my Vitamin B12 low?',
            summaryParts: [
              { text: 'Your B12 is ', muted: true },
              { text: 'low', bold: true },
              { text: ' on 21 August 2026, that means your blood level is below the lab’s normal range', muted: true },
            ],
            steps: [
              {
                title: 'Not eating enough B12-rich foods',
                body: 'B12 comes mostly from animal foods (meat, fish, eggs, milk)',
              },
              {
                title: 'Poor absorption from the gut or stomach',
                body: 'B12 needs stomach acid and a special protein (intrinsic factor) to be absorbed.',
              },
              {
                title: 'Certain medicines or gut problems',
                body: 'Long-term acid-reducing drugs or some diabetes medicines can reduce B12 absorption.',
              },
            ],
            nextSteps: [
              'A low lab value does not by itself give a final diagnosis.',
              'They help your bones, muscles, nerves, and blood cells stay healthy.',
              'Your body gets many of these nutrients from food, while some, like Vitamin D, can also be made in your body.',
            ],
          },
        },
      ),
      withDetail(
        {
          id: 'vitd',
          name: 'Vitamin D Total-25 Hydroxy',
          status: 'Well below range',
          value: '154',
          unit: 'pg/mL',
          tone: 'critical',
        },
        {
          whatIsTitle: 'What is Vitamin D?',
          whatIsBullets: [
            'Vitamin D helps your body absorb calcium and keep bones and muscles strong.',
            'It also supports immune function and overall metabolic health.',
            'Sunlight, fortified foods, and supplements are common sources.',
          ],
          timelineTitle: 'Your Vitamin D levels over time',
          timeline: [
            { label: 'Jan 22', value: '0.22', tone: 'ok' },
            { label: 'Jan 23', value: '0.31', tone: 'ok' },
            { label: 'Jan 24', value: '0.41', tone: 'alert' },
          ],
          meaningParts: [
            { text: 'Low Vitamin D is common with limited sun exposure, darker skin, indoor lifestyles, or low intake of ' },
            { text: 'fortified foods and fatty fish. ', bold: true },
            { text: 'Improving sunlight habits and diet can help raise levels over time.' },
          ],
        },
      ),
    ],
    suggestions: SHARED_SUGGESTIONS,
  },
};

export const getCuraHealthAreaDetail = (areaId) => (
  AREA_DETAILS[areaId] || AREA_DETAILS.heart
);
