import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import * as api from '../src/services/api';
import { Dashboard } from '../src/features/brief/Dashboard';
import { ImportManager } from '../src/features/import/ImportManager';
import { WatchlistManager } from '../src/features/watchlist/WatchlistManager';

jest.mock('../src/services/api');
const mocked = jest.mocked(api);
const stock = { symbol: 'TEST', name: 'Test Ltd', sector: 'Testing' }; // invented fixture
const empty = { ...stock, direction: 'up' as const, closeText: '₹103.00', dayChangeText: '+3.00%', volumeRatioText: '1.2',
  previous20HighText: '₹110.00', previous20LowText: '₹90.00', flags: [], status: 'OK' as const, sentence: 'Sentence.' };

test('renders cards and flags', async () => {
  mocked.getBrief.mockResolvedValue({ date: '2026-01-21', dateText: '21 Jan 2026', total: 1, up: 1, down: 0,
    cards: [{ ...empty, flags: [
      { type: 'LARGE_MOVE', level: 'CRITICAL', label: 'Large move' },
      { type: 'VOLUME_SPIKE', level: 'CAUTION', label: 'Volume spike' },
      { type: 'NEW_20D_HIGH', level: 'INFO', label: 'New 20-day high' },
    ] }] });
  render(<Dashboard />);
  expect(await screen.findByText('Large move')).toBeInTheDocument();
  expect(screen.getByText('Critical')).toBeInTheDocument();
  expect(screen.getByText('Volume spike')).toBeInTheDocument();
  expect(screen.getByText('Caution')).toBeInTheDocument();
  expect(screen.getByText('New 20-day high')).toBeInTheDocument();
  expect(screen.getByText('Info')).toBeInTheDocument();
  expect(screen.getByText('Latest session')).toBeInTheDocument();
  expect(screen.getByText('21 Jan 2026', { selector: 'strong' })).toBeInTheDocument();
  expect(screen.getByText('₹103.00')).toBeInTheDocument();
  expect(screen.getByText('+3.00%')).toBeInTheDocument();
  expect(screen.getByText('1.2× avg')).toBeInTheDocument();
  expect(screen.getByText('₹90.00')).toBeInTheDocument();
  expect(screen.getByText('₹110.00')).toBeInTheDocument();
});
test('shows insufficient history', async () => {
  mocked.getBrief.mockResolvedValue({ date: '2026-01-21', dateText: '21 Jan 2026', total: 1, up: 0, down: 0,
    cards: [{ ...empty, status: 'NOT_ENOUGH_HISTORY', sentence: 'Not enough history.' }] });
  render(<Dashboard />);
  expect(await screen.findByText('Not enough history.')).toBeInTheDocument();
  expect(screen.queryByText('Volume ratio')).not.toBeInTheDocument();
});
test('explains how to import data when the database has no prices', async () => {
  mocked.getBrief.mockRejectedValue(new Error('No price data for that date'));
  render(<Dashboard />);
  expect(await screen.findByText('No imported price data yet')).toBeInTheDocument();
  expect(screen.getByText(/data\/raw\/stocks\.csv/)).toBeInTheDocument();
});
test('uploads a CSV and displays the importer summary', async () => {
  mocked.uploadPrices.mockResolvedValue({ total_rows: 24, imported: 20, already_present: 1, duplicates_skipped: 1, invalid_skipped: 1, conflicts_skipped: 1 });
  mocked.getBrief.mockResolvedValue({ date: '2026-01-21', dateText: '21 Jan 2026', total: 1, up: 1, down: 0,
    cards: [{ ...empty, flags: [
      { type: 'NOTABLE_MOVE', level: 'CAUTION', label: 'Notable move' },
      { type: 'VOLUME_SPIKE', level: 'CAUTION', label: 'Volume spike' },
      { type: 'NEW_20D_HIGH', level: 'INFO', label: 'New 20-day high' },
    ] }] });
  render(<ImportManager />);
  const file = new File(['header,row'], 'prices.csv', { type: 'text/csv' });
  fireEvent.change(screen.getByLabelText('Choose a CSV or Excel file'), { target: { files: [file] } });
  fireEvent.click(screen.getByRole('button', { name: /Import price data/ }));
  expect(await screen.findByText('Import finished')).toBeInTheDocument();
  expect(await screen.findByText('BACKEND CALCULATIONS')).toBeInTheDocument();
  expect(screen.getByText(/Latest session · 21 Jan 2026/)).toBeInTheDocument();
  expect(screen.getByText('₹103.00')).toBeInTheDocument();
  expect(screen.getByText('1.2× avg')).toBeInTheDocument();
  expect(screen.getByText('Notable move')).toBeInTheDocument();
  expect(screen.getByText('Volume spike')).toBeInTheDocument();
  expect(screen.getByText('New 20-day high')).toBeInTheDocument();
  expect(mocked.getBrief).toHaveBeenCalled();
  expect(screen.getByText('20')).toBeInTheDocument();
  expect(mocked.uploadPrices).toHaveBeenCalledWith(file);
});
test('rejects unsupported upload file extensions', async () => {
  render(<ImportManager />);
  const file = new File(['not a spreadsheet'], 'prices.xls');
  fireEvent.change(screen.getByLabelText('Choose a CSV or Excel file'), { target: { files: [file] } });
  expect(await screen.findByRole('alert')).toHaveTextContent('Choose a CSV (.csv) or Excel workbook (.xlsx) file.');
  expect(screen.getByRole('button', { name: /Import price data/ })).toBeDisabled();
});
test('adds then removes a stock', async () => {
  mocked.getInstruments.mockResolvedValue([stock]);
  mocked.getWatchlist.mockResolvedValueOnce([]).mockResolvedValueOnce([stock]).mockResolvedValueOnce([]);
  render(<WatchlistManager />);
  await screen.findByText('No stocks yet.');
  fireEvent.click(screen.getByRole('button', { name: 'Add TEST' }));
  expect(await screen.findByText('TEST added')).toBeInTheDocument();
  expect(mocked.addStock).toHaveBeenCalledWith('TEST');
  fireEvent.click(screen.getByRole('button', { name: 'Remove TEST' }));
  expect(await screen.findByText('TEST removed')).toBeInTheDocument();
  expect(mocked.removeStock).toHaveBeenCalledWith('TEST');
});
