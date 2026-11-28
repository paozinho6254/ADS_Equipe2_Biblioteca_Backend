package servlet;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import model.Livro;
import model.Usuario;
import model.enums.Perfil;
import service.AcervoService;

/**
 * Servlet de consulta ao catálogo (UC2) e cadastro de livros (UC6 / RN03).
 */
@WebServlet("/api/livros/*")
public class LivroServlet extends ApiServlets {

    private final AcervoService acervoService;

    public LivroServlet() {
        this(new AcervoService());
    }

    public LivroServlet(AcervoService acervoService) {
        this.acervoService = acervoService;
    }

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        Usuario usuario = exigirAutenticado(
                req, resp, Perfil.ALUNO, Perfil.BIBLIOTECARIO, Perfil.ADMINISTRADOR);
        if (usuario == null) {
            return;
        }

        executar(resp, () -> {
            String filtro = req.getParameter("filtro");
            List<Livro> livros = acervoService.consultarCatalogo(filtro);
            enviarJson(resp, HttpServletResponse.SC_OK, livros);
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
            Livro livro = new Livro(
                    0,
                    textoObrigatorio(json, "titulo"),
                    textoObrigatorio(json, "isbn"),
                    textoObrigatorio(json, "autorPrincipal"),
                    inteiroObrigatorio(json, "anoPublicacao"));

            acervoService.cadastrarLivro(livro);
            enviarJson(resp, HttpServletResponse.SC_CREATED, livro);
        });
    }
}

