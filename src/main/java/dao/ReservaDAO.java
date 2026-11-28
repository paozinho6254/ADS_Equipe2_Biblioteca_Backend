package dao;

import config.ConnectionFactory;
import java.sql.Connection;
import java.sql.Date;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import model.Aluno;
import model.Livro;
import model.Reserva;
import model.enums.Perfil;
import model.enums.StatusReserva;

/**
 * DAO responsável pela fila e ciclo de vida de {@link Reserva}.
 */
public class ReservaDAO {

    private static final String BASE_SELECT =
            "SELECT r.id, r.data_reserva, r.data_expiracao, r.status, "
                    + "u.id AS aluno_id, u.nome AS aluno_nome, u.email AS aluno_email, "
                    + "u.senha_hash AS aluno_senha_hash, u.matricula, u.curso, u.endereco, "
                    + "l.id AS livro_id, l.titulo, l.isbn, l.autor_principal, l.ano_publicacao "
                    + "FROM reservas r "
                    + "INNER JOIN usuarios u ON u.id = r.aluno_id "
                    + "INNER JOIN livros l ON l.id = r.livro_id";

    public void inserir(Connection conn, Reserva reserva) throws SQLException {
        String sql = "INSERT INTO reservas (data_reserva, data_expiracao, status, aluno_id, livro_id) "
                + "VALUES (?, ?, ?, ?, ?)";

        try (PreparedStatement stmt = conn.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            stmt.setDate(1, Date.valueOf(reserva.getDataReserva()));
            stmt.setDate(2, Date.valueOf(reserva.getDataExpiracao()));
            stmt.setString(3, reserva.getStatus().name());
            stmt.setInt(4, reserva.getAluno().getId());
            stmt.setInt(5, reserva.getLivro().getId());
            stmt.executeUpdate();

            try (ResultSet keys = stmt.getGeneratedKeys()) {
                if (keys.next()) {
                    reserva.setId(keys.getInt(1));
                }
            }
        }
    }

    public Reserva buscarPorId(Connection conn, int id) throws SQLException {
        String sql = BASE_SELECT + " WHERE r.id = ?";

        try (PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setInt(1, id);
            try (ResultSet rs = stmt.executeQuery()) {
                if (rs.next()) {
                    return mapearReserva(rs);
                }
            }
        }
        return null;
    }

    public boolean existeAtivaPorAlunoELivro(int alunoId, int livroId) throws SQLException {
        String sql = "SELECT 1 FROM reservas WHERE aluno_id = ? AND livro_id = ? AND status = ? LIMIT 1";

        try (Connection conn = ConnectionFactory.getConnection();
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setInt(1, alunoId);
            stmt.setInt(2, livroId);
            stmt.setString(3, StatusReserva.ATIVA.name());
            try (ResultSet rs = stmt.executeQuery()) {
                return rs.next();
            }
        }
    }

    public Reserva buscarProximaAtivaPorLivro(Connection conn, int livroId) throws SQLException {
        String sql = BASE_SELECT
                + " WHERE r.livro_id = ? AND r.status = ? "
                + "ORDER BY r.data_reserva ASC, r.id ASC LIMIT 1";

        try (PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setInt(1, livroId);
            stmt.setString(2, StatusReserva.ATIVA.name());
            try (ResultSet rs = stmt.executeQuery()) {
                if (rs.next()) {
                    return mapearReserva(rs);
                }
            }
        }
        return null;
    }

    public List<Reserva> buscarExpiradas(LocalDate hoje) throws SQLException {
        String sql = BASE_SELECT + " WHERE r.status = ? AND r.data_expiracao < ?";
        List<Reserva> reservas = new ArrayList<>();

        try (Connection conn = ConnectionFactory.getConnection();
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setString(1, StatusReserva.ATIVA.name());
            stmt.setDate(2, Date.valueOf(hoje));
            try (ResultSet rs = stmt.executeQuery()) {
                while (rs.next()) {
                    reservas.add(mapearReserva(rs));
                }
            }
        }
        return reservas;
    }

    public List<Reserva> buscarPorAluno(int alunoId) throws SQLException {
        String sql = BASE_SELECT + " WHERE r.aluno_id = ? ORDER BY r.data_reserva DESC, r.id DESC";
        List<Reserva> reservas = new ArrayList<>();

        try (Connection conn = ConnectionFactory.getConnection();
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setInt(1, alunoId);
            try (ResultSet rs = stmt.executeQuery()) {
                while (rs.next()) {
                    reservas.add(mapearReserva(rs));
                }
            }
        }
        return reservas;
    }

    public List<Reserva> listarTodas() throws SQLException {
        String sql = BASE_SELECT + " ORDER BY r.data_reserva DESC, r.id DESC";
        List<Reserva> reservas = new ArrayList<>();

        try (Connection conn = ConnectionFactory.getConnection();
             PreparedStatement stmt = conn.prepareStatement(sql);
             ResultSet rs = stmt.executeQuery()) {
            while (rs.next()) {
                reservas.add(mapearReserva(rs));
            }
        }
        return reservas;
    }

    public void atualizar(Connection conn, Reserva reserva) throws SQLException {
        String sql = "UPDATE reservas SET data_expiracao = ?, status = ? WHERE id = ?";

        try (PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setDate(1, Date.valueOf(reserva.getDataExpiracao()));
            stmt.setString(2, reserva.getStatus().name());
            stmt.setInt(3, reserva.getId());
            stmt.executeUpdate();
        }
    }

    private Reserva mapearReserva(ResultSet rs) throws SQLException {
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

        Date dataReserva = rs.getDate("data_reserva");
        Date dataExpiracao = rs.getDate("data_expiracao");

        return new Reserva(
                rs.getInt("id"),
                dataReserva != null ? dataReserva.toLocalDate() : null,
                dataExpiracao != null ? dataExpiracao.toLocalDate() : null,
                StatusReserva.valueOf(rs.getString("status")),
                aluno,
                livro);
    }
}
