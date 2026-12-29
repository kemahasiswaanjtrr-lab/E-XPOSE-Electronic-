import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import {
  createDefaultGuidanceCriteria,
  createDefaultSkripsiRubric,
  DEFAULT_SEGMENT_DURATION_SECONDS,
  EXAM_TIMER_SEGMENTS,
  GRADE_CONVERSION_REGULER,
  GRADE_CONVERSION_RPL,
  INSTITUTION_LOGO_PATH,
  OFFICIAL_JURUSAN,
  SPECIAL_PRODI,
} from '../data/initialData';
import {
  ExamActualDuration,
  ExamActualDurationStopReason,
  ExamOutcomeStatus,
  ExamRecord,
  ExamTimerSegmentKey,
  ExamTimerSegmentState,
  ExamTimerState,
  ExamType,
  ExaminerSlot,
  GuidanceCriteria,
  Lecturer,
  SkripsiRubric,
  StudentClassType,
} from '../types/exam';

async function loadLogoAsJpegBytes(
  logoPath: string
): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to load logo'));
      img.src = logoPath;
    });

    const targetSize = 180;
    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetSize, targetSize);
    ctx.drawImage(img, 0, 0, targetSize, targetSize);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    const base64 = dataUrl.split(',')[1];
    if (!base64) return null;

    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { bytes, width: targetSize, height: targetSize };
  } catch {
    return null;
  }
}

async function loadLogoAsDataUrl(logoPath: string): Promise<string | null> {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to load logo'));
      img.src = logoPath;
    });
    const canvas = document.createElement('canvas');
    canvas.width = 140;
    canvas.height = 140;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 140, 140);
    ctx.drawImage(img, 0, 0, 140, 140);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export async function downloadWordDocument(params: {
  filename: string;
  fileDataUrl?: string;
  heading: string;
  studentName: string;
  nim: string;
  prodi: string;
  thesisTitle: string;
  sectionTitle: string;
  bodyParagraphs: string[];
  footerNote: string;
  customHtmlBody?: string;
}): Promise<void> {
  if (params.fileDataUrl) {
    const link = document.createElement('a');
    link.href = params.fileDataUrl;
    link.download = params.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return;
  }

  const logoDataUrl = await loadLogoAsDataUrl(INSTITUTION_LOGO_PATH);
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const html = `
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>${esc(params.heading)}</title>
  <style>
    body { font-family: Calibri, Arial, sans-serif; color: #0F172A; line-height: 1.45; }
    .kop { width: 100%; border-bottom: 3px double #0F172A; padding-bottom: 10px; margin-bottom: 16px; }
    .kop td { vertical-align: middle; }
    .title { font-size: 14pt; font-weight: bold; text-align: center; margin: 12px 0; text-decoration: underline; }
    .meta, .data-table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
    .meta td, .data-table td, .data-table th { border: 1px solid #94A3B8; padding: 5px 8px; font-size: 10.5pt; }
    .meta td.label, .data-table th { background: #F1F5F9; font-weight: bold; }
    .meta td.label { width: 170px; }
    .section { font-size: 11.5pt; font-weight: bold; margin-top: 14px; margin-bottom: 6px; }
    p { font-size: 10.5pt; margin: 5px 0; }
    .footer { margin-top: 20px; font-size: 9.5pt; color: #475569; border-top: 1px solid #CBD5E1; padding-top: 8px; }
  </style>
</head>
<body>
  <table class="kop">
    <tr>
      <td style="width: 85px;">
        ${logoDataUrl ? `<img src="${logoDataUrl}" width="72" height="72" alt="Logo Kemenkes Poltekkes Semarang" />` : ''}
      </td>
      <td style="text-align: center;">
        <div style="font-size: 10pt; font-weight: bold;">KEMENTERIAN KESEHATAN REPUBLIK INDONESIA</div>
        <div style="font-size: 12pt; font-weight: bold;">POLITEKNIK KESEHATAN KEMENKES SEMARANG</div>
        <div style="font-size: 11pt; font-weight: bold; color: #0284C7;">JURUSAN ${esc(OFFICIAL_JURUSAN.toUpperCase())}</div>
        <div style="font-size: 9.5pt; font-weight: bold;">${esc(SPECIAL_PRODI)}</div>
        <div style="font-size: 9pt;">Jl. Tirto Agung, Pedalangan, Banyumanik, Semarang 50268 · Telp. (024) 7460274</div>
      </td>
    </tr>
  </table>

  <div class="title">${esc(params.heading)}</div>

  ${
    params.customHtmlBody
      ? params.customHtmlBody
      : `<table class="meta">
    <tr><td class="label">Nama Mahasiswa</td><td>${esc(params.studentName)}</td></tr>
    <tr><td class="label">NIM</td><td>${esc(params.nim)}</td></tr>
    <tr><td class="label">Program Studi</td><td>${esc(params.prodi)}</td></tr>
    <tr><td class="label">Judul Skripsi</td><td>${esc(params.thesisTitle)}</td></tr>
  </table>

  <div class="section">${esc(params.sectionTitle)}</div>
  ${params.bodyParagraphs.map((p) => `<p>${esc(p)}</p>`).join('\n')}`
  }

  <div class="footer">${esc(params.footerNote)}</div>
</body>
</html>`;

  const downloadName = params.filename.endsWith('.docx')
    ? params.filename.replace(/\.docx$/i, '.doc')
    : params.filename.endsWith('.doc')
      ? params.filename
      : `${params.filename}.doc`;

  const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = downloadName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface PdfExportOptions {
  multiPage?: boolean;
  orientation?: 'portrait' | 'landscape';
}

export interface PdfSectionSpec {
  element: HTMLElement;
  multiPage?: boolean;
  orientation?: 'portrait' | 'landscape';
}

interface RepeatTableMeta {
  headerTop: number;
  headerBottom: number;
  bodyTop: number;
  lastRowBottom: number;
}

const cssColorCache = new Map<string, string>();
let colorCtx: CanvasRenderingContext2D | null = null;

function getColorNormalizerCtx(): CanvasRenderingContext2D | null {
  if (colorCtx) return colorCtx;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  colorCtx = canvas.getContext('2d', { willReadFrequently: true });
  return colorCtx;
}

const MODERN_COLOR_FN_RE = /\b(?:oklch|oklab|lab|lch|color-mix|color)\s*\(/i;

function normalizeCssColorToRgb(rawColor: string | null | undefined, fallback = 'transparent'): string {
  if (!rawColor) return fallback;
  const trimmed = rawColor.trim();
  if (!trimmed || trimmed === 'none') return fallback;
  if (trimmed === 'transparent' || trimmed === 'rgba(0, 0, 0, 0)') return 'transparent';

  if (
    !MODERN_COLOR_FN_RE.test(trimmed) &&
    (trimmed.startsWith('rgb') || trimmed.startsWith('#'))
  ) {
    return trimmed;
  }

  const cached = cssColorCache.get(trimmed);
  if (cached) return cached;

  const ctx = getColorNormalizerCtx();
  if (!ctx) return fallback;

  try {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#010203';
    ctx.fillStyle = trimmed;
    const probe = ctx.fillStyle;
    if (probe === '#010203' && !trimmed.includes('1, 2, 3') && !trimmed.toLowerCase().includes('#010203')) {
      // Unrecognized color format
      cssColorCache.set(trimmed, fallback);
      return fallback;
    }
    ctx.fillRect(0, 0, 1, 1);
    const data = ctx.getImageData(0, 0, 1, 1).data;
    const r = data[0];
    const g = data[1];
    const b = data[2];
    const a = data[3];
    const result =
      a === 0
        ? 'transparent'
        : a === 255
          ? `rgb(${r}, ${g}, ${b})`
          : `rgba(${r}, ${g}, ${b}, ${Number((a / 255).toFixed(3))})`;
    cssColorCache.set(trimmed, result);
    return result;
  } catch {
    cssColorCache.set(trimmed, fallback);
    return fallback;
  }
}

function replaceBalancedColorFunctions(cssText: string): string {
  if (!MODERN_COLOR_FN_RE.test(cssText)) return cssText;

  const fnNames = ['color-mix', 'oklch', 'oklab', 'lab', 'lch', 'color'];
  let out = cssText;
  for (const fn of fnNames) {
    let guard = 0;
    while (guard < 400) {
      guard++;
      const lower = out.toLowerCase();
      const search = `${fn}(`;
      const idx = lower.indexOf(search);
      if (idx === -1) break;
      // Ensure word boundary before function name
      if (idx > 0 && /[a-z0-9_-]/i.test(out[idx - 1])) {
        break;
      }
      let depth = 0;
      let endIdx = -1;
      for (let i = idx + fn.length; i < out.length; i++) {
        if (out[i] === '(') depth++;
        else if (out[i] === ')') {
          depth--;
          if (depth === 0) {
            endIdx = i;
            break;
          }
        }
      }
      if (endIdx === -1) break;
      const expr = out.slice(idx, endIdx + 1);
      const rgb = normalizeCssColorToRgb(expr, '#0F172A');
      out = out.slice(0, idx) + rgb + out.slice(endIdx + 1);
    }
  }
  return out;
}

async function imageSrcToSafeDataUrl(src: string): Promise<string | null> {
  if (!src) return null;
  if (src.startsWith('data:') || src.startsWith('blob:')) {
    return src;
  }
  try {
    const resp = await fetch(src, { mode: 'cors' });
    if (resp.ok) {
      const blob = await resp.blob();
      const dataUrl = await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
      if (dataUrl) return dataUrl;
    }
  } catch {
    // Fallback to CORS image canvas conversion
  }

  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image CORS load failed'));
      img.src = src;
    });
    const w = img.naturalWidth || img.width || 160;
    const h = img.naturalHeight || img.height || 160;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    return c.toDataURL('image/png');
  } catch {
    return null;
  }
}

