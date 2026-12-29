let REAL_DATA = { history: [] };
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
    let actualDate = REAL_DATA.history[0].date;

    let msg = `✅ Đã load trực tiếp ${REAL_DATA.history.length} ngày từ GitHub!`;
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
// LÕI THUẬT TOÁN ENSEMBLE + ML (CHẠY ĐƯỢC CHO CẢ DỰ ĐOÁN & BACKTEST)
// =========================================================================
function computeEnsembleForOffset(history, offset = 0) {
  const subHist = history.slice(offset);
  const winningPairsByDay = subHist.map(day => {
    let wSet = new Set();
    if (day.prizes) day.prizes.forEach(p => { if (p && p.length >= 2) wSet.add(p.slice(-2)); });
    return wSet;
  });
  const deByDay = subHist.map(day => (day.prizes && day.prizes[0] && day.prizes
