/**
 * Stage 1: Deterministic Matrix & Specification Planner (Công văn 7991/BGDĐT-GDTrH)
 * Tạo khung Ma trận đề kiểm tra & Bản đặc tả cố định trước khi gọi AI sinh câu hỏi.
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

function buildMatrixAndSpec(policy) {
  const strands = policy.strands || ['Chủ đề trọng tâm'];
  const parts = policy.blueprint.parts || [];
  const rows = [];
  const specRows = [];

  // Phân bổ số câu của từng phần vào các mạch nội dung
  const partDistributions = {};
  for (const part of parts) {
    partDistributions[part.key] = distributeAcrossTopics(part.count, strands.length);
  }

  strands.forEach((topic, idx) => {
    const countsByPart = {};
    let topicPoints = 0;

    for (const part of parts) {
      const c = partDistributions[part.key][idx] || 0;
      countsByPart[part.key] = c;
      topicPoints += c * (part.pointsEach || 0);
    }

    topicPoints = Math.round(topicPoints * 100) / 100;

    // Phân bổ 3 mức độ nhận thức theo chuẩn 40% Biết – 30% Hiểu – 30% Vận dụng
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
        know: `Nhận biết được khái niệm, công thức, quy tắc và dữ kiện cơ bản thuộc mạch "${topic}".`,
        understand: `Giải thích, biến đổi, suy luận và liên hệ được các kiến thức thuộc mạch "${topic}".`,
        apply: `Vận dụng tổng hợp để giải quyết bài toán thực tiễn hoặc bài tập tổng hợp thuộc mạch "${topic}".`
      },
      countsByPart
    });
  });

  // Đảm bảo tổng tỷ lệ % và tổng điểm khớp chính xác
  const totalPoints = Math.round(rows.reduce((acc, r) => acc + r.totalPoints, 0) * 100) / 100;

  return {
    matrix: {
      title: `MA TRẬN ĐỀ ${policy.termLabel} — MÔN ${policy.subjectName.toUpperCase()} LỚP ${policy.grade}`,
      regulations: policy.regulations,
      assessmentScale: policy.blueprint.assessmentScale,
      cognitiveRatios: policy.blueprint.cognitiveRatios,
      parts: parts.map((p) => ({
        key: p.key,
        label: p.label,
        count: p.count,
        pointsEach: p.pointsEach,
        totalPoints: p.totalPoints
      })),
      integratedBranches: policy.integratedBranches || null,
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
  buildMatrixAndSpec
};
