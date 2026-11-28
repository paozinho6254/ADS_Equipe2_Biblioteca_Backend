package servlet;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.math.BigDecimal;
import model.Pagamento;
import model.Usuario;
import model.enums.ModalidadePagamento;
import model.enums.Perfil;
import service.FinanceiroService;

/**
 * Servlet de registro de pagamento de multas (UC12 / RN12).
 */
@WebServlet("/api/multas/*")
public class MultaServlet extends ApiServlets {

    private final FinanceiroService financeiroService;

    public MultaServlet() {
        this(new FinanceiroService());
    }

    public MultaServlet(FinanceiroService financeiroService) {
        this.financeiroService = financeiroService;
    }

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        Usuario usuario = exigirAutenticado(
                req, resp, Perfil.ALUNO, Perfil.BIBLIOTECARIO, Perfil.ADMINISTRADOR);
        if (usuario == null) {
            return;
        }

        String path = req.getPathInfo();
        Integer alunoIdFiltro = resolverFiltroAluno(req, usuario);

        if ("/pagamentos".equals(path)) {
            executar(resp, () -> enviarJson(
                    resp, HttpServletResponse.SC_OK, financeiroService.listarPagamentos(alunoIdFiltro)));
            return;
        }

        if (path == null || "/".equals(path)) {
            executar(resp, () -> enviarJson(
                    resp, HttpServletResponse.SC_OK, financeiroService.listarMultas(alunoIdFiltro)));
            return;
        }

        enviarErro(resp, HttpServletResponse.SC_NOT_FOUND, "Endpoint não encontrado.");
    }

    private Integer resolverFiltroAluno(HttpServletRequest req, Usuario usuario) {
        if (usuario.getPerfil() == Perfil.ALUNO) {
            return usuario.getId();
        }
        String param = req.getParameter("alunoId");
        if (param == null || param.isBlank()) {
            return null;
        }
        return inteiroParamObrigatorio(req, "alunoId");
    }

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        Usuario bibliotecario = exigirAutenticado(req, resp, Perfil.BIBLIOTECARIO);
        if (bibliotecario == null) {
            return;
        }

        String path = req.getPathInfo();
        if (path == null || "/".equals(path) || "/pagamentos".equals(path)) {
            executar(resp, () -> {
                JsonNode json = lerJson(req);
                int multaId = inteiroObrigatorio(json, "multaId");
                BigDecimal valorPago = decimalObrigatorio(json, "valorPago");
                String modalidadeStr = textoObrigatorio(json, "modalidade");
                ModalidadePagamento modalidade = ModalidadePagamento.valueOf(modalidadeStr.toUpperCase());

                Pagamento pagamento = financeiroService.registrarPagamento(multaId, valorPago, modalidade);
                enviarJson(resp, HttpServletResponse.SC_CREATED, pagamento);
            });
            return;
        }

        enviarErro(resp, HttpServletResponse.SC_NOT_FOUND, "Endpoint não encontrado.");
    }
}
