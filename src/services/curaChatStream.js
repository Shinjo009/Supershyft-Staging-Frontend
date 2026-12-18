import { CURA_API_BASE_URL } from '../config/appConfig';
import { getAccessToken } from '../utils/authStorage';

const pickTrimmed = (...values) => {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return '';
};

/** Keep leading/trailing spaces — stream tokens often arrive as `" word"`. */
const pickToken = (...values) => {
  for (const value of values) {
    if (typeof value === 'string' && value.length > 0) {
      return value;
    }
  }
  return '';
};

const pickSuggestions = (payload) => {
  if (!payload || typeof payload !== 'object') {
    return null;
  }
  const candidates = [
    payload.suggestions,
    payload.follow_ups,
    payload.followUps,
    payload.suggested_questions,
    payload.data?.suggestions,
    payload.data?.follow_ups,
  ];
  for (const candidate of candidates) {
    if (!Array.isArray(candidate)) {
      continue;
    }
    const cleaned = candidate
      .map((item) => (typeof item === 'string' ? item : item?.text || item?.question || ''))
      .map((item) => String(item || '').trim())
      .filter(Boolean);
    if (cleaned.length > 0) {
      return cleaned;
    }
  }
  return null;
};

// Packages from SuperShyft's package list, sent with the finished answer.
const pickPackages = (payload) => {
  const candidates = [payload?.meta?.packages, payload?.data?.meta?.packages, payload?.packages];
  const list = candidates.find((item) => Array.isArray(item));
  if (!list) {
    return null;
  }
  return list
    .filter((item) => item && item.id != null && String(item.name || '').trim())
    .map((item) => ({
      id: String(item.id),
      name: String(item.name).trim(),
      price: typeof item.price === 'number' ? item.price : null,
      originalPrice: typeof item.original_price === 'number' ? item.original_price : null,
      matchedTests: Array.isArray(item.matched_tests) ? item.matched_tests.map(String) : [],
      testCount: Number(item.test_count) || 0,
      mostPopular: Boolean(item.most_popular),
    }));
};

const extractConversationId = (payload) => {
  if (!payload || typeof payload !== 'object') {
    return '';
  }
  return pickTrimmed(
    payload.conversation_id,
    payload.conversationId,
    payload.session_id,
    payload.sessionId,
    payload.data?.conversation_id,
    payload.data?.conversationId,
    payload.data?.session_id,
  );
};

const eventTypeOf = (payload) => (
  String(payload?.type || payload?.event || payload?.event_type || '').toLowerCase()
);

/**
 * Only true incremental tokens. Never treat cumulative `content`/`text` as a delta
 * unless the event type explicitly says it is a token/chunk.
 */
const extractDelta = (payload) => {
  if (payload == null) {
    return '';
  }
  if (typeof payload === 'string') {
    return payload;
  }
  if (typeof payload !== 'object') {
    return '';
  }

  const nested = payload.data && typeof payload.data === 'object' ? payload.data : null;
  const explicit = pickToken(
    payload.delta,
    payload.token,
    payload.content_delta,
    payload.contentDelta,
    payload.choices?.[0]?.delta?.content,
    nested?.delta,
    nested?.token,
    nested?.content_delta,
    nested?.contentDelta,
  );
  if (explicit) {
    return explicit;
  }

  const type = eventTypeOf(payload);
  if (
    type === 'token'
    || type === 'delta'
    || type === 'chunk'
    || type === 'content_delta'
    || type === 'message.delta'
    || type === 'response.delta'
  ) {
    return pickToken(
      payload.content,
      payload.text,
      payload.message,
      nested?.content,
      nested?.text,
      nested?.message,
    );
  }

  return '';
};

