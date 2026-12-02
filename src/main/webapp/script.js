let usuarioAtual = null;

// Estado auxiliar das telas
let alunoEmprestimoSelecionado = null;
let exemplarEmprestimoSelecionado = null;
let codigoDevolucaoAtual = null;
let ultimoComprovanteCodigo = null;
let ultimoComprovantePagamento = null;

let cacheEmprestimosAtivos = [];
let cacheMultas = [];
let cacheRelatorioAtrasos = [];
let ultimoRelatorioFiltrado = [];
let cacheAlunosEmprestimo = [];
let cacheHistoricoAlunoAdmin = [];
let cacheHistoricoAlunoProprio = [];

let filtroAtualMultas = "TODAS";
const VALOR_DIARIO_MULTA = 2.00;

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
  "historico-aluno": ["ALUNO"],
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

function normalizarDataIso(valor) {
  if (!valor) return "";
  if (Array.isArray(valor) && valor.length >= 3) {
    const [ano, mes, dia] = valor;
    return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
  }
  return String(valor).trim().slice(0, 10);
}

function hojeIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function somarDiasIso(isoDate, dias) {
  const norm = normalizarDataIso(isoDate);
  const [y, m, d] = norm.split("-").map(Number);
  const dt = new Date(y, m - 1, d + dias);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

function formatarDataBr(valor) {
  const isoDate = normalizarDataIso(valor);
  if (!isoDate) return "—";
  const partes = isoDate.split("-");
  if (partes.length !== 3) return isoDate;
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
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
      case "historico-aluno": await carregarHistoricoAluno(); break;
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

/** Autocadastro público mantido desativado: apenas equipe interna cadastra alunos.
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
  const [livros, resumoDisp, ativos, multas] = await Promise.all([
    apiFetch("api/livros"),
    apiFetch("api/exemplares/resumo"),
    apiFetch("api/emprestimos/ativos"),
    apiFetch("api/multas")
  ]);

  const hoje = normalizarDataIso(hojeIso());
  const listaLivros = livros || [];
  const listaAtivos = ativos || [];
  const listaMultas = multas || [];

  // Total de exemplares disponíveis (usa o resumo da API ou fallback nas propriedades do livro)
  let totalDisponiveis = 0;
  if (resumoDisp && typeof resumoDisp === "object") {
    totalDisponiveis = Object.values(resumoDisp).reduce((acc, qtd) => acc + Number(qtd || 0), 0);
  } else {
    totalDisponiveis = listaLivros.reduce((acc, l) => {
      if (typeof l.exemplaresDisponiveis === "number") return acc + l.exemplaresDisponiveis;
      if (typeof l.quantidadeDisponivel === "number") return acc + l.quantidadeDisponivel;
      if (Array.isArray(l.exemplares)) {
        return acc + l.exemplares.filter(ex => ex.status === "DISPONIVEL").length;
      }
      return acc;
    }, 0);
  }

  // 1. Empréstimos ainda ATIVOS e vencidos (não devolvidos -> multa estimada)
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

  // 2. Multas já registradas de livros DEVOLVIDOS com atraso e ainda não pagas
  const multasPendentesDevolvidos = listaMultas.filter(m => m.status === "PENDENTE");

  const totalConsolidado = multasPendentesDevolvidos.reduce((acc, m) => acc + Number(m.valor || 0), 0);
  const totalEstimado = atrasadosEmAberto.reduce((acc, item) => acc + item.valorEstimado, 0);

  document.getElementById("kpi-livros").textContent = listaLivros.length;
  document.getElementById("kpi-disponiveis").textContent = totalDisponiveis;
  document.getElementById("kpi-ativos").textContent = listaAtivos.length;
  document.getElementById("kpi-atrasados").textContent = atrasadosEmAberto.length;
  document.getElementById("kpi-multas").textContent = formatarMoeda(totalConsolidado + totalEstimado);

  // Renderização dos alertas com duas etiquetas por item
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
        <div><b>${esc(aluno)}</b> — ${esc(titulo)} (${item.diasAtraso} dia(s) | Estimada: <b>${formatarMoeda(item.valorEstimado)}</b>)</div>
      </div>
    `);
  });

  boxAlertas.innerHTML = alertasHtml.length > 0
    ? alertasHtml.join("")
    : '<p class="mu">Nenhum alerta de atraso ou multa pendente no momento.</p>';
}

// ---------- Alunos (UC1e1 / RN02 / RN07 / Histórico para Admin e Bibliotecário) ----------

async function carregarAlunos() {
  const [alunos, ativos, multas] = await Promise.all([
    apiFetch("api/auth/alunos"),
    apiFetch("api/emprestimos/ativos"),
    apiFetch("api/multas")
  ]);

  const hoje = normalizarDataIso(hojeIso());
  const alunosComAtraso = new Set(
    (ativos || [])
      .filter(e => {
        const prev = normalizarDataIso(e.dataPrevista);
        return prev && prev < hoje && e.aluno;
      })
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
  } else {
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

  // Pré-carrega a próxima matrícula institucional ao abrir a tela de alunos
  await carregarProximaMatricula();
}

async function verSituacaoAluno(alunoId, alunoNome) {
  limparFeedback();
  try {
    const [ativos, multas, historico] = await Promise.all([
      apiFetch(`api/emprestimos/ativos?alunoId=${alunoId}`),
      apiFetch(`api/multas?alunoId=${alunoId}`),
      apiFetch(`api/emprestimos/historico?alunoId=${alunoId}`)
    ]);

    const hoje = normalizarDataIso(hojeIso());
    const listaAtivos = ativos || [];
    const listaMultas = multas || [];
    cacheHistoricoAlunoAdmin = historico || [];

    const qtdAtrasados = listaAtivos.filter(e => {
      const prev = normalizarDataIso(e.dataPrevista);
      return prev && prev < hoje;
    }).length;
    const qtdMultasPendentes = listaMultas.filter(m => m.status === "PENDENTE").length;

    document.getElementById("aluno-sel-nome").innerHTML = `<b>${esc(alunoNome)}</b>`;
    document.getElementById("st-ativos").textContent = listaAtivos.length;
    document.getElementById("st-atrasados").textContent = qtdAtrasados;
    document.getElementById("st-multas").textContent = qtdMultasPendentes > 0 ? `Sim (${qtdMultasPendentes})` : "Não";

    const tituloHist = document.getElementById("hist-aluno-titulo");
    if (tituloHist) {
      tituloHist.textContent = `— ${alunoNome}`;
    }

    const selectFiltro = document.getElementById("filtro-hist-admin");
    if (selectFiltro) selectFiltro.value = "TODOS";

    renderizarHistoricoAlunoAdmin(cacheHistoricoAlunoAdmin);

    const tbodyMultas = document.querySelector("#thm-admin tbody");
    if (tbodyMultas) {
      if (listaMultas.length === 0) {
        tbodyMultas.innerHTML = '<tr><td colspan="4" class="mu">Nenhuma multa registrada para este aluno.</td></tr>';
      } else {
        tbodyMultas.innerHTML = listaMultas.map(m => {
          const titulo = m.emprestimo?.exemplar?.livro?.titulo || "—";
          return `
            <tr>
              <td>${esc(titulo)}</td>
              <td>${m.diasAtraso} dia(s)</td>
              <td>${formatarMoeda(m.valor)}</td>
              <td>${badgeStatus(m.status)}</td>
            </tr>`;
        }).join("");
      }
    }
  } catch (err) {
    exibirFeedback(err.message, "error");
  }
}

function filtrarHistoricoAlunoAdmin() {
  const filtro = document.getElementById("filtro-hist-admin")?.value || "TODOS";
  const filtrados = cacheHistoricoAlunoAdmin.filter(
    e => filtro === "TODOS" || e.status === filtro
  );
  renderizarHistoricoAlunoAdmin(filtrados);
}

function renderizarHistoricoAlunoAdmin(lista) {
  const tbody = document.querySelector("#tha-admin tbody");
  if (!tbody) return;

  if (!lista || lista.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="mu">Nenhum registro encontrado para este filtro.</td></tr>';
    return;
  }

  const hoje = normalizarDataIso(hojeIso());
  tbody.innerHTML = lista.map(e => {
    const titulo = e.exemplar?.livro?.titulo || "—";
    const codigo = e.exemplar?.codigoBarras || "—";
    const prevIso = normalizarDataIso(e.dataPrevista);
    const atrasadoAtivo = e.status === "ATIVO" && prevIso && prevIso < hoje;
    const situacao = atrasadoAtivo
      ? '<span class="b r">Atrasado (Em aberto)</span>'
      : badgeStatus(e.status);

    return `
      <tr>
        <td>${esc(titulo)}</td>
        <td>${esc(codigo)}</td>
        <td>${formatarDataBr(e.dataInicio)}</td>
        <td>${formatarDataBr(e.dataPrevista)}</td>
        <td>${e.dataDevolucao ? formatarDataBr(e.dataDevolucao) : '<span class="mu">Em aberto</span>'}</td>
        <td>${situacao}</td>
      </tr>`;
  }).join("");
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
    const dados = await apiFetch("api/auth/proxima-matricula");
    if (dados && dados.matricula) {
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

// ---------- Empréstimos (UC8 / UC9 / RN07 / RN08 — Busca por Nome, Matrícula ou E-mail) ----------

function carregarEmprestimos() {
  const hoje = hojeIso();
  const prevista = somarDiasIso(hoje, 7);
  document.getElementById("dt-inicio").value = formatarDataBr(hoje);
  document.getElementById("dt-prevista").value = formatarDataBr(prevista);

  cacheAlunosEmprestimo = [];
  const inputAluno = document.getElementById("lm");
  if (inputAluno && !inputAluno.dataset.enterBound) {
    inputAluno.dataset.enterBound = "1";
    inputAluno.addEventListener("keydown", e => {
      if (e.key === "Enter") {
        e.preventDefault();
        localizarAlunoEmprestimo();
      }
    });
  }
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

function normalizarBuscaAluno(texto) {
  return String(texto || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

async function localizarAlunoEmprestimo() {
  limparFeedback();
  const termo = document.getElementById("lm").value.trim();
  if (!termo) {
    exibirFeedback("Informe o nome, matrícula ou e-mail do aluno.", "error");
    return;
  }

  try {
    if (cacheAlunosEmprestimo.length === 0) {
      cacheAlunosEmprestimo = (await apiFetch("api/auth/alunos")) || [];
    }

    const busca = normalizarBuscaAluno(termo);
    const exatoMatricula = cacheAlunosEmprestimo.find(
      a => normalizarBuscaAluno(a.matricula) === busca
    );
    const encontrados = exatoMatricula
      ? [exatoMatricula]
      : cacheAlunosEmprestimo.filter(a =>
          normalizarBuscaAluno(a.nome).includes(busca) ||
          normalizarBuscaAluno(a.matricula).includes(busca) ||
          normalizarBuscaAluno(a.email).includes(busca)
        );

    if (encontrados.length === 0) {
      alunoEmprestimoSelecionado = null;
      document.getElementById("info-aluno").innerHTML = "<b>—</b>";
      atualizarBadgeValidacao("val-aluno", false, "OK", "Não encontrado");
      atualizarBadgeValidacao("val-atraso", null);
      atualizarBadgeValidacao("val-multa", null);
      exibirFeedback("Nenhum aluno encontrado para o termo informado.", "error");
      return;
    }

    if (encontrados.length === 1) {
      await selecionarAlunoEmprestimoPorId(encontrados[0].id);
      return;
    }

    // Múltiplos resultados (homônimos ou nomes parecidos): exibe botões para desempate
    alunoEmprestimoSelecionado = null;
    atualizarBadgeValidacao("val-aluno", null);
    atualizarBadgeValidacao("val-atraso", null);
    atualizarBadgeValidacao("val-multa", null);

    document.getElementById("info-aluno").innerHTML =
      `<b>${encontrados.length} alunos encontrados:</b><div class="qa" style="margin-top:6px">` +
      encontrados.map(a =>
        `<button class="btn s sm" type="button" onclick="selecionarAlunoEmprestimoPorId(${a.id})">` +
        `${esc(a.nome)} — ${esc(a.matricula)} (${esc(a.curso)})</button>`
      ).join("") +
      `</div>`;
  } catch (err) {
    alunoEmprestimoSelecionado = null;
    document.getElementById("info-aluno").innerHTML = "<b>—</b>";
    atualizarBadgeValidacao("val-aluno", false, "OK", "Não encontrado");
    atualizarBadgeValidacao("val-atraso", null);
    atualizarBadgeValidacao("val-multa", null);
    exibirFeedback(err.message, "error");
  }
}

async function selecionarAlunoEmprestimoPorId(alunoId) {
  limparFeedback();
  const aluno = cacheAlunosEmprestimo.find(a => a.id === alunoId);
  if (!aluno) return;

  try {
    const situacao = await apiFetch(`api/emprestimos/inadimplencia?alunoId=${aluno.id}`);
    alunoEmprestimoSelecionado = aluno;

    document.getElementById("lm").value = aluno.nome;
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
  const hoje = normalizarDataIso(hojeIso());

  if (!cacheEmprestimosAtivos || cacheEmprestimosAtivos.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="mu">Nenhum empréstimo ativo no momento.</td></tr>';
    return;
  }

  tbody.innerHTML = cacheEmprestimosAtivos.map(emp => {
    const prevIso = normalizarDataIso(emp.dataPrevista);
    const atrasado = prevIso && prevIso < hoje;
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

// ---------- Multas e Pagamentos (UC12 / RN11 / RN12 / Comprovante TXT) ----------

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

  const valorPago = Number(document.getElementById("pv").value);
  const modalidade = document.getElementById("pm").value;
  const multaOriginal = cacheMultas.find(item => item.id === multaId) || {};

  try {
    const pagamento = await apiFetch("api/multas/pagamentos", {
      method: "POST",
      body: {
        multaId,
        valorPago,
        modalidade
      }
    });

    const emp = pagamento?.multa?.emprestimo || multaOriginal.emprestimo || {};
    const aluno = emp.aluno || {};
    const exemplar = emp.exemplar || {};
    const livro = exemplar.livro || {};

    ultimoComprovantePagamento = {
      pagamentoId: pagamento?.id || "—",
      multaId,
      dataPagamento: formatarDataBr(pagamento?.dataPagamento || hojeIso()),
      horaEmissao: new Date().toLocaleTimeString("pt-BR"),
      alunoNome: aluno.nome || "—",
      alunoMatricula: aluno.matricula || "—",
      alunoCurso: aluno.curso || "—",
      livroTitulo: livro.titulo || "—",
      codigoBarras: exemplar.codigoBarras || "—",
      diasAtraso: pagamento?.multa?.diasAtraso ?? multaOriginal.diasAtraso ?? 0,
      valorPago: formatarMoeda(pagamento?.valorPago ?? valorPago),
      modalidade: pagamento?.modalidade || modalidade,
      operador: (typeof usuarioAtual !== "undefined" && usuarioAtual?.nome) ? usuarioAtual.nome : "Bibliotecário"
    };

    abrirModalComprovante(ultimoComprovantePagamento);

    document.getElementById("form-pagamento").reset();
    document.getElementById("pm-multa-id").value = "";
    document.getElementById("info-multa").innerHTML = "<b>Selecione uma multa pendente na tabela</b>";
    exibirFeedback("Pagamento registrado e multa quitada com sucesso (RN12).", "success");
    await carregarMultas();
  } catch (err) {
    exibirFeedback(err.message, "error");
  }
}

function abrirModalComprovante(dados) {
  const modal = document.getElementById("modal-comprovante-pagamento");
  const box = document.getElementById("detalhes-comprovante-pagamento");
  if (!modal || !box) return;

  box.innerHTML = `
    <div><b>Comprovante Nº:</b> ${esc(String(dados.pagamentoId))} (Multa #${esc(String(dados.multaId))})</div>
    <div><b>Data / Hora:</b> ${esc(dados.dataPagamento)} às ${esc(dados.horaEmissao)}</div>
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:8px 0">
    <div><b>Aluno:</b> ${esc(dados.alunoNome)}</div>
    <div><b>Matrícula:</b> ${esc(dados.alunoMatricula)} | <b>Curso:</b> ${esc(dados.alunoCurso)}</div>
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:8px 0">
    <div><b>Livro:</b> ${esc(dados.livroTitulo)}</div>
    <div><b>Exemplar:</b> ${esc(dados.codigoBarras)} | <b>Atraso:</b> ${esc(String(dados.diasAtraso))} dia(s)</div>
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:8px 0">
    <div><b>Modalidade:</b> ${esc(dados.modalidade)}</div>
    <div><b>Valor Pago:</b> <span style="font-size:1.05rem;font-weight:700">${esc(dados.valorPago)}</span></div>
    <div><b>Atendente:</b> ${esc(dados.operador)}</div>
  `;

  modal.style.display = "flex";
}

function fecharModalComprovante() {
  const modal = document.getElementById("modal-comprovante-pagamento");
  if (modal) modal.style.display = "none";
}

function baixarComprovantePagamentoTxt() {
  if (!ultimoComprovantePagamento) return;
  const d = ultimoComprovantePagamento;

  const conteudo = [
    "============================================================",
    "           UNIBIBLIO - COMPROVANTE DE PAGAMENTO             ",
    "============================================================",
    `Comprovante N.: ${d.pagamentoId} (Multa #${d.multaId})`,
    `Data/Hora.....: ${d.dataPagamento} as ${d.horaEmissao}`,
    "------------------------------------------------------------",
    "DADOS DO ALUNO",
    `Nome..........: ${d.alunoNome}`,
    `Matricula.....: ${d.alunoMatricula}`,
    `Curso.........: ${d.alunoCurso}`,
    "------------------------------------------------------------",
    "REFERENCIA DO EMPRESTIMO",
    `Livro.........: ${d.livroTitulo}`,
    `Exemplar......: ${d.codigoBarras}`,
    `Dias de atraso: ${d.diasAtraso} dia(s)`,
    "------------------------------------------------------------",
    "DADOS FINANCEIROS",
    `Modalidade....: ${d.modalidade}`,
    `Valor Pago....: ${d.valorPago}`,
    "Status........: PAGA / QUITADA",
    "------------------------------------------------------------",
    `Responsavel...: ${d.operador}`,
    "============================================================"
  ].join("\r\n");

  const blob = new Blob([conteudo], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `comprovante-pagamento-${d.pagamentoId}.txt`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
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

// ---------- Relatórios Gerenciais (UC14 / RN14 - exclusivo ADMINISTRADOR + TXT) ----------

async function carregarRelatorios() {
  limparFeedback();
  try {
    const [atrasos, alunos] = await Promise.all([
      apiFetch("api/emprestimos/atrasos"),
      apiFetch("api/auth/alunos")
    ]);

    cacheRelatorioAtrasos = atrasos || [];
    const selectAluno = document.getElementById("ra");
    if (selectAluno) {
      const selecionado = selectAluno.value;
      selectAluno.innerHTML = ['<option value="">Todos</option>']
        .concat((alunos || []).map(a => `<option value="${a.id}">${esc(a.nome)} (${esc(a.matricula)})</option>`))
        .join("");
      selectAluno.value = selecionado;
    }

    await aplicarFiltrosRelatorio(false, false);
  } catch (err) {
    exibirFeedback(err.message, "error");
  }
}

async function aplicarFiltrosRelatorio(recarregar = true, notificar = true) {
  limparFeedback();
  const de = document.getElementById("rd").value;
  const ate = document.getElementById("re").value;
  const alunoId = document.getElementById("ra").value;

  if (de && ate && de > ate) {
    exibirFeedback("A data inicial ('De') não pode ser maior que a data final ('Até').", "error");
    return;
  }

  try {
    if (recarregar || !Array.isArray(cacheRelatorioAtrasos)) {
      const atrasos = await apiFetch("api/emprestimos/atrasos");
      cacheRelatorioAtrasos = atrasos || [];
    }

    const filtrados = cacheRelatorioAtrasos.filter(e => {
      const prevIso = normalizarDataIso(e.dataPrevista);
      if (alunoId && (!e.aluno || String(e.aluno.id) !== alunoId)) return false;
      if (de && prevIso && prevIso < de) return false;
      if (ate && prevIso && prevIso > ate) return false;
      return true;
    });

    ultimoRelatorioFiltrado = filtrados;
    renderizarRelatorio(filtrados);

    if (notificar) {
      exibirFeedback(
        `Relatório gerado com sucesso: ${filtrados.length} empréstimo(s) atrasado(s) encontrado(s).`,
        "success"
      );
    }
  } catch (err) {
    exibirFeedback(err.message, "error");
  }
}

function limparFiltrosRelatorio() {
  document.getElementById("rd").value = "";
  document.getElementById("re").value = "";
  document.getElementById("ra").value = "";
  aplicarFiltrosRelatorio(true, true);
}

function renderizarRelatorio(lista) {
  const hoje = normalizarDataIso(hojeIso());
  const msPorDia = 24 * 60 * 60 * 1000;
  const [ah, mh, dh] = hoje.split("-").map(Number);
  const dtHoje = Date.UTC(ah, mh - 1, dh);

  let maiorAtraso = 0;
  const alunosUnicos = new Set();

  const tbody = document.querySelector("#tr1 tbody");
  if (!lista || lista.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="mu">Nenhum empréstimo atrasado encontrado para os filtros informados.</td></tr>';
  } else {
    tbody.innerHTML = lista.map(e => {
      const prevIso = normalizarDataIso(e.dataPrevista);
      let dias = 0;
      if (prevIso) {
        const [ap, mp, dp] = prevIso.split("-").map(Number);
        dias = Math.max(0, Math.floor((dtHoje - Date.UTC(ap, mp - 1, dp)) / msPorDia));
      }
      if (dias > maiorAtraso) maiorAtraso = dias;
      if (e.aluno) alunosUnicos.add(e.aluno.id);

      const titulo = (e.exemplar && e.exemplar.livro) ? e.exemplar.livro.titulo : "—";
      return `
        <tr>
          <td>${esc(e.aluno ? e.aluno.nome : "—")}</td>
          <td>${esc(e.aluno ? e.aluno.matricula : "—")}</td>
          <td>${esc(titulo)}</td>
          <td>${formatarDataBr(prevIso)}</td>
          <td><span class="b r">${dias} dia(s)</span></td>
        </tr>`;
    }).join("");
  }

  document.getElementById("kpi-rel-atrasados").textContent = lista.length;
  document.getElementById("kpi-rel-alunos").textContent = alunosUnicos.size;
  document.getElementById("kpi-rel-maior").textContent = `${maiorAtraso} dia(s)`;
}

function baixarRelatorioAtrasosTxt() {
  if (!ultimoRelatorioFiltrado || ultimoRelatorioFiltrado.length === 0) {
    exibirFeedback("Não há registros no relatório atual para exportar.", "error");
    return;
  }

  const hoje = normalizarDataIso(hojeIso());
  const msPorDia = 24 * 60 * 60 * 1000;
  const [ah, mh, dh] = hoje.split("-").map(Number);
  const dtHoje = Date.UTC(ah, mh - 1, dh);

  const linhas = [
    "======================================================================",
    "           UNIBIBLIO - RELATORIO GERENCIAL DE ATRASOS (RN14)          ",
    "======================================================================",
    `Emissao.......: ${formatarDataBr(hoje)} as ${new Date().toLocaleTimeString("pt-BR")}`,
    `Total.........: ${ultimoRelatorioFiltrado.length} emprestimo(s) em atraso`,
    "----------------------------------------------------------------------"
  ];

  ultimoRelatorioFiltrado.forEach((e, idx) => {
    const prevIso = normalizarDataIso(e.dataPrevista);
    const [ap, mp, dp] = prevIso.split("-").map(Number);
    const dias = Math.max(0, Math.floor((dtHoje - Date.UTC(ap, mp - 1, dp)) / msPorDia));
    const multaEst = formatarMoeda(dias * VALOR_DIARIO_MULTA);

    linhas.push(
      `${idx + 1}. Aluno....: ${e.aluno?.nome || "—"} (Mat.: ${e.aluno?.matricula || "—"})`,
      `   Livro....: ${e.exemplar?.livro?.titulo || "—"} [${e.exemplar?.codigoBarras || "—"}]`,
      `   Prevista.: ${formatarDataBr(prevIso)} | Atraso: ${dias} dia(s) | Multa est.: ${multaEst}`,
      "----------------------------------------------------------------------"
    );
  });

  const blob = new Blob([linhas.join("\r\n")], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `relatorio-atrasos-${hoje}.txt`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// ---------- Área do Aluno e Histórico Exclusivo (UC2, UC3, UC4, UC16) ----------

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
    const hoje = normalizarDataIso(hojeIso());
    tbAtivos.innerHTML = ativos.map(e => {
      const prevIso = normalizarDataIso(e.dataPrevista);
      const atrasado = prevIso && prevIso < hoje;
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

async function carregarHistoricoAluno() {
  const [historico, multas] = await Promise.all([
    apiFetch("api/emprestimos/historico"),
    apiFetch("api/multas")
  ]);

  cacheHistoricoAlunoProprio = historico || [];

  const elTotal = document.getElementById("ha-total");
  const elAtivos = document.getElementById("ha-ativos");
  const elPrazo = document.getElementById("ha-prazo");
  const elAtraso = document.getElementById("ha-atraso");

  if (elTotal) elTotal.textContent = cacheHistoricoAlunoProprio.length;
  if (elAtivos) elAtivos.textContent = cacheHistoricoAlunoProprio.filter(e => e.status === "ATIVO").length;
  if (elPrazo) elPrazo.textContent = cacheHistoricoAlunoProprio.filter(e => e.status === "DEVOLVIDO_NO_PRAZO").length;
  if (elAtraso) elAtraso.textContent = cacheHistoricoAlunoProprio.filter(e => e.status === "DEVOLVIDO_COM_ATRASO").length;

  renderizarTabelaHistoricoProprio(cacheHistoricoAlunoProprio);

  const tbodyMultas = document.querySelector("#thm tbody");
  if (tbodyMultas) {
    const listaMultas = multas || [];
    if (listaMultas.length === 0) {
      tbodyMultas.innerHTML = '<tr><td colspan="4" class="mu">Nenhuma multa registrada no seu histórico.</td></tr>';
    } else {
      tbodyMultas.innerHTML = listaMultas.map(m => {
        const titulo = m.emprestimo?.exemplar?.livro?.titulo || "—";
        return `
          <tr>
            <td>${esc(titulo)}</td>
            <td>${m.diasAtraso} dia(s)</td>
            <td>${formatarMoeda(m.valor)}</td>
            <td>${badgeStatus(m.status)}</td>
          </tr>`;
      }).join("");
    }
  }
}

function renderizarTabelaHistoricoProprio(lista) {
  const tbody = document.querySelector("#tha tbody");
  if (!tbody) return;

  if (!lista || lista.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="mu">Nenhum empréstimo registrado no seu histórico.</td></tr>';
    return;
  }

  const hoje = normalizarDataIso(hojeIso());
  tbody.innerHTML = lista.map(e => {
    const livro = e.exemplar?.livro;
    const titulo = livro ? `${esc(livro.titulo)} <small class="mu">(${esc(livro.autorPrincipal || "")})</small>` : "—";
    const codigo = e.exemplar?.codigoBarras || "—";
    const prevIso = normalizarDataIso(e.dataPrevista);
    const atrasadoAtivo = e.status === "ATIVO" && prevIso && prevIso < hoje;
    const situacao = atrasadoAtivo
      ? '<span class="b r">Atrasado (Em aberto)</span>'
      : badgeStatus(e.status);

    return `
      <tr>
        <td>${titulo}</td>
        <td>${esc(codigo)}</td>
        <td>${formatarDataBr(e.dataInicio)}</td>
        <td>${formatarDataBr(e.dataPrevista)}</td>
        <td>${e.dataDevolucao ? formatarDataBr(e.dataDevolucao) : '<span class="mu">Em aberto</span>'}</td>
        <td>${situacao}</td>
      </tr>`;
  }).join("");
}

function filtrarHistoricoAluno() {
  const termo = (document.getElementById("ha-busca")?.value || "").toLowerCase().trim();
  const status = document.getElementById("ha-status")?.value || "TODOS";

  const filtrados = cacheHistoricoAlunoProprio.filter(e => {
    if (status !== "TODOS" && e.status !== status) return false;
    if (!termo) return true;
    const titulo = (e.exemplar?.livro?.titulo || "").toLowerCase();
    const autor = (e.exemplar?.livro?.autorPrincipal || "").toLowerCase();
    const codigo = (e.exemplar?.codigoBarras || "").toLowerCase();
    return titulo.includes(termo) || autor.includes(termo) || codigo.includes(termo);
  });

  renderizarTabelaHistoricoProprio(filtrados);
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