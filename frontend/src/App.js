import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { humanizeText } from './api/humanize';
import { exportWriting } from './api/export';
import {
  createHistorySession,
  deleteHistorySession,
  getHistorySession,
  listHistorySessions,
  renameHistorySession,
} from './api/history';
import { analyzeDiagnostics, analyzeOriginality } from './api/review';

const initialSettings = {
  provider: 'ollama',
  model: 'llama3.2',
  tone: 'natural',
  temperature: 0.72,
  stages: 3,
  review_citations: false,
  language: 'English',
  max_output_length: '',
  formality: null,
  creativity: null,
  custom_style_profile: '',
  writing_sample: '',
  preserve_meaning: true,
  preserve_citations: true,
};

const navigation = [
  { id: 'dashboard', label: 'Dashboard', icon: '⌂' },
  { id: 'studio', label: 'Writing studio', icon: '✎' },
  { id: 'student', label: 'Student & research', icon: '▤' },
  { id: 'professional', label: 'Professional mode', icon: '▣' },
  { id: 'originality', label: 'Originality analysis', icon: '◎' },
  { id: 'diagnostics', label: 'Writing diagnostics', icon: '⌁' },
  { id: 'history', label: 'Writing history', icon: '◷' },
  { id: 'settings', label: 'Settings', icon: '⚙' },
];

const pageCopy = {
  dashboard: {
    eyebrow: 'YOUR WRITING WORKSPACE',
    title: 'A clearer place to write.',
    subtitle: 'Improve clarity and flow while keeping your ideas and citations yours.',
  },
  studio: {
    eyebrow: 'AI-POWERED WRITING STUDIO',
    title: 'Make every word sound like you.',
    subtitle: 'Improve clarity, flow, and tone while keeping your original meaning intact.',
  },
  student: {
    eyebrow: 'STUDENT & RESEARCH',
    title: 'Thoughtful academic editing.',
    subtitle: 'Refine research and coursework writing while preserving claims, terminology, and citations.',
  },
  professional: {
    eyebrow: 'PROFESSIONAL MODE',
    title: 'Polish your professional writing.',
    subtitle: 'Make reports, emails, and technical writing clearer without changing your intent.',
  },
  originality: {
    eyebrow: 'REVIEW YOUR WRITING',
    title: 'Originality analysis.',
    subtitle: 'Understand what this review can and cannot tell you about your writing.',
  },
  diagnostics: {
    eyebrow: 'WRITING QUALITY',
    title: 'Writing diagnostics.',
    subtitle: 'Review clarity, repetition, readability, and flow as writing signals—not detection results.',
  },
  history: {
    eyebrow: 'YOUR SAVED WORK',
    title: 'Writing history.',
    subtitle: 'Save, find, reopen, rename, and remove your local writing sessions.',
  },
  settings: {
    eyebrow: 'PREFERENCES',
    title: 'Settings.',
    subtitle: 'Choose and save the writing preferences used for your next request.',
  },
};

function getActiveNavigation(page, writingMode) {
  if (page === 'studio' && writingMode === 'student') return 'student';
  if (page === 'studio' && writingMode === 'professional') return 'professional';
  return page;
}

function getWordCount(value) {
  return value.trim() ? value.trim().split(/\s+/).length : 0;
}

function getReadingTime(wordCount) {
  return wordCount < 200 ? '< 1 min' : `${Math.ceil(wordCount / 200)} min`;
}

function createHumanizePayload(settings, text, writingMode) {
  const stages = Number(settings.stages);
  const payload = {
    text,
    provider: settings.provider,
    model: settings.model,
    tone: settings.tone,
    temperature: settings.temperature,
    stages,
    passes: stages,
    mode: writingMode === 'student'
      ? 'student_research'
      : writingMode === 'professional'
        ? 'professional'
        : 'general',
    review_citations: settings.review_citations,
    language: settings.language,
    preserve_meaning: settings.preserve_meaning,
    preserve_citations: settings.preserve_citations,
  };

  ['formality', 'creativity'].forEach(key => {
    if (settings[key] !== null && settings[key] !== '') {
      payload[key] = Number(settings[key]);
    }
  });
  ['custom_style_profile', 'writing_sample'].forEach(key => {
    if (settings[key].trim()) payload[key] = settings[key].trim();
  });
  if (settings.max_output_length !== '') {
    payload.max_output_length = Number(settings.max_output_length);
  }
  return payload;
}

function PageIntro({ page }) {
  const copy = pageCopy[page];
  return (
    <section className={`hero hero-${page}`} aria-labelledby="page-title">
      <div className="eyebrow">{copy.eyebrow}</div>
      <h1 id="page-title">{copy.title}</h1>
      <p className="subtitle">{copy.subtitle}</p>
    </section>
  );
}

function formatEvidence(evidence) {
  if (typeof evidence === 'string') return evidence;
  return JSON.stringify(evidence);
}