const extractAbsoluteText = (payload) => {
  if (payload == null) {
    return '';
  }
  if (typeof payload === 'string') {
    return payload;
  }
  if (typeof payload !== 'object') {
    return '';
  }

  const type = eventTypeOf(payload);
  // Skip metadata / suggestion-only frames that might carry empty message fields.
  if (
    type === 'suggestions'
    || type === 'conversation'
    || type === 'conversation_id'
    || type === 'ping'
    || type === 'heartbeat'
  ) {
    return '';
  }

  const nested = payload.data && typeof payload.data === 'object' ? payload.data : null;
  return pickToken(
    payload.answer,
    payload.response,
    payload.output,
    payload.full_text,
    payload.fullText,
    typeof payload.content === 'string' ? payload.content : '',
    typeof payload.text === 'string' ? payload.text : '',
    typeof payload.message === 'string' ? payload.message : '',
    nested?.answer,
    nested?.text,
    nested?.content,
    nested?.message,
  );
};

const isTerminalEvent = (payload) => {
  if (!payload || typeof payload !== 'object') {
    return false;
  }
  const type = eventTypeOf(payload);
  return (
    payload.done === true
    || payload.finished === true
    || type === 'done'
    || type === 'end'
    || type === 'complete'
    || type === 'stream-end'
    || type === 'message_end'
    || type === 'response.completed'
  );
};

const applyAbsoluteText = (currentText, absolute) => {
  if (!absolute) {
    return { text: currentText, changed: false };
  }
  if (!currentText) {
    return { text: absolute, changed: true };
  }
  if (absolute === currentText) {
    return { text: currentText, changed: false };
  }
  // Cumulative snapshots from the server.
  if (absolute.startsWith(currentText)) {
    return { text: absolute, changed: true };
  }
  // Stale / shorter snapshot — keep what we have.
  if (currentText.startsWith(absolute)) {
    return { text: currentText, changed: false };
  }
  // Corrected full answer (e.g. after broken token assembly) — replace, never append.
  // Appending absolute chunks is what caused duplicated paragraphs.
  return { text: absolute, changed: true };
};

const applyPayload = (payload, state) => {
  const type = eventTypeOf(payload);
  if (type === 'error') {
    // Its message is about the request. It is not an answer.
    throw new Error(payload.message || 'Something went wrong while contacting Cura. Please try again.');
  }
  const next = { ...state, changed: false };
  if (type === 'progress') {
    next.stage = payload.stage || next.stage;
    next.changed = next.stage !== state.stage;
    return next;
  }
  const conversationId = extractConversationId(payload);
  if (conversationId) {
    next.conversationId = conversationId;
  }

  const packages = pickPackages(payload);
  if (packages) {
    next.packages = packages;
  }
  const suggestions = pickSuggestions(payload);
  if (suggestions) {
    next.suggestions = suggestions;
  }

  const delta = extractDelta(payload);
  if (delta) {
    next.text = `${next.text || ''}${delta}`;
    next.changed = true;
  } else {
    const absolute = extractAbsoluteText(payload);
    const applied = applyAbsoluteText(next.text || '', absolute);
    next.text = applied.text;
    next.changed = applied.changed;
  }

  if (isTerminalEvent(payload)) {
    next.done = true;
  }

  return next;
};

const parseSseBlock = (block) => {
  const lines = String(block || '').split(/\r?\n/);
  const dataLines = [];
  let eventName = '';

  lines.forEach((line) => {
    if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trimStart());
      return;
    }
    if (line.startsWith('event:')) {
      eventName = line.slice(6).trim();
    }
  });

  if (dataLines.length === 0) {
    return null;
  }

  const dataRaw = dataLines.join('\n');
  const data = dataRaw.trim();
  if (!data || data === '[DONE]') {
    return { done: true };
  }

  try {
    const parsed = JSON.parse(data);
    if (eventName && parsed && typeof parsed === 'object' && !parsed.type && !parsed.event) {
      return { ...parsed, type: eventName };
    }
    return parsed;
  } catch {
    // Raw SSE text token — keep original whitespace from the data payload.
    return { type: 'token', delta: dataRaw.startsWith(' ') ? dataRaw : data };
  }
};