async function sanitizeCloneImages(root: HTMLElement): Promise<void> {
  const imgs = Array.from(root.querySelectorAll('img'));
  await Promise.all(
    imgs.map(async (img) => {
      const src = img.getAttribute('src') || img.src;
      if (!src) {
        img.style.display = 'none';
        return;
      }
      if (src.startsWith('data:')) {
        if (!img.complete) {
          await new Promise<void>((resolve) => {
            img.addEventListener('load', () => resolve(), { once: true });
            img.addEventListener('error', () => resolve(), { once: true });
          });
        }
        if (img.naturalWidth === 0) {
          img.style.display = 'none';
        }
        return;
      }
      const safeDataUrl = await imageSrcToSafeDataUrl(src);
      if (safeDataUrl) {
        img.removeAttribute('crossorigin');
        img.src = safeDataUrl;
        if (!img.complete) {
          await new Promise<void>((resolve) => {
            img.addEventListener('load', () => resolve(), { once: true });
            img.addEventListener('error', () => resolve(), { once: true });
          });
        }
      } else {
        // Hide cross-origin images that refuse CORS so html2canvas never taints canvas
        img.style.display = 'none';
      }
    })
  );
}

function applyNormalizedComputedColors(
  sourceRoot: HTMLElement,
  cloneRoot: HTMLElement,
  simplified: boolean
): void {
  const srcList: Element[] = [sourceRoot, ...Array.from(sourceRoot.querySelectorAll('*'))];
  const cloneList: Element[] = [cloneRoot, ...Array.from(cloneRoot.querySelectorAll('*'))];
  const len = Math.min(srcList.length, cloneList.length);

  for (let i = 0; i < len; i++) {
    const srcEl = srcList[i];
    const cloneEl = cloneList[i] as HTMLElement | SVGElement;
    if (!(cloneEl instanceof HTMLElement || cloneEl instanceof SVGElement)) continue;

    const cs = window.getComputedStyle(srcEl);
    const style = cloneEl.style;

    const color = normalizeCssColorToRgb(cs.color, '#0F172A');
    const bg = normalizeCssColorToRgb(cs.backgroundColor, 'transparent');
    style.color = color;
    style.backgroundColor = bg;

    if (cs.borderTopWidth !== '0px') {
      style.borderTopColor = normalizeCssColorToRgb(cs.borderTopColor, '#CBD5E1');
    }
    if (cs.borderRightWidth !== '0px') {
      style.borderRightColor = normalizeCssColorToRgb(cs.borderRightColor, '#CBD5E1');
    }
    if (cs.borderBottomWidth !== '0px') {
      style.borderBottomColor = normalizeCssColorToRgb(cs.borderBottomColor, '#CBD5E1');
    }
    if (cs.borderLeftWidth !== '0px') {
      style.borderLeftColor = normalizeCssColorToRgb(cs.borderLeftColor, '#CBD5E1');
    }

    if (cloneEl instanceof SVGElement) {
      const fill = normalizeCssColorToRgb(cs.fill, '#0F172A');
      const stroke = normalizeCssColorToRgb(cs.stroke, 'transparent');
      if (cs.fill && cs.fill !== 'none') style.fill = fill;
      if (cs.stroke && cs.stroke !== 'none') style.stroke = stroke;
    }

    // Neutralize Tailwind v4 oklab/color-mix shadows & filters that can crash canvas renderers
    style.boxShadow = 'none';
    style.textShadow = 'none';
    style.filter = 'none';
    style.backdropFilter = 'none';
    style.transition = 'none';
    style.animation = 'none';

    if (simplified) {
      style.backgroundImage = 'none';
      style.borderRadius = '0px';
    }
  }
}

async function createIsolatedPrintHost(
  sourceEl: HTMLElement,
  isMultiPage: boolean,
  isLandscape: boolean,
  simplified: boolean
): Promise<{ host: HTMLDivElement; sheet: HTMLElement }> {
  const captureWidthPx = isLandscape ? 1123 : 794;
  const host = document.createElement('div');
  host.setAttribute('data-pdf-isolated-host', 'true');
  host.style.position = 'fixed';
  host.style.left = '-14000px';
  host.style.top = '0';
  host.style.width = `${captureWidthPx}px`;
  host.style.maxWidth = `${captureWidthPx}px`;
  host.style.margin = '0';
  host.style.padding = '0';
  host.style.backgroundColor = '#FFFFFF';
  host.style.color = '#0F172A';
  host.style.zIndex = '-9999';
  host.style.pointerEvents = 'none';
  host.style.opacity = '1';
  host.style.overflow = 'visible';

  const cloned = sourceEl.cloneNode(true) as HTMLElement;
  applyNormalizedComputedColors(sourceEl, cloned, simplified);

  cloned.querySelectorAll('.no-print').forEach((n) => n.remove());
  if (simplified) {
    cloned.querySelectorAll('svg').forEach((svg) => {
      const box = document.createElement('div');
      box.style.width = '52px';
      box.style.height = '52px';
      box.style.border = '1px solid #94A3B8';
      box.style.display = 'flex';
      box.style.alignItems = 'center';
      box.style.justifyContent = 'center';
      box.style.fontSize = '8px';
      box.style.fontWeight = '700';
      box.style.color = '#0F172A';
      box.style.backgroundColor = '#F8FAFC';
      box.textContent = 'QR SAH';
      svg.replaceWith(box);
    });
  }

  cloned.id = 'printable-document-sheet';
  cloned.classList.remove('a4-export-capture', 'a4-multipage-export', 'a4-landscape-export');
  cloned.classList.add(isMultiPage ? 'a4-multipage-export' : 'a4-export-capture');
  if (isLandscape) {
    cloned.classList.add('a4-landscape-export');
  }
  cloned.style.width = `${captureWidthPx}px`;
  cloned.style.maxWidth = `${captureWidthPx}px`;
  cloned.style.margin = '0';
  cloned.style.padding = isLandscape ? '20px 28px' : isMultiPage ? '22px 28px' : '16px 24px';
  cloned.style.border = 'none';
  cloned.style.boxShadow = 'none';
  cloned.style.backgroundColor = '#FFFFFF';

  host.appendChild(cloned);
  document.body.appendChild(host);

  await sanitizeCloneImages(cloned);
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

  return { host, sheet: cloned };
}

function savePdfSafely(pdf: jsPDF, filename: string): void {
  try {
    const blob = pdf.output('blob');
    if (blob && blob.size > 0) {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      return;
    }
  } catch {
    // Fallback to jsPDF built-in save
  }
  pdf.save(filename);
}

