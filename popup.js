const GAS_GEMINI_URL = "https://script.google.com/macros/s/AKfycbzydeDbnSzCh8nWfqhrb5ru5N4PBpZJfdjIchZfx2UCKDCQYiIpdU8N9LH4L5cpwcUn7Q/exec";
let REAL_DATA = { history: [] };
let ML_SCORES = null;

const BONG_DUONG = {'0':'5','1':'6','2':'7','3':'8','4':'9','5':'0','6':'1','7':'2','8':'3','9':'4'};
const BONG_AM = {'0':'7','1':'4','2':'9','3':'6','4':'1','5':'8','6':'3','7':'0','8':'5','9':'2'};

document.addEventListener("DOMContentLoaded", () => {
  setTodayDefault();
  document.getElementById("btnXemKQ").addEventListener("click", handleFetchData);
  document.getElementById("btnPhanTich").addEventListener("click", handlePredictions);
});

function setTodayDefault() {
  const today = new Date();
  document.getElementById("datePicker").value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
}

async function handleFetchData() {
  document.getElementById("predictSection").style.display = "none";
  document.getElementById("resultSection").style.display = "block";
  const dateVal = document.getElementById("datePicker").value;
  if (!dateVal) return;

  const [year, month, day] = dateVal.split("-").map(Number);
  const targetDateStr = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
  const regCode = "xs" + document.getElementById("regionSelect").value;

  const contentBox = document.getElementById("resultContent");
  contentBox.innerHTML = `<div class="loading-msg">⚡ Đang tải gói dữ liệu tĩnh từ GitHub...</div>`;

  try {
    let res = await fetch(`data_${regCode}.json?t=${Date.now()}`);
    if (!res.ok) throw new Error("Chưa có file dữ liệu. Vui lòng bấm Run trên Google Apps Script.");

    let rawData = await res.json();
    let targetTime = new Date(year, month - 1, day).getTime();

    let startIndex = rawData.findIndex(d => {
      let parts = d.date.split("/");
      return new Date(parts[2], parts[1] - 1, parts[0]).getTime() <= targetTime;
    });

    if (startIndex === -1) {
      contentBox.innerHTML = `<div class="loading-msg" style="color:#b91c1c;">⚠️ Không tìm thấy dữ liệu (Ngày nghỉ hoặc hệ thống chưa cập nhật).</div>`;
      return;
    }

    let targetData = rawData.slice(startIndex, startIndex + 90);
    let processedHistory = [];
    const parser = new DOMParser();

    for (let item of targetData) {
      if (item.prizes && item.htmlTable) {
        processedHistory.push(item);
        continue;
      }

      const doc = parser.parseFromString(item.html, "text/html");
      const tables = doc.querySelectorAll("table");
      let targetTable = null;

      for (let tbl of tables) {
        let t = tbl.textContent.toLowerCase();
        if (t.includes("tiền thưởng") || t.includes("sl giải")) continue;
        if (t.includes("đầu") && t.includes("đuôi") && !t.includes("g.1") && !t.includes("giải nhất") && !t.includes("g1")) continue;

        let hasDB = t.includes("đặc biệt") || t.includes("giải đb") || t.includes("g.đb") || t.includes("đb");
        let hasOtherPrize = t.includes("g.8") || t.includes("g.7") || t.includes("g7") || t.includes("giải bảy") || t.includes("g.1") || t.includes("giải nhất");

        if (hasDB && hasOtherPrize) {
          targetTable = tbl;
          break;
        }
      }

      if (targetTable) {
        let dayData = { date: item.date, prizes: [], htmlTable: "" };
        const rows = targetTable.querySelectorAll("tr");
        let cleanHtml = '<table class="clean-table">';

        rows.forEach((tr, idx) => {
          if (tr.closest('thead') && idx > 0) return;
          let cells = tr.querySelectorAll("th, td");
          if (cells.length < 2) return;
          let rowHtml = "<tr>";
          let isDBRow = false;

          cells.forEach((cell, ci) => {
            let text = cell.textContent.replace(/\n/g, ' ').trim();
            if (idx === 0 || cell.tagName === "TH") {
              rowHtml += `<th>${text}</th>`;
            } else {
              if (ci === 0) {
                rowHtml += `<td class="prize-name">${text}</td>`;
                if (text.toLowerCase().includes("đặc biệt") || text.toLowerCase().includes("đb") || text.toLowerCase().includes("gđb")) isDBRow = true;
              } else {
                let nums = text.split(/[\s,.-]+/).filter(n => !isNaN(n) && n.length > 0);
                rowHtml += `<td class="prize-number">`;
                nums.forEach(n => {
                  rowHtml += `<span class="num-pill">${n}</span>`;
                  dayData.prizes.push(n.replace(/\D/g, ''));
                });
                rowHtml += `</td>`;
              }
            }
          });
          rowHtml += "</tr>";
          if (isDBRow) rowHtml = rowHtml.replace('<tr>', '<tr class="row-db">');
          cleanHtml += rowHtml;
        });
        cleanHtml += '</table>';
        dayData.htmlTable = `<div style="overflow-x: auto; -webkit-overflow-scrolling: touch; width: 100%; padding-bottom: 10px;">${cleanHtml}</div>`;
        processedHistory.push(dayData);
      }
    }

    if (processedHistory.length === 0) throw new Error("Không thể trích xuất dữ liệu xổ số từ HTML tĩnh.");

    REAL_DATA.history = processedHistory;

    // Tải thêm điểm xác suất từ mô hình Machine Learning Python (nếu có)
    try {
      let mlRes = await fetch(`ml_predict_${regCode}.json?t=${Date.now()}`);
      ML_SCORES = mlRes.ok ? (await mlRes.json()).ml_scores : null;
    } catch {
      ML_SCORES = null;
    }

    let actualDate = REAL_DATA.history[0].date;
    let msg = `✅ Đã load trực tiếp ${REAL_DATA.history.length} ngày từ GitHub${ML_SCORES ? ' (+ Dữ liệu ML Python)' : ''}!`;
    if (actualDate !== targetDateStr) {
      msg = `⚠️ Đã lùi mốc từ ${targetDateStr} về ${actualDate} vì đài chưa quay.`;
    }

    contentBox.innerHTML = `
      <div style="text-align:center; padding:10px; color:#166534; font-weight:bold; background:#dcfce7; margin-bottom:10px; border-radius:6px;">${msg}</div>
      <div style="text-align:center; padding:12px; margin-bottom:15px; border-radius:6px; background:#fff5f5; border: 2px dashed #fca5a5; color: #b91c1c; font-size: 1.6rem; font-weight: 800; text-transform: uppercase;">
        📅 KẾT QUẢ XỔ SỐ NGÀY: ${actualDate}
      </div>
      ${REAL_DATA.history[0].htmlTable}
    `;
  } catch (error) {
    contentBox.innerHTML = `<div class="loading-msg" style="color:#b91c1c;">⚠️ Lỗi nạp dữ liệu: ${error.message}</div>`;
  }
}

