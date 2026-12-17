import React, { useState } from 'react';
import { Dices, CheckCircle2, FileText, Table2, Edit3 } from 'lucide-react';
import MathExprText from './MathExprText';
import PrimaryVisualSvg from './PrimaryVisualSvg';

const LETTERS = ['A', 'B', 'C', 'D'];

function stripOptionPrefix(text) {
  return String(text ?? '')
    .trim()
    .replace(/^(?:\(?[A-Da-d]\s*[.):]\s*)+/, '')
    .trim();
}

function getOptionText(opt) {
  if (typeof opt === 'string') return stripOptionPrefix(opt);
  if (opt && typeof opt === 'object') return stripOptionPrefix(opt.text ?? opt.label ?? '');
  return stripOptionPrefix(opt ?? '');
}

function getOptionVisual(opt) {
  if (opt && typeof opt === 'object' && opt.visual && opt.visual.type) {
    return opt.visual;
  }
  return null;
}

function EquationBoxRow() {
  return (
    <div className="inline-flex items-center gap-2.5 my-1">
      <span className="inline-block w-9 h-8 border-[1.5px] border-slate-800 rounded" />
      <span className="inline-block w-7 h-7 border-[1.5px] border-slate-800 rounded-full" />
      <span className="inline-block w-9 h-8 border-[1.5px] border-slate-800 rounded" />
      <span className="font-bold text-lg">=</span>
      <span className="inline-block w-9 h-8 border-[1.5px] border-slate-800 rounded" />
    </div>
  );
}

