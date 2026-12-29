let REAL_DATA = { history: [] };
const regionNames = { mb: "MIỀN BẮC", mn: "MIỀN NAM", mt: "MIỀN TRUNG" };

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
      // Hỗ trợ cả định dạng mới (có sẵn prizes/htmlTable) và định dạng cũ (raw html từ Apps Script)
      if (item.prizes && item.htmlTable) {
        processedHistory.push(item);
        continue;
      }

      const doc = parser.parseFromString(item.html, "text/html");
      const tables = doc.querySelectorAll("table");
      let targetTable = null;

      for (let tbl of tables) {
        let t = tbl.textContent.toLowerCase();
        // Bỏ qua bảng thống kê tiền thưởng hoặc bảng chỉ có Đầu - Đuôi (không có giải 1/giải 7)
        if (t.includes("tiền thưởng") || t.includes("sl giải")) continue;
        if (t.includes("đầu") && t.includes("đuôi") && !t.includes("g.1") && !t.includes("giải nhất") && !t.includes("g1")) continue;

        // Nhận diện bảng kết quả cho cả 3 miền (bổ sung G.7 / G7 / Giải bảy / G.1 cho Miền Bắc)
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
    let actualDate = REAL_DATA.history[0].date;

    let msg = `✅ Đã load trực tiếp ${REAL_DATA.history.length} ngày từ GitHub!`;
    if (actualDate !== targetDateStr) {
      msg = `⚠️ Đã lùi mốc từ ${targetDateStr} về ${actualDate} vì đài chưa quay.`;
    }

    contentBox.innerHTML = `
      <div style="text-align:center; padding:10px; color:#166534; font-weight:bold; background:#dcfce7; margin-bottom:10px; border-radius:6px;">
        ${msg}
      </div>
      <div style="text-align:center; padding:12px; margin-bottom:15px; border-radius:6px; background:#fff5f5; border: 2px dashed #fca5a5; color: #b91c1c; font-size: 1.6rem; font-weight: 800; text-transform: uppercase;">
        📅 KẾT QUẢ XỔ SỐ NGÀY: ${actualDate}
      </div>
      ${REAL_DATA.history[0].htmlTable}
    `;
  } catch (error) {
    contentBox.innerHTML = `<div class="loading-msg" style="color:#b91c1c;">⚠️ Lỗi nạp dữ liệu: ${error.message}</div>`;
  }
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
  let v1 = s1.split('').map(Number);
  let v2 = s2.split('').map(Number);
  let dot = 0;
  for (let i = 0; i < 5; i++) dot += (v1[i] * v2[4 - i]);
  return `${Math.floor(dot / 10) % 10}${dot % 10}`;
}

function getDigitAt(dayData, prizeIdx, charIdx) {
  if (!dayData || !dayData.prizes || !dayData.prizes[prizeIdx]) return null;
  let prizeStr = dayData.prizes[prizeIdx].toString();
  return charIdx < prizeStr.length ? prizeStr[charIdx] : null;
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
  let maxVal = 0;
  for (let k in scoresDict) if (scoresDict[k] > maxVal) maxVal = scoresDict[k];

  let arr = [];
  for (let k in scoresDict) {
    let raw = scoresDict[k];
    let norm = maxVal > 0 ? (raw / maxVal) * 100 : 0;
    if (norm === 100) norm = 100;
    else if (norm > 0) norm = Math.max(15, Math.floor(norm));
    else norm = Math.floor(Math.random() * 10) + 1;
    arr.push({ num: k, score: norm, raw: raw });
  }
  arr.sort((a, b) => b.raw - a.raw);
  if (arr.length > 0 && arr[0].raw > 0) arr[0].score = 100;
  return arr;
}

