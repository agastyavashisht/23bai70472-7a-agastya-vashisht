import { useState } from 'react';

function Inline({ text }) {
  return text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> :
    part.startsWith('`') && part.endsWith('`') ? <code key={i} style={{ background: '#e2e8f0', padding: '1px 4px', borderRadius: 3 }}>{part.slice(1, -1)}</code> : part);
}
function FlowDiagram({ lines }) {
  const [title, ...nodes] = lines.map(x => x.trim()).filter(Boolean).slice(0, 8);
  if (!nodes.length) return null;
  return <figure style={{ margin: '12px 0', padding: 10, background: '#fff', border: '1px solid #cbd5e1', borderRadius: 10 }}>
    <figcaption style={{ fontWeight: 700, textAlign: 'center', marginBottom: 8 }}>{title}</figcaption>
    <div role="img" aria-label={[title, ...nodes].join(': ')} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      {nodes.map((node, i) => <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%' }}>
        {i > 0 && <span aria-hidden="true" style={{ color: '#667eea', fontSize: 22 }}>↓</span>}
        <div style={{ padding: '8px 12px', maxWidth: '100%', boxSizing: 'border-box', border: '1px solid #a5b4fc', background: '#eef2ff', borderRadius: 8, textAlign: 'center', overflowWrap: 'anywhere' }}>{node}</div>
      </div>)}
    </div>
    <small style={{ color: '#64748b' }}>AI-generated conceptual diagram</small>
  </figure>;
}
const trusted = (value, host) => {
  try { const u = new URL(value); return u.protocol === 'https:' && u.hostname === host; } catch { return false; }
};
const plain = value => String(value || '').replace(/<[^>]*>/g, '').slice(0, 250);
function ReferenceImage({ term }) {
  const [state, setState] = useState({ status: 'idle' });
  const safeTerm = term.replace(/[^\p{L}\p{N} \-()]/gu, ' ').trim().slice(0, 100);
  if (!safeTerm) return null;
  const searchLink = 'https://commons.wikimedia.org/wiki/Special:MediaSearch?type=image&search=' + encodeURIComponent(safeTerm);
  async function load() {
    setState({ status: 'loading' });
    try {
      const params = new URLSearchParams({ action: 'query', generator: 'search', gsrsearch: safeTerm + ' filetype:bitmap', gsrnamespace: '6', gsrlimit: '5', prop: 'imageinfo', iiprop: 'url|extmetadata|mime', iiurlwidth: '480', format: 'json', origin: '*' });
      const response = await fetch('https://commons.wikimedia.org/w/api.php?' + params, { signal: AbortSignal.timeout(8000), referrerPolicy: 'no-referrer' });
      if (!response.ok) throw new Error('Image search failed');
      const result = await response.json();
      const pages = Object.values(result.query?.pages || {}).sort((a,b) => (a.index || 0) - (b.index || 0));
      const page = pages.find(p => {
        const f = p.imageinfo?.[0], m = f?.extmetadata;
        return f && /^image\/(jpeg|png|webp)$/.test(f.mime || '') && trusted(f.thumburl, 'upload.wikimedia.org') && trusted(f.descriptionurl, 'commons.wikimedia.org') && m?.LicenseShortName?.value && (m?.Artist?.value || /public domain|cc0/i.test(m.LicenseShortName.value));
      });
      if (!page) throw new Error('No attributable reference image');
      const f = page.imageinfo[0], m = f.extmetadata;
      setState({ status: 'ready', url: f.thumburl, source: f.descriptionurl, title: page.title.replace(/^File:/, ''), author: plain(m.Artist?.value), license: plain(m.LicenseShortName?.value) });
    } catch { setState({ status: 'error' }); }
  }
  return <figure style={{ margin: '12px 0', padding: 10, border: '1px solid #cbd5e1', background: '#fff', borderRadius: 8 }}>
    <figcaption style={{ fontWeight: 600 }}>Reference image: {safeTerm}</figcaption>
    {state.status === 'ready' ? <>
      <a href={state.source} target="_blank" rel="noopener noreferrer"><img src={state.url} alt={state.title} loading="lazy" referrerPolicy="no-referrer" onError={() => setState({ status: 'error' })} style={{ maxWidth: '100%', maxHeight: 320, objectFit: 'contain', display: 'block', margin: '8px auto' }} /></a>
      <small style={{ display: 'block', color: '#475569', overflowWrap: 'anywhere' }}>{state.title} · {state.author || 'Public domain / open license'} · {state.license}. <a href={state.source} target="_blank" rel="noopener noreferrer">Source and license</a>. Search result; verify relevance.</small>
    </> : <button type="button" disabled={state.status === 'loading'} onClick={load} style={{ padding: '6px 10px', marginTop: 6, fontSize: 12, background: '#667eea', color: '#fff', borderRadius: 6 }}>{state.status === 'loading' ? 'Loading…' : state.status === 'error' ? 'Retry image search' : 'Show reference image'}</button>}
    <small style={{ display: 'block', marginTop: 6 }}><a href={searchLink} target="_blank" rel="noopener noreferrer">Browse Wikimedia Commons</a></small>
  </figure>;
}
export default function TutorAnswer({ text = '' }) {
  const lines = String(text).split('\n');
  const content = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      const kind = line.trim().slice(3).trim().toLowerCase();
      const body = [];
      while (i + 1 < lines.length && !lines[i + 1].trim().startsWith('```')) body.push(lines[++i]);
      if (i + 1 < lines.length) i++;
      content.push(kind === 'diagram' ? <FlowDiagram key={i} lines={body} /> : <pre key={i} style={{ padding: 10, background: '#e2e8f0', borderRadius: 6, overflowX: 'auto', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}><code>{body.join('\n')}</code></pre>);
    } else if (/^IMAGE:\s*/i.test(line.trim())) {
      content.push(<ReferenceImage key={i} term={line.trim().replace(/^IMAGE:\s*/i, '')} />);
    } else if (/^#{1,6}\s/.test(line)) {
      content.push(<div key={i} style={{ fontWeight: 700, fontSize: 15, margin: '9px 0 4px' }}><Inline text={line.replace(/^#{1,6}\s+/, '')} /></div>);
    } else if (line.trim()) {
      content.push(<div key={i} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}><Inline text={line.replace(/^\s*[-*]\s+/, '• ')} /></div>);
    } else {
      content.push(<div key={i} style={{ height: 7 }} />);
    }
  }
  return <div>{content}</div>;
}