async function appendSectionToPdfViaHtml2Canvas(
  pdf: jsPDF,
  pageState: { pageIndex: number },
  section: PdfSectionSpec,
  simplified: boolean
): Promise<void> {
  const sourceEl = section.element;
  const isMultiPage = Boolean(section.multiPage);
  const isLandscape = section.orientation === 'landscape';
  const captureWidthPx = isLandscape ? 1123 : 794;
  const { host, sheet } = await createIsolatedPrintHost(
    sourceEl,
    isMultiPage,
    isLandscape,
    simplified
  );

  try {
    const rawHeight = Math.max(sheet.scrollHeight, 400);
    let scale = simplified ? 1.35 : 2;
    if (rawHeight * scale > 9500 || captureWidthPx * scale * (rawHeight * scale) > 11_500_000) {
      scale = 1.5;
    }
    if (rawHeight * scale > 10500 || captureWidthPx * scale * (rawHeight * scale) > 13_500_000) {
      scale = 1.2;
    }
    if (rawHeight * scale > 11500) {
      scale = 1;
    }

    const avoidRects: { top: number; bottom: number }[] = [];
    const forcedBreakYs: number[] = [];
    const fitSingleSegmentYs: { top: number; bottom: number }[] = [];
    const repeatTables: RepeatTableMeta[] = [];

    const canvas = await html2canvas(sheet, {
      scale,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#FFFFFF',
      logging: false,
      scrollX: 0,
      scrollY: 0,
      x: 0,
      y: 0,
      width: captureWidthPx,
      windowWidth: isLandscape ? 1280 : 1024,
      ignoreElements: (el) => el.classList.contains('no-print'),
      onclone: (clonedDoc, clonedEl) => {
        // Ensure isolated clone host sits at (0,0) inside html2canvas iframe
        if (clonedEl.parentElement) {
          clonedEl.parentElement.style.position = 'static';
          clonedEl.parentElement.style.left = '0';
          clonedEl.parentElement.style.top = '0';
        }

        // Strip modern color functions in cloned stylesheets to prevent CSS parser errors
        clonedDoc.querySelectorAll('style').forEach((styleTag) => {
          if (styleTag.textContent && MODERN_COLOR_FN_RE.test(styleTag.textContent)) {
            styleTag.textContent = replaceBalancedColorFunctions(styleTag.textContent);
          }
        });

        clonedEl.style.width = `${captureWidthPx}px`;
        clonedEl.style.maxWidth = `${captureWidthPx}px`;
        clonedEl.style.margin = '0';
        clonedEl.style.border = 'none';
        clonedEl.style.boxShadow = 'none';
        clonedEl.style.backgroundColor = '#FFFFFF';

        const sheetRect = clonedEl.getBoundingClientRect();
        if (sheetRect.height > 0) {
          clonedEl.querySelectorAll('.a4-page-break-before').forEach((node) => {
            const r = node.getBoundingClientRect();
            const y = Math.floor((r.top - sheetRect.top) * scale);
            if (y > 24) {
              forcedBreakYs.push(y);
            }
          });

          clonedEl.querySelectorAll('.a4-fit-single-segment').forEach((node) => {
            const r = node.getBoundingClientRect();
            if (r.height > 0) {
              fitSingleSegmentYs.push({
                top: (r.top - sheetRect.top) * scale,
                bottom: (r.bottom - sheetRect.top) * scale,
              });
            }
          });

          const candidates = clonedEl.querySelectorAll(
            'tr, .break-inside-avoid, .a4-keep-together, .a4-sig-card, h2, h3, h4, p, li'
          );
          candidates.forEach((node) => {
            const r = node.getBoundingClientRect();
            if (r.height > 0 && r.width > 0) {
              avoidRects.push({
                top: (r.top - sheetRect.top) * scale,
                bottom: (r.bottom - sheetRect.top) * scale,
              });
            }
          });

          if (isMultiPage) {
            clonedEl.querySelectorAll('table').forEach((tbl) => {
              const thead = tbl.querySelector('thead');
              const bodyRows = tbl.querySelectorAll('tbody tr');
              if (!thead || bodyRows.length === 0) return;

              const theadRect = thead.getBoundingClientRect();
              const firstRowRect = bodyRows[0].getBoundingClientRect();
              const lastRowRect = bodyRows[bodyRows.length - 1].getBoundingClientRect();

              if (theadRect.height <= 0 || lastRowRect.bottom <= firstRowRect.top) return;

              const headerTop = (theadRect.top - sheetRect.top) * scale;
              const headerBottom = (theadRect.bottom - sheetRect.top) * scale;
              const bodyTop = (firstRowRect.top - sheetRect.top) * scale;
              const lastRowBottom = (lastRowRect.bottom - sheetRect.top) * scale;

              repeatTables.push({
                headerTop,
                headerBottom,
                bodyTop,
                lastRowBottom,
              });

              avoidRects.push({
                top: headerTop,
                bottom: (firstRowRect.bottom - sheetRect.top) * scale,
              });

              const prevEl = tbl.previousElementSibling;
              if (prevEl && /^H[2-4]$/i.test(prevEl.tagName)) {
                const prevRect = prevEl.getBoundingClientRect();
                const prevTop = (prevRect.top - sheetRect.top) * scale;
                if (headerTop - prevTop < 140 * scale) {
                  avoidRects.push({
                    top: prevTop,
                    bottom: (firstRowRect.bottom - sheetRect.top) * scale,
                  });
                }
              }
            });
          }
        }
      },
    });

    if (!canvas || canvas.width <= 0 || canvas.height <= 0) {
      throw new Error('Kanvas cetak PDF menghasilkan dimensi kosong (0x0).');
    }

    const pageWidthMm = isLandscape ? 297 : 210;
    const pageHeightMm = isLandscape ? 210 : 297;
    const marginX = isLandscape ? 8 : 6;
    const marginY = isLandscape ? 7 : 6;
    const contentWMm = pageWidthMm - marginX * 2;
    const contentHMm = pageHeightMm - marginY * 2;

    const pxPerMm = canvas.width / contentWMm;
    const maxSlicePx = Math.floor(contentHMm * pxPerMm);

    const uniqueBreaks = Array.from(new Set(forcedBreakYs))
      .filter((y) => y > 24 && y < canvas.height - 24)
      .sort((a, b) => a - b);

    const segmentBounds: { start: number; end: number }[] = [];
    let prevStart = 0;
    for (const brkY of uniqueBreaks) {
      if (brkY - prevStart > 24) {
        segmentBounds.push({ start: prevStart, end: brkY });
        prevStart = brkY;
      }
    }
    if (canvas.height - prevStart > 8) {
      segmentBounds.push({ start: prevStart, end: canvas.height });
    }

    for (const seg of segmentBounds) {
      const segHeight = seg.end - seg.start;
      if (segHeight <= 8) continue;

      const isExplicitSingleSegment = fitSingleSegmentYs.some(
        (box) => box.top >= seg.start - 40 && box.bottom <= seg.end + 40
      );

      // Single-page A4 documents (and explicit cover-letter segments) scale proportionally to stay on 1 A4 page.
      // Multi-page table segments only render 1 page when naturally fitting within 100% of A4 height.
      const singlePageThreshold = isMultiPage
        ? isExplicitSingleSegment
          ? maxSlicePx * 1.25
          : maxSlicePx
        : maxSlicePx * 1.85;

      if (segHeight <= singlePageThreshold) {
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = canvas.width;
        pageCanvas.height = segHeight;

        const ctx = pageCanvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
          ctx.drawImage(
            canvas,
            0,
            seg.start,
            canvas.width,
            segHeight,
            0,
            0,
            canvas.width,
            segHeight
          );
        }

        const fitScale = Math.min(1, maxSlicePx / segHeight);
        const drawWMm = contentWMm * fitScale;
        const drawHMm = (segHeight / pxPerMm) * fitScale;
        const drawX = marginX + (contentWMm - drawWMm) / 2;

        const imgData = pageCanvas.toDataURL('image/jpeg', 0.94);
        if (pageState.pageIndex > 0) {
          pdf.addPage('a4', isLandscape ? 'landscape' : 'portrait');
        }
        pdf.addImage(imgData, 'JPEG', drawX, marginY, drawWMm, drawHMm, undefined, 'FAST');
        pageState.pageIndex++;
        continue;
      }

      let cursorY = seg.start;
      while (cursorY < seg.end - 6) {
        const activeTable = isMultiPage
          ? repeatTables.find(
              (t) => cursorY >= t.bodyTop - 2 && cursorY < t.lastRowBottom - 8
            )
          : undefined;

        const repeatHeaderHeight = activeTable
          ? Math.max(0, Math.ceil(activeTable.headerBottom - activeTable.headerTop))
          : 0;
        const availableBodyPx = Math.max(
          120,
          maxSlicePx - repeatHeaderHeight - (repeatHeaderHeight > 0 ? 2 : 0)
        );

        let sliceEnd = Math.min(seg.end, cursorY + availableBodyPx);

        if (sliceEnd < seg.end && avoidRects.length > 0) {
          let bestTop = sliceEnd;
          for (const rect of avoidRects) {
            const height = rect.bottom - rect.top;
            if (
              rect.top < sliceEnd &&
              rect.bottom > sliceEnd &&
              height < availableBodyPx * 0.88 &&
              rect.top > cursorY + 24
            ) {
              if (rect.top < bestTop) {
                bestTop = rect.top;
              }
            }
          }
          const adjusted = Math.floor(bestTop) - 2;
          if (adjusted > cursorY + 24) {
            sliceEnd = adjusted;
          }
        }

        const sliceHeight = Math.max(1, sliceEnd - cursorY);
        const totalPageCanvasH = repeatHeaderHeight + sliceHeight;
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = canvas.width;
        pageCanvas.height = totalPageCanvasH;

        const ctx = pageCanvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);

          if (activeTable && repeatHeaderHeight > 0) {
            ctx.drawImage(
              canvas,
              0,
              activeTable.headerTop,
              canvas.width,
              repeatHeaderHeight,
              0,
              0,
              canvas.width,
              repeatHeaderHeight
            );
          }

          ctx.drawImage(
            canvas,
            0,
            cursorY,
            canvas.width,
            sliceHeight,
            0,
            repeatHeaderHeight,
            canvas.width,
            sliceHeight
          );
        }

        const imgData = pageCanvas.toDataURL('image/jpeg', 0.94);
        const sliceHMm = totalPageCanvasH / pxPerMm;

        if (pageState.pageIndex > 0) {
          pdf.addPage('a4', isLandscape ? 'landscape' : 'portrait');
        }
        pdf.addImage(imgData, 'JPEG', marginX, marginY, contentWMm, sliceHMm, undefined, 'FAST');

        cursorY = sliceEnd > cursorY ? sliceEnd : cursorY + availableBodyPx;
        pageState.pageIndex++;
      }
    }
  } finally {
    host.remove();
  }
}

