let usuarioAtual = null;

// Estado auxiliar das telas
let alunoEmprestimoSelecionado = null;
let exemplarEmprestimoSelecionado = null;
let codigoDevolucaoAtual = null;
let ultimoComprovanteCodigo = null;
let cacheEmprestimosAtivos = [];
let cacheMultas = [];
let cacheRelatorioAtrasos = [];

const PAGE_ROLES = {
  "inicio": ["BIBLIOTECARIO", "ADMINISTRADOR"],
  "alunos": ["BIBLIOTECARIO", "ADMINISTRADOR"],
  "livros": ["BIBLIOTECARIO", "ADMINISTRADOR"],
  "emprestimos": ["BIBLIOTECARIO"],
  "devolucoes": ["BIBLIOTECARIO"],
  "multas": ["BIBLIOTECARIO"],
  "reservas": ["BIBLIOTECARIO", "ADMINISTRADOR"],
  "relatorios": ["ADMINISTRADOR"],
  "minha-area": ["ALUNO"],
  "reservas-aluno": ["ALUNO"]
};

const MOEDA_FMT = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL"
});

// ---------- Utilitários gerais ----------

function esc(valor) {
  if (valor === null || valor === undefined) return "";
  return String(valor)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function hojeIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function somarDiasIso(isoDate, dias) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(y, m - 1, d + dias);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

function formatarDataBr(isoDate) {
  if (!isoDate || typeof isoDate !== "string") return "—";
  const partes = isoDate.split("-");
  if (partes.length !== 3) return isoDate;
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

function formatarMoeda(valor) {
  const num = Number(valor || 0);
  return MOEDA_FMT.format(Number.isNaN(num) ? 0 : num);
}

function badgeStatus(status) {
  const s = status || "—";
  return `<span class="b status-${esc(s)}">${esc(s)}</span>`;
}

function rotuloPerfil(perfil) {
  switch (perfil) {
    case "ADMINISTRADOR": return "Administrador";
    case "BIBLIOTECARIO": return "Bibliotecário";
    case "ALUNO": return "Aluno";
    default: return perfil || "—";
  }
}

function exibirFeedback(mensagem, tipo = "info") {
  const box = document.getElementById("feedback");
  if (!box) {
    if (mensagem) alert(mensagem);
    return;
  }
  box.textContent = mensagem;
  box.className = `alert show ${tipo}`;
}

function limparFeedback() {
  const box = document.getElementById("feedback");
  if (box) {
    box.textContent = "";
    box.className = "alert";
  }
}

function aviso(msg) {
  exibirFeedback(msg, "info");
}

// ---------- Cliente HTTP relativo ao context-path ----------

async function apiFetch(caminhoRelativo, options = {}) {
  const opts = {
    credentials: "same-origin",
    ...options
  };
  if (opts.body && typeof opts.body === "object" && !(opts.body instanceof FormData)) {
    opts.body = JSON.stringify(opts.body);
    opts.headers = {
      "Content-Type": "application/json",
      ...(opts.headers || {})
    };
  }

  const resp = await fetch(caminhoRelativo, opts);
  const pagina = document.body.getAttribute("data-page");

  if (resp.status === 401) {
    if (pagina !== "login" && pagina !== "esqueci-senha") {
      window.location.href = "index.html";
      throw new Error("Sessão expirada. Redirecionando para login.");
    }
  }

  const contentType = resp.headers.get("Content-Type") || "";
  if (contentType.includes("application/pdf")) {
    if (!resp.ok) {
      throw new Error(`Erro HTTP ${resp.status} ao gerar PDF.`);
    }
    return resp.blob();
  }

  const texto = await resp.text();
  let dados = null;
  if (texto) {
    try {
      dados = JSON.parse(texto);
    } catch {
      dados = { erro: texto };
    }
  }

  if (!resp.ok) {
    const msg = (dados && dados.erro) ? dados.erro : `Erro HTTP ${resp.status}`;
    const err = new Error(msg);
    err.status = resp.status;
    throw err;
  }

  return dados;
}

// ---------- Controle de Sessão e Permissões (RN01) ----------

function aplicarPermissoes(usuario) {
  const badge = document.getElementById("user-role");
  if (badge) {
    badge.textContent = `Perfil: ${rotuloPerfil(usuario.perfil)} — ${usuario.nome}`;
  }

  document.querySelectorAll("[data-roles]").forEach(el => {
    const permitidos = el.getAttribute("data-roles").split(",").map(s => s.trim());
    if (!permitidos.includes(usuario.perfil)) {
      el.classList.add("hidden");
    } else {
      el.classList.remove("hidden");
    }
  });
}

function redirecionarPorPerfil(perfil) {
  if (perfil === "ALUNO") {
    window.location.href = "minha-area.html";
  } else {
    window.location.href = "inicio.html";
  }
}

async function inicializarPagina() {
  const pagina = document.body.getAttribute("data-page");
  if (!pagina || pagina === "login" || pagina === "esqueci-senha") {
    return;
  }

  try {
    usuarioAtual = await apiFetch("api/auth/me");
  } catch (err) {
    if (err.status !== 401) {
      exibirFeedback(err.message, "error");
    }
    return;
  }

  const permitidos = PAGE_ROLES[pagina];
  if (permitidos && !permitidos.includes(usuarioAtual.perfil)) {
    redirecionarPorPerfil(usuarioAtual.perfil);
    return;
  }

  aplicarPermissoes(usuarioAtual);

  try {
    switch (pagina) {
      case "inicio": await carregarInicio(); break;
      case "alunos": await carregarAlunos(); break;
      case "livros": await carregarLivros(); break;
      case "emprestimos": carregarEmprestimos(); break;
      case "devolucoes": await carregarDevolucoes(); break;
      case "multas": await carregarMultas(); break;
      case "reservas": await carregarReservasAdmin(); break;
      case "relatorios": await carregarRelatorios(); break;
      case "minha-area": await carregarMinhaArea(); break;
      case "reservas-aluno": await carregarReservasAluno(); break;
    }
  } catch (err) {
    exibirFeedback(err.message, "error");
  }
}

document.addEventListener("DOMContentLoaded", inicializarPagina);

// ---------- Login / Cadastro / Logout (UC1 / UC1e1) ----------

async function entrar(event) {
  if (event) event.preventDefault();
  limparFeedback();
  const email = document.getElementById("u").value.trim();
  const senha = document.getElementById("pw").value;

  if (!email || !senha) {
    exibirFeedback("Informe e-mail e senha.", "error");
    return;
  }

  try {
    const usuario = await apiFetch("api/auth/login", {
      method: "POST",
      body: { email, senha }
    });
    redirecionarPorPerfil(usuario.perfil);
  } catch (err) {
    exibirFeedback(err.message, "error");
  }
}

function alternarCadastroAluno(event) {
  if (event) event.preventDefault();
  const form = document.getElementById("form-auto-cadastro");
  if (form) {
    form.classList.toggle("hidden");
  }
}

/** Peter, para fins didáticos, vamos deixar este trecho documentado para que o aluno não se cadastre.
async function cadastrarAlunoPublico(event) {
  event.preventDefault();
  limparFeedback();
  try {
    await apiFetch("api/auth/cadastro", {
      method: "POST",
      body: {
        nome: document.getElementById("cad-nome").value.trim(),
        email: document.getElementById("cad-email").value.trim(),
        senha: document.getElementById("cad-senha").value,
        perfil: "ALUNO",
        matricula: document.getElementById("fm").value.trim(),
        curso: document.getElementById("cad-curso").value.trim(),
        endereco: document.getElementById("cad-endereco").value.trim()
      }
    });
    document.getElementById("form-auto-cadastro").reset();
    document.getElementById("form-auto-cadastro").classList.add("hidden");
    exibirFeedback("Aluno cadastrado com sucesso! Faça login para continuar.", "success");
  } catch (err) {
    exibirFeedback(err.message, "error");
  }
}
 */

function solicitarRecuperacao() {
  const email = document.getElementById("fu").value.trim();
  if (!email) {
    exibirFeedback("Informe o e-mail cadastrado.", "error");
    return;
  }
  exibirFeedback("Solicitação registrada. Procure o atendimento da biblioteca para redefinição de senha.", "info");
}

async function sair(event) {
  if (event) event.preventDefault();
  try {
    await apiFetch("api/auth/logout", { method: "POST" });
  } catch {
    // Segue para login mesmo se a sessão já tiver expirado.
  }
  window.location.href = "index.html";
}

// ---------- Início (Dashboard) ----------

async function carregarInicio() {
  const [livros, ativos, multas] = await Promise.all([
    apiFetch("api/livros"),
    apiFetch("api/emprestimos/ativos"),
    apiFetch("api/multas")
  ]);

  const hoje = hojeIso();
  const listaLivros = livros || [];
  const listaAtivos = ativos || [];
  const listaMultas = multas || [];

  // 1. Empréstimos ainda ATIVOS e vencidos (não devolvidos)
  const atrasadosEmAberto = listaAtivos
    .filter(e => e.dataPrevista && e.dataPrevista < hoje)
    .map(e => {
      const dias = calcularDiasAtraso(e.dataPrevista, hoje);
      return {
        emprestimo: e,
        diasAtraso: dias,
        valorEstimado: dias * VALOR_DIARIO_MULTA
      };
    });

  // 2. Multas já registradas de livros DEVOLVIDOS com atraso e ainda não pagas
  const multasPendentesDevolvidos = listaMultas.filter(m => m.status === "PENDENTE");

  // Soma total para o KPI (consolidadas + estimadas)
  const totalConsolidado = multasPendentesDevolvidos.reduce((acc, m) => acc + Number(m.valor || 0), 0);
  const totalEstimado = atrasadosEmAberto.reduce((acc, item) => acc + item.valorEstimado, 0);

  document.getElementById("kpi-livros").textContent = listaLivros.length;
  document.getElementById("kpi-ativos").textContent = listaAtivos.length;
  document.getElementById("kpi-atrasados").textContent = atrasadosEmAberto.length;
  document.getElementById("kpi-multas").textContent = formatarMoeda(totalConsolidado + totalEstimado);

  // Renderização dos alertas com 2 etiquetas por item
  const boxAlertas = document.getElementById("alertas-lista");
  const alertasHtml = [];

  // Alertas de livros já devolvidos que deixaram multa pendente
  multasPendentesDevolvidos.forEach(m => {
    const aluno = m.emprestimo?.aluno?.nome || "Aluno";
    const titulo = m.emprestimo?.exemplar?.livro?.titulo || "Livro";
    alertasHtml.push(`
      <div class="alert-item" style="margin-bottom:10px;padding-bottom:10px;border-bottom:1px solid #eee">
        <div style="margin-bottom:4px">
          <span class="b g">DEVOLVIDO</span>
          <span class="b r">ATRASADO</span>
        </div>
        <div><b>${esc(aluno)}</b> — ${esc(titulo)} (${m.diasAtraso} dia(s) | Multa: <b>${formatarMoeda(m.valor)}</b>)</div>
      </div>
    `);
  });

  // Alertas de livros ainda não devolvidos (ativos e vencidos)
  atrasadosEmAberto.forEach(item => {
    const aluno = item.emprestimo?.aluno?.nome || "Aluno";
    const titulo = item.emprestimo?.exemplar?.livro?.titulo || "Livro";
    alertasHtml.push(`
      <div class="alert-item" style="margin-bottom:10px;padding-bottom:10px;border-bottom:1px solid #eee">
        <div style="margin-bottom:4px">
          <span class="b r">ATRASADO</span>
          <span class="b">EM ABERTO</span>
        </div>
        <div><b>${esc(aluno)}</b> — ${esc(titulo)} (${item.diasAtraso} dia(s) | Estimada: <b>${formatarMoeda(item.valorEstimado)}</b>)</div>
      </div>
    `);
  });

  boxAlertas.innerHTML = alertasHtml.length > 0
    ? alertasHtml.join("")
    : '<p class="mu">Nenhum alerta de atraso ou multa pendente no momento.</p>';
}

// ---------- Alunos (UC1e1 / RN02 / RN07) ----------

async function carregarAlunos() {
  const [alunos, ativos, multas] = await Promise.all([
    apiFetch("api/auth/alunos"),
    apiFetch("api/emprestimos/ativos"),
    apiFetch("api/multas")
  ]);

  const hoje = hojeIso();
  const alunosComAtraso = new Set(
    (ativos || [])
      .filter(e => e.dataPrevista && e.dataPrevista < hoje && e.aluno)
      .map(e => e.aluno.id)
  );
  const alunosComMulta = new Set(
    (multas || [])
      .filter(m => m.status === "PENDENTE" && m.emprestimo && m.emprestimo.aluno)
      .map(m => m.emprestimo.aluno.id)
  );

  const tbody = document.querySelector("#ta tbody");
  if (!alunos || alunos.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="mu">Nenhum aluno cadastrado.</td></tr>';
    return;
  }

  tbody.innerHTML = alunos.map(a => {
    const inadimplente = alunosComAtraso.has(a.id) || alunosComMulta.has(a.id);
    const badge = inadimplente
      ? '<span class="b r">Inadimplente</span>'
      : '<span class="b g">Regular</span>';
    return `
      <tr>
        <td>${esc(a.nome)}</td>
        <td>${esc(a.matricula)}</td>
        <td>${esc(a.curso)}</td>
        <td>${esc(a.email)}</td>
        <td>${badge}</td>
        <td class="ac">
          <button class="btn s sm" type="button" onclick="verSituacaoAluno(${a.id}, '${esc(a.nome)}')">Ver situação</button>
        </td>
      </tr>`;
  }).join("");
}

async function verSituacaoAluno(alunoId, nome) {
  limparFeedback();
  try {
    const resumo = await apiFetch(`api/emprestimos/inadimplencia?alunoId=${alunoId}`);
    document.getElementById("aluno-sel-nome").textContent = `Aluno selecionado: ${nome}`;
    document.getElementById("st-ativos").textContent = resumo.emprestimosAtivos;
    document.getElementById("st-atrasados").textContent = resumo.emprestimosAtrasados;
    document.getElementById("st-multas").textContent = resumo.possuiMultaPendente ? "Sim (PENDENTE)" : "Não";
  } catch (err) {
    exibirFeedback(err.message, "error");
  }
}

async function cadastrarAluno(event) {
  event.preventDefault();
  limparFeedback();
  try {
    await apiFetch("api/auth/cadastro", {
      method: "POST",
      body: {
        nome: document.getElementById("fn").value.trim(),
        matricula: document.getElementById("fm").value.trim(),
        curso: document.getElementById("fc").value.trim(),
        email: document.getElementById("fe").value.trim(),
        endereco: document.getElementById("fa").value.trim(),
        senha: document.getElementById("fp").value,
        perfil: "ALUNO"
      }
    });
    document.getElementById("form-aluno").reset();
    exibirFeedback("Aluno cadastrado com sucesso.", "success");
    await carregarAlunos();
  } catch (err) {
    exibirFeedback(err.message, "error");
  }
}

async function carregarProximaMatricula() {
  const campoMatricula = document.getElementById("fm");
  if (!campoMatricula) return;

  try {
    const resp = await fetch("api/auth/proxima-matricula");
    if (resp.ok) {
      const dados = await resp.json();
      campoMatricula.value = dados.matricula;
    }
  } catch (e) {
    console.error("Erro ao pré-carregar matrícula:", e);
  }
}

// ---------- Livros e Exemplares (UC2, UC6, UC7 / RN03, RN04) ----------

async function carregarLivros() {
  const [livros, resumoDisp] = await Promise.all([
    apiFetch("api/livros"),
    apiFetch("api/exemplares/resumo")
  ]);

  const selectLivro = document.getElementById("xb");
  if (selectLivro) {
    const options = ['<option value="">Selecione o livro</option>']
      .concat((livros || []).map(l => `<option value="${l.id}">${esc(l.titulo)} (${esc(l.isbn)})</option>`));
    selectLivro.innerHTML = options.join("");
  }

  const tbody = document.querySelector("#tl tbody");
  if (!livros || livros.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="mu">Nenhum livro cadastrado.</td></tr>';
    return;
  }

  tbody.innerHTML = livros.map(l => {
    const disp = Number((resumoDisp && resumoDisp[l.id]) || 0);
    const badgeDisp = disp > 0
      ? `<span class="b status-DISPONIVEL">${disp} disponível(is)</span>`
      : '<span class="b status-EMPRESTADO">0 disponível</span>';
    return `
      <tr>
        <td>${esc(l.titulo)}</td>
        <td>${esc(l.autorPrincipal)}</td>
        <td>${esc(l.isbn)}</td>
        <td>${badgeDisp}</td>
        <td class="ac">
          <button class="btn s sm" type="button" onclick="carregarExemplaresLivro(${l.id}, '${esc(l.titulo)}')">Ver exemplares</button>
        </td>
      </tr>`;
  }).join("");
}

async function cadastrarLivro(event) {
  event.preventDefault();
  limparFeedback();
  try {
    await apiFetch("api/livros", {
      method: "POST",
      body: {
        titulo: document.getElementById("bt").value.trim(),
        isbn: document.getElementById("bi").value.trim(),
        autorPrincipal: document.getElementById("ba").value.trim(),
        anoPublicacao: Number(document.getElementById("by").value)
      }
    });
    document.getElementById("form-livro").reset();
    exibirFeedback("Livro cadastrado com sucesso.", "success");
    await carregarLivros();
  } catch (err) {
    exibirFeedback(err.message, "error");
  }
}

async function cadastrarExemplar(event) {
  event.preventDefault();
  limparFeedback();
  const livroId = Number(document.getElementById("xb").value);
  try {
    await apiFetch("api/exemplares", {
      method: "POST",
      body: {
        codigoBarras: document.getElementById("xc").value.trim(),
        livroId,
        status: document.getElementById("xs").value
      }
    });
    document.getElementById("xc").value = "";
    exibirFeedback("Exemplar cadastrado com sucesso.", "success");
    await carregarLivros();
    if (livroId) {
      await carregarExemplaresLivro(livroId, "");
    }
  } catch (err) {
    exibirFeedback(err.message, "error");
  }
}

async function carregarExemplaresLivro(livroId, titulo) {
  limparFeedback();
  try {
    const exemplares = await apiFetch(`api/exemplares?livroId=${livroId}`);
    const spanTitulo = document.getElementById("titulo-livro-exemplares");
    if (spanTitulo && titulo) {
      spanTitulo.textContent = `— ${titulo}`;
    }
    const tbody = document.querySelector("#tx tbody");
    if (!exemplares || exemplares.length === 0) {
      tbody.innerHTML = '<tr><td colspan="2" class="mu">Nenhum exemplar cadastrado para este livro.</td></tr>';
      return;
    }
    tbody.innerHTML = exemplares.map(ex => `
      <tr>
        <td>${esc(ex.codigoBarras)}</td>
        <td>${badgeStatus(ex.status)}</td>
      </tr>`).join("");
  } catch (err) {
    exibirFeedback(err.message, "error");
  }
}

// ---------- Empréstimos (UC8 / UC9 / RN07 / RN08) ----------

function carregarEmprestimos() {
  const hoje = hojeIso();
  const prevista = somarDiasIso(hoje, 7);
  document.getElementById("dt-inicio").value = formatarDataBr(hoje);
  document.getElementById("dt-prevista").value = formatarDataBr(prevista);
}

function atualizarBadgeValidacao(id, ok, textoOk, textoErro) {
  const el = document.getElementById(id);
  if (!el) return;
  if (ok === null) {
    el.className = "b";
    el.textContent = "–";
  } else if (ok) {
    el.className = "b g";
    el.textContent = textoOk || "OK";
  } else {
    el.className = "b r";
    el.textContent = textoErro || "Bloqueado";
  }
}

async function localizarAlunoEmprestimo() {
  limparFeedback();
  const matricula = document.getElementById("lm").value.trim();
  if (!matricula) {
    exibirFeedback("Informe a matrícula do aluno.", "error");
    return;
  }

  try {
    const aluno = await apiFetch(`api/auth/alunos?matricula=${encodeURIComponent(matricula)}`);
    const situacao = await apiFetch(`api/emprestimos/inadimplencia?alunoId=${aluno.id}`);
    alunoEmprestimoSelecionado = aluno;

    document.getElementById("info-aluno").innerHTML =
      `<b>${esc(aluno.nome)}</b> — Matrícula: ${esc(aluno.matricula)} (${esc(aluno.curso)})`;

    atualizarBadgeValidacao("val-aluno", true, "OK");
    atualizarBadgeValidacao("val-atraso", situacao.emprestimosAtrasados === 0, "Regular", `${situacao.emprestimosAtrasados} atraso(s)`);
    atualizarBadgeValidacao("val-multa", !situacao.possuiMultaPendente, "Regular", "Pendente");
  } catch (err) {
    alunoEmprestimoSelecionado = null;
    document.getElementById("info-aluno").innerHTML = "<b>—</b>";
    atualizarBadgeValidacao("val-aluno", false, "OK", "Não encontrado");
    atualizarBadgeValidacao("val-atraso", null);
    atualizarBadgeValidacao("val-multa", null);
    exibirFeedback(err.message, "error");
  }
}

async function identificarExemplarEmprestimo() {
  limparFeedback();
  const codigo = document.getElementById("lc").value.trim();
  if (!codigo) {
    exibirFeedback("Informe o código de barras do exemplar.", "error");
    return;
  }

  try {
    const ex = await apiFetch(`api/exemplares?codigoBarras=${encodeURIComponent(codigo)}`);
    exemplarEmprestimoSelecionado = ex;
    const titulo = ex.livro ? ex.livro.titulo : "—";
    document.getElementById("info-exemplar").innerHTML =
      `<b>${esc(titulo)}</b> — Código: ${esc(ex.codigoBarras)} | Status: ${badgeStatus(ex.status)}`;

    const disponivel = ex.status === "DISPONIVEL" || ex.status === "RESERVADO";
    atualizarBadgeValidacao("val-exemplar", disponivel, ex.status, ex.status);
  } catch (err) {
    exemplarEmprestimoSelecionado = null;
    document.getElementById("info-exemplar").innerHTML = "<b>—</b>";
    atualizarBadgeValidacao("val-exemplar", false, "OK", "Não encontrado");
    exibirFeedback(err.message, "error");
  }
}

async function registrarEmprestimo(event) {
  event.preventDefault();
  limparFeedback();

  if (!alunoEmprestimoSelecionado) {
    await localizarAlunoEmprestimo();
    if (!alunoEmprestimoSelecionado) return;
  }

  const codigoBarras = document.getElementById("lc").value.trim();
  if (!codigoBarras) {
    exibirFeedback("Informe o código de barras do exemplar.", "error");
    return;
  }

  try {
    const emprestimo = await apiFetch("api/emprestimos", {
      method: "POST",
      body: {
        alunoId: alunoEmprestimoSelecionado.id,
        codigoBarras
      }
    });
    exibirFeedback(
      `Empréstimo #${emprestimo.id} registrado com sucesso! Devolução prevista: ${formatarDataBr(emprestimo.dataPrevista)}.`,
      "success"
    );
    await identificarExemplarEmprestimo();
  } catch (err) {
    exibirFeedback(err.message, "error");
  }
}

// ---------- Devoluções e PDF (UC10 / UC11 / UC13 / RN09 / RN10) ----------

async function carregarDevolucoes() {
  cacheEmprestimosAtivos = await apiFetch("api/emprestimos/ativos");
  const tbody = document.querySelector("#td tbody");
  const hoje = hojeIso();

  if (!cacheEmprestimosAtivos || cacheEmprestimosAtivos.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="mu">Nenhum empréstimo ativo no momento.</td></tr>';
    return;
  }

  tbody.innerHTML = cacheEmprestimosAtivos.map(emp => {
    const atrasado = emp.dataPrevista && emp.dataPrevista < hoje;
    const codigo = emp.exemplar ? emp.exemplar.codigoBarras : "";
    const titulo = (emp.exemplar && emp.exemplar.livro) ? emp.exemplar.livro.titulo : "";
    const alunoNome = emp.aluno ? emp.aluno.nome : "";
    const situacao = atrasado
      ? '<span class="b r">Atrasado</span>'
      : badgeStatus(emp.status);

    return `
      <tr>
        <td>${esc(alunoNome)}</td>
        <td>${esc(titulo)}</td>
        <td>${esc(codigo)}</td>
        <td>${formatarDataBr(emp.dataInicio)}</td>
        <td>${formatarDataBr(emp.dataPrevista)}</td>
        <td>${situacao}</td>
        <td class="ac">
          <button class="btn s sm" type="button" onclick="selecionarEmprestimoDevolucao('${esc(codigo)}')">Selecionar</button>
        </td>
      </tr>`;
  }).join("");
}

function selecionarEmprestimoDevolucao(codigoBarras) {
  const emp = cacheEmprestimosAtivos.find(e => e.exemplar && e.exemplar.codigoBarras === codigoBarras);
  if (!emp) return;

  codigoDevolucaoAtual = codigoBarras;
  document.getElementById("dv-codigo").value = codigoBarras;
  document.getElementById("dv-aluno").value = emp.aluno ? emp.aluno.nome : "";
  document.getElementById("dv-livro").value = (emp.exemplar && emp.exemplar.livro) ? emp.exemplar.livro.titulo : "";
  document.getElementById("dv-emp").value = formatarDataBr(emp.dataInicio);
  document.getElementById("dv-prev").value = formatarDataBr(emp.dataPrevista);
  document.getElementById("dv-efet").value = formatarDataBr(hojeIso());
}

async function confirmarDevolucao() {
  limparFeedback();
  const codigoBarras = document.getElementById("dv-codigo").value.trim() || codigoDevolucaoAtual;
  if (!codigoBarras) {
    exibirFeedback("Selecione um empréstimo ou informe o código de barras do exemplar.", "error");
    return;
  }

  try {
    const comp = await apiFetch("api/emprestimos/devolucao", {
      method: "POST",
      body: { codigoBarras }
    });

    ultimoComprovanteCodigo = comp.codigoBarras;
    const dias = Number(comp.diasAtraso || 0);
    const statusEmp = dias > 0 ? "DEVOLVIDO_COM_ATRASO" : "DEVOLVIDO_NO_PRAZO";

    document.getElementById("res-atraso").textContent = `${dias} dia(s)`;
    document.getElementById("res-status").innerHTML = badgeStatus(statusEmp);
    document.getElementById("res-exemplar").textContent = comp.codigoBarras;
    document.getElementById("res-multa").textContent = formatarMoeda(comp.valorMulta);
    document.getElementById("btn-imprimir-pdf").disabled = false;

    exibirFeedback("Devolução registrada e comprovante gerado com sucesso.", "success");
    await carregarDevolucoes();
  } catch (err) {
    exibirFeedback(err.message, "error");
  }
}

async function imprimirComprovantePdf() {
  limparFeedback();
  const codigo = ultimoComprovanteCodigo || document.getElementById("dv-codigo").value.trim();
  if (!codigo) {
    exibirFeedback("Registre uma devolução antes de emitir o comprovante PDF.", "error");
    return;
  }

  try {
    const blob = await apiFetch(`api/emprestimos/comprovante?codigoBarras=${encodeURIComponent(codigo)}`, {
      headers: { Accept: "application/pdf" }
    });
    const url = URL.createObjectURL(blob);
    const aberto = window.open(url, "_blank");
    if (!aberto) {
      const link = document.createElement("a");
      link.href = url;
      link.download = `comprovante-${codigo}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (err) {
    exibirFeedback(err.message, "error");
  }
}

// ---------- Multas e Pagamentos (UC12 / RN11 / RN12) ----------

const VALOR_DIARIO_MULTA = 2.00;
let filtroAtualMultas = "TODAS";

function normalizarDataIso(valor) {
  if (!valor) return "";
  if (Array.isArray(valor) && valor.length >= 3) {
    const [ano, mes, dia] = valor;
    return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
  }
  return String(valor).trim().slice(0, 10);
}

function calcularDiasAtraso(dataPrevista, hojeStr) {
  const prevIso = normalizarDataIso(dataPrevista);
  const hojeNormalizado = normalizarDataIso(hojeStr);
  if (!prevIso || !hojeNormalizado || prevIso >= hojeNormalizado) return 0;

  const [a1, m1, d1] = prevIso.split("-").map(Number);
  const [a2, m2, d2] = hojeNormalizado.split("-").map(Number);
  const dtPrev = Date.UTC(a1, m1 - 1, d1);
  const dtHoje = Date.UTC(a2, m2 - 1, d2);
  return Math.max(0, Math.floor((dtHoje - dtPrev) / (1000 * 60 * 60 * 24)));
}

async function carregarMultas() {
  const [multas, pagamentos, ativos] = await Promise.all([
    apiFetch("api/multas"),
    apiFetch("api/multas/pagamentos"),
    apiFetch("api/emprestimos/ativos")
  ]);

  const hoje = normalizarDataIso(hojeIso());
  cacheMultas = multas || [];

  // Multas consolidadas no banco (PENDENTE ou PAGA)
  const linhasReais = cacheMultas.map(m => {
    const alunoNome = m.emprestimo?.aluno?.nome || "—";
    const titulo = m.emprestimo?.exemplar?.livro?.titulo || "—";
    const acao = m.status === "PENDENTE"
      ? `<button class="btn sm" type="button" onclick="selecionarMulta(${m.id})">Selecionar</button>`
      : '<span class="mu">Quitada</span>';

    return `
      <tr data-status="${esc(m.status)}">
        <td>${esc(alunoNome)}</td>
        <td>${esc(titulo)}</td>
        <td>${m.diasAtraso}</td>
        <td>${formatarMoeda(m.valor)}</td>
        <td>${badgeStatus(m.status)} <span class="b g">DEVOLVIDO</span></td>
        <td class="ac">${acao}</td>
      </tr>`;
  });

  // Multas estimadas de empréstimos ATIVOS vencidos (ESTIMADA)
  const linhasEstimadas = (ativos || [])
    .filter(e => {
      const prev = normalizarDataIso(e.dataPrevista);
      return prev && prev < hoje;
    })
    .map(e => {
      const dias = calcularDiasAtraso(e.dataPrevista, hoje);
      const valorEstimado = dias * VALOR_DIARIO_MULTA;
      const alunoNome = e.aluno?.nome || "—";
      const titulo = e.exemplar?.livro?.titulo || "—";

      return `
        <tr data-status="ESTIMADA">
          <td>${esc(alunoNome)}</td>
          <td>${esc(titulo)}</td>
          <td>${dias}</td>
          <td>${formatarMoeda(valorEstimado)} <small class="mu">(estimada)</small></td>
          <td><span class="b r">ATRASADO</span> <span class="b">NÃO DEVOLVIDO</span></td>
          <td class="ac"><a class="btn s sm" href="devolucoes.html">Devolver</a></td>
        </tr>`;
    });

  const todasLinhas = [...linhasEstimadas, ...linhasReais];
  const tbodyMultas = document.querySelector("#tm tbody");
  tbodyMultas.innerHTML = todasLinhas.length === 0
    ? '<tr><td colspan="6" class="mu">Nenhuma multa registrada ou estimada.</td></tr>'
    : todasLinhas.join("");

  filtrarMultas(filtroAtualMultas);

  const tbodyPag = document.querySelector("#th tbody");
  if (!pagamentos || pagamentos.length === 0) {
    tbodyPag.innerHTML = '<tr><td colspan="4" class="mu">Nenhum pagamento registrado.</td></tr>';
  } else {
    tbodyPag.innerHTML = pagamentos.map(p => {
      const alunoNome = p.multa?.emprestimo?.aluno?.nome || "—";
      return `
        <tr>
          <td>${formatarDataBr(p.dataPagamento)}</td>
          <td>${esc(alunoNome)}</td>
          <td>${esc(p.modalidade)}</td>
          <td>${formatarMoeda(p.valorPago)}</td>
        </tr>`;
    }).join("");
  }
}

function filtrarMultas(status) {
  filtroAtualMultas = status;
  const linhas = document.querySelectorAll("#tm tbody tr[data-status]");
  linhas.forEach(linha => {
    const st = linha.getAttribute("data-status");
    linha.style.display = (status === "TODAS" || st === status) ? "" : "none";
  });
  document.querySelectorAll("#filtros button").forEach(btn => {
    btn.className = btn.getAttribute("data-f") === status ? "btn" : "btn s";
  });
}

function selecionarMulta(multaId) {
  const m = cacheMultas.find(item => item.id === multaId);
  if (!m) return;

  const alunoNome = (m.emprestimo && m.emprestimo.aluno) ? m.emprestimo.aluno.nome : "Aluno";
  document.getElementById("pm-multa-id").value = m.id;
  document.getElementById("pv").value = Number(m.valor).toFixed(2);
  document.getElementById("info-multa").innerHTML =
    `<b>Multa #${m.id}</b> — ${esc(alunoNome)} | Valor devido: ${formatarMoeda(m.valor)}`;
}

async function registrarPagamento(event) {
  event.preventDefault();
  limparFeedback();
  const multaId = Number(document.getElementById("pm-multa-id").value);
  if (!multaId) {
    exibirFeedback("Selecione uma multa pendente na tabela antes de registrar o pagamento.", "error");
    return;
  }

  try {
    await apiFetch("api/multas/pagamentos", {
      method: "POST",
      body: {
        multaId,
        valorPago: Number(document.getElementById("pv").value),
        modalidade: document.getElementById("pm").value
      }
    });
    document.getElementById("form-pagamento").reset();
    document.getElementById("pm-multa-id").value = "";
    document.getElementById("info-multa").innerHTML = "<b>Selecione uma multa pendente na tabela</b>";
    exibirFeedback("Pagamento registrado e multa quitada com sucesso (RN12).", "success");
    await carregarMultas();
  } catch (err) {
    exibirFeedback(err.message, "error");
  }
}

// Renomeie abaixo para o nome exato que seu DOMContentLoaded chama em data-page="inicio"
async function carregarInicio() {
  const [livros, ativos, multas] = await Promise.all([
    apiFetch("api/livros"),
    apiFetch("api/emprestimos/ativos"),
    apiFetch("api/multas")
  ]);

  const hoje = normalizarDataIso(hojeIso());
  const listaLivros = livros || [];
  const listaAtivos = ativos || [];
  const listaMultas = multas || [];

  // 1. Empréstimos ATIVOS com dataPrevista vencida (multa prevista)
  const atrasadosEmAberto = listaAtivos
    .filter(e => {
      const prev = normalizarDataIso(e.dataPrevista);
      return prev && prev < hoje;
    })
    .map(e => {
      const dias = calcularDiasAtraso(e.dataPrevista, hoje);
      return {
        emprestimo: e,
        diasAtraso: dias,
        valorEstimado: dias * VALOR_DIARIO_MULTA
      };
    });

  // 2. Multas já geradas de livros DEVOLVIDOS com atraso e ainda não quitadas
  const multasPendentesDevolvidos = listaMultas.filter(m => m.status === "PENDENTE");

  // Soma multas consolidadas + multas previstas
  const totalConsolidado = multasPendentesDevolvidos.reduce((acc, m) => acc + Number(m.valor || 0), 0);
  const totalEstimado = atrasadosEmAberto.reduce((acc, item) => acc + item.valorEstimado, 0);

  const totalDisponiveis = listaLivros.reduce((acc, l) => {
    if (typeof l.exemplaresDisponiveis === "number") return acc + l.exemplaresDisponiveis;
    if (typeof l.quantidadeDisponivel === "number") return acc + l.quantidadeDisponivel;
    if (Array.isArray(l.exemplares)) {
      return acc + l.exemplares.filter(ex => ex.status === "DISPONIVEL").length;
    }
    return acc;
  }, 0);

  document.getElementById("kpi-livros").textContent = listaLivros.length;
  document.getElementById("kpi-disponiveis").textContent = totalDisponiveis;
  document.getElementById("kpi-ativos").textContent = listaAtivos.length;
  document.getElementById("kpi-atrasados").textContent = atrasadosEmAberto.length;
  document.getElementById("kpi-multas").textContent = formatarMoeda(totalConsolidado + totalEstimado);

  // Alertas com duas etiquetas por item
  const boxAlertas = document.getElementById("alertas-lista");
  const alertasHtml = [];

  multasPendentesDevolvidos.forEach(m => {
    const aluno = m.emprestimo?.aluno?.nome || "Aluno";
    const titulo = m.emprestimo?.exemplar?.livro?.titulo || "Livro";
    alertasHtml.push(`
      <div class="alert-item" style="margin-bottom:10px;padding-bottom:10px;border-bottom:1px solid #eee">
        <div style="margin-bottom:4px">
          <span class="b g">DEVOLVIDO</span>
          <span class="b r">ATRASADO</span>
        </div>
        <div><b>${esc(aluno)}</b> — ${esc(titulo)} (${m.diasAtraso} dia(s) | Multa: <b>${formatarMoeda(m.valor)}</b>)</div>
      </div>
    `);
  });

  atrasadosEmAberto.forEach(item => {
    const aluno = item.emprestimo?.aluno?.nome || "Aluno";
    const titulo = item.emprestimo?.exemplar?.livro?.titulo || "Livro";
    alertasHtml.push(`
      <div class="alert-item" style="margin-bottom:10px;padding-bottom:10px;border-bottom:1px solid #eee">
        <div style="margin-bottom:4px">
          <span class="b r">ATRASADO</span>
          <span class="b">EM ABERTO</span>
        </div>
        <div><b>${esc(aluno)}</b> — ${esc(titulo)} (${item.diasAtraso} dia(s) | Prevista: <b>${formatarMoeda(item.valorEstimado)}</b>)</div>
      </div>
    `);
  });

  boxAlertas.innerHTML = alertasHtml.length > 0
    ? alertasHtml.join("")
    : '<p class="mu">Nenhum alerta de atraso ou multa pendente no momento.</p>';
}

// ---------- Reservas (Admin / Bibliotecário) ----------

async function carregarReservasAdmin() {
  const reservas = await apiFetch("api/reservas");
  const tbody = document.querySelector("#rl tbody");
  if (!reservas || reservas.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="mu">Nenhuma reserva registrada.</td></tr>';
    return;
  }

  const podeCancelar = usuarioAtual.perfil === "BIBLIOTECARIO";
  tbody.innerHTML = reservas.map(r => {
    const titulo = r.livro ? r.livro.titulo : "—";
    const nome = r.aluno ? r.aluno.nome : "—";
    const matricula = r.aluno ? r.aluno.matricula : "—";
    const btnCancelar = (podeCancelar && r.status === "ATIVA")
      ? `<button class="btn d sm" type="button" onclick="cancelarReserva(${r.id})">Cancelar</button>`
      : "";

    return `
      <tr>
        <td>${esc(titulo)}</td>
        <td>${esc(nome)}</td>
        <td>${esc(matricula)}</td>
        <td>${formatarDataBr(r.dataReserva)}</td>
        <td>${formatarDataBr(r.dataExpiracao)}</td>
        <td>${badgeStatus(r.status)}</td>
        <td class="ac">${btnCancelar}</td>
      </tr>`;
  }).join("");
}

async function cancelarReserva(reservaId) {
  limparFeedback();
  try {
    await apiFetch(`api/reservas/${reservaId}`, { method: "DELETE" });
    exibirFeedback("Reserva cancelada com sucesso.", "success");
    await carregarReservasAdmin();
  } catch (err) {
    exibirFeedback(err.message, "error");
  }
}

async function expirarReservasVencidas() {
  limparFeedback();
  try {
    const res = await apiFetch("api/reservas/expirar", { method: "POST" });
    exibirFeedback(`${res.reservasExpiradas || 0} reserva(s) expirada(s) atualizada(s) (RN06).`, "success");
    await carregarReservasAdmin();
  } catch (err) {
    exibirFeedback(err.message, "error");
  }
}

// ---------- Relatórios Gerenciais (UC14 / RN14 - exclusivo ADMINISTRADOR) ----------

async function carregarRelatorios() {
  const [atrasos, alunos] = await Promise.all([
    apiFetch("api/emprestimos/atrasos"),
    apiFetch("api/auth/alunos")
  ]);

  cacheRelatorioAtrasos = atrasos || [];
  const selectAluno = document.getElementById("ra");
  selectAluno.innerHTML = ['<option value="">Todos</option>']
    .concat((alunos || []).map(a => `<option value="${a.id}">${esc(a.nome)} (${esc(a.matricula)})</option>`))
    .join("");

  renderizarRelatorio(cacheRelatorioAtrasos);
}

function aplicarFiltrosRelatorio() {
  const de = document.getElementById("rd").value;
  const ate = document.getElementById("re").value;
  const alunoId = document.getElementById("ra").value;

  const filtrados = cacheRelatorioAtrasos.filter(e => {
    if (alunoId && (!e.aluno || String(e.aluno.id) !== alunoId)) return false;
    if (de && e.dataPrevista && e.dataPrevista < de) return false;
    if (ate && e.dataPrevista && e.dataPrevista > ate) return false;
    return true;
  });

  renderizarRelatorio(filtrados);
}

function limparFiltrosRelatorio() {
  document.getElementById("rd").value = "";
  document.getElementById("re").value = "";
  document.getElementById("ra").value = "";
  renderizarRelatorio(cacheRelatorioAtrasos);
}

function renderizarRelatorio(lista) {
  const hoje = hojeIso();
  const msPorDia = 24 * 60 * 60 * 1000;
  const dtHoje = new Date(`${hoje}T00:00:00`);

  let maiorAtraso = 0;
  const alunosUnicos = new Set();

  const tbody = document.querySelector("#tr1 tbody");
  if (!lista || lista.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="mu">Nenhum empréstimo atrasado encontrado.</td></tr>';
  } else {
    tbody.innerHTML = lista.map(e => {
      const dtPrev = e.dataPrevista ? new Date(`${e.dataPrevista}T00:00:00`) : dtHoje;
      const dias = Math.max(0, Math.floor((dtHoje - dtPrev) / msPorDia));
      if (dias > maiorAtraso) maiorAtraso = dias;
      if (e.aluno) alunosUnicos.add(e.aluno.id);

      const titulo = (e.exemplar && e.exemplar.livro) ? e.exemplar.livro.titulo : "—";
      return `
        <tr>
          <td>${esc(e.aluno ? e.aluno.nome : "—")}</td>
          <td>${esc(e.aluno ? e.aluno.matricula : "—")}</td>
          <td>${esc(titulo)}</td>
          <td>${formatarDataBr(e.dataPrevista)}</td>
          <td><span class="b r">${dias} dia(s)</span></td>
        </tr>`;
    }).join("");
  }

  document.getElementById("kpi-rel-atrasados").textContent = lista.length;
  document.getElementById("kpi-rel-alunos").textContent = alunosUnicos.size;
  document.getElementById("kpi-rel-maior").textContent = `${maiorAtraso} dia(s)`;
}

// ---------- Área do Aluno (UC2, UC3, UC4, UC16) ----------

async function carregarMinhaArea() {
  const [ativos, historico, livros, resumoDisp, reservas, multas] = await Promise.all([
    apiFetch("api/emprestimos/ativos"),
    apiFetch("api/emprestimos/historico"),
    apiFetch("api/livros"),
    apiFetch("api/exemplares/resumo"),
    apiFetch("api/reservas"),
    apiFetch("api/multas")
  ]);

  document.getElementById("dados-aluno").innerHTML = `
    <b>${esc(usuarioAtual.nome)}</b><br>
    Matrícula: ${esc(usuarioAtual.matricula || "—")}<br>
    Curso: ${esc(usuarioAtual.curso || "—")}<br>
    E-mail: ${esc(usuarioAtual.email)}`;

  const totalPendente = (multas || [])
    .filter(m => m.status === "PENDENTE")
    .reduce((acc, m) => acc + Number(m.valor || 0), 0);
  const totalPaga = (multas || [])
    .filter(m => m.status === "PAGA")
    .reduce((acc, m) => acc + Number(m.valor || 0), 0);

  document.getElementById("multas-pendentes").textContent = formatarMoeda(totalPendente);
  document.getElementById("multas-pagas").textContent = formatarMoeda(totalPaga);

  const tbAtivos = document.querySelector("#ta1 tbody");
  if (!ativos || ativos.length === 0) {
    tbAtivos.innerHTML = '<tr><td colspan="4" class="mu">Nenhum empréstimo ativo.</td></tr>';
  } else {
    const hoje = hojeIso();
    tbAtivos.innerHTML = ativos.map(e => {
      const atrasado = e.dataPrevista && e.dataPrevista < hoje;
      const titulo = (e.exemplar && e.exemplar.livro) ? e.exemplar.livro.titulo : "—";
      const codigo = e.exemplar ? e.exemplar.codigoBarras : "—";
      return `
        <tr>
          <td>${esc(titulo)}</td>
          <td>${esc(codigo)}</td>
          <td>${formatarDataBr(e.dataPrevista)}</td>
          <td>${atrasado ? '<span class="b r">Atrasado</span>' : badgeStatus(e.status)}</td>
        </tr>`;
    }).join("");
  }

  const tbCatalogo = document.querySelector("#tc tbody");
  if (!livros || livros.length === 0) {
    tbCatalogo.innerHTML = '<tr><td colspan="5" class="mu">Nenhum livro disponível no catálogo.</td></tr>';
  } else {
    tbCatalogo.innerHTML = livros.map(l => {
      const disp = Number((resumoDisp && resumoDisp[l.id]) || 0);
      const acao = disp === 0
        ? `<button class="btn sm" type="button" onclick="reservarLivroAluno(${l.id})">Reservar</button>`
        : '<span class="mu">Retirar no balcão</span>';
      return `
        <tr>
          <td>${esc(l.titulo)}</td>
          <td>${esc(l.autorPrincipal)}</td>
          <td>${esc(l.isbn)}</td>
          <td>${disp > 0 ? `<span class="b status-DISPONIVEL">${disp}</span>` : '<span class="b status-EMPRESTADO">0</span>'}</td>
          <td class="ac">${acao}</td>
        </tr>`;
    }).join("");
  }

  const tbHist = document.querySelector("#hh tbody");
  if (!historico || historico.length === 0) {
    tbHist.innerHTML = '<tr><td colspan="3" class="mu">Sem histórico de empréstimos.</td></tr>';
  } else {
    tbHist.innerHTML = historico.map(e => {
      const titulo = (e.exemplar && e.exemplar.livro) ? e.exemplar.livro.titulo : "—";
      return `
        <tr>
          <td>${esc(titulo)}</td>
          <td>${formatarDataBr(e.dataDevolucao || e.dataPrevista)}</td>
          <td>${badgeStatus(e.status)}</td>
        </tr>`;
    }).join("");
  }

  const resContainer = document.getElementById("minhas-reservas-resumo");
  if (!reservas || reservas.length === 0) {
    resContainer.innerHTML = '<p class="mu">Nenhuma reserva encontrada.</p>';
  } else {
    resContainer.innerHTML = reservas.slice(0, 5).map(r => `
      <div class="vr">
        <b>${esc(r.livro ? r.livro.titulo : "—")}</b> — ${badgeStatus(r.status)}
        <span class="mu">(Expira em ${formatarDataBr(r.dataExpiracao)})</span>
      </div>`).join("");
  }
}

async function reservarLivroAluno(livroId) {
  limparFeedback();
  try {
    await apiFetch("api/reservas", {
      method: "POST",
      body: { livroId }
    });
    exibirFeedback("Reserva registrada com sucesso!", "success");
    await carregarMinhaArea();
  } catch (err) {
    exibirFeedback(err.message, "error");
  }
}

// ---------- Reservas do Aluno (UC3 / RN05 / RN06) ----------

async function carregarReservasAluno() {
  document.getElementById("rs-data").value = formatarDataBr(hojeIso());
  document.getElementById("rs-aluno").value = usuarioAtual.nome || "";
  document.getElementById("rs-matricula").value = usuarioAtual.matricula || "";

  const [livros, resumoDisp, reservas] = await Promise.all([
    apiFetch("api/livros"),
    apiFetch("api/exemplares/resumo"),
    apiFetch("api/reservas")
  ]);

  const select = document.getElementById("rb");
  select.innerHTML = ['<option value="">Selecione o livro</option>']
    .concat((livros || []).map(l => {
      const disp = Number((resumoDisp && resumoDisp[l.id]) || 0);
      return `<option value="${l.id}">${esc(l.titulo)} — ${disp} disponível(is)</option>`;
    })).join("");

  const tbody = document.querySelector("#rr tbody");
  if (!reservas || reservas.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="mu">Nenhuma reserva encontrada.</td></tr>';
    return;
  }

  tbody.innerHTML = reservas.map(r => {
    const btnCancelar = r.status === "ATIVA"
      ? `<button class="btn d sm" type="button" onclick="cancelarReservaAluno(${r.id})">Cancelar</button>`
      : "";
    return `
      <tr>
        <td>${esc(r.livro ? r.livro.titulo : "—")}</td>
        <td>${formatarDataBr(r.dataReserva)}</td>
        <td>${formatarDataBr(r.dataExpiracao)}</td>
        <td>${badgeStatus(r.status)}</td>
        <td class="ac">${btnCancelar}</td>
      </tr>`;
  }).join("");
}

async function solicitarReservaAluno(event) {
  event.preventDefault();
  limparFeedback();
  const livroId = Number(document.getElementById("rb").value);
  if (!livroId) {
    exibirFeedback("Selecione um livro para reservar.", "error");
    return;
  }

  try {
    await apiFetch("api/reservas", {
      method: "POST",
      body: { livroId }
    });
    exibirFeedback("Reserva solicitada com sucesso!", "success");
    await carregarReservasAluno();
  } catch (err) {
    exibirFeedback(err.message, "error");
  }
}

async function cancelarReservaAluno(reservaId) {
  limparFeedback();
  try {
    await apiFetch(`api/reservas/${reservaId}`, { method: "DELETE" });
    exibirFeedback("Reserva cancelada com sucesso.", "success");
    await carregarReservasAluno();
  } catch (err) {
    exibirFeedback(err.message, "error");
  }
}

// ---------- Filtro textual local de tabelas ----------

function filtrar(input, idTabela) {
  const linhas = document.querySelectorAll(`#${idTabela} tbody tr`);
  const texto = input.value.toLowerCase();
  linhas.forEach(linha => {
    linha.style.display = linha.textContent.toLowerCase().includes(texto) ? "" : "none";
  });
}
