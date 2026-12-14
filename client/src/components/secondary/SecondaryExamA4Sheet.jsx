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

      {/* A4 Printable Sheet */}
      <div
        className="secondary-print-area mx-auto w-full max-w-[210mm] rounded-2xl border border-slate-200 bg-white p-6 text-[13.5px] leading-[1.6] text-slate-900 shadow-[var(--shadow-panel)] sm:p-10 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none"
        style={{ fontFamily: "'Times New Roman', Times, serif" }}
      >
        {/* VIEW 1: ĐỀ HỌC SINH */}
        {view === 'exam' && (
          <div className="space-y-4">
            {/* Header 2 cột chuẩn hành chính */}
            <div className="grid grid-cols-12 gap-3 border-b-2 border-slate-900 pb-3 text-center">
              <div className="col-span-5 space-y-0.5">
                <div className="text-xs font-bold uppercase">{departmentLabel}</div>
                <div className="text-xs font-bold uppercase">
                  {examSet.schoolName || defaultSchoolLabel}
                </div>
                <div className="pt-1 text-xs font-bold">
                  Mã đề: <span className="border border-slate-800 px-1.5 py-0.5">{exam.examCode || `10${exam.examNumber}`}</span>
                </div>
              </div>
              <div className="col-span-7 space-y-0.5">
                <div className="text-sm font-bold uppercase">{examSet.termLabel}</div>
                <div className="text-sm font-bold uppercase">
                  MÔN: {examSet.subjectName} — LỚP {examSet.grade}
                </div>
                <div className="text-xs italic">
                  Năm học: {examSet.academicYear} | Thời gian làm bài: {examSet.durationMinutes} phút
                </div>
              </div>
            </div>

            {/* Khung thông tin học sinh */}
            <table className="w-full border-collapse border border-slate-800 text-xs">
              <tbody>
                <tr>
                  <td className="w-[70%] border border-slate-800 p-2.5 align-top">
                    <div>Họ và tên học sinh: ..................................................................... Lớp: ...........</div>
                    <div className="mt-1">Số báo danh: ....................... Phòng thi: ...........</div>
                  </td>
                  <td className="w-[30%] border border-slate-800 p-2.5 text-center align-top font-bold">
                    {examSet.assessmentType === 'comment' ? 'Đánh giá (Đ / CĐ)' : 'Điểm số'}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Phần I: MCQ */}
            {exam.mcq4?.length > 0 && (
              <section className="space-y-2.5 pt-1">
                <h3 className="font-bold">
                  PHẦN I. Trắc nghiệm nhiều phương án lựa chọn (
                  {Math.round(exam.mcq4.reduce((s, q) => s + q.points, 0) * 100) / 100} điểm).
                  <span className="font-normal italic"> Chọn chữ cái đứng trước phương án đúng.</span>
                </h3>
                {exam.mcq4.map((q, idx) => (
                  <div key={q.id || idx} className="break-inside-avoid space-y-1.5">
                    <div>
                      <span className="font-bold">Câu {idx + 1}. </span>
                      <RichStemText text={q.stem} />
                      {renderRerollBtn('mcq4', idx)}
                    </div>
                    <SecondaryDiagramSvg diagram={q.diagram} />
                    {renderTable(q.table)}
                    <div className="grid grid-cols-1 gap-x-6 gap-y-1 pl-4 sm:grid-cols-2">
                      {q.options.map((opt, oi) => (
                        <div key={oi}>
                          <span className="font-bold">{LETTERS[oi]}. </span>
                          <RichStemText
                            text={String(opt ?? '').trim().replace(/^(?:\(?[A-Da-d]\s*[.):]\s*)+/, '').trim()}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </section>
            )}

            {/* Phần II: TF4 */}
            {exam.tf4?.length > 0 && (
              <section className="space-y-3 pt-2">
                <h3 className="font-bold">
                  PHẦN II. Trắc nghiệm Đúng – Sai (
                  {Math.round(exam.tf4.reduce((s, q) => s + q.points, 0) * 100) / 100} điểm).
                  <span className="font-normal italic"> Trong mỗi ý a), b), c), d), học sinh chọn Đúng hoặc Sai.</span>
                </h3>
                {exam.tf4.map((q, idx) => (
                  <div key={q.id || idx} className="break-inside-avoid space-y-1.5">
                    <div>
                      <span className="font-bold">Câu {idx + 1} ({q.points} điểm). </span>
                      <RichStemText text={q.stem} />
                      {renderRerollBtn('tf4', idx)}
                    </div>
                    <SecondaryDiagramSvg diagram={q.diagram} />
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
                ))}
              </section>
            )}

            {/* Phần III: Trả lời ngắn */}
            {exam.short_answer?.length > 0 && (
              <section className="space-y-2.5 pt-2">
                <h3 className="font-bold">
                  PHẦN III. Trắc nghiệm trả lời ngắn (
                  {Math.round(exam.short_answer.reduce((s, q) => s + q.points, 0) * 100) / 100} điểm).
                </h3>
                {exam.short_answer.map((q, idx) => (
                  <div key={q.id || idx} className="break-inside-avoid space-y-1">
                    <div>
                      <span className="font-bold">Câu {idx + 1} ({q.points} điểm). </span>
                      <RichStemText text={q.stem} />
                      {renderRerollBtn('short_answer', idx)}
                    </div>
                    <SecondaryDiagramSvg diagram={q.diagram} />
                    {renderTable(q.table)}
                    <div className="pl-4 italic text-slate-600">
                      Trả lời: .................................................................
                    </div>
                  </div>
                ))}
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

            <div className="pt-4 text-center text-xs font-bold tracking-widest">--- HẾT ---</div>
          </div>
        )}

        {/* VIEW 2: ĐÁP ÁN & HƯỚNG DẪN CHẤM */}
        {view === 'answers' && (
          <div className="space-y-4">
            <h2 className="text-center text-base font-bold uppercase">
              HƯỚNG DẪN CHẤM &amp; ĐÁP ÁN CHI TIẾT — MÃ ĐỀ {exam.examCode || `10${exam.examNumber}`}
            </h2>

            {exam.mcq4?.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-bold">I. Trắc nghiệm nhiều phương án lựa chọn (0,25đ/câu)</h3>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse border border-slate-400 text-center text-xs">
                    <thead>
                      <tr className="bg-slate-100">
                        {exam.mcq4.map((_, i) => (
                          <th key={i} className="border border-slate-400 px-2 py-1">C{i + 1}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        {exam.mcq4.map((q, i) => (
                          <td key={i} className="border border-slate-400 px-2 py-1 font-bold text-[#1C79C0]">
                            {LETTERS[q.correctIndex] || 'A'}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {exam.tf4?.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-bold">
                  II. Trắc nghiệm Đúng – Sai{' '}
                  <span className="text-xs font-normal italic">
                    (CV 7991: Đúng 1 ý = 0,1đ · 2 ý = 0,25đ · 3 ý = 0,5đ · 4 ý = 1,0đ)
                  </span>
                </h3>
                {exam.tf4.map((q, idx) => (
                  <div key={q.id || idx} className="rounded-lg border border-slate-200 p-2.5 text-xs">
                    <div className="font-bold">
                      Câu {idx + 1}:{' '}
                      {q.statements.map((s) => `${s.label}) ${s.isTrue ? 'Đúng' : 'Sai'}`).join('  |  ')}
                    </div>
                    {q.explanation && (
                      <div className="mt-1 italic text-slate-600">
                        <RichStemText text={q.explanation} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {exam.short_answer?.length > 0 && (
              <div className="space-y-1.5">
                <h3 className="font-bold">III. Trắc nghiệm trả lời ngắn</h3>
                {exam.short_answer.map((q, idx) => (
                  <div key={q.id || idx} className="text-xs">
                    <span className="font-bold">Câu {idx + 1} ({q.points}đ): </span>
                    <span className="font-bold text-emerald-700">
                      <RichStemText text={`${q.correctAnswer}${q.unit ? ` ${q.unit}` : ''}`} />
                    </span>
                    {q.explanation && (
                      <span className="text-slate-600">
                        {' — '}
                        <RichStemText text={q.explanation} />
                      </span>
                    )}
                  </div>
                ))}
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
