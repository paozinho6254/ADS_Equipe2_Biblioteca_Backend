package service;

import config.TransactionManager;
import dao.ExemplarDAO;
import dao.ReservaDAO;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.List;
import model.Aluno;
import model.Emprestimo;
import model.Livro;
import model.Reserva;

/**
 * Serviço responsável pelo fluxo de reservas de livros (UC3 / RN05 / RN06).
 */
public class ReservaService {

    private static final int PRAZO_EXPIRACAO_DIAS = 3;

    private final ReservaDAO reservaDAO;
    private final ExemplarDAO exemplarDAO;
    private final EmprestimoService emprestimoService;

    public ReservaService() {
        this(new ReservaDAO(), new ExemplarDAO(), new EmprestimoService());
    }

    public ReservaService(ReservaDAO reservaDAO, ExemplarDAO exemplarDAO, EmprestimoService emprestimoService) {
        this.reservaDAO = reservaDAO;
        this.exemplarDAO = exemplarDAO;
        this.emprestimoService = emprestimoService;
    }

    /**
     * Registra uma reserva para o aluno quando todos os exemplares estiverem indisponíveis
     * e não houver reserva ou empréstimo ativo do mesmo livro (UC3 / RN05 / RN06).
     */
    public Reserva reservarLivro(int alunoId, int livroId) {
        if (alunoId <= 0 || livroId <= 0) {
            throw new IllegalArgumentException("Identificadores de aluno e livro devem ser válidos.");
        }

        try {
            if (exemplarDAO.contarDisponiveisPorLivro(livroId) > 0) {
                throw new IllegalStateException(
                        "Há exemplares disponíveis para empréstimo imediato; reserva não permitida (RN05).");
            }
            if (reservaDAO.existeAtivaPorAlunoELivro(alunoId, livroId)) {
                throw new IllegalStateException(
                        "O aluno já possui uma reserva ativa para este livro (RN05).");
            }
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao validar condições de reserva.", e);
        }

        Aluno alunoRef = new Aluno();
        alunoRef.setId(alunoId);

        List<Emprestimo> ativosDoAluno = emprestimoService.consultarEmprestimosAtivos(alunoRef);
        boolean possuiEmprestimoDoLivro = ativosDoAluno.stream()
                .anyMatch(emp -> emp.getExemplar() != null
                        && emp.getExemplar().getLivro() != null
                        && emp.getExemplar().getLivro().getId() == livroId);
        if (possuiEmprestimoDoLivro) {
            throw new IllegalStateException(
                    "O aluno já possui um empréstimo ativo para este livro (RN05).");
        }

        Livro livroRef = new Livro();
        livroRef.setId(livroId);

        LocalDate hoje = LocalDate.now();
        Reserva reserva = new Reserva(alunoRef, livroRef, hoje, hoje.plusDays(PRAZO_EXPIRACAO_DIAS));

        return TransactionManager.executarEmTransacao(conn -> {
            reservaDAO.inserir(conn, reserva);
            return reserva;
        });
    }

    /**
     * Transiciona reservas ativas com data de expiração vencida para EXPIRADA (RN06).
     */
    public int expirarReservasVencidas() {
        List<Reserva> expiradas;
        try {
            expiradas = reservaDAO.buscarExpiradas(LocalDate.now());
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao buscar reservas expiradas.", e);
        }

        if (expiradas.isEmpty()) {
            return 0;
        }

        return TransactionManager.executarEmTransacao(conn -> {
            int total = 0;
            for (Reserva reserva : expiradas) {
                reserva.expirar();
                reservaDAO.atualizar(conn, reserva);
                total++;
            }
            return total;
        });
    }

    /**
     * Cancela uma reserva ativa pelo identificador.
     */
    public void cancelarReserva(int reservaId) {
        if (reservaId <= 0) {
            throw new IllegalArgumentException("Identificador de reserva inválido.");
        }

        TransactionManager.executarSemRetorno(conn -> {
            Reserva reserva = reservaDAO.buscarPorId(conn, reservaId);
            if (reserva == null) {
                throw new IllegalArgumentException("Reserva não encontrada para o id " + reservaId + ".");
            }
            reserva.cancelar();
            reservaDAO.atualizar(conn, reserva);
        });
    }

    /**
     * Lista as reservas de um aluno específico.
     */
    public List<Reserva> listarReservasPorAluno(int alunoId) {
        if (alunoId <= 0) {
            throw new IllegalArgumentException("Identificador do aluno inválido.");
        }
        try {
            return reservaDAO.buscarPorAluno(alunoId);
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao listar reservas do aluno.", e);
        }
    }

    /**
     * Lista todas as reservas registradas no sistema.
     */
    public List<Reserva> listarTodasReservas() {
        try {
            return reservaDAO.listarTodas();
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao listar reservas.", e);
        }
    }
}
