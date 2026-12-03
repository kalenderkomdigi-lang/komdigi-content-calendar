'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import * as XLSX from 'xlsx';
import Sidebar from '@/components/Sidebar';
import ContentPlanModal, {
  FORMAT_OPTIONS,
  PILLAR_OPTIONS,
  PLATFORM_OPTIONS,
  PROGRESS_OPTIONS,
} from '@/components/ContentPlanModal';
import { apiFetch, getToken, ContentPlan, ContentPlanPayload, getAbsoluteUrl } from '@/utils/api';
import { exportMonthlyPlansToExcel, exportMonthlyPlansToPDF } from '@/utils/exportUtils';
import {
  Plus,
  Search,
  FileSpreadsheet,
  FileText,
  Upload,
  Edit3,
  Trash2,
  ExternalLink,
  Copy,
  Check,
  Calendar,
  Clock,
  CheckCircle2,
  Filter,
  Eye,
  X,
  Info,
  Table2,
  Sparkles,
} from 'lucide-react';

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const INDO_MONTH_MAP: Record<string, number> = {
  januari: 1, jan: 1,
  februari: 2, feb: 2, pebruari: 2,
  maret: 3, mar: 3,
  april: 4, apr: 4,
  mei: 5,
  juni: 6, jun: 6,
  juli: 7, jul: 7,
  agustus: 8, agu: 8, ags: 8, aug: 8,
  september: 9, sep: 9,
  oktober: 10, okt: 10, oct: 10,
  november: 11, nov: 11, novemver: 11, novober: 11,
  desember: 12, des: 12, dec: 12,
};

