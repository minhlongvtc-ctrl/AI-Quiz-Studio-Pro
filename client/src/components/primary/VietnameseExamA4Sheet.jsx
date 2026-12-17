import React, { useState } from 'react';
import {
  FileText,
  BookOpenCheck,
  Mic,
  CheckCircle2,
  Sparkles,
  RefreshCw
} from 'lucide-react';
import PrimaryVisualSvg from './PrimaryVisualSvg';

const LETTERS = ['A', 'B', 'C', 'D'];

function stripOptionPrefix(text) {
  return String(text ?? '')
    .trim()
    .replace(/^(?:\(?[A-Da-d]\s*[.):]\s*)+/, '')
    .trim();
}

const DEFAULT_VIET_SCORING = {
  1: { readAloud: 7, readComprehension: 3, readingTotal: 10, writingTotal: 10, targetWpm: '25–35 tiếng/phút' },
  2: { readAloud: 4, readComprehension: 6, readingTotal: 10, writingTotal: 10, targetWpm: '40–60 tiếng/phút' },
  3: { readAloud: 3, readComprehension: 7, readingTotal: 10, writingTotal: 10, targetWpm: '60–70 tiếng/phút' },
  4: { readAloud: 3, readComprehension: 7, readingTotal: 10, writingTotal: 10, targetWpm: '80–90 tiếng/phút' },
  5: { readAloud: 3, readComprehension: 7, readingTotal: 10, writingTotal: 10, targetWpm: '90–100 tiếng/phút' }
};

function fmtPts(val, fallback = 1) {
  const num = Number(val);
  const safe = Number.isFinite(num) && num >= 0 ? num : fallback;
  return String(Number(safe.toFixed(2))).replace('.', ',');
}

function getSafeVietScoring(exam) {
  const g = Math.min(5, Math.max(1, Number(exam?.grade) || 1));
  const def = DEFAULT_VIET_SCORING[g] || DEFAULT_VIET_SCORING[1];
  const sc = exam?.scoring || {};
  return {
    readComprehension: Number.isFinite(Number(sc.readComprehension)) ? Number(sc.readComprehension) : def.readComprehension,
    readAloud: Number.isFinite(Number(sc.readAloud)) ? Number(sc.readAloud) : def.readAloud,
    readingTotal: Number.isFinite(Number(sc.readingTotal)) ? Number(sc.readingTotal) : def.readingTotal,
    writingTotal: Number.isFinite(Number(sc.writingTotal)) ? Number(sc.writingTotal) : def.writingTotal,
    targetWpm: def.targetWpm
  };
}

function sanitizeSectionTitle(rawTitle, fallbackTitle) {
  const s = String(rawTitle || '').trim();
  if (!s || /undefined|nan/i.test(s)) return fallbackTitle;
  return s;
}

