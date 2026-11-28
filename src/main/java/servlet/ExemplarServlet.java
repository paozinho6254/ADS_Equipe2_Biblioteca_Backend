package servlet;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import model.Exemplar;
import model.Livro;
import model.Usuario;
import model.enums.Perfil;
import model.enums.StatusExemplar;
import service.AcervoService;

/**
 * Servlet de cadastro de exemplares físicos (UC7 / RN04).
 */
@WebServlet("/api/exemplares/*")
public class ExemplarServlet extends ApiServlets {

    private final AcervoService acervoService;

    public ExemplarServlet() {
        this(new AcervoService());
    }

    public ExemplarServlet(AcervoService acervoService) {
        this.acervoService = acervoService;
    }

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        Usuario usuario = exigirAutenticado(
                req, resp, Perfil.ALUNO, Perfil.BIBLIOTECARIO, Perfil.ADMINISTRADOR);
        if (usuario == null) {
            return;
        }

        String path = req.getPathInfo();
        if ("/resumo".equals(path)) {
            executar(resp, () -> enviarJson(
                    resp, HttpServletResponse.SC_OK, acervoService.contarDisponiveisPorLivro()));
            return;
        }

        executar(resp, () -> {
            String codigoBarras = req.getParameter("codigoBarras");
            if (codigoBarras != null && !codigoBarras.isBlank()) {
                enviarJson(resp, HttpServletResponse.SC_OK,
                        acervoService.buscarExemplarPorCodigoBarras(codigoBarras));
                return;
            }
            int livroId = inteiroParamObrigatorio(req, "livroId");
            enviarJson(resp, HttpServletResponse.SC_OK, acervoService.listarExemplaresPorLivro(livroId));
        });
    }

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        Usuario usuario = exigirAutenticado(req, resp, Perfil.BIBLIOTECARIO);
        if (usuario == null) {
            return;
        }

        executar(resp, () -> {
            JsonNode json = lerJson(req);
            String codigoBarras = textoObrigatorio(json, "codigoBarras");
            int livroId = inteiroObrigatorio(json, "livroId");
            String statusStr = textoOpcional(json, "status");

            StatusExemplar status = (statusStr == null || statusStr.isBlank())
                    ? StatusExemplar.DISPONIVEL
                    : StatusExemplar.valueOf(statusStr.toUpperCase());

            Livro livro = new Livro();
            livro.setId(livroId);

            Exemplar exemplar = new Exemplar(codigoBarras, livro, status);
            acervoService.cadastrarExemplar(exemplar);
            enviarJson(resp, HttpServletResponse.SC_CREATED, exemplar);
        });
    }
}

