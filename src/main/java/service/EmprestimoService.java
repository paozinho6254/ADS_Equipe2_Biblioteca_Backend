package service;

import config.TransactionManager;
import dao.EmprestimoDAO;
import dao.ExemplarDAO;
import dao.MultaDAO;
import dao.ReservaDAO;
import dao.UsuarioDAO;
import java.math.BigDecimal;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.List;
import model.Aluno;
import model.ComprovanteDevolucao;
import model.Emprestimo;
import model.Exemplar;
import model.Multa;
import model.Reserva;
import model.Usuario;
import model.enums.StatusEmprestimo;
import model.enums.StatusExemplar;

/**
 * Serviço responsável por empréstimos, devoluções, inadimplência e relatórios de atraso
 * (UC4, UC8, UC9, UC10, UC11, UC13, UC14, UC16 / RN07, RN08, RN09, RN10, RN11, RN14).
 */
public class EmprestimoService {

    private final UsuarioDAO usuarioDAO;
    private final EmprestimoDAO emprestimoDAO;
    private final ExemplarDAO exemplarDAO;
    private final ReservaDAO reservaDAO;
    private final MultaDAO multaDAO;
    private final FinanceiroService financeiroService;
    private final ComprovantePdfService comprovantePdfService;

    public EmprestimoService() {
        this(
                new UsuarioDAO(),
                new EmprestimoDAO(),
                new ExemplarDAO(),
                new ReservaDAO(),
                new MultaDAO(),
                new FinanceiroService(),
                new ComprovantePdfService());
    }

    public EmprestimoService(
            UsuarioDAO usuarioDAO,
            EmprestimoDAO emprestimoDAO,
            ExemplarDAO exemplarDAO,
            ReservaDAO reservaDAO,
            MultaDAO multaDAO,
            FinanceiroService financeiroService) {
        this(usuarioDAO, emprestimoDAO, exemplarDAO, reservaDAO, multaDAO, financeiroService,
                new ComprovantePdfService());
    }

    public EmprestimoService(
            UsuarioDAO usuarioDAO,
            EmprestimoDAO emprestimoDAO,
            ExemplarDAO exemplarDAO,
            ReservaDAO reservaDAO,
            MultaDAO multaDAO,
            FinanceiroService financeiroService,
            ComprovantePdfService comprovantePdfService) {
        this.usuarioDAO = usuarioDAO;
        this.emprestimoDAO = emprestimoDAO;
        this.exemplarDAO = exemplarDAO;
        this.reservaDAO = reservaDAO;
        this.multaDAO = multaDAO;
        this.financeiroService = financeiroService;
        this.comprovantePdfService = comprovantePdfService;
    }

    /**
     * Valida se o aluno está apto a realizar novos empréstimos (UC9 / RN07).
     *
     * @return {@code true} se não houver empréstimos em atraso nem multas pendentes;
     *         {@code false} caso contrário.
     */
    public boolean validarInadimplencia(int alunoId) {
        if (alunoId <= 0) {
            throw new IllegalArgumentException("Identificador do aluno inválido.");
        }

        try {
            if (multaDAO.existePendentePorAluno(alunoId)) {
                return false;
            }
            LocalDate hoje = LocalDate.now();
            List<Emprestimo> ativos = emprestimoDAO.buscarAtivosPorAluno(alunoId);
            return ativos.stream().noneMatch(emp -> emp.isAtrasado(hoje));
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao validar inadimplência do aluno.", e);
        }
    }