async function renderMixedSectionsViaHtml2Canvas(
  sections: PdfSectionSpec[],
  filename: string,
  simplified: boolean
): Promise<void> {
  if (sections.length === 0) {
    throw new Error('Tidak ada bagian dokumen untuk dicetak ke PDF.');
  }
  const firstOrientation = sections[0].orientation === 'landscape' ? 'landscape' : 'portrait';
  const pdf = new jsPDF({
    orientation: firstOrientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  const pageState = { pageIndex: 0 };

  for (const section of sections) {
    await appendSectionToPdfViaHtml2Canvas(pdf, pageState, section, simplified);
  }

  if (pageState.pageIndex === 0) {
    throw new Error('Tidak ada halaman PDF yang terbentuk dari kanvas.');
  }

  savePdfSafely(pdf, filename);
}

function cleanDomText(raw: string | null | undefined): string {
  return (raw || '').replace(/\s+/g, ' ').trim();
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function appendNativeVectorSectionToPdf(
  pdf: jsPDF,
  sectionIndex: number,
  sourceEl: HTMLElement,
  isLandscape = false
): Promise<void> {
  if (sectionIndex > 0) {
    pdf.addPage('a4', isLandscape ? 'landscape' : 'portrait');
  }

  const pageW = isLandscape ? 297 : 210;
  const pageH = isLandscape ? 210 : 297;
  const marginX = 12;
  const marginTop = 12;
  const marginBottom = 14;
  const usableW = pageW - marginX * 2;
  let cursorY = marginTop;

  const ensureSpace = (neededMm: number) => {
    if (cursorY + neededMm > pageH - marginBottom) {
      pdf.addPage('a4', isLandscape ? 'landscape' : 'portrait');
      cursorY = marginTop;
    }
  };

  // Header Kop Surat Resmi dengan Logo
  const logoData = await loadLogoAsJpegBytes(INSTITUTION_LOGO_PATH);
  if (logoData) {
    try {
      const b64 = uint8ToBase64(logoData.bytes);
      pdf.addImage(`data:image/jpeg;base64,${b64}`, 'JPEG', marginX, cursorY, 16, 16);
    } catch {
      // ignore logo error
    }
  }

  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(isLandscape ? 10 : 8.5);
  pdf.text('KEMENTERIAN KESEHATAN REPUBLIK INDONESIA', pageW / 2 + 6, cursorY + 3.5, { align: 'center' });
  pdf.setFontSize(isLandscape ? 12 : 10.5);
  pdf.text('POLITEKNIK KESEHATAN KEMENKES SEMARANG', pageW / 2 + 6, cursorY + 8, { align: 'center' });
  pdf.setTextColor(2, 132, 199);
  pdf.setFontSize(isLandscape ? 11 : 9.5);
  pdf.text(`JURUSAN ${OFFICIAL_JURUSAN.toUpperCase()}`, pageW / 2 + 6, cursorY + 12.5, { align: 'center' });
  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(isLandscape ? 9 : 7.5);
  pdf.text(SPECIAL_PRODI, pageW / 2 + 6, cursorY + 16.5, { align: 'center' });

  cursorY += 19;
  pdf.setDrawColor(15, 23, 42);
  pdf.setLineWidth(0.5);
  pdf.line(marginX, cursorY, pageW - marginX, cursorY);
  cursorY += 5;

  const bodyRoot = sourceEl.querySelector('.a4-doc-body') ?? sourceEl;
  const processedTables = new Set<HTMLTableElement>();
  const tblFontSize = isLandscape ? 9 : 7.5;
  const tblLineStep = isLandscape ? 4.2 : 3.4;

  const drawTable = (tbl: HTMLTableElement) => {
    if (processedTables.has(tbl)) return;
    processedTables.add(tbl);

    const headRows = Array.from(tbl.querySelectorAll('thead tr'));
    const bodyRows = Array.from(tbl.querySelectorAll('tbody tr'));
    const allRows = [...headRows, ...bodyRows];
    if (allRows.length === 0) return;

    const firstRowCells = Array.from(allRows[0].children) as HTMLElement[];
    const colCount = Math.max(
      1,
      firstRowCells.reduce((acc, c) => acc + Math.max(1, Number(c.getAttribute('colspan') || 1)), 0)
    );
    const colW = usableW / colCount;

    const renderRow = (tr: Element, isHeader: boolean) => {
      const cells = Array.from(tr.children) as HTMLElement[];
      if (cells.length === 0) return 0;

      pdf.setFont('helvetica', isHeader ? 'bold' : 'normal');
      pdf.setFontSize(tblFontSize);

      const wrappedCells: { textLines: string[]; span: number }[] = [];
      let maxLines = 1;
      for (const cell of cells) {
        const span = Math.max(1, Number(cell.getAttribute('colspan') || 1));
        const txt = cleanDomText(cell.textContent);
        const w = Math.max(10, colW * span - 3);
        const lines = pdf.splitTextToSize(txt || '-', w) as string[];
        wrappedCells.push({ textLines: lines, span });
        if (lines.length > maxLines) maxLines = lines.length;
      }

      const rowH = Math.max(6.5, maxLines * tblLineStep + 3);
      return { wrappedCells, rowH };
    };

    const drawHeaderIfAny = () => {
      for (const hr of headRows) {
        const info = renderRow(hr, true);
        if (!info) continue;
        ensureSpace(info.rowH + 6);
        let cx = marginX;
        for (const cell of info.wrappedCells) {
          const cw = colW * cell.span;
          pdf.setFillColor(241, 245, 249);
          pdf.setDrawColor(203, 213, 225);
          pdf.rect(cx, cursorY, cw, info.rowH, 'FD');
          pdf.setTextColor(15, 23, 42);
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(tblFontSize);
          pdf.text(cell.textLines, cx + 1.8, cursorY + 4.2);
          cx += cw;
        }
        cursorY += info.rowH;
      }
    };

    drawHeaderIfAny();

    for (const br of bodyRows) {
      const info = renderRow(br, false);
      if (!info) continue;
      if (cursorY + info.rowH > pageH - marginBottom) {
        pdf.addPage('a4', isLandscape ? 'landscape' : 'portrait');
        cursorY = marginTop;
        drawHeaderIfAny();
      }
      let cx = marginX;
      for (const cell of info.wrappedCells) {
        const cw = colW * cell.span;
        pdf.setDrawColor(203, 213, 225);
        pdf.rect(cx, cursorY, cw, info.rowH, 'D');
        pdf.setTextColor(15, 23, 42);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(tblFontSize);
        pdf.text(cell.textLines, cx + 1.8, cursorY + 4.2);
        cx += cw;
      }
      cursorY += info.rowH;
    }
    cursorY += 3;
  };

  // Walk direct/structured blocks sequentially
  const walkNode = async (el: Element) => {
    if (el.classList.contains('no-print')) return;

    if (el.classList.contains('a4-page-break-before')) {
      pdf.addPage('a4', isLandscape ? 'landscape' : 'portrait');
      cursorY = marginTop;
    }

    const tag = el.tagName.toLowerCase();

    if (tag === 'table') {
      drawTable(el as HTMLTableElement);
      return;
    }

    if (tag === 'h2' || tag === 'h3' || tag === 'h4') {
      const text = cleanDomText(el.textContent);
      if (text) {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(
          tag === 'h2' ? (isLandscape ? 13 : 11.5) : isLandscape ? 11 : 9.5
        );
        const lines = pdf.splitTextToSize(text, usableW) as string[];
        ensureSpace(lines.length * 5 + 3);
        pdf.setTextColor(15, 23, 42);
        pdf.text(lines, tag === 'h2' ? pageW / 2 : marginX, cursorY + 4, {
          align: tag === 'h2' ? 'center' : 'left',
        });
        cursorY += lines.length * 5 + 3;
      }
      return;
    }

    if (tag === 'p') {
      const text = cleanDomText(el.textContent);
      if (text) {
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(isLandscape ? 10.5 : 8.5);
        const lines = pdf.splitTextToSize(text, usableW) as string[];
        ensureSpace(lines.length * 4.6 + 2);
        pdf.setTextColor(15, 23, 42);
        pdf.text(lines, marginX, cursorY + 3.5);
        cursorY += lines.length * 4.6 + 2;
      }
      return;
    }

    // Render bar chart strips if an element contains horizontal percentage bar fills
    const directBars = Array.from(el.children).filter(
      (c) => c instanceof HTMLElement && c.style.width.endsWith('%')
    ) as HTMLElement[];
    if (directBars.length > 0 && el.className.includes('overflow-hidden')) {
      ensureSpace(6);
      pdf.setFillColor(226, 232, 240);
      pdf.rect(marginX, cursorY, usableW, 3.2, 'F');
      let barX = marginX;
      for (const bar of directBars) {
        const pct = Math.max(0, Math.min(100, parseFloat(bar.style.width) || 0));
        const bw = (usableW * pct) / 100;
        if (bw > 0.2) {
          const cls = bar.className || '';
          if (cls.includes('emerald')) pdf.setFillColor(5, 150, 105);
          else if (cls.includes('amber') || cls.includes('yellow')) pdf.setFillColor(217, 119, 6);
          else if (cls.includes('cyan') || cls.includes('sky-300')) pdf.setFillColor(56, 189, 248);
          else if (cls.includes('teal')) pdf.setFillColor(20, 184, 166);
          else if (cls.includes('0F172A')) pdf.setFillColor(15, 23, 42);
          else pdf.setFillColor(2, 132, 199);
          pdf.rect(barX, cursorY, bw, 3.2, 'F');
          barX += bw;
        }
      }
      cursorY += 5;
      return;
    }

    if (el.classList.contains('a4-sig-card')) {
      ensureSpace(26);
      const sigImg = el.querySelector('img');
      const sigText = cleanDomText(el.textContent);
      pdf.setDrawColor(203, 213, 225);
      pdf.rect(marginX, cursorY, usableW, 22, 'D');
      if (sigImg?.src?.startsWith('data:')) {
        const jpg = await dataUrlToJpegBytes(sigImg.src);
        if (jpg) {
          try {
            const b64 = uint8ToBase64(jpg.bytes);
            pdf.addImage(`data:image/jpeg;base64,${b64}`, 'JPEG', marginX + 4, cursorY + 3, 28, 12);
          } catch {
            // ignore image embed failure
          }
        }
      }
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(isLandscape ? 9.5 : 8);
      const lines = pdf.splitTextToSize(sigText, usableW - 38) as string[];
      pdf.text(lines, marginX + 36, cursorY + 6);
      cursorY += 25;
      return;
    }

    const childElements = Array.from(el.children);
    if (childElements.length === 0) {
      const txt = cleanDomText(el.textContent);
      if (txt) {
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(isLandscape ? 9.5 : 8);
        const lines = pdf.splitTextToSize(txt, usableW) as string[];
        ensureSpace(lines.length * 4.2 + 1.5);
        pdf.text(lines, marginX, cursorY + 3.5);
        cursorY += lines.length * 4.2 + 1.5;
      }
      return;
    }

    for (const child of childElements) {
      await walkNode(child);
    }
  };

  await walkNode(bodyRoot);
}

async function renderMixedNativeVectorFallbackPdf(
  sections: PdfSectionSpec[],
  filename: string
): Promise<void> {
  if (sections.length === 0) {
    throw new Error('Tidak ada bagian dokumen untuk fallback PDF.');
  }
  const firstOrientation = sections[0].orientation === 'landscape' ? 'landscape' : 'portrait';
  const pdf = new jsPDF({
    orientation: firstOrientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  for (let i = 0; i < sections.length; i++) {
    await appendNativeVectorSectionToPdf(
      pdf,
      i,
      sections[i].element,
      sections[i].orientation === 'landscape'
    );
  }
  savePdfSafely(pdf, filename);
}

export async function downloadMixedPdfSections(
  sections: PdfSectionSpec[],
  filename: string
): Promise<void> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font loading failures
    }
  }

  const errors: string[] = [];

  // Tier 1: Isolated off-screen A4 clone with CSS color normalization & safe CORS-free images
  try {
    await renderMixedSectionsViaHtml2Canvas(sections, filename, false);
    return;
  } catch (err1) {
    errors.push(`Tier1: ${err1 instanceof Error ? err1.message : String(err1)}`);
  }

  // Tier 2: Simplified isolated clone (stripped gradients/shadows/SVGs/rounded rules)
  try {
    await renderMixedSectionsViaHtml2Canvas(sections, filename, true);
    return;
  } catch (err2) {
    errors.push(`Tier2: ${err2 instanceof Error ? err2.message : String(err2)}`);
  }

  // Tier 3: Native jsPDF structured vector/chart/table renderer (zero html2canvas dependency)
  try {
    await renderMixedNativeVectorFallbackPdf(sections, filename);
    return;
  } catch (err3) {
    errors.push(`Tier3: ${err3 instanceof Error ? err3.message : String(err3)}`);
  }

  throw new Error(`Penyusunan file PDF gagal (${errors.join(' | ')})`);
}

export async function downloadElementAsPdf(
  element: HTMLElement,
  filename: string,
  options?: PdfExportOptions
): Promise<void> {
  await downloadMixedPdfSections(
    [
      {
        element,
        multiPage: Boolean(options?.multiPage),
        orientation: options?.orientation,
      },
    ],
    filename
  );
}

export interface PdfSignatureBox {
  roleLabel: string;
  name: string;
  nip?: string;
  signatureDataUrl?: string | null;
}

async function dataUrlToJpegBytes(
  dataUrl: string
): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to load signature image'));
      img.src = dataUrl;
    });

    const targetW = 240;
    const targetH = 96;
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);

    const srcW = img.naturalWidth || img.width || targetW;
    const srcH = img.naturalHeight || img.height || targetH;
    const scale = Math.min((targetW - 8) / srcW, (targetH - 8) / srcH);
    const drawW = Math.max(1, srcW * scale);
    const drawH = Math.max(1, srcH * scale);
    const dx = (targetW - drawW) / 2;
    const dy = (targetH - drawH) / 2;
    ctx.drawImage(img, dx, dy, drawW, drawH);

    const jpegUrl = canvas.toDataURL('image/jpeg', 0.92);
    const base64 = jpegUrl.split(',')[1];
    if (!base64) return null;

    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { bytes, width: targetW, height: targetH };
  } catch {
    return null;
  }
}

