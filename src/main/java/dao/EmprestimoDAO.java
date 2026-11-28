package dao;

import config.ConnectionFactory;
import java.sql.Connection;
import java.sql.Date;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.sql.Types;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import model.Aluno;
import model.Emprestimo;
import model.Exemplar;
import model.Livro;
import model.enums.Perfil;
import model.enums.StatusEmprestimo;
import model.enums.StatusExemplar;

/**
 * DAO responsável pelas consultas e persistência de {@link Emprestimo}.
 */
public class EmprestimoDAO {

    private static final String BASE_SELECT =
            "SELECT emp.id, emp.data_inicio, emp.data_prevista, emp.data_devolucao, emp.status, "
                    + "u.id AS aluno_id, u.nome AS aluno_nome, u.email AS aluno_email, "
                    + "u.senha_hash AS aluno_senha_hash, u.matricula, u.curso, u.endereco, "
                    + "ex.codigo_barras, ex.status AS exemplar_status, "
                    + "l.id AS livro_id, l.titulo, l.isbn, l.autor_principal, l.ano_publicacao "
                    + "FROM emprestimos emp "
                    + "INNER JOIN usuarios u ON u.id = emp.aluno_id "
                    + "INNER JOIN exemplares ex ON ex.codigo_barras = emp.codigo_barras "
                    + "INNER JOIN livros l ON l.id = ex.livro_id";

    public void inserir(Connection conn, Emprestimo emprestimo) throws SQLException {
        String sql = "INSERT INTO emprestimos "
                + "(data_inicio, data_prevista, data_devolucao, status, aluno_id, codigo_barras) "
                + "VALUES (?, ?, ?, ?, ?, ?)";

        try (PreparedStatement stmt = conn.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            stmt.setDate(1, Date.valueOf(emprestimo.getDataInicio()));
            stmt.setDate(2, Date.valueOf(emprestimo.getDataPrevista()));
            if (emprestimo.getDataDevolucao() != null) {
                stmt.setDate(3, Date.valueOf(emprestimo.getDataDevolucao()));
            } else {
                stmt.setNull(3, Types.DATE);
            }
            stmt.setString(4, emprestimo.getStatus().name());
            stmt.setInt(5, emprestimo.getAluno().getId());
            stmt.setString(6, emprestimo.getExemplar().getCodigoBarras());
            stmt.executeUpdate();

            try (ResultSet keys = stmt.getGeneratedKeys()) {
                if (keys.next()) {
                    emprestimo.setId(keys.getInt(1));
                }
            }
        }
    }

    public Emprestimo buscarAtivoPorExemplar(String codigo) throws SQLException {
        String sql = BASE_SELECT + " WHERE emp.codigo_barras = ? AND emp.status = ?";

        try (Connection conn = ConnectionFactory.getConnection();
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setString(1, codigo);
            stmt.setString(2, StatusEmprestimo.ATIVO.name());
            try (ResultSet rs = stmt.executeQuery()) {
                if (rs.next()) {
                    return mapearEmprestimo(rs);
                }
            }
        }
        return null;
    }

    public boolean existeAtivoPorAlunoELivro(int alunoId, int livroId) throws SQLException {
        String sql = "SELECT 1 FROM emprestimos emp "
                + "INNER JOIN exemplares ex ON ex.codigo_barras = emp.codigo_barras "
                + "WHERE emp.aluno_id = ? AND ex.livro_id = ? AND emp.status = ? LIMIT 1";

        try (Connection conn = ConnectionFactory.getConnection();
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setInt(1, alunoId);
            stmt.setInt(2, livroId);
            stmt.setString(3, StatusEmprestimo.ATIVO.name());
            try (ResultSet rs = stmt.executeQuery()) {
                return rs.next();
            }
        }
    }

    public List<Emprestimo> buscarPorAluno(int alunoId) throws SQLException {
        String sql = BASE_SELECT + " WHERE emp.aluno_id = ? ORDER BY emp.data_inicio DESC, emp.id DESC";
        return listarPorInteiro(sql, alunoId);
    }

    public List<Emprestimo> buscarAtivosPorAluno(int alunoId) throws SQLException {
        String sql = BASE_SELECT
                + " WHERE emp.aluno_id = ? AND emp.status = ? ORDER BY emp.data_prevista ASC";
        List<Emprestimo> lista = new ArrayList<>();

        try (Connection conn = ConnectionFactory.getConnection();
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setInt(1, alunoId);
            stmt.setString(2, StatusEmprestimo.ATIVO.name());
            try (ResultSet rs = stmt.executeQuery()) {
                while (rs.next()) {
                    lista.add(mapearEmprestimo(rs));
                }
            }
        }
        return lista;
    }