    /**
     * Registra um novo empréstimo validando inadimplência (UC9) e reservando o exemplar atomicamente (UC8 / RN07 / RN08).
     */
    public Emprestimo registrarEmprestimo(int alunoId, String codigoBarras) {
        if (alunoId <= 0 || codigoBarras == null || codigoBarras.isBlank()) {
            throw new IllegalArgumentException("Aluno e código de barras são obrigatórios.");
        }
        String codigo = codigoBarras.trim();

        Aluno aluno;
        Exemplar exemplar;
        try {
            aluno = usuarioDAO.buscarAlunoPorId(alunoId);
            if (aluno == null) {
                throw new IllegalArgumentException("Aluno não encontrado para o id " + alunoId + ".");
            }
            if (!validarInadimplencia(alunoId)) {
                throw new IllegalStateException(
                        "Empréstimo bloqueado: aluno possui empréstimo em atraso ou multa pendente (RN07).");
            }
            exemplar = exemplarDAO.buscarPorCodigoBarras(codigo);
            if (exemplar == null) {
                throw new IllegalArgumentException("Exemplar não encontrado: " + codigo);
            }
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao consultar dados para empréstimo.", e);
        }

        return TransactionManager.executarEmTransacao(conn -> {
            if (!exemplarDAO.reservarParaEmprestimo(conn, codigo)) {
                throw new IllegalStateException(
                        "Exemplar indisponível para empréstimo (status atual: " + exemplar.getStatus() + ").");
            }
            exemplar.alterarStatus(StatusExemplar.EMPRESTADO);

            Emprestimo emprestimo = new Emprestimo(aluno, exemplar, LocalDate.now());
            emprestimoDAO.inserir(conn, emprestimo);
            return emprestimo;
        });
    }

    /**
     * Registra a devolução de um exemplar (UC10), gera multa em caso de atraso (UC11),
     * atualiza o exemplar considerando fila de reservas (RN09) e emite o comprovante (UC13 / RN10).
     */
    public ComprovanteDevolucao registrarDevolucao(String codigoBarras) {
        if (codigoBarras == null || codigoBarras.isBlank()) {
            throw new IllegalArgumentException("O código de barras do exemplar é obrigatório.");
        }
        String codigo = codigoBarras.trim();

        Emprestimo emprestimo;
        try {
            emprestimo = emprestimoDAO.buscarAtivoPorExemplar(codigo);
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao buscar empréstimo ativo para o exemplar " + codigo + ".", e);
        }

        if (emprestimo == null) {
            throw new IllegalStateException("Não existe empréstimo ativo para o exemplar " + codigo + ".");
        }

        LocalDate hoje = LocalDate.now();
        return TransactionManager.executarEmTransacao(conn -> {
            emprestimo.registrarDevolucao(hoje);
            emprestimoDAO.atualizar(conn, emprestimo);

            Multa multa = null;
            if (emprestimo.getStatus() == StatusEmprestimo.DEVOLVIDO_COM_ATRASO) {
                multa = financeiroService.gerarMulta(conn, emprestimo);
            }

            StatusExemplar novoStatusExemplar = StatusExemplar.DISPONIVEL;
            int livroId = emprestimo.getExemplar().getLivro().getId();
            Reserva proximaReserva = reservaDAO.buscarProximaAtivaPorLivro(conn, livroId);
            while (proximaReserva != null) {
                if (proximaReserva.isExpirada(hoje)) {
                    proximaReserva.expirar();
                    reservaDAO.atualizar(conn, proximaReserva);
                    proximaReserva = reservaDAO.buscarProximaAtivaPorLivro(conn, livroId);
                } else {
                    proximaReserva.marcarComoAtendida(hoje);
                    reservaDAO.atualizar(conn, proximaReserva);
                    novoStatusExemplar = StatusExemplar.RESERVADO;
                    break;
                }
            }

            emprestimo.getExemplar().alterarStatus(novoStatusExemplar);
            exemplarDAO.atualizarStatus(conn, codigo, novoStatusExemplar);

            ComprovanteDevolucao comprovante = comprovantePdfService.gerarComprovanteDados(emprestimo, multa);
            comprovantePdfService.gerarPdfBytes(comprovante);
            return comprovante;
        });
    }

