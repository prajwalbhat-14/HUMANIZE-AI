import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import App from './App';
import { humanizeText } from './api/humanize';
import { exportWriting } from './api/export';
import {
  createHistorySession,
  deleteHistorySession,
  getHistorySession,
  listHistorySessions,
  renameHistorySession,
} from './api/history';

const originalUrlMethodDescriptors = {
  createObjectURL: Object.getOwnPropertyDescriptor(window.URL, 'createObjectURL'),
  revokeObjectURL: Object.getOwnPropertyDescriptor(window.URL, 'revokeObjectURL'),
};
import { analyzeDiagnostics, analyzeOriginality } from './api/review';

jest.mock('./api/humanize', () => ({
  humanizeText: jest.fn(),
}));

jest.mock('./api/export', () => ({
  exportWriting: jest.fn(),
}));

jest.mock('./api/history', () => ({
  createHistorySession: jest.fn(),
  deleteHistorySession: jest.fn(),
  getHistorySession: jest.fn(),
  listHistorySessions: jest.fn(),
  renameHistorySession: jest.fn(),
}));

jest.mock('./api/review', () => ({
  analyzeDiagnostics: jest.fn(),
  analyzeOriginality: jest.fn(),
}));

describe('existing writing studio behavior', () => {
  beforeEach(() => {
    window.localStorage.clear();
    humanizeText.mockReset();
    exportWriting.mockReset();
    createHistorySession.mockReset();
    deleteHistorySession.mockReset();
    getHistorySession.mockReset();
    listHistorySessions.mockReset();
    renameHistorySession.mockReset();
    Object.defineProperty(window.URL, 'createObjectURL', {
      configurable: true,
      value: jest.fn(() => 'blob:generated-export'),
    });
    Object.defineProperty(window.URL, 'revokeObjectURL', {
      configurable: true,
      value: jest.fn(),
    });
    jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    Object.entries(originalUrlMethodDescriptors).forEach(([name, descriptor]) => {
      if (descriptor) Object.defineProperty(window.URL, name, descriptor);
      else delete window.URL[name];
    });
    analyzeDiagnostics.mockReset();
    analyzeOriginality.mockReset();
  });

  test('submits the default writing settings with citation review disabled', async () => {
    humanizeText.mockResolvedValue({
      original: 'A short draft.',
      final: 'A polished draft.',
      passes: [{ name: 'Deep Rewrite', output: 'A polished draft.' }],
    });

    render(<App />);
    fireEvent.change(screen.getByLabelText('Text to improve'), {
      target: { value: 'A short draft.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /improve my writing/i }));

    await waitFor(() => {
      expect(humanizeText).toHaveBeenCalledWith(
        expect.objectContaining({
          text: 'A short draft.',
          provider: 'ollama',
          model: 'llama3.2',
          tone: 'natural',
          passes: 3,
          review_citations: false,
        }),
      );
    });
    expect(await screen.findAllByText('A polished draft.')).toHaveLength(2);
    expect(screen.queryByRole('heading', { name: 'Citation and attribution notes' })).not.toBeInTheDocument();
  });

  test('keeps Mistral selectable and shows opt-in citation guidance as advisory', async () => {
    humanizeText.mockResolvedValue({
      original: 'A date appears in this draft.',
      final: 'The date remains in the edited draft.',
      passes: [{ name: 'Deep Rewrite', output: 'The date remains in the edited draft.' }],
      citation_review: '- The date may need a source.',
    });

    render(<App />);
    fireEvent.change(screen.getByLabelText('Text to improve'), {
      target: { value: 'A date appears in this draft.' },
    });
    fireEvent.change(screen.getByLabelText('AI provider'), {
      target: { value: 'ollama' },
    });
    fireEvent.change(screen.getByLabelText('Model'), {
      target: { value: 'mistral' },
    });
    fireEvent.change(screen.getByLabelText('Processing passes'), {
      target: { value: '2' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: /Review citation needs/i }));
    fireEvent.click(screen.getByRole('button', { name: /improve my writing/i }));

    await waitFor(() => {
      expect(humanizeText).toHaveBeenCalledWith(
        expect.objectContaining({
          text: 'A date appears in this draft.',
          provider: 'ollama',
          model: 'mistral',
          passes: 2,
          review_citations: true,
        }),
      );
    });
    expect(await screen.findByRole('heading', { name: 'Citation and attribution notes' })).toBeInTheDocument();
    expect(screen.getByText(/Advisory only: verify claims and sources yourself/i)).toBeInTheDocument();
    expect(screen.getByText(/does not check plagiarism or validate existing references/i)).toBeInTheDocument();
    expect(screen.getByText('- The date may need a source.')).toBeInTheDocument();
  });

  test('provides accessible navigation and keeps a live draft available on the dashboard', () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText('Text to improve'), {
      target: { value: 'A draft with a few words.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Dashboard' }));

    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'A clearer place to write.' })).toBeInTheDocument();
    expect(screen.getByText('6')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /continue writing/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');

    fireEvent.click(screen.getByRole('button', { name: /continue writing/i }));
    expect(screen.getByLabelText('Text to improve')).toHaveValue('A draft with a few words.');
  });

  test('opens student and professional writing modes with supported tone presets', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Student & research' }));
    expect(screen.getByRole('heading', { name: 'Thoughtful academic editing.' })).toBeInTheDocument();
    expect(screen.getByLabelText('Tone')).toHaveValue('academic');
    expect(screen.getByRole('button', { name: 'Student & research' })).toHaveAttribute('aria-current', 'page');

    fireEvent.click(screen.getByRole('button', { name: 'Professional mode' }));
    expect(screen.getByRole('heading', { name: 'Polish your professional writing.' })).toBeInTheDocument();
    expect(screen.getByLabelText('Tone')).toHaveValue('professional');
  });

  test('sends staged-editing settings and displays each returned stage', async () => {
    humanizeText.mockResolvedValue({
      original: 'alpha beta gamma',
      final: 'edited one two',
      passes: Array.from({ length: 6 }, (_, index) => ({
        name: `Stage ${index + 1}`,
        output: `Stage ${index + 1} output`,
      })),
    });

    render(<App />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Text to improve' }), {
      target: { value: 'alpha beta gamma' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Student & research' }));
    fireEvent.change(screen.getByLabelText('AI provider'), { target: { value: 'ollama' } });
    fireEvent.change(screen.getByLabelText('Model'), { target: { value: 'mistral' } });
    fireEvent.change(screen.getByLabelText('Processing passes'), { target: { value: '6' } });
    fireEvent.click(screen.getByText('Language, style & preservation'));
    fireEvent.change(screen.getByLabelText('Output language'), { target: { value: 'French' } });
    fireEvent.change(screen.getByRole('spinbutton', { name: /Maximum output length/ }), {
      target: { value: '1200' },
    });
    fireEvent.change(screen.getByLabelText('Custom style profile'), {
      target: { value: 'Use concise sentences.' },
    });
    fireEvent.change(screen.getByLabelText('Writing sample'), {
      target: { value: 'A short sample.' },
    });
    fireEvent.click(screen.getByLabelText('Customize formality'));
    fireEvent.change(screen.getByRole('slider', { name: 'Formality' }), {
      target: { value: '0.75' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: /Review citation needs/i }));
    fireEvent.click(screen.getByRole('button', { name: /improve my writing/i }));

    await waitFor(() => {
      expect(humanizeText).toHaveBeenCalledWith(expect.objectContaining({
        text: 'alpha beta gamma',
        provider: 'ollama',
        model: 'mistral',
        tone: 'academic',
        mode: 'student_research',
        stages: 6,
        passes: 6,
        language: 'French',
        max_output_length: 1200,
        custom_style_profile: 'Use concise sentences.',
        writing_sample: 'A short sample.',
        formality: 0.75,
        preserve_meaning: true,
        preserve_citations: true,
        review_citations: true,
      }));
    });
    expect(await screen.findByRole('heading', { name: 'Original' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Revised' })).toBeInTheDocument();
    expect(screen.getByText('3 words · 16 characters')).toBeInTheDocument();
    expect(screen.getByText('3 words · 14 characters')).toBeInTheDocument();
    expect(screen.getByText(/Estimated reading time: < 1 min/i)).toBeInTheDocument();
    expect(screen.getByText('Stage 6')).toBeInTheDocument();
  });

  test('posts the professional mode instead of only applying its tone preset', async () => {
    humanizeText.mockResolvedValue({
      original: 'A work note.',
      final: 'A polished work note.',
      passes: [{ name: 'Clarity', output: 'A polished work note.' }],
    });

    render(<App />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Text to improve' }), {
      target: { value: 'A work note.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Professional mode' }));
    fireEvent.click(screen.getByRole('button', { name: /improve my writing/i }));

    await waitFor(() => {
      expect(humanizeText).toHaveBeenCalledWith(expect.objectContaining({
        mode: 'professional',
        tone: 'professional',
        stages: 3,
        passes: 3,
      }));
    });
  });

  test('validates an invalid output length before making an API request', () => {
    render(<App />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Text to improve' }), {
      target: { value: 'Some draft text.' },
    });
    fireEvent.click(screen.getByText('Language, style & preservation'));
    fireEvent.change(screen.getByRole('spinbutton', { name: /Maximum output length/ }), {
      target: { value: '0' },
    });
    fireEvent.click(screen.getByRole('button', { name: /improve my writing/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Maximum output length must be a whole number from 1 to 30,000.',
    );
    expect(humanizeText).not.toHaveBeenCalled();
  });

  test('announces an in-progress request and reports provider errors accessibly', async () => {
    let finishRequest;
    humanizeText.mockImplementation(() => new Promise(resolve => {
      finishRequest = resolve;
    }));

    render(<App />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Text to improve' }), {
      target: { value: 'Some draft text.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /improve my writing/i }));

    expect(screen.getByRole('status')).toHaveTextContent('3 stages requested');
    finishRequest({ original: 'Some draft text.', final: 'Edited text.', passes: [] });
    await screen.findByRole('heading', { name: 'Your improved text' });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    humanizeText.mockRejectedValueOnce(new Error('The writing request could not be completed.'));
    fireEvent.click(screen.getByRole('button', { name: /improve my writing/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The writing request could not be completed.',
    );
  });

  test('connects review pages and exposes writing and appearance settings', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Originality analysis' }));
    expect(screen.getByRole('button', { name: 'Analyze originality' })).toBeInTheDocument();
    expect(screen.getByText(/do not search external sources or establish plagiarism/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Writing diagnostics' }));
    expect(screen.getByRole('button', { name: 'Analyze writing' })).toBeInTheDocument();
    expect(screen.getByText(/non-definitive writing-quality signals/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(screen.getByRole('heading', { name: 'Writing preferences' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Appearance' })).toBeInTheDocument();
    expect(screen.getByLabelText('Model')).toHaveValue('llama3.2');
  });

  test('saves appearance customizations and applies them to the workspace', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));

    fireEvent.click(screen.getByRole('button', { name: 'Light mode' }));
    fireEvent.change(screen.getByRole('combobox', { name: /Interface spacing/ }), {
      target: { value: 'compact' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: /Editor text size/ }), {
      target: { value: 'large' },
    });

    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    expect(document.documentElement).toHaveAttribute('data-density', 'compact');
    expect(document.documentElement).toHaveAttribute('data-editor-size', 'large');
    expect(window.localStorage.getItem('humanizeai-theme')).toBe('light');
    expect(window.localStorage.getItem('humanizeai-density')).toBe('compact');
    expect(window.localStorage.getItem('humanizeai-editor-size')).toBe('large');
    expect(screen.getByRole('button', { name: 'Light mode' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('shows the live draft preview and restores saved writing preferences', () => {
    const app = render(<App />);
    fireEvent.change(screen.getByLabelText('Text to improve'), {
      target: { value: 'A draft that remains visible on the dashboard.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Dashboard' }));
    expect(screen.getByText(/A draft that remains visible on the dashboard\./i)).toBeInTheDocument();
    expect(screen.getByText(/46\s*characters/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    fireEvent.change(screen.getByLabelText('AI provider'), { target: { value: 'openai' } });
    fireEvent.change(screen.getByLabelText('Model'), { target: { value: 'gpt-4o' } });
    fireEvent.change(screen.getByLabelText('Tone'), { target: { value: 'academic' } });
    fireEvent.change(screen.getByLabelText('Processing passes'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save writing preferences' }));

    expect(JSON.parse(window.localStorage.getItem('humanizeai-writing-settings'))).toEqual(
      expect.objectContaining({
        provider: 'openai',
        model: 'gpt-4o',
        tone: 'academic',
        stages: 5,
      }),
    );

    app.unmount();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(screen.getByLabelText('AI provider')).toHaveValue('openai');
    expect(screen.getByLabelText('Model')).toHaveValue('gpt-4o');
    expect(screen.getByLabelText('Tone')).toHaveValue('academic');
    expect(screen.getByLabelText('Processing passes')).toHaveValue('5');
  });

  test('submits an original/revised comparison and renders limited local indicators', async () => {
    analyzeOriginality.mockResolvedValue({
      analysis_type: 'local_heuristic',
      disclaimer: 'Limited local indicators; not plagiarism verification or AI detection.',
      comparison: {
        available: true,
        method: 'case-insensitive unique-word Jaccard overlap',
        word_overlap_percent: 66.7,
        explanation: 'A limited local text-overlap indicator.',
        matched_passages: [{ phrase: 'the original claim', reason: 'Matching alone is not a citation problem.' }],
      },
      repeated_phrases: [{
        phrase: 'careful review preserves meaning',
        count: 2,
        reason: 'This exact phrase occurs multiple times.',
        suggestion: 'Check whether the repetition is intentional.',
      }],
      citation_guidance: {
        status: 'not_requested',
        advisory_only: true,
        findings: [],
        message: 'Citation-needs guidance is opt-in and advisory; sources are not verified.',
      },
      external_provider: {
        status: 'not_configured',
        provider: null,
        message: 'No external provider is configured; no text was sent.',
      },
    });

    render(<App />);
    fireEvent.change(screen.getByLabelText('Text to improve'), {
      target: { value: 'The original draft.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Originality analysis' }));
    fireEvent.change(screen.getByLabelText('Revised text for comparison'), {
      target: { value: 'The revised draft.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Analyze originality' }));

    await waitFor(() => {
      expect(analyzeOriginality).toHaveBeenCalledWith({
        original_text: 'The original draft.',
        revised_text: 'The revised draft.',
        review_citations: false,
        external_provider_consent: false,
      });
    });
    expect(await screen.findByText('66.7%')).toBeInTheDocument();
    expect(screen.getByText('careful review preserves meaning')).toBeInTheDocument();
    expect(screen.getByText(/not plagiarism verification or AI detection/i)).toBeInTheDocument();
    expect(screen.queryByText(/No external provider is configured/i)).not.toBeInTheDocument();
  });

  test('requests citation-needs guidance only when explicitly selected and labels it advisory', async () => {
    analyzeOriginality.mockResolvedValue({
      analysis_type: 'local_heuristic',
      disclaimer: 'Limited local indicators.',
      comparison: { available: false, matched_passages: [], explanation: 'Single-text review.' },
      repeated_phrases: [],
      citation_guidance: {
        status: 'advisory_only',
        advisory_only: true,
        findings: [{
          category: 'quoted_material',
          excerpt: 'A quoted passage.',
          reason: 'A quote may need attribution.',
          suggestion: 'Check its source and add attribution if required.',
        }],
        message: 'No references are generated or verified.',
      },
      external_provider: { status: 'not_configured', message: 'Not configured.' },
    });

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Originality analysis' }));
    fireEvent.change(screen.getByLabelText('Original text for comparison'), {
      target: { value: 'A draft with a quotation.' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: /Review citation needs/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Analyze originality' }));

    await waitFor(() => expect(analyzeOriginality).toHaveBeenCalledWith(expect.objectContaining({
      review_citations: true,
      external_provider_consent: false,
    })));
    expect(await screen.findByText('A quote may need attribution.')).toBeInTheDocument();
    expect(screen.getByText(/advisory only/i)).toBeInTheDocument();
    expect(screen.getByText(/No references are generated or verified/i)).toBeInTheDocument();
  });

  test('requires an authorized-provider disclosure and an explicit consent action before sharing', async () => {
    analyzeOriginality
      .mockResolvedValueOnce({
        analysis_type: 'local_heuristic',
        disclaimer: 'Local review only.',
        comparison: { available: true, matched_passages: [], explanation: 'Local overlap.' },
        repeated_phrases: [],
        citation_guidance: { status: 'not_requested', advisory_only: true, findings: [], message: '' },
        external_provider: {
          status: 'consent_required',
          provider: 'authorized-example',
          disclosure: 'Both text versions will be sent to the authorized provider.',
          limitations: 'Provider results are not definitive.',
          message: 'Review the disclosure and give consent.',
        },
      })
      .mockResolvedValueOnce({
        analysis_type: 'local_heuristic',
        disclaimer: 'Local review only.',
        comparison: { available: true, matched_passages: [], explanation: 'Local overlap.' },
        repeated_phrases: [],
        citation_guidance: { status: 'not_requested', advisory_only: true, findings: [], message: '' },
        external_provider: {
          status: 'completed',
          provider: 'authorized-example',
          disclosure: 'Both text versions will be sent to the authorized provider.',
          limitations: 'Provider results are not definitive.',
          result: { label: 'provider response' },
        },
      });

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Originality analysis' }));
    fireEvent.change(screen.getByLabelText('Original text for comparison'), {
      target: { value: 'The original version.' },
    });
    fireEvent.change(screen.getByLabelText('Revised text for comparison'), {
      target: { value: 'The revised version.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Analyze originality' }));

    expect(await screen.findByText('Both text versions will be sent to the authorized provider.')).toBeInTheDocument();
    const consent = screen.getByRole('checkbox', {
      name: /I consent to send both text versions/i,
    });
    fireEvent.click(consent);
    fireEvent.click(screen.getByRole('button', { name: 'Analyze originality' }));

    await waitFor(() => {
      expect(analyzeOriginality).toHaveBeenLastCalledWith({
        original_text: 'The original version.',
        revised_text: 'The revised version.',
        review_citations: false,
        external_provider_consent: true,
      });
    });
    expect(await screen.findByText(/External provider result \(authorized-example\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Provider results are not definitive/i)).toBeInTheDocument();
    expect(screen.getByText(/provider response/i)).toBeInTheDocument();
  });

  test('renders diagnostics findings and reports accessible loading and failure states', async () => {
    let resolveAnalysis;
    analyzeDiagnostics.mockImplementationOnce(() => new Promise(resolve => {
      resolveAnalysis = resolve;
    })).mockRejectedValueOnce(new Error('Diagnostics are unavailable.'));

    render(<App />);
    fireEvent.change(screen.getByLabelText('Text to improve'), {
      target: { value: 'A draft to review.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Writing diagnostics' }));
    fireEvent.change(screen.getByLabelText('Language for readability estimate'), {
      target: { value: 'English' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Analyze writing' }));

    expect(screen.getByRole('status')).toHaveTextContent('Analyzing writing quality');
    await waitFor(() => expect(analyzeDiagnostics).toHaveBeenCalledWith({
      text: 'A draft to review.',
      language: 'English',
    }));
    resolveAnalysis({
      analysis_type: 'local_heuristic',
      disclaimer: 'Non-definitive writing-quality signals.',
      advisory_note: 'Review each signal in context.',
      summary: {
        word_count: 4,
        sentence_count: 1,
        paragraph_count: 1,
        estimated_reading_time_minutes: 0.1,
      },
      metrics: {
        sentence_length_variation_coefficient: null,
        readability: {
          status: 'estimate',
          formula: 'Flesch Reading Ease (approximate)',
          score: 82.4,
          language: 'English',
        },
        paragraph_flow: {
          status: 'no_obvious_signal',
          later_paragraphs_without_common_transition: 0,
        },
      },
      findings: [{
        category: 'filler',
        title: 'Possible filler phrasing',
        reason: 'Common filler wording was found.',
        suggestion: 'Remove it only when the sentence remains accurate.',
        evidence: { actually: 1 },
      }],
    });

    expect(await screen.findByText('Possible filler phrasing')).toBeInTheDocument();
    expect(screen.getByText(/Remove it only when the sentence remains accurate/i)).toBeInTheDocument();
    expect(screen.getByText(/82.4/)).toBeInTheDocument();
    expect(screen.getAllByText(/non-definitive writing-quality signals/i)).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Analyze writing' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Diagnostics are unavailable.');
  });

  test('loads saved sessions and saves an unsent draft with its selected metadata', async () => {
    listHistorySessions.mockResolvedValue([]);
    createHistorySession.mockResolvedValue({ id: 'draft-1', title: 'Untitled draft' });

    render(<App />);
    fireEvent.change(screen.getByLabelText('Text to improve'), {
      target: { value: 'A draft that has not been improved yet.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Student & research' }));
    fireEvent.change(screen.getByLabelText('AI provider'), { target: { value: 'ollama' } });
    fireEvent.change(screen.getByLabelText('Model'), { target: { value: 'mistral' } });
    fireEvent.click(screen.getByRole('button', { name: 'Writing history' }));

    expect(await screen.findByText('No saved sessions yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save current draft' }));

    await waitFor(() => {
      expect(createHistorySession).toHaveBeenCalledWith(expect.objectContaining({
        original_text: 'A draft that has not been improved yet.',
        revised_text: '',
        mode: 'student_research',
        tone: 'academic',
        provider: 'ollama',
        model: 'mistral',
        stage_outputs: [],
      }));
    });
    expect(await screen.findByRole('status')).toHaveTextContent(/saved/i);
    expect(listHistorySessions).toHaveBeenCalled();
  });

  test('saves the revised result and every available processing stage', async () => {
    humanizeText.mockResolvedValue({
      original: 'Original paragraph.',
      final: 'Revised paragraph.',
      passes: [
        { name: 'Structure', output: 'Structured paragraph.' },
        { name: 'Final review', output: 'Revised paragraph.' },
      ],
    });
    listHistorySessions.mockResolvedValue([]);
    createHistorySession.mockResolvedValue({ id: 'draft-2', title: 'Paper draft' });

    render(<App />);
    fireEvent.change(screen.getByLabelText('Text to improve'), {
      target: { value: 'Original paragraph.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /improve my writing/i }));
    await screen.findAllByText('Revised paragraph.');
    fireEvent.click(screen.getByRole('button', { name: 'Writing history' }));
    await screen.findByText('No saved sessions yet');
    fireEvent.change(screen.getByLabelText('Session title (optional)'), {
      target: { value: 'Paper draft' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save current draft' }));

    await waitFor(() => {
      expect(createHistorySession).toHaveBeenCalledWith(expect.objectContaining({
        title: 'Paper draft',
        original_text: 'Original paragraph.',
        revised_text: 'Revised paragraph.',
        stage_outputs: [
          { name: 'Structure', output: 'Structured paragraph.' },
          { name: 'Final review', output: 'Revised paragraph.' },
        ],
      }));
    });
  });

  test('searches, reopens, and restores a saved session and its stage outputs', async () => {
    const summary = {
      id: 'session-1',
      title: 'Research notes',
      created_at: '2026-11-29T08:00:00Z',
      provider: 'ollama',
      model: 'mistral',
      tone: 'academic',
      mode: 'student_research',
      stage_count: 1,
    };
    listHistorySessions.mockResolvedValue([summary]);
    getHistorySession.mockResolvedValue({
      ...summary,
      original_text: 'Original research text.',
      revised_text: 'Revised research text.',
      stage_outputs: [{ name: 'Clarity review', output: 'Clear stage output.' }],
    });

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Writing history' }));
    expect(await screen.findByRole('heading', { name: 'Research notes' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search saved writing'), {
      target: { value: 'research' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search history' }));
    await waitFor(() => expect(listHistorySessions).toHaveBeenLastCalledWith('research'));
    await screen.findByRole('button', { name: 'Reopen Research notes' });

    fireEvent.click(screen.getByRole('button', { name: 'Reopen Research notes' }));
    expect(await screen.findByLabelText('Text to improve')).toHaveValue('Original research text.');
    expect(screen.getByRole('heading', { name: 'Your improved text' })).toBeInTheDocument();
    expect(screen.getByText('Revised research text.')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Clarity review'));
    expect(screen.getByText('Clear stage output.')).toBeInTheDocument();
    expect(screen.getByLabelText('AI provider')).toHaveValue('ollama');
    expect(screen.getByLabelText('Model')).toHaveValue('mistral');
    expect(screen.getByLabelText('Tone')).toHaveValue('academic');
    expect(getHistorySession).toHaveBeenCalledWith('session-1');
  });

  test('renames and deletes sessions only after an explicit confirmation action', async () => {
    const saved = {
      id: 'session-2',
      title: 'Old title',
      created_at: '2026-11-29T08:00:00Z',
      provider: 'openai',
      model: 'gpt-4o-mini',
      tone: 'natural',
      mode: 'general',
      stage_count: 0,
    };
    listHistorySessions
      .mockResolvedValueOnce([saved])
      .mockResolvedValueOnce([{ ...saved, title: 'New title' }])
      .mockResolvedValueOnce([]);
    renameHistorySession.mockResolvedValue({ ...saved, title: 'New title' });
    deleteHistorySession.mockResolvedValue();

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Writing history' }));
    expect(await screen.findByRole('heading', { name: 'Old title' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Rename Old title' }));
    fireEvent.change(screen.getByLabelText('New title for Old title'), {
      target: { value: 'New title' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save title' }));
    await waitFor(() => {
      expect(renameHistorySession).toHaveBeenCalledWith('session-2', 'New title');
    });
    await screen.findByRole('heading', { name: 'New title' });

    fireEvent.click(screen.getByRole('button', { name: 'Delete New title' }));
    expect(screen.getByText(/delete this saved session\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete New title' }));
    await waitFor(() => expect(deleteHistorySession).toHaveBeenCalledWith('session-2'));
    expect(await screen.findByText('No saved sessions yet')).toBeInTheDocument();
  });

  test('shows history loading and API errors without losing the current draft', async () => {
    let rejectList;
    listHistorySessions.mockImplementation(() => new Promise((resolve, reject) => {
      rejectList = reject;
    }));

    render(<App />);
    fireEvent.change(screen.getByLabelText('Text to improve'), {
      target: { value: 'Keep this draft.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Writing history' }));
    expect(screen.getByText(/loading saved writing/i)).toBeInTheDocument();

    rejectList(new Error('History is unavailable.'));
    expect(await screen.findByRole('alert')).toHaveTextContent('History is unavailable.');
    fireEvent.click(screen.getByRole('button', { name: 'Writing studio' }));
    expect(screen.getByLabelText('Text to improve')).toHaveValue('Keep this draft.');
  });

  test('exports the current draft through the API and downloads the returned backend file', async () => {
    const generatedFile = new Blob(['A heading\n\nA cited paragraph.'], { type: 'text/plain' });
    const clickedLinks = [];
    exportWriting.mockResolvedValue({
      blob: generatedFile,
      filename: 'humanizeai-export.txt',
    });
    jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
      clickedLinks.push({ href: this.href, download: this.download });
    });

    render(<App />);
    fireEvent.change(screen.getByLabelText('Text to improve'), {
      target: { value: 'A heading\n\nA cited paragraph.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Export as TXT' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'TXT download started for the current draft.',
    );
    expect(exportWriting).toHaveBeenCalledWith({
      format: 'txt',
      text: 'A heading\n\nA cited paragraph.',
    });
    expect(window.URL.createObjectURL).toHaveBeenCalledWith(generatedFile);
    expect(clickedLinks).toEqual([{
      href: 'blob:generated-export',
      download: 'humanizeai-export.txt',
    }]);
  });

  test('exports a selected revised result and reports backend errors accessibly', async () => {
    humanizeText.mockResolvedValue({
      original: 'Original paragraph with a citation (Lee, 2024).',
      final: 'Revised paragraph with the same citation (Lee, 2024).',
      passes: [],
    });
    exportWriting.mockRejectedValueOnce(new Error('Selected writing could not be exported.'));

    render(<App />);
    fireEvent.change(screen.getByLabelText('Text to improve'), {
      target: { value: 'Original paragraph with a citation (Lee, 2024).' },
    });
    fireEvent.click(screen.getByRole('button', { name: /improve my writing/i }));
    await screen.findByRole('heading', { name: 'Your improved text' });
    fireEvent.change(screen.getByLabelText('Writing to export'), {
      target: { value: 'revised' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Export as PDF' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Selected writing could not be exported.',
    );
    expect(exportWriting).toHaveBeenCalledWith({
      format: 'pdf',
      text: 'Revised paragraph with the same citation (Lee, 2024).',
    });
  });

  test('exports a saved session selection from history using its session identifier', async () => {
    listHistorySessions.mockResolvedValue([{
      id: 'saved-article',
      title: 'Saved research',
      created_at: '2026-11-29T08:00:00Z',
      provider: 'ollama',
      model: 'mistral',
      tone: 'academic',
      mode: 'student_research',
      stage_count: 2,
    }]);
    exportWriting.mockResolvedValue({
      blob: new Blob(['Original saved text.']),
      filename: 'humanizeai-export.docx',
    });

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Writing history' }));
    expect(await screen.findByRole('heading', { name: 'Saved research' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Writing to export for Saved research'), {
      target: { value: 'original' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Export original as DOCX for Saved research' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'DOCX download started for Saved research.',
    );
    expect(exportWriting).toHaveBeenCalledWith({
      format: 'docx',
      session_id: 'saved-article',
      selection: 'original',
    });
  });
});