export default function VietnameseExamA4Sheet({
  exam,
  schoolNameOverride = '',
  academicYearOverride = '',
  durationOverride = '',
  editMode = false,
  rerollingKey = '',
  onRerollScope,
  onUpdateExam
}) {
  const [activeTab, setActiveTab] = useState('student');

  if (!exam) return null;

  const readingSec = exam.sections?.[0];
  const writingSec = exam.sections?.[1];
  const safeScoring = getSafeVietScoring(exam);
  const readingTitle = sanitizeSectionTitle(
    readingSec?.title,
    `A. KIỂM TRA ĐỌC (${fmtPts(safeScoring.readComprehension)} điểm đọc hiểu + ${fmtPts(safeScoring.readAloud)} điểm đọc thành tiếng)`
  );
  const writingTitle = sanitizeSectionTitle(
    writingSec?.title,
    `B. KIỂM TRA VIẾT (${fmtPts(safeScoring.writingTotal)} điểm)`
  );
  const hasDictation = Boolean(exam.teacherPack?.dictationSlip);
  const schoolDisplay = (schoolNameOverride || exam.meta?.schoolName || '').trim();
  const yearDisplay = academicYearOverride || exam.meta?.academicYear || '2026 – 2027';
  const durationDisplay = durationOverride || exam.meta?.durationMinutes || 40;

  const handlePassageChange = (field, value) => {
    if (!onUpdateExam) return;
    const next = JSON.parse(JSON.stringify(exam));
    next.sections[0].passage[field] = value;
    onUpdateExam(next);
  };

  const handleMcqChange = (idx, field, value) => {
    if (!onUpdateExam) return;
    const next = JSON.parse(JSON.stringify(exam));
    next.sections[0].mcqs[idx][field] = value;
    onUpdateExam(next);
  };

  return (
    <div className="space-y-4">
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs">
        <button
          type="button"
          onClick={() => setActiveTab('student')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'student'
              ? 'bg-[#0E2841] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          Đề học sinh (A4)
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('reading_slip')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'reading_slip'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <BookOpenCheck className="w-3.5 h-3.5" />
          Phiếu Đọc thành tiếng (GV)
        </button>

        {hasDictation && (
          <button
            type="button"
            onClick={() => setActiveTab('dictation_slip')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'dictation_slip'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            Phiếu Chính tả (GV)
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveTab('answers')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'answers'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          Đáp án, Rubric &amp; Ma trận
        </button>
      </div>

      {/* TAB 1: ĐỀ HỌC SINH A4 */}
      {activeTab === 'student' && (
        <div
          className="exam-paper exam-print-preview bg-white rounded-2xl border border-slate-300 shadow-md p-6 sm:p-10 text-slate-900 max-w-[820px] mx-auto"
          style={{ fontFamily: '"Times New Roman", Times, serif' }}
        >
          {/* Header 2 cột */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-3">
            <div className="space-y-1 text-[14px]">
              <div className="font-bold uppercase">
                {schoolDisplay ? `TRƯỜNG TIỂU HỌC ${schoolDisplay.replace(/^trường\s*(tiểu học|th)?\s*/i, '')}` : 'TRƯỜNG TIỂU HỌC ..................................'}
              </div>
              <div>Họ và tên: ....................................................</div>
              <div>Lớp: {exam.grade}.........</div>
            </div>
            <div className="text-center space-y-0.5 text-[14px]">
              <div className="font-bold uppercase text-[15px]">{exam.meta?.title || 'ĐỀ KIỂM TRA ĐỊNH KÌ'}</div>
              <div className="font-bold text-[15px]">ĐỀ SỐ {exam.examNumber}</div>
              <div className="font-bold">Môn: Tiếng Việt – Lớp {exam.grade}</div>
              <div className="italic text-[13px]">Năm học: {yearDisplay} • Thời gian: {durationDisplay} phút</div>
            </div>
          </div>

          {/* Bảng 4 cột Điểm Đọc | Điểm Viết | Điểm chung | Nhận xét */}
          <table className="w-full border-collapse border border-slate-800 text-[13px] mb-5">
            <thead>
              <tr>
                <th className="border border-slate-800 p-1.5 w-[15%]">Điểm Đọc</th>
                <th className="border border-slate-800 p-1.5 w-[15%]">Điểm Viết</th>
                <th className="border border-slate-800 p-1.5 w-[16%]">Điểm chung</th>
                <th className="border border-slate-800 p-1.5 w-[54%]">Nhận xét của giáo viên</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-slate-800 h-14" />
                <td className="border border-slate-800 h-14" />
                <td className="border border-slate-800 h-14" />
                <td className="border border-slate-800 p-2 align-top text-slate-400 text-xs">
                  ........................................................................
                  <br />
                  ........................................................................
                </td>
              </tr>
            </tbody>
          </table>

          {/* A. KIỂM TRA ĐỌC */}
          {readingSec && (
            <div className="mb-8">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="font-bold text-[15px] uppercase">{readingTitle}</h3>
                {onRerollScope && (
                  <button
                    type="button"
                    disabled={Boolean(rerollingKey)}
                    onClick={() => onRerollScope('reading')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 hover:bg-sky-600 hover:text-white text-[11px] font-sans font-bold transition cursor-pointer disabled:opacity-50"
                  >
                    {rerollingKey === 'reading' ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    AI đổi bài đọc khác · 2.500đ
                  </button>
                )}
              </div>

              {/* Khung bài đọc + Minh họa SVG bên phải */}
              <div className="border border-slate-400 rounded-xl p-4 mb-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center bg-slate-50/40">
                <div className="md:col-span-8 space-y-2">
                  {editMode ? (
                    <input
                      type="text"
                      value={readingSec.passage?.title || ''}
                      onChange={(e) => handlePassageChange('title', e.target.value)}
                      className="w-full px-2 py-1 border border-sky-300 rounded font-sans font-bold text-center text-sm"
                    />
                  ) : (
                    <div className="text-center font-bold text-[16px]">{readingSec.passage?.title}</div>
                  )}

                  {editMode ? (
                    <textarea
                      rows={5}
                      value={(readingSec.passage?.paragraphs || []).join('\n')}
                      onChange={(e) =>
                        handlePassageChange(
                          'paragraphs',
                          e.target.value.split('\n').filter((l) => l.trim().length > 0)
                        )
                      }
                      className="w-full p-2 border border-sky-300 rounded font-sans text-sm"
                    />
                  ) : (
                    (readingSec.passage?.paragraphs || []).map((para, pi) => (
                      <p key={pi} className="text-[14.5px] leading-relaxed indent-7 text-justify">
                        {para}
                      </p>
                    ))
                  )}
                  <div className="text-right italic text-[13px]">{readingSec.passage?.author}</div>
                </div>
                <div className="md:col-span-4 flex justify-center">
                  <PrimaryVisualSvg visual={readingSec.passage?.visual} />
                </div>
              </div>

              <p className="italic text-[13.5px] mb-3">
                Dựa vào bài đọc trên, khoanh vào chữ cái đặt trước câu trả lời đúng và thực hiện yêu cầu:
              </p>

              {/* Câu hỏi trắc nghiệm Đọc hiểu */}
              <div className="space-y-3.5">
                {(readingSec.mcqs || []).map((q, idx) => (
                  <div key={q.id || idx} className="text-[14.5px]">
                    <div>
                      <span className="font-bold">Câu {idx + 1}. </span>
                      <span className="italic text-[13px]">({String(q.points).replace('.', ',')} điểm) </span>
                      {editMode ? (
                        <input
                          type="text"
                          value={q.question || ''}
                          onChange={(e) => handleMcqChange(idx, 'question', e.target.value)}
                          className="w-full mt-1 px-2 py-1 border border-sky-300 rounded font-sans text-sm"
                        />
                      ) : (
                        <span>{q.question}</span>
                      )}
                    </div>
                    <div
                      className={`grid gap-x-4 gap-y-1 mt-1 pl-3 ${
                        q.options?.length === 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'
                      }`}
                    >
                      {(q.options || []).map((opt, oi) => (
                        <div key={oi}>
                          <span className="font-bold">{LETTERS[oi]}. </span>
                          <span>{stripOptionPrefix(opt)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}

                {/* Câu tự luận Đọc hiểu */}
                {(readingSec.openQuestions || []).map((oq, idx) => (
                  <div key={oq.id || idx} className="space-y-2 pt-1">
                    <div className="text-[14.5px]">
                      <span className="font-bold">Câu {oq.index}. </span>
                      <span className="italic text-[13px]">({String(oq.points).replace('.', ',')} điểm) </span>
                      <span>{oq.question}</span>
                    </div>
                    <PrimaryVisualSvg
                      visual={
                        oq.lineStyle === 'oly_4'
                          ? { type: 'oly_grid', rows: Math.max(2, Number(oq.lineCount) || 2), cols: 16 }
                          : {
                              type: 'ruled_writing_lines',
                              lineCount: Math.max(2, Number(oq.lineCount) || 3),
                              lineGap: 25,
                              width: 640
                            }
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Ngắt trang */}
          <div className="relative my-8 flex items-center justify-center">
            <div className="w-full border-t-2 border-dashed border-slate-300" />
            <span className="absolute bg-slate-100 text-slate-500 px-3 py-0.5 rounded-full text-[11px] font-sans font-bold tracking-wider uppercase">
              Ngắt trang A4 • Trang 2
            </span>
          </div>

          {/* B. KIỂM TRA VIẾT */}
          {writingSec && (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-[15px] uppercase">{writingTitle}</h3>
                {onRerollScope && (
                  <button
                    type="button"
                    disabled={Boolean(rerollingKey)}
                    onClick={() => onRerollScope('writing')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-600 hover:text-white text-[11px] font-sans font-bold transition cursor-pointer disabled:opacity-50"
                  >
                    {rerollingKey === 'writing' ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    AI đổi phần viết · 2.500đ
                  </button>
                )}
              </div>

              {(writingSec.items || []).map((blk, idx) => (
                <div key={blk.id || idx} className="space-y-2 text-[14.5px]">
                  <div>
                    <span className="font-bold">{blk.title} </span>
                    <span className="italic text-[13px]">({String(blk.points).replace('.', ',')} điểm)</span>
                  </div>

                  {blk.type === 'viet_copy_writing' && (
                    <div className="space-y-3">
                      {blk.instruction && <div className="italic text-[13.5px]">{blk.instruction}</div>}
                      <div className="bg-amber-50 border border-amber-300 rounded-xl p-4">
                        {blk.copyTitle && <div className="font-bold text-center mb-1">{blk.copyTitle}</div>}
                        <p className="indent-6 leading-relaxed">{blk.copyText}</p>
                      </div>
                      <PrimaryVisualSvg
                        visual={{ type: 'oly_grid', rows: blk.olyRows || 5, cols: blk.olyCols || 16 }}
                      />
                    </div>
                  )}

                  {blk.type === 'viet_orthography_blank' && (
                    <div className="grid grid-cols-2 gap-x-8 gap-y-2 pl-4">
                      {(blk.items || []).map((it, i) => (
                        <div key={i}>• {it.prompt}</div>
                      ))}
                    </div>
                  )}

                  {blk.type === 'viet_choose_rhyme' && (
                    <div className="grid grid-cols-2 gap-x-8 gap-y-2 pl-4">
                      {(blk.items || []).map((it, i) => (
                        <div key={i}>
                          • {it.prompt}{' '}
                          <span className="italic text-slate-600">
                            ({Array.isArray(it.choices) ? it.choices.join(' / ') : ''})
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {blk.type === 'viet_match_sentences' && (
                    <div className="grid grid-cols-11 gap-2 items-center my-2">
                      <div className="col-span-5 space-y-2">
                        {(blk.left || []).map((l, i) => (
                          <div key={i} className="border border-slate-500 rounded-lg px-3 py-2 text-[14px]">
                            {l}
                          </div>
                        ))}
                      </div>
                      <div className="col-span-1 text-center text-slate-300 font-sans text-xs">↔</div>
                      <div className="col-span-5 space-y-2">
                        {(blk.right || []).map((r, i) => (
                          <div key={i} className="border border-slate-500 rounded-lg px-3 py-2 text-[14px]">
                            {r}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {blk.type === 'viet_dictation_blank' && (
                    <div className="space-y-2">
                      <div className="italic text-[13.5px]">{blk.instruction}</div>
                      <div className="text-[11px] font-sans text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg inline-block">
                        * Văn bản nghe – viết được tách riêng sang tab &quot;Phiếu Chính tả (GV)&quot; để tránh lộ đề.
                      </div>
                      <PrimaryVisualSvg
                        visual={
                          blk.lineStyle === 'oly_4'
                            ? { type: 'oly_grid', rows: Math.min(8, Number(blk.lineCount) || 6), cols: 16 }
                            : {
                                type: 'ruled_writing_lines',
                                lineCount: Math.max(5, Number(blk.lineCount) || 8),
                                lineGap: 25,
                                width: 640
                              }
                        }
                      />
                    </div>
                  )}

                  {blk.type === 'viet_essay_prompt' && (
                    <div className="space-y-2">
                      {Array.isArray(blk.choices) && blk.choices.length > 1 ? (
                        <div className="space-y-1 pl-2">
                          {blk.choices.map((ch, ci) => (
                            <div key={ci}>
                              <span className="font-bold">Đề {ci + 1}: </span>
                              {ch}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="pl-2">{blk.prompt}</p>
                      )}

                      {Array.isArray(blk.hints) && blk.hints.length > 0 && (
                        <div className="pl-4 italic text-[13.5px] text-slate-700 space-y-0.5">
                          <div className="font-bold not-italic">Gợi ý:</div>
                          {blk.hints.map((h, hi) => (
                            <div key={hi}>– {h}</div>
                          ))}
                        </div>
                      )}

                      <div className="text-center font-bold pt-2">Bài làm</div>
                      <PrimaryVisualSvg
                        visual={{
                          type: 'ruled_writing_lines',
                          lineCount: Math.min(14, Math.max(6, Number(blk.lineCount) || 10)),
                          lineGap: 24,
                          width: 640
                        }}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PHIẾU ĐỌC THÀNH TIẾNG (GV) */}
      {activeTab === 'reading_slip' && exam.teacherPack?.readingSlip && (
        <div className="bg-white rounded-2xl border border-sky-200 p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-black text-sky-950">
              Phiếu Đọc thành tiếng (Dành cho Giáo viên) — Đề số {exam.examNumber}
            </h3>
            <span className="px-3 py-1 rounded-full bg-sky-100 text-sky-800 text-xs font-bold">
              {fmtPts(exam.teacherPack.readingSlip.points, safeScoring.readAloud)} điểm • Chuẩn:{' '}
              {exam.teacherPack.readingSlip.targetWpm && !/undefined/i.test(exam.teacherPack.readingSlip.targetWpm)
                ? exam.teacherPack.readingSlip.targetWpm
                : safeScoring.targetWpm}
            </span>
          </div>

          <div
            className="p-5 rounded-xl bg-sky-50/40 border border-sky-200 space-y-2"
            style={{ fontFamily: '"Times New Roman", Times, serif' }}
          >
            <div className="text-center font-bold text-lg">{exam.teacherPack.readingSlip.title}</div>
            {String(exam.teacherPack.readingSlip.excerpt || '')
              .split('\n')
              .filter(Boolean)
              .map((line, i) => (
                <p key={i} className="indent-6 text-[15px] leading-relaxed">
                  {line}
                </p>
              ))}
            <div className="text-right italic text-sm">{exam.teacherPack.readingSlip.author}</div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-sm">
            <div>
              <span className="font-bold text-slate-900">Câu hỏi vấn đáp: </span>
              {exam.teacherPack.readingSlip.oralQuestion}
            </div>
            <div>
              <span className="font-bold text-emerald-800">Gợi ý trả lời: </span>
              {exam.teacherPack.readingSlip.oralAnswer}
            </div>
            <div className="pt-2 border-t border-slate-200">
              <div className="font-bold text-xs uppercase text-slate-500 mb-1">Biểu điểm Thông tư 27 &amp; 89/2026</div>
              <ul className="list-disc pl-5 space-y-1 text-slate-700">
                {(exam.teacherPack.readingSlip.scoringGuide || []).map((g, gi) => (
                  <li key={gi}>
                    {String(g || '').replace(/undefined/gi, safeScoring.targetWpm).replace(/NaN/gi, fmtPts(safeScoring.readAloud * 0.25))}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PHIẾU CHÍNH TẢ (GV) — LỚP 2–3 */}
      {activeTab === 'dictation_slip' && exam.teacherPack?.dictationSlip && (
        <div className="bg-white rounded-2xl border border-amber-200 p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-black text-amber-950">
              Phiếu Đọc Chính tả (Nghe – viết) — Đề số {exam.examNumber}
            </h3>
            <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
              {exam.teacherPack.dictationSlip.wordCount} chữ • Lớp {exam.grade}
            </span>
          </div>

          <div
            className="p-5 rounded-xl bg-amber-50/50 border border-amber-200 space-y-2"
            style={{ fontFamily: '"Times New Roman", Times, serif' }}
          >
            <div className="text-center font-bold text-lg">{exam.teacherPack.dictationSlip.title}</div>
            <p className="indent-6 text-[15.5px] leading-relaxed">{exam.teacherPack.dictationSlip.text}</p>
            <div className="text-right italic text-sm">{exam.teacherPack.dictationSlip.author}</div>
          </div>

          <p className="text-xs font-medium text-amber-900 bg-amber-50 p-3 rounded-xl border border-amber-200">
            <strong>Lưu ý cho giáo viên:</strong> {exam.teacherPack.dictationSlip.teacherNote}
          </p>
        </div>
      )}

      {/* TAB 4: ĐÁP ÁN, RUBRIC & MA TRẬN */}
      {activeTab === 'answers' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
          <h3 className="text-base font-black text-slate-900">
            Đáp án &amp; Biểu điểm Đề số {exam.examNumber} — Tiếng Việt Lớp {exam.grade}
          </h3>

          <div className="space-y-2">
            <div className="text-xs font-bold uppercase text-slate-500">A. Đọc hiểu</div>
            {(exam.answerKey?.readingMcqs || []).map((m) => (
              <div key={m.index} className="text-sm text-slate-800">
                <strong className="text-emerald-700">Câu {m.index}: {m.letter}</strong> ({m.points}đ) — {m.text}
              </div>
            ))}
            {(exam.answerKey?.readingOpen || []).map((oq) => (
              <div key={oq.index} className="text-sm bg-emerald-50/60 border border-emerald-200 rounded-xl p-3">
                <strong>Câu {oq.index} ({oq.points}đ): </strong>
                {oq.sampleAnswer}
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold uppercase text-slate-500">B. Kiểm tra Viết &amp; Rubric</div>
            {(exam.answerKey?.writing || []).map((w, idx) => (
              <div key={idx} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="font-bold text-sm text-slate-900 mb-1">
                  {w.title} ({String(w.points).replace('.', ',')} điểm)
                </div>
                <ul className="space-y-1 text-sm text-slate-700 list-disc pl-5">
                  {(w.lines || []).map((ln, li) => (
                    <li key={li}>{ln}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
