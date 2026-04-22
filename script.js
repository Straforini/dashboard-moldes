const CURRENCY = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});

const NUMBER = new Intl.NumberFormat("pt-BR");
const GOOGLE_SHEETS_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vQnBKUn4DdlOuLk4MPwKHmU8CQTkg4sWdwjLR5qvA38zWI9KPE97NjmTdXv61Jy0M3tXEHEcuIzHeVQ/pub?output=csv&gid=745386668";

const state = {
  moldes: [],
  selectedId: null,
  tipoFilter: "todos",
};

const csvInput = document.getElementById("csvFile");
const kpiGrid = document.getElementById("kpiGrid");
const moldesList = document.getElementById("moldesList");
const shareBars = document.getElementById("shareBars");
const detailsSummary = document.getElementById("detailsSummary");
const paybackBox = document.getElementById("paybackBox");
const selectedMolde = document.getElementById("selectedMolde");
const moldesDetailView = document.getElementById("moldesDetailView");
const moldeSelect = document.getElementById("moldeSelect");
const tipoSelect = document.getElementById("tipoSelect");
const navButtons = document.querySelectorAll(".nav-button");
const dashboardView = document.getElementById("dashboardView");
const moldesView = document.getElementById("moldesView");

csvInput.addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (!file) return;

  const text = await file.text();
  state.moldes = parseCsv(text);
  state.selectedId = state.moldes[0]?.id ?? null;
  render();
});

navButtons.forEach((button) => {
  button.addEventListener("click", () => {
    navButtons.forEach((item) => item.classList.toggle("active", item === button));
    const isDashboard = button.dataset.view === "dashboard";
    dashboardView.classList.toggle("active", isDashboard);
    moldesView.classList.toggle("active", !isDashboard);
  });
});

moldeSelect.addEventListener("change", (event) => {
  state.selectedId = event.target.value;
  render();
});

tipoSelect.addEventListener("change", (event) => {
  state.tipoFilter = event.target.value;
  const filtered = getFilteredMoldes();
  state.selectedId = filtered[0]?.id ?? null;
  render();
});

loadDefaultData();

async function loadDefaultData() {
  try {
    let text = "";
    let source = "";

    try {
      const googleResponse = await fetch(GOOGLE_SHEETS_CSV_URL, { cache: "no-store" });
      if (!googleResponse.ok) {
        throw new Error(`Falha Google Sheets: ${googleResponse.status}`);
      }
      text = await googleResponse.text();
      source = "google";
    } catch (googleError) {
      const localResponse = await fetch("./indicadores-moldes.csv", { cache: "no-store" });
      text = await localResponse.text();
      source = "local";
    }

    state.moldes = parseCsv(text);
    state.selectedId = state.moldes[0]?.id ?? null;
    render();

    if (source === "local") {
      detailsSummary.innerHTML = `
        ${summaryRow("Fonte dos dados", "CSV local")}
        ${summaryRow("Status", "Google bloqueado neste modo")}
        ${summaryRow("Dica", "Quando publicar o site online, o Google tende a funcionar")}
        ${summaryRow("Moldes carregados", NUMBER.format(state.moldes.length), true)}
      `;
    }
  } catch (error) {
    kpiGrid.innerHTML = `<div class="kpi-card"><h2>Sem dados carregados</h2><p class="kpi-note">Nem a planilha publicada nem o CSV local puderam ser lidos. Use o botao "Importar planilha".</p></div>`;
  }
}

function parseCsv(text) {
  const rows = text
    .trim()
    .split(/\r?\n/)
    .filter(Boolean);

  if (rows.length < 2) return [];

  const delimiter = rows[0].includes(";") ? ";" : ",";
  const headers = rows[0].split(delimiter).map((header) => header.trim());
  const dataRows = rows.slice(1).map((row) => {
    const values = row.split(delimiter).map((value) => value.trim());
    return Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]));
  });

  return parseRows(dataRows);
}