function wrapPdfBoxName(name: string, maxChars: number): string[] {
  const clean = name.trim() || '-';
  if (clean.length <= maxChars) return [clean];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w.slice(0, maxChars);
    } else if (`${current} ${w}`.length <= maxChars) {
      current = `${current} ${w}`;
    } else {
      lines.push(current);
      current = w.slice(0, maxChars);
      if (lines.length === 1 && current.length > maxChars) {
        current = current.slice(0, maxChars);
      }
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 2);
}

export async function downloadGeneratedPdf(
  filename: string,
  lines: string[],
  signatureBoxes?: PdfSignatureBox[]
): Promise<void> {
  const escapePdfText = (input: string) =>
    input
      .replace(/[^\x20-\x7E]/g, ' ')
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)');

  const logoData = await loadLogoAsJpegBytes(INSTITUTION_LOGO_PATH);
  const sigBoxList = (signatureBoxes ?? []).slice(0, 4);
  const sigImages = await Promise.all(
    sigBoxList.map((box) =>
      box.signatureDataUrl ? dataUrlToJpegBytes(box.signatureDataUrl) : Promise.resolve(null)
    )
  );
  const encoder = new TextEncoder();

  const firstPageCap = 38;
  const nextPageCap = 44;
  const pagesLines: string[][] = [];
  if (lines.length === 0) {
    pagesLines.push(['']);
  } else {
    pagesLines.push(lines.slice(0, firstPageCap));
    let idx = firstPageCap;
    while (idx < lines.length) {
      pagesLines.push(lines.slice(idx, idx + nextPageCap));
      idx += nextPageCap;
    }
  }

  if (sigBoxList.length > 0) {
    const lastIdx = pagesLines.length - 1;
    const lastStartY = lastIdx === 0 ? (logoData ? 720 : 785) : 790;
    const lastEndY = lastStartY - pagesLines[lastIdx].length * 14;
    if (lastEndY < 220) {
      pagesLines.push(['']);
    }
  }

  const pageCount = pagesLines.length;
  const lastPageIdx = pageCount - 1;
  let nextObjId = 5;
  const logoObjId = logoData ? nextObjId++ : null;
  const sigObjIds: (number | null)[] = sigImages.map((img) => (img ? nextObjId++ : null));
  const firstPageObjId = nextObjId;

  const pageObjIds: number[] = [];
  const pageStreams: Uint8Array[] = [];

  pagesLines.forEach((pageLines, pageIdx) => {
    const pageObjId = firstPageObjId + pageIdx * 2;
    pageObjIds.push(pageObjId);

    let contentStream = '';
    if (pageIdx === 0 && logoData) {
      contentStream +=
        'q\n56 0 0 56 50 750 cm\n/Im1 Do\nQ\n' +
        'BT\n' +
        '/F2 10.5 Tf 116 794 Td (KEMENTERIAN KESEHATAN REPUBLIK INDONESIA) Tj\n' +
        '/F2 11.5 Tf 0 -14 Td (POLITEKNIK KESEHATAN KEMENKES SEMARANG) Tj\n' +
        '/F1 9 Tf 0 -13 Td (JURUSAN TEKNIK RADIODIAGNOSTIK DAN RADIOTERAPI) Tj\n' +
        '0 -11.5 Td (PRODI TEKNOLOGI RADIOLOGI PENCITRAAN PROGRAM SARJANA TERAPAN) Tj\n' +
        'ET\n' +
        '0.8 w 50 742 m 545 742 l S\n';
    }

    const startY = pageIdx === 0 ? (logoData ? 720 : 785) : 790;
    let textCommands = `BT\n/F1 9.5 Tf\n50 ${startY} Td\n14 TL\n`;
    pageLines.forEach((line, index) => {
      const safe = escapePdfText(line);
      if (pageIdx === 0 && index === 0) {
        textCommands += `/F2 11.5 Tf (${safe}) Tj T*\n/F1 9.5 Tf\n`;
      } else {
        textCommands += `(${safe}) Tj T*\n`;
      }
    });
    textCommands += 'ET\n';
    contentStream += textCommands;

    if (pageIdx === lastPageIdx && sigBoxList.length > 0) {
      const count = sigBoxList.length;
      const gap = 10;
      const totalWidth = 495;
      const boxW = (totalWidth - gap * (count - 1)) / count;
      const boxBottomY = 62;
      const boxH = 132;

      sigBoxList.forEach((box, idx) => {
        const bx = 50 + idx * (boxW + gap);
        const safeRole = escapePdfText(box.roleLabel);
        const nameLines = wrapPdfBoxName(box.name, 22);
        const safeNip = box.nip && box.nip !== '-' ? escapePdfText(`NIP. ${box.nip}`) : '';

        // Kotak batas TTD
        contentStream += `0.6 w ${bx.toFixed(2)} ${boxBottomY} ${boxW.toFixed(2)} ${boxH} re S\n`;

        // Label peran di bagian atas kotak
        const roleX = bx + 6;
        contentStream += `BT\n/F2 8 Tf ${roleX.toFixed(2)} ${boxBottomY + boxH - 16} Td (${safeRole}) Tj\nET\n`;

        // Gambar TTD bila tersedia pada akun terkait
        if (sigObjIds[idx]) {
          const imgW = boxW - 14;
          const imgH = 44;
          contentStream += `q\n${imgW.toFixed(2)} 0 0 ${imgH} ${(bx + 7).toFixed(2)} ${boxBottomY + 52} cm\n/Sig${idx} Do\nQ\n`;
        }

        // Garis TTD
        contentStream += `0.5 w ${(bx + 6).toFixed(2)} ${boxBottomY + 46} m ${(bx + boxW - 6).toFixed(2)} ${boxBottomY + 46} l S\n`;

        // Nama penandatangan (maks 2 baris) + NIP
        nameLines.forEach((nl, nIdx) => {
          const ny = boxBottomY + 34 - nIdx * 9.5;
          contentStream += `BT\n/F2 7.5 Tf ${(bx + 6).toFixed(2)} ${ny.toFixed(1)} Td (${escapePdfText(nl)}) Tj\nET\n`;
        });

        if (safeNip) {
          contentStream += `BT\n/F1 6.8 Tf ${(bx + 6).toFixed(2)} ${boxBottomY + 10} Td (${safeNip}) Tj\nET\n`;
        }
      });
    }

    pageStreams.push(encoder.encode(contentStream));
  });

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let byteOffset = 0;

  const pushStr = (s: string) => {
    const b = encoder.encode(s);
    chunks.push(b);
    byteOffset += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    byteOffset += b.length;
  };

  pushStr('%PDF-1.4\n');

  offsets.push(byteOffset);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets.push(byteOffset);
  pushStr(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageCount} >>\nendobj\n`
  );

  offsets.push(byteOffset);
  pushStr('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');

  offsets.push(byteOffset);
  pushStr('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n');

  if (logoData && logoObjId !== null) {
    offsets.push(byteOffset);
    pushStr(
      `${logoObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${logoData.width} /Height ${logoData.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${logoData.bytes.length} >>\nstream\n`
    );
    pushBytes(logoData.bytes);
    pushStr('\nendstream\nendobj\n');
  }

  sigImages.forEach((sigImg, idx) => {
    const objId = sigObjIds[idx];
    if (!sigImg || objId === null) return;
    offsets.push(byteOffset);
    pushStr(
      `${objId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${sigImg.width} /Height ${sigImg.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${sigImg.bytes.length} >>\nstream\n`
    );
    pushBytes(sigImg.bytes);
    pushStr('\nendstream\nendobj\n');
  });

  for (let i = 0; i < pageCount; i++) {
    const contentObjId = firstPageObjId + i * 2 + 1;
    const xObjectRefs: string[] = [];
    if (i === 0 && logoData && logoObjId !== null) {
      xObjectRefs.push(`/Im1 ${logoObjId} 0 R`);
    }
    if (i === lastPageIdx) {
      sigObjIds.forEach((objId, sIdx) => {
        if (objId !== null) {
          xObjectRefs.push(`/Sig${sIdx} ${objId} 0 R`);
        }
      });
    }
    const xObjectEntry =
      xObjectRefs.length > 0 ? ` /XObject << ${xObjectRefs.join(' ')} >>` : '';

    offsets.push(byteOffset);
    pushStr(
      `${pageObjIds[i]} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${contentObjId} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${xObjectEntry} >> >>\nendobj\n`
    );

    offsets.push(byteOffset);
    const streamBytes = pageStreams[i];
    pushStr(`${contentObjId} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`);
    pushBytes(streamBytes);
    pushStr('\nendstream\nendobj\n');
  }

  const totalObjs = offsets.length - 1;
  const xrefStart = byteOffset;
  pushStr(`xref\n0 ${totalObjs + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i <= totalObjs; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);

  const blob = new Blob(chunks as BlobPart[], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatIndonesianDate(dateStr: string): string {
  if (!dateStr) return 'Belum ditentukan';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
}

export function formatIndonesianDateParts(dateStr: string): {
  hari: string;
  tanggal: string;
  bulan: string;
  tahun: string;
  fullDate: string;
} {
  if (!dateStr) {
    return {
      hari: '...',
      tanggal: '...',
      bulan: '...',
      tahun: '...',
      fullDate: 'Belum ditentukan',
    };
  }
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return {
      hari: '...',
      tanggal: '...',
      bulan: '...',
      tahun: '...',
      fullDate: dateStr,
    };
  }
  const hari = new Intl.DateTimeFormat('id-ID', { weekday: 'long' }).format(parsed);
  const tanggal = new Intl.DateTimeFormat('id-ID', { day: 'numeric' }).format(parsed);
  const bulan = new Intl.DateTimeFormat('id-ID', { month: 'long' }).format(parsed);
  const tahun = new Intl.DateTimeFormat('id-ID', { year: 'numeric' }).format(parsed);
  return {
    hari,
    tanggal,
    bulan,
    tahun,
    fullDate: `${tanggal} ${bulan} ${tahun}`,
  };
}

interface ParsedCalendarDate {
  iso: string;
  dayIndex: number;
  hari: string;
  tanggal: string;
  bulan: string;
  tahun: string;
}

function parseCalendarDateIso(dateStr: string): ParsedCalendarDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcMs = Date.UTC(year, month - 1, day);
  const check = new Date(utcMs);
  if (
    Number.isNaN(utcMs) ||
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  const parts = formatIndonesianDateParts(dateStr.trim());
  return {
    iso: dateStr.trim(),
    dayIndex: Math.floor(utcMs / 86_400_000),
    hari: parts.hari,
    tanggal: parts.tanggal,
    bulan: parts.bulan,
    tahun: parts.tahun,
  };
}

export function formatIndonesianDateSpan(startIso: string, endIso: string): string {
  const start = parseCalendarDateIso(startIso);
  const end = parseCalendarDateIso(endIso);
  if (!start && !end) return 'Belum ada jadwal';
  if (!start) return formatIndonesianDate(endIso);
  if (!end) return formatIndonesianDate(startIso);
  if (start.dayIndex >= end.dayIndex) {
    return `${start.hari}, ${start.tanggal} ${start.bulan} ${start.tahun}`;
  }
  if (start.bulan === end.bulan && start.tahun === end.tahun) {
    return `${start.hari}-${end.hari}, ${start.tanggal}-${end.tanggal} ${start.bulan} ${start.tahun}`;
  }
  if (start.tahun === end.tahun) {
    return `${start.hari}, ${start.tanggal} ${start.bulan} - ${end.hari}, ${end.tanggal} ${end.bulan} ${end.tahun}`;
  }
  return `${start.hari}, ${start.tanggal} ${start.bulan} ${start.tahun} - ${end.hari}, ${end.tanggal} ${end.bulan} ${end.tahun}`;
}

export function formatIndonesianDateRanges(dateStrs: string[]): string {
  const uniqueMap = new Map<string, ParsedCalendarDate>();
  const fallbackInvalid: string[] = [];

  for (const raw of dateStrs) {
    if (!raw) continue;
    const parsed = parseCalendarDateIso(raw);
    if (parsed) {
      uniqueMap.set(parsed.iso, parsed);
    } else if (!fallbackInvalid.includes(raw)) {
      fallbackInvalid.push(raw);
    }
  }

  const sorted = Array.from(uniqueMap.values()).sort((a, b) => a.dayIndex - b.dayIndex);
  if (sorted.length === 0) {
    return fallbackInvalid.length > 0 ? fallbackInvalid.join('; ') : 'Belum ada jadwal';
  }

  const segments: string[] = [];
  let rangeStart = sorted[0];
  let rangeEnd = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    const curr = sorted[i];
    if (curr.dayIndex === rangeEnd.dayIndex + 1) {
      rangeEnd = curr;
    } else {
      segments.push(
        rangeStart.dayIndex === rangeEnd.dayIndex
          ? `${rangeStart.hari}, ${rangeStart.tanggal} ${rangeStart.bulan} ${rangeStart.tahun}`
          : formatIndonesianDateSpan(rangeStart.iso, rangeEnd.iso)
      );
      rangeStart = curr;
      rangeEnd = curr;
    }
  }

  segments.push(
    rangeStart.dayIndex === rangeEnd.dayIndex
      ? `${rangeStart.hari}, ${rangeStart.tanggal} ${rangeStart.bulan} ${rangeStart.tahun}`
      : formatIndonesianDateSpan(rangeStart.iso, rangeEnd.iso)
  );

  if (fallbackInvalid.length > 0) {
    segments.push(...fallbackInvalid);
  }

  return segments.join('; ');
}

export function formatExamTypeLabel(examType: ExamType): string {
  return examType === 'Proposal' ? 'Sidang Proposal' : 'Sidang Hasil';
}

export function computeGuidanceCriteriaScore(criteria: GuidanceCriteria): number {
  const raw =
    (criteria.konsultasi ?? 0) * 0.1 +
    (criteria.responSaran ?? 0) * 0.3 +
    (criteria.kesiapanMateri ?? 0) * 0.1 +
    (criteria.kemampuanDiskusi ?? 0) * 0.3 +
    (criteria.sikap ?? 0) * 0.2;
  return Number(raw.toFixed(2));
}

export function resolveGuidanceCriteria(
  criteria: Partial<GuidanceCriteria> | undefined,
  fallbackScore: number | null
): GuidanceCriteria {
  if (
    criteria &&
    typeof criteria.konsultasi === 'number' &&
    typeof criteria.responSaran === 'number' &&
    typeof criteria.kesiapanMateri === 'number' &&
    typeof criteria.kemampuanDiskusi === 'number' &&
    typeof criteria.sikap === 'number'
  ) {
    return criteria as GuidanceCriteria;
  }
  return createDefaultGuidanceCriteria(fallbackScore ?? 85);
}

export function computeGuidanceAverage(exam: ExamRecord): number | null {
  const p1 = exam.guidanceScores.pembimbing1;
  const p2 = exam.guidanceScores.pembimbing2;
  const scores: number[] = [];
  if (p1.submitted && p1.score !== null) scores.push(p1.score);
  if (p2.submitted && p2.score !== null) scores.push(p2.score);
  if (scores.length === 0) return null;
  const sum = scores.reduce((a, b) => a + b, 0);
  return Number((sum / scores.length).toFixed(2));
}

export function computeExaminerAverage(exam: ExamRecord): number | null {
  const slots: ExaminerSlot[] = ['ketuaPenguji', 'penguji1', 'penguji2'];
  const scores: number[] = [];
  for (const slot of slots) {
    const sk = exam.examinerEvaluations[slot].skripsi;
    if (sk.submitted && sk.examScore !== null) {
      scores.push(sk.examScore);
    }
  }
  if (scores.length === 0) return null;
  const sum = scores.reduce((a, b) => a + b, 0);
  return Number((sum / scores.length).toFixed(2));
}

export interface SkripsiRubricBreakdown {
  tataPenulisanAvg: number;
  tataPenulisanWeighted: number; // * 0.10
  bagianAwalAvg: number;
  bagianAwalWeighted: number; // * 0.10
  metodologiAvg: number;
  metodologiWeighted: number; // * 0.15
  hasilBahasanAvg: number;
  hasilBahasanWeighted: number; // * 0.20
  simpulanSaranAvg: number;
  simpulanSaranWeighted: number; // * 0.05
  isiWeightedTotal: number; // 50%
  presentasiAvg: number;
  presentasiWeighted: number; // * 0.40
  totalScore: number; // A + B + C = 100%
}

function mean(nums: readonly number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

export function computeSkripsiRubricBreakdown(rubric: SkripsiRubric): SkripsiRubricBreakdown {
  const tataPenulisanAvg = Number(mean(rubric.tataPenulisan).toFixed(2));
  const tataPenulisanWeighted = Number((tataPenulisanAvg * 0.1).toFixed(2));

  const bagianAwalAvg = Number(mean(rubric.isiKaryaTulis.bagianAwal).toFixed(2));
  const bagianAwalWeighted = Number((bagianAwalAvg * 0.1).toFixed(2));

  const metodologiAvg = Number(mean(rubric.isiKaryaTulis.metodologi).toFixed(2));
  const metodologiWeighted = Number((metodologiAvg * 0.15).toFixed(2));

  const hasilBahasanAvg = Number(mean(rubric.isiKaryaTulis.hasilBahasan).toFixed(2));
  const hasilBahasanWeighted = Number((hasilBahasanAvg * 0.2).toFixed(2));

  const simpulanSaranAvg = Number(mean(rubric.isiKaryaTulis.simpulanSaran).toFixed(2));
  const simpulanSaranWeighted = Number((simpulanSaranAvg * 0.05).toFixed(2));

  const isiRaw =
    bagianAwalAvg * 0.1 +
    metodologiAvg * 0.15 +
    hasilBahasanAvg * 0.2 +
    simpulanSaranAvg * 0.05;
  const isiWeightedTotal = Number(isiRaw.toFixed(2));

  const presentasiAvg = Number(mean(rubric.presentasi).toFixed(2));
  const presentasiWeighted = Number((presentasiAvg * 0.4).toFixed(2));

  const totalRaw = tataPenulisanAvg * 0.1 + isiRaw + presentasiAvg * 0.4;

  return {
    tataPenulisanAvg,
    tataPenulisanWeighted,
    bagianAwalAvg,
    bagianAwalWeighted,
    metodologiAvg,
    metodologiWeighted,
    hasilBahasanAvg,
    hasilBahasanWeighted,
    simpulanSaranAvg,
    simpulanSaranWeighted,
    isiWeightedTotal,
    presentasiAvg,
    presentasiWeighted,
    totalScore: Number(totalRaw.toFixed(2)),
  };
}

export function resolveExaminerRubric(
  rubric: Partial<SkripsiRubric> | undefined,
  fallbackScore: number | null
): SkripsiRubric {
  if (
    rubric &&
    Array.isArray(rubric.tataPenulisan) &&
    rubric.isiKaryaTulis &&
    Array.isArray(rubric.presentasi)
  ) {
    return rubric as SkripsiRubric;
  }
  return createDefaultSkripsiRubric(fallbackScore ?? 85);
}

export function computeSkripsiFinalScore(exam: ExamRecord): number | null {
  const guidanceAvg = computeGuidanceAverage(exam);
  const examinerAvg = computeExaminerAverage(exam);
  if (guidanceAvg === null || examinerAvg === null) return null;
  // Integrasi Nilai: Nilai Bimbingan (40%) + Nilai Ujian Skripsi (60%)
  return Number((guidanceAvg * 0.4 + examinerAvg * 0.6).toFixed(2));
}

export function computeWeightedGuidance(guidanceAvg: number | null): number | null {
  if (guidanceAvg === null) return null;
  return Number((guidanceAvg * 0.4).toFixed(2));
}

export function computeWeightedExaminer(examinerAvg: number | null): number | null {
  if (examinerAvg === null) return null;
  return Number((examinerAvg * 0.6).toFixed(2));
}

export function detectGradeScaleType(
  kelas: StudentClassType | string = 'Reguler'
): 'Reguler' | 'RPL' {
  const cleanClass = String(kelas || 'Reguler').trim() || 'Reguler';
  return cleanClass.toUpperCase().includes('RPL') ? 'RPL' : 'Reguler';
}

export function convertScoreToGrade(
  score: number | null,
  kelas: StudentClassType | string = 'Reguler'
): {
  lambang: string;
  angkaMutu: string;
  numericPoint: number | null;
  range: string;
  predicate: string;
  kelasLabel: string;
  gradeScaleType: 'Reguler' | 'RPL';
} {
  const cleanClass = String(kelas || 'Reguler').trim() || 'Reguler';
  const gradeScaleType = detectGradeScaleType(cleanClass);

  if (score === null || Number.isNaN(score)) {
    return {
      lambang: '-',
      angkaMutu: '-',
      numericPoint: null,
      range: '-',
      predicate: '-',
      kelasLabel: cleanClass,
      gradeScaleType,
    };
  }

  if (gradeScaleType === 'RPL') {
    const idx =
      score >= 85
        ? 0
        : score >= 80
          ? 1
          : score >= 75
            ? 2
            : score >= 70
              ? 3
              : score >= 65
                ? 4
                : score >= 60
                  ? 5
                  : score >= 55
                    ? 6
                    : score >= 40
                      ? 7
                      : 8;
    const row = GRADE_CONVERSION_RPL[idx];
    return {
      lambang: row.lambang,
      angkaMutu: row.angkaMutu,
      numericPoint: row.numericPoint,
      range: row.range,
      predicate: row.predicate,
      kelasLabel: cleanClass,
      gradeScaleType: 'RPL',
    };
  }

  const idx =
    score >= 85
      ? 0
      : score >= 76
        ? 1
        : score >= 69
          ? 2
          : score >= 65
            ? 3
            : score >= 56
              ? 4
              : score >= 41
                ? 5
                : 6;
  const row = GRADE_CONVERSION_REGULER[idx];
  return {
    lambang: row.lambang,
    angkaMutu: row.angkaMutu,
    numericPoint: row.numericPoint,
    range: row.range,
    predicate: row.predicate,
    kelasLabel: cleanClass,
    gradeScaleType: 'Reguler',
  };
}

export function getLetterGrade(
  score: number | null,
  kelas: StudentClassType | string = 'Reguler'
): string {
  const g = convertScoreToGrade(score, kelas);
  if (g.lambang === '-') return '-';
  return `${g.lambang} (Angka Mutu ${g.angkaMutu} · ${g.predicate})`;
}

export function formatOfficialOutcomeLabel(status: ExamOutcomeStatus): string {
  if (status === 'Diterima (Dapat Diteruskan)') return 'DITERIMA (DAPAT DITERUSKAN)';
  if (status === 'Ditolak (Tidak Dapat Diteruskan)') return 'DITOLAK (TIDAK DAPAT DITERUSKAN)';
  if (status === 'Lulus Tanpa Revisi') return 'LULUS';
  if (status === 'Lulus Dengan Revisi') return 'LULUS DENGAN PERBAIKAN';
  if (status === 'Tidak Lulus') return 'TIDAK LULUS';
  return 'BELUM DITETAPKAN';
}

export function arePembimbingComplete(exam: ExamRecord): boolean {
  return (
    exam.guidanceScores.pembimbing1.submitted &&
    (exam.guidanceScores.pembimbing1.signed ||
      Boolean(exam.guidanceScores.pembimbing1.assistedByPanitera)) &&
    exam.guidanceScores.pembimbing2.submitted &&
    (exam.guidanceScores.pembimbing2.signed ||
      Boolean(exam.guidanceScores.pembimbing2.assistedByPanitera))
  );
}

export function arePengujiComplete(exam: ExamRecord): boolean {
  const slots: ExaminerSlot[] = ['ketuaPenguji', 'penguji1', 'penguji2'];
  if (exam.examType === 'Proposal') {
    return slots.every(
      (s) =>
        exam.examinerEvaluations[s].proposal.submitted &&
        (exam.examinerEvaluations[s].proposal.signed ||
          Boolean(exam.examinerEvaluations[s].proposal.assistedByPanitera))
    );
  }
  return slots.every(
    (s) =>
      exam.examinerEvaluations[s].skripsi.submitted &&
      (exam.examinerEvaluations[s].skripsi.signed ||
        Boolean(exam.examinerEvaluations[s].skripsi.assistedByPanitera))
  );
}

export function isBeritaAcaraReady(exam: ExamRecord): boolean {
  const hasPengujiPlotted = Boolean(
    exam.ketuaPengujiId && exam.penguji1Id && exam.penguji2Id
  );
  const hasPembimbingPlotted = Boolean(exam.pembimbing1Id && exam.pembimbing2Id);

  if (exam.examType === 'Proposal') {
    return (
      exam.isRegistered &&
      exam.schedule.isScheduled &&
      hasPengujiPlotted &&
      exam.manuscript.uploaded &&
      arePengujiComplete(exam)
    );
  }
  return (
    exam.isRegistered &&
    exam.schedule.isScheduled &&
    hasPembimbingPlotted &&
    hasPengujiPlotted &&
    exam.manuscript.uploaded &&
    arePembimbingComplete(exam) &&
    arePengujiComplete(exam)
  );
}

export function findLecturer(lecturers: Lecturer[], id: string): Lecturer | undefined {
  if (!id) return undefined;
  return lecturers.find((l) => l.id === id);
}

export function isExamFullyGraded(exam: ExamRecord): boolean {
  if (exam.examType === 'Proposal') {
    return arePengujiComplete(exam);
  }
  return arePembimbingComplete(exam) && arePengujiComplete(exam);
}

export function createDefaultTimerSegment(
  minutes: number = 15,
  nowMs: number = Date.now()
): ExamTimerSegmentState {
  const dur = Math.max(1, Math.min(180, Math.round(minutes))) * 60;
  return {
    durationSeconds: dur,
    remainingSecondsAtPause: dur,
    status: 'idle',
    lastStartedEpochMs: null,
    alertDismissed: false,
    updatedAtEpochMs: nowMs,
  };
}

export function createDefaultExamTimerState(
  examId: string,
  nowMs: number = Date.now()
): ExamTimerState {
  const segments: Record<ExamTimerSegmentKey, ExamTimerSegmentState> = {
    presentasi: createDefaultTimerSegment(15, nowMs),
    ketuaPenguji: createDefaultTimerSegment(15, nowMs),
    penguji1: createDefaultTimerSegment(15, nowMs),
    penguji2: createDefaultTimerSegment(15, nowMs),
    diskusiKeputusan: createDefaultTimerSegment(5, nowMs),
  };
  const active = segments.presentasi;
  return {
    examId,
    activeSegment: 'presentasi',
    segments,
    durationSeconds: active.durationSeconds,
    remainingSecondsAtPause: active.remainingSecondsAtPause,
    status: active.status,
    lastStartedEpochMs: active.lastStartedEpochMs,
    alertDismissed: active.alertDismissed,
    updatedAtEpochMs: nowMs,
  };
}

export function normalizeExamTimerState(
  examId: string,
  raw?: Partial<ExamTimerState> | null
): ExamTimerState {
  const base = createDefaultExamTimerState(examId);
  if (!raw) return base;
  const activeSegment: ExamTimerSegmentKey =
    raw.activeSegment &&
    (raw.activeSegment === 'presentasi' ||
      raw.activeSegment === 'ketuaPenguji' ||
      raw.activeSegment === 'penguji1' ||
      raw.activeSegment === 'penguji2' ||
      raw.activeSegment === 'diskusiKeputusan')
      ? raw.activeSegment
      : 'presentasi';

  const segments: Record<ExamTimerSegmentKey, ExamTimerSegmentState> = {
    presentasi: raw.segments?.presentasi
      ? { ...base.segments.presentasi, ...raw.segments.presentasi }
      : base.segments.presentasi,
    ketuaPenguji: raw.segments?.ketuaPenguji
      ? { ...base.segments.ketuaPenguji, ...raw.segments.ketuaPenguji }
      : base.segments.ketuaPenguji,
    penguji1: raw.segments?.penguji1
      ? { ...base.segments.penguji1, ...raw.segments.penguji1 }
      : base.segments.penguji1,
    penguji2: raw.segments?.penguji2
      ? { ...base.segments.penguji2, ...raw.segments.penguji2 }
      : base.segments.penguji2,
    diskusiKeputusan: raw.segments?.diskusiKeputusan
      ? { ...base.segments.diskusiKeputusan, ...raw.segments.diskusiKeputusan }
      : base.segments.diskusiKeputusan,
  };

  const activeSegState = segments[activeSegment];
  return {
    examId: raw.examId || examId,
    activeSegment,
    segments,
    durationSeconds: activeSegState.durationSeconds,
    remainingSecondsAtPause: activeSegState.remainingSecondsAtPause,
    status: activeSegState.status,
    lastStartedEpochMs: activeSegState.lastStartedEpochMs,
    alertDismissed: activeSegState.alertDismissed,
    updatedAtEpochMs: raw.updatedAtEpochMs ?? activeSegState.updatedAtEpochMs,
    ...(raw.actualDuration
      ? { actualDuration: normalizeExamActualDuration(raw.actualDuration) }
      : {}),
  };
}

export function getTimerSegmentState(
  timer: ExamTimerState | undefined,
  segment?: ExamTimerSegmentKey
): ExamTimerSegmentState {
  if (!timer) {
    return createDefaultTimerSegment(15);
  }
  const normalized = timer.segments ? timer : normalizeExamTimerState(timer.examId, timer);
  const key = segment ?? normalized.activeSegment;
  return normalized.segments[key] ?? createDefaultTimerSegment(15);
}

export function isExamInProgress(
  exam: ExamRecord,
  timer?: ExamTimerState
): boolean {
  if (!exam.schedule.isScheduled || isExamFullyGraded(exam)) return false;
  if (
    exam.actualDuration?.status === 'running' ||
    exam.actualDuration?.status === 'paused'
  ) {
    return true;
  }
  if (timer) {
    const normalized = timer.segments ? timer : normalizeExamTimerState(exam.id, timer);
    const anySegmentActive = EXAM_TIMER_SEGMENTS.some(({ key }) => {
      const st = normalized.segments[key]?.status;
      return st === 'running' || st === 'paused' || st === 'finished';
    });
    if (anySegmentActive) return true;
  }
  const slots: ExaminerSlot[] = ['ketuaPenguji', 'penguji1', 'penguji2'];
  return slots.some((s) =>
    exam.examType === 'Proposal'
      ? exam.examinerEvaluations[s].proposal.submitted
      : exam.examinerEvaluations[s].skripsi.submitted
  );
}

export function computeTimerRemainingSeconds(
  timer: ExamTimerState | undefined,
  nowMs: number = Date.now(),
  segment?: ExamTimerSegmentKey
): number {
  if (!timer) return DEFAULT_SEGMENT_DURATION_SECONDS;
  const seg = getTimerSegmentState(timer, segment);
  if (seg.status === 'finished') return 0;
  if (seg.status === 'running' && seg.lastStartedEpochMs) {
    const elapsedSec = Math.floor((nowMs - seg.lastStartedEpochMs) / 1000);
    return Math.max(0, seg.remainingSecondsAtPause - elapsedSec);
  }
  return Math.max(0, seg.remainingSecondsAtPause);
}

export function computeTotalSegmentSeconds(timer: ExamTimerState | undefined): {
  durationSeconds: number;
  remainingSeconds: number;
} {
  if (!timer) {
    const defaultTotal = EXAM_TIMER_SEGMENTS.reduce(
      (sum, s) => sum + s.defaultMinutes * 60,
      0
    );
    return {
      durationSeconds: defaultTotal,
      remainingSeconds: defaultTotal,
    };
  }
  const normalized = timer.segments ? timer : normalizeExamTimerState(timer.examId, timer);
  const nowMs = Date.now();
  let durationSeconds = 0;
  let remainingSeconds = 0;
  for (const { key } of EXAM_TIMER_SEGMENTS) {
    const seg = normalized.segments[key];
    durationSeconds += seg.durationSeconds;
    remainingSeconds += computeTimerRemainingSeconds(normalized, nowMs, key);
  }
  return { durationSeconds, remainingSeconds };
}

export function buildDynamicExamAgenda(timer?: ExamTimerState) {
  const normalized = timer ? normalizeExamTimerState(timer.examId, timer) : undefined;
  const presMin = Math.round(
    (normalized?.segments.presentasi.durationSeconds ?? DEFAULT_SEGMENT_DURATION_SECONDS) / 60
  );
  const ketuaMin = Math.round(
    (normalized?.segments.ketuaPenguji.durationSeconds ?? DEFAULT_SEGMENT_DURATION_SECONDS) / 60
  );
  const penguji1Min = Math.round(
    (normalized?.segments.penguji1.durationSeconds ?? DEFAULT_SEGMENT_DURATION_SECONDS) / 60
  );
  const penguji2Min = Math.round(
    (normalized?.segments.penguji2.durationSeconds ?? DEFAULT_SEGMENT_DURATION_SECONDS) / 60
  );
  const diskusiMin = Math.round(
    (normalized?.segments.diskusiKeputusan.durationSeconds ?? 5 * 60) / 60
  );
  const qaTotalMin = ketuaMin + penguji1Min + penguji2Min;
  const totalMinutes = 2.5 + presMin + qaTotalMin + diskusiMin + 2.5;

  return {
    presentationMinutes: presMin,
    ketuaMinutes: ketuaMin,
    penguji1Minutes: penguji1Min,
    penguji2Minutes: penguji2Min,
    diskusiMinutes: diskusiMin,
    qaTotalMinutes: qaTotalMin,
    totalMinutes,
    rows: [
      { no: 1, kegiatan: 'Pembukaan oleh Ketua Penguji', durasi: '2,5 menit', menit: 2.5 },
      { no: 2, kegiatan: 'Presentasi oleh Mahasiswa', durasi: `${presMin} menit`, menit: presMin },
      {
        no: 3,
        kegiatan: `Tanya jawab (Ketua ${ketuaMin} mnt · Penguji 1 ${penguji1Min} mnt · Penguji 2 ${penguji2Min} mnt)`,
        durasi: `${qaTotalMin} menit`,
        menit: qaTotalMin,
      },
      {
        no: 4,
        kegiatan: 'Diskusi & Keputusan Kelulusan Penguji',
        durasi: `${diskusiMin} menit`,
        menit: diskusiMin,
      },
      { no: 5, kegiatan: 'Berita acara dan penutup', durasi: '2,5 menit', menit: 2.5 },
    ],
  };
}

export function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  if (safe >= 3600) {
    const hrs = Math.floor(safe / 3600);
    const mins = Math.floor((safe % 3600) / 60);
    const secs = safe % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function createDefaultExamActualDuration(): ExamActualDuration {
  return {
    status: 'idle',
    startedAtEpochMs: null,
    lastResumedEpochMs: null,
    accumulatedSeconds: 0,
    endedAtEpochMs: null,
    finalDurationSeconds: null,
  };
}

export function normalizeExamActualDuration(
  raw?: Partial<ExamActualDuration> | null
): ExamActualDuration {
  const base = createDefaultExamActualDuration();
  if (!raw) return base;
  const status =
    raw.status === 'running' ||
    raw.status === 'paused' ||
    raw.status === 'completed' ||
    raw.status === 'idle'
      ? raw.status
      : 'idle';
  return {
    status,
    startedAtEpochMs: typeof raw.startedAtEpochMs === 'number' ? raw.startedAtEpochMs : null,
    lastResumedEpochMs:
      typeof raw.lastResumedEpochMs === 'number' ? raw.lastResumedEpochMs : null,
    accumulatedSeconds:
      typeof raw.accumulatedSeconds === 'number' && Number.isFinite(raw.accumulatedSeconds)
        ? Math.max(0, Math.floor(raw.accumulatedSeconds))
        : 0,
    endedAtEpochMs: typeof raw.endedAtEpochMs === 'number' ? raw.endedAtEpochMs : null,
    finalDurationSeconds:
      typeof raw.finalDurationSeconds === 'number' && Number.isFinite(raw.finalDurationSeconds)
        ? Math.max(0, Math.floor(raw.finalDurationSeconds))
        : null,
    ...(raw.stoppedReason ? { stoppedReason: raw.stoppedReason } : {}),
  };
}

export function resolveExamActualDuration(
  exam?: ExamRecord | null,
  timer?: ExamTimerState | null
): ExamActualDuration {
  const fromTimer = timer?.actualDuration
    ? normalizeExamActualDuration(timer.actualDuration)
    : null;
  const fromExam = exam?.actualDuration
    ? normalizeExamActualDuration(exam.actualDuration)
    : null;

  if (fromExam?.status === 'completed') return fromExam;
  if (fromTimer?.status === 'completed') return fromTimer;
  if (fromTimer && fromTimer.status !== 'idle') return fromTimer;
  if (fromExam) return fromExam;
  return fromTimer ?? createDefaultExamActualDuration();
}

export function computeActualExamElapsedSeconds(
  record?: Partial<ExamActualDuration> | null,
  nowMs: number = Date.now()
): number {
  if (!record) return 0;
  if (record.status === 'completed') {
    if (typeof record.finalDurationSeconds === 'number') {
      return Math.max(0, Math.floor(record.finalDurationSeconds));
    }
    return Math.max(0, Math.floor(record.accumulatedSeconds ?? 0));
  }
  const baseAcc = Math.max(0, Math.floor(record.accumulatedSeconds ?? 0));
  if (record.status === 'running' && typeof record.lastResumedEpochMs === 'number') {
    const deltaSec = Math.max(0, Math.floor((nowMs - record.lastResumedEpochMs) / 1000));
    return baseAcc + deltaSec;
  }
  return baseAcc;
}

export function lockExamActualDuration(
  record: ExamActualDuration,
  nowMs: number,
  reason: ExamActualDurationStopReason
): ExamActualDuration {
  if (record.status === 'completed') return record;
  const finalDurationSeconds = computeActualExamElapsedSeconds(record, nowMs);
  return {
    ...record,
    status: 'completed',
    accumulatedSeconds: finalDurationSeconds,
    lastResumedEpochMs: null,
    endedAtEpochMs: nowMs,
    finalDurationSeconds,
    stoppedReason: reason,
  };
}

export function formatEpochToWibClock(epochMs: number | null | undefined): string {
  if (!epochMs || !Number.isFinite(epochMs)) return '-';
  const formatted = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(epochMs));
  return `${formatted.replace(/\./g, ':')} WIB`;
}

export function formatDurationReadable(totalSeconds: number | null | undefined): string {
  if (typeof totalSeconds !== 'number' || !Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return '-';
  }
  const safe = Math.floor(totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${formatTimerClock(safe)} (${mins} mnt ${secs} dtk)`;
}

export function formatActualDurationStopReason(
  reason?: ExamActualDurationStopReason
): string {
  if (reason === 'skripsi_3_penguji') return 'Terkunci (3 Penguji Selesai)';
  if (reason === 'proposal_disetujui') return 'Terkunci (Judul Disetujui)';
  if (reason === 'manual') return 'Terkunci';
  return 'Terkunci';
}


