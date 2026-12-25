'use client';
import { useRef, useState, type DragEvent, type FormEvent } from 'react';
import Link from 'next/link';
import { BriefCard } from '../../components/BriefCard';
import { getBrief, uploadPrices } from '../../services/api';
import type { Brief, ImportSummary } from '../../types';

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const supported = (file: File) => /\.(csv|xlsx)$/i.test(file.name);
const sizeText = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

export function ImportManager() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [summary, setSummary] = useState<ImportSummary>();
  const [importedFileName, setImportedFileName] = useState('');
  const [calculatedBrief, setCalculatedBrief] = useState<Brief>();
  const [calculationError, setCalculationError] = useState('');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [dragging, setDragging] = useState(false);

  function choose(candidate?: File) {
    setSummary(undefined);
    setCalculatedBrief(undefined);
    setCalculationError('');
    setError('');
    if (!candidate) return;
    if (!supported(candidate)) {
      setFile(undefined);
      setError('Choose a CSV (.csv) or Excel workbook (.xlsx) file.');
      return;
    }
    if (candidate.size > MAX_FILE_SIZE) {
      setFile(undefined);
      setError('This file is larger than 10 MB. Choose a smaller file.');
      return;
    }
    setFile(candidate);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    choose(event.dataTransfer.files[0]);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || uploading) return;
    setUploading(true);
    setError('');
    setSummary(undefined);
    setCalculatedBrief(undefined);
    setCalculationError('');
    try {
      const selectedFile = file;
      const result = await uploadPrices(selectedFile);
      setSummary(result);
      setImportedFileName(selectedFile.name);
      setFile(undefined);
      if (inputRef.current) inputRef.current.value = '';
      setCalculating(true);
      try {
        // The API runs the 20-session calculations and produces flags; the UI only renders its response.
        setCalculatedBrief(await getBrief());
      } catch (reason) {
        setCalculationError(reason instanceof Error ? reason.message : 'Import succeeded, but the latest brief could not be calculated.');
      } finally {
        setCalculating(false);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The file could not be imported. Please try again.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="import-page">
      <section className="import-intro">
        <p className="eyebrow"><span className="live-dot" /> DATA MANAGEMENT</p>
        <h1>Import market data</h1>
        <p>Upload your daily prices and we’ll validate the file, calculate market signals, and refresh the dashboard with your data.</p>
      </section>

      <div className="import-layout">
        <form className="import-panel" onSubmit={submit}>
          <div className="import-panel-heading"><span className="upload-symbol" aria-hidden="true">↑</span><div><h2>Upload a price file</h2><p>Choose a CSV or Excel workbook from your device.</p></div></div>
          <div
            className={`drop-zone ${dragging ? 'drop-zone-active' : ''} ${file ? 'drop-zone-selected' : ''}`}
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
          >
            <input ref={inputRef} className="file-input" type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" aria-label="Choose a CSV or Excel file" onChange={(event) => choose(event.target.files?.[0])} />
            {file ? (
              <>
                <span className="file-icon" aria-hidden="true">▤</span>
                <strong className="selected-file-name">{file.name}</strong>
                <span className="file-meta">{sizeText(file.size)} · Ready to import</span>
                <button className="choose-another" type="button" onClick={() => inputRef.current?.click()}>Choose a different file</button>
              </>
            ) : (
              <>
                <span className="cloud-icon" aria-hidden="true">↥</span>
                <strong>Drop your file here</strong>
                <span className="drop-caption">or <button type="button" className="browse-button" onClick={() => inputRef.current?.click()}>browse files</button> on your computer</span>
                <span className="file-meta">CSV or XLSX · Maximum file size 10 MB</span>
              </>
            )}
          </div>

          {error && <div className="import-error" role="alert"><span aria-hidden="true">!</span>{error}</div>}
          <button className="upload-button" type="submit" disabled={!file || uploading}>{uploading ? <><span className="button-spinner" /> Importing and validating…</> : 'Import price data'}<span aria-hidden="true">→</span></button>
          <p className="privacy-note"><span aria-hidden="true">♢</span> Your file is processed securely and removed after import.</p>

          {summary && (
            <section className="import-result" role="status" aria-live="polite">
                <div className="result-heading"><span className="result-check">✓</span><div><h3>Import finished</h3><p>{summary.total_rows} rows checked in {importedFileName || 'your file'}.</p></div></div>
              <div className="result-grid">
                <div><strong>{summary.imported}</strong><span>New price rows</span></div>
                <div><strong>{summary.already_present}</strong><span>Already imported</span></div>
                <div><strong>{summary.duplicates_skipped}</strong><span>Duplicates skipped</span></div>
                <div><strong>{summary.invalid_skipped + summary.conflicts_skipped}</strong><span>Invalid or conflicting</span></div>
              </div>
              {calculating && <p className="calculation-status" role="status"><span className="button-spinner calculation-spinner" /> Backend is calculating the latest session and its 20-day signals…</p>}
              {calculationError && <p className="calculation-error" role="alert">Import completed, but the brief could not be loaded: {calculationError}</p>}
              {calculatedBrief && (
                <section className="calculated-results" aria-label="Backend-calculated market brief">
                  <div className="calculated-heading"><div><p className="eyebrow">BACKEND CALCULATIONS</p><h3>Latest session · {calculatedBrief.dateText}</h3></div><span>{calculatedBrief.total} stocks</span></div>
                  <p className="calculated-caption">Previous 20 trading sessions exclude this date. Every value and flag below comes from the backend.</p>
                  <div className="stock-grid">{calculatedBrief.cards.map((card) => <BriefCard key={card.symbol} card={card} />)}</div>
                  <Link href="/" className="view-dashboard-link">Open full dashboard <span aria-hidden="true">↗</span></Link>
                </section>
              )}
              {!calculatedBrief && <Link href="/" className="view-dashboard-link">View dashboard <span aria-hidden="true">↗</span></Link>}
            </section>
          )}
        </form>

        <aside className="import-guide">
          <p className="eyebrow">FILE GUIDE</p>
          <h2>What your file needs</h2>
          <p className="guide-intro">We use the same validated format for CSV and Excel.</p>
          <div className="required-columns"><span>date</span><span>symbol</span><span>name</span><span>sector</span><span>open</span><span>high</span><span>low</span><span>close</span><span>volume</span></div>
          <div className="guide-divider" />
          <ul className="guide-rules">
            <li><span>01</span><p>Include one row per symbol for each trading day.</p></li>
            <li><span>02</span><p>Use dates like <strong>2026-03-24</strong> and prices with up to 2 decimals.</p></li>
            <li><span>03</span><p>History powers daily change, 20-day range, volume ratios, and flags.</p></li>
          </ul>
          <p className="guide-footnote">Existing prices are never overwritten. Invalid rows are skipped and summarized after import.</p>
        </aside>
      </div>
    </div>
  );
}
