import React, { useMemo, useState } from 'react';
import { humanizeText } from './api/humanize';

const initial = { provider: 'openai', model: 'gpt-4o-mini', tone: 'natural', temperature: 0.72, passes: 3, review_citations: false };

export default function App() {
  const [text, setText] = useState('');
  const [settings, setSettings] = useState(initial);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const wordCount = useMemo(() => text.trim() ? text.trim().split(/\s+/).length : 0, [text]);

  const update = (key, value) => setSettings(s => ({ ...s, [key]: value }));
  async function handleSubmit(e) {
    e.preventDefault();
    setError(''); setResult(null);
    if (!text.trim()) { setError('Paste or type some text first.'); return; }
    setLoading(true);
    try { setResult(await humanizeText({ ...settings, text })); }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }
  async function copy(textToCopy) {
    try { await navigator.clipboard.writeText(textToCopy); }
    catch { setError('Clipboard access was blocked by your browser. Select and copy the text manually.'); }
  }

  return <main className="shell">
    <header className="topbar"><div className="brand"><span className="brand-mark">H</span><span>Humanize<span className="accent">AI</span></span></div><span className="status"><i /> Writing studio</span></header>
    <section className="hero">
      <div className="eyebrow">✦ AI-POWERED WRITING STUDIO</div>
      <h1>Make every word<br/><span className="gradient">sound like you.</span></h1>
      <p className="subtitle">Improve clarity, flow, and tone while keeping your original meaning intact.</p>
    </section>

    <form className="workspace" onSubmit={handleSubmit}>
      <section className="editor panel">
        <div className="panel-heading"><div><span className="step">01</span><h2>Your text</h2></div><span className="muted">{wordCount} words · {text.length}/30,000</span></div>
        <textarea value={text} onChange={e => setText(e.target.value)} maxLength={30000} placeholder="Paste your text here. Your ideas stay yours — we'll help refine the writing..." />
        <div className="editor-footer"><button type="button" className="text-button" onClick={() => {setText('');setResult(null);setError('');}}>Clear text</button><span className="muted">Up to 30,000 characters</span></div>
      </section>

      <section className="settings panel">
        <div className="panel-heading"><div><span className="step">02</span><h2>Writing settings</h2></div></div>
        <div className="settings-grid">
          <label>AI provider<select value={settings.provider} onChange={e => {update('provider',e.target.value);update('model',e.target.value==='openai'?'gpt-4o-mini':'llama3.2');}}><option value="openai">OpenAI · Cloud</option><option value="ollama">Ollama · Local</option></select></label>
          <label>Model<select value={settings.model} onChange={e => update('model',e.target.value)}>{settings.provider==='openai' ? <><option value="gpt-4o-mini">GPT-4o mini</option><option value="gpt-4o">GPT-4o</option></> : <><option value="llama3.2">Llama 3.2</option><option value="mistral">Mistral</option><option value="llama3">Llama 3</option></>}</select></label>
          <label>Tone<select value={settings.tone} onChange={e => update('tone',e.target.value)}><option value="natural">Natural</option><option value="simpler">Simpler</option><option value="academic">Academic</option><option value="casual">Casual</option><option value="professional">Professional</option></select></label>
          <label>Processing passes<select value={settings.passes} onChange={e => update('passes',Number(e.target.value))}><option value="1">1 · Quick edit</option><option value="2">2 · Balanced</option><option value="3">3 · Thorough</option></select></label>
        </div>
        <label className="citation-review-option">
          <input type="checkbox" checked={settings.review_citations} onChange={e => update('review_citations', e.target.checked)} />
          <span className="citation-review-copy"><strong>Review citation needs</strong><small>Flag claims that may need sources. Advisory only; uses one extra model request.</small></span>
        </label>
        <div className="temperature"><div className="range-label"><label htmlFor="temperature">Creativity</label><strong>{Number(settings.temperature).toFixed(2)}</strong></div><input id="temperature" type="range" min="0.4" max="1" step="0.01" value={settings.temperature} onChange={e => update('temperature',Number(e.target.value))}/><div className="range-ends"><span>More precise</span><span>More expressive</span></div></div>
        <button className="primary-button" type="submit" disabled={loading || !text.trim()}>{loading ? <><span className="spinner"/> Improving your writing...</> : <>✦ Improve my writing <span>→</span></>}</button>
        {error && <div className="error">{error}</div>}
        <p className="privacy-note">🔒 Local Ollama mode keeps processing on your machine. OpenAI mode sends text to the OpenAI API.</p>
      </section>
    </form>

    {result && <section className="results panel">
      <div className="panel-heading"><div><span className="step">03</span><h2>Your improved text</h2></div><button className="copy-button" onClick={() => copy(result.final)}>Copy result ↗</button></div>
      <div className="final-output">{result.final}</div>
      {result.citation_review && <section className="citation-review-results" aria-labelledby="citation-review-title">
        <h3 id="citation-review-title">Citation and attribution notes</h3>
        <p>Advisory only: verify claims and sources yourself. This does not check plagiarism or validate existing references.</p>
        <pre>{result.citation_review}</pre>
      </section>}
      <div className="pass-list"><h3>Processing stages</h3>{result.passes.map((pass,i)=><details key={pass.name}><summary><span>{String(i+1).padStart(2,'0')}</span>{pass.name}<b>View output +</b></summary><p>{pass.output}</p></details>)}</div>
    </section>}
    <footer>HUMANIZEAI <span>·</span> A writing improver, not a detector-evasion guarantee.</footer>
  </main>;
}