// =========================================================================
// CÁC HÀM TOÁN HỌC & CHUẨN HÓA (Z-SCORE, BỘ SỐ, PASCAL, MA TRẬN)
// =========================================================================
function initDict() {
  let d = {};
  for (let i = 0; i < 100; i++) d[i.toString().padStart(2, '0')] = 0;
  return d;
}

function toZScore(dict) {
  let vals = Object.values(dict);
  let mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  let variance = vals.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / vals.length;
  let std = Math.sqrt(variance) || 1;
  let res = {};
  for (let k in dict) res[k] = (dict[k] - mean) / std;
  return res;
}

function getBo(numStr) {
  let a = Math.min(parseInt(numStr[0]), parseInt(BONG_DUONG[numStr[0]]));
  let b = Math.min(parseInt(numStr[1]), parseInt(BONG_DUONG[numStr[1]]));
  return a <= b ? `${a}${b}` : `${b}${a}`;
}

function computePascal(str) {
  let cur = (str || "00000").split('').map(n => parseInt(n, 10) || 0);
  while (cur.length > 2) {
    let nxt = [];
    for (let i = 0; i < cur.length - 1; i++) nxt.push((cur[i] + cur[i + 1]) % 10);
    cur = nxt;
  }
  return cur.join('');
}

function computeMatrix(str1, str2) {
  let s1 = (str1 || "00000").padStart(5, '0').slice(-5);
  let s2 = (str2 || "00000").padStart(5, '0').slice(-5);
  let v1 = s1.split('').map(Number), v2 = s2.split('').map(Number);
  let dot = 0;
  for (let i = 0; i < 5; i++) dot += (v1[i] * v2[4 - i]);
  return `${Math.floor(dot / 10) % 10}${dot % 10}`;
}

