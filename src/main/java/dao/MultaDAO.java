package dao;

import config.ConnectionFactory;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.sql.Types;
import model.Emprestimo;
import model.Multa;
import model.enums.StatusMulta;

/**
 * DAO responsável pela persistência de {@link Multa}.
 */
public class MultaDAO {

    public void inserir(Connection conn, Multa multa) throws SQLException {
        String sql = "INSERT INTO multas (emprestimo_id, dias_atraso, valor, status) VALUES (?, ?, ?, ?)";

        try (PreparedStatement stmt = conn.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            if (multa.getEmprestimo() != null && multa.getEmprestimo().getId() > 0) {
                stmt.setInt(1, multa.getEmprestimo().getId());
            } else {
                stmt.setNull(1, Types.INTEGER);
            }
            stmt.setInt(2, multa.getDiasAtraso());
            stmt.setBigDecimal(3, multa.getValor());
            stmt.setString(4, multa.getStatus().name());
            stmt.executeUpdate();

            try (ResultSet keys = stmt.getGeneratedKeys()) {
                if (keys.next()) {
                    multa.setId(keys.getInt(1));
                }
            }
        }
    }

    public Multa buscarPorId(Connection conn, int id) throws SQLException {
        String sql = "SELECT id, emprestimo_id, dias_atraso, valor, status FROM multas WHERE id = ?";

        try (PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setInt(1, id);
            try (ResultSet rs = stmt.executeQuery()) {
                if (rs.next()) {
                    Emprestimo emprestimo = null;
                    int emprestimoId = rs.getInt("emprestimo_id");
                    if (!rs.wasNull()) {
                        emprestimo = new Emprestimo();
                        emprestimo.setId(emprestimoId);
                    }
                    return new Multa(
                            rs.getInt("id"),
                            emprestimo,
                            rs.getInt("dias_atraso"),
                            rs.getBigDecimal("valor"),
                            StatusMulta.valueOf(rs.getString("status")));
                }
            }
        }
        return null;
    }

    public boolean existePendentePorAluno(int alunoId) throws SQLException {
        String sql = "SELECT 1 FROM multas m "
                + "INNER JOIN emprestimos emp ON emp.id = m.emprestimo_id "
                + "WHERE emp.aluno_id = ? AND m.status = ? LIMIT 1";

        try (Connection conn = ConnectionFactory.getConnection();
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setInt(1, alunoId);
            stmt.setString(2, StatusMulta.PENDENTE.name());
            try (ResultSet rs = stmt.executeQuery()) {
                return rs.next();
            }
        }
    }

    public Multa buscarPorEmprestimoId(Connection conn, int emprestimoId) throws SQLException {
        String sql = "SELECT id, emprestimo_id, dias_atraso, valor, status FROM multas WHERE emprestimo_id = ?";

        try (PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setInt(1, emprestimoId);
            try (ResultSet rs = stmt.executeQuery()) {
                if (rs.next()) {
                    Emprestimo emprestimo = new Emprestimo();
                    emprestimo.setId(emprestimoId);
                    return new Multa(
                            rs.getInt("id"),
                            emprestimo,
                            rs.getInt("dias_atraso"),
                            rs.getBigDecimal("valor"),
                            StatusMulta.valueOf(rs.getString("status")));
                }
            }
        }
        return null;
    }

    public java.util.List<Multa> listarTodas(Integer alunoId) throws SQLException {
        String sql = "SELECT m.id, m.dias_atraso, m.valor, m.status, "
                + "emp.id AS emp_id, emp.data_inicio, emp.data_prevista, emp.data_devolucao, emp.status AS emp_status, "
                + "u.id AS aluno_id, u.nome AS aluno_nome, u.email AS aluno_email, u.matricula, u.curso, u.endereco, "
                + "ex.codigo_barras, ex.status AS exemplar_status, "
                + "l.id AS livro_id, l.titulo, l.isbn, l.autor_principal, l.ano_publicacao "
                + "FROM multas m "
                + "LEFT JOIN emprestimos emp ON emp.id = m.emprestimo_id "
                + "LEFT JOIN usuarios u ON u.id = emp.aluno_id "
                + "LEFT JOIN exemplares ex ON ex.codigo_barras = emp.codigo_barras "
                + "LEFT JOIN livros l ON l.id = ex.livro_id "
                + (alunoId != null ? "WHERE emp.aluno_id = ? " : "")
                + "ORDER BY m.status ASC, m.id DESC";

        java.util.List<Multa> multas = new java.util.ArrayList<>();
        try (Connection conn = ConnectionFactory.getConnection();
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            if (alunoId != null) {
                stmt.setInt(1, alunoId);
            }
            try (ResultSet rs = stmt.executeQuery()) {
                while (rs.next()) {
                    Emprestimo emprestimo = null;
                    int empId = rs.getInt("emp_id");
                    if (!rs.wasNull()) {
                        model.Aluno aluno = new model.Aluno(
                                rs.getInt("aluno_id"),
                                rs.getString("aluno_nome"),
                                rs.getString("aluno_email"),
                                null,
                                model.enums.Perfil.ALUNO,
                                rs.getString("matricula"),
                                rs.getString("curso"),
                                rs.getString("endereco"));
                        model.Livro livro = new model.Livro(
                                rs.getInt("livro_id"),
                                rs.getString("titulo"),
                                rs.getString("isbn"),
                                rs.getString("autor_principal"),
                                rs.getInt("ano_publicacao"));
                        model.Exemplar exemplar = new model.Exemplar(
                                rs.getString("codigo_barras"),
                                livro,
                                model.enums.StatusExemplar.valueOf(rs.getString("exemplar_status")));
                        java.sql.Date di = rs.getDate("data_inicio");
                        java.sql.Date dp = rs.getDate("data_prevista");
                        java.sql.Date dd = rs.getDate("data_devolucao");
                        emprestimo = new Emprestimo(
                                empId,
                                di != null ? di.toLocalDate() : null,
                                dp != null ? dp.toLocalDate() : null,
                                dd != null ? dd.toLocalDate() : null,
                                model.enums.StatusEmprestimo.valueOf(rs.getString("emp_status")),
                                aluno,
                                exemplar);
                    }
                    multas.add(new Multa(
                            rs.getInt("id"),
                            emprestimo,
                            rs.getInt("dias_atraso"),
                            rs.getBigDecimal("valor"),
                            StatusMulta.valueOf(rs.getString("status"))));
                }
            }
        }
        return multas;
    }

    public void atualizar(Connection conn, Multa multa) throws SQLException {
        String sql = "UPDATE multas SET dias_atraso = ?, valor = ?, status = ? WHERE id = ?";

        try (PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setInt(1, multa.getDiasAtraso());
            stmt.setBigDecimal(2, multa.getValor());
            stmt.setString(3, multa.getStatus().name());
            stmt.setInt(4, multa.getId());
            stmt.executeUpdate();
        }
    }
}