function parseExcelDateCell(raw: unknown, fallbackMonth: number, fallbackYear: number): string | null {
  if (raw === null || raw === undefined) return null;
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const str = String(raw).trim();
  if (!str) return null;

  // ISO format like 2026-11-01T15:59:35.000Z
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  // Match pattern like "Selasa, 3 Nov", "Rabu 18 Nov", "Senin, 16 Februari 2026"
  const parts = str.toLowerCase().replace(/,/g, ' ').split(/\s+/).filter(Boolean);
  let day = 0;
  let month = fallbackMonth;
  let year = fallbackYear;

  for (const token of parts) {
    if (/^\d{1,2}$/.test(token)) {
      const n = parseInt(token, 10);
      if (n >= 1 && n <= 31 && day === 0) day = n;
    } else if (/^\d{4}$/.test(token)) {
      year = parseInt(token, 10);
    } else if (INDO_MONTH_MAP[token]) {
      month = INDO_MONTH_MAP[token];
    }
  }

  if (day > 0 && month >= 1 && month <= 12) {
    // Clamp day to max days in month
    const maxDays = new Date(year, month, 0).getDate();
    const safeDay = Math.min(day, maxDays);
    return `${year}-${String(month).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
  }

  return null;
}

const PROGRESS_BADGE: Record<string, string> = {
  Draft: 'bg-slate-100 text-slate-700 border-slate-300',
  Editing: 'bg-amber-50 text-amber-800 border-amber-300',
  Review: 'bg-indigo-50 text-indigo-700 border-indigo-300',
  Scheduled: 'bg-sky-50 text-sky-800 border-sky-300',
  Uploaded: 'bg-emerald-50 text-emerald-800 border-emerald-300',
};

export default function PlannerPage() {
  const router = useRouter();
  const now = new Date();

  // Filter States
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1); // 0 = Semua Bulan
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [filterProgress, setFilterProgress] = useState('Semua');
  const [filterFormat, setFilterFormat] = useState('Semua');
  const [filterPillar, setFilterPillar] = useState('Semua');
  const [filterPlatform, setFilterPlatform] = useState('Semua');
  const [searchQuery, setSearchQuery] = useState('');

  // Data States
  const [plans, setPlans] = useState<ContentPlan[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; type: 'success' | 'error' | 'info' }>({ text: '', type: 'info' });

  // Modal States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<ContentPlan | null>(null);
  const [viewingPlan, setViewingPlan] = useState<ContentPlan | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  // Excel Importer States
  const [importing, setImporting] = useState(false);

  const showFeedback = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    setFeedback({ text, type });
    setTimeout(() => setFeedback({ text: '', type: 'info' }), 4500);
  };

  const fetchPlans = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedMonth > 0) params.set('month', String(selectedMonth));
      params.set('year', String(selectedYear));
      if (filterProgress !== 'Semua') params.set('progress', filterProgress);
      if (filterFormat !== 'Semua') params.set('format', filterFormat);
      if (filterPillar !== 'Semua') params.set('pillar', filterPillar);
      if (filterPlatform !== 'Semua') params.set('platform', filterPlatform);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());

      const data = await apiFetch<ContentPlan[]>(`/api/plans?${params.toString()}`);
      setPlans(data || []);
    } catch (err: unknown) {
      showFeedback(err instanceof Error ? err.message : 'Gagal memuat jadwal konten', 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedMonth, selectedYear, filterProgress, filterFormat, filterPillar, filterPlatform, searchQuery]);

  useEffect(() => {
    if (!getToken()) {
      router.push('/login');
    } else {
      fetchPlans();
    }
  }, [router, fetchPlans]);

  const handleInlineProgress = async (planId: number, newProgress: string) => {
    try {
      setPlans((prev) => prev.map((p) => (p.id === planId ? { ...p, progress: newProgress } : p)));
      await apiFetch(`/api/plans/${planId}/progress`, {
        method: 'PATCH',
        body: JSON.stringify({ progress: newProgress }),
      });
      showFeedback(`Status diperbarui ke "${newProgress}"`, 'success');
    } catch (err: unknown) {
      showFeedback(err instanceof Error ? err.message : 'Gagal update status', 'error');
      fetchPlans();
    }
  };

  const handleDeletePlan = async (planId: number) => {
    if (!confirm('Hapus jadwal konten ini dari kalender?')) return;
    try {
      await apiFetch(`/api/plans/${planId}`, { method: 'DELETE' });
      setPlans((prev) => prev.filter((p) => p.id !== planId));
      showFeedback('Jadwal konten berhasil dihapus.', 'success');
    } catch (err: unknown) {
      showFeedback(err instanceof Error ? err.message : 'Gagal menghapus jadwal', 'error');
    }
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { cellDates: true });
      const parsedPlans: ContentPlanPayload[] = [];

      for (const sheetName of wb.SheetNames) {
        const lowerSheet = sheetName.toLowerCase();
        // Guess default month from sheet name if possible
        let sheetMonth = selectedMonth > 0 ? selectedMonth : now.getMonth() + 1;
        for (const [mKey, mVal] of Object.entries(INDO_MONTH_MAP)) {
          if (lowerSheet.includes(mKey)) {
            sheetMonth = mVal;
            break;
          }
        }

        const ws = wb.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
        const hdrIdx = rows.findIndex((r) =>
          r.some((c) => String(c).includes('Hari / Tgl') || String(c).trim() === 'Concept')
        );
        if (hdrIdx === -1) continue;

        const hdr = rows[hdrIdx].map((h) => String(h).trim());
        const idx = {
          tgl: hdr.indexOf('Hari / Tgl'),
          jam: hdr.indexOf('Jam'),
          fmt: hdr.indexOf('Format'),
          pil: hdr.indexOf('Content Pillar'),
          plat: hdr.indexOf('Platform'),
          conc: hdr.indexOf('Concept'),
          cap: hdr.indexOf('Caption'),
          ref: hdr.indexOf('Reference'),
          prog: hdr.indexOf('Progress'),
          goal: hdr.indexOf('Goal'),
          notes: hdr.indexOf('Notes'),
        };

        let lastDateStr: string | null = null;

        for (let i = hdrIdx + 1; i < rows.length; i++) {
          const r = rows[i];
          const conceptVal = idx.conc >= 0 ? String(r[idx.conc] || '').trim() : '';
          if (!conceptVal) continue; // skip empty template rows

          const rawDate = idx.tgl >= 0 ? r[idx.tgl] : '';
          let dateStr = parseExcelDateCell(rawDate, sheetMonth, selectedYear);
          if (dateStr) {
            lastDateStr = dateStr;
          } else {
            dateStr = lastDateStr;
          }
          if (!dateStr) continue;

          const rawProg = idx.prog >= 0 ? String(r[idx.prog] || '').trim() : '';
          const rawFormat = idx.fmt >= 0 ? String(r[idx.fmt] || '').trim() : '';
          const rawPillar = idx.pil >= 0 ? String(r[idx.pil] || '').trim() : '';
          const rawPlat = idx.plat >= 0 ? String(r[idx.plat] || '').trim() : '';

          parsedPlans.push({
            publish_date: dateStr,
            publish_time: idx.jam >= 0 ? String(r[idx.jam] || '').trim() : '',
            format: rawFormat || 'Feeds',
            content_pillar: rawPillar === 'Education' ? 'Education/Information' : rawPillar === 'Konten' ? 'Konten Nasional' : rawPillar,
            platform: rawPlat || 'All Sosmed',
            concept: conceptVal,
            caption: idx.cap >= 0 ? String(r[idx.cap] || '').trim() : '',
            reference: idx.ref >= 0 ? String(r[idx.ref] || '').trim() : '',
            progress: rawProg || 'Draft',
            goal: idx.goal >= 0 ? String(r[idx.goal] || '').trim() : '',
            notes: idx.notes >= 0 ? `${String(r[idx.notes] || '').trim()}${sheetName ? ` [Sheet: ${sheetName}]` : ''}`.trim() : `[Sheet: ${sheetName}]`,
          });
        }
      }

      if (parsedPlans.length === 0) {
        showFeedback('Tidak ditemukan baris jadwal konten yang terisi Concept di file Excel tersebut.', 'error');
        return;
      }

      const res = await apiFetch<{ message: string; imported_count: number }>('/api/plans/import', {
        method: 'POST',
        body: JSON.stringify({ plans: parsedPlans }),
      });

      showFeedback(res.message, 'success');
      fetchPlans();
    } catch (err: unknown) {
      showFeedback('Gagal membaca/impor file Excel: ' + (err instanceof Error ? err.message : ''), 'error');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const formatIndoDate = (dateStr: string) => {
    try {
      const [y, m, d] = dateStr.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      return dt.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  };

  const periodLabel = selectedMonth === 0 ? `Tahun ${selectedYear}` : `${MONTH_NAMES[selectedMonth - 1]} ${selectedYear}`;

  const totalCount = plans.length;
  const uploadedCount = plans.filter((p) => p.progress === 'Uploaded').length;
  const scheduledCount = plans.filter((p) => p.progress === 'Scheduled').length;
  const inProgressCount = plans.filter((p) => ['Draft', 'Editing', 'Review'].includes(p.progress)).length;

  return (
    <div className="flex flex-col md:flex-row h-screen overflow-hidden pt-16 md:pt-0 bg-[#F8FAFC]">
      <Sidebar />

      <main className="flex-1 flex flex-col p-4 md:p-8 overflow-y-auto bg-[#F8FAFC] space-y-5">
        {/* Feedback Toast */}
        {feedback.text && (
          <div
            className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-xl text-xs font-bold shadow-xl border flex items-center space-x-2 animate-slideIn ${
              feedback.type === 'error'
                ? 'bg-rose-900 text-rose-100 border-rose-700'
                : 'bg-[#0B2545] text-amber-300 border-amber-500/40'
            }`}
          >
            <Info className="h-4 w-4 text-amber-400 shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Header */}
        <header className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-5 border-b border-slate-200/80">
          <div>
            <div className="inline-flex items-center space-x-2 px-2.5 py-0.5 rounded-full bg-white border border-slate-200/90 shadow-2xs mb-1.5">
              <Image src="/komdigi-icon.png" alt="Komdigi" width={14} height={14} className="object-contain" />
              <span className="text-[10px] font-black text-[#0B2545] tracking-wider uppercase font-display">KOMDIGI RI</span>
              <span className="text-[9px] text-slate-300 font-bold">•</span>
              <span className="text-[9.5px] text-slate-600 font-semibold">Tabel Editorial Planner</span>
            </div>
            <h1 className="text-xl md:text-2xl font-display font-extrabold text-[#0B2545] tracking-tight flex items-center space-x-2">
              <Table2 className="h-6 w-6 text-amber-500" />
              <span>Tabel Jadwal & Progres Konten</span>
            </h1>
            <p className="text-xs md:text-sm text-slate-500 font-medium mt-0.5">
              Pengganti langsung spreadsheet Kalender Konten: kelola jadwal, format, pilar, platform, caption, referensi, progres, dan target publikasi terpusat.
            </p>
          </div>

          {/* Primary Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <label className="px-3.5 py-2.5 bg-white hover:bg-slate-50 text-[#0B2545] border border-slate-300 rounded-xl text-xs font-bold transition shadow-2xs flex items-center space-x-1.5 cursor-pointer">
              <Upload className="h-3.5 w-3.5 text-indigo-600" />
              <span>{importing ? 'Mengimpor...' : 'Impor Excel (.xlsx)'}</span>
              <input type="file" accept=".xlsx,.xls" onChange={handleImportExcel} disabled={importing} className="hidden" />
            </label>

            <button
              onClick={() => exportMonthlyPlansToExcel(periodLabel, plans)}
              disabled={plans.length === 0}
              className="px-3.5 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 disabled:opacity-40 cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
              <span>Ekspor Excel</span>
            </button>

            <button
              onClick={() => exportMonthlyPlansToPDF(periodLabel, plans)}
              disabled={plans.length === 0}
              className="px-3.5 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 disabled:opacity-40 cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5 text-rose-600" />
              <span>Ekspor PDF</span>
            </button>

            <button
              onClick={() => {
                setEditingPlan(null);
                setIsModalOpen(true);
              }}
              className="px-4 py-2.5 bg-[#0B2545] hover:bg-[#081C35] text-white rounded-xl text-xs font-bold transition shadow-sm border-b-2 border-amber-500 flex items-center space-x-1.5 cursor-pointer"
            >
              <Plus className="h-4 w-4 text-amber-400" />
              <span>Tambah Jadwal Konten</span>
            </button>
          </div>
        </header>

        {/* KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Total Konten ({periodLabel})</span>
            <p className="text-2xl font-display font-black text-[#0B2545] mt-1">{totalCount}</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-amber-200/90 shadow-2xs">
            <span className="text-[10px] font-extrabold text-amber-700 uppercase tracking-wider">Draft / Editing / Review</span>
            <p className="text-2xl font-display font-black text-amber-600 mt-1">{inProgressCount}</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-sky-200/90 shadow-2xs">
            <span className="text-[10px] font-extrabold text-sky-700 uppercase tracking-wider">Scheduled (Siap Tayang)</span>
            <p className="text-2xl font-display font-black text-sky-600 mt-1">{scheduledCount}</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-emerald-200/90 shadow-2xs">
            <span className="text-[10px] font-extrabold text-emerald-700 uppercase tracking-wider">Uploaded (Sudah Tayang)</span>
            <p className="text-2xl font-display font-black text-emerald-600 mt-1">{uploadedCount}</p>
          </div>
        </section>

        {/* Filters Bar */}
        <section className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-3">
          <div className="flex items-center space-x-1.5 text-xs font-extrabold text-[#0B2545] uppercase tracking-wider">
            <Filter className="h-3.5 w-3.5 text-amber-500" />
            <span>Filter & Pencarian Jadwal</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5">
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-[#0B2545]"
            >
              <option value={0}>Semua Bulan</option>
              {MONTH_NAMES.map((m, i) => (
                <option key={m} value={i + 1}>{m}</option>
              ))}
            </select>

            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-[#0B2545]"
            >
              {[2025, 2026, 2027].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>

            <select
              value={filterProgress}
              onChange={(e) => setFilterProgress(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#0B2545]"
            >
              <option value="Semua">Semua Progress</option>
              {PROGRESS_OPTIONS.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>

            <select
              value={filterFormat}
              onChange={(e) => setFilterFormat(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#0B2545]"
            >
              <option value="Semua">Semua Format</option>
              {FORMAT_OPTIONS.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>

            <select
              value={filterPillar}
              onChange={(e) => setFilterPillar(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#0B2545]"
            >
              <option value="Semua">Semua Pilar</option>
              {PILLAR_OPTIONS.map((pil) => (
                <option key={pil} value={pil}>{pil}</option>
              ))}
            </select>

            <select
              value={filterPlatform}
              onChange={(e) => setFilterPlatform(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#0B2545]"
            >
              <option value="Semua">Semua Platform</option>
              {PLATFORM_OPTIONS.map((plat) => (
                <option key={plat} value={plat}>{plat}</option>
              ))}
            </select>

            <div className="relative col-span-2 sm:col-span-1">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari konsep..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 pl-8 pr-3 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#0B2545]"
              />
            </div>
          </div>
        </section>

        {/* Main Editorial Table */}
        <section className="flex-1 bg-white border border-slate-200/90 rounded-2xl shadow-xs overflow-hidden flex flex-col">
          {loading ? (
            <div className="flex-1 flex flex-col items-center justify-center p-12 space-y-3">
              <div className="h-8 w-8 rounded-full border-3 border-amber-500 border-t-[#0B2545] animate-spin"></div>
              <span className="text-xs font-bold text-slate-500">Memuat Tabel Kalender Konten...</span>
            </div>
          ) : plans.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-3">
              <div className="h-12 w-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-[#0B2545]">
                <Calendar className="h-6 w-6" />
              </div>
              <h4 className="font-display font-extrabold text-sm text-[#0B2545]">
                Belum Ada Jadwal Konten pada {periodLabel}
              </h4>
              <p className="text-xs text-slate-500 max-w-md leading-relaxed">
                Anda dapat menambahkan jadwal baru secara manual, mengimpor langsung file <strong>Kalender Konten 2026.xlsx</strong>, atau menjadwalkan ide hasil AI dari halaman Kalender Konten.
              </p>
              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  onClick={() => {
                    setEditingPlan(null);
                    setIsModalOpen(true);
                  }}
                  className="px-4 py-2 bg-[#0B2545] text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 text-amber-400" />
                  <span>Buat Jadwal Baru</span>
                </button>
                <button
                  onClick={() => router.push('/calendar')}
                  className="px-4 py-2 bg-amber-50 text-[#0B2545] border border-amber-300 rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                  <span>Generate Ide dengan AI</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto flex-1">
              <table className="w-full text-left border-collapse min-w-[1100px]">
                <thead className="bg-[#0B2545] text-white text-[10.5px] font-display uppercase tracking-wider sticky top-0 z-10">
                  <tr>
                    <th className="py-3 px-3 text-center w-10">No</th>
                    <th className="py-3 px-3 w-36">Hari / Tgl & Jam</th>
                    <th className="py-3 px-3 w-28">Format</th>
                    <th className="py-3 px-3 w-36">Content Pillar</th>
                    <th className="py-3 px-3 w-28">Platform</th>
                    <th className="py-3 px-3 min-w-[230px]">Concept</th>
                    <th className="py-3 px-3 w-48">Caption</th>
                    <th className="py-3 px-3 w-28">Reference</th>
                    <th className="py-3 px-3 w-32">Progress</th>
                    <th className="py-3 px-3 w-44">Goal & Notes</th>
                    <th className="py-3 px-3 text-center w-24">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {plans.map((plan, idx) => (
                    <tr key={plan.id} className="hover:bg-slate-50/90 transition align-top">
                      <td className="py-3 px-3 text-center font-bold text-slate-500">{idx + 1}</td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-[#0B2545]">{formatIndoDate(plan.publish_date)}</div>
                        {plan.publish_time && (
                          <div className="text-[10.5px] text-slate-500 flex items-center space-x-1 mt-0.5">
                            <Clock className="h-3 w-3 text-amber-500" />
                            <span>{plan.publish_time} WITA</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-800 font-bold text-[10.5px]">
                          {plan.format || '-'}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="inline-block px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-blue-800 font-semibold text-[10.5px]">
                          {plan.content_pillar || '-'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-[11px] font-semibold text-slate-700">
                        {plan.platform || 'All Sosmed'}
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-slate-800 leading-relaxed line-clamp-3">
                          {plan.concept}
                        </p>
                        {plan.script_detail && (
                          <button
                            onClick={() => setViewingPlan(plan)}
                            className="mt-1 text-[10px] font-bold text-indigo-600 hover:underline flex items-center space-x-1 cursor-pointer"
                          >
                            <Eye className="h-3 w-3" />
                            <span>Lihat Naskah/Slide</span>
                          </button>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {plan.caption ? (
                          <div className="space-y-1">
                            <p className="text-[11px] text-slate-600 line-clamp-3 leading-snug">
                              {plan.caption}
                            </p>
                            <button
                              onClick={() => {
                                navigator.clipboard.writeText(plan.caption);
                                setCopiedId(plan.id);
                                setTimeout(() => setCopiedId(null), 1500);
                              }}
                              className="text-[10px] font-bold text-[#0B2545] hover:underline flex items-center space-x-1 cursor-pointer"
                            >
                              {copiedId === plan.id ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-600" />
                                  <span className="text-emerald-600">Tersalin</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  <span>Salin</span>
                                </>
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-[10.5px] text-slate-400 italic">Belum ada caption</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {plan.reference ? (
                          /^https?:\/\//i.test(plan.reference) ? (
                            <a
                              href={getAbsoluteUrl(plan.reference)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center space-x-1 text-[10.5px] font-bold text-teal-700 hover:underline bg-teal-50 px-2 py-1 rounded-md border border-teal-200"
                            >
                              <span>Buka Link</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            <span className="text-[10.5px] text-slate-600 line-clamp-2">{plan.reference}</span>
                          )
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <select
                          value={plan.progress || 'Draft'}
                          onChange={(e) => handleInlineProgress(plan.id, e.target.value)}
                          className={`text-[10.5px] font-extrabold px-2 py-1 rounded-lg border cursor-pointer focus:outline-none ${
                            PROGRESS_BADGE[plan.progress] || PROGRESS_BADGE.Draft
                          }`}
                        >
                          {PROGRESS_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-3 text-[11px] text-slate-600 space-y-1">
                        {plan.goal && (
                          <div>
                            <span className="font-bold text-rose-700">Goal: </span>
                            <span>{plan.goal}</span>
                          </div>
                        )}
                        {plan.notes && (
                          <div>
                            <span className="font-bold text-slate-700">Notes: </span>
                            <span>{plan.notes}</span>
                          </div>
                        )}
                        {!plan.goal && !plan.notes && <span className="text-slate-400">-</span>}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center justify-center space-x-1">
                          <button
                            onClick={() => setViewingPlan(plan)}
                            className="p-1.5 text-slate-500 hover:text-[#0B2545] hover:bg-slate-100 rounded-lg transition cursor-pointer"
                            title="Lihat Detail Lengkap"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              setEditingPlan(plan);
                              setIsModalOpen(true);
                            }}
                            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                            title="Edit Jadwal"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeletePlan(plan.id)}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                            title="Hapus Jadwal"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Create / Edit Modal */}
        <ContentPlanModal
          isOpen={isModalOpen}
          onClose={() => {
            setIsModalOpen(false);
            setEditingPlan(null);
          }}
          editingPlan={editingPlan}
          onSaved={(_saved, isEdit) => {
            showFeedback(isEdit ? 'Jadwal konten diperbarui!' : 'Jadwal konten berhasil ditambahkan!', 'success');
            fetchPlans();
          }}
        />

        {/* Detail Viewer Modal (Concept, Script/Slide, Caption) */}
        {viewingPlan && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
              <div className="p-4 bg-[#0B2545] text-white flex items-center justify-between border-b border-amber-500/30">
                <div>
                  <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">
                    {formatIndoDate(viewingPlan.publish_date)} {viewingPlan.publish_time ? `• ${viewingPlan.publish_time}` : ''} • {viewingPlan.format}
                  </span>
                  <h3 className="font-display font-extrabold text-sm mt-0.5">Detail Rencana Konten</h3>
                </div>
                <button
                  onClick={() => setViewingPlan(null)}
                  className="p-1.5 hover:bg-white/10 rounded-lg text-slate-300 cursor-pointer"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
                <div>
                  <span className="font-extrabold text-[#0B2545] uppercase tracking-wider block mb-1">Concept</span>
                  <p className="p-3 bg-slate-50 rounded-xl border border-slate-200 font-semibold text-slate-800 whitespace-pre-wrap">
                    {viewingPlan.concept}
                  </p>
                </div>
                {viewingPlan.script_detail && (
                  <div>
                    <span className="font-extrabold text-indigo-800 uppercase tracking-wider block mb-1">Naskah Slide / Storyboard</span>
                    <pre className="p-3 bg-indigo-50/50 rounded-xl border border-indigo-200 font-sans text-slate-800 whitespace-pre-wrap leading-relaxed">
                      {viewingPlan.script_detail}
                    </pre>
                  </div>
                )}
                {viewingPlan.caption && (
                  <div>
                    <span className="font-extrabold text-[#0B2545] uppercase tracking-wider block mb-1">Caption</span>
                    <pre className="p-3 bg-slate-50 rounded-xl border border-slate-200 font-sans text-slate-800 whitespace-pre-wrap leading-relaxed">
                      {viewingPlan.caption}
                    </pre>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                  <div><span className="font-bold text-slate-500">Pilar:</span> {viewingPlan.content_pillar || '-'}</div>
                  <div><span className="font-bold text-slate-500">Platform:</span> {viewingPlan.platform || '-'}</div>
                  <div><span className="font-bold text-slate-500">Progress:</span> {viewingPlan.progress}</div>
                  <div><span className="font-bold text-slate-500">Goal:</span> {viewingPlan.goal || '-'}</div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