function runDynamicAnalysis() {
  try {
    const history = REAL_DATA.history;
    if (!history || history.length < 3) {
      document.getElementById("resultSection").innerHTML = `<div class="loading-msg" style="color:red;">⚠️ Cần ít nhất 3 ngày dữ liệu để phân tích.</div>`;
      return;
    }

    const winningPairsByDay = history.map(day => {
      let wSet = new Set();
      if (day.prizes) day.prizes.forEach(p => { if (p && p.length >= 2) wSet.add(p.slice(-2)); });
      return wSet;
    });
    const deByDay = history.map(day => (day.prizes && day.prizes[0] && day.prizes[0].length >= 2) ? day.prizes[0].slice(-2) : "");

    let scoresLo = {}, scoresDe = {};
    for (let i = 0; i < 100; i++) {
      let nStr = i.toString().padStart(2, '0');
      scoresLo[nStr] = 0;
      scoresDe[nStr] = 0;
    }

    // 1. TRỌNG SỐ SUY GIẢM THEO THỜI GIAN (TIME-DECAY)
    let headFreq = Array(10).fill(0), tailFreq = Array(10).fill(0);
    history.forEach((day, d) => {
      let weight = Math.exp(-0.05 * d);
      if (day.prizes) {
        day.prizes.forEach(p => {
          if (p && p.length >= 2) {
            let pair = p.slice(-2);
            headFreq[parseInt(pair[0])] += weight;
            tailFreq[parseInt(pair[1])] += weight;
          }
        });
      }
    });
    for (let i = 0; i < 100; i++) {
      let nStr = i.toString().padStart(2, '0');
      let h = parseInt(nStr[0]), t = parseInt(nStr[1]);
      scoresLo[nStr] += (headFreq[h] + tailFreq[t]) * 0.8;
      scoresDe[nStr] += (headFreq[h] + tailFreq[t]) * 0.2;
    }

    // 2. BẠC NHỚ THỐNG KÊ (MARKOV BẬC 1)
    let deT0 = deByDay[0];
    let sumT0 = deT0 ? getSum(deT0) : -1;
    if (deT0.length === 2) {
      for (let d = 1; d < history.length; d++) {
        let pastDe = deByDay[d];
        if (!pastDe) continue;
        if (pastDe === deT0) {
          winningPairsByDay[d - 1].forEach(p => { scoresLo[p] += 12; });
          if (deByDay[d - 1]) scoresDe[deByDay[d - 1]] += 25;
        } else if (getSum(pastDe) === sumT0) {
          winningPairsByDay[d - 1].forEach(p => { scoresLo[p] += 2; });
          if (deByDay[d - 1]) scoresDe[deByDay[d - 1]] += 8;
        }
      }
    }

    // 3. PHÂN TÍCH LÔ GAN & NHỊP RƠI (GAP ANALYSIS)
    for (let i = 0; i < 100; i++) {
      let nStr = i.toString().padStart(2, '0');
      let appearDays = [];
      for (let d = 0; d < history.length; d++) {
        if (winningPairsByDay[d].has(nStr)) appearDays.push(d);
      }
      let currentGap = appearDays.length > 0 ? appearDays[0] : history.length;
      let avgGap = 0;
      if (appearDays.length >= 2) {
        let totalGap = 0;
        for (let k = 0; k < appearDays.length - 1; k++) totalGap += (appearDays[k + 1] - appearDays[k]);
        avgGap = totalGap / (appearDays.length - 1);
      }
      if (currentGap >= 15) scoresLo[nStr] = Math.max(0, scoresLo[nStr] - 12);
      else if (avgGap > 0 && Math.abs(currentGap - avgGap) <= 1.2) scoresLo[nStr] += 10;
    }

    // 4. TỰ KIỂM CHỨNG TRỌNG SỐ 7 NGÀY (ROLLING BACKTESTING)
    let testDays = Math.min(7, history.length - 2);
    let hitsBong = 0, hitsPascal = 0, hitsMatrix = 0;
    for (let d = 1; d <= testDays; d++) {
      let prevDe = deByDay[d], actualNextLo = winningPairsByDay[d - 1], actualNextDe = deByDay[d - 1];
      if (prevDe && actualNextDe) {
        if (actualNextDe === getBong(prevDe, 'duong') || actualNextDe === getBong(prevDe, 'am') || getSum(actualNextDe) === getSum(prevDe)) hitsBong++;
      }
      let p0 = history[d].prizes[0], p1 = history[d].prizes[1];
      if (p0 && p1) {
        let predP = computePascal(p0.toString() + p1.toString());
        if (actualNextLo.has(predP) || actualNextLo.has(predP.split('').reverse().join(''))) hitsPascal++;
        let predM = computeMatrix(p0.toString(), p1.toString());
        if (actualNextLo.has(predM) || actualNextLo.has(predM.split('').reverse().join(''))) hitsMatrix++;
      }
    }
    let wBong = 0.5 + (hitsBong / Math.max(1, testDays)) * 2.0;
    let wPascal = 0.4 + (hitsPascal / Math.max(1, testDays)) * 2.0;
    let wMatrix = 0.4 + (hitsMatrix / Math.max(1, testDays)) * 2.0;

    // Áp dụng Bóng + Tổng (nhân hệ số wBong)
    if (deT0.length === 2) {
      scoresDe[getBong(deT0, 'duong')] += 20 * wBong;
      scoresDe[getBong(deT0, 'am')] += 15 * wBong;
      scoresDe[deT0.split('').reverse().join('')] += 10 * wBong;
      for (let i = 0; i < 100; i++) {
        let nStr = i.toString().padStart(2, '0');
        if (getSum(nStr) === sumT0 && nStr !== deT0) scoresDe[nStr] += 8 * wBong;
      }
    }

    // Cầu ghép vị trí
    let coords = [];
    if (history[0].prizes) {
      history[0].prizes.forEach((prize, pIdx) => {
        if (prize) {
          let pStr = prize.toString();
          for (let cIdx = 0; cIdx < pStr.length; cIdx++) coords.push({ pIdx, cIdx });
        }
      });
    }
    for (let i = 0; i < coords.length; i++) {
      for (let j = i + 1; j < coords.length; j++) {
        let currentStreak = 0, cA = coords[i], cB = coords[j];
        for (let d = 1; d < history.length; d++) {
          let n1 = getDigitAt(history[d], cA.pIdx, cA.cIdx);
          let n2 = getDigitAt(history[d], cB.pIdx, cB.cIdx);
          if (n1 === null || n2 === null) break;
          if (winningPairsByDay[d - 1].has(`${n1}${n2}`) || winningPairsByDay[d - 1].has(`${n2}${n1}`)) currentStreak++; else break;
        }
        if (currentStreak >= 3) {
          let n1 = getDigitAt(history[0], cA.pIdx, cA.cIdx);
          let n2 = getDigitAt(history[0], cB.pIdx, cB.cIdx);
          if (n1 !== null && n2 !== null) {
            scoresLo[`${n1}${n2}`] += currentStreak * 2;
            scoresLo[`${n2}${n1}`] += currentStreak * 1;
          }
        }
      }
    }

    // Cầu Pascal & Ma trận (nhân hệ số wPascal, wMatrix)
    let numPrizes = history[0].prizes ? history[0].prizes.length : 0;
    for (let i = 0; i < numPrizes - 1; i++) {
      let streakP = 0, streakM = 0;
      for (let d = 1; d < history.length; d++) {
        let pA = history[d].prizes[i], pB = history[d].prizes[i + 1];
        if (!pA || !pB) break;
        let predP = computePascal(pA.toString() + pB.toString());
        if (winningPairsByDay[d - 1].has(predP) || winningPairsByDay[d - 1].has(predP.split('').reverse().join(''))) streakP++; else break;
      }
      for (let d = 1; d < history.length; d++) {
        let pA = history[d].prizes[i], pB = history[d].prizes[i + 1];
        if (!pA || !pB) break;
        let predM = computeMatrix(pA.toString(), pB.toString());
        if (winningPairsByDay[d - 1].has(predM) || winningPairsByDay[d - 1].has(predM.split('').reverse().join(''))) streakM++; else break;
      }

      let pA_T0 = (history[0].prizes[i] || "").toString();
      let pB_T0 = (history[0].prizes[i + 1] || "").toString();
      if (streakP >= 2) scoresDe[computePascal(pA_T0 + pB_T0)] += streakP * 5 * wPascal;
      if (streakM >= 2) {
        let predM = computeMatrix(pA_T0, pB_T0);
        scoresLo[predM] += streakM * 4 * wMatrix;
        scoresLo[predM.split('').reverse().join('')] += streakM * 2 * wMatrix;
      }
    }

    // XUẤT KẾT QUẢ RA GIAO DIỆN
    let sortedLo = normalizeScores(scoresLo);
    let sortedDe = normalizeScores(scoresDe);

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

  // Đã sửa: Tính ngày dự đoán theo ngày dữ liệu thực tế (tránh lệch khi lùi mốc)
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
    if (el) el.innerHTML = `<span style="color:#8b5cf6; font-size:14px; font-weight:bold;">Đang tính điểm... ⭐</span>`;
  });

  setTimeout(() => { runDynamicAnalysis(); }, 100);
}
