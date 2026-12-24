import { useEffect, useState } from 'react';
import { RESUME_URL } from '../profile';

/**
 * Two ways to hand over the résumé PDF. On the site's own domain it is an ordinary download. A build with
 * VITE_EMBED set is for a private preview where links to files are blocked, so it asks the host to
 * save the file. The ordinary build leaves that half out.
 */
interface Downloads { save(file: { filename: string; data: Blob }): Promise<unknown> }
declare global {
  interface Window { claude?: { use(name: string): Promise<unknown> } }
}

const FILENAME = 'Angad_Sharma_Resume.pdf';

/** The ordinary case: the file sits next to the page. */
export function downloadPdf(): string {
  const a = document.createElement('a');
  a.href = RESUME_URL;
  a.download = FILENAME;
  // Opened as a file from a folder, browsers show the PDF and do not save it. Keep this page open.
  if (location.protocol === 'file:') a.target = '_blank';
  document.body.appendChild(a);
  a.click();
  a.remove();
  return 'Downloading the résumé PDF';
}

let loading: Promise<{ downloads: Downloads; file: Blob } | null> | null = null;
/** Fetched ahead of the click, because the prompt has to open from the click itself. */
export const preparePdf = () => (loading ??= (async () => {
  try {
    const downloads = (await window.claude?.use('downloads')) as Downloads | null | undefined;
    if (!downloads) return null;
    const reply = await fetch(RESUME_URL);
    return reply.ok ? { downloads, file: await reply.blob() } : null;
  } catch {
    return null;
  }
})());

/** Returns what to tell the visitor, or null when they said no and nothing needs saying. */
export async function savePdf(): Promise<string | null> {
  const ready = await preparePdf();
  if (!ready) return 'The PDF can’t be saved from this view. Copy the résumé as text instead';
  try {
    await ready.downloads.save({ filename: FILENAME, data: ready.file });
    return 'Résumé saved';
  } catch (error) {
    return (error as { code?: string }).code === 'declined' ? null : 'The PDF could not be saved. Copy the résumé as text instead';
  }
}

function useSavable(): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let live = true;
    void preparePdf().then((r) => live && setOk(!!r));
    return () => {
      live = false;
    };
  }, []);
  return ok;
}

/** Whether a PDF button is worth showing. */
export const usePdf: () => boolean = import.meta.env.VITE_EMBED ? useSavable : () => true;