function getBong(numStr, type) {
  if (!numStr || numStr.length !== 2) return "00";
  let bmap = type === 'duong' ? BONG_DUONG : BONG_AM;
  return bmap[numStr[0]] + bmap[numStr[1]];
}

function getSum(numStr) {
  if (!numStr || numStr.length !== 2) return 0;
  return (parseInt(numStr[0]) + parseInt(numStr[1])) % 10;
}

function normalizeScores(scoresDict) {
  let vals = Object.values(scoresDict);
  let minVal = Math.min(...vals), maxVal = Math.max(...vals);
  let range = (maxVal - minVal) || 1;
  let arr = [];
  for (let k in scoresDict) {
    let norm = Math.round(((scoresDict[k] - minVal) / range) * 85 + 15);
    arr.push({ num: k, score: norm, raw: scoresDict[k] });
  }
  arr.sort((a, b) => b.raw - a.raw);
  if (arr.length > 0) arr[0].score = 100;
  return arr;
}

// =========================================================================
// TỰ HỌC TRỌNG SỐ ĐỘNG THEO PHONG ĐỘ 7 NGÀY GẦN NHẤT
// =========================================================================
function calcDynamicWeights(subDicts, history, isDe = false) {
  let hits = subDicts.map(() => 1);
  let days = Math.min(7, history.length - 10);

  for (let d = 1; d <= days; d++) {
    let actualSet = new Set(history[d - 1].prizes.filter(p => p && p.length >= 2).map(p => p.slice(-2)));
    let actualDe = (history[d - 1].prizes[0] || "").slice(-2);

    subDicts.forEach((dict, idx) => {
      let top = Object.entries(dict).sort((a, b) => b[1] - a[1]).slice(0, isDe ? 20 : 5).map(x => x[0]);
      if (isDe ? top.includes(actualDe) : top.some(n => actualSet.has(n))) hits[idx] += 2;
    });
  }
  let sum = hits.reduce((a, b) => a + b, 0);
  return hits.map(h => h / sum);
}