function parseRows(rows) {
  return rows.map((raw, index) => {
    const row = normalizeRow(raw);
    const tipo = findValue(row, ["tipo"]) || "Molde novo";
    const ganhoMensal = toNumber(findValue(row, ["ganho_total_produto_manutencao"]));
    const ganhoAnual = toNumber(findValue(row, ["ganho_total_produto_manutencao_em_12_meses"]));
    const investimento = toNumber(findValue(row, ["investimento"]));
    const payback = toNumber(findValue(row, ["payback_em_meses"]));
    const ganhoCapacidade = toNumber(findValue(row, ["ganho_em_capacidade_produtiva"]));
    const ganhoProdutividadeMes = toNumber(findValue(row, ["ganho_em_produtividade_por_mes", "ganho_em_produtividade_por_mes_vs_consolidado_novo"]));
    const ganhoManutencaoMes = toNumber(findValue(row, ["ganho_em_manutencao_com_moldes_novos"]));
    const horasMoldeNovo = toNumber(findValue(row, ["horas_maquina_novo", "horas_em_maquina_molde_novo"]) || findValueByParts(row, ["horas", "novo"]));
    const horasMoldeAtual = toNumber(findValue(row, ["horas_maquina_atual", "horas_em_maquina_molde_atual"]) || findValueByParts(row, ["horas", "atual"]));
    const pecasHoraNovo = toNumber(findValue(row, ["pecas_hora_novo", "pecas_boas_phora_95_alteracao_molde_novo"]) || findValueByParts(row, ["hora", "novo"]));
    const pecasHoraAtual = toNumber(findValue(row, ["pecas_hora_atual", "pecas_boas_phora_molde_atual"]) || findValueByParts(row, ["hora", "atual"]));

    return {
      id: String(index + 1).padStart(2, "0"),
      nome: findValue(row, ["moldes"]) || `Molde ${index + 1}`,
      tipo,
      status: tipo,
      investimento,
      ganhoMensal,
      ganhoAnual,
      payback,
      ganhoCapacidade,
      ganhoProdutividadeMes,
      ganhoManutencaoMes,
      horasMoldeNovo,
      horasMoldeAtual,
      pecasHoraNovo,
      pecasHoraAtual,
      descricao: buildDescription({
        horasMoldeNovo,
        horasMoldeAtual,
        pecasHoraNovo,
        pecasHoraAtual,
        ganhoCapacidade,
      }),
    };
  });
}

function normalizeRow(raw) {
  return Object.fromEntries(
    Object.entries(raw).map(([key, value]) => [normalizeKey(key), value])
  );
}

function normalizeKey(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
}

function firstValue(row, keys) {
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== "") {
      return row[key];
    }
  }
  return "";
}

function findValue(row, candidates) {
  const direct = firstValue(row, candidates);
  if (direct !== "") return direct;

  for (const [key, value] of Object.entries(row)) {
    if (value === undefined || value === "") continue;
    if (candidates.some((candidate) => key.includes(candidate))) {
      return value;
    }
  }

  return "";
}

function findValueByParts(row, parts) {
  for (const [key, value] of Object.entries(row)) {
    if (value === undefined || value === "") continue;
    if (parts.every((part) => key.includes(part))) {
      return value;
    }
  }

  return "";
}

function buildDescription({
  horasMoldeNovo,
  horasMoldeAtual,
  pecasHoraNovo,
  pecasHoraAtual,
  ganhoCapacidade,
}) {
  return `Producao nova: ${NUMBER.format(pecasHoraNovo)} p/h vs ${NUMBER.format(pecasHoraAtual)} p/h atual. Horas em maquina: ${NUMBER.format(horasMoldeNovo)} vs ${NUMBER.format(horasMoldeAtual)}. Ganho em capacidade: ${NUMBER.format(ganhoCapacidade)} pecas.`;
}

function toNumber(value) {
  const normalized = String(value ?? "")
    .replace(/\./g, "")
    .replace(",", ".")
    .replace(/[^\d.-]/g, "");
  return Number(normalized || 0);
}

