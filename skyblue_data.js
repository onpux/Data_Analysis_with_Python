(function () {
  "use strict";

  const LIMITS = Object.freeze({ maxBytes: 2 * 1024 * 1024, maxDataRows: 5000, maxColumns: 64 });

  function parseRFC4180(text) {
    if (typeof text !== "string") throw new TypeError("CSV input must be text.");
    if (text.length > LIMITS.maxBytes || new TextEncoder().encode(text).length > LIMITS.maxBytes) {
      throw new Error("CSV exceeds the 2 MiB maximum file size.");
    }
    let input = text.replace(/^\uFEFF/, "");
    input = input.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;
    function pushField() {
      if (row.length >= LIMITS.maxColumns) throw new Error("CSV exceeds the 64-column maximum.");
      row.push(field);
      field = "";
    }
    function pushRow() {
      if (rows.length > LIMITS.maxDataRows) {
        throw new Error("CSV exceeds the 5,000-data-row maximum.");
      }
      rows.push(row);
      row = [];
    }
    for (let i = 0; i < input.length; i++) {
      const char = input[i];
      if (inQuotes) {
        if (char === '"' && input[i + 1] === '"') {
          field += '"';
          i++;
        } else if (char === '"') {
          inQuotes = false;
        } else {
          field += char;
        }
      } else if (char === '"') {
        if (field.length !== 0) throw new Error("Unexpected quote in CSV field.");
        inQuotes = true;
      } else if (char === ",") {
        pushField();
      } else if (char === "\n") {
        pushField();
        pushRow();
      } else {
        field += char;
      }
    }
    if (inQuotes) throw new Error("Unclosed quoted CSV field.");
    if (field.length || row.length) {
      pushField();
      pushRow();
    }
    if (!rows.length) throw new Error("The CSV is empty.");
    const width = rows[0].length;
    rows.forEach(function (values, index) {
      if (values.length !== width) throw new Error("Row " + (index + 1) + " has " + values.length + " fields; expected " + width + ".");
    });
    return rows;
  }

  function numericValues(rows, columnIndex) {
    return rows.slice(1).map(function (row) { return row[columnIndex].trim(); }).filter(function (value) {
      return value !== "" && !/^nan$/i.test(value) && !/^null$/i.test(value);
    }).map(Number).filter(Number.isFinite);
  }

  function validateFileSize(size) {
    if (!Number.isFinite(size) || size < 0) throw new Error("Unable to determine CSV file size.");
    if (size > LIMITS.maxBytes) throw new Error("CSV exceeds the 2 MiB maximum file size.");
  }

  function summarize(values) {
    if (!values.length) return { count: 0, mean: null, median: null, min: null, max: null, sampleStdDev: null };
    const sorted = values.slice().sort(function (a, b) { return a - b; });
    const mean = values.reduce(function (sum, value) { return sum + value; }, 0) / values.length;
    const middle = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
    const variance = values.length > 1
      ? values.reduce(function (sum, value) { return sum + Math.pow(value - mean, 2); }, 0) / (values.length - 1)
      : 0;
    return { count: values.length, mean: mean, median: median, min: sorted[0], max: sorted[sorted.length - 1], sampleStdDev: Math.sqrt(variance) };
  }

  function neutralizeFormula(value) {
    const text = String(value);
    return /^(?:[\t\r]|[\s]*[=+\-@])/.test(text) ? "'" + text : text;
  }

  function escapeCSV(value) {
    const text = neutralizeFormula(value);
    return /[",\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }

  function serializeNeutralizedCSV(rows) {
    return rows.map(function (row) { return row.map(escapeCSV).join(","); }).join("\r\n") + "\r\n";
  }

  window.DataAnalysisTools = Object.freeze({
    LIMITS: LIMITS,
    validateFileSize: validateFileSize,
    parseRFC4180: parseRFC4180,
    numericValues: numericValues,
    summarize: summarize,
    neutralizeFormula: neutralizeFormula,
    serializeNeutralizedCSV: serializeNeutralizedCSV
  });

  function renderTable(rows) {
    const wrap = document.getElementById("table-wrap");
    while (wrap.firstChild) wrap.removeChild(wrap.firstChild);
    const table = document.createElement("table");
    const thead = document.createElement("thead");
    const headerRow = document.createElement("tr");
    rows[0].forEach(function (name) {
      const th = document.createElement("th");
      th.textContent = name;
      headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);
    const tbody = document.createElement("tbody");
    rows.slice(1).slice(0, 100).forEach(function (row) {
      const tr = document.createElement("tr");
      row.forEach(function (value) {
        const td = document.createElement("td");
        td.textContent = value;
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
  }

  function drawHistogram(values) {
    const svg = document.getElementById("histogram");
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const ns = "http://www.w3.org/2000/svg";
    const left = 42, right = 500, top = 16, bottom = 196;
    if (!values.length) return;
    const bins = 8;
    const min = Math.min.apply(null, values);
    const max = Math.max.apply(null, values);
    const span = max - min || 1;
    const counts = new Array(bins).fill(0);
    values.forEach(function (value) {
      const index = Math.min(bins - 1, Math.floor((value - min) / span * bins));
      counts[index]++;
    });
    const maxCount = Math.max.apply(null, counts);
    for (let i = 0; i < bins; i++) {
      const rect = document.createElementNS(ns, "rect");
      const width = (right - left) / bins - 3;
      const height = counts[i] / maxCount * (bottom - top);
      rect.setAttribute("x", left + i * (right - left) / bins + 1);
      rect.setAttribute("y", bottom - height);
      rect.setAttribute("width", width);
      rect.setAttribute("height", height);
      rect.setAttribute("class", "bar");
      svg.appendChild(rect);
    }
  }

  let currentRows = null;

  function updateSummary() {
    if (!currentRows) return;
    const select = document.getElementById("column-select");
    const index = Number(select.value);
    const values = numericValues(currentRows, index);
    const summary = summarize(values);
    const container = document.getElementById("statistics");
    while (container.firstChild) container.removeChild(container.firstChild);
    [["Count", summary.count], ["Mean", summary.mean === null ? "N/A" : summary.mean.toFixed(4)],
      ["Median", summary.median === null ? "N/A" : summary.median.toFixed(4)],
      ["Minimum", summary.min === null ? "N/A" : summary.min.toFixed(4)],
      ["Maximum", summary.max === null ? "N/A" : summary.max.toFixed(4)],
      ["Sample s", summary.sampleStdDev === null ? "N/A" : summary.sampleStdDev.toFixed(4)]]
      .forEach(function (entry) {
        const div = document.createElement("div");
        const dt = document.createElement("dt");
        const dd = document.createElement("dd");
        dt.textContent = entry[0];
        dd.textContent = entry[1];
        div.appendChild(dt); div.appendChild(dd); container.appendChild(div);
      });
    drawHistogram(values);
  }

  document.getElementById("csv-file").addEventListener("change", function (event) {
    const file = event.target.files[0];
    if (!file) return;
    try {
      validateFileSize(file.size);
    } catch (error) {
      currentRows = null;
      document.getElementById("download-csv").disabled = true;
      document.getElementById("column-select").disabled = true;
      document.getElementById("csv-status").textContent = error.message;
      return;
    }
    const reader = new FileReader();
    reader.onload = function () {
      try {
        currentRows = parseRFC4180(String(reader.result));
        renderTable(currentRows);
        const select = document.getElementById("column-select");
        while (select.firstChild) select.removeChild(select.firstChild);
        currentRows[0].forEach(function (name, index) {
          const option = document.createElement("option");
          option.value = String(index);
          option.textContent = name;
          select.appendChild(option);
        });
        select.disabled = false;
        document.getElementById("download-csv").disabled = false;
        document.getElementById("csv-status").textContent = currentRows.length - 1 + " data rows parsed from " + file.name + ".";
        updateSummary();
      } catch (error) {
        currentRows = null;
        document.getElementById("download-csv").disabled = true;
        document.getElementById("column-select").disabled = true;
        document.getElementById("csv-status").textContent = error.message;
      }
    };
    reader.onerror = function () {
      document.getElementById("csv-status").textContent = "Unable to read the selected CSV file.";
    };
    reader.readAsText(file, "UTF-8");
  });
  document.getElementById("column-select").addEventListener("change", updateSummary);
  document.getElementById("download-csv").addEventListener("click", function () {
    if (!currentRows) return;
    const blob = new Blob([serializeNeutralizedCSV(currentRows)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "neutralized.csv";
    link.click();
    URL.revokeObjectURL(url);
  });

  function resizeCanvas() {
    const canvas = document.getElementById("clouds-bg");
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();
})();