// =========================================================================
// LÕI THUẬT TOÁN ENSEMBLE ĐỘNG + GỘP ML PYTHON
// =========================================================================
function computeEnsembleForOffset(history, offset = 0) {
  const subHist = history.slice(offset);
  const winningPairsByDay = subHist.map(day => {
    let wSet = new Set();
    if (day.prizes) day.prizes.forEach(p => { if (p && p.length >= 2) wSet.add(p.slice(-2)); });
    return wSet;
  });
  const deByDay = subHist.map(day => (day.prizes && day.prizes[0] && day.prizes[0].length >= 2) ? day.prizes[0].slice(-2) : "");

  let sLo_Decay = initDict(), sLo_CoOccur = initDict(), sLo_NB = initDict(), sLo_Gap = initDict(), sLo_Bridge = initDict();
  let sDe_Decay = initDict(), sDe_Markov = initDict(), sDe_Intersect = initDict(), sDe_Classic = initDict();

  // 1. TIME-DECAY (EWMA)
  let headFreq = Array(10).fill(0), tailFreq = Array(10).fill(0);
  subHist.forEach((day, d) => {
    let w = Math.exp(-0.06 * d);
    if (day.prizes) day.prizes.forEach(p => {
      if (p && p.length >= 2) {
        let pair = p.slice(-2);
        headFreq[parseInt(pair[0])] += w;
        tailFreq[parseInt(pair[1])] += w;
      }
    });
  });
  for (let i = 0; i < 100; i++) {
    let nStr = i.toString().padStart(2, '0');
    let val = headFreq[parseInt(nStr[0])] + tailFreq[parseInt(nStr[1])];
    sLo_Decay[nStr] = val;
    sDe_Decay[nStr] = val;
  }

  // 2. MA TRẬN ĐỒNG XUẤT HIỆN (CO-OCCURRENCE 100x100)
  let countA = {}, coHits = {};
  for (let d = 1; d < subHist.length; d++) {
    winningPairsByDay[d].forEach(a => {
      countA[a] = (countA[a] || 0) + 1;
      if (!coHits[a]) coHits[a] = {};
      winningPairsByDay[d - 1].forEach(b => {
        coHits[a][b] = (coHits[a][b] || 0) + 1;
      });
    });
  }
  winningPairsByDay[0].forEach(a => {
    if (coHits[a] && countA[a]) {
      for (let b in coHits[a]) {
        sLo_CoOccur[b] += coHits[a][b] / (countA[a] + 2);
      }
    }
  });

  // 3. PHÂN LOẠI NAIVE BAYES
  let hitStats = { total: 1, f1: [1, 1], f2: [1, 1, 1], f3: [1, 1, 1] };
  let missStats = { total: 1, f1: [1, 1], f2: [1, 1, 1], f3: [1, 1, 1] };

  const getFeatures = (nStr, dayIdx) => {
    let f1 = winningPairsByDay[dayIdx].has(nStr) ? 1 : 0;
    let freq7 = 0;
    for (let k = dayIdx; k < Math.min(dayIdx + 7, subHist.length); k++) {
      if (winningPairsByDay[k].has(nStr)) freq7++;
    }
    let f2 = freq7 === 0 ? 0 : (freq7 <= 2 ? 1 : 2);
    let gap = 15;
    for (let k = dayIdx; k < Math.min(dayIdx + 15, subHist.length); k++) {
      if (winningPairsByDay[k].has(nStr)) { gap = k - dayIdx; break; }
    }
    let f3 = gap <= 3 ? 0 : (gap <= 10 ? 1 : 2);
    return [f1, f2, f3];
  };

  let trainLimit = Math.min(subHist.length - 8, 45);
  for (let d = 1; d < trainLimit; d++) {
    for (let i = 0; i < 100; i++) {
      let nStr = i.toString().padStart(2, '0');
      let [f1, f2, f3] = getFeatures(nStr, d);
      let st = winningPairsByDay[d - 1].has(nStr) ? hitStats : missStats;
      st.total++; st.f1[f1]++; st.f2[f2]++; st.f3[f3]++;
    }
  }
  for (let i = 0; i < 100; i++) {
    let nStr = i.toString().padStart(2, '0');
    let [f1, f2, f3] = getFeatures(nStr, 0);
    let pHit = (hitStats.f1[f1] / hitStats.total) * (hitStats.f2[f2] / hitStats.total) * (hitStats.f3[f3] / hitStats.total);
    let pMiss = (missStats.f1[f1] / missStats.total) * (missStats.f2[f2] / missStats.total) * (missStats.f3[f3] / missStats.total);
    sLo_NB[nStr] = pHit / (pHit + pMiss + 1e-9);
  }

  // 4. PHÂN TÍCH LÔ GAN & NHỊP RƠI
  for (let i = 0; i < 100; i++) {
    let nStr = i.toString().padStart(2, '0');
    let appearDays = [];
    for (let d = 0; d < subHist.length; d++) if (winningPairsByDay[d].has(nStr)) appearDays.push(d);
    let currentGap = appearDays.length > 0 ? appearDays[0] : subHist.length;
    let avgGap = appearDays.length >= 2 ? (appearDays[appearDays.length - 1] - appearDays[0]) / (appearDays.length - 1) : 0;
    if (currentGap >= 15) sLo_Gap[nStr] = -2;
    else if (avgGap > 0 && Math.abs(currentGap - avgGap) <= 1.2) sLo_Gap[nStr] = 2;
  }

  // 5. GIAO THOA CHẠM – TỔNG – BỘ CHO ĐẶC BIỆT (30 NGÀY)
  let touchScore = Array(10).fill(0), sumScore = Array(10).fill(0), boScore = {};
  let limitDe = Math.min(30, subHist.length);
  for (let d = 0; d < limitDe; d++) {
    let de = deByDay[d];
    if (!de) continue;
    let w = Math.exp(-0.08 * d);
    touchScore[parseInt(de[0])] += w;
    if (de[1] !== de[0]) touchScore[parseInt(de[1])] += w;
    sumScore[getSum(de)] += w;
    let bo = getBo(de);
    boScore[bo] = (boScore[bo] || 0) + w;
  }
  let topTouches = new Set([...touchScore.keys()].sort((a, b) => touchScore[b] - touchScore[a]).slice(0, 4));
  let topSums = new Set([...sumScore.keys()].sort((a, b) => sumScore[b] - sumScore[a]).slice(0, 4));

  for (let i = 0; i < 100; i++) {
    let nStr = i.toString().padStart(2, '0');
    let d1 = parseInt(nStr[0]), d2 = parseInt(nStr[1]), sm = getSum(nStr), bo = getBo(nStr);
    let base = touchScore[d1] + touchScore[d2] + sumScore[sm] * 1.5 + (boScore[bo] || 0) * 1.2;
    if ((topTouches.has(d1) || topTouches.has(d2)) && topSums.has(sm)) base += 3.0;
    sDe_Intersect[nStr] = base;
  }

  // 6. BẠC NHỚ MARKOV + BÓNG + CẦU GHÉP + PASCAL/MA TRẬN
  let deT0 = deByDay[0], sumT0 = deT0 ? getSum(deT0) : -1;
  if (deT0.length === 2) {
    for (let d = 1; d < subHist.length; d++) {
      let pastDe = deByDay[d];
      if (!pastDe) continue;
      if (pastDe === deT0 && deByDay[d - 1]) sDe_Markov[deByDay[d - 1]] += 5;
      else if (getSum(pastDe) === sumT0 && deByDay[d - 1]) sDe_Markov[deByDay[d - 1]] += 1.5;
    }
    sDe_Classic[getBong(deT0, 'duong')] += 4;
    sDe_Classic[getBong(deT0, 'am')] += 3;
    sDe_Classic[deT0.split('').reverse().join('')] += 2;
    for (let i = 0; i < 100; i++) {
      let nStr = i.toString().padStart(2, '0');
      if (getSum(nStr) === sumT0 && nStr !== deT0) sDe_Classic[nStr] += 1.2;
    }
  }

  let numPrizes = subHist[0].prizes ? subHist[0].prizes.length : 0;
  for (let i = 0; i < numPrizes - 1; i++) {
    let streakP = 0, streakM = 0;
    for (let d = 1; d < Math.min(15, subHist.length); d++) {
      let pA = subHist[d].prizes[i], pB = subHist[d].prizes[i + 1];
      if (!pA || !pB) break;
      let predP = computePascal(pA.toString() + pB.toString());
      if (winningPairsByDay[d - 1].has(predP) || winningPairsByDay[d - 1].has(predP.split('').reverse().join(''))) streakP++; else break;
    }
    for (let d = 1; d < Math.min(15, subHist.length); d++) {
      let pA = subHist[d].prizes[i], pB = subHist[d].prizes[i + 1];
      if (!pA || !pB) break;
      let predM = computeMatrix(pA.toString(), pB.toString());
      if (winningPairsByDay[d - 1].has(predM) || winningPairsByDay[d - 1].has(predM.split('').reverse().join(''))) streakM++; else break;
    }
    let pA_T0 = (subHist[0].prizes[i] || "").toString(), pB_T0 = (subHist[0].prizes[i + 1] || "").toString();
    if (streakP >= 2) sDe_Classic[computePascal(pA_T0 + pB_T0)] += streakP;
    if (streakM >= 2) {
      let predM = computeMatrix(pA_T0, pB_T0);
      sLo_Bridge[predM] += streakM * 2;
      sLo_Bridge[predM.split('').reverse().join('')] += streakM;
    }
  }

  // 7. CHUẨN HÓA Z-SCORE + TRỌNG SỐ ĐỘNG + GỘP ML PYTHON
  let zLoArr = [toZScore(sLo_Decay), toZScore(sLo_CoOccur), toZScore(sLo_NB), toZScore(sLo_Gap), toZScore(sLo_Bridge)];
  let zDeArr = [toZScore(sDe_Decay), toZScore(sDe_Markov), toZScore(sDe_Intersect), toZScore(sDe_Classic)];

  let wLo = offset === 0 ? calcDynamicWeights(zLoArr, history, false) : [0.25, 0.25, 0.20, 0.15, 0.15];
  let wDe = offset === 0 ? calcDynamicWeights(zDeArr, history, true) : [0.15, 0.25, 0.35, 0.25];
  let zML = (offset === 0 && ML_SCORES) ? toZScore(ML_SCORES) : null;

  let finalLo = {}, finalDe = {};
  for (let i = 0; i < 100; i++) {
    let k = i.toString().padStart(2, '0');
    let ensLo = zLoArr.reduce((acc, z, idx) => acc + wLo[idx] * z[k], 0);
    let ensDe = zDeArr.reduce((acc, z, idx) => acc + wDe[idx] * z[k], 0);

    finalLo[k] = zML ? (0.7 * ensLo + 0.3 * zML[k]) : ensLo;
    finalDe[k] = zML ? (0.7 * ensDe + 0.3 * zML[k]) : ensDe;
  }

  return { sortedLo: normalizeScores(finalLo), sortedDe: normalizeScores(finalDe) };
}