function render() {
  if (!state.moldes.length) return;

  const filteredMoldes = getFilteredMoldes();
  if (!filteredMoldes.length) {
    moldeSelect.innerHTML = "";
    moldesDetailView.innerHTML = `
      <div class="detail-card">
        <span>Nenhum molde encontrado</span>
        <strong>Altere o filtro de tipo</strong>
      </div>
    `;
    return;
  }

  const totalMensal = sumBy("ganhoMensal");
  const totalAnual = sumBy("ganhoAnual");
  const totalInvestido = sumBy("investimento");
  const paybackMedio = averageBy("payback");
  const totalCapacidade = sumBy("ganhoCapacidade");
  const selected = filteredMoldes.find((item) => item.id === state.selectedId) ?? filteredMoldes[0];
  const topMoldes = [...state.moldes].sort((a, b) => b.ganhoMensal - a.ganhoMensal).slice(0, 5);

  renderKpis({
    totalMensal,
    totalAnual,
    totalInvestido,
    totalCapacidade,
  });

  moldesList.innerHTML = topMoldes.map((item) => {
    const activeClass = item.id === selected.id ? "active" : "";
    const tipoClass = normalizeTipo(item.tipo);

    return `
      <article class="molde-card ${activeClass}" data-id="${item.id}">
        <div class="molde-card-header">
          <div>
            <div class="molde-name">
              <span class="molde-dot dot-${tipoClass}"></span>
              <span>${item.nome}</span>
            </div>
            <span class="status-badge badge-${tipoClass}">${item.status}</span>
          </div>
          <div class="molde-gain">${CURRENCY.format(item.ganhoMensal)}/mes</div>
        </div>
        <p class="molde-desc">${item.descricao}</p>
      </article>
    `;
  }).join("");

  document.querySelectorAll(".molde-card").forEach((card) => {
    card.addEventListener("click", () => {
      state.selectedId = card.dataset.id;
      render();
    });
  });

  shareBars.innerHTML = topMoldes.map((item) => {
    const percent = totalMensal > 0 ? (item.ganhoMensal / totalMensal) * 100 : 0;
    const tipoClass = normalizeTipo(item.tipo);

    return `
      <div class="share-line">
        <label>${item.nome}</label>
        <div class="bar-track">
          <div class="bar-fill ${tipoClass}" style="width:${percent.toFixed(1)}%"></div>
        </div>
        <strong>${CURRENCY.format(item.ganhoMensal)}</strong>
      </div>
    `;
  }).join("");

  detailsSummary.innerHTML = `
    ${summaryRow("Total investido", CURRENCY.format(totalInvestido))}
    ${summaryRow("Ganho anual combinado", CURRENCY.format(totalAnual), true)}
    ${summaryRow("Ganho em capacidade", `${NUMBER.format(totalCapacidade)} pecas`)}
    ${summaryRow("Payback medio", `${NUMBER.format(Math.round(paybackMedio || 0))} meses`)}
  `;

  paybackBox.innerHTML = `
    <p class="payback-title">Ganho consolidado mensal</p>
    <p class="payback-value">${CURRENCY.format(totalMensal)}/mes</p>
    <p class="payback-note">somando produtividade e manutencao dos moldes informados</p>
  `;

  selectedMolde.innerHTML = `
    <h3>${selected.nome}</h3>
    <p>${selected.descricao}</p>
    <div class="selected-meta">
      <div>
        <span>Investimento</span>
        <strong>${CURRENCY.format(selected.investimento)}</strong>
      </div>
      <div>
        <span>Ganho em 12 meses</span>
        <strong>${CURRENCY.format(selected.ganhoAnual)}</strong>
      </div>
      <div>
        <span>Payback</span>
        <strong>${NUMBER.format(selected.payback)} meses</strong>
      </div>
    </div>
  `;

  tipoSelect.value = state.tipoFilter;
  moldeSelect.innerHTML = filteredMoldes.map((item) => `
    <option value="${item.id}" ${item.id === selected.id ? "selected" : ""}>${item.nome}</option>
  `).join("");

  moldesDetailView.innerHTML = `
    <div class="detail-hero">
      <div class="detail-hero-top">
        <div>
          <span class="detail-tag ${normalizeTipo(selected.tipo) === "melhoria" ? "tag-melhoria" : "tag-novo"}">${selected.tipo}</span>
          <h2>${selected.nome}</h2>
        </div>
        <div class="hero-highlight">
          <span>Retorno mensal</span>
          <strong>${CURRENCY.format(selected.ganhoMensal)}</strong>
        </div>
      </div>
      <p>${selected.descricao}</p>
    </div>
    <div class="spotlight-grid">
      <div class="spotlight-card">
        <span>Eficiencia de producao</span>
        <strong>${computePercentGain(selected.pecasHoraAtual, selected.pecasHoraNovo)}%</strong>
        <small>ganho de pecas/hora no novo molde</small>
      </div>
      <div class="spotlight-card">
        <span>Reducao de horas</span>
        <strong>${computeReductionPercent(selected.horasMoldeAtual, selected.horasMoldeNovo)}%</strong>
        <small>menos horas de maquina no novo cenario</small>
      </div>
      <div class="spotlight-card">
        <span>Ganho em capacidade</span>
        <strong>${NUMBER.format(selected.ganhoCapacidade)}</strong>
        <small>pecas de capacidade produtiva</small>
      </div>
    </div>
    <div class="chart-grid">
      <div class="chart-card">
        <div class="chart-title">Comparativo de producao</div>
        ${comparisonRow("Pecas/hora atual", selected.pecasHoraAtual, Math.max(selected.pecasHoraNovo, selected.pecasHoraAtual), "muted")}
        ${comparisonRow("Pecas/hora novo", selected.pecasHoraNovo, Math.max(selected.pecasHoraNovo, selected.pecasHoraAtual), "primary")}
      </div>
      <div class="chart-card">
        <div class="chart-title">Comparativo de horas de maquina</div>
        ${comparisonRow("Horas atual", selected.horasMoldeAtual, Math.max(selected.horasMoldeNovo, selected.horasMoldeAtual), "muted")}
        ${comparisonRow("Horas novo", selected.horasMoldeNovo, Math.max(selected.horasMoldeNovo, selected.horasMoldeAtual), "warning", true)}
      </div>
      <div class="chart-card">
        <div class="chart-title">Composicao do ganho mensal</div>
        ${stackedRow("Produtividade", selected.ganhoProdutividadeMes, selected.ganhoProdutividadeMes + selected.ganhoManutencaoMes, "primary")}
        ${stackedRow("Manutencao", selected.ganhoManutencaoMes, selected.ganhoProdutividadeMes + selected.ganhoManutencaoMes, "warning")}
      </div>
    </div>
  `;
}

