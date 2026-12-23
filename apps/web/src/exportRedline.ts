// A comparison as a file to keep or send: a PDF with its changes in green and red, or a Word document with real
// tracked changes. Both are made here in the browser by the engine packages; nothing is uploaded. Email hands the
// file to the computer's own mail app: through the system share sheet where the browser has one, otherwise the file
// is downloaded and a new email opens (mailto:) for it to be attached, since a mailto: link can't carry a file.
import { summarizeChanges } from '@redline/diff-core';
import { writeDocx, writeRedlineDocx } from '@redline/docx';
// Not loaded on demand: a file of its own is gone once the app is rebuilt, and a tab open since before couldn't export.
import { writeRedlinePdf } from '@redline/pdf';
import { changeCount, formatDay, type Draft, type Run } from './model.ts';

export type ExportFormat = 'pdf' | 'docx';

const MIME: Record<ExportFormat, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

/** Shown in Word as who made the tracked changes, and as the PDF's author. */
const AUTHOR = 'Redline';

/** A draft's name, safe as a file name on any system. */
function fileBase(name: string, otherwise: string): string {
  return name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '') || otherwise;
}

/** "Equipment lease – draft 2 (redline).pdf": the revised draft's name. */
export const exportFileName = (run: Run, format: ExportFormat) => `${fileBase(run.revised.name, 'Redline')} (redline).${format}`;

/** "Equipment lease – draft 2 (clean).docx": the draft on its own. Marked clean so it isn't taken for the redline, or
 * for the Word file the draft was read from, which holds more than is kept here. */
export const cleanFileName = (draft: Draft) => `${fileBase(draft.name, 'Draft')} (clean).docx`;

/** One draft as a Word document, with nothing marked. */
export function exportClean(draft: Draft): File {
  const bytes = writeDocx(draft.doc, { ...draft.layout, author: AUTHOR, date: new Date(), title: draft.name });
  return new File([bytes as BlobPart], cleanFileName(draft), { type: MIME.docx });
}

/** "8 changes: 5 edited, 2 added, 1 removed". */
export function changesLine(run: Run): string {
  const n = changeCount(run.redline);
  if (n === 0) return 'No changes';
  const kinds = { modify: 0, insert: 0, delete: 0 };
  for (const s of summarizeChanges(run.redline)) kinds[s.kind]++;
  const parts = [
    kinds.modify && `${kinds.modify} edited`,
    kinds.insert && `${kinds.insert} added`,
    kinds.delete && `${kinds.delete} removed`,
  ].filter(Boolean);
  return `${n} ${n === 1 ? 'change' : 'changes'}: ${parts.join(', ')}`;
}

export async function exportFile(run: Run, format: ExportFormat): Promise<File> {
  const { revised, original, redline } = run;
  const date = new Date();
  const title = `${revised.name} compared with ${original.name}`;
  let bytes: Uint8Array;
  if (format === 'docx') {
    bytes = writeRedlineDocx(redline, { ...revised.layout, author: AUTHOR, date, title, revised: revised.doc });
  } else {
    const s = redline.stats;
    bytes = await writeRedlinePdf(redline, {
      ...revised.layout,
      heading: revised.name,
      details: [
        `Dated ${formatDay(revised.date.iso)}, compared with ${original.name}, dated ${formatDay(original.date.iso)}`,
        `${changesLine(run)} · ${s.wordsInserted} words added, ${s.wordsDeleted} removed`,
      ],
      footer: `${revised.name} compared with ${original.name} · ${formatDay(date.toISOString().slice(0, 10))}`,
      title,
      author: AUTHOR,
      date,
    });
  }
  return new File([bytes as BlobPart], exportFileName(run, format), { type: MIME[format] });
}

/** Saves the file to the browser's downloads. */
export function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  // Give the download time to start before the file's URL is let go.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** How an email went: handed to the share sheet; cancelled there; or downloaded with a new email opened. */
export type EmailResult = 'shared' | 'cancelled' | 'drafted';

export async function emailFile(run: Run, file: File): Promise<EmailResult> {
  const subject = `Redline: ${run.revised.name}`;
  const text = `Attached is the redline of ${run.revised.name} compared with ${run.original.name} (${changesLine(run).toLowerCase()}).`;
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: subject, text });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      // Not allowed here (or the share sheet failed): fall back to download and a new email.
    }
  }
  downloadFile(file);
  const body = `${text}\n\n[Attach ${file.name} from your Downloads folder.]`;
  const a = document.createElement('a');
  a.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  a.click();
  return 'drafted';
}
