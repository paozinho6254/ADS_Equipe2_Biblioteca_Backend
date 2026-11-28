package servlet;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import model.Aluno;
import model.ComprovanteDevolucao;
import model.Emprestimo;
import model.Usuario;
import model.enums.Perfil;
import service.EmprestimoService;

/**
 * Servlet de empréstimos, devoluções, histórico e relatório gerencial de atrasos
 * (UC4, UC8, UC9, UC10, UC11, UC13, UC14, UC16).
 */
@WebServlet("/api/emprestimos/*")
public class EmprestimoServlet extends ApiServlets {

    private final EmprestimoService emprestimoService;

    public EmprestimoServlet() {
        this(new EmprestimoService());
    }

    public EmprestimoServlet(EmprestimoService emprestimoService) {
        this.emprestimoService = emprestimoService;
    }

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        String path = req.getPathInfo();

        if ("/atrasos".equals(path)) {
            Usuario admin = exigirAutenticado(req, resp, Perfil.ADMINISTRADOR);
            if (admin == null) {
                return;
            }
            executar(resp, () -> {
                List<Emprestimo> atrasos = emprestimoService.gerarRelatorioAtrasos();
                enviarJson(resp, HttpServletResponse.SC_OK, atrasos);
            });
            return;
        }

        if ("/inadimplencia".equals(path)) {
            Usuario operador = exigirAutenticado(req, resp, Perfil.BIBLIOTECARIO, Perfil.ADMINISTRADOR);
            if (operador == null) {
                return;
            }
            executar(resp, () -> {
                int alunoId = inteiroParamObrigatorio(req, "alunoId");
                enviarJson(resp, HttpServletResponse.SC_OK,
                        emprestimoService.consultarSituacaoInadimplencia(alunoId));
            });
            return;
        }

        if ("/comprovante".equals(path)) {
            Usuario bibliotecario = exigirAutenticado(req, resp, Perfil.BIBLIOTECARIO);
            if (bibliotecario == null) {
                return;
            }
            executar(resp, () -> {
                String codigoBarras = req.getParameter("codigoBarras");
                if (codigoBarras == null || codigoBarras.isBlank()) {
                    throw new IllegalArgumentException("Parâmetro obrigatório ausente: codigoBarras");
                }
                byte[] pdf = emprestimoService.emitirComprovantePdf(codigoBarras);
                enviarPdf(resp, pdf, "comprovante-" + codigoBarras.trim() + ".pdf");
            });
            return;
        }

        if ("/historico".equals(path)) {
            Usuario autenticado = exigirAutenticado(
                    req, resp, Perfil.ALUNO, Perfil.BIBLIOTECARIO, Perfil.ADMINISTRADOR);
            if (autenticado == null) {
                return;
            }
            executar(resp, () -> {
                Usuario alvo = resolverAlunoAlvo(req, autenticado);
                List<Emprestimo> historico = emprestimoService.consultarHistorico(alvo);
                enviarJson(resp, HttpServletResponse.SC_OK, historico);
            });
            return;
        }

        if (path == null || "/".equals(path) || "/ativos".equals(path)) {
            Usuario autenticado = exigirAutenticado(
                    req, resp, Perfil.ALUNO, Perfil.BIBLIOTECARIO, Perfil.ADMINISTRADOR);
            if (autenticado == null) {
                return;
            }
            executar(resp, () -> {
                String alunoIdParam = req.getParameter("alunoId");
                if (autenticado.getPerfil() != Perfil.ALUNO && (alunoIdParam == null || alunoIdParam.isBlank())) {
                    enviarJson(resp, HttpServletResponse.SC_OK, emprestimoService.consultarTodosAtivos());
                    return;
                }
                Usuario alvo = resolverAlunoAlvo(req, autenticado);
                List<Emprestimo> ativos = emprestimoService.consultarEmprestimosAtivos(alvo);
                enviarJson(resp, HttpServletResponse.SC_OK, ativos);
            });
            return;
        }

        enviarErro(resp, HttpServletResponse.SC_NOT_FOUND, "Endpoint não encontrado.");
    }

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        Usuario bibliotecario = exigirAutenticado(req, resp, Perfil.BIBLIOTECARIO);
        if (bibliotecario == null) {
            return;
        }

        String path = req.getPathInfo();
        if ("/devolucao".equals(path)) {
            executar(resp, () -> tratarDevolucao(req, resp));
            return;
        }

        if (path == null || "/".equals(path)) {
            executar(resp, () -> {
                JsonNode json = lerJson(req);
                int alunoId = inteiroObrigatorio(json, "alunoId");
                String codigoBarras = textoObrigatorio(json, "codigoBarras");

                Emprestimo emprestimo = emprestimoService.registrarEmprestimo(alunoId, codigoBarras);
                enviarJson(resp, HttpServletResponse.SC_CREATED, emprestimo);
            });
            return;
        }

        enviarErro(resp, HttpServletResponse.SC_NOT_FOUND, "Endpoint não encontrado.");
    }

    @Override
    protected void doPut(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        Usuario bibliotecario = exigirAutenticado(req, resp, Perfil.BIBLIOTECARIO);
        if (bibliotecario == null) {
            return;
        }

        if ("/devolucao".equals(req.getPathInfo())) {
            executar(resp, () -> tratarDevolucao(req, resp));
            return;
        }

        enviarErro(resp, HttpServletResponse.SC_NOT_FOUND, "Endpoint não encontrado.");
    }

    private void tratarDevolucao(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        JsonNode json = lerJson(req);
        String codigoBarras = textoObrigatorio(json, "codigoBarras");
        ComprovanteDevolucao comprovante = emprestimoService.registrarDevolucao(codigoBarras);

        String accept = req.getHeader("Accept");
        String formato = req.getParameter("formato");
        if ((accept != null && accept.contains("application/pdf")) || "pdf".equalsIgnoreCase(formato)) {
            byte[] pdf = emprestimoService.gerarPdfComprovante(comprovante);
            enviarPdf(resp, pdf, "comprovante-" + codigoBarras.trim() + ".pdf");
            return;
        }
        enviarJson(resp, HttpServletResponse.SC_OK, comprovante);
    }

    private Usuario resolverAlunoAlvo(HttpServletRequest req, Usuario autenticado) {
        if (autenticado.getPerfil() == Perfil.ALUNO) {
            return autenticado;
        }
        int alunoId = inteiroParamObrigatorio(req, "alunoId");
        Aluno alvo = new Aluno();
        alvo.setId(alunoId);
        return alvo;
    }
}

