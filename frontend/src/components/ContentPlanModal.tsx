'use client';

import { useState, useEffect } from 'react';
import { X, Save, Calendar, Clock, Layers, Target, Share2, FileText, Link2, CheckCircle2, Flag, StickyNote } from 'lucide-react';
import { apiFetch, ContentPlan, ContentPlanPayload } from '@/utils/api';

export const FORMAT_OPTIONS = [
  'Feeds',
  'Carrousel',
  'Reels',
  'Video',
  'Poster Infografis',
  'Motion Graphic',
  'Podcast',
];

export const PILLAR_OPTIONS = [
  'Education/Information',
  'Entertainment',
  'Trend',
  'Konten Nasional',
];

export const PLATFORM_OPTIONS = [
  'All Sosmed',
  'Instagram/Facebook',
  'Instagram',
  'TikTok',
  'YouTube',
];

export const PROGRESS_OPTIONS = [
  'Draft',
  'Editing',
  'Review',
  'Scheduled',
  'Uploaded',
];

interface ContentPlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (saved: ContentPlan, isEdit: boolean) => void;
  editingPlan?: ContentPlan | null;
  initialData?: Partial<ContentPlanPayload>;
}

export default function ContentPlanModal({
  isOpen,
  onClose,
  onSaved,
  editingPlan,
  initialData,
}: ContentPlanModalProps) {
  const todayStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  const [publishDate, setPublishDate] = useState(todayStr);
  const [publishTime, setPublishTime] = useState('');
  const [format, setFormat] = useState('Carrousel');
  const [contentPillar, setContentPillar] = useState('Education/Information');
  const [platform, setPlatform] = useState('All Sosmed');
  const [concept, setConcept] = useState('');
  const [scriptDetail, setScriptDetail] = useState('');
  const [caption, setCaption] = useState('');
  const [reference, setReference] = useState('');
  const [progress, setProgress] = useState('Draft');
  const [goal, setGoal] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (editingPlan) {
      setPublishDate(editingPlan.publish_date || todayStr);
      setPublishTime(editingPlan.publish_time || '');
      setFormat(editingPlan.format || 'Carrousel');
      setContentPillar(editingPlan.content_pillar || 'Education/Information');
      setPlatform(editingPlan.platform || 'All Sosmed');
      setConcept(editingPlan.concept || '');
      setScriptDetail(editingPlan.script_detail || '');
      setCaption(editingPlan.caption || '');
      setReference(editingPlan.reference || '');
      setProgress(editingPlan.progress || 'Draft');
      setGoal(editingPlan.goal || '');
      setNotes(editingPlan.notes || '');
    } else {
      setPublishDate(initialData?.publish_date || todayStr);
      setPublishTime(initialData?.publish_time || '');
      setFormat(initialData?.format || 'Carrousel');
      setContentPillar(initialData?.content_pillar || 'Education/Information');
      setPlatform(initialData?.platform || 'All Sosmed');
      setConcept(initialData?.concept || '');
      setScriptDetail(initialData?.script_detail || '');
      setCaption(initialData?.caption || '');
      setReference(initialData?.reference || '');
      setProgress(initialData?.progress || 'Draft');
      setGoal(initialData?.goal || '');
      setNotes(initialData?.notes || '');
    }
  }, [isOpen, editingPlan, initialData, todayStr]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!publishDate || !concept.trim()) {
      setError('Tanggal tayang dan Concept konten wajib diisi.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const payload: ContentPlanPayload = {
        publish_date: publishDate,
        publish_time: publishTime,
        format,
        content_pillar: contentPillar,
        platform,
        concept: concept.trim(),
        script_detail: scriptDetail.trim(),
        caption: caption.trim(),
        reference: reference.trim(),
        progress,
        goal: goal.trim(),
        notes: notes.trim(),
      };

      if (editingPlan) {
        const res = await apiFetch<{ data: ContentPlan }>(`/api/plans/${editingPlan.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onSaved(res.data, true);
      } else {
        const res = await apiFetch<{ data: ContentPlan }>('/api/plans', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onSaved(res.data, false);
      }
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan jadwal konten.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
      <div className="w-full max-w-3xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-5 bg-[#0B2545] text-white flex items-center justify-between border-b border-amber-500/30 shrink-0">
          <div>
            <h3 className="font-display font-extrabold text-sm md:text-base">
              {editingPlan ? 'Edit Jadwal Konten Editorial' : 'Tambah Jadwal Konten Editorial'}
            </h3>
            <p className="text-[11px] text-amber-300 font-medium mt-0.5">
              Seluruh kolom terstandarisasi sesuai kebutuhan Kalender Konten BLSDM Komdigi
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-white/10 rounded-lg text-slate-300 hover:text-white transition cursor-pointer"
            title="Tutup"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50/50">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-bold">
              {error}
            </div>
          )}

          {/* Row 1: Hari/Tgl, Jam, Progress */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="space-y-1">
              <label className="text-[11px] font-extrabold text-[#0B2545] uppercase tracking-wider flex items-center space-x-1">
                <Calendar className="h-3.5 w-3.5 text-amber-600" />
                <span>Hari / Tanggal *</span>
              </label>
              <input
                type="date"
                value={publishDate}
                onChange={(e) => setPublishDate(e.target.value)}
                required
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#0B2545]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-extrabold text-[#0B2545] uppercase tracking-wider flex items-center space-x-1">
                <Clock className="h-3.5 w-3.5 text-blue-600" />
                <span>Jam Tayang (Opsional)</span>
              </label>
              <input
                type="time"
                value={publishTime}
                onChange={(e) => setPublishTime(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#0B2545]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-extrabold text-[#0B2545] uppercase tracking-wider flex items-center space-x-1">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                <span>Progress</span>
              </label>
              <select
                value={progress}
                onChange={(e) => setProgress(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-[#0B2545]"
              >
                {PROGRESS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 2: Format, Content Pillar, Platform */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="space-y-1">
              <label className="text-[11px] font-extrabold text-[#0B2545] uppercase tracking-wider flex items-center space-x-1">
                <Layers className="h-3.5 w-3.5 text-indigo-600" />
                <span>Format</span>
              </label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#0B2545]"
              >
                {FORMAT_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
                {!FORMAT_OPTIONS.includes(format) && format && (
                  <option value={format}>{format}</option>
                )}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-extrabold text-[#0B2545] uppercase tracking-wider flex items-center space-x-1">
                <Target className="h-3.5 w-3.5 text-amber-600" />
                <span>Content Pillar</span>
              </label>
              <select
                value={contentPillar}
                onChange={(e) => setContentPillar(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#0B2545]"
              >
                {PILLAR_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
                {!PILLAR_OPTIONS.includes(contentPillar) && contentPillar && (
                  <option value={contentPillar}>{contentPillar}</option>
                )}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-extrabold text-[#0B2545] uppercase tracking-wider flex items-center space-x-1">
                <Share2 className="h-3.5 w-3.5 text-sky-600" />
                <span>Platform</span>
              </label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#0B2545]"
              >
                {PLATFORM_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
                {!PLATFORM_OPTIONS.includes(platform) && platform && (
                  <option value={platform}>{platform}</option>
                )}
              </select>
            </div>
          </div>

          {/* Concept */}
          <div className="space-y-1">
            <label className="text-[11px] font-extrabold text-[#0B2545] uppercase tracking-wider flex items-center space-x-1">
              <FileText className="h-3.5 w-3.5 text-[#0B2545]" />
              <span>Concept / Topik Konten *</span>
            </label>
            <textarea
              value={concept}
              onChange={(e) => setConcept(e.target.value)}
              rows={2}
              required
              placeholder="Contoh: Dokumentasi Sosialisasi Digital Talent Scholarship atau Kuis Interaktif Literasi Digital..."
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#0B2545]"
            />
          </div>

          {/* Script / Slide Detail (optional) */}
          <div className="space-y-1">
            <label className="text-[11px] font-extrabold text-[#0B2545] uppercase tracking-wider flex items-center justify-between">
              <span>Naskah Slide Carousel / Storyboard (Pengganti Link Google Docs)</span>
              <span className="text-[10px] font-medium text-slate-400 normal-case">Opsional — otomatis terisi dari AI</span>
            </label>
            <textarea
              value={scriptDetail}
              onChange={(e) => setScriptDetail(e.target.value)}
              rows={3}
              placeholder="Tempel atau tulis draf naskah slide / alur adegan video di sini agar tidak perlu membuka file Google Docs terpisah..."
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#0B2545]"
            />
          </div>

          {/* Caption */}
          <div className="space-y-1">
            <label className="text-[11px] font-extrabold text-[#0B2545] uppercase tracking-wider">
              Caption Siap Tayang
            </label>
            <textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              rows={3}
              placeholder="Masukkan teks caption lengkap beserta hashtag resmi instansi..."
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#0B2545]"
            />
          </div>

          {/* Reference */}
          <div className="space-y-1">
            <label className="text-[11px] font-extrabold text-[#0B2545] uppercase tracking-wider flex items-center space-x-1">
              <Link2 className="h-3.5 w-3.5 text-teal-600" />
              <span>Reference (Link TikTok / Instagram / YouTube / Docs)</span>
            </label>
            <input
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="https://..."
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#0B2545]"
            />
          </div>

          {/* Goal & Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label className="text-[11px] font-extrabold text-[#0B2545] uppercase tracking-wider flex items-center space-x-1">
                <Flag className="h-3.5 w-3.5 text-rose-600" />
                <span>Goal / Arahan Pimpinan</span>
              </label>
              <input
                type="text"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder="Target audiens / instruksi revisi..."
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#0B2545]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-extrabold text-[#0B2545] uppercase tracking-wider flex items-center space-x-1">
                <StickyNote className="h-3.5 w-3.5 text-amber-600" />
                <span>Notes / Catatan Tim</span>
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Catatan produksi, PIC, aset foto..."
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#0B2545]"
              />
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-end space-x-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 bg-[#0B2545] hover:bg-[#081C35] text-white rounded-xl text-xs font-bold transition flex items-center space-x-2 disabled:opacity-50 border-b-2 border-amber-500 cursor-pointer"
            >
              <Save className="h-4 w-4 text-amber-400" />
              <span>{saving ? 'Menyimpan...' : editingPlan ? 'Simpan Perubahan' : 'Simpan ke Jadwal Kalender'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
