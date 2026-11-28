package service;

import config.TransactionManager;
import dao.MultaDAO;
import dao.PagamentoDAO;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.SQLException;
import model.Emprestimo;
import model.Multa;
import model.Pagamento;
import model.enums.ModalidadePagamento;

/**
 * Serviço responsável pela geração de multas (UC11 / RN11) e quitação por pagamento (UC12 / RN12).
 */
public class FinanceiroService {

    private final MultaDAO multaDAO;
    private final PagamentoDAO pagamentoDAO;

    public FinanceiroService() {
        this(new MultaDAO(), new PagamentoDAO());
    }

    public FinanceiroService(MultaDAO multaDAO, PagamentoDAO pagamentoDAO) {
        this.multaDAO = multaDAO;
        this.pagamentoDAO = pagamentoDAO;
    }

    /**
     * Gera e persiste uma multa pendente na mesma transação da devolução (UC11 / RN11).
     */
    public Multa gerarMulta(Connection conn, Emprestimo emprestimo) {
        if (conn == null || emprestimo == null) {
            throw new IllegalArgumentException("Conexão e empréstimo são obrigatórios para gerar multa.");
        }

        int diasAtraso = emprestimo.calcularDiasAtraso(emprestimo.getDataDevolucao());
        if (diasAtraso <= 0) {
            throw new IllegalArgumentException("O empréstimo não possui dias de atraso para gerar multa.");
        }

        Multa multa = new Multa(diasAtraso);
        multa.setEmprestimo(emprestimo);

        try {
            multaDAO.inserir(conn, multa);
            return multa;
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao persistir multa do empréstimo " + emprestimo.getId() + ".", e);
        }
    }

    /**
     * Registra o pagamento integral de uma multa pendente e libera o aluno (UC12 / RN12).
     */
    public Pagamento registrarPagamento(int multaId, BigDecimal valor, ModalidadePagamento modalidade) {
        if (multaId <= 0) {
            throw new IllegalArgumentException("Identificador da multa inválido.");
        }

        return TransactionManager.executarEmTransacao(conn -> {
            Multa multa = multaDAO.buscarPorId(conn, multaId);
            if (multa == null) {
                throw new IllegalArgumentException("Multa não encontrada para o id " + multaId + ".");
            }

            Pagamento pagamento = multa.registrarPagamento(valor, modalidade);
            multaDAO.atualizar(conn, multa);
            pagamentoDAO.inserir(conn, pagamento, multa.getId());
            return pagamento;
        });
    }

    /**
     * Lista multas cadastradas, opcionalmente filtradas por aluno.
     */
    public java.util.List<Multa> listarMultas(Integer alunoId) {
        try {
            return multaDAO.listarTodas(alunoId);
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao listar multas.", e);
        }
    }

    /**
     * Lista o histórico de pagamentos realizados, opcionalmente filtrado por aluno.
     */
    public java.util.List<Pagamento> listarPagamentos(Integer alunoId) {
        try {
            return pagamentoDAO.listarTodos(alunoId);
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao listar pagamentos.", e);
        }
    }
}
