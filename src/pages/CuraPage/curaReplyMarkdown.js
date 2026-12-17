/**
 * Parse streamed Cura markdown into Figma reply shapes:
 * - text      → 9509:18977
 * - steps     → 9509:18877
 * - structured→ 9745:27692 (intro + steps + next steps + closing)
 */

const stripMd = (value) => String(value || '')
  .replace(/\*\*(.+?)\*\*/g, '$1')
  .replace(/^#+\s*/, '')
  .trim();

export const parseInlineMarkdown = (value, { streaming = false } = {}) => {
  let text = String(value ?? '');
  if (!text) {
    return [{ text: '' }];
  }

  // While streaming, hide a trailing unclosed ** so raw markers never flash.
  if (streaming) {
    const markers = text.match(/\*\*/g);
    if (markers && markers.length % 2 === 1) {
      text = text.replace(/\*\*([^*]*)$/, '$1');
    }
  }

  const parts = [];
  const pattern = /\*\*(.+?)\*\*/g;
  let lastIndex = 0;
  let match = pattern.exec(text);

  while (match) {
    if (match.index > lastIndex) {
      parts.push({ text: text.slice(lastIndex, match.index) });
    }
    parts.push({ text: match[1], bold: true });
    lastIndex = match.index + match[0].length;
    match = pattern.exec(text);
  }

  if (lastIndex < text.length) {
    parts.push({ text: text.slice(lastIndex) });
  }

  return parts.length > 0 ? parts : [{ text: '' }];
};

const isNextStepsHeading = (line) => {
  const plain = stripMd(line).toLowerCase();
  return (
    plain === 'next steps you can take'
    || plain === 'next steps'
    || plain.startsWith('next steps you can take')
    || /^#{1,3}\s*next steps/i.test(String(line || '').trim())
  );
};

const isNumberedStep = (line) => {
  const raw = String(line || '').trim();
  return (
    /^\d+[\.\)]\s+\S+/.test(raw)
    || /^\*\*\d+[\.\)]\s+.+\*\*$/.test(raw)
  );
};

const parseNumberedStep = (line) => {
  const raw = String(line || '').trim();
  const match = raw.match(/^(?:\*\*)?(\d+)[\.\)]\s+(.+?)(?:\*\*)?$/);
  if (!match) {
    return null;
  }
  return {
    index: Number(match[1]),
    title: stripMd(match[2]),
  };
};

const isBullet = (line) => /^[-•*]\s+\S+/.test(String(line || '').trim());

const parseBullet = (line) => String(line || '').trim().replace(/^[-•*]\s+/, '');

const HEADING = /^#{1,6}\s+(.+?)\s*#*$/;
const BOLD_HEADING = /^\*\*([^*]{2,80}?):?\*\*:?$/;

const isPlainHeading = (text) => (
  text.length <= 60 && !text.includes('\n') && !/[.!?:;,]$/.test(text)
);

/**
 * Headings, bullets and paragraphs in the order CURA wrote them.
 */
export const parseSections = (text, { streaming = false } = {}) => {
  const sections = [];
  const inline = (value) => parseInlineMarkdown(value, { streaming });
  let open = null;

  String(text || '').split('\n').forEach((line) => {
    const raw = line.trim();
    // A marker whose text has not arrived yet.
    if (!raw || /^(#{1,6}|[-•*]|\d+[.)])$/.test(raw)) {
      if (!raw && open?.kind === 'paragraph') {
        open = null;
      }
      return;
    }
    const heading = raw.match(HEADING) || raw.match(BOLD_HEADING);
    if (heading) {
      sections.push({ kind: 'heading', text: stripMd(heading[1]) });
      open = null;
      return;
    }
    const numbered = raw.match(/^\d+[.)]\s+(.+)$/);
    if (numbered || isBullet(raw)) {
      const kind = numbered ? 'numbers' : 'bullets';
      if (open?.kind !== kind) {
        open = { kind, items: [] };
        sections.push(open);
      }
      open.items.push(numbered ? numbered[1] : parseBullet(raw));
      return;
    }
    // An indented line continues the bullet above it.
    if (open?.items && /^\s/.test(line)) {
      open.items[open.items.length - 1] += ` ${raw}`;
      return;
    }
    if (open?.kind === 'paragraph') {
      open.text += `\n${raw}`;
      return;
    }
    open = { kind: 'paragraph', text: raw };
    sections.push(open);
  });

  // CURA sometimes sends a heading as a plain line: a short line with no full stop, right above a list.
  sections.forEach((section, index) => {
    if (section.kind === 'paragraph' && sections[index + 1]?.items && isPlainHeading(section.text)) {
      section.kind = 'heading';
      section.text = stripMd(section.text);
    }
  });

  return sections.map((section) => {
    if (section.items) {
      return { kind: section.kind, items: section.items.map(inline) };
    }
    return section.kind === 'heading' ? section : { kind: section.kind, parts: inline(section.text) };
  });
};

const hasSections = (text) => {
  const lines = text.split('\n').map((line) => line.trim());
  // "Next steps" lists and plain numbered answers keep their own card design.
  if (lines.some(isNextStepsHeading)) {
    return false;
  }
  return lines.some((line) => HEADING.test(line))
    || (lines.some(isBullet) && !lines.some(isNumberedStep));
};

/**
 * Convert raw assistant markdown into a normalized reply object.
 */