export default function MathExamA4Sheet({
  exam,
  schoolNameOverride = '',
  academicYearOverride = '',
  durationOverride = '',
  editMode = false,
  rerollingKey = '',
  onRerollItem,
  onUpdateExam
}) {
  const [activeTab, setActiveTab] = useState('student');
  const mathRerollsUsed = Number(exam?.mathRerollsUsed) || 0;
  const freeMathRerollsLeft = Math.max(0, 3 - mathRerollsUsed);
  const mcqRerollLabel = freeMathRerollsLeft > 0 ? `Đổi câu (${freeMathRerollsLeft}/3 miễn phí)` : 'Đổi câu · 500đ';
  const essayRerollLabel = freeMathRerollsLeft > 0 ? `Đổi bài (${freeMathRerollsLeft}/3 miễn phí)` : 'Đổi bài · 500đ';

  if (!exam) return null;

  const mcqSec = exam.sections?.[0];
  const essaySec = exam.sections?.[1];
  const schoolDisplay = (schoolNameOverride || exam.meta?.schoolName || '').trim();
  const yearDisplay = academicYearOverride || exam.meta?.academicYear || '2026 – 2027';
  const durationDisplay = durationOverride || exam.meta?.durationMinutes || 40;

  const handleEditMcqField = (idx, field, value) => {
    if (!onUpdateExam) return;
    const next = JSON.parse(JSON.stringify(exam));
    next.sections[0].items[idx][field] = value;
    onUpdateExam(next);
  };

  const handleEditMcqOption = (qIdx, optIdx, value) => {
    if (!onUpdateExam) return;
    const next = JSON.parse(JSON.stringify(exam));
    const current = next.sections[0].items[qIdx].options[optIdx];
    if (current && typeof current === 'object') {
      next.sections[0].items[qIdx].options[optIdx] = { ...current, text: value };
    } else {
      next.sections[0].items[qIdx].options[optIdx] = value;
    }
    onUpdateExam(next);
  };

  const handleEditEssayField = (idx, field, value) => {
    if (!onUpdateExam) return;
    const next = JSON.parse(JSON.stringify(exam));
    next.sections[1].items[idx][field] = value;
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
          onClick={() => setActiveTab('answers')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'answers'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          Đáp án &amp; Hướng dẫn chấm
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('matrix')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTab === 'matrix'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Table2 className="w-3.5 h-3.5" />
          Ma trận TT 27 &amp; 89
        </button>
      </div>

      {/* TAB 1: A4 STUDENT EXAM */}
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
              <div className="font-bold">Môn: Toán – Lớp {exam.grade}</div>
              <div className="italic text-[13px]">Năm học: {yearDisplay} • Thời gian: {durationDisplay} phút</div>
            </div>
          </div>

          {/* Bảng Điểm | Nhận xét */}
          <table className="w-full border-collapse border border-slate-800 text-[13.5px] mb-5">
            <tbody>
              <tr>
                <td className="border border-slate-800 w-1/4 p-2 text-center align-top font-bold h-16">
                  Điểm
                </td>
                <td className="border border-slate-800 w-3/4 p-2 text-center align-top">
                  <div className="font-bold mb-1">Nhận xét của giáo viên</div>
                  <div className="text-slate-400 text-xs">........................................................................................</div>
                </td>
              </tr>
            </tbody>
          </table>

          {/* PHẦN I: TRẮC NGHIỆM */}
          {mcqSec && (
            <div className="mb-8">
              <h3 className="font-bold text-[15px] uppercase">{mcqSec.title}</h3>
              {mcqSec.instruction && (
                <p className="italic text-[13.5px] mb-3">{mcqSec.instruction}</p>
              )}

              <div className="space-y-4">
                {(mcqSec.items || []).map((q, idx) => {
                  const rKey = `mcq_${idx}`;
                  const isRolling = rerollingKey === rKey;
                  return (
                    <div
                      key={q.id || idx}
                      className="group relative rounded-xl p-2 -mx-2 hover:bg-sky-50/50 transition"
                    >
                      {onRerollItem && (
                        <button
                          type="button"
                          disabled={Boolean(rerollingKey)}
                          onClick={() => onRerollItem('mcq', idx)}
                          title={freeMathRerollsLeft > 0 ? `Đổi nhanh câu Toán khác (còn ${freeMathRerollsLeft}/3 lượt miễn phí)` : 'Đổi nhanh câu Toán khác (500đ/lượt)'}
                          className="opacity-80 sm:opacity-0 group-hover:opacity-100 absolute top-1 right-1 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-sky-200 text-sky-700 hover:bg-sky-600 hover:text-white text-[11px] font-sans font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
                        >
                          <Dices className={`w-3.5 h-3.5 ${isRolling ? 'animate-spin' : ''}`} />
                          {mcqRerollLabel}
                        </button>
                      )}

                      <div className="text-[14.5px] leading-relaxed pr-28">
                        <span className="font-bold">Câu {idx + 1}. </span>
                        {editMode ? (
                          <input
                            type="text"
                            value={q.question || ''}
                            onChange={(e) => handleEditMcqField(idx, 'question', e.target.value)}
                            className="w-full mt-1 px-2 py-1 border border-sky-300 rounded font-sans text-sm bg-sky-50/40"
                          />
                        ) : (
                          <MathExprText text={q.question} />
                        )}
                      </div>

                      {q.visual && (
                        <div className="my-2">
                          <PrimaryVisualSvg visual={q.visual} />
                        </div>
                      )}

                      {(() => {
                        const optVisuals =
                          Array.isArray(q.optionVisuals) && q.optionVisuals.length > 0
                            ? q.optionVisuals
                            : (q.options || []).some((o) => Boolean(getOptionVisual(o)))
                              ? (q.options || []).map((o) => getOptionVisual(o))
                              : null;

                        if (optVisuals) {
                          return (
                            <div className="grid grid-cols-4 gap-2 mt-2">
                              {optVisuals.map((ov, oi) => (
                                <div key={oi} className="flex flex-col items-center">
                                  {ov ? (
                                    <PrimaryVisualSvg visual={ov} />
                                  ) : (
                                    <MathExprText text={getOptionText(q.options?.[oi])} />
                                  )}
                                  <span className="font-bold text-[14px] mt-1">{LETTERS[oi]}</span>
                                </div>
                              ))}
                            </div>
                          );
                        }

                        return (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1.5 mt-1.5 pl-3 text-[14.5px]">
                            {(q.options || []).map((opt, oi) => {
                              const optText = getOptionText(opt);
                              return (
                                <div key={oi} className="flex items-baseline gap-1">
                                  <span className="font-bold">{LETTERS[oi]}.</span>
                                  {editMode ? (
                                    <input
                                      type="text"
                                      value={optText}
                                      onChange={(e) => handleEditMcqOption(idx, oi, e.target.value)}
                                      className="w-full px-1.5 py-0.5 border border-slate-300 rounded font-sans text-xs"
                                    />
                                  ) : (
                                    <MathExprText text={optText} />
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Ngắt trang trực quan */}
          <div className="relative my-8 flex items-center justify-center">
            <div className="w-full border-t-2 border-dashed border-slate-300" />
            <span className="absolute bg-slate-100 text-slate-500 px-3 py-0.5 rounded-full text-[11px] font-sans font-bold tracking-wider uppercase">
              Ngắt trang A4 • Trang 2
            </span>
          </div>

          {/* PHẦN II: TỰ LUẬN */}
          {essaySec && (
            <div>
              <h3 className="font-bold text-[15px] uppercase mb-3">{essaySec.title}</h3>
              <div className="space-y-5">
                {(essaySec.items || []).map((es, idx) => {
                  const rKey = `essay_${idx}`;
                  const isRolling = rerollingKey === rKey;
                  return (
                    <div
                      key={es.id || idx}
                      className="group relative rounded-xl p-2.5 -mx-2.5 hover:bg-amber-50/40 transition"
                    >
                      {onRerollItem && (
                        <button
                          type="button"
                          disabled={Boolean(rerollingKey)}
                          onClick={() => onRerollItem('essay', idx)}
                          title={freeMathRerollsLeft > 0 ? `Đổi bài tự luận khác (còn ${freeMathRerollsLeft}/3 lượt miễn phí)` : 'Đổi bài tự luận khác (500đ/lượt)'}
                          className="opacity-80 sm:opacity-0 group-hover:opacity-100 absolute top-1.5 right-1.5 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-amber-200 text-amber-800 hover:bg-amber-500 hover:text-white text-[11px] font-sans font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
                        >
                          <Dices className={`w-3.5 h-3.5 ${isRolling ? 'animate-spin' : ''}`} />
                          {essayRerollLabel}
                        </button>
                      )}

                      <div className="text-[14.5px] mb-2 pr-28">
                        <span className="font-bold">{es.title}. </span>
                        <span className="italic">({String(es.points ?? 1).replace('.', ',')} điểm) </span>
                        {es.type !== 'math_word_problem' && es.type !== 'math_geometry_problem' && (
                          editMode ? (
                            <input
                              type="text"
                              value={es.prompt || es.instruction || ''}
                              onChange={(e) => handleEditEssayField(idx, 'prompt', e.target.value)}
                              className="w-full mt-1 px-2 py-1 border border-amber-300 rounded font-sans text-sm bg-amber-50/40"
                            />
                          ) : (
                            <MathExprText text={es.prompt || es.instruction || ''} />
                          )
                        )}
                      </div>

                      {es.visual && (
                        <div className="my-2">
                          <PrimaryVisualSvg visual={es.visual} />
                        </div>
                      )}

                      {/* Render từng loại Essay Toán */}
                      {es.type === 'math_calc_grid' && (
                        <div className="grid grid-cols-2 gap-x-8 gap-y-2 pl-4 text-[14.5px]">
                          {(es.items || []).map((it, i) => (
                            <div key={i}>
                              <MathExprText text={it.expr} /> = ..............
                            </div>
                          ))}
                        </div>
                      )}

                      {es.type === 'math_number_strip' && (
                        <div className="space-y-2 my-2">
                          {(es.strips || es.rows || []).map((rowVals, ri) => (
                            <div key={ri} className="flex justify-center">
                              <table className="border-collapse border border-slate-800">
                                <tbody>
                                  <tr>
                                    {rowVals.map((val, ci) => (
                                      <td
                                        key={ci}
                                        className="border border-slate-800 w-10 h-9 text-center font-bold text-[15px]"
                                      >
                                        {val === null || val === undefined ? '' : val}
                                      </td>
                                    ))}
                                  </tr>
                                </tbody>
                              </table>
                            </div>
                          ))}
                        </div>
                      )}

                      {es.type === 'math_compare' && (
                        <div className="grid grid-cols-2 gap-x-8 gap-y-2 pl-4 text-[14.5px]">
                          {(es.items || []).map((it, i) => (
                            <div key={i}>
                              <span className="font-bold mr-1">{it.label}</span>
                              <MathExprText text={it.left} />
                              <span className="mx-2 text-slate-500">........</span>
                              <MathExprText text={it.right} />
                            </div>
                          ))}
                        </div>
                      )}

                      {es.type === 'math_matching' && (
                        <div className="space-y-8 my-3 px-4">
                          <div className="flex justify-around gap-2">
                            {(es.leftItems || (es.pairs || []).map((p) => p.left)).map((val, i) => (
                              <div key={i} className="border border-slate-700 px-3 py-1.5 rounded font-bold text-[14px]">
                                <MathExprText text={val} />
                              </div>
                            ))}
                          </div>
                          <div className="flex justify-around gap-2">
                            {(es.rightItems || es.rightRow || (es.pairs || []).map((p) => p.right)).map((val, i) => (
                              <div key={i} className="border border-slate-700 px-4 py-1.5 rounded font-bold text-[14px]">
                                <MathExprText text={val} />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {es.type === 'math_missing_operand' && (
                        <div className="grid grid-cols-2 gap-x-8 gap-y-2 pl-4 text-[14.5px]">
                          {(es.items || []).map((it, i) => (
                            <div key={i}>
                              <span className="font-bold mr-1">{it.label}</span>
                              <MathExprText text={String(it.template || '').replace(/\[ \]/g, ' ...... ')} />
                            </div>
                          ))}
                        </div>
                      )}

                      {es.type === 'math_sort_numbers' && (
                        <div className="space-y-1.5 pl-4 text-[14.5px]">
                          <div>a) Từ bé đến lớn: ........................................................................</div>
                          <div>b) Từ lớn đến bé: ........................................................................</div>
                        </div>
                      )}

                      {es.type === 'math_count_shapes' && (
                        <div className="pl-4 text-[14.5px]">
                          {es.template ||
                            'Hình bên có: ........ hình vuông; ........ hình tròn; ........ hình tam giác; ........ hình chữ nhật.'}
                        </div>
                      )}

                      {es.type === 'math_fact_family' && (
                        <div className="space-y-2">
                          <div className="flex justify-center gap-4 font-bold text-[15px]">
                            {(es.numbers || []).map((n, i) => (
                              <span key={i} className="border border-slate-800 px-3 py-1 rounded">
                                {n}
                              </span>
                            ))}
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-center">
                            {Array.from({ length: es.rowCount || 4 }).map((_, i) => (
                              <div key={i} className="flex justify-center">
                                <EquationBoxRow />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {es.type === 'math_picture_equation' && (
                        <div className="text-center space-y-1.5 mt-2">
                          {es.caption && <div className="italic text-[13.5px]">{es.caption}</div>}
                          <div className="flex justify-center">
                            <EquationBoxRow />
                          </div>
                        </div>
                      )}

                      {es.type === 'math_number_bond' && (
                        <div className="space-y-2 my-2">
                          {es.exampleCaption && (
                            <div className="text-center italic text-[13.5px]">{es.exampleCaption}</div>
                          )}
                          <div className="grid grid-cols-2 gap-x-8 gap-y-2 pl-4 text-[14.5px]">
                            {(es.items || []).map((it, i) => (
                              <div key={i}>
                                <MathExprText text={it.text || it.prompt || ''} />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {(es.type === 'math_spatial_fill' || es.type === 'math_count_solids') && (
                        <div className="space-y-1.5 pl-4 text-[14.5px]">
                          {(es.items || []).map((it, i) => (
                            <div key={i}>
                              <span className="font-bold mr-1">{it.label}</span>
                              <MathExprText text={it.text || it.prompt || ''} />
                            </div>
                          ))}
                        </div>
                      )}

                      {es.type === 'math_vertical_calc' && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 pb-16 text-center font-bold text-[14.5px]">
                          {(es.items || []).map((it, i) => (
                            <div key={i}>
                              {it.label ? `${it.label} ` : ''}
                              <MathExprText text={`${it.a} ${it.op} ${it.b}`} />
                            </div>
                          ))}
                        </div>
                      )}

                      {es.type === 'math_expression_value' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pl-4 text-[14.5px]">
                          {(es.items || []).map((it, i) => (
                            <div key={i} className="space-y-2">
                              <div>
                                <span className="font-bold mr-1">{it.label}</span>
                                <MathExprText text={it.expr} />
                              </div>
                              <div className="text-slate-400">= ............................................</div>
                              <div className="text-slate-400">= ............................................</div>
                            </div>
                          ))}
                        </div>
                      )}

                      {es.type === 'math_unit_convert' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 pl-4 text-[14.5px]">
                          {(es.items || []).map((it, i) => (
                            <div key={i}>
                              <span className="font-bold mr-1">{it.label}</span>
                              <MathExprText text={`${it.leftExpr} = ............... ${it.targetUnit}`} />
                            </div>
                          ))}
                        </div>
                      )}

                      {(es.type === 'math_word_problem' || es.type === 'math_geometry_problem') && (
                        <div className="space-y-2">
                          {editMode ? (
                            <textarea
                              rows={3}
                              value={es.prompt || es.problemText || ''}
                              onChange={(e) => handleEditEssayField(idx, 'prompt', e.target.value)}
                              className="w-full p-2 border border-amber-300 rounded font-sans text-sm bg-amber-50/40"
                            />
                          ) : (
                            <p className="text-[14.5px] leading-relaxed pl-2">
                              <MathExprText text={es.prompt || es.problemText || ''} />
                            </p>
                          )}
                          <div className="text-center font-bold italic text-[14px]">Bài giải</div>
                          <PrimaryVisualSvg
                            visual={{
                              type: 'ruled_writing_lines',
                              lineCount: Math.max(4, Number(es.solutionLines || es.answerLines) || 6),
                              lineGap: 25,
                              width: 640
                            }}
                          />
                        </div>
                      )}

                      {es.type === 'math_chart_analysis' && (
                        <div className="space-y-1.5 pl-4 text-[14.5px]">
                          {(es.subQuestions || []).map((sq, i) => (
                            <div key={i}>
                              <span className="font-bold mr-1">{sq.label}</span>
                              <MathExprText text={sq.question || sq.prompt || ''} /> ........................................
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ĐÁP ÁN & HƯỚNG DẪN CHẤM */}
      {activeTab === 'answers' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
          <h3 className="text-base font-black text-slate-900">
            Đáp án Đề số {exam.examNumber} — Toán Lớp {exam.grade}
          </h3>

          <div>
            <div className="text-xs font-bold uppercase text-slate-500 mb-2">Phần I. Trắc nghiệm</div>
            <div className="flex flex-wrap gap-2">
              {(exam.answerKey?.mcqAnswers || []).map((m) => (
                <div
                  key={m.index}
                  className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900"
                >
                  Câu {m.index}: <span className="text-emerald-700 text-sm">{m.letter}</span> ({m.points}đ)
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div className="text-xs font-bold uppercase text-slate-500">Phần II. Tự luận</div>
            {(exam.answerKey?.essayAnswers || []).map((ea, idx) => (
              <div key={idx} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="font-bold text-sm text-slate-900 mb-1">
                  {ea.title} ({String(ea.points).replace('.', ',')} điểm)
                </div>
                <ul className="space-y-1 text-sm text-slate-700 list-disc pl-5">
                  {(ea.lines || []).map((ln, li) => (
                    <li key={li}>
                      <MathExprText text={ln} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: MA TRẬN TT27 */}
      {activeTab === 'matrix' && exam.cognitiveMatrix && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-base font-black text-slate-900">
              MA TRẬN ĐỀ KIỂM TRA ĐỊNH KÌ (THEO TT 27 &amp; TT 89/2026)
            </h3>
            <div className="flex gap-2 text-xs font-bold">
              <span className="px-2.5 py-1 rounded-lg bg-sky-100 text-sky-800">
                Mức 1: {exam.cognitiveMatrix.levels?.m1}đ
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800">
                Mức 2: {exam.cognitiveMatrix.levels?.m2}đ
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-purple-100 text-purple-800">
                Mức 3: {exam.cognitiveMatrix.levels?.m3}đ
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse border border-slate-200">
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  <th className="border border-slate-200 px-3 py-2 text-left">Mạch kiến thức</th>
                  <th className="border border-slate-200 px-3 py-2 text-center">Mức 1 (Biết)</th>
                  <th className="border border-slate-200 px-3 py-2 text-center">Mức 2 (Hiểu)</th>
                  <th className="border border-slate-200 px-3 py-2 text-center">Mức 3 (Vận dụng)</th>
                  <th className="border border-slate-200 px-3 py-2 text-center">Tổng</th>
                </tr>
              </thead>
              <tbody>
                {(exam.cognitiveMatrix.strands || []).map((st, idx) => {
                  const sum = Number(((st.m1 || 0) + (st.m2 || 0) + (st.m3 || 0)).toFixed(2));
                  return (
                    <tr key={idx} className="hover:bg-slate-50">
                      <td className="border border-slate-200 px-3 py-2 font-medium">{st.name}</td>
                      <td className="border border-slate-200 px-3 py-2 text-center">{st.m1}</td>
                      <td className="border border-slate-200 px-3 py-2 text-center">{st.m2}</td>
                      <td className="border border-slate-200 px-3 py-2 text-center">{st.m3}</td>
                      <td className="border border-slate-200 px-3 py-2 text-center font-bold">{sum}đ</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