function renderKpis({ totalMensal, totalAnual, totalInvestido, totalCapacidade }) {
  kpiGrid.innerHTML = `
    <div class="kpi-card highlight">
      <h2>Ganho mensal total</h2>
      <p class="kpi-value">${CURRENCY.format(totalMensal)}</p>
      <p class="kpi-note">${NUMBER.format(state.moldes.length)} moldes na analise</p>
    </div>
    <div class="kpi-card highlight">
      <h2>Ganho anual total</h2>
      <p class="kpi-value">${CURRENCY.format(totalAnual)}</p>
      <p class="kpi-note">retorno combinado em 12 meses</p>
    </div>
    <div class="kpi-card">
      <h2>Total investido</h2>
      <p class="kpi-value">${CURRENCY.format(totalInvestido)}</p>
      <p class="kpi-note">soma dos investimentos cadastrados</p>
    </div>
    <div class="kpi-card">
      <h2>Ganho em capacidade</h2>
      <p class="kpi-value">${NUMBER.format(totalCapacidade)}</p>
      <p class="kpi-note">pecas de impacto produtivo consolidado</p>
    </div>
  `;
}

function summaryRow(label, value, positive = false) {
  return `
    <div class="summary-row">
      <span>${label}</span>
      <strong class="${positive ? "positive" : ""}">${value}</strong>
    </div>
  `;
}

function normalizeTipo(tipo) {
  return String(tipo).toLowerCase().includes("melhoria") ? "melhoria" : "novo";
}

function getFilteredMoldes() {
  if (state.tipoFilter === "todos") {
    return state.moldes;
  }

  return state.moldes.filter((item) => normalizeTipo(item.tipo) === state.tipoFilter);
}

function computePercentGain(base, current) {
  if (!base) return 0;
  return NUMBER.format(Math.round(((current - base) / base) * 100));
}

function computeReductionPercent(base, current) {
  if (!base) return 0;
  return NUMBER.format(Math.round(((base - current) / base) * 100));
}

function comparisonRow(label, value, max, tone, inverse = false) {
  const width = max > 0 ? (value / max) * 100 : 0;
  const widthStyle = inverse ? Math.max(12, width) : width;

  return `
    <div class="metric-row">
      <div class="metric-row-head">
        <span>${label}</span>
        <strong>${NUMBER.format(value)}</strong>
      </div>
      <div class="metric-track">
        <div class="metric-fill ${tone}" style="width:${widthStyle}%"></div>
      </div>
    </div>
  `;
}

function stackedRow(label, value, total, tone) {
  const width = total > 0 ? (value / total) * 100 : 0;
  return `
    <div class="metric-row">
      <div class="metric-row-head">
        <span>${label}</span>
        <strong>${CURRENCY.format(value)}</strong>
      </div>
      <div class="metric-track">
        <div class="metric-fill ${tone}" style="width:${width}%"></div>
      </div>
    </div>
  `;
}

function sumBy(field) {
  return state.moldes.reduce((total, item) => total + (item[field] || 0), 0);
}

function averageBy(field) {
  if (!state.moldes.length) return 0;
  return sumBy(field) / state.moldes.length;
}