/**
 * POST /api/chat/stream — streams assistant tokens and returns conversation_id.
 */
export const streamCuraChat = async ({
  message,
  conversationId = '',
  contextRef = null,
  signal,
  onUpdate,
} = {}) => {
  const text = String(message || '').trim();
  if (!text) {
    throw new Error('Message is required.');
  }

  const accessToken = getAccessToken();
  if (!accessToken) {
    throw new Error('You are not logged in. Please login again to chat with Cura.');
  }

  const body = { message: text };
  if (conversationId) {
    body.conversation_id = conversationId;
  }
  if (contextRef) {
    body.context_ref = contextRef;
  }

  const response = await fetch(`${CURA_API_BASE_URL}/api/chat/stream`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'text/event-stream, application/json',
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    let detail = `Chat request failed (${response.status}).`;
    let dailyLimit = false;
    try {
      const parsed = await response.json();
      detail = parsed?.error?.message || parsed?.message || parsed?.detail || detail;
      // A second try cannot work until tomorrow. A short "too many requests" pause can.
      dailyLimit = response.status === 429 && /today's limit/i.test(String(detail));
    } catch {
      // ignore body parse errors
    }
    throw Object.assign(new Error(detail), { dailyLimit });
  }

  let state = {
    conversationId: conversationId || '',
    text: '',
    suggestions: [],
    stage: '',
    done: false,
    changed: false,
  };

  const emit = (forceDone = false) => {
    onUpdate?.({
      conversationId: state.conversationId,
      text: state.text,
      suggestions: state.suggestions,
      packages: state.packages || [],
      stage: state.stage,
      done: forceDone || state.done,
    });
  };

  if (!response.body || typeof response.body.getReader !== 'function') {
    const fallback = await response.text();
    try {
      state = applyPayload(JSON.parse(fallback), state);
    } catch {
      state.text = fallback;
      state.changed = true;
    }
    state.done = true;
    emit(true);
    return {
      conversationId: state.conversationId,
      text: state.text,
      suggestions: state.suggestions,
      packages: state.packages || [],
    };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const contentType = String(response.headers.get('content-type') || '').toLowerCase();
  const looksLikeSse = contentType.includes('text/event-stream');

  while (true) {
    const { value, done } = await reader.read();
    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true });

    if (looksLikeSse || buffer.includes('data:')) {
      const parts = buffer.split(/\r?\n\r?\n/);
      buffer = parts.pop() || '';
      parts.forEach((block) => {
        const payload = parseSseBlock(block);
        if (!payload) {
          return;
        }
        state = applyPayload(payload, { ...state, changed: false });
        if (state.changed || state.done) {
          emit();
        }
      });
      continue;
    }

    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || '';
    lines.forEach((line) => {
      if (!line) {
        return;
      }
      const trimmed = line.trim();
      if (!trimmed) {
        return;
      }
      try {
        state = applyPayload(JSON.parse(trimmed), { ...state, changed: false });
      } catch {
        // Raw line token — keep original line content (not trimmed) for spaces.
        state = {
          ...state,
          text: `${state.text}${line}`,
          changed: true,
        };
      }
      if (state.changed || state.done) {
        emit();
      }
    });
  }

  const trailing = buffer;
  if (trailing.trim()) {
    if (looksLikeSse || trailing.trimStart().startsWith('data:')) {
      const payload = parseSseBlock(trailing);
      if (payload) {
        state = applyPayload(payload, { ...state, changed: false });
      }
    } else {
      try {
        state = applyPayload(JSON.parse(trailing.trim()), { ...state, changed: false });
      } catch {
        state = {
          ...state,
          text: `${state.text}${trailing}`,
          changed: true,
        };
      }
    }
  }

  state.done = true;
  emit(true);

  return {
    conversationId: state.conversationId,
    text: state.text,
    suggestions: state.suggestions,
    packages: state.packages || [],
  };
};
