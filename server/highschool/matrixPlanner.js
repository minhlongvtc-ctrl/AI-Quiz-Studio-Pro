/**
 * Deterministic Matrix & Specification Planner cho Cấp THPT (Lớp 10–12)
 * Hỗ trợ cả Kiểm tra định kì (CV 7991) & Thi thử Tốt nghiệp THPT (QĐ 764).
 */

function distributeAcrossTopics(totalCount, topicCount) {
  const out = new Array(topicCount).fill(0);
  if (totalCount <= 0 || topicCount <= 0) return out;
  const base = Math.floor(totalCount / topicCount);
  let rem = totalCount % topicCount;
  for (let i = 0; i < topicCount; i++) {
    out[i] = base + (rem > 0 ? 1 : 0);
    if (rem > 0) rem -= 1;
  }
  return out;
}

function buildHighSchoolMatrixAndSpec(policy) {
  const strands = policy.strands || ['Chủ đề trọng tâm THPT'];
  const parts = policy.blueprint.parts || [];
  const rows = [];
  const specRows = [];

  const partDistributions = {};
  for (const part of parts) {
    partDistributions[part.key] = distributeAcrossTopics(part.count, strands.length);
  }

  let runningPts = 0;
  strands.forEach((topic, idx) => {
    const countsByPart = {};
    let topicPoints = 0;

    for (const part of parts) {
      const c = partDistributions[part.key][idx] || 0;
      countsByPart[part.key] = c;
      topicPoints += c * (part.pointsEach || 0);
    }

    // Khớp chính xác tổng 10.00 ở dòng cuối nếu có sai số làm tròn (VD: Ngữ văn 3 câu = 10đ)
    if (idx === strands.length - 1 && policy.blueprint.totalPoints > 0) {
      topicPoints = Math.max(0, Math.round((policy.blueprint.totalPoints - runningPts) * 100) / 100);
    } else {
      topicPoints = Math.round(topicPoints * 100) / 100;
      runningPts = Math.round((runningPts + topicPoints) * 100) / 100;
    }

    const knowPts = Math.round(topicPoints * 0.4 * 100) / 100;
    const understandPts = Math.round(topicPoints * 0.3 * 100) / 100;
    const applyPts = Math.max(0, Math.round((topicPoints - knowPts - understandPts) * 100) / 100);

    rows.push({
      order: idx + 1,
      topic,
      countsByPart,
      levelPoints: {
        know: knowPts,
        understand: understandPts,
        apply: applyPts
      },
      totalPoints: topicPoints,
      percent: policy.blueprint.totalPoints > 0
        ? Math.round((topicPoints / policy.blueprint.totalPoints) * 100)
        : 0
    });

    specRows.push({
      order: idx + 1,
      topic,
      requirements: {
        know: `Nhận biết chính xác khái niệm, định lí, công thức và dữ kiện thuộc chuyên đề "${topic}".`,
        understand: `Phân tích, suy luận, biến đổi biểu thức hoặc giải thích bản chất vấn đề thuộc "${topic}".`,
        apply: `Vận dụng tổng hợp kiến thức "${topic}" để giải quyết bài toán liên môn hoặc tình huống thực tiễn.`
      },
      countsByPart
    });
  });

  const totalPoints = Math.round(rows.reduce((acc, r) => acc + r.totalPoints, 0) * 100) / 100;

  return {
    matrix: {
      title: `MA TRẬN ĐỀ ${policy.termLabel} — MÔN ${policy.subjectName.toUpperCase()} LỚP ${policy.grade}`,
      regulations: policy.regulations,
      assessmentScale: policy.blueprint.assessmentScale,
      cognitiveRatios: policy.blueprint.cognitiveRatios,
      orientationLabel: policy.orientationLabel || '',
      parts: parts.map((p) => ({
        key: p.key,
        label: p.label,
        count: p.count,
        pointsEach: p.pointsEach,
        totalPoints: p.totalPoints
      })),
      rows,
      totalPoints
    },
    specification: {
      title: `BẢN ĐẶC TẢ ĐỀ ${policy.termLabel} — MÔN ${policy.subjectName.toUpperCase()} LỚP ${policy.grade}`,
      regulations: policy.regulations,
      rows: specRows
    }
  };
}

module.exports = {
  buildHighSchoolMatrixAndSpec
};