export const parseCuraReplyMarkdown = (rawText = '', { streaming = false } = {}) => {
  const text = String(rawText || '').replace(/\r\n/g, '\n').trim();
  if (!text) {
    return {
      type: 'text',
      paragraphs: [[{ text: '' }]],
      intro: [],
      steps: [],
      nextStepsTitle: '',
      nextSteps: [],
      closing: [],
    };
  }

  if (hasSections(text)) {
    return {
      type: 'sections',
      sections: parseSections(text, { streaming }),
      paragraphs: [],
      intro: [],
      steps: [],
      nextStepsTitle: '',
      nextSteps: [],
      closing: [],
    };
  }

  // Prefer blank-line paragraphs; also split after sentence-ending single newlines
  // so long streamed answers get the same airy Figma paragraph rhythm.
  const blocks = text
    .split(/\n{2,}/)
    .flatMap((block) => {
      const trimmed = block.trim();
      if (!trimmed) {
        return [];
      }
      if (trimmed.includes('\n') && !/^\d+[\.\)]\s+/m.test(trimmed) && !/^[-•*]\s+/m.test(trimmed)) {
        const softSplit = trimmed.split(/(?<=[.!?])\s*\n+/);
        if (softSplit.length > 1) {
          return softSplit.map((part) => part.trim()).filter(Boolean);
        }
      }
      return [trimmed];
    });
  const introBlocks = [];
  const steps = [];
  let nextStepsTitle = '';
  const nextSteps = [];
  const closingBlocks = [];
  let mode = 'intro'; // intro | steps | next | closing

  const pushStepBody = (bodyLine) => {
    if (!steps.length) {
      return;
    }
    const current = steps[steps.length - 1];
    current.body = current.body
      ? `${current.body} ${bodyLine}`.trim()
      : bodyLine;
  };

  blocks.forEach((block) => {
    const lines = block.split('\n').map((line) => line.trimEnd());
    const first = String(lines[0] || '').trim();

    if (isNextStepsHeading(first)) {
      mode = 'next';
      nextStepsTitle = stripMd(first) || 'Next Steps you can take';
      lines.slice(1).forEach((line) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return;
        }
        if (isBullet(trimmed)) {
          nextSteps.push(stripMd(parseBullet(trimmed)));
        } else {
          nextSteps.push(stripMd(trimmed));
        }
      });
      return;
    }

    if (isNumberedStep(first) || lines.some((line) => isNumberedStep(line.trim()))) {
      mode = 'steps';
      let pendingTitle = null;
      lines.forEach((line) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return;
        }
        if (isNumberedStep(trimmed)) {
          const parsed = parseNumberedStep(trimmed);
          if (parsed) {
            pendingTitle = parsed;
            steps.push({
              id: `step-${parsed.index}`,
              title: parsed.title,
              body: '',
            });
          }
          return;
        }
        if (pendingTitle || steps.length) {
          pushStepBody(stripMd(trimmed));
        }
      });
      return;
    }

    if (mode === 'next') {
      lines.forEach((line) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return;
        }
        if (isBullet(trimmed)) {
          nextSteps.push(stripMd(parseBullet(trimmed)));
        } else if (isNextStepsHeading(trimmed)) {
          nextStepsTitle = stripMd(trimmed) || nextStepsTitle;
        } else {
          // Trailing prose after next-steps list becomes closing copy.
          mode = 'closing';
          closingBlocks.push(trimmed);
        }
      });
      return;
    }

    if (mode === 'steps') {
      // Continuation body under the last step, or a lone bullet list after steps.
      if (lines.every((line) => !line.trim() || isBullet(line.trim()))) {
        mode = 'next';
        if (!nextStepsTitle) {
          nextStepsTitle = 'Next Steps you can take';
        }
        lines.forEach((line) => {
          const trimmed = line.trim();
          if (isBullet(trimmed)) {
            nextSteps.push(stripMd(parseBullet(trimmed)));
          }
        });
        return;
      }
      lines.forEach((line) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return;
        }
        if (isNumberedStep(trimmed)) {
          const parsed = parseNumberedStep(trimmed);
          if (parsed) {
            steps.push({
              id: `step-${parsed.index}`,
              title: parsed.title,
              body: '',
            });
          }
          return;
        }
        pushStepBody(stripMd(trimmed));
      });
      return;
    }

    if (mode === 'closing') {
      closingBlocks.push(block);
      return;
    }

    // Still in intro / plain text territory.
    if (steps.length === 0 && nextSteps.length === 0) {
      introBlocks.push(block);
    } else {
      closingBlocks.push(block);
    }
  });

  // If we only gathered plain intro paragraphs (no steps / next steps),
  // this is the Figma text-only reply (9509:18977).
  if (steps.length === 0 && nextSteps.length === 0) {
    const paragraphs = introBlocks.map((block) => parseInlineMarkdown(block, { streaming }));
    return {
      type: 'text',
      paragraphs: paragraphs.length > 0 ? paragraphs : [[{ text: '' }]],
      intro: [],
      steps: [],
      nextStepsTitle: '',
      nextSteps: [],
      closing: [],
    };
  }

  const introText = introBlocks.join('\n\n').trim();
  const closingText = closingBlocks.join('\n\n').trim();

  return {
    type: nextSteps.length > 0 ? 'structured' : 'steps',
    paragraphs: [],
    intro: introText ? parseInlineMarkdown(introText, { streaming }) : [],
    steps: steps.map((step, index) => ({
      id: step.id || `step-${index + 1}`,
      title: step.title,
      body: step.body,
    })),
    nextStepsTitle: nextStepsTitle || (nextSteps.length ? 'Next Steps you can take' : ''),
    nextSteps,
    closing: closingText ? parseInlineMarkdown(closingText, { streaming }) : [],
  };
};
