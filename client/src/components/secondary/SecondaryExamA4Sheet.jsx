import React, { useState } from 'react';
import { RefreshCw, Printer, FileCheck2, Table2, ClipboardList, FileText } from 'lucide-react';
import RichStemText from './RichStemText';
import SecondaryDiagramSvg from './SecondaryDiagramSvg';

const LETTERS = ['A', 'B', 'C', 'D'];

export default function SecondaryExamA4Sheet({
  examSet,
  examIndex = 0,
  onRerollQuestion,
  rerollingKey = '',
  departmentLabel = 'PHÒNG GIÁO DỤC VÀ ĐÀO TẠO',
  defaultSchoolLabel = 'TRƯỜNG THCS ............................'
}) {
  const [view, setView] = useState('exam'); // 'exam' | 'answers' | 'matrix' | 'spec'

  if (!examSet || !Array.isArray(examSet.exams) || !examSet.exams[examIndex]) {
    return null;
  }

  const exam = examSet.exams[examIndex];
  const matrix = examSet.matrix || {};
  const spec = examSet.specification || {};
  const continuousNumbering = (exam.essay?.length || 0) === 0;
  const mcqLen = exam.mcq4?.length || 0;
  const tfLen = exam.tf4?.length || 0;
  const examNo = String(Number(exam.examNumber) || examIndex + 1).padStart(2, '0');

  const renderTable = (table) => {
    if (!table || !Array.isArray(table.headers) || !Array.isArray(table.rows)) return null;
    return (
      <div className="my-3 break-inside-avoid overflow-x-auto">
        {table.caption && <div className="mb-1 text-xs italic text-slate-600">{table.caption}</div>}
        <table className="w-full border-collapse border border-slate-400 text-xs">
          <thead>
            <tr className="bg-slate-100">
              {table.headers.map((h, hi) => (
                <th key={hi} className="border border-slate-400 px-2.5 py-1.5 text-center font-bold">
                  <RichStemText text={h} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((r, ri) => (
              <tr key={ri}>
                {r.map((cell, ci) => (
                  <td key={ci} className="border border-slate-400 px-2.5 py-1.5">
                    <RichStemText text={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const renderRerollBtn = (section, qIdx) => {
    if (!onRerollQuestion) return null;
    const key = `${examIndex}:${section}:${qIdx}`;
    const busy = rerollingKey === key;
    return (
      <button
        type="button"
        onClick={() => onRerollQuestion(examIndex, section, qIdx)}
        disabled={Boolean(rerollingKey)}
        title="Đổi riêng câu hỏi này bằng AI (1.000đ/lượt)"
        className="print:hidden ml-2 inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-sans font-bold text-slate-600 hover:border-[#1C79C0] hover:bg-sky-50 hover:text-[#1C79C0] disabled:opacity-50"
      >
        <RefreshCw className={`h-3 w-3 ${busy ? 'animate-spin' : ''}`} />
        {busy ? 'Đang đổi...' : 'Đổi câu · 1.000đ'}
      </button>
    );
  };

  return (
    <div className="space-y-4">
      {/* View Switcher + Print PDF button (hidden when printing) */}
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1" role="tablist">
          {[
            { id: 'exam', label: 'Đề học sinh', icon: FileText },
            { id: 'answers', label: 'Đáp án & HDC', icon: FileCheck2 },
            { id: 'matrix', label: 'Ma trận 7991', icon: Table2 },
            { id: 'spec', label: 'Bản đặc tả', icon: ClipboardList }
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id}
              onClick={() => setView(id)}
              className={`ui-motion inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold ${
                view === id ? 'bg-[#0E2841] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="ui-motion inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-700 hover:border-[#1C79C0] hover:bg-sky-50 hover:text-[#1C79C0]"
        >
          <Printer className="h-3.5 w-3.5" />
          In / Lưu PDF chuẩn A4
        </button>
      </div>

      {/* A4 Printable Sheet (Mục 5.2: Times New Roman 12pt / 16px, giãn dòng 1.35) */}
      <div
        className="exam-paper exam-print-preview secondary-print-area mx-auto w-full max-w-[210mm] rounded-2xl border border-slate-200 bg-white p-6 text-[16px] leading-[1.35] text-slate-900 shadow-[var(--shadow-panel)] sm:p-10 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none"
        style={{ fontFamily: "'Times New Roman', Times, serif" }}
      >
        {/* VIEW 1: ĐỀ HỌC SINH */}
        {view === 'exam' && (
          <div className="space-y-4">
            {/* Header 2 cột chuẩn hành chính (Mục 1 TieuChuanDeThiTHPT.md) */}
            <div className="grid grid-cols-12 gap-3 border-b-2 border-slate-900 pb-3 text-center">
              <div className="col-span-5 space-y-0.5">
                <div className="text-[13px] font-bold uppercase">{departmentLabel}</div>
                <div className="text-[13px] font-bold uppercase">
                  {examSet.schoolName || defaultSchoolLabel}
                </div>
                <div className="text-[12px] italic">(Đề gồm có 3 trang)</div>
                <div className="pt-0.5 text-[13px] font-bold">
                  Mã đề: <span className="border border-slate-800 px-1.5 py-0.5">{exam.examCode || `10${exam.examNumber}`}</span>
                </div>
              </div>
              <div className="col-span-7 space-y-0.5">
                <div className="text-[14px] font-bold uppercase">ĐỀ SỐ {examNo}</div>
                <div className="text-[14px] font-bold uppercase">{examSet.termLabel}</div>
                <div className="text-[13px] font-bold uppercase">NĂM HỌC {examSet.academicYear}</div>
                <div className="text-[14px] font-bold uppercase">
                  Môn: {examSet.subjectName} – Lớp {examSet.grade}
                </div>
                <div className="text-[13px] italic">
                  Thời gian làm bài: {examSet.durationMinutes} phút, không kể thời gian phát đề
                </div>
              </div>
            </div>

            {/* Dòng thông tin thí sinh chuẩn */}
            <div className="flex flex-wrap justify-between gap-2 text-[14px]">
              <span>Họ, tên học sinh: ....................................................................................</span>
              <span>Lớp: .........................</span>
            </div>

            {/* Phần I: MCQ (Mục 5.3 & 5.4: BBT giữa dẫn đề & câu hỏi; Hình vẽ 2 cột 65%/33% không caption) */}
            {mcqLen > 0 && (
              <section className="space-y-3 pt-1">
                <h3 className="font-bold">
                  PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (
                  {String(Math.round(exam.mcq4.reduce((s, q) => s + q.points, 0) * 100) / 100).replace('.', ',')} điểm).
                  <span className="font-normal italic">
                    {' '}Thí sinh trả lời từ câu 1 đến câu {mcqLen}. Mỗi câu hỏi thí sinh chỉ chọn một phương án.
                  </span>
                </h3>
                {exam.mcq4.map((q, idx) => {
                  const isBbt = q.diagram?.type === 'variation_table';
                  const hasSideDiagram = Boolean(q.diagram && !isBbt);
                  const cleanedOpts = q.options.map((opt) =>
                    String(opt ?? '').trim().replace(/^(?:\(?[A-Da-d]\s*[.):]\s*)+/, '').trim()
                  );
                  const optGridCols = hasSideDiagram
                    ? 'grid-cols-1'
                    : Math.max(...cleanedOpts.map((o) => o.length), 0) <= 28
                      ? 'grid-cols-2 sm:grid-cols-4'
                      : 'grid-cols-1 sm:grid-cols-2';

                  if (hasSideDiagram) {
                    return (
                      <div key={q.id || idx} className="break-inside-avoid grid grid-cols-1 gap-3 sm:grid-cols-12 items-start">
                        <div className="sm:col-span-8 space-y-1.5">
                          <div>
                            <span className="font-bold">Câu {idx + 1}. </span>
                            <RichStemText text={q.stem} />
                            {renderRerollBtn('mcq4', idx)}
                          </div>
                          {renderTable(q.table)}
                          <div className={`grid ${optGridCols} gap-x-4 gap-y-1 pl-3`}>
                            {cleanedOpts.map((opt, oi) => (
                              <div key={oi}>
                                <span className="font-bold">{LETTERS[oi]}. </span>
                                <RichStemText text={opt} />
                              </div>
                            ))}
                          </div>
                        </div>
                        <div className="sm:col-span-4">
                          <SecondaryDiagramSvg diagram={q.diagram} hideCaption />
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={q.id || idx} className="break-inside-avoid space-y-1.5">
                      <div>
                        <span className="font-bold">Câu {idx + 1}. </span>
                        <RichStemText text={q.stem} />
                        {renderRerollBtn('mcq4', idx)}
                      </div>
                      {isBbt && <SecondaryDiagramSvg diagram={q.diagram} hideCaption />}
                      {q.stemAfterVisual && (
                        <div>
                          <RichStemText text={q.stemAfterVisual} />
                        </div>
                      )}
                      {renderTable(q.table)}
                      <div className={`grid ${optGridCols} gap-x-4 gap-y-1 pl-3`}>
                        {cleanedOpts.map((opt, oi) => (
                          <div key={oi}>
                            <span className="font-bold">{LETTERS[oi]}. </span>
                            <RichStemText text={opt} />
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </section>
            )}

            {/* Phần II: TF4 (KHÔNG ghi điểm số vào từng câu) */}
            {tfLen > 0 && (
              <section className="space-y-3 pt-2">
                <h3 className="font-bold">
                  PHẦN II. Câu trắc nghiệm đúng sai (
                  {String(Math.round(exam.tf4.reduce((s, q) => s + q.points, 0) * 100) / 100).replace('.', ',')} điểm).
                  <span className="font-normal italic">
                    {' '}Thí sinh trả lời từ câu {continuousNumbering ? mcqLen + 1 : 1} đến câu{' '}
                    {continuousNumbering ? mcqLen + tfLen : tfLen}. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai.
                  </span>
                </h3>
                {exam.tf4.map((q, idx) => {
                  const qNo = continuousNumbering ? mcqLen + idx + 1 : idx + 1;
                  const isBbt = q.diagram?.type === 'variation_table';
                  const hasSideDiagram = Boolean(q.diagram && !isBbt);
                  const contentBlock = (
                    <div className="space-y-1.5">
                      <div>
                        <span className="font-bold">Câu {qNo}. </span>
                        <RichStemText text={q.stem} />
                        {renderRerollBtn('tf4', idx)}
                      </div>
                      {isBbt && <SecondaryDiagramSvg diagram={q.diagram} hideCaption />}
                      {q.stemAfterVisual && (
                        <div>
                          <RichStemText text={q.stemAfterVisual} />
                        </div>
                      )}
                      {renderTable(q.table)}
                      <div className="space-y-1 pl-4">
                        {q.statements.map((st) => (
                          <div key={st.label}>
                            <span className="font-bold">{st.label}) </span>
                            <RichStemText text={st.text} />
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                  if (hasSideDiagram) {
                    return (
                      <div key={q.id || idx} className="break-inside-avoid grid grid-cols-1 gap-3 sm:grid-cols-12 items-start">
                        <div className="sm:col-span-8">{contentBlock}</div>
                        <div className="sm:col-span-4">
                          <SecondaryDiagramSvg diagram={q.diagram} hideCaption />
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div key={q.id || idx} className="break-inside-avoid">
                      {contentBlock}
                    </div>
                  );
                })}
              </section>
            )}

            {/* Phần III: Trả lời ngắn (KHÔNG ghi điểm số vào từng câu; hình vẽ bên phải 65%/33%) */}
            {exam.short_answer?.length > 0 && (
              <section className="space-y-2.5 pt-2">
                <h3 className="font-bold">
                  PHẦN III. Câu trắc nghiệm trả lời ngắn (
                  {String(Math.round(exam.short_answer.reduce((s, q) => s + q.points, 0) * 100) / 100).replace('.', ',')} điểm).
                  <span className="font-normal italic">
                    {' '}Thí sinh trả lời từ câu {continuousNumbering ? mcqLen + tfLen + 1 : 1} đến câu{' '}
                    {continuousNumbering ? mcqLen + tfLen + exam.short_answer.length : exam.short_answer.length}.
                  </span>
                </h3>
                {exam.short_answer.map((q, idx) => {
                  const qNo = continuousNumbering ? mcqLen + tfLen + idx + 1 : idx + 1;
                  const isBbt = q.diagram?.type === 'variation_table';
                  const hasSideDiagram = Boolean(q.diagram && !isBbt);
                  const contentBlock = (
                    <div className="space-y-1">
                      <div>
                        <span className="font-bold">Câu {qNo}. </span>
                        <RichStemText text={q.stem} />
                        {renderRerollBtn('short_answer', idx)}
                      </div>
                      {isBbt && <SecondaryDiagramSvg diagram={q.diagram} hideCaption />}
                      {q.stemAfterVisual && (
                        <div>
                          <RichStemText text={q.stemAfterVisual} />
                        </div>
                      )}
                      {renderTable(q.table)}
                    </div>
                  );
                  if (hasSideDiagram) {
                    return (
                      <div key={q.id || idx} className="break-inside-avoid grid grid-cols-1 gap-3 sm:grid-cols-12 items-start">
                        <div className="sm:col-span-8">{contentBlock}</div>
                        <div className="sm:col-span-4">
                          <SecondaryDiagramSvg diagram={q.diagram} hideCaption />
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div key={q.id || idx} className="break-inside-avoid">
                      {contentBlock}
                    </div>
                  );
                })}
              </section>
            )}

            {/* Phần IV: Tự luận */}
            {exam.essay?.length > 0 && (
              <section className="space-y-3 pt-2">
                <h3 className="font-bold">
                  {examSet.subject === 'literature'
                    ? 'PHẦN TỰ LUẬN — ĐỌC HIỂU & VIẾT'
                    : `PHẦN ${exam.short_answer?.length > 0 ? 'IV' : exam.tf4?.length > 0 ? 'III' : 'TỰ LUẬN'}. Tự luận`}{' '}
                  ({Math.round(exam.essay.reduce((s, q) => s + q.points, 0) * 100) / 100} điểm).
                </h3>
                {exam.essay.map((q, idx) => (
                  <div key={q.id || idx} className="break-inside-avoid space-y-1.5">
                    {q.passage && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 italic">
                        <div className="whitespace-pre-line">{q.passage}</div>
                        {q.passageSource && (
                          <div className="mt-1 text-right text-xs font-semibold not-italic text-slate-600">
                            ({q.passageSource})
                          </div>
                        )}
                      </div>
                    )}
                    <div>
                      <span className="font-bold">Bài {idx + 1} ({q.points} điểm). </span>
                      <RichStemText text={q.stem} />
                      {renderRerollBtn('essay', idx)}
                    </div>
                    <SecondaryDiagramSvg diagram={q.diagram} />
                    {renderTable(q.table)}
                  </div>
                ))}
              </section>
            )}

            {/* Nhiệm vụ đánh giá bằng nhận xét (Đ/CĐ) */}
            {exam.rubric_tasks?.length > 0 && (
              <section className="space-y-3 pt-2">
                <h3 className="font-bold">PHIẾU NHIỆM VỤ ĐÁNH GIÁ THEO TIÊU CHÍ (ĐẠT / CHƯA ĐẠT — TT 22/2021)</h3>
                {exam.rubric_tasks.map((t, idx) => (
                  <div key={t.id || idx} className="break-inside-avoid rounded-lg border border-slate-300 p-3">
                    <div className="font-bold">
                      Nhiệm vụ {idx + 1}: {t.title}
                    </div>
                    <div className="mt-1">{t.requirement}</div>
                    <div className="mt-2 text-xs font-bold uppercase text-emerald-800">Tiêu chí mức ĐẠT:</div>
                    <ul className="list-disc pl-5 text-xs">
                      {t.criteriaPass.map((c, ci) => (
                        <li key={ci}>{c}</li>
                      ))}
                    </ul>
                    {t.criteriaNotPass && (
                      <div className="mt-1.5 text-xs italic text-rose-700">
                        Mức CHƯA ĐẠT: {t.criteriaNotPass}
                      </div>
                    )}
                  </div>
                ))}
              </section>
            )}

            <div className="pt-4 text-center space-y-0.5">
              <div className="text-sm font-bold tracking-widest">———— HẾT ————</div>
              <div className="text-xs italic text-slate-700">Thí sinh không được sử dụng tài liệu.</div>
              <div className="text-xs italic text-slate-700">Giám thị không giải thích gì thêm.</div>
            </div>
          </div>
        )}

        {/* VIEW 2: ĐÁP ÁN & HƯỚNG DẪN GIẢI (Mục 6 TieuChuanDeThiTHPT.md) */}
        {view === 'answers' && (
          <div className="space-y-4">
            <h2 className="text-center text-base font-bold uppercase">
              ĐÁP ÁN VÀ HƯỚNG DẪN GIẢI — ĐỀ SỐ {examNo} (MÃ ĐỀ {exam.examCode || `10${exam.examNumber}`})
            </h2>

            <h3 className="text-sm font-bold uppercase">A. ĐÁP ÁN</h3>

            {mcqLen > 0 && (
              <div className="space-y-1.5">
                <div className="text-sm font-bold">
                  PHẦN I. Trắc nghiệm nhiều phương án lựa chọn{' '}
                  <span className="font-normal italic text-xs">(Mỗi câu trả lời đúng thí sinh được 0,25 điểm.)</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse border border-slate-400 text-center text-xs">
                    <thead>
                      <tr className="bg-slate-100">
                        {exam.mcq4.map((_, i) => (
                          <th key={i} className="border border-slate-400 px-1.5 py-1">Câu {i + 1}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        {exam.mcq4.map((q, i) => (
                          <td key={i} className="border border-slate-400 px-1.5 py-1 font-bold text-[#1C79C0]">
                            {LETTERS[q.correctIndex] || 'A'}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tfLen > 0 && (
              <div className="space-y-1.5">
                <div className="text-sm font-bold">
                  PHẦN II. Trắc nghiệm đúng sai{' '}
                  <span className="text-xs font-normal italic">
                    (Đúng 1 ý: 0,1 điểm; Đúng 2 ý: 0,25 điểm; Đúng 3 ý: 0,5 điểm; Đúng 4 ý: 1,0 điểm.)
                  </span>
                </div>
                <table className="w-full border-collapse border border-slate-400 text-center text-xs">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-400 px-2 py-1">Câu</th>
                      <th className="border border-slate-400 px-2 py-1">Ý a)</th>
                      <th className="border border-slate-400 px-2 py-1">Ý b)</th>
                      <th className="border border-slate-400 px-2 py-1">Ý c)</th>
                      <th className="border border-slate-400 px-2 py-1">Ý d)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {exam.tf4.map((q, idx) => {
                      const qNo = continuousNumbering ? mcqLen + idx + 1 : idx + 1;
                      return (
                        <tr key={q.id || idx}>
                          <td className="border border-slate-400 px-2 py-1 font-bold">Câu {qNo}</td>
                          {q.statements.map((s) => (
                            <td key={s.label} className={`border border-slate-400 px-2 py-1 ${s.isTrue ? 'font-bold text-emerald-700' : 'text-slate-600'}`}>
                              {s.isTrue ? 'Đúng' : 'Sai'}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {exam.short_answer?.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-sm font-bold">
                  PHẦN III. Trắc nghiệm trả lời ngắn{' '}
                  <span className="font-normal italic text-xs">(Mỗi câu trả lời đúng thí sinh được 0,5 điểm.)</span>
                </div>
                <table className="w-full max-w-md border-collapse border border-slate-400 text-center text-xs">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="w-28 border border-slate-400 px-2 py-1">Câu</th>
                      <th className="border border-slate-400 px-2 py-1">Đáp án</th>
                    </tr>
                  </thead>
                  <tbody>
                    {exam.short_answer.map((q, idx) => {
                      const qNo = continuousNumbering ? mcqLen + tfLen + idx + 1 : idx + 1;
                      return (
                        <tr key={q.id || idx}>
                          <td className="border border-slate-400 px-2 py-1 font-bold">Câu {qNo}</td>
                          <td className="border border-slate-400 px-2 py-1 font-bold text-emerald-700">
                            <RichStemText text={`${q.correctAnswer}${q.unit ? ` ${q.unit}` : ''}`} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <h3 className="pt-2 text-sm font-bold uppercase">B. HƯỚNG DẪN GIẢI</h3>
            {mcqLen > 0 && (
              <div className="space-y-1 text-sm">
                <div className="font-bold">Phần I.</div>
                {exam.mcq4.map((q, idx) => (
                  <div key={q.id || idx}>
                    <span className="font-bold">Câu {idx + 1}. </span>
                    <RichStemText text={q.explanation || ''} />{' '}
                    <span className="font-bold">Chọn {LETTERS[q.correctIndex] || 'A'}.</span>
                  </div>
                ))}
              </div>
            )}
            {tfLen > 0 && (
              <div className="space-y-1.5 text-sm">
                <div className="font-bold">Phần II.</div>
                {exam.tf4.map((q, idx) => {
                  const qNo = continuousNumbering ? mcqLen + idx + 1 : idx + 1;
                  return (
                    <div key={q.id || idx}>
                      <span className="font-bold">Câu {qNo}. </span>
                      <RichStemText text={q.explanation || q.statements.map((s) => `${s.label}) ${s.isTrue ? 'Đúng' : 'Sai'}.`).join(' ')} />
                    </div>
                  );
                })}
              </div>
            )}
            {exam.short_answer?.length > 0 && (
              <div className="space-y-1.5 text-sm">
                <div className="font-bold">Phần III.</div>
                {exam.short_answer.map((q, idx) => {
                  const qNo = continuousNumbering ? mcqLen + tfLen + idx + 1 : idx + 1;
                  return (
                    <div key={q.id || idx}>
                      <span className="font-bold">Câu {qNo}. </span>
                      <RichStemText text={q.explanation || ''} />{' '}
                      <span className="font-bold">Đáp án: {q.correctAnswer}.</span>
                    </div>
                  );
                })}
              </div>
            )}

            {exam.essay?.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-bold">IV. Biểu điểm Tự luận</h3>
                <table className="w-full border-collapse border border-slate-400 text-xs">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="w-16 border border-slate-400 px-2 py-1.5">Bài</th>
                      <th className="border border-slate-400 px-2 py-1.5 text-left">Các bước giải chi tiết</th>
                      <th className="w-16 border border-slate-400 px-2 py-1.5">Điểm</th>
                    </tr>
                  </thead>
                  <tbody>
                    {exam.essay.map((q, idx) =>
                      q.solutionSteps.map((st, si) => (
                        <tr key={`${idx}-${si}`} className="break-inside-avoid">
                          <td className="border border-slate-400 px-2 py-1.5 text-center font-bold">
                            {si === 0 ? `Bài ${idx + 1}` : ''}
                          </td>
                          <td className="border border-slate-400 px-2 py-1.5">
                            <RichStemText text={st.step} />
                          </td>
                          <td className="border border-slate-400 px-2 py-1.5 text-center font-bold">
                            {st.points}đ
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* VIEW 3: MA TRẬN 7991 */}
        {view === 'matrix' && (
          <div className="space-y-3">
            <h2 className="text-center text-base font-bold uppercase">
              {matrix.title || 'MA TRẬN ĐỀ KIỂM TRA ĐỊNH KÌ (CV 7991)'}
            </h2>
            <div className="text-center text-xs italic text-slate-600">
              {matrix.assessmentScale} · Tỷ lệ nhận thức: Biết {matrix.cognitiveRatios?.know || 40}% – Hiểu{' '}
              {matrix.cognitiveRatios?.understand || 30}% – Vận dụng {matrix.cognitiveRatios?.apply || 30}%
            </div>
            <table className="w-full border-collapse border border-slate-400 text-xs">
              <thead>
                <tr className="bg-slate-100">
                  <th className="w-10 border border-slate-400 px-2 py-1.5">TT</th>
                  <th className="border border-slate-400 px-2 py-1.5 text-left">Chủ đề / Mạch nội dung</th>
                  <th className="w-16 border border-slate-400 px-2 py-1.5">Biết</th>
                  <th className="w-16 border border-slate-400 px-2 py-1.5">Hiểu</th>
                  <th className="w-20 border border-slate-400 px-2 py-1.5">Vận dụng</th>
                  <th className="w-24 border border-slate-400 px-2 py-1.5">Tổng (%)</th>
                </tr>
              </thead>
              <tbody>
                {(matrix.rows || []).map((r) => (
                  <tr key={r.order}>
                    <td className="border border-slate-400 px-2 py-1.5 text-center">{r.order}</td>
                    <td className="border border-slate-400 px-2 py-1.5 font-semibold">{r.topic}</td>
                    <td className="border border-slate-400 px-2 py-1.5 text-center">{r.levelPoints?.know}đ</td>
                    <td className="border border-slate-400 px-2 py-1.5 text-center">{r.levelPoints?.understand}đ</td>
                    <td className="border border-slate-400 px-2 py-1.5 text-center">{r.levelPoints?.apply}đ</td>
                    <td className="border border-slate-400 px-2 py-1.5 text-center font-bold">
                      {r.totalPoints}đ ({r.percent}%)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* VIEW 4: BẢN ĐẶC TẢ */}
        {view === 'spec' && (
          <div className="space-y-3">
            <h2 className="text-center text-base font-bold uppercase">
              {spec.title || 'BẢN ĐẶC TẢ ĐỀ KIỂM TRA ĐỊNH KÌ'}
            </h2>
            <table className="w-full border-collapse border border-slate-400 text-xs">
              <thead>
                <tr className="bg-slate-100">
                  <th className="w-10 border border-slate-400 px-2 py-1.5">TT</th>
                  <th className="w-1/3 border border-slate-400 px-2 py-1.5 text-left">Nội dung / Mạch kiến thức</th>
                  <th className="border border-slate-400 px-2 py-1.5 text-left">Yêu cầu cần đạt (Biết – Hiểu – Vận dụng)</th>
                </tr>
              </thead>
              <tbody>
                {(spec.rows || []).map((r) => (
                  <tr key={r.order} className="break-inside-avoid">
                    <td className="border border-slate-400 px-2 py-1.5 text-center">{r.order}</td>
                    <td className="border border-slate-400 px-2 py-1.5 font-bold">{r.topic}</td>
                    <td className="space-y-1 border border-slate-400 px-2 py-1.5">
                      <div><strong>• Biết:</strong> {r.requirements?.know}</div>
                      <div><strong>• Hiểu:</strong> {r.requirements?.understand}</div>
                      <div><strong>• Vận dụng:</strong> {r.requirements?.apply}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