function OriginalityReviewPage({ initialOriginalText, initialRevisedText }) {
  const [originalText, setOriginalText] = useState(initialOriginalText);
  const [revisedText, setRevisedText] = useState(initialRevisedText);
  const [reviewCitations, setReviewCitations] = useState(false);
  const [providerConsent, setProviderConsent] = useState(false);
  const [submittedTexts, setSubmittedTexts] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const provider = result?.external_provider;
  const canShowProvider = provider
    && ['consent_required', 'completed', 'failed'].includes(provider.status);
  const canConsent = provider?.status === 'consent_required'
    && submittedTexts?.original === originalText
    && submittedTexts?.revised === revisedText;

  function updateText(setter, value) {
    setter(value);
    setResult(null);
    setSubmittedTexts(null);
    setProviderConsent(false);
    setError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    if (!originalText.trim() && !revisedText.trim()) {
      setError('Enter an original or revised version before running the review.');
      return;
    }

    setResult(null);
    setSubmittedTexts(null);
    setProviderConsent(false);
    setLoading(true);
    try {
      const nextResult = await analyzeOriginality({
        original_text: originalText,
        revised_text: revisedText,
        review_citations: reviewCitations,
        external_provider_consent: Boolean(canConsent && providerConsent),
      });
      setResult(nextResult);
      setSubmittedTexts({ original: originalText, revised: revisedText });
      setProviderConsent(false);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  const comparison = result?.comparison;
  const citationGuidance = result?.citation_guidance;

  return (
    <section className="review-page panel" aria-labelledby="originality-review-heading">
      <div className="review-intro">
        <div className="empty-state-icon" aria-hidden="true">◎</div>
        <h2 id="originality-review-heading">A careful, transparent review</h2>
        <p>
          Local text-overlap indicators compare only the versions you provide. They do
          not search external sources or establish plagiarism, originality, or AI authorship.
        </p>
      </div>
      <form className="review-form" onSubmit={handleSubmit}>
        <div className="review-input-grid">
          <label>
            Original text for comparison
            <textarea
              value={originalText}
              maxLength={30000}
              disabled={loading}
              onChange={event => updateText(setOriginalText, event.target.value)}
              placeholder="Paste the original version (optional for single-text review)"
            />
          </label>
          <label>
            Revised text for comparison
            <textarea
              value={revisedText}
              maxLength={30000}
              disabled={loading}
              onChange={event => updateText(setRevisedText, event.target.value)}
              placeholder="Paste the revised version or text to review"
            />
          </label>
        </div>
        <label className="citation-review-option">
          <input
            type="checkbox"
            checked={reviewCitations}
            disabled={loading}
            onChange={event => setReviewCitations(event.target.checked)}
          />
          <span className="citation-review-copy">
            <strong>Review citation needs</strong>
            <small>Opt-in local advice only. It does not verify claims or create references.</small>
          </span>
        </label>
        {canConsent && (
          <div className="provider-consent notice-card">
            <strong>Authorized external provider configured</strong>
            <span>{provider.disclosure}</span>
            <span>Limitations: {provider.limitations}</span>
            <label className="citation-review-option">
              <input
                type="checkbox"
                checked={providerConsent}
                disabled={loading}
                onChange={event => setProviderConsent(event.target.checked)}
              />
              <span className="citation-review-copy">
                <strong>I consent to send both text versions to the configured similarity provider</strong>
                <small>No text is sent unless you select this and run the review again.</small>
              </span>
            </label>
          </div>
        )}
        <button className="primary-button review-submit" type="submit" disabled={loading}>
          {loading ? 'Reviewing your text…' : 'Analyze originality'}
        </button>
        {loading && <div className="request-progress" role="status">Running the requested review…</div>}
        {error && <div className="error" role="alert">{error}</div>}
      </form>

      {result && (
        <section className="review-results" aria-labelledby="originality-results-heading">
          <h2 id="originality-results-heading">Originality review results</h2>
          <p className="review-disclaimer">{result.disclaimer}</p>
          <div className="review-result-card">
            <h3>Text comparison</h3>
            {comparison?.available ? (
              <>
                <p className="review-metric">
                  Unique-word overlap indicator: <strong>{comparison.word_overlap_percent}%</strong>
                </p>
                <p>{comparison.method}. {comparison.explanation}</p>
                <h4>Matching passages in the supplied versions</h4>
                {comparison.matched_passages?.length ? (
                  <ul className="review-findings">
                    {comparison.matched_passages.map((item, index) => (
                      <li key={`${item.phrase}-${index}`}>
                        <strong>{item.phrase}</strong><span>{item.reason}</span>
                      </li>
                    ))}
                  </ul>
                ) : <p>No matching passage indicators were returned.</p>}
              </>
            ) : (
              <p>{comparison?.explanation || 'Provide both versions to compare text overlap.'}</p>
            )}
          </div>

          <div className="review-result-card">
            <h3>Repeated phrases</h3>
            {result.repeated_phrases?.length ? (
              <ul className="review-findings">
                {result.repeated_phrases.map((item, index) => (
                  <li key={`${item.phrase}-${index}`}>
                    <strong>{item.phrase} <span className="finding-count">(×{item.count})</span></strong>
                    <span>{item.reason}</span>
                    <span>Suggestion: {item.suggestion}</span>
                  </li>
                ))}
              </ul>
            ) : <p>No repeated phrases were identified by this local heuristic.</p>}
          </div>

          {citationGuidance?.status === 'advisory_only' && (
            <div className="review-result-card" aria-labelledby="citation-guidance-heading">
              <h3 id="citation-guidance-heading">Citation-needs guidance <span className="advisory-label">Advisory only</span></h3>
              <p>{citationGuidance.message} This does not verify existing references.</p>
              {citationGuidance.findings?.length ? (
                <ul className="review-findings">
                  {citationGuidance.findings.map((item, index) => (
                    <li key={`${item.category}-${index}`}>
                      <strong>{item.category.replace(/_/g, ' ')}</strong>
                      {item.excerpt && <span>“{item.excerpt}”</span>}
                      <span>{item.reason}</span>
                      <span>Suggestion: {item.suggestion}</span>
                    </li>
                  ))}
                </ul>
              ) : <p>No citation-needs signals were returned.</p>}
            </div>
          )}

          {canShowProvider && provider.status !== 'consent_required' && (
            <div className="review-result-card external-provider-results" aria-labelledby="external-provider-heading">
              <h3 id="external-provider-heading">
                {provider.status === 'completed'
                  ? `External provider result (${provider.provider})`
                  : 'External provider consent and disclosure'}
              </h3>
              <p>{provider.message}</p>
              {provider.disclosure && <p><strong>Disclosure:</strong> {provider.disclosure}</p>}
              {provider.limitations && <p><strong>Limitations:</strong> {provider.limitations}</p>}
              {provider.status === 'completed' && provider.result !== undefined && (
                <pre>{typeof provider.result === 'string'
                  ? provider.result
                  : JSON.stringify(provider.result, null, 2)}</pre>
              )}
              {provider.status === 'failed' && <p role="alert">The configured provider did not complete this request.</p>}
            </div>
          )}
        </section>
      )}
    </section>
  );
}

function DiagnosticsReviewPage({ initialText }) {
  const [text, setText] = useState(initialText);
  const [language, setLanguage] = useState('English');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    if (!text.trim()) {
      setError('Enter text before running writing diagnostics.');
      return;
    }
    setResult(null);
    setLoading(true);
    try {
      setResult(await analyzeDiagnostics({ text, language: language.trim() || 'English' }));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="review-page panel" aria-labelledby="diagnostics-review-heading">
      <div className="review-intro">
        <div className="empty-state-icon" aria-hidden="true">⌁</div>
        <h2 id="diagnostics-review-heading">Actionable writing signals</h2>
        <p>
          These local diagnostics offer non-definitive writing-quality signals, not
          authorship detection, fact-checking, or plagiarism assessment.
        </p>
      </div>
      <form className="review-form diagnostics-form" onSubmit={handleSubmit}>
        <label>
          Text to review
          <textarea
            value={text}
            maxLength={30000}
            disabled={loading}
            onChange={event => { setText(event.target.value); setResult(null); setError(''); }}
            placeholder="Paste the writing you want to review"
          />
        </label>
        <label className="language-field">
          Language for readability estimate
          <input
            type="text"
            value={language}
            maxLength={60}
            disabled={loading}
            onChange={event => { setLanguage(event.target.value); setResult(null); }}
          />
        </label>
        <button className="primary-button review-submit" type="submit" disabled={loading}>
          {loading ? 'Analyzing writing…' : 'Analyze writing'}
        </button>
        {loading && <div className="request-progress" role="status">Analyzing writing quality…</div>}
        {error && <div className="error" role="alert">{error}</div>}
      </form>

      {result && (
        <section className="review-results" aria-labelledby="diagnostics-results-heading">
          <h2 id="diagnostics-results-heading">Writing diagnostics results</h2>
          <p className="review-disclaimer">{result.disclaimer} {result.advisory_note}</p>
          <div className="diagnostic-metrics" aria-label="Text summary">
            <div><strong>{result.summary.word_count}</strong><span>Words</span></div>
            <div><strong>{result.summary.sentence_count}</strong><span>Sentences</span></div>
            <div><strong>{result.summary.paragraph_count}</strong><span>Paragraphs</span></div>
            <div>
              <strong>
                {result.metrics.readability.score === null
                  ? 'N/A'
                  : result.metrics.readability.score}
              </strong>
              <span>Approx. readability</span>
            </div>
          </div>
          <p className="review-note">
            {result.metrics.readability.status === 'not_available_for_language'
              ? `Readability formula not available for ${result.metrics.readability.language}.`
              : `${result.metrics.readability.formula} is an approximate estimate.`}
            {' '}Paragraph flow signal: {result.metrics.paragraph_flow.status.replace(/_/g, ' ')}.
          </p>
          <div className="review-result-card">
            <h3>Signals and suggestions</h3>
            {result.findings?.length ? (
              <ul className="review-findings">
                {result.findings.map((item, index) => (
                  <li key={`${item.category}-${index}`}>
                    <strong>{item.title}</strong>
                    <span>{item.reason}</span>
                    {item.evidence !== undefined && (
                      <span>Evidence: {formatEvidence(item.evidence)}</span>
                    )}
                    <span>Suggestion: {item.suggestion}</span>
                  </li>
                ))}
              </ul>
            ) : <p>No obvious signals were returned; review the writing in context.</p>}
          </div>
        </section>
      )}
    </section>
  );
}

function InformationPage({
  page,
  onOpenStudio,
  onOpenSettings,
  onOpenPage,
  settings,
  wordCount,
  draftText,
  writingMode,
  onUpdateSetting,
  onProviderChange,
  onSaveSettings,
  theme,
  onThemeChange,
  density,
  onDensityChange,
  editorFontSize,
  onEditorFontSizeChange,
}) {
  if (page === 'dashboard') {
    const draftPreview = draftText.trim();
    return (
      <section className="dashboard-content" aria-label="Workspace overview">
        <div className="dashboard-grid">
          <article className="overview-card draft-overview-card panel">
            <span className="overview-label">CURRENT DRAFT</span>
            <div className="draft-stats">
              <strong className="overview-value">{wordCount}</strong>
              <span className="overview-description">words · {draftText.length.toLocaleString()} characters</span>
            </div>
            <p className={`draft-preview${draftPreview ? '' : ' is-empty'}`}>
              {draftPreview
                ? `${draftPreview.slice(0, 260)}${draftPreview.length > 260 ? '…' : ''}`
                : 'No draft yet. Start writing and your draft preview will appear here.'}
            </p>
            <span className="draft-reading-time">
              Estimated reading time: {getReadingTime(wordCount)}
            </span>
            <button type="button" className="secondary-button" onClick={onOpenStudio}>
              {wordCount ? 'Continue writing' : 'Start writing'} <span aria-hidden="true">→</span>
            </button>
          </article>
          <article className="overview-card panel">
            <span className="overview-label">YOUR WRITING SETUP</span>
            <strong className="overview-value overview-provider">
              {settings.provider === 'ollama' ? 'Ollama · Local' : 'OpenAI · Cloud'}
            </strong>
            <dl className="dashboard-setup-list">
              <div><dt>Model</dt><dd>{settings.model}</dd></div>
              <div><dt>Writing mode</dt><dd>{writingMode === 'student' ? 'Student & research' : writingMode === 'professional' ? 'Professional' : 'General'}</dd></div>
              <div><dt>Tone · passes</dt><dd>{settings.tone} · {settings.stages}</dd></div>
            </dl>
            <button type="button" className="secondary-button" onClick={onOpenSettings}>
              Adjust preferences <span aria-hidden="true">→</span>
            </button>
          </article>
        </div>
        <section className="dashboard-quick-actions panel" aria-labelledby="quick-actions-heading">
          <div>
            <span className="overview-label">PICK UP WHERE YOU LEFT OFF</span>
            <h2 id="quick-actions-heading">Quick actions</h2>
          </div>
          <div className="quick-action-buttons">
            <button type="button" className="secondary-button" onClick={onOpenStudio}>Writing studio <span aria-hidden="true">→</span></button>
            <button type="button" className="secondary-button" onClick={() => onOpenPage('history')}>Writing history <span aria-hidden="true">→</span></button>
            <button type="button" className="secondary-button" onClick={() => onOpenPage('diagnostics')}>Writing diagnostics <span aria-hidden="true">→</span></button>
          </div>
        </section>
        <div className="dashboard-note panel">
          <span className="dashboard-note-icon" aria-hidden="true">✦</span>
          <div>
            <h2>Writing that stays yours</h2>
            <p>
              HumanizeAI helps improve writing quality. Review suggestions yourself and
              verify sources; citation guidance is advisory and does not check plagiarism.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="settings-page">
      <section className="writing-preferences panel" aria-labelledby="settings-heading">
        <div className="settings-section-heading">
          <div className="empty-state-icon" aria-hidden="true">⚙</div>
          <div>
            <h2 id="settings-heading">Writing preferences</h2>
            <p>Choose the defaults used by the writing studio.</p>
          </div>
        </div>
        <div className="settings-grid">
          <label>AI provider
            <select value={settings.provider} onChange={event => onProviderChange(event.target.value)}>
              <option value="ollama">Ollama · Local (recommended)</option>
              <option value="openai">OpenAI · Cloud</option>
            </select>
          </label>
          <label>Model
            <select value={settings.model} onChange={event => onUpdateSetting('model', event.target.value)}>
              {settings.provider === 'ollama' ? (
                <>
                  <option value="llama3.2">Llama 3.2</option>
                  <option value="mistral">Mistral</option>
                  <option value="llama3">Llama 3</option>
                </>
              ) : (
                <>
                  <option value="gpt-4o-mini">GPT-4o mini</option>
                  <option value="gpt-4o">GPT-4o</option>
                </>
              )}
            </select>
          </label>
          <label>Tone
            <select value={settings.tone} onChange={event => onUpdateSetting('tone', event.target.value)}>
              <option value="natural">Natural</option>
              <option value="simpler">Simpler</option>
              <option value="academic">Academic</option>
              <option value="casual">Casual</option>
              <option value="professional">Professional</option>
            </select>
          </label>
          <label>Processing passes
            <select value={settings.stages} onChange={event => onUpdateSetting('stages', Number(event.target.value))}>
              <option value="1">1 · Quick edit</option>
              <option value="2">2 · Balanced</option>
              <option value="3">3 · Thorough</option>
              <option value="4">4 · Extended</option>
              <option value="5">5 · Detailed</option>
              <option value="6">6 · Full review</option>
            </select>
          </label>
          <label>Output language
            <input
              type="text"
              value={settings.language}
              maxLength={60}
              onChange={event => onUpdateSetting('language', event.target.value)}
            />
          </label>
        </div>
        <label className="citation-review-option">
          <input
            type="checkbox"
            checked={settings.review_citations}
            onChange={event => onUpdateSetting('review_citations', event.target.checked)}
          />
          <span className="citation-review-copy">
            <strong>Review citation needs</strong>
            <small>Include advisory-only citation guidance in writing requests.</small>
          </span>
        </label>
        <div className="temperature settings-temperature">
          <div className="range-label">
            <label htmlFor="settings-temperature">Creativity</label>
            <strong>{Number(settings.temperature).toFixed(2)}</strong>
          </div>
          <input
            id="settings-temperature"
            type="range"
            min="0.4"
            max="1"
            step="0.01"
            value={settings.temperature}
            onChange={event => onUpdateSetting('temperature', Number(event.target.value))}
          />
          <div className="range-ends"><span>More precise</span><span>More expressive</span></div>
        </div>
        <p className="privacy-disclosure">
          {settings.provider === 'ollama'
            ? 'Ollama is selected by default. Requests are processed by your local Ollama setup.'
            : 'OpenAI requires valid API credentials and sends text to the configured cloud provider.'}
        </p>
        <button type="button" className="primary-button save-preferences-button" onClick={onSaveSettings}>
          Save writing preferences
        </button>
        <p className="settings-save-note" role="status">Preferences are saved on this device and restored when you return.</p>
      </section>

      <section className="appearance-settings panel" aria-labelledby="appearance-heading">
        <div className="appearance-heading">
          <span className="settings-section-icon" aria-hidden="true">◐</span>
          <div>
            <h2 id="appearance-heading">Appearance</h2>
            <p>Personalize how HumanizeAI looks on this device.</p>
          </div>
        </div>
        <fieldset className="theme-control">
          <legend>Color theme</legend>
          <div className="theme-options">
            {['light', 'dark'].map(option => (
              <button
                key={option}
                type="button"
                className={`theme-option${theme === option ? ' is-selected' : ''}`}
                aria-pressed={theme === option}
                onClick={() => onThemeChange(option)}
              >
                <span className={`theme-preview theme-preview-${option}`} aria-hidden="true" />
                <span>{option === 'light' ? 'Light mode' : 'Dark mode'}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <div className="appearance-controls">
          <label>
            Interface spacing
            <select value={density} onChange={event => onDensityChange(event.target.value)}>
              <option value="comfortable">Comfortable</option>
              <option value="compact">Compact</option>
            </select>
            <small>Choose the amount of space between controls and sections.</small>
          </label>
          <label>
            Editor text size
            <select value={editorFontSize} onChange={event => onEditorFontSizeChange(event.target.value)}>
              <option value="small">Small</option>
              <option value="medium">Medium</option>
              <option value="large">Large</option>
            </select>
            <small>Adjust the writing editor for comfortable reading.</small>
          </label>
        </div>
        <p className="settings-save-note" role="status">Appearance preferences are saved on this device.</p>
      </section>
    </div>
  );
}

function getStoredPreference(key, allowedValues, fallback) {
  const savedValue = window.localStorage.getItem(key);
  return allowedValues.includes(savedValue) ? savedValue : fallback;
}

function getStoredWritingSettings() {
  const savedSettings = window.localStorage.getItem('humanizeai-writing-settings');
  if (!savedSettings) return initialSettings;

  try {
    const parsedSettings = JSON.parse(savedSettings);
    if (!parsedSettings || typeof parsedSettings !== 'object' || Array.isArray(parsedSettings)) {
      return initialSettings;
    }

    const provider = ['ollama', 'openai'].includes(parsedSettings.provider)
      ? parsedSettings.provider
      : initialSettings.provider;
    const models = provider === 'ollama'
      ? ['llama3.2', 'mistral', 'llama3']
      : ['gpt-4o-mini', 'gpt-4o'];
    const tones = ['natural', 'simpler', 'academic', 'casual', 'professional'];
    return {
      ...initialSettings,
      ...parsedSettings,
      provider,
      model: models.includes(parsedSettings.model)
        ? parsedSettings.model
        : (provider === 'ollama' ? 'llama3.2' : 'gpt-4o-mini'),
      tone: tones.includes(parsedSettings.tone) ? parsedSettings.tone : initialSettings.tone,
      stages: Number.isInteger(parsedSettings.stages) && parsedSettings.stages >= 1 && parsedSettings.stages <= 6
        ? parsedSettings.stages
        : initialSettings.stages,
      temperature: Number.isFinite(parsedSettings.temperature)
        ? Math.min(1, Math.max(0.4, parsedSettings.temperature))
        : initialSettings.temperature,
    };
  } catch (error) {
    console.error('Saved writing preferences could not be read.', error);
    return initialSettings;
  }
}

function modeForHistory(writingMode) {
  if (writingMode === 'student') return 'student_research';
  return writingMode === 'professional' ? 'professional' : 'general';
}

function writingModeFromHistory(mode) {
  if (mode === 'student_research' || mode === 'student' || mode === 'research' || mode === 'student/research') {
    return 'student';
  }
  return mode === 'professional' ? 'professional' : 'general';
}

const exportFormats = ['txt', 'docx', 'pdf'];

function downloadExport(blob, filename) {
  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(objectUrl);
}

function ExportFormatButtons({ disabled, labelForFormat, onExport }) {
  return (
    <div className="export-format-buttons">
      {exportFormats.map(format => (
        <button
          key={format}
          type="button"
          className="secondary-button"
          onClick={() => onExport(format)}
          disabled={disabled}
        >
          {labelForFormat(format)}
        </button>
      ))}
    </div>
  );
}

function ExportNotice({ exportState, stateKey }) {
  if (exportState.key !== stateKey || (!exportState.error && !exportState.message)) return null;
  if (exportState.error) {
    return <p className="export-error" role="alert">{exportState.error}</p>;
  }
  return <p className="export-success" role="status">{exportState.message}</p>;
}

function SavedSessionExportControls({ session, exportState, onExport }) {
  const [selection, setSelection] = useState('revised');
  const stateKey = `history:${session.id}`;
  const isPending = exportState.pending && exportState.key === stateKey;
  const title = session.title || 'saved writing';

  return (
    <div className="saved-export">
      <label htmlFor={`export-selection-${session.id}`}>Writing to export for {title}</label>
      <div className="saved-export-controls">
        <select
          id={`export-selection-${session.id}`}
          value={selection}
          onChange={event => setSelection(event.target.value)}
        >
          <option value="revised">Revised writing</option>
          <option value="original">Original writing</option>
        </select>
        <ExportFormatButtons
          disabled={exportState.pending}
          labelForFormat={format => (
            isPending && exportState.format === format
              ? `Preparing ${format.toUpperCase()} for ${title}…`
              : `Export ${selection} as ${format.toUpperCase()} for ${title}`
          )}
          onExport={format => onExport({
            format,
            session_id: session.id,
            selection,
          }, stateKey, format, title)}
        />
      </div>
      <ExportNotice exportState={exportState} stateKey={stateKey} />
    </div>
  );
}

function HistoryPage({
  sessions,
  search,
  setSearch,
  loading,
  error,
  message,
  onSearch,
  onRefresh,
  onSaveDraft,
  onReopen,
  openingSessionId,
  onRename,
  onDelete,
  editingSessionId,
  editTitle,
  setEditTitle,
  onStartRename,
  deleteConfirmationId,
  onStartDelete,
  onCancelDelete,
  hasDraft,
  saveTitle,
  setSaveTitle,
  exportState,
  onExport,
}) {
  return (
    <section className="history-page" aria-label="Saved writing sessions">
      <div className="history-toolbar panel">
        <form className="history-search" onSubmit={onSearch}>
          <label htmlFor="history-search">Search saved writing</label>
          <div>
            <input
              id="history-search"
              type="search"
              value={search}
              onChange={event => setSearch(event.target.value)}
              maxLength={200}
              placeholder="Search titles and saved text"
            />
            <button type="submit" className="secondary-button" disabled={loading}>
              Search history
            </button>
          </div>
        </form>
        <form className="history-save" onSubmit={onSaveDraft}>
          <label htmlFor="history-save-title">Session title (optional)</label>
          <div>
            <input
              id="history-save-title"
              type="text"
              value={saveTitle}
              onChange={event => setSaveTitle(event.target.value)}
              maxLength={120}
              placeholder="Untitled draft"
            />
            <button type="submit" className="primary-button" disabled={!hasDraft || loading}>
              Save current draft
            </button>
          </div>
          {!hasDraft && <small>Enter writing in the studio before saving a draft.</small>}
        </form>
      </div>

      <div className="history-feedback" aria-live="polite">
        {loading && <p className="history-loading">Loading saved writing…</p>}
        {error && (
          <div className="error" role="alert">
            {error}
            <button type="button" className="text-button" onClick={onRefresh}>Try again</button>
          </div>
        )}
        {message && <p role="status" className="history-success">{message}</p>}
      </div>

      {!loading && !error && sessions.length === 0 && (
        <section className="information-panel panel history-empty" aria-labelledby="history-heading">
          <div className="empty-state-icon" aria-hidden="true">◷</div>
          <h2 id="history-heading">{search.trim() ? 'No matching sessions' : 'No saved sessions yet'}</h2>
          <p>
            {search.trim()
              ? 'Try another search, or save your current writing as a session.'
              : 'Save a draft from this page whenever you want to keep it. Your writing is stored locally in the configured SQLite database.'}
          </p>
          <div className="notice-card">
            <strong>Your writing, your control</strong>
            <span>Saved sessions contain writing and selected non-secret settings only. Provider credentials are never included.</span>
          </div>
        </section>
      )}

      {!loading && sessions.length > 0 && (
        <div className="history-list" aria-label="Saved sessions">
          {sessions.map(session => (
            <article className="history-card panel" key={session.id}>
              <div className="history-card-main">
                <div>
                  {editingSessionId === session.id ? (
                    <form className="history-rename" onSubmit={event => onRename(event, session.id)}>
                      <label htmlFor={`rename-${session.id}`}>New title for {session.title}</label>
                      <input
                        id={`rename-${session.id}`}
                        value={editTitle}
                        onChange={event => setEditTitle(event.target.value)}
                        maxLength={120}
                        required
                      />
                      <button type="submit" className="secondary-button">Save title</button>
                      <button type="button" className="text-button" onClick={() => onStartRename(null, '')}>Cancel</button>
                    </form>
                  ) : (
                    <h2>{session.title}</h2>
                  )}
                  <p className="history-meta">
                    <time dateTime={session.created_at}>{new Date(session.created_at).toLocaleString()}</time>
                    <span>{session.mode === 'professional' ? 'Professional' : session.mode === 'general' ? 'General' : 'Student & research'}</span>
                    <span>{session.tone}</span>
                    <span>{session.provider === 'ollama' ? 'Ollama · Local' : 'OpenAI · Cloud'}</span>
                    {session.model && <span>{session.model}</span>}
                    <span>{session.stage_count} {session.stage_count === 1 ? 'stage' : 'stages'}</span>
                  </p>
                </div>
                <div className="history-actions">
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => onReopen(session.id)}
                    disabled={Boolean(openingSessionId)}
                  >
                    {openingSessionId === session.id ? 'Opening…' : `Reopen ${session.title}`}
                  </button>
                  {editingSessionId !== session.id && (
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => onStartRename(session.id, session.title)}
                    >
                      Rename {session.title}
                    </button>
                  )}
                  {deleteConfirmationId === session.id ? (
                    <div className="history-delete-confirm">
                      <span>Delete this saved session?</span>
                      <button type="button" className="text-button" onClick={() => onDelete(session.id)}>
                        Confirm delete {session.title}
                      </button>
                      <button type="button" className="text-button" onClick={onCancelDelete}>Cancel</button>
                    </div>
                  ) : (
                    <button type="button" className="text-button" onClick={() => onStartDelete(session.id)}>
                      Delete {session.title}
                    </button>
                  )}
                </div>
              </div>
              <SavedSessionExportControls
                session={session}
                exportState={exportState}
                onExport={onExport}
              />
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export default function App() {
  const [text, setText] = useState('');
  const [settings, setSettings] = useState(getStoredWritingSettings);
  const [theme, setTheme] = useState(() => getStoredPreference('humanizeai-theme', ['light', 'dark'], 'dark'));
  const [density, setDensity] = useState(() => getStoredPreference('humanizeai-density', ['comfortable', 'compact'], 'comfortable'));
  const [editorFontSize, setEditorFontSize] = useState(() => getStoredPreference('humanizeai-editor-size', ['small', 'medium', 'large'], 'medium'));
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [page, setPage] = useState('studio');
  const [writingMode, setWritingMode] = useState('general');
  const [historySessions, setHistorySessions] = useState([]);
  const [historySearch, setHistorySearch] = useState('');
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [historyMessage, setHistoryMessage] = useState('');
  const [historySaveTitle, setHistorySaveTitle] = useState('');
  const [editingSessionId, setEditingSessionId] = useState(null);
  const [historyEditTitle, setHistoryEditTitle] = useState('');
  const [deleteConfirmationId, setDeleteConfirmationId] = useState(null);
  const [openingSessionId, setOpeningSessionId] = useState(null);
  const [currentExportSelection, setCurrentExportSelection] = useState('current');
  const [exportState, setExportState] = useState({
    key: '',
    format: '',
    pending: false,
    error: '',
    message: '',
  });

  const wordCount = useMemo(
    () => getWordCount(text),
    [text],
  );
  const activeNavigation = getActiveNavigation(page, writingMode);

  const update = (key, value) => setSettings(current => ({ ...current, [key]: value }));
  const updateProvider = provider => setSettings(current => ({
    ...current,
    provider,
    model: provider === 'openai' ? 'gpt-4o-mini' : 'llama3.2',
  }));
  const saveWritingPreferences = () => {
    window.localStorage.setItem('humanizeai-writing-settings', JSON.stringify(settings));
  };

  const refreshHistory = useCallback(async (search = '') => {
    setHistoryLoading(true);
    setHistoryError('');
    try {
      setHistorySessions(await listHistorySessions(search));
    } catch (requestError) {
      setHistoryError(requestError.message);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (page === 'history') refreshHistory('');
  }, [page, refreshHistory]);

  useEffect(() => {
    window.localStorage.setItem('humanizeai-writing-settings', JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    window.localStorage.setItem('humanizeai-theme', theme);
    window.localStorage.setItem('humanizeai-density', density);
    window.localStorage.setItem('humanizeai-editor-size', editorFontSize);
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.density = density;
    document.documentElement.dataset.editorSize = editorFontSize;
  }, [theme, density, editorFontSize]);

  function navigateTo(pageId) {
    if (pageId === 'student' || pageId === 'professional') {
      setWritingMode(pageId);
      setPage('studio');
      setError('');
      if (pageId === 'student') update('tone', 'academic');
      if (pageId === 'professional') update('tone', 'professional');
      return;
    }
    if (pageId === 'studio') setWritingMode('general');
    setPage(pageId);
    setError('');
  }

  async function handleSaveDraft(event) {
    event.preventDefault();
    setHistoryError('');
    setHistoryMessage('');
    if (!text.trim()) {
      setHistoryError('Enter writing in the studio before saving a draft.');
      return;
    }

    setHistoryLoading(true);
    try {
      await createHistorySession({
        ...(historySaveTitle.trim() ? { title: historySaveTitle.trim() } : {}),
        original_text: text,
        revised_text: result?.final || '',
        mode: modeForHistory(writingMode),
        tone: settings.tone,
        provider: settings.provider,
        model: settings.model || null,
        stage_outputs: (result?.passes || [])
          .slice(0, 6)
          .map(stage => ({ name: stage.name, output: stage.output })),
      });
      setHistorySaveTitle('');
      setHistoryMessage('Your writing was saved to local history.');
      await refreshHistory(historySearch);
    } catch (requestError) {
      setHistoryError(requestError.message);
    } finally {
      setHistoryLoading(false);
    }
  }

  async function handleOpenHistorySession(sessionId) {
    setOpeningSessionId(sessionId);
    setHistoryError('');
    setHistoryMessage('');
    try {
      const session = await getHistorySession(sessionId);
      setText(session.original_text);
      setWritingMode(writingModeFromHistory(session.mode));
      setSettings(current => ({
        ...current,
        provider: session.provider,
        model: session.model || (session.provider === 'ollama' ? 'llama3.2' : 'gpt-4o-mini'),
        tone: session.tone,
        stages: Math.max(1, Math.min(6, session.stage_outputs?.length || current.stages)),
        review_citations: false,
      }));
      setResult(session.revised_text ? {
        original: session.original_text,
        final: session.revised_text,
        passes: session.stage_outputs || [],
      } : null);
      setCurrentExportSelection('current');
      setError('');
      setPage('studio');
    } catch (requestError) {
      setHistoryError(requestError.message);
    } finally {
      setOpeningSessionId(null);
    }
  }

  async function handleRenameSession(event, sessionId) {
    event.preventDefault();
    setHistoryError('');
    setHistoryMessage('');
    setHistoryLoading(true);
    try {
      await renameHistorySession(sessionId, historyEditTitle.trim());
      setEditingSessionId(null);
      setHistoryEditTitle('');
      setHistoryMessage('Session title updated.');
      await refreshHistory(historySearch);
    } catch (requestError) {
      setHistoryError(requestError.message);
    } finally {
      setHistoryLoading(false);
    }
  }

  async function handleDeleteSession(sessionId) {
    setHistoryError('');
    setHistoryMessage('');
    setHistoryLoading(true);
    try {
      await deleteHistorySession(sessionId);
      setDeleteConfirmationId(null);
      setHistoryMessage('Saved session deleted.');
      await refreshHistory(historySearch);
    } catch (requestError) {
      setHistoryError(requestError.message);
    } finally {
      setHistoryLoading(false);
    }
  }

  async function handleExport(payload, stateKey, format, description) {
    setExportState({ key: stateKey, format, pending: true, error: '', message: '' });
    try {
      const { blob, filename } = await exportWriting(payload);
      downloadExport(blob, filename);
      setExportState({
        key: stateKey,
        format,
        pending: false,
        error: '',
        message: `${format.toUpperCase()} download started for ${description}.`,
      });
    } catch (requestError) {
      setExportState({
        key: stateKey,
        format,
        pending: false,
        error: requestError.message || 'The selected writing could not be exported.',
        message: '',
      });
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setResult(null);
    setCurrentExportSelection('current');
    if (!text.trim()) {
      setError('Paste or type some text first.');
      return;
    }
    if (
      settings.max_output_length !== ''
      && (!Number.isInteger(Number(settings.max_output_length))
        || Number(settings.max_output_length) < 1
        || Number(settings.max_output_length) > 30000)
    ) {
      setError('Maximum output length must be a whole number from 1 to 30,000.');
      return;
    }
    setLoading(true);
    try {
      setResult(await humanizeText(createHumanizePayload(settings, text, writingMode)));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function copy(textToCopy) {
    try {
      await navigator.clipboard.writeText(textToCopy);
    } catch {
      setError('Clipboard access was blocked by your browser. Select and copy the text manually.');
    }
  }

  const isWritingPage = page === 'studio';
  const modeName = writingMode === 'student'
    ? 'Student & research'
    : writingMode === 'professional'
      ? 'Professional'
      : 'Writing studio';
  const resultOriginal = result ? (result.original || text) : '';
  const resultFinal = result ? (result.final || '') : '';
  const resultStages = result && Array.isArray(result.passes) ? result.passes : [];
  const currentExportText = !result || currentExportSelection === 'current'
    ? text
    : currentExportSelection === 'original'
      ? resultOriginal
      : resultFinal;

  return (
    <main className="shell app-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <aside className="app-sidebar" aria-label="Workspace sidebar">
        <button type="button" className="brand brand-button" onClick={() => navigateTo('dashboard')} aria-label="HumanizeAI dashboard">
          <span className="brand-mark" aria-hidden="true">H</span>
          <span>Humanize<span className="accent">AI</span></span>
        </button>
        <span className="sidebar-label">WORKSPACE</span>
        <nav className="app-navigation" aria-label="Main navigation">
          {navigation.map(item => (
            <button
              key={item.id}
              type="button"
              title={item.label}
              className={`navigation-item${activeNavigation === item.id ? ' is-active' : ''}`}
              aria-current={activeNavigation === item.id ? 'page' : undefined}
              onClick={() => navigateTo(item.id)}
            >
              <span className="navigation-icon" aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <span className="sidebar-footer-mark" aria-hidden="true">✦</span>
          <span>Thoughtful writing,<br />always yours.</span>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <span className="topbar-context">{isWritingPage ? modeName : pageCopy[page].eyebrow}</span>
          <span className="status"><i aria-hidden="true" />Ready to write</span>
        </header>
        <div id="main-content" tabIndex="-1">
        <PageIntro page={isWritingPage ? (writingMode === 'general' ? 'studio' : writingMode) : page} />

        {isWritingPage ? (
          <>
            <form className="workspace" onSubmit={handleSubmit}>
              <section className="editor panel" aria-labelledby="editor-heading">
                <div className="panel-heading">
                  <div><span className="step" aria-hidden="true">01</span><h2 id="editor-heading">Your text</h2></div>
                  <span className="muted">{wordCount} words · {text.length}/30,000</span>
                </div>
                <label className="visually-hidden" htmlFor="writing-text">Text to improve</label>
                <textarea
                  id="writing-text"
                  value={text}
                  onChange={event => setText(event.target.value)}
                  maxLength={30000}
                  placeholder="Paste your text here. Your ideas stay yours — we'll help refine the writing..."
                />
                <div className="editor-footer">
                  <button type="button" className="text-button" onClick={() => { setText(''); setResult(null); setCurrentExportSelection('current'); setError(''); }}>
                    Clear text
                  </button>
                  <span className="muted">Up to 30,000 characters</span>
                </div>
              </section>

              <section className="settings panel" aria-labelledby="settings-panel-heading">
                <div className="panel-heading"><div><span className="step" aria-hidden="true">02</span><h2 id="settings-panel-heading">Writing settings</h2></div></div>
                <div className="settings-grid">
                  <label>AI provider
                    <select value={settings.provider} onChange={event => updateProvider(event.target.value)}>
                      <option value="openai">OpenAI · Cloud</option>
                      <option value="ollama">Ollama · Local (recommended)</option>
                    </select>
                  </label>
                  <label>Model
                    <select value={settings.model} onChange={event => update('model', event.target.value)}>
                      {settings.provider === 'openai' ? (
                        <>
                          <option value="gpt-4o-mini">GPT-4o mini</option>
                          <option value="gpt-4o">GPT-4o</option>
                        </>
                      ) : (
                        <>
                          <option value="llama3.2">Llama 3.2</option>
                          <option value="mistral">Mistral</option>
                          <option value="llama3">Llama 3</option>
                        </>
                      )}
                    </select>
                  </label>
                  <label>Tone
                    <select value={settings.tone} onChange={event => update('tone', event.target.value)}>
                      <option value="natural">Natural</option>
                      <option value="simpler">Simpler</option>
                      <option value="academic">Academic</option>
                      <option value="casual">Casual</option>
                      <option value="professional">Professional</option>
                    </select>
                  </label>
                  <label>Processing passes
                    <select value={settings.stages} onChange={event => update('stages', Number(event.target.value))}>
                      <option value="1">1 · Quick edit</option>
                      <option value="2">2 · Balanced</option>
                      <option value="3">3 · Thorough</option>
                      <option value="4">4 · Extended</option>
                      <option value="5">5 · Detailed</option>
                      <option value="6">6 · Full review</option>
                    </select>
                  </label>
                </div>
                <label className="citation-review-option">
                  <input type="checkbox" checked={settings.review_citations} onChange={event => update('review_citations', event.target.checked)} />
                  <span className="citation-review-copy">
                    <strong>Review citation needs</strong>
                    <small>Flag claims that may need sources. Advisory only; uses one extra model request.</small>
                  </span>
                </label>
                <div className="temperature">
                  <div className="range-label"><label htmlFor="temperature">Creativity</label><strong>{Number(settings.temperature).toFixed(2)}</strong></div>
                  <input id="temperature" type="range" min="0.4" max="1" step="0.01" value={settings.temperature} onChange={event => update('temperature', Number(event.target.value))} />
                  <div className="range-ends"><span>More precise</span><span>More expressive</span></div>
                </div>
                <details className="advanced-settings">
                  <summary>Language, style & preservation</summary>
                  <div className="advanced-settings-content">
                    <label>Output language
                      <input
                        type="text"
                        value={settings.language}
                        maxLength={60}
                        onChange={event => update('language', event.target.value)}
                      />
                    </label>
                    <label>Maximum output length (characters)
                      <input
                        type="number"
                        min="1"
                        max="30000"
                        step="1"
                        value={settings.max_output_length}
                        aria-describedby="max-output-help"
                        onChange={event => update('max_output_length', event.target.value)}
                        placeholder="No limit"
                      />
                      <small id="max-output-help">Leave blank to use the provider's natural output length.</small>
                    </label>
                    <label>Custom style profile
                      <textarea
                        className="short-textarea"
                        value={settings.custom_style_profile}
                        maxLength={500}
                        onChange={event => update('custom_style_profile', event.target.value)}
                        placeholder="Optional style guidance (up to 500 characters)"
                      />
                    </label>
                    <label>Writing sample
                      <textarea
                        className="short-textarea"
                        value={settings.writing_sample}
                        maxLength={4000}
                        onChange={event => update('writing_sample', event.target.value)}
                        placeholder="Optional sample to guide voice (up to 4,000 characters)"
                      />
                    </label>
                    <div className="optional-style-control">
                      <label>
                        <input
                          type="checkbox"
                          checked={settings.formality !== null}
                          onChange={event => update('formality', event.target.checked ? 0.5 : null)}
                        />
                        Customize formality
                      </label>
                      <input
                        aria-label="Formality"
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        value={settings.formality === null ? 0.5 : settings.formality}
                        disabled={settings.formality === null}
                        onChange={event => update('formality', Number(event.target.value))}
                      />
                    </div>
                    <div className="optional-style-control">
                      <label>
                        <input
                          type="checkbox"
                          checked={settings.creativity !== null}
                          onChange={event => update('creativity', event.target.checked ? 0.5 : null)}
                        />
                        Customize creativity preference
                      </label>
                      <input
                        aria-label="Creativity preference"
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        value={settings.creativity === null ? 0.5 : settings.creativity}
                        disabled={settings.creativity === null}
                        onChange={event => update('creativity', Number(event.target.value))}
                      />
                    </div>
                    <label className="preservation-option">
                      <input
                        type="checkbox"
                        checked={settings.preserve_meaning}
                        onChange={event => update('preserve_meaning', event.target.checked)}
                      />
                      Preserve my meaning, claims, and facts
                    </label>
                    <label className="preservation-option">
                      <input
                        type="checkbox"
                        checked={settings.preserve_citations}
                        onChange={event => update('preserve_citations', event.target.checked)}
                      />
                      Preserve citations, quotations, and references
                    </label>
                  </div>
                </details>
                <button className="primary-button" type="submit" disabled={loading || !text.trim()}>
                  {loading ? <><span className="spinner" aria-hidden="true" /> Improving your writing...</> : <>✦ Improve my writing <span aria-hidden="true">→</span></>}
                </button>
                {loading && (
                  <div className="request-progress" role="status" aria-live="polite">
                    <progress aria-label="Writing request in progress" />
                    <span>Request in progress · {settings.stages} stages requested. Results appear when editing is complete.</span>
                  </div>
                )}
                {error && <div className="error" role="alert">{error}</div>}
                <p className="privacy-note">
                  🔒 {settings.provider === 'ollama'
                    ? 'Ollama mode processes text on your local machine, subject to your local setup.'
                    : 'OpenAI mode sends text to the configured cloud provider for processing.'}
                </p>
              </section>
            </form>

            <section className="export-panel panel" aria-labelledby="current-export-heading">
              <div className="export-panel-heading">
                <div>
                  <span className="step" aria-hidden="true">↓</span>
                  <h2 id="current-export-heading">Download writing</h2>
                </div>
                <span>Generated from your selected text</span>
              </div>
              <div className="current-export-controls">
                <label htmlFor="current-export-selection">Writing to export</label>
                <select
                  id="current-export-selection"
                  value={currentExportSelection}
                  onChange={event => setCurrentExportSelection(event.target.value)}
                >
                  <option value="current">Current draft</option>
                  {result && <option value="original">Original result</option>}
                  {result && <option value="revised">Revised result</option>}
                </select>
                <ExportFormatButtons
                  disabled={!currentExportText.trim() || exportState.pending}
                  labelForFormat={format => (
                    exportState.pending
                    && exportState.key === 'current'
                    && exportState.format === format
                      ? `Preparing ${format.toUpperCase()}…`
                      : `Export as ${format.toUpperCase()}`
                  )}
                  onExport={format => handleExport(
                    { format, text: currentExportText },
                    'current',
                    format,
                    currentExportSelection === 'current'
                      ? 'the current draft'
                      : `the ${currentExportSelection} result`,
                  )}
                />
              </div>
              <ExportNotice exportState={exportState} stateKey="current" />
            </section>

            {result && (
              <section className="results panel" aria-labelledby="results-heading">
                <div className="panel-heading">
                  <div><span className="step" aria-hidden="true">03</span><h2 id="results-heading">Your improved text</h2></div>
                  <button type="button" className="copy-button" onClick={() => copy(resultFinal)}>Copy result ↗</button>
                </div>
                <div className="comparison-grid" aria-label="Original and revised text comparison">
                  <section className="comparison-card" aria-labelledby="original-text-heading">
                    <div className="comparison-heading">
                      <h3 id="original-text-heading">Original</h3>
                      <span>{getWordCount(resultOriginal)} words · {resultOriginal.length} characters</span>
                    </div>
                    <p className="comparison-text">{resultOriginal}</p>
                  </section>
                  <section className="comparison-card revised-card" aria-labelledby="revised-text-heading">
                    <div className="comparison-heading">
                      <h3 id="revised-text-heading">Revised</h3>
                      <span>{getWordCount(resultFinal)} words · {resultFinal.length} characters</span>
                    </div>
                    <div className="final-output comparison-text">{resultFinal}</div>
                  </section>
                </div>
                <p className="reading-time">
                  Estimated reading time: {getReadingTime(getWordCount(resultFinal))} at 200 words per minute.
                </p>
                {result.citation_review && (
                  <section className="citation-review-results" aria-labelledby="citation-review-title">
                    <h3 id="citation-review-title">Citation and attribution notes</h3>
                    <p>Advisory only: verify claims and sources yourself. This does not check plagiarism or validate existing references.</p>
                    <pre>{result.citation_review}</pre>
                  </section>
                )}
                <div className="pass-list">
                  <h3>Stage-by-stage results ({resultStages.length})</h3>
                  {resultStages.map((pass, index) => (
                    <details key={pass.name}>
                      <summary><span>{String(index + 1).padStart(2, '0')}</span>{pass.name}<b>View output +</b></summary>
                      <p>{pass.output}</p>
                    </details>
                  ))}
                </div>
              </section>
            )}
          </>
        ) : page === 'history' ? (
          <HistoryPage
            sessions={historySessions}
            search={historySearch}
            setSearch={setHistorySearch}
            loading={historyLoading}
            error={historyError}
            message={historyMessage}
            onSearch={event => { event.preventDefault(); setHistoryMessage(''); refreshHistory(historySearch); }}
            onRefresh={() => refreshHistory(historySearch)}
            onSaveDraft={handleSaveDraft}
            onReopen={handleOpenHistorySession}
            openingSessionId={openingSessionId}
            onRename={handleRenameSession}
            onDelete={handleDeleteSession}
            editingSessionId={editingSessionId}
            editTitle={historyEditTitle}
            setEditTitle={setHistoryEditTitle}
            onStartRename={(sessionId, title) => { setEditingSessionId(sessionId); setHistoryEditTitle(title); }}
            deleteConfirmationId={deleteConfirmationId}
            onStartDelete={setDeleteConfirmationId}
            onCancelDelete={() => setDeleteConfirmationId(null)}
            hasDraft={Boolean(text.trim())}
            saveTitle={historySaveTitle}
            setSaveTitle={setHistorySaveTitle}
            exportState={exportState}
            onExport={handleExport}
          />
        ) : page === 'originality' ? (
          <OriginalityReviewPage
            initialOriginalText={text}
            initialRevisedText={resultFinal}
          />
        ) : page === 'diagnostics' ? (
          <DiagnosticsReviewPage initialText={text} />
        ) : (
          <InformationPage
            page={page}
            onOpenStudio={() => navigateTo('studio')}
            onOpenSettings={() => navigateTo('settings')}
            onOpenPage={navigateTo}
            settings={settings}
            wordCount={wordCount}
            draftText={text}
            writingMode={writingMode}
            onUpdateSetting={update}
            onProviderChange={updateProvider}
            onSaveSettings={saveWritingPreferences}
            theme={theme}
            onThemeChange={setTheme}
            density={density}
            onDensityChange={setDensity}
            editorFontSize={editorFontSize}
            onEditorFontSizeChange={setEditorFontSize}
          />
        )}
        </div>

        <footer>HUMANIZEAI <span>·</span> A writing improver. Review suggestions and verify sources.</footer>
      </div>
    </main>
  );
}