function runDynamicAnalysis() {
  try {
    const history = REAL_DATA.history;
    if (!history || history.length < 15) {
      document.getElementById("predictSection").innerHTML = `<div class="loading-msg" style="color:red;">⚠️ Cần ít nhất 15 ngày dữ liệu để chạy thuật toán ML.</div>`;
      return;
    }

    // CHẠY BACKTEST 7 NGÀY GẦN NHẤT
    let btDays = Math.min(7, history.length - 10);
    let hitLoTop3 = 0, hitDe36 = 0, hitDe64 = 0;
    for (let d = 1; d <= btDays; d++) {
      let btRes = computeEnsembleForOffset(history, d);
      let actualLoSet = new Set(history[d - 1].prizes.filter(p => p && p.length >= 2).map(p => p.slice(-2)));
      let actualDe = (history[d - 1].prizes[0] || "").slice(-2);

      let top3Lo = btRes.sortedLo.slice(0, 3).map(x => x.num);
      if (top3Lo.some(n => actualLoSet.has(n))) hitLoTop3++;
      if (btRes.sortedDe.slice(0, 36).some(x => x.num === actualDe)) hitDe36++;
      if (btRes.sortedDe.slice(0, 64).some(x => x.num === actualDe)) hitDe64++;
    }

    let btBox = document.getElementById("backtestStatsBox");
    if (!btBox) {
      btBox = document.createElement("div");
      btBox.id = "backtestStatsBox";
      btBox.style.cssText = "text-align:center; padding:10px 14px; margin-bottom:15px; border-radius:6px; background:rgba(255,255,255,0.95); border:1px solid #cbd5e1; color:#1e293b; font-size:1.05rem; font-weight:700; display:flex; flex-wrap:wrap; justify-content:center; gap:18px;";
      let titleEl = document.getElementById("predictTitle");
      if (titleEl) titleEl.insertAdjacentElement("afterend", btBox);
    }
    btBox.innerHTML = `
      <span style="color:#6b21a8;">📈 KIỂM CHỨNG ${btDays} NGÀY QUA:</span>
      <span>Top 3 Lô: <b style="color:#1e3a8a;">${hitLoTop3}/${btDays} ngày</b></span>
      <span>Dàn 36 Đề: <b style="color:#047857;">${hitDe36}/${btDays} ngày</b></span>
      <span>Dàn 64 Đề: <b style="color:#c92a2a;">${hitDe64}/${btDays} ngày</b></span>
    `;

    // CHẠY DỰ ĐOÁN CHÍNH THỨC CHO NGÀY MAI
    const { sortedLo, sortedDe } = computeEnsembleForOffset(history, 0);

    const getScoreHtml = (item, badgeClass) => `
      <div class="score-group">
        <span class="${badgeClass}">${item.num}</span>
        <span class="pts">${item.score} ⭐</span>
      </div>`;
    const getSimpleBadge = (num) => `<span class="badge-normal">${num}</span>`;

    document.getElementById("top1LoBox").innerHTML = getScoreHtml(sortedLo[0], 'badge-top1');
    document.getElementById("top23LoBox").innerHTML = getScoreHtml(sortedLo[1], 'badge-top2') + getScoreHtml(sortedLo[2], 'badge-top2');
    document.getElementById("top1DeBox").innerHTML = getScoreHtml(sortedDe[0], 'badge-top1');
    document.getElementById("top23DeBox").innerHTML = getScoreHtml(sortedDe[1], 'badge-top2') + getScoreHtml(sortedDe[2], 'badge-top2');

    [4, 10, 20, 36, 48, 52, 64].forEach(size => {
      let dan = sortedDe.slice(0, size).map(x => x.num).sort();
      let el = document.getElementById(`dan${size}DeBox`);
      if (el) el.innerHTML = dan.map(getSimpleBadge).join(' ');
    });

    // Tạo 3 càng & 4 càng
    let gdbT0 = (history[0].prizes[0] || "00000").toString().padStart(5, '0');
    let g1T0 = (history[0].prizes[1] || "00000").toString().padStart(5, '0');

    let tapHop3Cang = Array.from(new Set([gdbT0[2], g1T0[2], gdbT0[3], g1T0[3]])).filter(Boolean);
    let fallback3 = ['1', '3', '5', '7', '9'];
    while (tapHop3Cang.length < 4) tapHop3Cang = Array.from(new Set([...tapHop3Cang, fallback3.pop()]));
    let finalCang3 = tapHop3Cang.slice(0, 5).sort();

    let tapHop4Cang = Array.from(new Set([gdbT0[1], g1T0[1], gdbT0[0], g1T0[0]])).filter(Boolean);
    let fallback4 = ['2', '4', '6', '8', '0'];
    while (tapHop4Cang.length < 4) tapHop4Cang = Array.from(new Set([...tapHop4Cang, fallback4.pop()]));
    let finalCang4 = tapHop4Cang.slice(0, 4).sort();

    let renderCang = (arr) => arr.map(c => `<span class="badge-cang">${c}</span>`).join(' ');
    document.getElementById("cang3LoBox").innerHTML = renderCang(finalCang3);
    document.getElementById("cang4LoBox").innerHTML = renderCang(finalCang4);
    document.getElementById("cang3DeBox").innerHTML = renderCang(finalCang3);
    document.getElementById("cang4DeBox").innerHTML = renderCang(finalCang4);

    // KHU VỰC NÚT BẤM & PHÂN TÍCH ĐA CHIỀU GEMINI AI
    let aiBox = document.getElementById("geminiAiBox");
    if (!aiBox) {
      aiBox = document.createElement("div");
      aiBox.id = "geminiAiBox";
      aiBox.style.cssText = "margin-top:22px; padding:22px; border-radius:12px; background:#ffffff; border:3px solid #7c3aed; box-shadow:0 8px 24px rgba(0,0,0,0.25);";
      document.getElementById("predictSection").appendChild(aiBox);
    }
    aiBox.innerHTML = `
      <button id="btnAskGemini" style="width:100%; padding:16px; background:linear-gradient(90deg, #6d28d9, #9333ea); color:#fff; font-weight:800; border:none; border-radius:8px; cursor:pointer; font-size:1.25rem; letter-spacing:0.5px;">
        🤖 TỔNG HỢP PHẢN BIỆN & CHỐT SỐ GEMINI AI ${ML_SCORES ? '(Đã gộp ML Python)' : ''}
      </button>
      <div id="geminiOutput" style="margin-top:18px; line-height:1.8; color:#0f172a; font-size:1.2rem; text-align:left;"></div>
    `;

    const formatAiText = (text) => text
      .replace(/^### (.*$)/gim, '<h3 style="color:#6d28d9; font-size:1.35rem; margin:18px 0 10px; padding-bottom:6px; border-bottom:2px solid #e9d5ff;">$1</h3>')
      .replace(/\*\*(.*?)\*\*/g, '<strong style="color:#b91c1c;">$1</strong>')
      .replace(/^\* (.*$)/gim, '<div style="margin:6px 0 6px 14px;">• $1</div>')
      .replace(/^- (.*$)/gim, '<div style="margin:6px 0 6px 14px;">• $1</div>')
      .replace(/\n/g, '<br>');

    document.getElementById("btnAskGemini").onclick = async () => {
      const out = document.getElementById("geminiOutput");
      out.innerHTML = `<div style="text-align:center; padding:15px; color:#6d28d9; font-weight:bold;">⏳ Gemini AI đang phản biện đa chiều và chốt bộ số...</div>`;
      try {
        const payload = {
          region: document.getElementById("regionSelect").value.toUpperCase(),
          date: document.getElementById("predictTitle")?.textContent || "",
          backtest: `Top 3 Lô: ${hitLoTop3}/${btDays}, Dàn 36 Đề: ${hitDe36}/${btDays}`,
          topLo: sortedLo.slice(0, 15).map(x => `${x.num}(${x.score}đ)`),
          topDe: sortedDe.slice(0, 20).map(x => `${x.num}(${x.score}đ)`)
        };
        const res = await fetch(GAS_GEMINI_URL, {
          method: "POST",
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        out.innerHTML = data.ok ? formatAiText(data.analysis) : `<div style="color:#b91c1c; font-weight:bold;">⚠️ Lỗi AI: ${data.error}</div>`;
      } catch (e) {
        out.innerHTML = `<div style="color:#b91c1c; font-weight:bold;">⚠️ Không kết nối được Gemini: ${e.message}</div>`;
      }
    };

    document.getElementById("btnAskGemini").onclick = async () => {
      const out = document.getElementById("geminiOutput");
      out.innerHTML = "⏳ Gemini AI đang tổng hợp và phản biện đa chiều...";
      try {
        const payload = {
          region: document.getElementById("regionSelect").value.toUpperCase(),
          date: document.getElementById("predictTitle")?.textContent || "",
          backtest: `Top 3 Lô: ${hitLoTop3}/${btDays}, Dàn 36 Đề: ${hitDe36}/${btDays}`,
          topLo: sortedLo.slice(0, 15).map(x => `${x.num}(${x.score}đ)`),
          topDe: sortedDe.slice(0, 20).map(x => `${x.num}(${x.score}đ)`)
        };
        const res = await fetch(GAS_GEMINI_URL, {
          method: "POST",
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        out.innerHTML = data.ok ? data.analysis : `⚠️ Lỗi AI: ${data.error}`;
      } catch (e) {
        out.innerHTML = `⚠️ Không kết nối được Gemini: ${e.message}`;
      }
    };

  } catch (error) {
    document.getElementById("predictSection").innerHTML = `
      <div style="padding:20px; background:#fee2e2; color:#991b1b; border-radius:8px; font-weight:bold; border:2px solid #fca5a5;">
        ⚠️ LỖI THUẬT TOÁN: ${error.message}
      </div>`;
  }
}

function handlePredictions() {
  if (REAL_DATA.history.length === 0) {
    alert("Chưa có dữ liệu! Vui lòng bấm 'Quét Dữ Liệu' trước.");
    return;
  }
  document.getElementById("resultSection").style.display = "none";
  document.getElementById("predictSection").style.display = "block";

  const [day, month, year] = REAL_DATA.history[0].date.split("/").map(Number);
  let nextDay = new Date(year, month - 1, day + 1);
  let nextDayStr = `${String(nextDay.getDate()).padStart(2, '0')}/${String(nextDay.getMonth() + 1).padStart(2, '0')}/${nextDay.getFullYear()}`;
  let titleBox = document.getElementById("predictTitle");
  if (titleBox) titleBox.innerHTML = `🎯 KẾT QUẢ DỰ ĐOÁN NGÀY: ${nextDayStr}`;

  ["top1LoBox", "top23LoBox", "cang3LoBox", "cang4LoBox",
   "top1DeBox", "top23DeBox", "dan4DeBox", "dan10DeBox", "dan20DeBox", "dan36DeBox",
   "dan48DeBox", "dan52DeBox", "dan64DeBox",
   "cang3DeBox", "cang4DeBox"].forEach(id => {
    let el = document.getElementById(id);
    if (el) el.innerHTML = `<span style="color:#8b5cf6; font-size:14px; font-weight:bold;">Đang huấn luyện & tính điểm... ⭐</span>`;
  });

  setTimeout(() => { runDynamicAnalysis(); }, 100);
}
