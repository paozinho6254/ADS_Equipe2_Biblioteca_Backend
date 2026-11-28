package dao;

import config.ConnectionFactory;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import model.Livro;

/**
 * DAO responsável pelo catálogo de {@link Livro}.
 */
public class LivroDAO {

    private static final String BASE_SELECT =
            "SELECT id, titulo, isbn, autor_principal, ano_publicacao FROM livros";

    public void inserir(Connection conn, Livro livro) throws SQLException {
        String sql = "INSERT INTO livros (titulo, isbn, autor_principal, ano_publicacao) VALUES (?, ?, ?, ?)";

        try (PreparedStatement stmt = conn.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            stmt.setString(1, livro.getTitulo());
            stmt.setString(2, livro.getIsbn());
            stmt.setString(3, livro.getAutorPrincipal());
            stmt.setInt(4, livro.getAnoPublicacao());
            stmt.executeUpdate();

            try (ResultSet keys = stmt.getGeneratedKeys()) {
                if (keys.next()) {
                    livro.setId(keys.getInt(1));
                }
            }
        }
    }

    public Livro buscarPorIsbn(String isbn) throws SQLException {
        String sql = BASE_SELECT + " WHERE isbn = ?";

        try (Connection conn = ConnectionFactory.getConnection();
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setString(1, isbn);
            try (ResultSet rs = stmt.executeQuery()) {
                if (rs.next()) {
                    return mapearLivro(rs);
                }
            }
        }
        return null;
    }

    public List<Livro> listarTodos(String filtro) throws SQLException {
        boolean temFiltro = filtro != null && !filtro.isBlank();
        String sql = temFiltro
                ? BASE_SELECT + " WHERE LOWER(titulo) LIKE ? OR LOWER(autor_principal) LIKE ? OR isbn LIKE ? ORDER BY titulo"
                : BASE_SELECT + " ORDER BY titulo";

        List<Livro> livros = new ArrayList<>();
        try (Connection conn = ConnectionFactory.getConnection();
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            if (temFiltro) {
                String termo = "%" + filtro.trim().toLowerCase() + "%";
                stmt.setString(1, termo);
                stmt.setString(2, termo);
                stmt.setString(3, "%" + filtro.trim() + "%");
            }
            try (ResultSet rs = stmt.executeQuery()) {
                while (rs.next()) {
                    livros.add(mapearLivro(rs));
                }
            }
        }
        return livros;
    }

    private Livro mapearLivro(ResultSet rs) throws SQLException {
        return new Livro(
                rs.getInt("id"),
                rs.getString("titulo"),
                rs.getString("isbn"),
                rs.getString("autor_principal"),
                rs.getInt("ano_publicacao"));
    }
}
