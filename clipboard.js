"use strict";

function tableToTsv(table) {
  return Array.from(table.rows, row => Array.from(row.cells, cell =>
    cell.dataset.missing === "true" ? "" : cell.textContent.trim()
  ).join("\t")).join("\r\n");
}

let copyRevision = 0;

function resetTableCopy() {
  copyRevision++;
  $("copyFeedback").textContent = "";
  $("manualCopy").hidden = true;
  $("copyText").value = "";
}

async function copyDisplayedTable() {
  if ($("result").hidden) return;
  resetTableCopy();
  const revision = copyRevision;
  const text = tableToTsv($("resultTable"));
  try {
    await navigator.clipboard.writeText(text);
    if (revision === copyRevision) $("copyFeedback").textContent = "Tabela copiada";
  } catch {
    if (revision !== copyRevision) return;
    const input = $("copyText");
    input.value = text;
    $("manualCopy").hidden = false;
    input.focus();
    input.select();
  }
}

function setupTableCopy() {
  $("copyTable").addEventListener("click", copyDisplayedTable);
}
