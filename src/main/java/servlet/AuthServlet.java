package servlet;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import java.util.Map;
import model.Administrador;
import model.Aluno;
import model.Bibliotecario;
import model.Usuario;
import model.enums.Perfil;
import service.AuthService;

/**
 * Servlet de autenticação e cadastro de usuários (UC1 / UC1e1 / RN01 / RN02).
 */
@WebServlet("/api/auth/*")
public class AuthServlet extends ApiServlets {

    private final AuthService authService;

    public AuthServlet() {
        this(new AuthService());
    }

    public AuthServlet(AuthService authService) {
        this.authService = authService;
    }

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        String path = req.getPathInfo();
        if ("/me".equals(path)) {
            Usuario usuario = exigirAutenticado(req, resp);
            if (usuario != null) {
                enviarJson(resp, HttpServletResponse.SC_OK, sanitizarUsuario(usuario));
            }
            return;
        }
        if ("/alunos".equals(path)) {
            Usuario usuario = exigirAutenticado(req, resp, Perfil.BIBLIOTECARIO, Perfil.ADMINISTRADOR);
            if (usuario == null) {
                return;
            }
            executar(resp, () -> {
                String matricula = req.getParameter("matricula");
                if (matricula != null && !matricula.isBlank()) {
                    Aluno aluno = authService.buscarAlunoPorMatricula(matricula);
                    enviarJson(resp, HttpServletResponse.SC_OK, sanitizarUsuario(aluno));
                    return;
                }
                String filtro = req.getParameter("filtro");
                java.util.List<java.util.Map<String, Object>> alunos = authService.listarAlunos(filtro)
                        .stream()
                        .map(this::sanitizarUsuario)
                        .toList();
                enviarJson(resp, HttpServletResponse.SC_OK, alunos);
            });
            return;
        }
        if ("/proxima-matricula".equals(path)) {
            // Valide aqui se o usuário logado na sessão possui Perfil.BIBLIOTECARIO (403
            // caso contrário)
            String proximaMatricula = authService.gerarProximaMatricula();
            resp.setContentType("application/json;charset=UTF-8");
            resp.getWriter().write("{\"matricula\":\"" + proximaMatricula + "\"}");
            return;
        }
        enviarErro(resp, HttpServletResponse.SC_NOT_FOUND, "Endpoint não encontrado.");
    }

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        String path = req.getPathInfo();
        if ("/login".equals(path)) {
            executar(resp, () -> tratarLogin(req, resp));
        } else if ("/cadastro".equals(path)) {
            executar(resp, () -> tratarCadastro(req, resp));
        } else if ("/logout".equals(path)) {
            HttpSession session = req.getSession(false);
            if (session != null) {
                session.invalidate();
            }
            enviarJson(resp, HttpServletResponse.SC_OK, Map.of("mensagem", "Logout realizado com sucesso."));
        } else {
            enviarErro(resp, HttpServletResponse.SC_NOT_FOUND, "Endpoint não encontrado.");
        }
    }

    private void tratarLogin(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        JsonNode json = lerJson(req);
        String email = textoObrigatorio(json, "email");
        String senha = textoObrigatorio(json, "senha");

        Usuario usuario = authService.autenticar(email, senha);
        HttpSession session = req.getSession(true);
        session.setAttribute(SESSION_USER_KEY, usuario);

        enviarJson(resp, HttpServletResponse.SC_OK, sanitizarUsuario(usuario));
    }

    private void tratarCadastro(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        JsonNode json = lerJson(req);
        String nome = textoObrigatorio(json, "nome");
        String email = textoObrigatorio(json, "email");
        String senha = textoObrigatorio(json, "senha");
        String perfilStr = textoOpcional(json, "perfil");

        Perfil perfil = (perfilStr == null || perfilStr.isBlank())
                ? Perfil.ALUNO
                : Perfil.valueOf(perfilStr.toUpperCase());

        Usuario novoUsuario = switch (perfil) {
            case ALUNO -> new Aluno(
                    0,
                    nome,
                    email,
                    senha,
                    perfil,
                    textoOpcional(json, "matricula"),
                    textoOpcional(json, "curso"),
                    textoOpcional(json, "endereco"));
            case BIBLIOTECARIO -> new Bibliotecario(0, nome, email, senha, perfil);
            case ADMINISTRADOR -> new Administrador(0, nome, email, senha, perfil);
        };

        authService.cadastrarUsuario(novoUsuario);
        enviarJson(resp, HttpServletResponse.SC_CREATED, sanitizarUsuario(novoUsuario));
    }
}
