package dao;

import java.sql.Connection;
import java.sql.Date;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import model.Pagamento;

/**
 * DAO responsável pelo registro de {@link Pagamento} vinculado a uma multa.
 */
public class PagamentoDAO {

    public void inserir(Connection conn, Pagamento pagamento, int multaId) throws SQLException {
        String sql = "INSERT INTO pagamentos (multa_id, valor_pago, data_pagamento, modalidade) "
                + "VALUES (?, ?, ?, ?)";

        try (PreparedStatement stmt = conn.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            stmt.setInt(1, multaId);
            stmt.setBigDecimal(2, pagamento.getValorPago());
            stmt.setDate(3, Date.valueOf(pagamento.getDataPagamento()));
            stmt.setString(4, pagamento.getModalidade().name());
            stmt.executeUpdate();

            try (ResultSet keys = stmt.getGeneratedKeys()) {
                if (keys.next()) {
                    pagamento.setId(keys.getInt(1));
                }
            }
        }
    }

    public java.util.List<Pagamento> listarTodos(Integer alunoId) throws SQLException {
        String sql = "SELECT p.id, p.valor_pago, p.data_pagamento, p.modalidade, "
                + "m.id AS multa_id, m.dias_atraso, m.valor AS multa_valor, m.status AS multa_status, "
                + "emp.id AS emp_id, u.id AS aluno_id, u.nome AS aluno_nome, u.matricula "
                + "FROM pagamentos p "
                + "INNER JOIN multas m ON m.id = p.multa_id "
                + "LEFT JOIN emprestimos emp ON emp.id = m.emprestimo_id "
                + "LEFT JOIN usuarios u ON u.id = emp.aluno_id "
                + (alunoId != null ? "WHERE emp.aluno_id = ? " : "")
                + "ORDER BY p.data_pagamento DESC, p.id DESC";

        java.util.List<Pagamento> lista = new java.util.ArrayList<>();
        try (Connection conn = config.ConnectionFactory.getConnection();
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            if (alunoId != null) {
                stmt.setInt(1, alunoId);
            }
            try (java.sql.ResultSet rs = stmt.executeQuery()) {
                while (rs.next()) {
                    java.sql.Date dp = rs.getDate("data_pagamento");
                    Pagamento pagamento = new Pagamento(
                            rs.getInt("id"),
                            rs.getBigDecimal("valor_pago"),
                            dp != null ? dp.toLocalDate() : null,
                            model.enums.ModalidadePagamento.valueOf(rs.getString("modalidade")));

                    model.Emprestimo emp = null;
                    int empId = rs.getInt("emp_id");
                    if (!rs.wasNull()) {
                        model.Aluno aluno = new model.Aluno();
                        aluno.setId(rs.getInt("aluno_id"));
                        aluno.setNome(rs.getString("aluno_nome"));
                        aluno.setMatricula(rs.getString("matricula"));
                        emp = new model.Emprestimo();
                        emp.setId(empId);
                        emp.setAluno(aluno);
                    }
                    model.Multa multa = new model.Multa(
                            rs.getInt("multa_id"),
                            emp,
                            rs.getInt("dias_atraso"),
                            rs.getBigDecimal("multa_valor"),
                            model.enums.StatusMulta.valueOf(rs.getString("multa_status")));
                    pagamento.setMulta(multa);
                    lista.add(pagamento);
                }
            }
        }
        return lista;
    }
}
