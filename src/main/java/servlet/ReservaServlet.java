package servlet;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Map;
import model.Reserva;
import model.Usuario;
import model.enums.Perfil;
import service.ReservaService;

/**
 * Servlet de gerenciamento de reservas de livros (UC3 / RN05 / RN06).
 */
@WebServlet("/api/reservas/*")
public class ReservaServlet extends ApiServlets {

    private final ReservaService reservaService;

    public ReservaServlet() {
        this(new ReservaService());
    }

    public ReservaServlet(ReservaService reservaService) {
        this.reservaService = reservaService;
    }

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        Usuario usuario = exigirAutenticado(
                req, resp, Perfil.ALUNO, Perfil.BIBLIOTECARIO, Perfil.ADMINISTRADOR);
        if (usuario == null) {
            return;
        }

        executar(resp, () -> {
            if (usuario.getPerfil() == Perfil.ALUNO) {
                enviarJson(resp, HttpServletResponse.SC_OK,
                        reservaService.listarReservasPorAluno(usuario.getId()));
                return;
            }
            enviarJson(resp, HttpServletResponse.SC_OK, reservaService.listarTodasReservas());
        });
    }

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        String path = req.getPathInfo();
        if ("/expirar".equals(path)) {
            Usuario usuario = exigirAutenticado(req, resp, Perfil.BIBLIOTECARIO, Perfil.ADMINISTRADOR);
            if (usuario == null) {
                return;
            }
            executar(resp, () -> {
                int total = reservaService.expirarReservasVencidas();
                enviarJson(resp, HttpServletResponse.SC_OK, Map.of("reservasExpiradas", total));
            });
            return;
        }

        Usuario aluno = exigirAutenticado(req, resp, Perfil.ALUNO);
        if (aluno == null) {
            return;
        }

        executar(resp, () -> {
            JsonNode json = lerJson(req);
            int livroId = inteiroObrigatorio(json, "livroId");
            Reserva reserva = reservaService.reservarLivro(aluno.getId(), livroId);
            enviarJson(resp, HttpServletResponse.SC_CREATED, reserva);
        });
    }

    @Override
    protected void doDelete(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        Usuario usuario = exigirAutenticado(req, resp, Perfil.ALUNO, Perfil.BIBLIOTECARIO);
        if (usuario == null) {
            return;
        }

        executar(resp, () -> {
            int reservaId = extrairReservaId(req);
            reservaService.cancelarReserva(reservaId);
            enviarJson(resp, HttpServletResponse.SC_OK, Map.of("mensagem", "Reserva cancelada com sucesso."));
        });
    }

    private int extrairReservaId(HttpServletRequest req) {
        String path = req.getPathInfo();
        if (path != null && path.length() > 1) {
            String raw = path.startsWith("/") ? path.substring(1) : path;
            try {
                return Integer.parseInt(raw.trim());
            } catch (NumberFormatException e) {
                throw new IllegalArgumentException("Identificador de reserva inválido na URL.");
            }
        }
        return inteiroParamObrigatorio(req, "id");
    }
}

