package dao;

import config.ConnectionFactory;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import model.Exemplar;
import model.Livro;
import model.enums.StatusExemplar;

/**
 * DAO responsável pelo controle de cópias físicas ({@link Exemplar}).
 */
public class ExemplarDAO {

    public void inserir(Connection conn, Exemplar exemplar) throws SQLException {
        String sql = "INSERT INTO exemplares (codigo_barras, livro_id, status) VALUES (?, ?, ?)";

        try (PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setString(1, exemplar.getCodigoBarras());
            stmt.setInt(2, exemplar.getLivro().getId());
            stmt.setString(3, exemplar.getStatus().name());
            stmt.executeUpdate();
        }
    }

    public Exemplar buscarPorCodigoBarras(String codigo) throws SQLException {
        String sql = "SELECT e.codigo_barras, e.status, "
                + "l.id AS livro_id, l.titulo, l.isbn, l.autor_principal, l.ano_publicacao "
                + "FROM exemplares e "
                + "INNER JOIN livros l ON l.id = e.livro_id "
                + "WHERE e.codigo_barras = ?";

        try (Connection conn = ConnectionFactory.getConnection();
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setString(1, codigo);
            try (ResultSet rs = stmt.executeQuery()) {
                if (rs.next()) {
                    Livro livro = new Livro(
                            rs.getInt("livro_id"),
                            rs.getString("titulo"),
                            rs.getString("isbn"),
                            rs.getString("autor_principal"),
                            rs.getInt("ano_publicacao"));
                    return new Exemplar(
                            rs.getString("codigo_barras"),
                            livro,
                            StatusExemplar.valueOf(rs.getString("status")));
                }
            }
        }
        return null;
    }

    public int contarDisponiveisPorLivro(int livroId) throws SQLException {
        String sql = "SELECT COUNT(*) FROM exemplares WHERE livro_id = ? AND status = ?";

        try (Connection conn = ConnectionFactory.getConnection();
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setInt(1, livroId);
            stmt.setString(2, StatusExemplar.DISPONIVEL.name());
            try (ResultSet rs = stmt.executeQuery()) {
                if (rs.next()) {
                    return rs.getInt(1);
                }
            }
        }
        return 0;
    }

    public java.util.List<Exemplar> listarPorLivro(int livroId) throws SQLException {
        String sql = "SELECT e.codigo_barras, e.status, "
                + "l.id AS livro_id, l.titulo, l.isbn, l.autor_principal, l.ano_publicacao "
                + "FROM exemplares e "
                + "INNER JOIN livros l ON l.id = e.livro_id "
                + "WHERE e.livro_id = ? ORDER BY e.codigo_barras";
        java.util.List<Exemplar> lista = new java.util.ArrayList<>();

        try (Connection conn = ConnectionFactory.getConnection();
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setInt(1, livroId);
            try (ResultSet rs = stmt.executeQuery()) {
                while (rs.next()) {
                    Livro livro = new Livro(
                            rs.getInt("livro_id"),
                            rs.getString("titulo"),
                            rs.getString("isbn"),
                            rs.getString("autor_principal"),
                            rs.getInt("ano_publicacao"));
                    lista.add(new Exemplar(
                            rs.getString("codigo_barras"),
                            livro,
                            StatusExemplar.valueOf(rs.getString("status"))));
                }
            }
        }
        return lista;
    }

    public java.util.Map<Integer, Integer> contarDisponiveisAgrupadoPorLivro() throws SQLException {
        String sql = "SELECT livro_id, COUNT(*) AS qtd FROM exemplares WHERE status = ? GROUP BY livro_id";
        java.util.Map<Integer, Integer> mapa = new java.util.HashMap<>();

        try (Connection conn = ConnectionFactory.getConnection();
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setString(1, StatusExemplar.DISPONIVEL.name());
            try (ResultSet rs = stmt.executeQuery()) {
                while (rs.next()) {
                    mapa.put(rs.getInt("livro_id"), rs.getInt("qtd"));
                }
            }
        }
        return mapa;
    }

    /**
     * Atualiza atomicamente o status para EMPRESTADO apenas se estiver DISPONIVEL ou RESERVADO,
     * evitando empréstimos concorrentes do mesmo exemplar.
     */
    public boolean reservarParaEmprestimo(Connection conn, String codigo) throws SQLException {
        String sql = "UPDATE exemplares SET status = ? WHERE codigo_barras = ? AND status IN (?, ?)";

        try (PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setString(1, StatusExemplar.EMPRESTADO.name());
            stmt.setString(2, codigo);
            stmt.setString(3, StatusExemplar.DISPONIVEL.name());
            stmt.setString(4, StatusExemplar.RESERVADO.name());
            return stmt.executeUpdate() > 0;
        }
    }

    public void atualizarStatus(Connection conn, String codigo, StatusExemplar status) throws SQLException {
        String sql = "UPDATE exemplares SET status = ? WHERE codigo_barras = ?";

        try (PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setString(1, status.name());
            stmt.setString(2, codigo);
            stmt.executeUpdate();
        }
    }
}
