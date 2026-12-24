import { FULL_NAME, PROFILE_DATA as P } from '../profile';
import { Dialog } from '../ui/Dialog';
import { copyText, useApp } from '../ui/app';
import { usePdf } from '../ui/resumePdf';
import { IconClose } from '../ui/Icons';

/** Same scope as the PDF: professional work only. College projects stay in Early builds. */
const SKILLS = P.stack.filter((g) => g.group !== 'Where it started');

const bare = (url: string) => url.replace(/^https:\/\/(www\.)?|\/$/g, '');

const asText = () => [
  FULL_NAME,
  `${P.role}, ${P.company}. ${P.location}`,
  `${P.email} | ${P.links[0].href} | ${P.site}`,
  '',
  `${P.positioning.before} ${P.positioning.accent}${P.positioning.after} ${P.summary}`,
  '',
  'EXPERIENCE',
  ...P.roles.flatMap((r) => ['', `${r.title}, ${r.company}, ${r.location} (${r.period})`, r.summary, ...r.wins.map((w) => `- ${w}`), ...(r.awards ?? []).map((w) => `- ${w}`)]),
  '',
  'SKILLS',
  ...SKILLS.map((g) => `- ${g.group}: ${g.items.join(', ')}`),
  '',
  'EDUCATION',
  ...P.education.map((e) => `- ${e.school}: ${e.detail}${e.period ? ` (${e.period})` : ''}`),
  '',
  'CERTIFICATES',
  ...P.certificates.map((c) => `- ${c.name}, ${c.issuer}, ${c.date}`),
  '',
  `LANGUAGES: ${P.languages.join(', ')}`,
].join('\n');

/** Printing works on the site's own domain. Embedded previews block it, so the button hides there. */
const canPrint = window.top === window.self;

export function Resume({ onClose }: { onClose: () => void }) {
  const app = useApp();
  const pdf = usePdf();
  const copy = async () => app.toast((await copyText(asText())) ? 'Copied résumé as text' : 'Copying is blocked here. Select the text instead.');
  return (
    <Dialog label="Résumé" onClose={onClose} className="resume-dialog">
      <div className="resume-wrap">
        <div className="resume-bar">
          {pdf && <button type="button" className="key solid" onClick={app.getResumePdf}><span>Download PDF</span></button>}
          <button type="button" className="key" data-autofocus onClick={copy}><span>Copy as text</span></button>
          {canPrint && <button type="button" className="key print-key" onClick={() => window.print()}><span>Print this page</span></button>}
          <button type="button" className="shut" aria-label="Close résumé" onClick={onClose}><IconClose /></button>
        </div>
        <article className="paper" tabIndex={0} aria-label="Résumé page">
          <header><h2>{FULL_NAME}</h2><p>{P.role}, {P.company}<br />{P.location}<br /><a href={`mailto:${P.email}`}>{P.email}</a><br /><a href={P.links[0].href} target="_blank" rel="noreferrer">{bare(P.links[0].href)}</a><br /><a href={P.site} target="_blank" rel="noreferrer">{bare(P.site)}</a></p></header>
          <p className="paper-lede">{P.positioning.before} {P.positioning.accent}{P.positioning.after} {P.summary}</p>
          <h3>Experience</h3>
          {P.roles.map((r) => (
            <section key={r.id}>
              <h4>{r.title}, {r.company}<span>{r.period}</span></h4>
              <p>{r.summary}</p>
              <ul>{[...r.wins, ...(r.awards ?? [])].map((w) => <li key={w}>{w}</li>)}</ul>
            </section>
          ))}
          <h3>Skills</h3>
          <dl>{SKILLS.map((g) => <div key={g.group}><dt>{g.group}</dt><dd>{g.items.join(', ')}</dd></div>)}</dl>
          <h3>Education</h3>
          <ul>{P.education.map((e) => <li key={e.school}><strong>{e.school}</strong>, {e.detail}{e.period && `, ${e.period}`}</li>)}</ul>
          <h3>Certificates</h3>
          <ul>{P.certificates.map((c) => <li key={c.name}>{c.name}, {c.issuer}, {c.date}</li>)}</ul>
          <h3>Languages</h3>
          <p>{P.languages.join(' and ')}, both at full professional proficiency.</p>
        </article>
      </div>
    </Dialog>
  );
}