    public List<Emprestimo> buscarAtrasados(LocalDate hoje) throws SQLException {
        String sql = BASE_SELECT
                + " WHERE emp.status = ? AND emp.data_prevista < ? ORDER BY emp.data_prevista ASC";
        return listarPorStatusEData(sql, StatusEmprestimo.ATIVO, hoje);
    }

    public List<Emprestimo> buscarTodosAtivos() throws SQLException {
        String sql = BASE_SELECT + " WHERE emp.status = ? ORDER BY emp.data_prevista ASC, emp.id DESC";
        List<Emprestimo> lista = new ArrayList<>();

        try (Connection conn = ConnectionFactory.getConnection();
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setString(1, StatusEmprestimo.ATIVO.name());
            try (ResultSet rs = stmt.executeQuery()) {
                while (rs.next()) {
                    lista.add(mapearEmprestimo(rs));
                }
            }
        }
        return lista;
    }

    public Emprestimo buscarMaisRecentePorExemplar(String codigo) throws SQLException {
        String sql = BASE_SELECT + " WHERE emp.codigo_barras = ? ORDER BY emp.id DESC LIMIT 1";

        try (Connection conn = ConnectionFactory.getConnection();
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setString(1, codigo);
            try (ResultSet rs = stmt.executeQuery()) {
                if (rs.next()) {
                    return mapearEmprestimo(rs);
                }
            }
        }
        return null;
    }

    public List<Emprestimo> buscarProximosVencimento(LocalDate dataAlvo) throws SQLException {
        String sql = BASE_SELECT
                + " WHERE emp.status = ? AND emp.data_prevista = ? ORDER BY emp.id ASC";
        return listarPorStatusEData(sql, StatusEmprestimo.ATIVO, dataAlvo);
    }

    public void atualizar(Connection conn, Emprestimo emprestimo) throws SQLException {
        String sql = "UPDATE emprestimos SET data_prevista = ?, data_devolucao = ?, status = ? WHERE id = ?";

        try (PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setDate(1, Date.valueOf(emprestimo.getDataPrevista()));
            if (emprestimo.getDataDevolucao() != null) {
                stmt.setDate(2, Date.valueOf(emprestimo.getDataDevolucao()));
            } else {
                stmt.setNull(2, Types.DATE);
            }
            stmt.setString(3, emprestimo.getStatus().name());
            stmt.setInt(4, emprestimo.getId());
            stmt.executeUpdate();
        }
    }

    private List<Emprestimo> listarPorInteiro(String sql, int param) throws SQLException {
        List<Emprestimo> lista = new ArrayList<>();
        try (Connection conn = ConnectionFactory.getConnection();
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setInt(1, param);
            try (ResultSet rs = stmt.executeQuery()) {
                while (rs.next()) {
                    lista.add(mapearEmprestimo(rs));
                }
            }
        }
        return lista;
    }

    private List<Emprestimo> listarPorStatusEData(String sql, StatusEmprestimo status, LocalDate data)
            throws SQLException {
        List<Emprestimo> lista = new ArrayList<>();
        try (Connection conn = ConnectionFactory.getConnection();
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setString(1, status.name());
            stmt.setDate(2, Date.valueOf(data));
            try (ResultSet rs = stmt.executeQuery()) {
                while (rs.next()) {
                    lista.add(mapearEmprestimo(rs));
                }
            }
        }
        return lista;
    }

    private Emprestimo mapearEmprestimo(ResultSet rs) throws SQLException {
        Aluno aluno = new Aluno(
                rs.getInt("aluno_id"),
                rs.getString("aluno_nome"),
                rs.getString("aluno_email"),
                rs.getString("aluno_senha_hash"),
                Perfil.ALUNO,
                rs.getString("matricula"),
                rs.getString("curso"),
                rs.getString("endereco"));

        Livro livro = new Livro(
                rs.getInt("livro_id"),
                rs.getString("titulo"),
                rs.getString("isbn"),
                rs.getString("autor_principal"),
                rs.getInt("ano_publicacao"));

        Exemplar exemplar = new Exemplar(
                rs.getString("codigo_barras"),
                livro,
                StatusExemplar.valueOf(rs.getString("exemplar_status")));

        Date dataInicio = rs.getDate("data_inicio");
        Date dataPrevista = rs.getDate("data_prevista");
        Date dataDevolucao = rs.getDate("data_devolucao");

        return new Emprestimo(
                rs.getInt("id"),
                dataInicio != null ? dataInicio.toLocalDate() : null,
                dataPrevista != null ? dataPrevista.toLocalDate() : null,
                dataDevolucao != null ? dataDevolucao.toLocalDate() : null,
                StatusEmprestimo.valueOf(rs.getString("status")),
                aluno,
                exemplar);
    }
}
