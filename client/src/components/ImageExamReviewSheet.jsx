import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Download,
  Save,
  Upload,
  Columns,
  Sparkles,
  AlertTriangle,
  Loader2,
  Edit3,
  Check,
  Clock,
  FolderOpen,
  SlidersHorizontal,
  Play,
  X
} from 'lucide-react';
import RichStemText from './secondary/RichStemText';
import AiBrainLoader from './primary/AiBrainLoader';
import AiStatusPill from './AiStatusPill';
import DiagramSpecEditorModal from './DiagramSpecEditorModal';
import { getCsrfToken } from '../lib/api';

const SOURCE_BADGE = {
  uploaded_key: {
    label: 'Theo file đáp án',
    cls: 'bg-emerald-100 text-emerald-800 border-emerald-200'
  },
  inline: {
    label: 'Sẵn trong ảnh',
    cls: 'bg-sky-100 text-sky-800 border-sky-200'
  },
  user_verified: {
    label: 'Đã xác nhận',
    cls: 'bg-teal-100 text-teal-800 border-teal-200'
  },
  ai_inferred: {
    label: 'AI gợi ý — cần kiểm tra',
    cls: 'bg-amber-100 text-amber-800 border-amber-200'
  }
};

export default function ImageExamReviewSheet({
  ast,
  onChangeAst,
  onSaveDocxToApp,
  savingDocx = false,
  onSaveQuizToLibrary,
  savingQuiz = false,
  savedFileMeta = null,
  onBack
}) {
  const answerInputRef = useRef(null);
  const [includeAnswersDocx, setIncludeAnswersDocx] = useState(true);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [applyingAnswers, setApplyingAnswers] = useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [answerFiles, setAnswerFiles] = useState([]);
  const [answerKeyText, setAnswerKeyText] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingFigureTarget, setEditingFigureTarget] = useState(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  if (!ast) return null;

  const questions = (ast.blocks || []).filter((b) => b.type === 'question');
  const stats = {
    total: questions.length,
    uploaded: questions.filter((q) => q.answerSource === 'uploaded_key').length,
    inline: questions.filter((q) => q.answerSource === 'inline').length,
    verified: questions.filter((q) => q.answerSource === 'user_verified').length,
    aiInferred: questions.filter((q) => q.answerSource === 'ai_inferred').length
  };

  const columns = Number(ast.meta?.columns) === 2 ? 2 : 1;

  const updateBlock = (blockId, updater) => {
    const nextBlocks = (ast.blocks || []).map((b) => (b.id === blockId ? updater(b) : b));
    onChangeAst({ ...ast, blocks: nextBlocks });
  };

  const toggleColumns = () => {
    onChangeAst({
      ...ast,
      meta: { ...(ast.meta || {}), columns: columns === 2 ? 1 : 2 }
    });
  };

  const handleApplyAnswers = async () => {
    setErrorMsg('');
    setStatusMsg('');
    if (answerFiles.length === 0 && !answerKeyText.trim()) {
      setErrorMsg('Vui lòng chọn file đáp án (Word, PDF, Excel, TXT, Ảnh) hoặc dán bảng đáp án trước.');
      return;
    }

    setApplyingAnswers(true);
    try {
      const formData = new FormData();
      formData.append('astJson', JSON.stringify(ast));
      if (answerKeyText.trim()) formData.append('answerKeyText', answerKeyText.trim());
      answerFiles.forEach((f) => formData.append('answerFiles', f));

      const res = await fetch('/api/image-exams/apply-answers', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-CSRF-Token': getCsrfToken() },
        body: formData
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể đối chiếu đáp án.');

      onChangeAst(data.ast);
      setAnswerFiles([]);
      setAnswerKeyText('');
      if (answerInputRef.current) answerInputRef.current.value = '';
      setStatusMsg(
        `AI đã tự động nhận diện và cập nhật đáp án cho ${data.matchedCount}/${questions.length} câu từ file đáp án.${
          data.missingQuestionIds?.length > 0
            ? ` Còn ${data.missingQuestionIds.length} câu chưa có trong file đáp án (giữ nhãn AI gợi ý để bạn kiểm tra).`
            : ' Toàn bộ câu hỏi đã khớp 100%!'
        }`
      );
    } catch (err) {
      setErrorMsg(err.message || 'Lỗi khi đối chiếu file đáp án.');
    } finally {
      setApplyingAnswers(false);
    }
  };

  const handleExportDocx = async () => {
    setErrorMsg('');
    setExportingDocx(true);
    try {
      const res = await fetch('/api/image-exams/export-docx', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken()
        },
        body: JSON.stringify({ ast, includeAnswers: includeAnswersDocx })
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || 'Không thể xuất file .docx.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(ast.title || 'De_Thi_So_Hoa').replace(/[^a-zA-Z0-9_\-\u00C0-\u1EF9 ]/g, '').trim() || 'De_Thi_So_Hoa'}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatusMsg('Đã xuất file .docx giữ nguyên bố cục, công thức OMML và hình vẽ SVG!');
    } catch (err) {
      setErrorMsg(err.message || 'Lỗi xuất file Word.');
    } finally {
      setExportingDocx(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 flex-1 min-w-[240px]">
            <div className="text-[11px] font-black uppercase tracking-wider text-[#008080]">
              Xác nhận lần cuối trước khi lưu &amp; tải .docx
            </div>
            <input
              type="text"
              value={ast.title || ''}
              onChange={(e) => onChangeAst({ ...ast, title: e.target.value })}
              className="w-full text-lg font-black text-slate-900 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 focus:outline-none focus:border-[#008080]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Tải ảnh khác
              </button>
            )}
            <button
              type="button"
              onClick={toggleColumns}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Columns className="w-4 h-4 text-[#008080]" />
              Bố cục: {columns} cột
            </button>
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={includeAnswersDocx}
                onChange={(e) => setIncludeAnswersDocx(e.target.checked)}
                className="rounded accent-[#008080]"
              />
              Kèm đáp án (.docx)
            </label>
            <button
              type="button"
              disabled={exportingDocx}
              onClick={handleExportDocx}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F2429] hover:bg-[#16363d] text-white text-xs font-extrabold shadow-sm cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4 text-[#EF8823]" />
              Tải .docx giữ bố cục
            </button>
            <button
              type="button"
              disabled={savingDocx || savingQuiz}
              onClick={() => setConfirmSaveOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#008080] to-teal-600 hover:opacity-95 text-white text-xs font-extrabold shadow-sm cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              Lưu .docx (24h)
            </button>
            {typeof onSaveQuizToLibrary === 'function' && (
              <button
                type="button"
                disabled={savingQuiz || savingDocx}
                onClick={() => onSaveQuizToLibrary()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00B050] hover:bg-emerald-600 text-white text-xs font-extrabold shadow-sm cursor-pointer disabled:opacity-60"
              >
                <Play className="w-4 h-4 fill-current" />
                {savingQuiz ? 'Đang lưu đề...' : 'Lưu vào Thư viện & Mở Editor / Live'}
              </button>
            )}
          </div>
        </div>

        {(exportingDocx || savingDocx || savingQuiz) && (
          <div className="flex justify-center py-1">
            <AiStatusPill
              contextKey={exportingDocx ? 'docx_export' : 'save_changes'}
              size="sm"
            />
          </div>
        )}

        {/* Answer Coverage Summary */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-full bg-slate-100 font-bold text-slate-700">
            Tổng {stats.total} câu hỏi
          </span>
          {stats.uploaded > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 font-bold text-emerald-800">
              {stats.uploaded} câu theo file đáp án
            </span>
          )}
          {stats.inline > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-sky-100 font-bold text-sky-800">
              {stats.inline} câu có sẵn trong ảnh
            </span>
          )}
          {stats.verified > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-teal-100 font-bold text-teal-800">
              {stats.verified} câu bạn đã xác nhận
            </span>
          )}
          {stats.aiInferred > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-amber-100 font-bold text-amber-800 inline-flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              {stats.aiInferred} câu AI gợi ý (nên kiểm tra hoặc upload file đáp án)
            </span>
          )}
        </div>

        {/* Upload bổ sung file đáp án (Word, PDF, Excel, TXT, Ảnh) */}
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Upload className="w-4 h-4 text-emerald-700" />
              <span className="text-xs font-black text-emerald-900">
                Upload file đáp án của bộ đề (Word, TXT, PDF, Excel, JPG, PNG, WEBP)
              </span>
            </div>
            <span className="text-[11px] text-emerald-700 font-medium">
              AI tự đối chiếu &amp; cập nhật trực tiếp lên bản đề bên dưới
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
            <div className="md:col-span-5 space-y-1.5">
              <input
                ref={answerInputRef}
                type="file"
                multiple
                accept=".docx,.pdf,.xlsx,.xls,.csv,.txt,.md,.jpg,.jpeg,.png,.webp"
                onChange={(e) => setAnswerFiles(Array.from(e.target.files || []))}
                className="block w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-emerald-600 file:text-white hover:file:bg-emerald-700 cursor-pointer"
              />
              {answerFiles.length > 0 && (
                <div className="text-[11px] text-emerald-800 font-semibold">
                  Đã chọn {answerFiles.length} file: {answerFiles.map((f) => f.name).join(', ')}
                </div>
              )}
            </div>

            <div className="md:col-span-5">
              <input
                type="text"
                value={answerKeyText}
                onChange={(e) => setAnswerKeyText(e.target.value)}
                placeholder="Hoặc dán nhanh bảng đáp án (VD: 1A, 2C, 3B, 4D...)"
                className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="button"
                disabled={applyingAnswers}
                onClick={handleApplyAnswers}
                className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Đối chiếu AI
              </button>
            </div>
          </div>
        </div>

        {applyingAnswers && (
          <div className="pt-1">
            <AiBrainLoader mode="image_apply_answers" compact />
          </div>
        )}

        {savedFileMeta && (
          <div className="rounded-2xl bg-teal-50 border border-teal-200 px-4 py-3 text-xs text-teal-900 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-extrabold">
                  Đã lưu file &ldquo;{savedFileMeta.fileName}&rdquo; vào Thư viện của tôi!
                </div>
                <div className="text-[11px] text-teal-700 mt-0.5">
                  File sẽ được lưu tối đa 24 giờ (tự động xóa lúc{' '}
                  <strong>{new Date(savedFileMeta.expiresAt).toLocaleString('vi-VN')}</strong>).
                </div>
              </div>
            </div>
            <Link
              to="/account?tab=library"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-extrabold shadow-xs"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Mở Thư viện của tôi
            </Link>
          </div>
        )}

        {statusMsg && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* A4 Web Preview & Interactive Confirm Sheet */}
      <div className="exam-paper exam-print-preview bg-white rounded-3xl border border-slate-200 shadow-md p-6 sm:p-10 mx-auto max-w-[920px] font-serif text-slate-900">
        {/* Header 2 cột kiểu Việt Nam */}
        {ast.header && (
          <div className="mb-5 pb-4 border-b border-slate-200">
            {ast.header.layout === 'single_center' ? (
              <div className="text-center space-y-1">
                {[...(ast.header.leftLines || []), ...(ast.header.rightLines || [])].map((line, i) => (
                  <div key={i} className={i === 0 ? 'font-bold text-base uppercase' : 'text-sm'}>
                    <RichStemText text={line} />
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                <div className="sm:col-span-5 text-center space-y-0.5">
                  {(ast.header.leftLines || []).map((line, i) => (
                    <div key={i} className={i <= 1 ? 'font-bold text-sm uppercase' : 'text-xs'}>
                      <RichStemText text={line} />
                    </div>
                  ))}
                </div>
                <div className="sm:col-span-7 text-center space-y-0.5">
                  {(ast.header.rightLines || []).map((line, i) => (
                    <div key={i} className={i === 0 ? 'font-bold text-sm uppercase' : 'text-xs italic'}>
                      <RichStemText text={line} />
                    </div>
                  ))}
                  {ast.header.examCode && (
                    <div className="pt-1.5">
                      <span className="inline-block border-2 border-slate-900 px-3 py-0.5 text-xs font-bold">
                        Mã đề: {ast.header.examCode}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {ast.header.studentInfoBox && (
              <div className="mt-4 text-xs text-slate-700 flex flex-wrap justify-between gap-2">
                <span>Họ và tên thí sinh: ....................................................</span>
                <span>SBD: .......................</span>
                <span>Lớp: ...........</span>
              </div>
            )}
          </div>
        )}

        {/* Body Blocks (1 cột hoặc 2 cột song song) */}
        <div className={columns === 2 ? 'grid grid-cols-1 md:grid-cols-2 gap-6 items-start' : 'space-y-4'}>
          {(ast.blocks || []).map((block) => {
            if (block.type === 'section_heading') {
              return (
                <div
                  key={block.id}
                  className={`${columns === 2 ? 'md:col-span-2' : ''} pt-2 font-bold text-sm uppercase ${
                    block.align === 'center' ? 'text-center' : 'text-left'
                  }`}
                >
                  <RichStemText text={block.text} />
                </div>
              );
            }

            if (block.type === 'paragraph') {
              return (
                <div key={block.id} className="text-sm leading-relaxed">
                  <RichStemText text={block.contentMarkdown} />
                </div>
              );
            }

            if (block.type === 'table') {
              return (
                <div key={block.id} className="overflow-x-auto my-2">
                  <table className="w-full border-collapse text-xs">
                    {block.headers?.length > 0 && (
                      <thead>
                        <tr className="bg-slate-50">
                          {block.headers.map((h, ci) => (
                            <th key={ci} className="border border-slate-400 px-2 py-1.5 font-bold text-center">
                              <RichStemText text={h} />
                            </th>
                          ))}
                        </tr>
                      </thead>
                    )}
                    <tbody>
                      {(block.rows || []).map((row, ri) => (
                        <tr key={ri}>
                          {row.map((cell, ci) => (
                            <td key={ci} className="border border-slate-400 px-2 py-1.5">
                              <RichStemText text={cell} />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            }

            if (block.type === 'figure') {
              const showCrop = block.renderMode === 'crop' || !block.svg;
              const cropSrc = block.croppedImageDataUri || block.originalCropDataUri || '';
              return (
                <div key={block.id} className="my-2 flex flex-col items-center gap-1.5 group">
                  {showCrop && cropSrc ? (
                    <img
                      src={cropSrc}
                      alt=""
                      className="max-w-full h-auto"
                      style={{ width: `${block.widthPercent || 65}%` }}
                    />
                  ) : block.svg ? (
                    <div
                      className="max-w-full bg-white [&>svg]:w-full [&>svg]:h-auto"
                      style={{ width: `${block.widthPercent || 65}%` }}
                      dangerouslySetInnerHTML={{ __html: block.svg }}
                    />
                  ) : null}
                  <div className="print:hidden flex items-center gap-2 font-sans">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        showCrop
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-teal-50 text-teal-800 border-teal-200'
                      }`}
                    >
                      {showCrop
                        ? 'Ảnh gốc'
                        : block.verifiedByVision
                          ? 'Vector SVG • Đã đối chiếu'
                          : 'Vector SVG'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingFigureTarget({
                          blockId: block.id,
                          figureIndex: null,
                          figure: block,
                          questionStem: ''
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border border-slate-200 bg-white hover:border-[#008080] hover:text-[#008080] text-[11px] font-bold text-slate-600 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      Chỉnh đồ thị / BBT
                    </button>
                  </div>
                </div>
              );
            }

            if (block.type === 'question') {
              const badge = SOURCE_BADGE[block.answerSource] || SOURCE_BADGE.ai_inferred;
              const isEditing = editingId === block.id;
              const inlineFigs = Array.isArray(block.inlineFigures) ? block.inlineFigures : [];
              const indexedFigs = inlineFigs.map((fig, origIdx) => ({ fig, origIdx }));
              const bbtFigs = indexedFigs.filter(
                ({ fig }) => fig.isVariationTable || fig.figureKind === 'variation_table'
              );
              const sideFigs = indexedFigs.filter(
                ({ fig }) => !fig.isVariationTable && fig.figureKind !== 'variation_table'
              );
              const hasSideFigure = sideFigs.length > 0 && columns === 1;
              const optGridCls = hasSideFigure
                ? 'grid-cols-1'
                : block.optionsLayout === 'horizontal_4'
                  ? 'grid-cols-2 sm:grid-cols-4'
                  : block.optionsLayout === 'vertical_4'
                    ? 'grid-cols-1'
                    : 'grid-cols-1 sm:grid-cols-2';

              const renderFigNode = ({ fig, origIdx }) => {
                const showCrop = fig.renderMode === 'crop' || !fig.svg;
                const cropSrc = fig.croppedImageDataUri || fig.originalCropDataUri || '';
                return (
                  <div key={origIdx} className="w-full flex flex-col items-center gap-1">
                    {showCrop && cropSrc ? (
                      <img src={cropSrc} alt="" className="max-w-full h-auto mx-auto" />
                    ) : fig.svg ? (
                      <div
                        className="max-w-full w-full bg-white [&>svg]:mx-auto [&>svg]:max-w-full [&>svg]:h-auto"
                        dangerouslySetInnerHTML={{ __html: fig.svg }}
                      />
                    ) : null}
                    <div className="print:hidden flex flex-wrap items-center justify-center gap-1.5 font-sans">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          showCrop
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-teal-50 text-teal-800 border-teal-200'
                        }`}
                      >
                        {showCrop
                          ? 'Ảnh gốc'
                          : fig.verifiedByVision
                            ? 'Vector SVG ✓'
                            : 'Vector SVG'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingFigureTarget({
                            blockId: block.id,
                            figureIndex: origIdx,
                            figure: fig,
                            questionStem: `${block.stemMarkdown || ''} ${block.stemAfterVisual || ''}`.trim()
                          })
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-slate-200 bg-white hover:border-[#008080] hover:text-[#008080] text-[10px] font-bold text-slate-600 cursor-pointer"
                      >
                        <SlidersHorizontal className="w-3 h-3" />
                        Chỉnh hình
                      </button>
                    </div>
                  </div>
                );
              };

              const stemAndOptions = (
                <div className="space-y-2">
                  {/* Stem */}
                  {isEditing ? (
                    <div className="space-y-2 text-xs">
                      <textarea
                        rows={2}
                        value={block.stemMarkdown || ''}
                        onChange={(e) =>
                          updateBlock(block.id, (q) => ({ ...q, stemMarkdown: e.target.value }))
                        }
                        className="w-full p-2 rounded-xl border border-slate-300 text-xs font-normal"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="font-medium text-slate-600">Đáp án đúng:</label>
                        <input
                          type="text"
                          value={Array.isArray(block.correctAnswer) ? block.correctAnswer.join(', ') : String(block.correctAnswer || '')}
                          onChange={(e) =>
                            updateBlock(block.id, (q) => ({
                              ...q,
                              correctAnswer: e.target.value,
                              answerSource: 'user_verified',
                              aiInferred: false
                            }))
                          }
                          className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-medium tabular-num w-36"
                        />
                        <label className="font-medium text-slate-600">Bố cục đáp án:</label>
                        <select
                          value={block.optionsLayout || 'grid_2x2'}
                          onChange={(e) =>
                            updateBlock(block.id, (q) => ({ ...q, optionsLayout: e.target.value }))
                          }
                          className="px-2 py-1 rounded-lg border border-slate-300 text-xs"
                        >
                          <option value="horizontal_4">1 hàng ngang (4 cột)</option>
                          <option value="grid_2x2">Lưới 2x2</option>
                          <option value="vertical_4">Dọc 4 dòng</option>
                        </select>
                      </div>
                      <textarea
                        rows={2}
                        value={block.explanationMarkdown || ''}
                        onChange={(e) =>
                          updateBlock(block.id, (q) => ({ ...q, explanationMarkdown: e.target.value }))
                        }
                        placeholder="Lời giải / ghi chú..."
                        className="w-full p-2 rounded-xl border border-slate-300 text-xs"
                      />
                    </div>
                  ) : (
                    <div className="text-[16px] leading-[1.35] font-serif">
                      <strong className="mr-1">{block.questionNumber}</strong>
                      <RichStemText text={block.stemMarkdown} />
                    </div>
                  )}

                  {/* BBT căn giữa giữa dẫn đề và câu hỏi chính (Mục 5.3) */}
                  {bbtFigs.length > 0 && (
                    <div className="my-2 flex flex-col items-center gap-2">
                      {bbtFigs.map(renderFigNode)}
                    </div>
                  )}
                  {block.stemAfterVisual && (
                    <div className="text-[16px] leading-[1.35] font-serif">
                      <RichStemText text={block.stemAfterVisual} />
                    </div>
                  )}

                  {/* Options */}
                  {block.options?.length > 0 && (
                    <div className={`grid ${optGridCls} gap-2 pt-1 font-serif text-[16px] leading-[1.35]`}>
                      {block.options.map((opt, oi) => {
                        const isCorrect =
                          !Array.isArray(block.correctAnswer) &&
                          String(block.correctAnswer || '').trim().toUpperCase() ===
                            String(opt.label || '').trim().toUpperCase();
                        return (
                          <button
                            key={oi}
                            type="button"
                            onClick={() =>
                              block.questionType === 'multiple_choice' &&
                              updateBlock(block.id, (q) => ({
                                ...q,
                                correctAnswer: opt.label,
                                answerSource: 'user_verified',
                                aiInferred: false
                              }))
                            }
                            className={`text-left px-2.5 py-1.5 rounded-xl border transition cursor-pointer ${
                              isCorrect
                                ? 'border-emerald-500 bg-emerald-50 text-emerald-950 font-semibold'
                                : 'border-slate-200 hover:border-slate-300 bg-slate-50/40'
                            }`}
                          >
                            {opt.figure && (
                              <div className="mb-1.5 flex justify-center">
                                {(opt.figure.renderMode === 'crop' || !opt.figure.svg) &&
                                (opt.figure.croppedImageDataUri || opt.figure.originalCropDataUri) ? (
                                  <img
                                    src={opt.figure.croppedImageDataUri || opt.figure.originalCropDataUri}
                                    alt={`Đáp án ${opt.label}`}
                                    className="max-h-24 w-auto object-contain rounded bg-white p-1"
                                  />
                                ) : opt.figure.svg ? (
                                  <div
                                    className="max-h-24 bg-white [&>svg]:max-h-24 [&>svg]:w-auto"
                                    dangerouslySetInnerHTML={{ __html: opt.figure.svg }}
                                  />
                                ) : null}
                              </div>
                            )}
                            <strong className="mr-1">{opt.label}.</strong>
                            <RichStemText text={opt.contentMarkdown} />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );

              return (
                <div
                  key={block.id}
                  className={`rounded-2xl border p-3.5 space-y-2.5 transition font-sans ${
                    block.answerSource === 'ai_inferred'
                      ? 'border-amber-200 bg-amber-50/20'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${badge.cls}`}>
                      {badge.label}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {block.answerSource === 'ai_inferred' && (
                        <button
                          type="button"
                          onClick={() =>
                            updateBlock(block.id, (q) => ({
                              ...q,
                              answerSource: 'user_verified',
                              aiInferred: false
                            }))
                          }
                          className="text-[11px] font-bold text-teal-700 hover:bg-teal-50 px-2 py-0.5 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                          Xác nhận đúng
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditingId(isEditing ? null : block.id)}
                        className="text-[11px] font-bold text-slate-600 hover:bg-slate-100 px-2 py-0.5 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        {isEditing ? 'Xong' : 'Sửa'}
                      </button>
                    </div>
                  </div>

                  {/* Mục 5.4: Bố cục 2 cột ngang 65% / 33% khi câu có hình vẽ/đồ thị (KHÔNG caption) */}
                  {hasSideFigure ? (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                      <div className="sm:col-span-8">{stemAndOptions}</div>
                      <div className="sm:col-span-4 flex flex-col items-center gap-2">
                        {sideFigs.map(renderFigNode)}
                      </div>
                    </div>
                  ) : (
                    <>
                      {stemAndOptions}
                      {sideFigs.length > 0 && (
                        <div className="my-2 flex flex-col items-center gap-2">
                          {sideFigs.map(renderFigNode)}
                        </div>
                      )}
                    </>
                  )}

                  {/* Correct Answer & Explanation Footer */}
                  <div className="pt-1 text-xs text-slate-600 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-slate-100">
                    <span>
                      <strong className="text-emerald-700">Đáp án:</strong>{' '}
                      {Array.isArray(block.correctAnswer)
                        ? block.correctAnswer.join(' | ')
                        : String(block.correctAnswer || 'Chưa xác định')}
                    </span>
                    {block.explanationMarkdown && (
                      <span className="text-slate-500">
                        • <RichStemText text={block.explanationMarkdown} />
                      </span>
                    )}
                  </div>
                </div>
              );
            }

            return null;
          })}
        </div>

        {ast.footerNote && (
          <div className="mt-6 pt-3 text-center text-xs font-bold tracking-wider text-slate-700">
            {ast.footerNote}
          </div>
        )}
      </div>

      {/* Modal Xác nhận Lưu file .docx tạm 24 giờ vào Tài khoản -> Thư viện của tôi */}
      {confirmSaveOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Xác nhận lưu file vào App</h3>
                  <p className="text-xs text-slate-500">Lưu trữ tạm trong Tài khoản → Thư viện của tôi</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmSaveOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 space-y-1.5">
              <div className="font-extrabold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                Thời gian tồn tại tối đa: 24 giờ
              </div>
              <p className="leading-relaxed">
                File <strong>.docx</strong> giữ nguyên bố cục sẽ được lưu trong mục{' '}
                <strong>Tài khoản → Thư viện của tôi</strong> kèm thanh đếm ngược thời gian thực để bạn tải về bất cứ lúc nào.
              </p>
              <p className="font-semibold text-amber-800">
                Dự kiến tự động xóa lúc:{' '}
                {new Date(Date.now() + 24 * 60 * 60 * 1000).toLocaleString('vi-VN')}
              </p>
            </div>

            <div className="space-y-2 text-xs text-slate-700">
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 border border-slate-200">
                <span className="text-slate-500 font-semibold">Tên bộ đề:</span>
                <span className="font-bold text-slate-900 max-w-[230px] truncate">{ast.title || 'Đề thi số hóa'}</span>
              </div>
              <label className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeAnswersDocx}
                  onChange={(e) => setIncludeAnswersDocx(e.target.checked)}
                  className="rounded accent-[#008080]"
                />
                <span className="font-semibold text-slate-800">Lưu file .docx kèm Bảng đáp án &amp; Hướng dẫn giải</span>
              </label>
            </div>

            {savingDocx ? (
              <div className="flex justify-center pt-2">
                <AiStatusPill contextKey="save_changes" size="sm" />
              </div>
            ) : (
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={savingDocx}
                  onClick={() => setConfirmSaveOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={savingDocx}
                  onClick={async () => {
                    if (typeof onSaveDocxToApp === 'function') {
                      const ok = await onSaveDocxToApp({ includeAnswers: includeAnswersDocx });
                      if (ok) setConfirmSaveOpen(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#0F2429] to-[#008080] hover:opacity-95 text-white text-xs font-extrabold shadow-sm cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  Xác nhận lưu (24 giờ)
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      <DiagramSpecEditorModal
        open={Boolean(editingFigureTarget)}
        figure={editingFigureTarget?.figure || null}
        questionStem={editingFigureTarget?.questionStem || ''}
        onClose={() => setEditingFigureTarget(null)}
        onSave={(updatedFig) => {
          if (!editingFigureTarget) return;
          const { blockId, figureIndex } = editingFigureTarget;
          if (figureIndex === null) {
            updateBlock(blockId, (b) => ({ ...b, ...updatedFig }));
          } else {
            updateBlock(blockId, (q) => {
              const nextFigs = [...(q.inlineFigures || [])];
              nextFigs[figureIndex] = updatedFig;
              return { ...q, inlineFigures: nextFigs };
            });
          }
          setEditingFigureTarget(null);
        }}
      />
    </div>
  );
}