    /**
     * Gera os bytes do comprovante PDF da devolução mais recente de um exemplar (UC13 / RN10).
     */
    public byte[] emitirComprovantePdf(String codigoBarras) {
        if (codigoBarras == null || codigoBarras.isBlank()) {
            throw new IllegalArgumentException("O código de barras do exemplar é obrigatório.");
        }
        String codigo = codigoBarras.trim();

        Emprestimo emprestimo;
        try {
            emprestimo = emprestimoDAO.buscarMaisRecentePorExemplar(codigo);
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao consultar empréstimo do exemplar " + codigo + ".", e);
        }

        if (emprestimo == null || emprestimo.getDataDevolucao() == null) {
            throw new IllegalStateException("Não existe devolução registrada para o exemplar " + codigo + ".");
        }

        Multa multa = TransactionManager.executarEmTransacao(
                conn -> multaDAO.buscarPorEmprestimoId(conn, emprestimo.getId()));
        ComprovanteDevolucao comprovante = comprovantePdfService.gerarComprovanteDados(emprestimo, multa);
        return comprovantePdfService.gerarPdfBytes(comprovante);
    }

    /**
     * Gera os bytes PDF a partir de um {@link ComprovanteDevolucao} já emitido.
     */
    public byte[] gerarPdfComprovante(ComprovanteDevolucao comprovante) {
        return comprovantePdfService.gerarPdfBytes(comprovante);
    }

    /**
     * Consulta todo o histórico de empréstimos de um aluno (UC4).
     */
    public List<Emprestimo> consultarHistorico(Usuario usuario) {
        if (usuario == null || usuario.getId() <= 0) {
            throw new IllegalArgumentException("Usuário válido é obrigatório para consultar histórico.");
        }
        try {
            return emprestimoDAO.buscarPorAluno(usuario.getId());
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao consultar histórico de empréstimos.", e);
        }
    }

    /**
     * Consulta os empréstimos ativos de um aluno (UC16).
     */
    public List<Emprestimo> consultarEmprestimosAtivos(Usuario usuario) {
        if (usuario == null || usuario.getId() <= 0) {
            throw new IllegalArgumentException("Usuário válido é obrigatório para consultar empréstimos ativos.");
        }
        try {
            return emprestimoDAO.buscarAtivosPorAluno(usuario.getId());
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao consultar empréstimos ativos.", e);
        }
    }

    /**
     * Lista todos os empréstimos ativos no sistema (apoio a devoluções e dashboard).
     */
    public List<Emprestimo> consultarTodosAtivos() {
        try {
            return emprestimoDAO.buscarTodosAtivos();
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao consultar todos os empréstimos ativos.", e);
        }
    }

    /**
     * Retorna o detalhamento da situação de inadimplência de um aluno (UC9 / RN07).
     */
    public java.util.Map<String, Object> consultarSituacaoInadimplencia(int alunoId) {
        if (alunoId <= 0) {
            throw new IllegalArgumentException("Identificador do aluno inválido.");
        }
        try {
            LocalDate hoje = LocalDate.now();
            List<Emprestimo> ativos = emprestimoDAO.buscarAtivosPorAluno(alunoId);
            long atrasados = ativos.stream().filter(emp -> emp.isAtrasado(hoje)).count();
            boolean possuiMultaPendente = multaDAO.existePendentePorAluno(alunoId);
            boolean apto = atrasados == 0 && !possuiMultaPendente;

            java.util.Map<String, Object> resumo = new java.util.LinkedHashMap<>();
            resumo.put("alunoId", alunoId);
            resumo.put("apto", apto);
            resumo.put("emprestimosAtivos", ativos.size());
            resumo.put("emprestimosAtrasados", atrasados);
            resumo.put("possuiMultaPendente", possuiMultaPendente);
            return resumo;
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao consultar situação de inadimplência.", e);
        }
    }

    /**
     * Gera o relatório gerencial de empréstimos ativos com devolução expirada (UC14 / RN14).
     */
    public List<Emprestimo> gerarRelatorioAtrasos() {
        try {
            return emprestimoDAO.buscarAtrasados(LocalDate.now());
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao gerar relatório de atrasos.", e);
        }
    }
}
