package dao;

import config.ConnectionFactory;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.sql.Types;
import model.Administrador;
import model.Aluno;
import model.Bibliotecario;
import model.Usuario;
import model.enums.Perfil;

/**
 * DAO responsável pela persistência de {@link Usuario} e suas especializações.
 */
public class UsuarioDAO {

    private static final String BASE_SELECT = "SELECT id, nome, email, senha_hash, perfil, matricula, curso, endereco FROM usuarios";

    public void inserir(Connection conn, Usuario usuario) throws SQLException {
        String sql = "INSERT INTO usuarios (nome, email, senha_hash, perfil, matricula, curso, endereco) "
                + "VALUES (?, ?, ?, ?, ?, ?, ?)";

        try (PreparedStatement stmt = conn.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            stmt.setString(1, usuario.getNome());
            stmt.setString(2, usuario.getEmail());
            stmt.setString(3, usuario.getSenhaHash());
            stmt.setString(4, usuario.getPerfil().name());

            if (usuario instanceof Aluno aluno) {
                stmt.setString(5, aluno.getMatricula());
                stmt.setString(6, aluno.getCurso());
                stmt.setString(7, aluno.getEndereco());
            } else {
                stmt.setNull(5, Types.VARCHAR);
                stmt.setNull(6, Types.VARCHAR);
                stmt.setNull(7, Types.VARCHAR);
            }

            stmt.executeUpdate();

            try (ResultSet keys = stmt.getGeneratedKeys()) {
                if (keys.next()) {
                    usuario.setId(keys.getInt(1));
                }
            }
        }
    }

    public Usuario buscarPorEmail(String email) throws SQLException {
        String sql = BASE_SELECT + " WHERE email = ?";

        try (Connection conn = ConnectionFactory.getConnection();
                PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setString(1, email);
            try (ResultSet rs = stmt.executeQuery()) {
                if (rs.next()) {
                    return mapearUsuario(rs);
                }
            }
        }
        return null;
    }

    public Usuario buscarPorId(int id) throws SQLException {
        String sql = BASE_SELECT + " WHERE id = ?";

        try (Connection conn = ConnectionFactory.getConnection();
                PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setInt(1, id);
            try (ResultSet rs = stmt.executeQuery()) {
                if (rs.next()) {
                    return mapearUsuario(rs);
                }
            }
        }
        return null;
    }

    public Aluno buscarAlunoPorId(int id) throws SQLException {
        String sql = BASE_SELECT + " WHERE id = ? AND perfil = ?";

        try (Connection conn = ConnectionFactory.getConnection();
                PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setInt(1, id);
            stmt.setString(2, Perfil.ALUNO.name());
            try (ResultSet rs = stmt.executeQuery()) {
                if (rs.next()) {
                    return (Aluno) mapearUsuario(rs);
                }
            }
        }
        return null;
    }

    public Aluno buscarAlunoPorMatricula(String matricula) throws SQLException {
        String sql = BASE_SELECT + " WHERE matricula = ? AND perfil = ?";

        try (Connection conn = ConnectionFactory.getConnection();
                PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setString(1, matricula);
            stmt.setString(2, Perfil.ALUNO.name());
            try (ResultSet rs = stmt.executeQuery()) {
                if (rs.next()) {
                    return (Aluno) mapearUsuario(rs);
                }
            }
        }
        return null;
    }

    public java.util.List<Aluno> listarAlunos(String filtro) throws SQLException {
        boolean temFiltro = filtro != null && !filtro.isBlank();
        String sql = temFiltro
                ? BASE_SELECT
                        + " WHERE perfil = ? AND (LOWER(nome) LIKE ? OR LOWER(matricula) LIKE ? OR LOWER(email) LIKE ?) ORDER BY nome"
                : BASE_SELECT + " WHERE perfil = ? ORDER BY nome";

        java.util.List<Aluno> alunos = new java.util.ArrayList<>();
        try (Connection conn = ConnectionFactory.getConnection();
                PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setString(1, Perfil.ALUNO.name());
            if (temFiltro) {
                String termo = "%" + filtro.trim().toLowerCase() + "%";
                stmt.setString(2, termo);
                stmt.setString(3, termo);
                stmt.setString(4, termo);
            }
            try (ResultSet rs = stmt.executeQuery()) {
                while (rs.next()) {
                    alunos.add((Aluno) mapearUsuario(rs));
                }
            }
        }
        return alunos;
    }

    public String gerarProximaMatricula(int ano) throws SQLException {
        String prefixoAno = String.valueOf(ano);
        String sql = """
                SELECT COALESCE(MAX(CAST(SUBSTRING(matricula, 5) AS UNSIGNED)), 0) AS ultimo_seq
                FROM usuarios
                WHERE perfil = 'ALUNO'
                  AND matricula LIKE ?
                  AND CHAR_LENGTH(matricula) = 8
                """;

        try (Connection conn = config.ConnectionFactory.getConnection();
                PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setString(1, prefixoAno + "%");
            try (ResultSet rs = stmt.executeQuery()) {
                int proximoSeq = 1;
                if (rs.next()) {
                    proximoSeq = rs.getInt("ultimo_seq") + 1;
                }
                return String.format("%d%04d", ano, proximoSeq);
            }
        }
    }

    private Usuario mapearUsuario(ResultSet rs) throws SQLException {
        int id = rs.getInt("id");
        String nome = rs.getString("nome");
        String email = rs.getString("email");
        String senhaHash = rs.getString("senha_hash");
        Perfil perfil = Perfil.valueOf(rs.getString("perfil"));

        return switch (perfil) {
            case ALUNO -> new Aluno(
                    id,
                    nome,
                    email,
                    senhaHash,
                    perfil,
                    rs.getString("matricula"),
                    rs.getString("curso"),
                    rs.getString("endereco"));
            case BIBLIOTECARIO -> new Bibliotecario(id, nome, email, senhaHash, perfil);
            case ADMINISTRADOR -> new Administrador(id, nome, email, senhaHash, perfil);
        };
    }
}
